import type {
  V7FormalCalibrationDecisionBinding,
  V7FormalCalibrationEvidenceType,
  V7FormalCalibrationFieldSelection,
  V7FormalCalibrationSelectionEnvelope,
  V7FormalCalibrationSelectionRecord,
  V7FormalContentAdjudicationRecord
} from "../domain/types";
import {
  getV7FormalContentAdjudicationRecordEnvelopeFingerprint,
  getV7FormalContentAdjudicationStatus,
  getV7FormalContentManifestFingerprint,
  V7_FORMAL_CONTENT_DECISION_REQUIREMENTS
} from "./v7FormalContentAdjudication";
import { V7_FORMAL_CONTENT_MANIFEST, type V7FormalContentManifest } from "./v7FormalContentManifest";

export interface V7FormalCalibrationCurrentEvidenceContext {
  runtimeAuditFingerprint: string;
  standardSessionEvidenceIds: string[];
  playerStudyResultId: string | null;
  playerStudyEnvelopeFingerprint: string | null;
  playerStudyVerdict: "player-evidence-supported" | "needs-more-evidence" | "stop-condition-triggered" | null;
  independentStudyStage: "not-integrated" | "awaiting-independent-result" | "independently-reviewed" | "needs-more-evidence" | "stop-condition-triggered" | "stale";
  triggeredStopConditionIds: string[];
}

export interface V7FormalCalibrationRuntimeAuditSnapshot {
  stage: string;
  validationStatus: string;
  counts: Record<string, number>;
  stopConditions: Array<{ id: string; state: string; sourceIds: string[] }>;
}

export interface V7FormalCalibrationApprovedDecisionContext {
  ready: boolean;
  manifestFingerprint: string;
  bindings: V7FormalCalibrationDecisionBinding[];
  reason: string;
}

export type V7FormalCalibrationSelectionState = "blocked" | "awaiting-selection" | "selected" | "stale" | "invalid-record";

export interface V7FormalCalibrationSelectionStatus {
  schema: "buffetfishing-v7-formal-calibration-selection-status";
  stage: "blocked-by-authorized-decisions" | "awaiting-calibration-selection" | "calibration-selection-recorded" | "stale-or-invalid";
  validationStatus: "not-validated";
  selectionState: V7FormalCalibrationSelectionState;
  manifestVersion: string;
  manifestFingerprint: string;
  eligibleCandidateFields: string[];
  selectedFields: string[];
  manifestCandidateBindingsRemain: number;
  latestSelection: V7FormalCalibrationSelectionRecord | null;
  issue: string | null;
  decisionContext: V7FormalCalibrationApprovedDecisionContext;
  summary: string;
}

interface FieldCalibrationRequirement {
  ownerDomain: V7FormalCalibrationFieldSelection["ownerDomain"];
  unit: string;
  requiredEvidenceTypes: V7FormalCalibrationEvidenceType[];
}

const FIELD_CALIBRATION_REQUIREMENTS: Record<string, FieldCalibrationRequirement> = {
  "fish.weight_distribution": {
    ownerDomain: "fish-content",
    unit: "kg-distribution",
    requiredEvidenceTypes: ["benchmark-operation", "session-distribution"]
  },
  "fight.duration_distribution": {
    ownerDomain: "fight",
    unit: "seconds-distribution",
    requiredEvidenceTypes: ["benchmark-operation", "session-distribution"]
  },
  "fight.behavior_profile": {
    ownerDomain: "fight",
    unit: "behavior-profile",
    requiredEvidenceTypes: ["benchmark-operation", "session-distribution", "information-understanding"]
  },
  "economy.repair_cost": {
    ownerDomain: "economy",
    unit: "web-gold",
    requiredEvidenceTypes: ["economy-simulation", "session-distribution"]
  },
  "economy.session_output": {
    ownerDomain: "economy",
    unit: "web-gold-per-T_loop_active-hour",
    requiredEvidenceTypes: ["economy-simulation", "session-distribution"]
  },
  "economy.reward_budget": {
    ownerDomain: "economy",
    unit: "web-gold-by-ledger",
    requiredEvidenceTypes: ["economy-simulation", "session-distribution", "information-understanding"]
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

function substantive(value: string, minimum = 4): boolean {
  return value.trim().length >= minimum;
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

function toSelectionEnvelope(record: V7FormalCalibrationSelectionRecord): V7FormalCalibrationSelectionEnvelope {
  const {
    trust: _trust,
    importedAtDay: _importedAtDay,
    importedAt: _importedAt,
    transportVerifiedAt: _transportVerifiedAt,
    ...envelope
  } = record;
  return envelope;
}

export function getV7FormalCalibrationRuntimeAuditFingerprint(snapshot: V7FormalCalibrationRuntimeAuditSnapshot): string {
  return fingerprint(snapshot);
}

export function getV7FormalCalibrationSelectionEnvelopeFingerprint(envelope: V7FormalCalibrationSelectionEnvelope): string {
  return fingerprint(envelope);
}

export function getV7FormalCalibrationApprovedDecisionContext(
  records: V7FormalContentAdjudicationRecord[],
  manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST
): V7FormalCalibrationApprovedDecisionContext {
  const status = getV7FormalContentAdjudicationStatus(records, manifest);
  const bindings = status.decisions.flatMap((decision): V7FormalCalibrationDecisionBinding[] => {
    const result = decision.latestResult;
    if (decision.state !== "approved" || !result?.effectiveVersion) return [];
    return [{
      decisionKind: decision.kind,
      resultId: result.resultId,
      envelopeFingerprint: getV7FormalContentAdjudicationRecordEnvelopeFingerprint(result),
      approvalRef: result.approvalRef,
      effectiveVersion: result.effectiveVersion
    }];
  });
  const ready = status.stage === "decisions-approved-awaiting-calibration" && bindings.length === 2;
  return {
    ready,
    manifestFingerprint: status.manifestFingerprint,
    bindings,
    reason: ready
      ? "两个当前授权裁决均通过，可由可信配置服务选择 calibrating 字段。"
      : `当前授权裁决为 ${status.counts.approved}/${status.counts.required}；未同时通过前不能生成 calibration selection。`
  };
}

function validateDecisionBindings(
  envelope: V7FormalCalibrationSelectionEnvelope,
  context: V7FormalCalibrationApprovedDecisionContext
): string | null {
  if (!context.ready) return "两个当前授权裁决尚未同时通过";
  const key = (binding: V7FormalCalibrationDecisionBinding) => `${binding.decisionKind}|${binding.resultId}|${binding.envelopeFingerprint}|${binding.approvalRef}|${binding.effectiveVersion}`;
  if (!sameStringSet(envelope.decisionBindings.map(key), context.bindings.map(key))) return "calibration selection 没有精确绑定两个当前授权裁决";
  return null;
}

function candidateBindings(manifest: V7FormalContentManifest) {
  return manifest.packages.flatMap((item) => item.fieldBindings
    .filter((binding) => binding.valueState === "candidate")
    .map((binding) => ({ packageId: item.id, binding })));
}

function validateEvidenceSnapshot(
  envelope: V7FormalCalibrationSelectionEnvelope,
  currentEvidence: V7FormalCalibrationCurrentEvidenceContext | null
): string | null {
  const snapshot = envelope.evidenceSnapshot;
  const sessions = sortedUnique(snapshot.standardSessionEvidenceIds);
  if (!sessions || sessions.length < 6 || sessions.length > 8) return "calibration selection 必须冻结 6–8 个不重复标准 Session";
  const calibrationEvidence = sortedUnique(snapshot.calibrationEvidenceIds);
  if (!calibrationEvidence?.length) return "calibration selection 缺少标杆、模拟或理解证据";
  if (!substantive(snapshot.runtimeAuditFingerprint, 8)
    || snapshot.runtimeStage !== "runtime-package-ready"
    || snapshot.runtimeValidationStatus !== "not-validated") return "运行审计快照不完整或越权宣告 validated";
  if (!substantive(snapshot.playerStudyResultId, 2)
    || !substantive(snapshot.playerStudyEnvelopeFingerprint, 8)
    || snapshot.playerStudyVerdict !== "player-evidence-supported"
    || snapshot.independentStudyStage !== "independently-reviewed") return "玩家样本没有绑定可信独立复核通过结果";
  if (snapshot.triggeredStopConditionIds.length !== 0) return "仍有 V7 停止线触发，不能开始 calibrating";
  if (!currentEvidence) return null;
  if (snapshot.runtimeAuditFingerprint !== currentEvidence.runtimeAuditFingerprint) return "运行审计已变化，selection 证据快照过期";
  if (!sessions.every((id) => currentEvidence.standardSessionEvidenceIds.includes(id))) return "selection 引用的标准 Session 已不在当前证据窗口";
  if (snapshot.playerStudyResultId !== currentEvidence.playerStudyResultId
    || snapshot.playerStudyEnvelopeFingerprint !== currentEvidence.playerStudyEnvelopeFingerprint
    || currentEvidence.playerStudyVerdict !== "player-evidence-supported"
    || currentEvidence.independentStudyStage !== "independently-reviewed") return "玩家研究结果已变化或不再支持校准";
  if (currentEvidence.triggeredStopConditionIds.length !== 0) return "当前 V7 审计已经触发停止线";
  return null;
}

function validateFieldSelection(
  selection: V7FormalCalibrationFieldSelection,
  envelope: V7FormalCalibrationSelectionEnvelope,
  manifest: V7FormalContentManifest,
  decisionContext: V7FormalCalibrationApprovedDecisionContext
): string | null {
  const candidate = candidateBindings(manifest).find((item) => item.binding.fieldId === selection.fieldId);
  if (!candidate) return `${selection.fieldId} 不是当前 manifest 中可选择的 candidate 字段`;
  if (selection.packageId !== candidate.packageId) return `${selection.fieldId} 的内容包不一致`;
  if (selection.fromState !== "candidate" || selection.toState !== "calibrating") return `${selection.fieldId} 只能从 candidate 进入 calibrating`;
  if (selection.sourceId !== candidate.binding.sourceId
    || selection.sourceRevision !== candidate.binding.sourceRevision
    || selection.sourceRange !== candidate.binding.sourceRange) return `${selection.fieldId} 的来源绑定与 manifest 不一致`;
  const requirement = FIELD_CALIBRATION_REQUIREMENTS[selection.fieldId];
  if (!requirement) return `${selection.fieldId} 没有 calibration 责任合同`;
  if (selection.ownerDomain !== requirement.ownerDomain || selection.unit !== requirement.unit) return `${selection.fieldId} 的 owner 或 unit 不符合责任合同`;
  const decisionKind = V7_FORMAL_CONTENT_DECISION_REQUIREMENTS.find((item) => item.affectedFieldIds.includes(selection.fieldId))?.kind;
  const decisionBinding = decisionContext.bindings.find((item) => item.decisionKind === decisionKind);
  if (!decisionBinding || selection.decisionResultId !== decisionBinding.resultId) return `${selection.fieldId} 没有绑定负责它的授权裁决`;
  if (![selection.configId, selection.validRange, selection.designIntent, selection.successCriteria, selection.stopCriteria].every((value) => substantive(value))) return `${selection.fieldId} 的配置元数据、通过门或停止门不完整`;
  if (!sortedUnique(selection.telemetryFields)?.length) return `${selection.fieldId} 没有可追溯遥测字段`;
  const refKeys = selection.evidenceRefs.map((ref) => `${ref.type}|${ref.evidenceId}`);
  if (!sortedUnique(refKeys)?.length) return `${selection.fieldId} 没有不重复校准证据`;
  const actualTypes = selection.evidenceRefs.map((ref) => ref.type);
  if (!requirement.requiredEvidenceTypes.every((type) => actualTypes.includes(type))) return `${selection.fieldId} 缺少要求的证据类型`;
  const allowedSessionIds = new Set(envelope.evidenceSnapshot.standardSessionEvidenceIds);
  const allowedCalibrationIds = new Set(envelope.evidenceSnapshot.calibrationEvidenceIds);
  if (selection.evidenceRefs.some((ref) => ref.type === "session-distribution" ? !allowedSessionIds.has(ref.evidenceId) : !allowedCalibrationIds.has(ref.evidenceId))) return `${selection.fieldId} 引用了冻结快照之外的证据`;
  return null;
}

export function validateV7FormalCalibrationSelectionEnvelope(
  envelope: V7FormalCalibrationSelectionEnvelope,
  adjudicationRecords: V7FormalContentAdjudicationRecord[],
  manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST,
  currentEvidence: V7FormalCalibrationCurrentEvidenceContext | null = null
): string | null {
  if (envelope.schemaVersion !== 1) return "不支持的 calibration selection schema";
  if (![envelope.selectionId, envelope.authorityId, envelope.authorityName, envelope.approvalRef, envelope.calibrationVersion, envelope.rationale].every((value) => substantive(value, 2))) return "selection ID、授权来源、批准引用、校准版本或理由不完整";
  if (!Number.isFinite(Date.parse(envelope.issuedAt))) return "calibration selection 签发时间无效";
  const manifestFingerprint = getV7FormalContentManifestFingerprint(manifest);
  if (envelope.manifestVersion !== manifest.version || envelope.manifestFingerprint !== manifestFingerprint) return "calibration selection 绑定的 manifest 已变化";
  const decisionContext = getV7FormalCalibrationApprovedDecisionContext(adjudicationRecords, manifest);
  const bindingIssue = validateDecisionBindings(envelope, decisionContext);
  if (bindingIssue) return bindingIssue;
  const evidenceIssue = validateEvidenceSnapshot(envelope, currentEvidence);
  if (evidenceIssue) return evidenceIssue;
  if (!envelope.fieldSelections.length) return "calibration selection 至少选择一个 candidate 字段";
  const configIds = sortedUnique(envelope.fieldSelections.map((item) => item.configId));
  const fieldIds = sortedUnique(envelope.fieldSelections.map((item) => item.fieldId));
  if (!configIds || !fieldIds) return "calibration selection 的 config ID 或 field ID 重复/为空";
  for (const selection of envelope.fieldSelections) {
    const issue = validateFieldSelection(selection, envelope, manifest, decisionContext);
    if (issue) return issue;
  }
  return null;
}

export function getV7FormalCalibrationSelectionStatus(
  adjudicationRecords: V7FormalContentAdjudicationRecord[] = [],
  selectionRecords: V7FormalCalibrationSelectionRecord[] = [],
  manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST,
  currentEvidence: V7FormalCalibrationCurrentEvidenceContext | null = null
): V7FormalCalibrationSelectionStatus {
  const decisionContext = getV7FormalCalibrationApprovedDecisionContext(adjudicationRecords, manifest);
  const eligibleCandidateFields = candidateBindings(manifest).map((item) => item.binding.fieldId);
  const latestSelection = selectionRecords[0] ?? null;
  const issue = latestSelection
    ? latestSelection.trust !== "verified-server"
      ? "selection 记录没有可信传输证明"
      : validateV7FormalCalibrationSelectionEnvelope(toSelectionEnvelope(latestSelection), adjudicationRecords, manifest, currentEvidence)
    : null;
  const selectedFields = latestSelection && !issue ? latestSelection.fieldSelections.map((item) => item.fieldId) : [];
  const stage: V7FormalCalibrationSelectionStatus["stage"] = !decisionContext.ready
    ? "blocked-by-authorized-decisions"
    : latestSelection && issue
      ? "stale-or-invalid"
      : latestSelection
        ? "calibration-selection-recorded"
        : "awaiting-calibration-selection";
  const selectionState: V7FormalCalibrationSelectionState = stage === "blocked-by-authorized-decisions"
    ? "blocked"
    : stage === "awaiting-calibration-selection"
      ? "awaiting-selection"
      : stage === "calibration-selection-recorded"
        ? "selected"
        : issue?.includes("变化") || issue?.includes("过期")
          ? "stale"
          : "invalid-record";
  const summary = stage === "blocked-by-authorized-decisions"
    ? `${decisionContext.reason} 当前 ${eligibleCandidateFields.length} 个字段仍只能保持 candidate。`
    : stage === "awaiting-calibration-selection"
      ? `两个授权裁决已就绪；等待可信配置服务从 ${eligibleCandidateFields.length} 个 candidate 字段中冻结校准选择。`
      : stage === "calibration-selection-recorded"
        ? `已选择 ${selectedFields.length}/${eligibleCandidateFields.length} 个字段开始内部校准；formal manifest 仍保留全部 candidate，当前不是 validated 或 active。`
        : `最新 calibration selection 已失效：${issue}`;
  return {
    schema: "buffetfishing-v7-formal-calibration-selection-status",
    stage,
    validationStatus: "not-validated",
    selectionState,
    manifestVersion: manifest.version,
    manifestFingerprint: getV7FormalContentManifestFingerprint(manifest),
    eligibleCandidateFields,
    selectedFields,
    manifestCandidateBindingsRemain: eligibleCandidateFields.length,
    latestSelection,
    issue,
    decisionContext,
    summary
  };
}
