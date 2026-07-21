import type {
  V7FormalCalibrationEvidenceEnvelope,
  V7FormalCalibrationEvidenceRecord,
  V7FormalCalibrationReviewEnvelope,
  V7FormalCalibrationReviewRecord,
  V7FormalCalibrationSelectionRecord
} from "../domain/types";
import {
  getV7FormalCalibrationSelectionEnvelopeFingerprint,
  type V7FormalCalibrationSelectionStatus
} from "./v7FormalCalibrationSelection";

export type V7FormalCalibrationEvidenceStage =
  | "blocked-by-calibration-selection"
  | "awaiting-field-evidence"
  | "evidence-packages-ready-awaiting-independent-review"
  | "independently-reviewed-awaiting-config-release"
  | "needs-more-evidence"
  | "calibration-rejected"
  | "stale-or-invalid";

export interface V7FormalCalibrationEvidenceStatus {
  schema: "buffetfishing-v7-formal-calibration-evidence-status";
  stage: V7FormalCalibrationEvidenceStage;
  validationStatus: "not-validated";
  selectedFields: string[];
  evidencedFields: string[];
  independentlyReviewedFields: string[];
  latestEvidenceByField: V7FormalCalibrationEvidenceRecord[];
  latestReview: V7FormalCalibrationReviewRecord | null;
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

function unique(values: string[]): boolean {
  return values.length > 0 && values.every((value) => value.trim()) && new Set(values).size === values.length;
}

function selectionEnvelope(record: V7FormalCalibrationSelectionRecord) {
  const { trust: _trust, importedAtDay: _day, importedAt: _at, transportVerifiedAt: _verified, ...envelope } = record;
  return envelope;
}

function evidenceEnvelope(record: V7FormalCalibrationEvidenceRecord): V7FormalCalibrationEvidenceEnvelope {
  const { trust: _trust, importedAtDay: _day, importedAt: _at, transportVerifiedAt: _verified, ...envelope } = record;
  return envelope;
}

function reviewEnvelope(record: V7FormalCalibrationReviewRecord): V7FormalCalibrationReviewEnvelope {
  const { trust: _trust, importedAtDay: _day, importedAt: _at, transportVerifiedAt: _verified, ...envelope } = record;
  return envelope;
}

export function getV7FormalCalibrationEvidenceEnvelopeFingerprint(envelope: V7FormalCalibrationEvidenceEnvelope): string {
  return fingerprint(envelope);
}

export function getV7FormalCalibrationEvidenceRecordEnvelopeFingerprint(record: V7FormalCalibrationEvidenceRecord): string {
  return fingerprint(evidenceEnvelope(record));
}

export function getV7FormalCalibrationReviewEnvelopeFingerprint(envelope: V7FormalCalibrationReviewEnvelope): string {
  return fingerprint(envelope);
}

export function getV7FormalCalibrationReviewRecordEnvelopeFingerprint(record: V7FormalCalibrationReviewRecord): string {
  return fingerprint(reviewEnvelope(record));
}

function thresholdPasses(comparator: "lte" | "gte" | "between", observed: number, value?: number, minimum?: number, maximum?: number): boolean {
  if (comparator === "lte") return Number.isFinite(value) && observed <= value!;
  if (comparator === "gte") return Number.isFinite(value) && observed >= value!;
  return Number.isFinite(minimum) && Number.isFinite(maximum) && observed >= minimum! && observed <= maximum!;
}

export function validateV7FormalCalibrationEvidenceEnvelope(
  envelope: V7FormalCalibrationEvidenceEnvelope,
  selectionStatus: V7FormalCalibrationSelectionStatus
): string | null {
  const selection = selectionStatus.latestSelection;
  if (selectionStatus.stage !== "calibration-selection-recorded" || !selection) return "当前没有有效 calibration selection，不能接收逐字段证据";
  if (envelope.schemaVersion !== 1) return "不支持的 calibration evidence schema";
  if (![envelope.evidenceId, envelope.authorityId, envelope.authorityName, envelope.configurationRevision, envelope.calibrationVersion, envelope.testTarget, envelope.hypothesis, envelope.testEnvironment, envelope.buildVersion, envelope.anomalyExclusionRule, envelope.conclusion, envelope.owner].every((value) => substantive(value, 2))) return "证据身份、目标/假设、环境、异常规则、结论或负责人不完整";
  if (!Number.isFinite(Date.parse(envelope.issuedAt))) return "calibration evidence 签发时间无效";
  if (envelope.selectionId !== selection.selectionId || envelope.selectionFingerprint !== getV7FormalCalibrationSelectionEnvelopeFingerprint(selectionEnvelope(selection))) return "证据没有精确绑定当前 calibration selection";
  const selectedField = selection.fieldSelections.find((field) => field.fieldId === envelope.fieldId);
  if (!selectedField || selectedField.configId !== envelope.configId) return "证据字段或 config ID 不在当前 calibration selection";
  if (envelope.configurationRevision !== selectedField.sourceRevision || envelope.calibrationVersion !== selection.calibrationVersion) return "证据使用的配置 revision 或 calibration version 不匹配";
  if (!unique(envelope.proficiencyGroups) || !unique(envelope.routeIds) || !unique(envelope.sessionGroupIds)) return "熟练度、路线和 Session 分组必须非空且不重复";
  const allowedSessions = new Set(selection.evidenceSnapshot.standardSessionEvidenceIds);
  const requiredSessions = selectedField.evidenceRefs.filter((ref) => ref.type === "session-distribution").map((ref) => ref.evidenceId);
  if (envelope.sessionGroupIds.some((id) => !allowedSessions.has(id)) || requiredSessions.some((id) => !envelope.sessionGroupIds.includes(id))) return "证据的 Session 分组超出 selection 快照或缺少字段绑定 Session";
  if (!Number.isInteger(envelope.sampleSize) || envelope.sampleSize <= 0 || !Number.isInteger(envelope.excludedSampleCount) || envelope.excludedSampleCount < 0 || envelope.excludedSampleCount >= envelope.sampleSize) return "样本量或异常剔除计数无效";
  if (!unique(envelope.metricDistributions.map((item) => item.metricId)) || envelope.metricDistributions.some((item) => {
    const ordered = [item.min, item.p10, item.p25, item.median, item.p75, item.p90, item.max];
    return !substantive(item.unit, 1) || !substantive(item.rawSampleRef, 4) || item.sampleCount !== envelope.sampleSize || item.excludedSampleCount !== envelope.excludedSampleCount || ordered.some((value) => !Number.isFinite(value)) || ordered.some((value, index) => index > 0 && value < ordered[index - 1]);
  })) return "原始指标分布不完整、样本计数不一致或分位数无序";
  if (!unique(envelope.preregisteredThresholds.map((item) => item.thresholdId)) || !unique(envelope.thresholdResults.map((item) => item.thresholdId))) return "预注册门槛与结果必须非空且 ID 唯一";
  if (envelope.preregisteredThresholds.length !== envelope.thresholdResults.length) return "每个预注册门槛必须有且只有一个结果";
  for (const threshold of envelope.preregisteredThresholds) {
    const metric = envelope.metricDistributions.find((item) => item.metricId === threshold.metricId);
    const result = envelope.thresholdResults.find((item) => item.thresholdId === threshold.thresholdId);
    if (!metric || !result || !substantive(threshold.preregistrationRef) || !substantive(result.explanation)) return "门槛没有绑定原始分布、预注册引用或解释";
    const observed = metric[threshold.statistic];
    if (result.observedValue !== observed || result.passed !== thresholdPasses(threshold.comparator, observed, threshold.value, threshold.minimum, threshold.maximum)) return "门槛结果与冻结分布不一致";
  }
  if (new Set(envelope.unresolvedRisks).size !== envelope.unresolvedRisks.length || new Set(envelope.triggeredStopConditionIds).size !== envelope.triggeredStopConditionIds.length) return "未决风险或停止线 ID 重复";
  return null;
}

export function validateV7FormalCalibrationReviewEnvelope(
  envelope: V7FormalCalibrationReviewEnvelope,
  selectionStatus: V7FormalCalibrationSelectionStatus,
  evidenceRecords: V7FormalCalibrationEvidenceRecord[]
): string | null {
  const selection = selectionStatus.latestSelection;
  if (selectionStatus.stage !== "calibration-selection-recorded" || !selection) return "当前没有有效 calibration selection，不能接收独立复核";
  if (envelope.schemaVersion !== 1) return "不支持的 calibration review schema";
  if (![envelope.resultId, envelope.authorityId, envelope.authorityName, envelope.reviewRef, envelope.rationale].every((value) => substantive(value, 2)) || !Number.isFinite(Date.parse(envelope.issuedAt))) return "独立复核身份、引用、理由或签发时间不完整";
  if (envelope.selectionId !== selection.selectionId || envelope.selectionFingerprint !== getV7FormalCalibrationSelectionEnvelopeFingerprint(selectionEnvelope(selection))) return "独立复核没有精确绑定当前 calibration selection";
  const selectedFields = selection.fieldSelections.map((field) => field.fieldId).sort();
  const reviewFields = envelope.fieldResults.map((field) => field.fieldId).sort();
  if (!unique(reviewFields) || canonicalJson(reviewFields) !== canonicalJson(selectedFields)) return "独立复核必须逐字段覆盖当前 calibration selection";
  for (const fieldResult of envelope.fieldResults) {
    const evidence = evidenceRecords.find((record) => record.evidenceId === fieldResult.evidenceId && record.fieldId === fieldResult.fieldId);
    if (!evidence || fieldResult.evidenceFingerprint !== getV7FormalCalibrationEvidenceRecordEnvelopeFingerprint(evidence)) return `${fieldResult.fieldId} 的复核没有绑定当前冻结证据`;
    if (!substantive(fieldResult.rationale)) return `${fieldResult.fieldId} 的独立复核理由不完整`;
    if (fieldResult.verdict === "validated-for-config-review" && (evidence.thresholdResults.some((result) => !result.passed) || evidence.unresolvedRisks.length > 0 || evidence.triggeredStopConditionIds.length > 0)) return `${fieldResult.fieldId} 仍有失败门槛、未决风险或停止线，不能进入配置评审`;
  }
  const verdicts = envelope.fieldResults.map((result) => result.verdict);
  const expected = verdicts.includes("calibration-rejected") ? "calibration-rejected" : verdicts.includes("needs-more-evidence") ? "needs-more-evidence" : "validated-for-config-review";
  if (envelope.verdict !== expected) return "汇总 verdict 与逐字段独立复核不一致";
  return null;
}

export function getV7FormalCalibrationEvidenceStatus(
  selectionStatus: V7FormalCalibrationSelectionStatus,
  evidenceRecords: V7FormalCalibrationEvidenceRecord[] = [],
  reviewRecords: V7FormalCalibrationReviewRecord[] = []
): V7FormalCalibrationEvidenceStatus {
  const selection = selectionStatus.latestSelection;
  if (selectionStatus.stage !== "calibration-selection-recorded" || !selection) {
    return { schema: "buffetfishing-v7-formal-calibration-evidence-status", stage: selectionStatus.stage === "stale-or-invalid" ? "stale-or-invalid" : "blocked-by-calibration-selection", validationStatus: "not-validated", selectedFields: [], evidencedFields: [], independentlyReviewedFields: [], latestEvidenceByField: [], latestReview: reviewRecords[0] ?? null, issue: selectionStatus.issue, summary: "尚无当前有效 calibration selection；逐字段证据与独立复核不能开始。" };
  }
  const selectedFields = selection.fieldSelections.map((field) => field.fieldId);
  const latestEvidenceByField = selectedFields.flatMap((fieldId) => {
    const record = evidenceRecords.find((item) => item.fieldId === fieldId);
    return record ? [record] : [];
  });
  const evidenceIssue = latestEvidenceByField.map((record) => validateV7FormalCalibrationEvidenceEnvelope(evidenceEnvelope(record), selectionStatus)).find(Boolean) ?? null;
  const latestReview = reviewRecords[0] ?? null;
  const reviewIssue = latestReview ? validateV7FormalCalibrationReviewEnvelope(reviewEnvelope(latestReview), selectionStatus, latestEvidenceByField) : null;
  const issue = evidenceIssue || reviewIssue;
  let stage: V7FormalCalibrationEvidenceStage = latestEvidenceByField.length < selectedFields.length ? "awaiting-field-evidence" : "evidence-packages-ready-awaiting-independent-review";
  if (issue) stage = "stale-or-invalid";
  else if (latestReview?.verdict === "validated-for-config-review") stage = "independently-reviewed-awaiting-config-release";
  else if (latestReview?.verdict === "needs-more-evidence") stage = "needs-more-evidence";
  else if (latestReview?.verdict === "calibration-rejected") stage = "calibration-rejected";
  const independentlyReviewedFields = !issue && latestReview ? latestReview.fieldResults.map((result) => result.fieldId) : [];
  const summary = stage === "awaiting-field-evidence"
    ? `已冻结 ${latestEvidenceByField.length}/${selectedFields.length} 个逐字段证据包；仍需原始分布、异常剔除和预注册门槛。`
    : stage === "evidence-packages-ready-awaiting-independent-review"
      ? `全部 ${selectedFields.length} 个逐字段证据包已冻结，等待可信独立复核。`
      : stage === "independently-reviewed-awaiting-config-release"
        ? `独立复核已覆盖 ${independentlyReviewedFields.length} 个字段；只可进入正式配置评审，manifest 仍不是 validated/active。`
        : stage === "needs-more-evidence" ? "独立复核要求补充证据；字段继续保持 calibrating。"
          : stage === "calibration-rejected" ? "独立复核已驳回本轮校准；字段不能进入配置评审。"
            : `证据或复核记录已失效：${issue}`;
  return { schema: "buffetfishing-v7-formal-calibration-evidence-status", stage, validationStatus: "not-validated", selectedFields, evidencedFields: latestEvidenceByField.map((record) => record.fieldId), independentlyReviewedFields, latestEvidenceByField, latestReview, issue, summary };
}
