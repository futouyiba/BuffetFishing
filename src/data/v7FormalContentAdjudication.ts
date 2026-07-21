import type {
  V7BenchmarkDurationProfileId,
  V7BenchmarkProfileDecision,
  V7FormalContentAdjudicationEnvelope,
  V7FormalContentAdjudicationRecord,
  V7FormalContentDecisionKind,
  V7FormalContentDecisionSourceRef,
  V7UnitAccountingDecision
} from "../domain/types";
import {
  V7_FORMAL_CONTENT_MANIFEST,
  type V7FormalContentManifest
} from "./v7FormalContentManifest";

export interface V7FormalContentDecisionRequirement {
  kind: V7FormalContentDecisionKind;
  label: string;
  conflictIds: string[];
  affectedFieldIds: string[];
  sourceRefs: V7FormalContentDecisionSourceRef[];
  nextGate: string;
}

export type V7FormalContentDecisionState =
  | "awaiting-authorized-result"
  | "approved"
  | "needs-more-evidence"
  | "rejected"
  | "stale"
  | "invalid-record";

export interface V7FormalContentDecisionStatus extends V7FormalContentDecisionRequirement {
  state: V7FormalContentDecisionState;
  latestResult: V7FormalContentAdjudicationRecord | null;
  issue: string | null;
}

export interface V7FormalContentAdjudicationStatus {
  schema: "buffetfishing-v7-formal-content-adjudication-status";
  manifestVersion: string;
  manifestFingerprint: string;
  stage:
    | "awaiting-authorized-decisions"
    | "partially-adjudicated"
    | "decisions-approved-awaiting-calibration"
    | "needs-more-evidence"
    | "rejected"
    | "stale-or-invalid";
  validationStatus: "not-validated";
  candidateBindingsRemain: number;
  decisions: V7FormalContentDecisionStatus[];
  counts: {
    required: number;
    approved: number;
    awaiting: number;
    unresolved: number;
  };
  summary: string;
}

export const V7_FORMAL_CONTENT_DECISION_REQUIREMENTS: V7FormalContentDecisionRequirement[] = [
  {
    kind: "benchmark-profile",
    label: "W5 基准 profile",
    conflictIds: ["w5-duration-profile-conflict-r325-r6833"],
    affectedFieldIds: ["fish.weight_distribution", "fight.duration_distribution", "fight.behavior_profile"],
    sourceRefs: [
      { sourceId: "feishu-fg-v3-r325", sourceRevision: "325", sourceRange: "重量段定义!A6:F6" },
      { sourceId: "feishu-fg-v3-r325", sourceRevision: "325", sourceRange: "主控锚点!A15:F17" },
      { sourceId: "feishu-fg-v3-r325", sourceRevision: "325", sourceRange: "单位时间条数计算!A14:P16" },
      { sourceId: "feishu-fg-v3-r325", sourceRevision: "325", sourceRange: "目标鱼玩法类型!A4:D4" },
      { sourceId: "feishu-numeric-master-r6833", sourceRevision: "6833", sourceRange: "搏鱼时间!A8:F8" },
      { sourceId: "feishu-numeric-master-r6833", sourceRevision: "6833", sourceRange: "搏鱼时间!A28:F28" },
      { sourceId: "feishu-numeric-master-r6833", sourceRevision: "6833", sourceRange: "鱼总表-钓法!B278:S280" }
    ],
    nextGate: "授权选择角色、钓具、篮子与计时口径后，另行评审哪些字段进入 calibrating。"
  },
  {
    kind: "unit-accounting",
    label: "W5 单位与分账",
    conflictIds: ["w5-output-unit-contract-r325-r6833"],
    affectedFieldIds: ["economy.repair_cost", "economy.session_output", "economy.reward_budget"],
    sourceRefs: [
      { sourceId: "feishu-fg-v3-r325", sourceRevision: "325", sourceRange: "维修消耗明细!A14:O16" },
      { sourceId: "feishu-fg-v3-r325", sourceRevision: "325", sourceRange: "可重复收益!A14:G16" },
      { sourceId: "feishu-fg-v3-r325", sourceRevision: "325", sourceRange: "主控锚点!A15:N17" },
      { sourceId: "feishu-numeric-master-r6833", sourceRevision: "6833", sourceRange: "鱼总表-钓法!B278:S280" },
      { sourceId: "feishu-numeric-master-r6833", sourceRevision: "6833", sourceRange: "鱼市产出!B32:I32" }
    ],
    nextGate: "授权单位换算、完整时间分母与四本账边界后，另行生成校准配置。"
  }
];

export const V7_BENCHMARK_DURATION_PROFILES: Record<V7BenchmarkDurationProfileId, {
  sourceId: string;
  sourceRevision: string;
  sourceRange: string;
  successDurationSeconds: number;
}> = {
  "v3-standard-basket-42s": {
    sourceId: "feishu-fg-v3-r325",
    sourceRevision: "325",
    sourceRange: "主控锚点!A15:F17",
    successDurationSeconds: 42
  },
  "master-standard-rod-44s": {
    sourceId: "feishu-numeric-master-r6833",
    sourceRevision: "6833",
    sourceRange: "搏鱼时间!A8:F8",
    successDurationSeconds: 44
  },
  "master-progressive-tackle-14.2s": {
    sourceId: "feishu-numeric-master-r6833",
    sourceRevision: "6833",
    sourceRange: "搏鱼时间!A28:F28",
    successDurationSeconds: 14.2
  },
  "master-lure-basket-36.8s": {
    sourceId: "feishu-numeric-master-r6833",
    sourceRevision: "6833",
    sourceRange: "鱼总表-钓法!B278:S280",
    successDurationSeconds: 36.8
  },
  "master-lure-basket-46s": {
    sourceId: "feishu-numeric-master-r6833",
    sourceRevision: "6833",
    sourceRange: "鱼总表-钓法!B278:S280",
    successDurationSeconds: 46
  }
};

function canonicalJson(value: unknown): string {
  function normalize(item: unknown): unknown {
    if (Array.isArray(item)) return item.map(normalize);
    if (item && typeof item === "object") {
      return Object.fromEntries(Object.entries(item as Record<string, unknown>)
        .filter(([, entry]) => entry !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, normalize(entry)]));
    }
    return item;
  }
  return JSON.stringify(normalize(value));
}

function fingerprint(value: unknown): string {
  const serialized = canonicalJson(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fp1-${(hash >>> 0).toString(16).padStart(8, "0")}-${serialized.length}`;
}

function sortedUnique(values: string[]): string[] | null {
  const cleaned = values.map((value) => value.trim());
  if (cleaned.some((value) => !value) || new Set(cleaned).size !== cleaned.length) return null;
  return [...cleaned].sort();
}

function sameStringSet(actual: string[], expected: string[]): boolean {
  const normalized = sortedUnique(actual);
  return Boolean(normalized && canonicalJson(normalized) === canonicalJson([...expected].sort()));
}

function sourceRefKey(ref: V7FormalContentDecisionSourceRef): string {
  return `${ref.sourceId}|${ref.sourceRevision}|${ref.sourceRange}`;
}

function substantive(value: string, minimum = 4): boolean {
  return value.trim().length >= minimum;
}

/** Fingerprint only the source/config facts whose change must invalidate a prior decision. */
export function getV7FormalContentManifestFingerprint(manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST): string {
  return fingerprint({
    schema: manifest.schema,
    version: manifest.version,
    sources: manifest.sources.map(({ id, revision, authority }) => ({ id, revision, authority })),
    packages: manifest.packages.map((item) => ({
      id: item.id,
      requiredFields: item.requiredFields,
      fieldBindings: item.fieldBindings.map(({ fieldId, sourceId, sourceRange, sourceRevision, valueState }) => ({ fieldId, sourceId, sourceRange, sourceRevision, valueState })),
      sourceConflicts: item.sourceConflicts
    }))
  });
}

export function getV7FormalContentAdjudicationEnvelopeFingerprint(envelope: V7FormalContentAdjudicationEnvelope): string {
  return fingerprint(envelope);
}

export function getV7FormalContentAdjudicationRecordEnvelopeFingerprint(record: V7FormalContentAdjudicationRecord): string {
  const {
    trust: _trust,
    importedAtDay: _importedAtDay,
    importedAt: _importedAt,
    transportVerifiedAt: _transportVerifiedAt,
    ...envelope
  } = record;
  return getV7FormalContentAdjudicationEnvelopeFingerprint(envelope);
}

function validateCommonDecision(
  envelope: V7FormalContentAdjudicationEnvelope,
  manifest: V7FormalContentManifest
): string | null {
  if (envelope.schemaVersion !== 1) return "不支持的正式内容裁决 schema";
  if (envelope.decision.kind !== envelope.decisionKind) return "裁决类型与载荷类型不一致";
  if (!substantive(envelope.resultId, 2) || !substantive(envelope.authorityId, 2) || !substantive(envelope.authorityName)) return "结果 ID 或授权机构不完整";
  if (!substantive(envelope.approvalRef, 2) || !substantive(envelope.rationale)) return "批准引用或裁决理由不完整";
  if (!Number.isFinite(Date.parse(envelope.issuedAt))) return "裁决签发时间无效";
  if (envelope.manifestVersion !== manifest.version || envelope.manifestFingerprint !== getV7FormalContentManifestFingerprint(manifest)) return "裁决绑定的来源清单版本或指纹已变化";
  if (envelope.verdict === "approved" && !substantive(envelope.effectiveVersion ?? "", 2)) return "通过结论必须包含生效版本";
  if (envelope.verdict !== "approved" && envelope.effectiveVersion !== null) return "补证或驳回结论不能携带生效版本";
  if (!sortedUnique(envelope.evidenceIds)?.length) return "裁决必须引用至少一条不重复证据";

  const requirement = V7_FORMAL_CONTENT_DECISION_REQUIREMENTS.find((item) => item.kind === envelope.decisionKind);
  if (!requirement) return "未知的正式内容裁决类型";
  if (!sameStringSet(envelope.conflictIds, requirement.conflictIds)) return "裁决没有精确绑定对应冲突";
  if (!sameStringSet(envelope.affectedFieldIds, requirement.affectedFieldIds)) return "裁决影响字段与合同不一致";
  const actualSourceRefs = envelope.sourceRefs.map(sourceRefKey);
  const expectedSourceRefs = requirement.sourceRefs.map(sourceRefKey);
  if (!sameStringSet(actualSourceRefs, expectedSourceRefs)) return "裁决没有精确绑定要求的 revision / range";
  const manifestSourceById = new Map(manifest.sources.map((source) => [source.id, source]));
  if (envelope.sourceRefs.some((ref) => manifestSourceById.get(ref.sourceId)?.revision !== ref.sourceRevision)) return "裁决来源 revision 与清单不一致";
  return null;
}

function validPressureMapping(mapping: V7BenchmarkProfileDecision["pressureMapping"] | V7UnitAccountingDecision["pressureMapping"]): boolean {
  return mapping.v3WeightSegment === 5
    && mapping.masterExternalSegment === "W2"
    && mapping.masterInternalTier === "T5"
    && mapping.projectStageIsSourceSegment === false;
}

function validateBenchmarkDecision(decision: V7BenchmarkProfileDecision): string | null {
  if (decision.projectStage !== "W5" || !validPressureMapping(decision.pressureMapping)) return "W5 / V3 段 5 / 外显 W2 / 内部 T5 的映射不完整";
  if (decision.pressureMapping.baselineWeightKg !== 2.4
    || canonicalJson(decision.pressureMapping.expectedWeightRangeKg) !== canonicalJson([1.9, 3.1])
    || decision.pressureMapping.standardLoadKgf !== 3) return "2.4 kg 压力窗与来源锚点不一致";
  if (![decision.actorProfileId, decision.tackleProfileId, decision.basketProfileId].every((value) => substantive(value, 2))) return "角色、钓具或篮子 profile 未明确";
  const selected = V7_BENCHMARK_DURATION_PROFILES[decision.selectedDurationProfileId];
  if (!selected || Math.abs(decision.successDurationSeconds - selected.successDurationSeconds) > 0.0001) return "成功时长与所选来源 profile 不一致";
  if (decision.failedDurationSeconds !== 25) return "失败时长必须显式绑定当前 V3 25 秒候选";
  if (![decision.timingStartEvent, decision.timingEndEvent, decision.successDefinition, decision.failureDefinition].every((value) => substantive(value))) return "计时起止或成功/失败定义不完整";
  return null;
}

const UNIT_CONVERSION_SOURCES = {
  "economy.repair_cost": { sourceId: "feishu-fg-v3-r325", sourceRevision: "325", sourceRange: "维修消耗明细!A14:O16" },
  "economy.session_output": { sourceId: "feishu-fg-v3-r325", sourceRevision: "325", sourceRange: "可重复收益!A14:G16；主控锚点!A15:N17" },
  "economy.reward_budget": { sourceId: "feishu-numeric-master-r6833", sourceRevision: "6833", sourceRange: "鱼市产出!B32:I32" }
} as const;

function validateUnitAccountingDecision(decision: V7UnitAccountingDecision): string | null {
  if (decision.projectStage !== "W5" || !validPressureMapping(decision.pressureMapping)) return "W5 与两张源表的段位映射不完整";
  const expectedFields = Object.keys(UNIT_CONVERSION_SOURCES);
  if (!sameStringSet(decision.conversions.map((item) => item.fieldId), expectedFields)) return "单位合同必须逐项覆盖维修、循环产出与奖励预算";
  for (const conversion of decision.conversions) {
    const expected = UNIT_CONVERSION_SOURCES[conversion.fieldId];
    if (conversion.sourceId !== expected.sourceId || conversion.sourceRevision !== expected.sourceRevision || conversion.sourceRange !== expected.sourceRange) return `${conversion.fieldId} 的换算来源不一致`;
    if (!substantive(conversion.sourceUnit, 2) || conversion.targetCurrencyUnit !== "web-gold") return `${conversion.fieldId} 的源单位或目标单位不完整`;
    if (!Number.isFinite(conversion.scaleNumerator) || conversion.scaleNumerator <= 0 || !Number.isFinite(conversion.scaleDenominator) || conversion.scaleDenominator <= 0) return `${conversion.fieldId} 的换算比例无效`;
    if (!conversion.validRange.every(Number.isFinite) || conversion.validRange[0] > conversion.validRange[1]) return `${conversion.fieldId} 的有效范围无效`;
    const ledgers = sortedUnique(conversion.targetLedgers);
    if (!ledgers?.length) return `${conversion.fieldId} 未指定目标账本`;
    if ((conversion.fieldId === "economy.reward_budget") === ledgers.includes("LOOP")) return "奖励预算必须与 LOOP 分账，维修和循环产出必须进入 LOOP";
    if (conversion.fieldId !== "economy.reward_budget" && canonicalJson(ledgers) !== canonicalJson(["LOOP"])) return `${conversion.fieldId} 只能进入 LOOP 账`;
    if (conversion.fieldId === "economy.reward_budget" && ledgers.some((ledger) => ledger !== "GROWTH" && ledger !== "DAILY")) return "奖励预算只能明确进入 GROWTH 或 DAILY";
  }
  const expectedComponents = ["T_context", "T_decision", "T_switch", "T_setup", "T_attempt", "T_handling", "T_recovery", "T_idle_active"];
  if (decision.timeContract.loopDenominator !== "T_loop_active"
    || decision.timeContract.sessionDenominator !== "T_session"
    || canonicalJson(decision.timeContract.standardSessionMinutes) !== canonicalJson([45, 60])
    || canonicalJson(decision.timeContract.activeComponents) !== canonicalJson(expectedComponents)) return "完整时间分母不符合 G4 合同";
  const invariants = decision.accountingInvariants;
  if (canonicalJson(invariants.ledgers) !== canonicalJson(["LOOP", "GROWTH", "DAILY", "KNOWLEDGE_IDENTITY"])
    || !invariants.oneTimeRewardsExcludedFromLoop
    || !invariants.dailyRewardsExcludedFromLoop
    || !invariants.cashAndAssetsSeparated
    || !invariants.durabilityNotDoubleCounted) return "四本账或现金/资产去重边界不完整";
  const basketIds = [...decision.basketGradeMapping.v3BasketIds, ...decision.basketGradeMapping.masterValueGradeIds];
  if (basketIds.some((id) => !substantive(id, 2))
    || new Set(decision.basketGradeMapping.v3BasketIds).size !== 3
    || new Set(decision.basketGradeMapping.masterValueGradeIds).size !== 4
    || !substantive(decision.basketGradeMapping.mappingRationale)) return "三篮与四价值等级的映射不完整";
  return null;
}

export function validateV7FormalContentAdjudicationEnvelope(
  envelope: V7FormalContentAdjudicationEnvelope,
  manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST
): string | null {
  const commonIssue = validateCommonDecision(envelope, manifest);
  if (commonIssue) return commonIssue;
  return envelope.decision.kind === "benchmark-profile"
    ? validateBenchmarkDecision(envelope.decision)
    : validateUnitAccountingDecision(envelope.decision);
}

export function getV7FormalContentAdjudicationStatus(
  records: V7FormalContentAdjudicationRecord[] = [],
  manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST
): V7FormalContentAdjudicationStatus {
  const manifestFingerprint = getV7FormalContentManifestFingerprint(manifest);
  const decisions = V7_FORMAL_CONTENT_DECISION_REQUIREMENTS.map((requirement): V7FormalContentDecisionStatus => {
    const latestResult = records.find((record) => record.decisionKind === requirement.kind) ?? null;
    if (!latestResult) return { ...requirement, state: "awaiting-authorized-result", latestResult: null, issue: null };
    if (latestResult.trust !== "verified-server") return { ...requirement, state: "invalid-record", latestResult, issue: "记录没有可信传输证明" };
    const issue = validateV7FormalContentAdjudicationEnvelope(latestResult, manifest);
    if (issue) return {
      ...requirement,
      state: issue.includes("清单版本或指纹") ? "stale" : "invalid-record",
      latestResult,
      issue
    };
    return { ...requirement, state: latestResult.verdict, latestResult, issue: null };
  });
  const approved = decisions.filter((item) => item.state === "approved").length;
  const awaiting = decisions.filter((item) => item.state === "awaiting-authorized-result").length;
  const unresolved = decisions.length - approved;
  const stage: V7FormalContentAdjudicationStatus["stage"] = decisions.some((item) => item.state === "stale" || item.state === "invalid-record")
    ? "stale-or-invalid"
    : decisions.some((item) => item.state === "rejected")
      ? "rejected"
      : decisions.some((item) => item.state === "needs-more-evidence")
        ? "needs-more-evidence"
        : approved === decisions.length
          ? "decisions-approved-awaiting-calibration"
          : approved > 0
            ? "partially-adjudicated"
            : "awaiting-authorized-decisions";
  const candidateBindingsRemain = manifest.packages.reduce((sum, item) => sum + item.fieldBindings.filter((binding) => binding.valueState === "candidate" || binding.valueState === "calibrating").length, 0);
  const summary = stage === "decisions-approved-awaiting-calibration"
    ? `两个授权口径裁决均已绑定当前清单；${candidateBindingsRemain} 条来源绑定仍保持 candidate，下一步只能另行选择 calibrating 字段。`
    : stage === "partially-adjudicated"
      ? `已完成 ${approved}/2 个授权口径裁决；未完成的合同继续阻止候选字段进入 calibrating。`
      : stage === "needs-more-evidence"
        ? "授权结果要求补证；当前冲突未解除，所有候选字段保持原状态。"
        : stage === "rejected"
          ? "至少一个授权口径被驳回；不得继续生成正式适配或缩放运行值。"
          : stage === "stale-or-invalid"
            ? "已有裁决与当前来源清单不一致或记录无效；必须重新经过可信适配层。"
            : "两个口径合同均等待可信授权结果；本地没有创建、编辑或批准入口。";
  return {
    schema: "buffetfishing-v7-formal-content-adjudication-status",
    manifestVersion: manifest.version,
    manifestFingerprint,
    stage,
    validationStatus: "not-validated",
    candidateBindingsRemain,
    decisions,
    counts: { required: decisions.length, approved, awaiting, unresolved },
    summary
  };
}
