import { describe, expect, it } from "vitest";
import { createInitialState } from "../domain/engine";
import type {
  V7FormalCalibrationFieldSelection,
  V7FormalCalibrationEvidenceEnvelope,
  V7FormalCalibrationEvidenceRecord,
  V7FormalCalibrationReviewEnvelope,
  V7FormalCalibrationReviewRecord,
  V7FormalConfigReleaseEnvelope,
  V7FormalConfigReleaseRecord,
  V7FormalDeploymentReceiptEnvelope,
  V7FormalDeploymentReceiptRecord,
  V7RuntimeTelemetryAggregateRecord,
  V7FormalAudienceAssignmentEnvelope,
  V7FormalAudienceAssignmentRecord,
  V7FormalCalibrationSelectionEnvelope,
  V7FormalCalibrationSelectionRecord,
  V7FormalContentAdjudicationEnvelope,
  V7FormalContentAdjudicationTransportAttestation
} from "../domain/types";
import { importV7FormalAudienceAssignment, importV7FormalCalibrationEvidence, importV7FormalCalibrationSelection, importV7FormalConfigRelease, importV7FormalContentAdjudication, importV7FormalDeploymentReceipt } from "../game-mode/gameModeEngine";
import { seedFishingData } from "./seedData";
import {
  getV7FormalCalibrationApprovedDecisionContext,
  getV7FormalCalibrationSelectionEnvelopeFingerprint,
  getV7FormalCalibrationSelectionStatus,
  validateV7FormalCalibrationSelectionEnvelope,
  type V7FormalCalibrationCurrentEvidenceContext
} from "./v7FormalCalibrationSelection";
import {
  getV7FormalCalibrationEvidenceEnvelopeFingerprint,
  getV7FormalCalibrationEvidenceRecordEnvelopeFingerprint,
  getV7FormalCalibrationReviewRecordEnvelopeFingerprint,
  getV7FormalCalibrationEvidenceStatus,
  validateV7FormalCalibrationEvidenceEnvelope,
  validateV7FormalCalibrationReviewEnvelope
} from "./v7FormalCalibrationEvidence";
import {
  getV7FormalConfigReleaseEnvelopeFingerprint,
  getV7FormalConfigReleaseStatus,
  validateV7FormalConfigReleaseEnvelope,
  V7_FORMAL_RELEASE_STOP_CONDITION_IDS
} from "./v7FormalConfigRelease";
import {
  appendTrustedV7FormalDeploymentReceipt,
  getV7FormalDeploymentReceiptEnvelopeFingerprint,
  getV7FormalDeploymentReceiptRecordEnvelopeFingerprint,
  getV7FormalDeploymentStatus,
  validateV7FormalDeploymentReceiptEnvelope
} from "./v7FormalDeployment";
import { decodeV7RuntimeTelemetrySyncWireResponse } from "./v7RuntimeTelemetrySync";
import { buildV7FixtureDeploymentWire } from "../test/v7TelemetryServiceFixture";
import {
  getV7FormalAudienceAssignmentEnvelopeFingerprint,
  resolveV7FormalRuntimeConfig,
  validateV7FormalAudienceAssignmentEnvelope
} from "./v7FormalRuntimeConfig";
import {
  getV7FormalContentAdjudicationEnvelopeFingerprint,
  getV7FormalContentAdjudicationStatus,
  getV7FormalContentManifestFingerprint,
  validateV7FormalContentAdjudicationEnvelope,
  V7_FORMAL_CONTENT_DECISION_REQUIREMENTS
} from "./v7FormalContentAdjudication";
import { getV7FormalContentSourceAudit, V7_FORMAL_CONTENT_MANIFEST, type V7FormalContentManifest } from "./v7FormalContentManifest";
import { getV7RuntimeTelemetryAggregateEnvelopeFingerprint, toV7RuntimeTelemetryAggregateEnvelope } from "./v7RuntimeTelemetry";

const issuedAt = "2026-07-21T08:00:00.000Z";

function requirement(kind: V7FormalContentAdjudicationEnvelope["decisionKind"]) {
  const result = V7_FORMAL_CONTENT_DECISION_REQUIREMENTS.find((item) => item.kind === kind);
  if (!result) throw new Error(`missing ${kind} requirement`);
  return result;
}

function benchmarkEnvelope(): V7FormalContentAdjudicationEnvelope {
  const expected = requirement("benchmark-profile");
  return {
    schemaVersion: 1,
    resultId: "v7-benchmark-decision-001",
    decisionKind: "benchmark-profile",
    authorityId: "numeric-design-authority",
    authorityName: "数值设计授权评审组",
    verdict: "approved",
    issuedAt,
    manifestVersion: V7_FORMAL_CONTENT_MANIFEST.version,
    manifestFingerprint: getV7FormalContentManifestFingerprint(),
    conflictIds: [...expected.conflictIds],
    affectedFieldIds: [...expected.affectedFieldIds],
    sourceRefs: expected.sourceRefs.map((item) => ({ ...item })),
    evidenceIds: ["benchmark-review-minutes-001", "benchmark-replay-001"],
    approvalRef: "approval-benchmark-001",
    effectiveVersion: "w5-benchmark-contract-v1",
    rationale: "选择标准角色与标准钓具的 42 秒口径，并明确项目 W5 不等于任一源表段号。",
    decision: {
      kind: "benchmark-profile",
      projectStage: "W5",
      pressureMapping: {
        v3WeightSegment: 5,
        masterExternalSegment: "W2",
        masterInternalTier: "T5",
        baselineWeightKg: 2.4,
        expectedWeightRangeKg: [1.9, 3.1],
        standardLoadKgf: 3,
        projectStageIsSourceSegment: false
      },
      actorProfileId: "standard-skilled-player-v1",
      tackleProfileId: "standard-w5-lure-tackle-v1",
      basketProfileId: "v3-standard-basket-v1",
      selectedDurationProfileId: "v3-standard-basket-42s",
      successDurationSeconds: 42,
      failedDurationSeconds: 25,
      timingStartEvent: "刺鱼成立并进入 FIGHTING",
      timingEndEvent: "上岸或第一不可逆失败",
      successDefinition: "目标鱼成功进入上岸结算且没有第一不可逆失败",
      failureDefinition: "断线、脱钩、断竿或线杯清空中的第一不可逆事件"
    }
  };
}

function unitEnvelope(): V7FormalContentAdjudicationEnvelope {
  const expected = requirement("unit-accounting");
  return {
    schemaVersion: 1,
    resultId: "v7-unit-decision-001",
    decisionKind: "unit-accounting",
    authorityId: "economy-design-authority",
    authorityName: "经济设计授权评审组",
    verdict: "approved",
    issuedAt,
    manifestVersion: V7_FORMAL_CONTENT_MANIFEST.version,
    manifestFingerprint: getV7FormalContentManifestFingerprint(),
    conflictIds: [...expected.conflictIds],
    affectedFieldIds: [...expected.affectedFieldIds],
    sourceRefs: expected.sourceRefs.map((item) => ({ ...item })),
    evidenceIds: ["unit-contract-review-001", "session-ledger-replay-001"],
    approvalRef: "approval-unit-contract-001",
    effectiveVersion: "w5-unit-accounting-v1",
    rationale: "把源表单位显式换算为网页金币，并继续按完整时间分母和四本账分责。",
    decision: {
      kind: "unit-accounting",
      projectStage: "W5",
      pressureMapping: {
        v3WeightSegment: 5,
        masterExternalSegment: "W2",
        masterInternalTier: "T5",
        projectStageIsSourceSegment: false
      },
      conversions: [
        {
          fieldId: "economy.repair_cost",
          sourceId: "feishu-fg-v3-r325",
          sourceRevision: "325",
          sourceRange: "维修消耗明细!A14:O16",
          sourceUnit: "V3 currency-unit",
          targetCurrencyUnit: "web-gold",
          targetLedgers: ["LOOP"],
          scaleNumerator: 1,
          scaleDenominator: 100,
          rounding: "round",
          validRange: [0, 100000]
        },
        {
          fieldId: "economy.session_output",
          sourceId: "feishu-fg-v3-r325",
          sourceRevision: "325",
          sourceRange: "可重复收益!A14:G16；主控锚点!A15:N17",
          sourceUnit: "V3 currency-unit/hour",
          targetCurrencyUnit: "web-gold",
          targetLedgers: ["LOOP"],
          scaleNumerator: 1,
          scaleDenominator: 100,
          rounding: "round",
          validRange: [0, 250000]
        },
        {
          fieldId: "economy.reward_budget",
          sourceId: "feishu-numeric-master-r6833",
          sourceRevision: "6833",
          sourceRange: "鱼市产出!B32:I32",
          sourceUnit: "icon-budget",
          targetCurrencyUnit: "web-gold",
          targetLedgers: ["GROWTH", "DAILY"],
          scaleNumerator: 1,
          scaleDenominator: 10,
          rounding: "round",
          validRange: [0, 100000]
        }
      ],
      timeContract: {
        loopDenominator: "T_loop_active",
        sessionDenominator: "T_session",
        standardSessionMinutes: [45, 60],
        activeComponents: ["T_context", "T_decision", "T_switch", "T_setup", "T_attempt", "T_handling", "T_recovery", "T_idle_active"]
      },
      accountingInvariants: {
        ledgers: ["LOOP", "GROWTH", "DAILY", "KNOWLEDGE_IDENTITY"],
        oneTimeRewardsExcludedFromLoop: true,
        dailyRewardsExcludedFromLoop: true,
        cashAndAssetsSeparated: true,
        durabilityNotDoubleCounted: true
      },
      basketGradeMapping: {
        v3BasketIds: ["v3-fast", "v3-balanced", "v3-pursuit"],
        masterValueGradeIds: ["master-g1", "master-g2", "master-g3", "master-g4"],
        mappingRationale: "三篮描述路线效率，四档描述个体价值；按职责映射，不按数组下标硬对齐。"
      }
    }
  };
}

function attestation(envelope: V7FormalContentAdjudicationEnvelope): V7FormalContentAdjudicationTransportAttestation {
  return {
    integrationId: "v7-formal-content-adjudication-adapter-v1",
    channel: "verified-server",
    authorityId: envelope.authorityId,
    payloadFingerprint: getV7FormalContentAdjudicationEnvelopeFingerprint(envelope),
    verifiedAt: "2026-07-21T08:05:00.000Z"
  };
}

function approvedDecisionState() {
  const initial = createInitialState(seedFishingData, () => 0);
  const benchmark = benchmarkEnvelope();
  const withBenchmark = importV7FormalContentAdjudication(initial, benchmark, attestation(benchmark));
  const unit = unitEnvelope();
  return importV7FormalContentAdjudication(withBenchmark, unit, attestation(unit));
}

const calibrationEvidenceContext: V7FormalCalibrationCurrentEvidenceContext = {
  runtimeAuditFingerprint: "runtime-audit-fp-current-001",
  standardSessionEvidenceIds: ["standard-session-01", "standard-session-02", "standard-session-03", "standard-session-04", "standard-session-05", "standard-session-06"],
  playerStudyResultId: "player-study-result-001",
  playerStudyEnvelopeFingerprint: "player-study-envelope-fp-001",
  playerStudyVerdict: "player-evidence-supported",
  independentStudyStage: "independently-reviewed",
  triggeredStopConditionIds: []
};

function calibrationSelectionEnvelope(): V7FormalCalibrationSelectionEnvelope {
  const state = approvedDecisionState();
  const decisionContext = getV7FormalCalibrationApprovedDecisionContext(state.v7FormalContentAdjudications);
  if (!decisionContext.ready || decisionContext.bindings.length !== 2) throw new Error("approved decisions fixture mismatch");
  const candidateFields = V7_FORMAL_CONTENT_MANIFEST.packages.flatMap((item) => item.fieldBindings.map((binding) => ({ packageId: item.id, binding })));
  const metadata: Record<string, Pick<V7FormalCalibrationFieldSelection, "ownerDomain" | "unit"> & { evidenceRefs: V7FormalCalibrationFieldSelection["evidenceRefs"] }> = {
    "fish.weight_distribution": {
      ownerDomain: "fish-content",
      unit: "kg-distribution",
      evidenceRefs: [
        { type: "benchmark-operation", evidenceId: "benchmark-w5-001" },
        { type: "session-distribution", evidenceId: "standard-session-01" }
      ]
    },
    "fight.duration_distribution": {
      ownerDomain: "fight",
      unit: "seconds-distribution",
      evidenceRefs: [
        { type: "benchmark-operation", evidenceId: "benchmark-w5-001" },
        { type: "session-distribution", evidenceId: "standard-session-02" }
      ]
    },
    "fight.behavior_profile": {
      ownerDomain: "fight",
      unit: "behavior-profile",
      evidenceRefs: [
        { type: "benchmark-operation", evidenceId: "benchmark-w5-001" },
        { type: "session-distribution", evidenceId: "standard-session-03" },
        { type: "information-understanding", evidenceId: "information-study-w5-001" }
      ]
    },
    "economy.repair_cost": {
      ownerDomain: "economy",
      unit: "web-gold",
      evidenceRefs: [
        { type: "economy-simulation", evidenceId: "economy-simulation-w5-001" },
        { type: "session-distribution", evidenceId: "standard-session-04" }
      ]
    },
    "economy.session_output": {
      ownerDomain: "economy",
      unit: "web-gold-per-T_loop_active-hour",
      evidenceRefs: [
        { type: "economy-simulation", evidenceId: "economy-simulation-w5-001" },
        { type: "session-distribution", evidenceId: "standard-session-05" }
      ]
    },
    "economy.reward_budget": {
      ownerDomain: "economy",
      unit: "web-gold-by-ledger",
      evidenceRefs: [
        { type: "economy-simulation", evidenceId: "economy-simulation-w5-001" },
        { type: "session-distribution", evidenceId: "standard-session-06" },
        { type: "information-understanding", evidenceId: "information-study-w5-001" }
      ]
    }
  };
  const fieldSelections = candidateFields.map(({ packageId, binding }): V7FormalCalibrationFieldSelection => {
    const requirement = metadata[binding.fieldId];
    const decisionKind = binding.fieldId.startsWith("economy.") ? "unit-accounting" : "benchmark-profile";
    const decision = decisionContext.bindings.find((item) => item.decisionKind === decisionKind);
    if (!requirement || !decision || (packageId !== "w5-species" && packageId !== "w5-economy")) throw new Error(`missing calibration metadata for ${binding.fieldId}`);
    return {
      configId: `cal-${binding.fieldId.replace(/[^a-z0-9]+/gi, "-")}`,
      packageId,
      fieldId: binding.fieldId,
      fromState: "candidate",
      toState: "calibrating",
      decisionResultId: decision.resultId,
      sourceId: binding.sourceId,
      sourceRevision: binding.sourceRevision,
      sourceRange: binding.sourceRange,
      ownerDomain: requirement.ownerDomain,
      unit: requirement.unit,
      validRange: "只在授权来源范围与预注册停止线内调整",
      designIntent: `校准 ${binding.fieldId} 对 W5 可读性、时长或经济分布的实际作用`,
      evidenceRefs: requirement.evidenceRefs,
      telemetryFields: [`telemetry.${binding.fieldId}`],
      successCriteria: "预注册分布门槛成立且玩家可区分目标体验",
      stopCriteria: "任一 V7 停止线触发或来源/裁决指纹变化"
    };
  });
  return {
    schemaVersion: 1,
    selectionId: "v7-calibration-selection-001",
    authorityId: "configuration-release-authority",
    authorityName: "配置校准授权服务",
    issuedAt: "2026-07-21T09:00:00.000Z",
    manifestVersion: V7_FORMAL_CONTENT_MANIFEST.version,
    manifestFingerprint: getV7FormalContentManifestFingerprint(),
    decisionBindings: decisionContext.bindings as V7FormalCalibrationSelectionEnvelope["decisionBindings"],
    fieldSelections,
    evidenceSnapshot: {
      runtimeAuditFingerprint: calibrationEvidenceContext.runtimeAuditFingerprint,
      runtimeStage: "runtime-package-ready",
      runtimeValidationStatus: "not-validated",
      standardSessionEvidenceIds: [...calibrationEvidenceContext.standardSessionEvidenceIds],
      calibrationEvidenceIds: ["benchmark-w5-001", "economy-simulation-w5-001", "information-study-w5-001"],
      playerStudyResultId: calibrationEvidenceContext.playerStudyResultId!,
      playerStudyEnvelopeFingerprint: calibrationEvidenceContext.playerStudyEnvelopeFingerprint!,
      playerStudyVerdict: "player-evidence-supported",
      independentStudyStage: "independently-reviewed",
      triggeredStopConditionIds: []
    },
    approvalRef: "approval-calibration-selection-001",
    calibrationVersion: "w5-calibration-v1",
    rationale: "只选择已由两项授权裁决覆盖的六个字段进入内部校准，不改变正式清单。"
  };
}

function calibrationSelectionRecord(): V7FormalCalibrationSelectionRecord {
  return {
    ...calibrationSelectionEnvelope(),
    trust: "verified-server",
    importedAtDay: 1,
    importedAt: "2026-07-21T09:05:00.000Z",
    transportVerifiedAt: "2026-07-21T09:05:00.000Z"
  };
}

function calibrationSelectionStatus() {
  const approved = approvedDecisionState();
  return getV7FormalCalibrationSelectionStatus(
    approved.v7FormalContentAdjudications,
    [calibrationSelectionRecord()],
    V7_FORMAL_CONTENT_MANIFEST,
    calibrationEvidenceContext
  );
}

function calibrationEvidenceEnvelope(fieldIndex = 0): V7FormalCalibrationEvidenceEnvelope {
  const selection = calibrationSelectionRecord();
  const field = selection.fieldSelections[fieldIndex];
  const sessionIds = field.evidenceRefs.filter((ref) => ref.type === "session-distribution").map((ref) => ref.evidenceId);
  return {
    schemaVersion: 1,
    evidenceId: `calibration-evidence-${fieldIndex + 1}`,
    authorityId: "calibration-lab-authority",
    authorityName: "校准实测服务",
    issuedAt: "2026-07-21T10:00:00.000Z",
    selectionId: selection.selectionId,
    selectionFingerprint: getV7FormalCalibrationSelectionEnvelopeFingerprint(calibrationSelectionEnvelope()),
    configId: field.configId,
    fieldId: field.fieldId,
    configurationRevision: field.sourceRevision,
    calibrationVersion: selection.calibrationVersion,
    testTarget: `验证 ${field.fieldId} 的目标分布与可读性`,
    hypothesis: "标准、低熟练和路线样本的中位数落入预注册窗口。",
    testEnvironment: "web-game controlled calibration lab",
    buildVersion: "buffetfishing-web-0.1.0",
    proficiencyGroups: ["standard", "low-skill"],
    routeIds: ["stable", "pursuit"],
    sessionGroupIds: sessionIds,
    sampleSize: 24,
    anomalyExclusionRule: "仅剔除断网、遥测缺段和测试员误入非预注册路线的样本。",
    excludedSampleCount: 2,
    metricDistributions: [{
      metricId: `metric-${fieldIndex + 1}`,
      unit: field.unit,
      sampleCount: 24,
      excludedSampleCount: 2,
      min: 10,
      p10: 12,
      p25: 14,
      median: 16,
      p75: 18,
      p90: 20,
      max: 22,
      rawSampleRef: `raw-distribution-${fieldIndex + 1}.json`
    }],
    preregisteredThresholds: [{
      thresholdId: `threshold-${fieldIndex + 1}`,
      metricId: `metric-${fieldIndex + 1}`,
      statistic: "median",
      comparator: "between",
      minimum: 14,
      maximum: 18,
      preregistrationRef: `preregistration-${fieldIndex + 1}`
    }],
    thresholdResults: [{ thresholdId: `threshold-${fieldIndex + 1}`, observedValue: 16, passed: true, explanation: "冻结中位数位于预注册区间。" }],
    conclusion: "本字段达到预注册校准门槛，提交独立复核。",
    unresolvedRisks: [],
    owner: field.ownerDomain,
    triggeredStopConditionIds: []
  };
}

function calibrationEvidenceRecords(): V7FormalCalibrationEvidenceRecord[] {
  return calibrationSelectionRecord().fieldSelections.map((_, index) => ({
    ...calibrationEvidenceEnvelope(index),
    trust: "verified-server",
    importedAtDay: 1,
    importedAt: "2026-07-21T10:05:00.000Z",
    transportVerifiedAt: "2026-07-21T10:05:00.000Z"
  }));
}

function calibrationReviewEnvelope(evidence = calibrationEvidenceRecords()): V7FormalCalibrationReviewEnvelope {
  const selection = calibrationSelectionRecord();
  return {
    schemaVersion: 1,
    resultId: "calibration-review-001",
    authorityId: "independent-calibration-review-board",
    authorityName: "独立校准复核组",
    issuedAt: "2026-07-21T11:00:00.000Z",
    selectionId: selection.selectionId,
    selectionFingerprint: getV7FormalCalibrationSelectionEnvelopeFingerprint(calibrationSelectionEnvelope()),
    fieldResults: evidence.map((record) => ({ fieldId: record.fieldId, evidenceId: record.evidenceId, evidenceFingerprint: getV7FormalCalibrationEvidenceRecordEnvelopeFingerprint(record), verdict: "validated-for-config-review", rationale: "原始分布、异常剔除和预注册门槛可复算。" })),
    verdict: "validated-for-config-review",
    reviewRef: "independent-review-minutes-001",
    rationale: "逐字段证据通过独立复算，只建议进入正式配置评审。"
  };
}

function calibrationReviewRecord(evidence = calibrationEvidenceRecords()): V7FormalCalibrationReviewRecord {
  return {
    ...calibrationReviewEnvelope(evidence),
    trust: "verified-server",
    importedAtDay: 1,
    importedAt: "2026-07-21T11:05:00.000Z",
    transportVerifiedAt: "2026-07-21T11:05:00.000Z"
  };
}

function calibrationEvidenceReviewedStatus() {
  const evidence = calibrationEvidenceRecords();
  return getV7FormalCalibrationEvidenceStatus(calibrationSelectionStatus(), evidence, [calibrationReviewRecord(evidence)]);
}

function formalTargetManifest(): V7FormalContentManifest {
  const evidenceByField = new Map(calibrationEvidenceRecords().map((record) => [record.fieldId, record.evidenceId]));
  return {
    ...V7_FORMAL_CONTENT_MANIFEST,
    packages: V7_FORMAL_CONTENT_MANIFEST.packages.map((item) => {
      const existingByField = new Map(item.fieldBindings.map((binding) => [binding.fieldId, binding]));
      const fieldBindings = item.requiredFields.map((fieldId) => {
        const existing = existingByField.get(fieldId);
        const evidenceId = evidenceByField.get(fieldId);
        return existing ? {
          ...existing,
          valueState: evidenceId ? "active" as const : "validated" as const,
          evidenceIds: evidenceId ? [...existing.evidenceIds, evidenceId] : [...existing.evidenceIds, `prior-validation-${fieldId}`]
        } : {
          fieldId,
          sourceId: item.id === "second-water-theme" ? "product-authority-table-v0.1" : item.id === "w5-species" ? "feishu-fg-v3-r325" : "feishu-numeric-master-r6833",
          sourceRange: `approved-config!${fieldId}`,
          sourceRevision: "formal-target-r1",
          valueState: "validated" as const,
          evidenceIds: [`prior-validation-${fieldId}`],
          observedValueSummary: `${fieldId} 的既有正式验证值。`,
          adaptationNote: "沿用既有 validated 配置；本轮不变更该字段。"
        };
      });
      return {
        ...item,
        valueState: evidenceByField.size > 0 && fieldBindings.some((binding) => binding.valueState === "active") ? "active-config" as const : "validated-config" as const,
        sourceState: "field-mapped" as const,
        fieldBindings,
        sourceConflicts: [],
        approvalRef: `target-manifest-approval-${item.id}`,
        effectiveVersion: "w5-formal-release-v1"
      };
    })
  };
}

function formalReleaseEnvelope(targetManifest = formalTargetManifest()): V7FormalConfigReleaseEnvelope {
  const selection = calibrationSelectionRecord();
  const evidence = calibrationEvidenceRecords();
  const review = calibrationReviewRecord(evidence);
  return {
    schemaVersion: 1,
    releaseId: "v7-formal-release-001",
    authorityId: "formal-config-release-authority",
    authorityName: "正式配置发布服务",
    issuedAt: "2026-07-21T12:00:00.000Z",
    parentManifestVersion: V7_FORMAL_CONTENT_MANIFEST.version,
    parentManifestFingerprint: getV7FormalContentManifestFingerprint(),
    targetManifestVersion: targetManifest.version,
    targetManifestFingerprint: getV7FormalContentManifestFingerprint(targetManifest),
    targetManifestRef: "config://buffetfishing/v7/w5-formal-release-v1",
    selectionId: selection.selectionId,
    selectionFingerprint: getV7FormalCalibrationSelectionEnvelopeFingerprint(calibrationSelectionEnvelope()),
    calibrationReviewResultId: review.resultId,
    calibrationReviewFingerprint: getV7FormalCalibrationReviewRecordEnvelopeFingerprint(review),
    releaseVersion: "v7-w5-release-1.0.0",
    effectiveVersion: "w5-formal-release-v1",
    effectiveAt: "2026-07-22T00:00:00.000Z",
    fieldBindings: selection.fieldSelections.map((field) => {
      const evidenceRecord = evidence.find((record) => record.fieldId === field.fieldId)!;
      return {
        packageId: field.packageId,
        configId: field.configId,
        fieldId: field.fieldId,
        fromState: "validated",
        toState: "active",
        sourceId: field.sourceId,
        sourceRevision: field.sourceRevision,
        sourceRange: field.sourceRange,
        calibrationEvidenceId: evidenceRecord.evidenceId,
        calibrationEvidenceFingerprint: getV7FormalCalibrationEvidenceRecordEnvelopeFingerprint(evidenceRecord),
        calibrationReviewResultId: review.resultId,
        activeRevision: `active-r1-${field.fieldId}`,
        effectiveVersion: "w5-formal-release-v1",
        adaptedValueRef: `config://buffetfishing/values/${field.configId}`,
        adaptedValueFingerprint: `fp1-adapted-${field.configId}`,
        ownerDomain: field.ownerDomain,
        unit: field.unit
      };
    }),
    approvals: [
      { role: "product", authorityId: "product-review-board", approvalRef: "approval-product-release-001", approvedAt: "2026-07-21T11:30:00.000Z" },
      { role: "numeric", authorityId: "numeric-review-board", approvalRef: "approval-numeric-release-001", approvedAt: "2026-07-21T11:35:00.000Z" },
      { role: "configuration-release", authorityId: "config-release-board", approvalRef: "approval-config-release-001", approvedAt: "2026-07-21T11:40:00.000Z" }
    ],
    rolloutPlan: {
      mode: "canary-to-full",
      audienceScopeRef: "cohort://v7-w5-eligible-players",
      telemetryDashboardRef: "telemetry://v7-w5-release-dashboard",
      stages: [
        { stageId: "canary", audiencePercent: 10, minimumObservationHours: 12 },
        { stageId: "expanded", audiencePercent: 50, minimumObservationHours: 24 },
        { stageId: "full", audiencePercent: 100, minimumObservationHours: 48 }
      ],
      monitoredStopConditionIds: [...V7_FORMAL_RELEASE_STOP_CONDITION_IDS],
      holdOnAnyStopCondition: true
    },
    rollbackPlan: {
      rollbackRevision: "seed-candidate-previous",
      rollbackConfigSnapshotRef: "config://buffetfishing/snapshots/pre-v7-w5-release",
      rollbackConfigSnapshotFingerprint: "fp1-rollback-snapshot-v7-w5",
      rollbackProcedureRef: "runbook://v7-formal-config-rollback-v1",
      owner: "configuration-release",
      maximumRollbackMinutes: 30,
      automaticOnStopCondition: true
    },
    rationale: "三包完整、逐字段复核通过后签名发布；先灰度，任一停止线触发即暂停并回滚。"
  };
}

function formalReleaseRecord(): V7FormalConfigReleaseRecord {
  return {
    ...formalReleaseEnvelope(),
    trust: "verified-server",
    importedAtDay: 1,
    importedAt: "2026-07-21T12:05:00.000Z",
    transportVerifiedAt: "2026-07-21T12:05:00.000Z",
    activationState: "awaiting-deployment-receipt"
  };
}

function formalReleaseStatus() {
  return getV7FormalConfigReleaseStatus(calibrationSelectionStatus(), calibrationEvidenceReviewedStatus(), [formalReleaseRecord()]);
}

function deploymentReceiptEnvelope(stageIndex = 0, outcome: V7FormalDeploymentReceiptEnvelope["outcome"] = "activated", triggeredStopConditionId: string | null = null): V7FormalDeploymentReceiptEnvelope {
  const release = formalReleaseEnvelope();
  const stage = release.rolloutPlan.stages[stageIndex];
  const windows = [
    ["2026-07-22T00:00:00.000Z", "2026-07-22T12:00:00.000Z", "2026-07-22T12:05:00.000Z"],
    ["2026-07-22T13:00:00.000Z", "2026-07-23T13:00:00.000Z", "2026-07-23T13:05:00.000Z"],
    ["2026-07-23T14:00:00.000Z", "2026-07-25T14:00:00.000Z", "2026-07-25T14:05:00.000Z"]
  ];
  const [observationStartedAt, observationEndedAt, issuedAt] = windows[stageIndex];
  return {
    schemaVersion: 1,
    receiptId: `deployment-receipt-${stage.stageId}-${outcome}`,
    authorityId: "formal-deployment-authority",
    authorityName: "正式配置部署服务",
    issuedAt,
    releaseId: release.releaseId,
    releaseFingerprint: getV7FormalConfigReleaseEnvelopeFingerprint(release),
    deploymentRevision: `deploy-${release.releaseVersion}-${stage.stageId}`,
    configArtifactRef: `artifact://v7/${release.releaseVersion}/${stage.stageId}`,
    configArtifactFingerprint: `fp1-artifact-${stage.stageId}`,
    rolloutStageId: stage.stageId,
    audiencePercent: stage.audiencePercent,
    deployedFieldRevisions: release.fieldBindings.map((binding) => ({ fieldId: binding.fieldId, activeRevision: binding.activeRevision, adaptedValueFingerprint: binding.adaptedValueFingerprint })),
    observationStartedAt,
    observationEndedAt,
    stopConditionSnapshots: V7_FORMAL_RELEASE_STOP_CONDITION_IDS.map((stopConditionId) => ({
      stopConditionId,
      state: stopConditionId === triggeredStopConditionId ? "triggered" : "not-triggered",
      evidenceRefs: [`telemetry://${stage.stageId}/${stopConditionId}`],
      observedAt: observationEndedAt
    })),
    outcome,
    decisionReason: outcome === "activated" ? "完整观察窗口内九条停止线均未触发，按签名计划进入下一阶段。" : `检测到 ${triggeredStopConditionId}，按签名发布计划${outcome === "held" ? "暂停扩量" : "执行回滚"}。`,
    rollbackReceipt: outcome === "rolled-back" ? {
      rollbackRevision: release.rollbackPlan.rollbackRevision,
      startedAt: "2026-07-23T13:01:00.000Z",
      completedAt: "2026-07-23T13:04:00.000Z",
      verificationRef: "verification://v7/rollback-001"
    } : null
  };
}

function deploymentReceiptRecord(stageIndex = 0, outcome: V7FormalDeploymentReceiptEnvelope["outcome"] = "activated", triggeredStopConditionId: string | null = null): V7FormalDeploymentReceiptRecord {
  return {
    ...deploymentReceiptEnvelope(stageIndex, outcome, triggeredStopConditionId),
    trust: "verified-server",
    importedAtDay: 2 + stageIndex,
    importedAt: deploymentReceiptEnvelope(stageIndex, outcome, triggeredStopConditionId).issuedAt,
    transportVerifiedAt: deploymentReceiptEnvelope(stageIndex, outcome, triggeredStopConditionId).issuedAt
  };
}

function runtimeAggregateRecord(observedReceipt: V7FormalDeploymentReceiptRecord, verdict: "monitoring-clear" | "hold-required", triggeredStopConditionId: string | null = null): V7RuntimeTelemetryAggregateRecord {
  const packageIds = ["telemetry-package-1", "telemetry-package-2", "telemetry-package-3"];
  return {
    schemaVersion: 1,
    resultId: `runtime-aggregate-${observedReceipt.rolloutStageId}-${verdict}`,
    authorityId: "runtime-telemetry-authority",
    authorityName: "运行遥测服务",
    issuedAt: observedReceipt.issuedAt,
    releaseId: observedReceipt.releaseId,
    releaseFingerprint: observedReceipt.releaseFingerprint,
    deploymentReceiptId: observedReceipt.receiptId,
    deploymentReceiptFingerprint: getV7FormalDeploymentReceiptRecordEnvelopeFingerprint(observedReceipt),
    rolloutStageId: observedReceipt.rolloutStageId,
    audiencePercent: observedReceipt.audiencePercent,
    bindings: packageIds.map((packageId, index) => ({ packageId, packageFingerprint: `package-fp-${index}`, sessionId: `session-${index}`, audienceAssignmentId: `assignment-${index}`, ingestReceiptId: `ingest-${index}`, persistedObservationId: `persisted-${index}` })),
    metrics: { sessionCount: 3, attemptCount: 9, landedCount: 6, weightP50Kg: 3, weightP90Kg: 4, fightDurationP50Seconds: 60, fightDurationP90Seconds: 90, maintenanceReserve: 18, actualRepairPaid: 0, sessionLoopValue: 300, runtimeSessionOutputVariance: 0, oneTimeRewardGold: 5, dailyRewardGold: 10 },
    stopConditionSnapshots: V7_FORMAL_RELEASE_STOP_CONDITION_IDS.map((stopConditionId) => ({ stopConditionId, state: stopConditionId === triggeredStopConditionId ? "triggered" : "not-triggered", packageIds, evidenceRefs: packageIds.map((packageId) => `${packageId}-evidence`), rationale: "可信运行遥测逐条复算" })),
    verdict,
    summary: "可信运行遥测聚合",
    trust: "verified-server",
    importedAtDay: 3,
    importedAt: observedReceipt.issuedAt,
    transportVerifiedAt: observedReceipt.issuedAt
  };
}

function audienceAssignmentEnvelope(activeReceipt = deploymentReceiptRecord(0), bucketBasisPoints = 999): V7FormalAudienceAssignmentEnvelope {
  const release = formalReleaseEnvelope();
  const assignmentIssuedAt = new Date(Date.parse(activeReceipt.issuedAt) + 5 * 60_000).toISOString();
  return {
    schemaVersion: 1,
    assignmentId: `audience-assignment-${activeReceipt.rolloutStageId}-${bucketBasisPoints}`,
    authorityId: "formal-audience-authority",
    authorityName: "匿名灰度受众服务",
    issuedAt: assignmentIssuedAt,
    expiresAt: new Date(Date.parse(assignmentIssuedAt) + 31 * 24 * 60 * 60_000).toISOString(),
    releaseId: release.releaseId,
    releaseFingerprint: getV7FormalConfigReleaseEnvelopeFingerprint(release),
    deploymentReceiptId: activeReceipt.receiptId,
    deploymentReceiptFingerprint: getV7FormalDeploymentReceiptRecordEnvelopeFingerprint(activeReceipt),
    rolloutStageId: activeReceipt.rolloutStageId,
    audiencePercent: activeReceipt.audiencePercent,
    audienceScopeRef: release.rolloutPlan.audienceScopeRef,
    cohortSubjectHash: "sha256:anonymous-subject-fixture-001",
    bucketBasisVersion: "stable-bucket-v1",
    bucketBasisPoints,
    eligible: true
  };
}

function audienceAssignmentRecord(activeReceipt = deploymentReceiptRecord(0), bucketBasisPoints = 999): V7FormalAudienceAssignmentRecord {
  return {
    ...audienceAssignmentEnvelope(activeReceipt, bucketBasisPoints),
    trust: "verified-server",
    importedAtDay: 2,
    importedAt: "2026-07-22T12:11:00.000Z",
    transportVerifiedAt: "2026-07-22T12:11:00.000Z"
  };
}

describe("V7 formal content adjudication contract", () => {
  it("starts with two authorized decisions pending and keeps every candidate binding unchanged", () => {
    const status = getV7FormalContentAdjudicationStatus();

    expect(status.stage).toBe("awaiting-authorized-decisions");
    expect(status.validationStatus).toBe("not-validated");
    expect(status.candidateBindingsRemain).toBe(6);
    expect(status.counts).toEqual({ required: 2, approved: 0, awaiting: 2, unresolved: 2 });
    expect(status.decisions.map((item) => [item.kind, item.state])).toEqual([
      ["benchmark-profile", "awaiting-authorized-result"],
      ["unit-accounting", "awaiting-authorized-result"]
    ]);
  });

  it("accepts both complete authorized envelopes without upgrading formal fields", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const benchmark = benchmarkEnvelope();
    const withBenchmark = importV7FormalContentAdjudication(initial, benchmark, attestation(benchmark));
    const unit = unitEnvelope();
    const imported = importV7FormalContentAdjudication(withBenchmark, unit, attestation(unit));
    const status = getV7FormalContentAdjudicationStatus(imported.v7FormalContentAdjudications);
    const sourceAudit = getV7FormalContentSourceAudit(seedFishingData);

    expect(imported.v7FormalContentAdjudications).toHaveLength(2);
    expect(status.stage).toBe("decisions-approved-awaiting-calibration");
    expect(status.counts.approved).toBe(2);
    expect(status.candidateBindingsRemain).toBe(6);
    expect(status.validationStatus).toBe("not-validated");
    expect(sourceAudit.counts.fieldsMapped).toBe(0);
    expect(sourceAudit.counts.formalReady).toBe(0);
  });

  it("rejects a tampered transport, duration choice, or reward budget routed into LOOP", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const benchmark = benchmarkEnvelope();
    const tamperedTransport = importV7FormalContentAdjudication(initial, benchmark, { ...attestation(benchmark), payloadFingerprint: "tampered" });
    expect(tamperedTransport.v7FormalContentAdjudications).toEqual([]);

    if (benchmark.decision.kind !== "benchmark-profile") throw new Error("benchmark fixture mismatch");
    const wrongDuration: V7FormalContentAdjudicationEnvelope = {
      ...benchmark,
      resultId: "v7-benchmark-decision-wrong-duration",
      decision: { ...benchmark.decision, successDurationSeconds: 43 }
    };
    expect(validateV7FormalContentAdjudicationEnvelope(wrongDuration)).toBe("成功时长与所选来源 profile 不一致");

    const unit = unitEnvelope();
    if (unit.decision.kind !== "unit-accounting") throw new Error("unit fixture mismatch");
    const wrongLedger: V7FormalContentAdjudicationEnvelope = {
      ...unit,
      resultId: "v7-unit-decision-wrong-ledger",
      decision: {
        ...unit.decision,
        conversions: unit.decision.conversions.map((item) => item.fieldId === "economy.reward_budget" ? { ...item, targetLedgers: ["LOOP"] } : item)
      }
    };
    expect(validateV7FormalContentAdjudicationEnvelope(wrongLedger)).toBe("奖励预算必须与 LOOP 分账，维修和循环产出必须进入 LOOP");
  });

  it("rejects incomplete source bindings and non-approved results with a fake effective version", () => {
    const benchmark = benchmarkEnvelope();
    expect(validateV7FormalContentAdjudicationEnvelope({ ...benchmark, sourceRefs: benchmark.sourceRefs.slice(1) })).toBe("裁决没有精确绑定要求的 revision / range");
    expect(validateV7FormalContentAdjudicationEnvelope({
      ...benchmark,
      verdict: "needs-more-evidence",
      effectiveVersion: "must-not-exist"
    })).toBe("补证或驳回结论不能携带生效版本");
  });

  it("marks an imported decision stale when the bound manifest facts change", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const benchmark = benchmarkEnvelope();
    const imported = importV7FormalContentAdjudication(initial, benchmark, attestation(benchmark));
    const changedManifest: V7FormalContentManifest = {
      ...V7_FORMAL_CONTENT_MANIFEST,
      sources: V7_FORMAL_CONTENT_MANIFEST.sources.map((source) => source.id === "feishu-fg-v3-r325" ? { ...source, revision: "326" } : source)
    };
    const status = getV7FormalContentAdjudicationStatus(imported.v7FormalContentAdjudications, changedManifest);

    expect(status.stage).toBe("stale-or-invalid");
    expect(status.decisions.find((item) => item.kind === "benchmark-profile")?.state).toBe("stale");
    expect(status.validationStatus).toBe("not-validated");
  });
});

describe("V7 formal calibration selection contract", () => {
  it("blocks selection while either authorized decision is missing", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const status = getV7FormalCalibrationSelectionStatus(
      initial.v7FormalContentAdjudications,
      initial.v7FormalCalibrationSelections,
      V7_FORMAL_CONTENT_MANIFEST,
      calibrationEvidenceContext
    );
    const envelope = calibrationSelectionEnvelope();
    const rejected = importV7FormalCalibrationSelection(seedFishingData, initial, envelope, {
      integrationId: "v7-formal-calibration-selection-adapter-v1",
      channel: "verified-server",
      authorityId: envelope.authorityId,
      payloadFingerprint: getV7FormalCalibrationSelectionEnvelopeFingerprint(envelope),
      verifiedAt: "2026-07-21T09:05:00.000Z"
    });

    expect(status.stage).toBe("blocked-by-authorized-decisions");
    expect(status.eligibleCandidateFields).toHaveLength(6);
    expect(status.manifestCandidateBindingsRemain).toBe(6);
    expect(rejected.v7FormalCalibrationSelections).toEqual([]);
    expect(rejected.logs[0].message).toContain("两个当前授权裁决尚未同时通过");
  });

  it("records a complete six-field selection without changing formal manifest states", () => {
    const approved = approvedDecisionState();
    const envelope = calibrationSelectionEnvelope();
    expect(validateV7FormalCalibrationSelectionEnvelope(
      envelope,
      approved.v7FormalContentAdjudications,
      V7_FORMAL_CONTENT_MANIFEST,
      calibrationEvidenceContext
    )).toBeNull();
    const record: V7FormalCalibrationSelectionRecord = {
      ...envelope,
      trust: "verified-server",
      importedAtDay: 1,
      importedAt: "2026-07-21T09:05:00.000Z",
      transportVerifiedAt: "2026-07-21T09:05:00.000Z"
    };
    const status = getV7FormalCalibrationSelectionStatus(
      approved.v7FormalContentAdjudications,
      [record],
      V7_FORMAL_CONTENT_MANIFEST,
      calibrationEvidenceContext
    );
    const sourceAudit = getV7FormalContentSourceAudit(seedFishingData);

    expect(status.stage).toBe("calibration-selection-recorded");
    expect(status.selectedFields).toHaveLength(6);
    expect(status.manifestCandidateBindingsRemain).toBe(6);
    expect(status.validationStatus).toBe("not-validated");
    expect(sourceAudit.counts.fieldsMapped).toBe(0);
    expect(sourceAudit.counts.formalReady).toBe(0);
  });

  it("rejects source-gap fields, changed source ranges, duplicate fields, and incomplete session windows", () => {
    const approved = approvedDecisionState();
    const envelope = calibrationSelectionEnvelope();
    const sourceGap: V7FormalCalibrationSelectionEnvelope = {
      ...envelope,
      fieldSelections: [{ ...envelope.fieldSelections[0], fieldId: "venue.theme_id" }]
    };
    expect(validateV7FormalCalibrationSelectionEnvelope(sourceGap, approved.v7FormalContentAdjudications)).toContain("不是当前 manifest 中可选择的 candidate 字段");

    const wrongRange: V7FormalCalibrationSelectionEnvelope = {
      ...envelope,
      fieldSelections: envelope.fieldSelections.map((item, index) => index === 0 ? { ...item, sourceRange: "错误范围!A1" } : item)
    };
    expect(validateV7FormalCalibrationSelectionEnvelope(wrongRange, approved.v7FormalContentAdjudications)).toContain("来源绑定与 manifest 不一致");

    const duplicateField: V7FormalCalibrationSelectionEnvelope = {
      ...envelope,
      fieldSelections: [envelope.fieldSelections[0], { ...envelope.fieldSelections[0], configId: "another-config-id" }]
    };
    expect(validateV7FormalCalibrationSelectionEnvelope(duplicateField, approved.v7FormalContentAdjudications)).toBe("calibration selection 的 config ID 或 field ID 重复/为空");

    const fiveSessions: V7FormalCalibrationSelectionEnvelope = {
      ...envelope,
      evidenceSnapshot: { ...envelope.evidenceSnapshot, standardSessionEvidenceIds: envelope.evidenceSnapshot.standardSessionEvidenceIds.slice(0, 5) }
    };
    expect(validateV7FormalCalibrationSelectionEnvelope(fiveSessions, approved.v7FormalContentAdjudications)).toBe("calibration selection 必须冻结 6–8 个不重复标准 Session");
  });

  it("rejects triggered stop conditions and marks changed evidence or decisions stale", () => {
    const approved = approvedDecisionState();
    const envelope = calibrationSelectionEnvelope();
    const stopped: V7FormalCalibrationSelectionEnvelope = {
      ...envelope,
      evidenceSnapshot: { ...envelope.evidenceSnapshot, triggeredStopConditionIds: ["full-set-tax"] }
    };
    expect(validateV7FormalCalibrationSelectionEnvelope(stopped, approved.v7FormalContentAdjudications)).toBe("仍有 V7 停止线触发，不能开始 calibrating");

    const wrongDecision: V7FormalCalibrationSelectionEnvelope = {
      ...envelope,
      decisionBindings: envelope.decisionBindings.map((item, index) => index === 0 ? { ...item, resultId: "stale-decision" } : item) as V7FormalCalibrationSelectionEnvelope["decisionBindings"]
    };
    expect(validateV7FormalCalibrationSelectionEnvelope(wrongDecision, approved.v7FormalContentAdjudications)).toBe("calibration selection 没有精确绑定两个当前授权裁决");

    const record: V7FormalCalibrationSelectionRecord = {
      ...envelope,
      trust: "verified-server",
      importedAtDay: 1,
      importedAt: "2026-07-21T09:05:00.000Z",
      transportVerifiedAt: "2026-07-21T09:05:00.000Z"
    };
    const status = getV7FormalCalibrationSelectionStatus(
      approved.v7FormalContentAdjudications,
      [record],
      V7_FORMAL_CONTENT_MANIFEST,
      { ...calibrationEvidenceContext, runtimeAuditFingerprint: "runtime-audit-fp-changed-002" }
    );
    expect(status.stage).toBe("stale-or-invalid");
    expect(status.selectionState).toBe("stale");
    expect(status.selectedFields).toEqual([]);
    expect(status.validationStatus).toBe("not-validated");
  });
});

describe("V7 formal per-field calibration evidence contract", () => {
  it("blocks evidence import without a current trusted calibration selection", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const envelope = calibrationEvidenceEnvelope();
    const rejected = importV7FormalCalibrationEvidence(seedFishingData, initial, envelope, {
      integrationId: "v7-formal-calibration-evidence-adapter-v1",
      channel: "verified-server",
      authorityId: envelope.authorityId,
      payloadFingerprint: getV7FormalCalibrationEvidenceEnvelopeFingerprint(envelope),
      verifiedAt: "2026-07-21T10:05:00.000Z"
    });

    expect(getV7FormalCalibrationEvidenceStatus(getV7FormalCalibrationSelectionStatus()).stage).toBe("blocked-by-calibration-selection");
    expect(rejected.v7FormalCalibrationEvidence).toEqual([]);
    expect(rejected.logs[0].message).toContain("当前没有有效 calibration selection");
  });

  it("freezes all six field packages and accepts an independent result only for config review", () => {
    const selectionStatus = calibrationSelectionStatus();
    const evidence = calibrationEvidenceRecords();
    evidence.forEach((record) => expect(validateV7FormalCalibrationEvidenceEnvelope(calibrationEvidenceEnvelope(evidence.indexOf(record)), selectionStatus)).toBeNull());
    const beforeReview = getV7FormalCalibrationEvidenceStatus(selectionStatus, evidence);
    expect(beforeReview.stage).toBe("evidence-packages-ready-awaiting-independent-review");
    expect(beforeReview.evidencedFields).toHaveLength(6);

    const reviewEnvelope = calibrationReviewEnvelope(evidence);
    expect(validateV7FormalCalibrationReviewEnvelope(reviewEnvelope, selectionStatus, evidence)).toBeNull();
    const review: V7FormalCalibrationReviewRecord = {
      ...reviewEnvelope,
      trust: "verified-server",
      importedAtDay: 1,
      importedAt: "2026-07-21T11:05:00.000Z",
      transportVerifiedAt: "2026-07-21T11:05:00.000Z"
    };
    const reviewed = getV7FormalCalibrationEvidenceStatus(selectionStatus, evidence, [review]);
    const sourceAudit = getV7FormalContentSourceAudit(seedFishingData);
    expect(reviewed.stage).toBe("independently-reviewed-awaiting-config-release");
    expect(reviewed.validationStatus).toBe("not-validated");
    expect(reviewed.independentlyReviewedFields).toHaveLength(6);
    expect(sourceAudit.counts.fieldsMapped).toBe(0);
    expect(sourceAudit.counts.formalReady).toBe(0);
  });

  it("rejects unordered distributions, fabricated threshold results, and risky pass verdicts", () => {
    const selectionStatus = calibrationSelectionStatus();
    const unordered = calibrationEvidenceEnvelope();
    unordered.metricDistributions[0].p75 = 8;
    expect(validateV7FormalCalibrationEvidenceEnvelope(unordered, selectionStatus)).toContain("分位数无序");

    const fabricated = calibrationEvidenceEnvelope();
    fabricated.thresholdResults[0].passed = false;
    expect(validateV7FormalCalibrationEvidenceEnvelope(fabricated, selectionStatus)).toBe("门槛结果与冻结分布不一致");

    const evidence = calibrationEvidenceRecords();
    evidence[0] = { ...evidence[0], unresolvedRisks: ["低熟练组仍缺少遮蔽物路线样本"] };
    const review = calibrationReviewEnvelope(evidence);
    expect(validateV7FormalCalibrationReviewEnvelope(review, selectionStatus, evidence)).toContain("仍有失败门槛、未决风险或停止线");
  });

  it("marks evidence and reviews stale when a later selection fingerprint is used", () => {
    const selectionStatus = calibrationSelectionStatus();
    const evidence = calibrationEvidenceRecords();
    const stale = { ...evidence[0], selectionFingerprint: "fp1-stale-selection" };
    const status = getV7FormalCalibrationEvidenceStatus(selectionStatus, [stale, ...evidence.slice(1)]);
    expect(status.stage).toBe("stale-or-invalid");
    expect(status.validationStatus).toBe("not-validated");
    expect(status.issue).toContain("当前 calibration selection");
  });
});

describe("V7 signed formal configuration release contract", () => {
  it("blocks release without a current independently reviewed calibration chain", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const selectionStatus = getV7FormalCalibrationSelectionStatus();
    const evidenceStatus = getV7FormalCalibrationEvidenceStatus(selectionStatus);
    const status = getV7FormalConfigReleaseStatus(selectionStatus, evidenceStatus);
    const target = formalTargetManifest();
    const envelope = formalReleaseEnvelope(target);
    const rejected = importV7FormalConfigRelease(seedFishingData, initial, envelope, target, {
      integrationId: "v7-formal-config-release-adapter-v1",
      channel: "verified-server",
      authorityId: envelope.authorityId,
      payloadFingerprint: getV7FormalConfigReleaseEnvelopeFingerprint(envelope),
      verifiedAt: "2026-07-21T12:05:00.000Z"
    });

    expect(status.stage).toBe("blocked-by-calibration-review");
    expect(status.activationStatus).toBe("not-active");
    expect(rejected.v7FormalConfigReleases).toEqual([]);
    expect(rejected.logs[0].message).toContain("逐字段证据尚未通过");
  });

  it("accepts a complete signed manifest but still waits for a deployment receipt", () => {
    const selectionStatus = calibrationSelectionStatus();
    const evidenceStatus = calibrationEvidenceReviewedStatus();
    const target = formalTargetManifest();
    const envelope = formalReleaseEnvelope(target);
    expect(validateV7FormalConfigReleaseEnvelope(envelope, selectionStatus, evidenceStatus, target)).toBeNull();
    const record: V7FormalConfigReleaseRecord = {
      ...envelope,
      trust: "verified-server",
      importedAtDay: 1,
      importedAt: "2026-07-21T12:05:00.000Z",
      transportVerifiedAt: "2026-07-21T12:05:00.000Z",
      activationState: "awaiting-deployment-receipt"
    };
    const status = getV7FormalConfigReleaseStatus(selectionStatus, evidenceStatus, [record]);
    const sourceAudit = getV7FormalContentSourceAudit(seedFishingData);

    expect(getV7FormalContentSourceAudit({ isSeedData: false }, target).stage).toBe("formal-config-ready");
    expect(status.stage).toBe("signed-release-recorded");
    expect(status.activationStatus).toBe("awaiting-deployment-receipt");
    expect(status.releasedFields).toHaveLength(6);
    expect(status.validationStatus).toBe("not-validated");
    expect(sourceAudit.counts.fieldsMapped).toBe(0);
    expect(sourceAudit.counts.formalReady).toBe(0);
  });

  it("rejects partial formal manifests, incomplete approvals, unsafe rollout, and partial field releases", () => {
    const selectionStatus = calibrationSelectionStatus();
    const evidenceStatus = calibrationEvidenceReviewedStatus();
    const target = formalTargetManifest();
    const envelope = formalReleaseEnvelope(target);

    expect(validateV7FormalConfigReleaseEnvelope(formalReleaseEnvelope(V7_FORMAL_CONTENT_MANIFEST), selectionStatus, evidenceStatus, V7_FORMAL_CONTENT_MANIFEST)).toContain("source gap");
    expect(validateV7FormalConfigReleaseEnvelope({ ...envelope, approvals: envelope.approvals.slice(0, 2) }, selectionStatus, evidenceStatus, target)).toContain("产品、数值与配置发布批准");
    expect(validateV7FormalConfigReleaseEnvelope({ ...envelope, rolloutPlan: { ...envelope.rolloutPlan, monitoredStopConditionIds: envelope.rolloutPlan.monitoredStopConditionIds.slice(1) } }, selectionStatus, evidenceStatus, target)).toContain("全部九条 V7 停止线");
    expect(validateV7FormalConfigReleaseEnvelope({ ...envelope, rolloutPlan: { ...envelope.rolloutPlan, stages: [envelope.rolloutPlan.stages[0], { ...envelope.rolloutPlan.stages[1], audiencePercent: 5 }, envelope.rolloutPlan.stages[2]] } }, selectionStatus, evidenceStatus, target)).toContain("严格递增");
    expect(validateV7FormalConfigReleaseEnvelope({ ...envelope, fieldBindings: envelope.fieldBindings.slice(0, 5) }, selectionStatus, evidenceStatus, target)).toContain("精确覆盖当前 calibration selection");
  });

  it("marks a signed release stale when its parent manifest changes", () => {
    const selectionStatus = calibrationSelectionStatus();
    const evidenceStatus = calibrationEvidenceReviewedStatus();
    const envelope = formalReleaseEnvelope();
    const record: V7FormalConfigReleaseRecord = {
      ...envelope,
      trust: "verified-server",
      importedAtDay: 1,
      importedAt: "2026-07-21T12:05:00.000Z",
      transportVerifiedAt: "2026-07-21T12:05:00.000Z",
      activationState: "awaiting-deployment-receipt"
    };
    const changedParent: V7FormalContentManifest = {
      ...V7_FORMAL_CONTENT_MANIFEST,
      sources: V7_FORMAL_CONTENT_MANIFEST.sources.map((source) => source.id === "feishu-fg-v3-r325" ? { ...source, revision: "326" } : source)
    };
    const status = getV7FormalConfigReleaseStatus(selectionStatus, evidenceStatus, [record], changedParent);
    expect(status.stage).toBe("stale-or-invalid");
    expect(status.activationStatus).toBe("not-active");
    expect(status.issue).toContain("父 manifest 已变化");
  });
});

describe("V7 formal deployment and rollout receipt contract", () => {
  it("blocks deployment receipts without a current signed release", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const releaseStatus = getV7FormalConfigReleaseStatus(getV7FormalCalibrationSelectionStatus(), getV7FormalCalibrationEvidenceStatus(getV7FormalCalibrationSelectionStatus()));
    const status = getV7FormalDeploymentStatus(releaseStatus);
    const envelope = deploymentReceiptEnvelope();
    const rejected = importV7FormalDeploymentReceipt(seedFishingData, initial, envelope, {
      integrationId: "v7-formal-deployment-receipt-adapter-v1",
      channel: "verified-server",
      authorityId: envelope.authorityId,
      payloadFingerprint: getV7FormalDeploymentReceiptEnvelopeFingerprint(envelope),
      verifiedAt: "2026-07-22T12:06:00.000Z"
    });

    expect(status.stage).toBe("blocked-by-signed-release");
    expect(status.activationStatus).toBe("not-active");
    expect(rejected.v7FormalDeploymentReceipts).toEqual([]);
    expect(rejected.logs[0].message).toContain("当前没有有效签名发布");
  });

  it("advances canary, expanded, and full only in signed order after each observation window", () => {
    const releaseStatus = formalReleaseStatus();
    const canary = deploymentReceiptRecord(0);
    expect(validateV7FormalDeploymentReceiptEnvelope(deploymentReceiptEnvelope(0), releaseStatus)).toBeNull();
    const canaryStatus = getV7FormalDeploymentStatus(releaseStatus, [canary]);
    expect(canaryStatus.stage).toBe("active-canary");
    expect(canaryStatus.activeAudiencePercent).toBe(10);
    expect(canaryStatus.validationStatus).toBe("partially-active");

    const expanded = deploymentReceiptRecord(1);
    expect(validateV7FormalDeploymentReceiptEnvelope(deploymentReceiptEnvelope(1), releaseStatus, [canary])).toBeNull();
    const expandedStatus = getV7FormalDeploymentStatus(releaseStatus, [expanded, canary]);
    expect(expandedStatus.stage).toBe("active-rollout");
    expect(expandedStatus.activeAudiencePercent).toBe(50);

    const full = deploymentReceiptRecord(2);
    expect(validateV7FormalDeploymentReceiptEnvelope(deploymentReceiptEnvelope(2), releaseStatus, [expanded, canary])).toBeNull();
    const fullStatus = getV7FormalDeploymentStatus(releaseStatus, [full, expanded, canary]);
    expect(fullStatus.stage).toBe("active-full");
    expect(fullStatus.validationStatus).toBe("active");
    expect(fullStatus.activeAudiencePercent).toBe(100);
    expect(fullStatus.activeFields).toHaveLength(6);
  });

  it("rejects skipped stages, short observation, tampered field revisions, and activated stop conditions", () => {
    const releaseStatus = formalReleaseStatus();
    expect(validateV7FormalDeploymentReceiptEnvelope(deploymentReceiptEnvelope(1), releaseStatus)).toContain("严格按签名灰度阶段顺序");

    const short = deploymentReceiptEnvelope(0);
    short.observationEndedAt = "2026-07-22T01:00:00.000Z";
    short.stopConditionSnapshots = short.stopConditionSnapshots.map((item) => ({ ...item, observedAt: short.observationEndedAt }));
    expect(validateV7FormalDeploymentReceiptEnvelope(short, releaseStatus)).toContain("最小观察窗口");

    const tampered = deploymentReceiptEnvelope(0);
    tampered.deployedFieldRevisions[0].activeRevision = "wrong-active-revision";
    expect(validateV7FormalDeploymentReceiptEnvelope(tampered, releaseStatus)).toContain("revision 或适配值指纹不匹配");

    const stopped = deploymentReceiptEnvelope(0, "activated", "full-set-tax");
    expect(validateV7FormalDeploymentReceiptEnvelope(stopped, releaseStatus)).toBe("命中停止线的阶段不能宣告 activated");
  });

  it("holds or rolls back on a triggered stop and prevents later expansion", () => {
    const releaseStatus = formalReleaseStatus();
    const canary = deploymentReceiptRecord(0);
    const held = deploymentReceiptRecord(1, "held", "route-dominance");
    expect(validateV7FormalDeploymentReceiptEnvelope(deploymentReceiptEnvelope(1, "held", "route-dominance"), releaseStatus, [canary])).toBeNull();
    const heldStatus = getV7FormalDeploymentStatus(releaseStatus, [held, canary]);
    expect(heldStatus.stage).toBe("held");
    expect(heldStatus.triggeredStopConditionIds).toEqual(["route-dominance"]);
    expect(validateV7FormalDeploymentReceiptEnvelope(deploymentReceiptEnvelope(1), releaseStatus, [held, canary])).toContain("不能继续追加激活阶段");

    const rolledBack = deploymentReceiptRecord(1, "rolled-back", "recovery-too-long");
    expect(validateV7FormalDeploymentReceiptEnvelope(deploymentReceiptEnvelope(1, "rolled-back", "recovery-too-long"), releaseStatus, [canary])).toBeNull();
    const rolledBackStatus = getV7FormalDeploymentStatus(releaseStatus, [rolledBack, canary]);
    expect(rolledBackStatus.stage).toBe("rolled-back");
    expect(rolledBackStatus.activeAudiencePercent).toBe(0);
    expect(rolledBackStatus.activeFields).toEqual([]);
    expect(rolledBackStatus.validationStatus).toBe("not-active");
  });

  it("requires the next deployment decision to bind the previous active stage trusted telemetry", () => {
    const releaseStatus = formalReleaseStatus();
    const canary = deploymentReceiptRecord(0);
    const clear = runtimeAggregateRecord(canary, "monitoring-clear");
    const expanded = deploymentReceiptEnvelope(1);
    expanded.telemetryAggregateBinding = {
      resultId: clear.resultId,
      resultFingerprint: getV7RuntimeTelemetryAggregateEnvelopeFingerprint(toV7RuntimeTelemetryAggregateEnvelope(clear)),
      observedDeploymentReceiptId: canary.receiptId,
      observedRolloutStageId: canary.rolloutStageId,
      verdict: clear.verdict
    };
    expanded.stopConditionSnapshots = expanded.stopConditionSnapshots.map((snapshot) => ({ ...snapshot, evidenceRefs: [clear.resultId, ...clear.bindings.map((binding) => binding.packageId)] }));
    expect(validateV7FormalDeploymentReceiptEnvelope(expanded, releaseStatus, [canary], [clear])).toBeNull();

    const missing = deploymentReceiptEnvelope(1);
    expect(validateV7FormalDeploymentReceiptEnvelope(missing, releaseStatus, [canary], [clear])).toContain("必须绑定上一 active stage");

    const hold = runtimeAggregateRecord(canary, "hold-required", "route-dominance");
    const held = deploymentReceiptEnvelope(1, "held", "route-dominance");
    held.telemetryAggregateBinding = {
      resultId: hold.resultId,
      resultFingerprint: getV7RuntimeTelemetryAggregateEnvelopeFingerprint(toV7RuntimeTelemetryAggregateEnvelope(hold)),
      observedDeploymentReceiptId: canary.receiptId,
      observedRolloutStageId: canary.rolloutStageId,
      verdict: hold.verdict
    };
    held.stopConditionSnapshots = held.stopConditionSnapshots.map((snapshot) => ({ ...snapshot, evidenceRefs: [hold.resultId, ...hold.bindings.map((binding) => binding.packageId)] }));
    expect(validateV7FormalDeploymentReceiptEnvelope(held, releaseStatus, [canary], [hold])).toBeNull();
    expect(validateV7FormalDeploymentReceiptEnvelope({ ...expanded, telemetryAggregateBinding: held.telemetryAggregateBinding }, releaseStatus, [canary], [hold])).toContain("继续扩量必须绑定 monitoring-clear");
  });

  it("accepts the fixture service signed deployment wire only after the trusted aggregate", () => {
    const release = formalReleaseEnvelope();
    const releaseStatus = formalReleaseStatus();
    const canaryEnvelope = deploymentReceiptEnvelope(0);
    const canary = deploymentReceiptRecord(0);
    const clear = runtimeAggregateRecord(canary, "monitoring-clear");
    const wire = buildV7FixtureDeploymentWire(release, [canaryEnvelope], toV7RuntimeTelemetryAggregateEnvelope(clear));
    expect(wire?.envelope).toMatchObject({ rolloutStageId: "expanded", audiencePercent: 50, outcome: "activated" });
    const decoded = decodeV7RuntimeTelemetrySyncWireResponse({
      schema: "buffetfishing-v7-runtime-telemetry-sync-wire-1",
      aggregate: null,
      deployment: wire
    });
    expect(decoded.issue).toBeNull();
    const imported = appendTrustedV7FormalDeploymentReceipt(wire!.envelope, wire!.attestation, releaseStatus, [canary], [clear], 3, wire!.attestation.verifiedAt);
    expect(imported.issue).toBeNull();
    expect(getV7FormalDeploymentStatus(releaseStatus, imported.records, [clear])).toMatchObject({ stage: "active-rollout", activeAudiencePercent: 50, completedStages: 2 });

    const tampered = structuredClone(wire!);
    tampered.envelope.audiencePercent = 100;
    expect(appendTrustedV7FormalDeploymentReceipt(tampered.envelope, tampered.attestation, releaseStatus, [canary], [clear], 3).issue).toContain("载荷完整性");
    expect(decodeV7RuntimeTelemetrySyncWireResponse({ schema: "buffetfishing-v7-runtime-telemetry-sync-wire-1", aggregate: null, deployment: { ...wire, clientApproval: true } }).wire).toBeNull();
  });
});

describe("V7 formal runtime configuration audience and provenance contract", () => {
  it("keeps seed provenance and rejects audience assignments without an active deployment", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const releaseStatus = getV7FormalConfigReleaseStatus(getV7FormalCalibrationSelectionStatus(), getV7FormalCalibrationEvidenceStatus(getV7FormalCalibrationSelectionStatus()));
    const deploymentStatus = getV7FormalDeploymentStatus(releaseStatus);
    const resolution = resolveV7FormalRuntimeConfig(releaseStatus, deploymentStatus, [], "2026-07-23T00:00:00.000Z");
    const envelope = audienceAssignmentEnvelope();
    const rejected = importV7FormalAudienceAssignment(seedFishingData, initial, envelope, {
      integrationId: "v7-formal-audience-assignment-adapter-v1",
      channel: "verified-server",
      authorityId: envelope.authorityId,
      payloadFingerprint: getV7FormalAudienceAssignmentEnvelopeFingerprint(envelope),
      verifiedAt: "2026-07-23T00:00:00.000Z"
    });

    expect(resolution.stage).toBe("seed-candidate");
    expect(resolution.readAuthorization).toBe("active-target-denied");
    expect(resolution.provenance.source).toBe("seed-candidate");
    expect(resolution.provenance.configRevision).toBe("runtime-seed-adapter-v2");
    expect(rejected.v7FormalAudienceAssignments).toEqual([]);
    expect(rejected.logs[0].message).toContain("当前没有可分配受众的可信 active 部署阶段");
  });

  it("authorizes only included anonymous canary buckets and exposes the full active provenance chain", () => {
    const releaseStatus = formalReleaseStatus();
    const canary = deploymentReceiptRecord(0);
    const deploymentStatus = getV7FormalDeploymentStatus(releaseStatus, [canary]);
    const included = audienceAssignmentRecord(canary, 999);
    expect(validateV7FormalAudienceAssignmentEnvelope(audienceAssignmentEnvelope(canary, 999), releaseStatus, deploymentStatus, "2026-07-23T00:00:00.000Z")).toBeNull();
    const active = resolveV7FormalRuntimeConfig(releaseStatus, deploymentStatus, [included], "2026-07-23T00:00:00.000Z");
    expect(active.stage).toBe("active-target-config");
    expect(active.readAuthorization).toBe("active-target-authorized");
    expect(active.provenance.source).toBe("active-release");
    expect(active.provenance.releaseId).toBe(formalReleaseEnvelope().releaseId);
    expect(active.provenance.deploymentReceiptId).toBe(canary.receiptId);
    expect(active.provenance.audienceAssignmentId).toBe(included.assignmentId);
    expect(active.provenance.targetManifestRef).toBe(formalReleaseEnvelope().targetManifestRef);
    expect(active.provenance.fieldRevisions).toHaveLength(6);

    const excluded = audienceAssignmentRecord(canary, 1000);
    const fallback = resolveV7FormalRuntimeConfig(releaseStatus, deploymentStatus, [excluded], "2026-07-23T00:00:00.000Z");
    expect(fallback.stage).toBe("audience-excluded");
    expect(fallback.readAuthorization).toBe("active-target-denied");
    expect(fallback.provenance.source).toBe("previous-active");
    expect(fallback.provenance.configRevision).toBe(formalReleaseEnvelope().rollbackPlan.rollbackRevision);
    expect(fallback.provenance.configArtifactFingerprint).toBe(formalReleaseEnvelope().rollbackPlan.rollbackConfigSnapshotFingerprint);
  });

  it("expires stale assignments and preserves existing included audiences while held", () => {
    const releaseStatus = formalReleaseStatus();
    const canary = deploymentReceiptRecord(0);
    const assignment = audienceAssignmentRecord(canary, 100);
    const canaryStatus = getV7FormalDeploymentStatus(releaseStatus, [canary]);
    const expired = resolveV7FormalRuntimeConfig(releaseStatus, canaryStatus, [assignment], "2026-09-23T00:00:00.000Z");
    expect(expired.stage).toBe("stale-or-invalid");
    expect(expired.provenance.source).toBe("previous-active");

    const held = deploymentReceiptRecord(1, "held", "route-dominance");
    const heldStatus = getV7FormalDeploymentStatus(releaseStatus, [held, canary]);
    const preserved = resolveV7FormalRuntimeConfig(releaseStatus, heldStatus, [assignment], "2026-07-24T00:00:00.000Z");
    expect(preserved.stage).toBe("active-target-config");
    expect(preserved.activeAudiencePercent).toBe(10);

    const afterHold: V7FormalAudienceAssignmentEnvelope = {
      ...audienceAssignmentEnvelope(canary, 101),
      assignmentId: "audience-after-hold",
      issuedAt: "2026-07-23T14:00:00.000Z",
      expiresAt: "2026-08-23T14:00:00.000Z"
    };
    expect(validateV7FormalAudienceAssignmentEnvelope(afterHold, releaseStatus, heldStatus, "2026-07-24T00:00:00.000Z")).toContain("held 后不能向新受众签发");
  });

  it("falls back after rollback and authorizes every eligible bucket only after full activation", () => {
    const releaseStatus = formalReleaseStatus();
    const canary = deploymentReceiptRecord(0);
    const rolledBack = deploymentReceiptRecord(1, "rolled-back", "recovery-too-long");
    const rollbackStatus = getV7FormalDeploymentStatus(releaseStatus, [rolledBack, canary]);
    const rollbackResolution = resolveV7FormalRuntimeConfig(releaseStatus, rollbackStatus, [audienceAssignmentRecord(canary, 1)], "2026-07-24T00:00:00.000Z");
    expect(rollbackResolution.stage).toBe("fallback-previous-active");
    expect(rollbackResolution.provenance.source).toBe("previous-active");
    expect(rollbackResolution.readAuthorization).toBe("active-target-denied");

    const expanded = deploymentReceiptRecord(1);
    const full = deploymentReceiptRecord(2);
    const fullStatus = getV7FormalDeploymentStatus(releaseStatus, [full, expanded, canary]);
    const highestEligibleBucket = audienceAssignmentRecord(full, 9999);
    const fullResolution = resolveV7FormalRuntimeConfig(releaseStatus, fullStatus, [highestEligibleBucket], "2026-07-26T00:00:00.000Z");
    expect(fullResolution.stage).toBe("active-target-config");
    expect(fullResolution.audienceState).toBe("included");
    expect(fullResolution.activeAudiencePercent).toBe(100);
  });
});
