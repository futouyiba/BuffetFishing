import type {
  V7FormalConfigReleaseEnvelope,
  V7FormalConfigReleaseRecord
} from "../domain/types";
import {
  getV7FormalCalibrationEvidenceRecordEnvelopeFingerprint,
  getV7FormalCalibrationReviewRecordEnvelopeFingerprint,
  type V7FormalCalibrationEvidenceStatus
} from "./v7FormalCalibrationEvidence";
import {
  getV7FormalCalibrationSelectionEnvelopeFingerprint,
  type V7FormalCalibrationSelectionStatus
} from "./v7FormalCalibrationSelection";
import {
  getV7FormalContentSourceAudit,
  V7_FORMAL_CONTENT_MANIFEST,
  type V7FormalContentManifest
} from "./v7FormalContentManifest";
import { getV7FormalContentManifestFingerprint } from "./v7FormalContentAdjudication";

export const V7_FORMAL_RELEASE_STOP_CONDITION_IDS = [
  "bigger-pricier-perception",
  "full-set-tax",
  "old-water-abandoned",
  "route-dominance",
  "cannot-explain-revision",
  "recovery-too-long",
  "daily-or-mainline-only",
  "long-session-compounding",
  "separate-lure-shell"
] as const;

export interface V7FormalConfigReleaseStatus {
  schema: "buffetfishing-v7-formal-config-release-status";
  stage: "blocked-by-calibration-review" | "blocked-by-formal-source-gaps" | "awaiting-signed-release" | "signed-release-recorded" | "stale-or-invalid";
  activationStatus: "not-active" | "awaiting-deployment-receipt";
  validationStatus: "not-validated";
  selectedFields: string[];
  releasableFields: string[];
  releasedFields: string[];
  formalReadyPackages: number;
  formalRequiredPackages: number;
  latestRelease: V7FormalConfigReleaseRecord | null;
  issue: string | null;
  summary: string;
}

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
  if (!cleaned.length || cleaned.some((value) => !value) || new Set(cleaned).size !== cleaned.length) return null;
  return [...cleaned].sort();
}

function sameSet(actual: string[], expected: readonly string[]): boolean {
  const normalized = sortedUnique(actual);
  return Boolean(normalized && canonicalJson(normalized) === canonicalJson([...expected].sort()));
}

function selectionEnvelope(status: V7FormalCalibrationSelectionStatus) {
  const selection = status.latestSelection!;
  const { trust: _trust, importedAtDay: _day, importedAt: _at, transportVerifiedAt: _verified, ...envelope } = selection;
  return envelope;
}

function releaseEnvelope(record: V7FormalConfigReleaseRecord): V7FormalConfigReleaseEnvelope {
  const { trust: _trust, importedAtDay: _day, importedAt: _at, transportVerifiedAt: _verified, activationState: _state, ...envelope } = record;
  return envelope;
}

export function getV7FormalConfigReleaseEnvelopeFingerprint(envelope: V7FormalConfigReleaseEnvelope): string {
  return fingerprint(envelope);
}

function validateApprovals(envelope: V7FormalConfigReleaseEnvelope): string | null {
  const roles = envelope.approvals.map((approval) => approval.role);
  if (!sameSet(roles, ["product", "numeric", "configuration-release"])) return "发布必须分别绑定产品、数值与配置发布批准";
  if (envelope.approvals.some((approval) => !substantive(approval.authorityId) || !substantive(approval.approvalRef) || !Number.isFinite(Date.parse(approval.approvedAt)) || Date.parse(approval.approvedAt) > Date.parse(envelope.issuedAt))) return "发布批准记录不完整、时间无效或晚于签发";
  return null;
}

function validateRollout(envelope: V7FormalConfigReleaseEnvelope): string | null {
  const plan = envelope.rolloutPlan;
  if (plan.mode !== "canary-to-full" || !substantive(plan.audienceScopeRef) || !substantive(plan.telemetryDashboardRef) || plan.holdOnAnyStopCondition !== true) return "灰度计划必须绑定受众、遥测并在任一停止线触发时暂停";
  if (!sameSet(plan.monitoredStopConditionIds, V7_FORMAL_RELEASE_STOP_CONDITION_IDS)) return "灰度计划必须覆盖全部九条 V7 停止线";
  if (!sortedUnique(plan.stages.map((stage) => stage.stageId)) || plan.stages.length < 2) return "灰度必须包含至少两个不重复阶段";
  for (let index = 0; index < plan.stages.length; index += 1) {
    const stage = plan.stages[index];
    if (!Number.isFinite(stage.audiencePercent) || stage.audiencePercent <= 0 || stage.audiencePercent > 100 || !Number.isFinite(stage.minimumObservationHours) || stage.minimumObservationHours <= 0) return "灰度比例或最小观察时长无效";
    if (index > 0 && stage.audiencePercent <= plan.stages[index - 1].audiencePercent) return "灰度受众比例必须严格递增";
  }
  if (plan.stages[0].audiencePercent >= 100 || plan.stages.at(-1)?.audiencePercent !== 100) return "灰度必须从部分受众开始并以 100% 结束";
  return null;
}

function validateRollback(envelope: V7FormalConfigReleaseEnvelope): string | null {
  const plan = envelope.rollbackPlan;
  if (![plan.rollbackRevision, plan.rollbackConfigSnapshotRef, plan.rollbackConfigSnapshotFingerprint, plan.rollbackProcedureRef, plan.owner].every((value) => substantive(value)) || !Number.isFinite(plan.maximumRollbackMinutes) || plan.maximumRollbackMinutes <= 0 || plan.automaticOnStopCondition !== true) return "回滚计划必须包含 revision、快照与指纹、步骤、负责人、时限与自动停止线策略";
  if (envelope.fieldBindings.some((field) => field.activeRevision === plan.rollbackRevision)) return "回滚 revision 不能等于本次 active revision";
  return null;
}

function validateFieldBindings(
  envelope: V7FormalConfigReleaseEnvelope,
  selectionStatus: V7FormalCalibrationSelectionStatus,
  evidenceStatus: V7FormalCalibrationEvidenceStatus,
  targetManifest: V7FormalContentManifest
): string | null {
  const selection = selectionStatus.latestSelection!;
  const review = evidenceStatus.latestReview!;
  const selectedFields = selection.fieldSelections.map((field) => field.fieldId);
  if (!sameSet(envelope.fieldBindings.map((field) => field.fieldId), selectedFields)) return "发布字段必须精确覆盖当前 calibration selection";
  for (const binding of envelope.fieldBindings) {
    const selected = selection.fieldSelections.find((field) => field.fieldId === binding.fieldId);
    const evidence = evidenceStatus.latestEvidenceByField.find((record) => record.fieldId === binding.fieldId);
    const reviewed = review.fieldResults.find((result) => result.fieldId === binding.fieldId);
    const targetPackage = targetManifest.packages.find((item) => item.id === binding.packageId);
    const targetField = targetPackage?.fieldBindings.find((field) => field.fieldId === binding.fieldId);
    if (!selected || !evidence || !reviewed || !targetField) return `${binding.fieldId} 缺少 selection、evidence、review 或目标 manifest 绑定`;
    if (binding.packageId !== selected.packageId || binding.configId !== selected.configId || binding.fromState !== "validated" || binding.toState !== "active") return `${binding.fieldId} 的 config 身份或 validated → active 迁移无效`;
    if (binding.sourceId !== selected.sourceId || binding.sourceRevision !== selected.sourceRevision || binding.sourceRange !== selected.sourceRange || binding.sourceId !== targetField.sourceId || binding.sourceRevision !== targetField.sourceRevision || binding.sourceRange !== targetField.sourceRange || targetField.valueState !== "active") return `${binding.fieldId} 的来源或目标 active 绑定不一致`;
    if (binding.calibrationEvidenceId !== evidence.evidenceId || binding.calibrationEvidenceFingerprint !== getV7FormalCalibrationEvidenceRecordEnvelopeFingerprint(evidence) || binding.calibrationReviewResultId !== review.resultId || reviewed.verdict !== "validated-for-config-review") return `${binding.fieldId} 没有精确绑定通过的逐字段证据与独立复核`;
    if (binding.ownerDomain !== selected.ownerDomain || binding.unit !== selected.unit || binding.effectiveVersion !== envelope.effectiveVersion) return `${binding.fieldId} 的 owner、unit 或 effective version 不一致`;
    if (![binding.activeRevision, binding.adaptedValueRef, binding.adaptedValueFingerprint].every((value) => substantive(value))) return `${binding.fieldId} 缺少 active revision 或适配值引用`;
    if (!targetField.evidenceIds.includes(binding.calibrationEvidenceId)) return `${binding.fieldId} 的目标 manifest 没有引用本次校准证据`;
  }
  return null;
}

export function validateV7FormalConfigReleaseEnvelope(
  envelope: V7FormalConfigReleaseEnvelope,
  selectionStatus: V7FormalCalibrationSelectionStatus,
  evidenceStatus: V7FormalCalibrationEvidenceStatus,
  targetManifest: V7FormalContentManifest,
  parentManifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST
): string | null {
  if (selectionStatus.stage !== "calibration-selection-recorded" || !selectionStatus.latestSelection || evidenceStatus.stage !== "independently-reviewed-awaiting-config-release" || !evidenceStatus.latestReview) return "逐字段证据尚未通过当前可信独立复核";
  if (envelope.schemaVersion !== 1) return "不支持的 formal config release schema";
  if (![envelope.releaseId, envelope.authorityId, envelope.authorityName, envelope.targetManifestRef, envelope.releaseVersion, envelope.effectiveVersion, envelope.rationale].every((value) => substantive(value, 2))) return "发布身份、目标清单、版本或理由不完整";
  if (!Number.isFinite(Date.parse(envelope.issuedAt)) || !Number.isFinite(Date.parse(envelope.effectiveAt)) || Date.parse(envelope.effectiveAt) < Date.parse(envelope.issuedAt)) return "发布签发或生效时间无效";
  if (envelope.parentManifestVersion !== parentManifest.version || envelope.parentManifestFingerprint !== getV7FormalContentManifestFingerprint(parentManifest)) return "发布绑定的父 manifest 已变化";
  if (envelope.targetManifestVersion !== targetManifest.version || envelope.targetManifestFingerprint !== getV7FormalContentManifestFingerprint(targetManifest)) return "发布没有精确绑定目标 manifest";
  const targetAudit = getV7FormalContentSourceAudit({ isSeedData: false }, targetManifest);
  if (targetAudit.stage !== "formal-config-ready" || targetAudit.integrityErrors.length > 0 || targetAudit.counts.formalReady !== targetAudit.counts.packages || targetAudit.counts.reviewConflicts > 0) return "目标 manifest 仍有 source gap、candidate、空白字段、未决冲突或未批准内容包";
  const selection = selectionStatus.latestSelection;
  if (envelope.selectionId !== selection.selectionId || envelope.selectionFingerprint !== getV7FormalCalibrationSelectionEnvelopeFingerprint(selectionEnvelope(selectionStatus))) return "发布没有精确绑定当前 calibration selection";
  const review = evidenceStatus.latestReview;
  if (envelope.calibrationReviewResultId !== review.resultId || envelope.calibrationReviewFingerprint !== getV7FormalCalibrationReviewRecordEnvelopeFingerprint(review)) return "发布没有精确绑定当前独立校准复核";
  const approvalIssue = validateApprovals(envelope);
  if (approvalIssue) return approvalIssue;
  const rolloutIssue = validateRollout(envelope);
  if (rolloutIssue) return rolloutIssue;
  const rollbackIssue = validateRollback(envelope);
  if (rollbackIssue) return rollbackIssue;
  return validateFieldBindings(envelope, selectionStatus, evidenceStatus, targetManifest);
}

function validateCurrentRecord(
  record: V7FormalConfigReleaseRecord,
  selectionStatus: V7FormalCalibrationSelectionStatus,
  evidenceStatus: V7FormalCalibrationEvidenceStatus,
  parentManifest: V7FormalContentManifest
): string | null {
  if (record.trust !== "verified-server") return "发布记录没有可信传输证明";
  if (record.parentManifestVersion !== parentManifest.version || record.parentManifestFingerprint !== getV7FormalContentManifestFingerprint(parentManifest)) return "发布绑定的父 manifest 已变化";
  if (selectionStatus.stage !== "calibration-selection-recorded" || !selectionStatus.latestSelection || evidenceStatus.stage !== "independently-reviewed-awaiting-config-release" || !evidenceStatus.latestReview) return "发布依赖的 selection、证据或独立复核已变化";
  if (record.selectionId !== selectionStatus.latestSelection.selectionId || record.selectionFingerprint !== getV7FormalCalibrationSelectionEnvelopeFingerprint(selectionEnvelope(selectionStatus))) return "发布绑定的 calibration selection 已变化";
  if (record.calibrationReviewResultId !== evidenceStatus.latestReview.resultId || record.calibrationReviewFingerprint !== getV7FormalCalibrationReviewRecordEnvelopeFingerprint(evidenceStatus.latestReview)) return "发布绑定的独立校准复核已变化";
  if (!sameSet(record.fieldBindings.map((field) => field.fieldId), evidenceStatus.independentlyReviewedFields)) return "发布字段不再匹配当前独立复核";
  for (const binding of record.fieldBindings) {
    const evidence = evidenceStatus.latestEvidenceByField.find((item) => item.fieldId === binding.fieldId);
    if (!evidence || binding.calibrationEvidenceId !== evidence.evidenceId || binding.calibrationEvidenceFingerprint !== getV7FormalCalibrationEvidenceRecordEnvelopeFingerprint(evidence)) return `${binding.fieldId} 的发布证据已变化`;
  }
  return null;
}

export function getV7FormalConfigReleaseStatus(
  selectionStatus: V7FormalCalibrationSelectionStatus,
  evidenceStatus: V7FormalCalibrationEvidenceStatus,
  releaseRecords: V7FormalConfigReleaseRecord[] = [],
  parentManifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST
): V7FormalConfigReleaseStatus {
  const sourceAudit = getV7FormalContentSourceAudit({ isSeedData: true }, parentManifest);
  const latestRelease = releaseRecords[0] ?? null;
  const issue = latestRelease ? validateCurrentRecord(latestRelease, selectionStatus, evidenceStatus, parentManifest) : null;
  let stage: V7FormalConfigReleaseStatus["stage"];
  if (latestRelease && issue) stage = "stale-or-invalid";
  else if (latestRelease) stage = "signed-release-recorded";
  else if (evidenceStatus.stage !== "independently-reviewed-awaiting-config-release") stage = "blocked-by-calibration-review";
  else if (sourceAudit.stage !== "formal-config-ready") stage = "blocked-by-formal-source-gaps";
  else stage = "awaiting-signed-release";
  const selectedFields = selectionStatus.selectedFields;
  const releasableFields = stage === "awaiting-signed-release" || stage === "signed-release-recorded" ? evidenceStatus.independentlyReviewedFields : [];
  const releasedFields = latestRelease && !issue ? latestRelease.fieldBindings.map((binding) => binding.fieldId) : [];
  const summary = stage === "blocked-by-calibration-review"
    ? "逐字段证据尚未通过当前可信独立复核，不能生成 validated → active 发布清单。"
    : stage === "blocked-by-formal-source-gaps"
      ? `校准证据已通过，但正式来源清单仅 ${sourceAudit.counts.formalReady}/${sourceAudit.counts.packages} 包就绪；source gap、candidate 或空白字段禁止部分发布。`
      : stage === "awaiting-signed-release"
        ? `全部正式内容包与 ${releasableFields.length} 个校准字段已满足发布前置门，等待可信发布服务签名。`
        : stage === "signed-release-recorded"
          ? `签名发布 ${latestRelease?.releaseVersion} 已覆盖 ${releasedFields.length} 个字段；仍等待部署回执，客户端运行配置尚未激活。`
          : `签名发布记录已失效：${issue}`;
  return {
    schema: "buffetfishing-v7-formal-config-release-status",
    stage,
    activationStatus: latestRelease && !issue ? "awaiting-deployment-receipt" : "not-active",
    validationStatus: "not-validated",
    selectedFields,
    releasableFields,
    releasedFields,
    formalReadyPackages: sourceAudit.counts.formalReady,
    formalRequiredPackages: sourceAudit.counts.packages,
    latestRelease,
    issue,
    summary
  };
}

export function toV7FormalConfigReleaseEnvelope(record: V7FormalConfigReleaseRecord): V7FormalConfigReleaseEnvelope {
  return releaseEnvelope(record);
}
