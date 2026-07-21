import type {
  V7FormalDeploymentReceiptEnvelope,
  V7FormalDeploymentReceiptRecord,
  V7FormalDeploymentReceiptTransportAttestation,
  V7RuntimeTelemetryAggregateRecord
} from "../domain/types";
import {
  getV7FormalConfigReleaseEnvelopeFingerprint,
  toV7FormalConfigReleaseEnvelope,
  V7_FORMAL_RELEASE_STOP_CONDITION_IDS,
  type V7FormalConfigReleaseStatus
} from "./v7FormalConfigRelease";
import {
  getV7RuntimeTelemetryAggregateEnvelopeFingerprint,
  toV7RuntimeTelemetryAggregateEnvelope
} from "./v7RuntimeTelemetry";

export interface V7FormalDeploymentStatus {
  schema: "buffetfishing-v7-formal-deployment-status";
  stage: "blocked-by-signed-release" | "awaiting-canary-receipt" | "active-canary" | "active-rollout" | "active-full" | "held" | "rolled-back" | "stale-or-invalid";
  activationStatus: "not-active" | "active-canary" | "active-rollout" | "active-full" | "held" | "rolled-back";
  validationStatus: "not-active" | "partially-active" | "active";
  completedStages: number;
  totalStages: number;
  activeAudiencePercent: number;
  activeFields: string[];
  triggeredStopConditionIds: string[];
  activeReceipt: V7FormalDeploymentReceiptRecord | null;
  latestReceipt: V7FormalDeploymentReceiptRecord | null;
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

function receiptEnvelope(record: V7FormalDeploymentReceiptRecord): V7FormalDeploymentReceiptEnvelope {
  const { trust: _trust, importedAtDay: _day, importedAt: _at, transportVerifiedAt: _verified, ...envelope } = record;
  return envelope;
}

export function getV7FormalDeploymentReceiptEnvelopeFingerprint(envelope: V7FormalDeploymentReceiptEnvelope): string {
  return fingerprint(envelope);
}

export function getV7FormalDeploymentReceiptRecordEnvelopeFingerprint(record: V7FormalDeploymentReceiptRecord): string {
  return fingerprint(receiptEnvelope(record));
}

export function appendTrustedV7FormalDeploymentReceipt(
  envelope: V7FormalDeploymentReceiptEnvelope,
  attestation: V7FormalDeploymentReceiptTransportAttestation,
  releaseStatus: V7FormalConfigReleaseStatus,
  previousRecords: V7FormalDeploymentReceiptRecord[],
  aggregateResults: V7RuntimeTelemetryAggregateRecord[],
  importedAtDay: number,
  importedAt = new Date().toISOString()
): { records: V7FormalDeploymentReceiptRecord[]; issue: string | null } {
  if (previousRecords.some((record) => record.receiptId === envelope.receiptId)) return { records: previousRecords, issue: "receipt ID 已导入，记录只追加且不可覆盖" };
  if (attestation.integrationId !== "v7-formal-deployment-receipt-adapter-v1" || attestation.channel !== "verified-server") return { records: previousRecords, issue: "不是可信 formal deployment receipt 适配层" };
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7FormalDeploymentReceiptEnvelopeFingerprint(envelope)) return { records: previousRecords, issue: "来源或载荷完整性校验失败" };
  if (!Number.isFinite(Date.parse(attestation.verifiedAt))) return { records: previousRecords, issue: "传输验证时间无效" };
  const issue = validateV7FormalDeploymentReceiptEnvelope(envelope, releaseStatus, previousRecords, aggregateResults);
  if (issue) return { records: previousRecords, issue };
  const record: V7FormalDeploymentReceiptRecord = { ...envelope, trust: "verified-server", importedAtDay, importedAt, transportVerifiedAt: attestation.verifiedAt };
  return { records: [record, ...previousRecords], issue: null };
}

function validateFieldRevisions(envelope: V7FormalDeploymentReceiptEnvelope, releaseStatus: V7FormalConfigReleaseStatus): string | null {
  const release = releaseStatus.latestRelease!;
  if (!sameSet(envelope.deployedFieldRevisions.map((item) => item.fieldId), release.fieldBindings.map((item) => item.fieldId))) return "部署回执必须精确覆盖签名发布的全部字段";
  for (const deployed of envelope.deployedFieldRevisions) {
    const released = release.fieldBindings.find((binding) => binding.fieldId === deployed.fieldId);
    if (!released || deployed.activeRevision !== released.activeRevision || deployed.adaptedValueFingerprint !== released.adaptedValueFingerprint) return `${deployed.fieldId} 的部署 revision 或适配值指纹不匹配`;
  }
  return null;
}

function validateStopSnapshots(envelope: V7FormalDeploymentReceiptEnvelope): string | null {
  if (!sameSet(envelope.stopConditionSnapshots.map((item) => item.stopConditionId), V7_FORMAL_RELEASE_STOP_CONDITION_IDS)) return "部署回执必须逐条保存九条 V7 停止线快照";
  const start = Date.parse(envelope.observationStartedAt);
  const end = Date.parse(envelope.observationEndedAt);
  for (const snapshot of envelope.stopConditionSnapshots) {
    const observedAt = Date.parse(snapshot.observedAt);
    if (!Number.isFinite(observedAt) || observedAt < start || observedAt > end || !sortedUnique(snapshot.evidenceRefs)) return `${snapshot.stopConditionId} 的观察时间或证据引用无效`;
  }
  const triggered = envelope.stopConditionSnapshots.filter((item) => item.state === "triggered");
  if (envelope.outcome === "activated" && triggered.length) return "命中停止线的阶段不能宣告 activated";
  if ((envelope.outcome === "held" || envelope.outcome === "rolled-back") && !triggered.length) return "held / rolled-back 回执必须明确至少一条触发停止线";
  return null;
}

function validateSequence(
  envelope: V7FormalDeploymentReceiptEnvelope,
  releaseStatus: V7FormalConfigReleaseStatus,
  previousRecords: V7FormalDeploymentReceiptRecord[]
): string | null {
  const release = releaseStatus.latestRelease!;
  const stages = release.rolloutPlan.stages;
  const stageIndex = stages.findIndex((stage) => stage.stageId === envelope.rolloutStageId);
  if (stageIndex < 0 || stages[stageIndex].audiencePercent !== envelope.audiencePercent) return "部署回执的阶段或受众比例不在签名灰度计划";
  if (previousRecords.some((record) => record.outcome !== "activated")) return "灰度已 held 或 rolled-back，不能继续追加激活阶段";
  const activatedStageIds = previousRecords.filter((record) => record.outcome === "activated").map((record) => record.rolloutStageId);
  if (new Set(activatedStageIds).size !== activatedStageIds.length) return "历史部署回执存在重复激活阶段";
  const completed = activatedStageIds.length;
  if (envelope.outcome === "activated") {
    if (stageIndex !== completed) return "activated 回执必须严格按签名灰度阶段顺序推进";
  } else if (stageIndex !== completed && stageIndex !== Math.max(0, completed - 1)) {
    return "暂停或回滚只能针对当前扩量阶段或最近已激活阶段";
  }
  return null;
}

function validateTelemetryBinding(
  envelope: V7FormalDeploymentReceiptEnvelope,
  previousRecords: V7FormalDeploymentReceiptRecord[],
  aggregateResults: V7RuntimeTelemetryAggregateRecord[]
): string | null {
  const previousActivated = previousRecords
    .filter((record) => record.outcome === "activated")
    .sort((left, right) => Date.parse(left.observationEndedAt) - Date.parse(right.observationEndedAt));
  const observedReceipt = previousActivated.at(-1) ?? null;
  const binding = envelope.telemetryAggregateBinding ?? null;
  if (!observedReceipt) return binding ? "首个 canary 回执不能绑定不存在的上一 active stage 遥测" : null;
  if (!binding) return "下一份扩量、暂停或回滚回执必须绑定上一 active stage 的可信运行遥测聚合";
  const result = aggregateResults.find((item) => item.resultId === binding.resultId);
  if (!result || result.trust !== "verified-server") return "部署回执绑定的可信运行遥测结果不存在";
  if (binding.resultFingerprint !== getV7RuntimeTelemetryAggregateEnvelopeFingerprint(toV7RuntimeTelemetryAggregateEnvelope(result))) return "部署回执绑定的运行遥测结果指纹不匹配";
  if (binding.observedDeploymentReceiptId !== observedReceipt.receiptId || binding.observedRolloutStageId !== observedReceipt.rolloutStageId || result.deploymentReceiptId !== observedReceipt.receiptId || result.rolloutStageId !== observedReceipt.rolloutStageId || result.releaseId !== envelope.releaseId) return "运行遥测没有精确观察上一 active deployment receipt / stage";
  if (binding.verdict !== result.verdict) return "部署回执中的运行遥测 verdict 与可信结果不一致";
  const requiredVerdict = envelope.outcome === "activated" ? "monitoring-clear" : "hold-required";
  if (result.verdict !== requiredVerdict) return envelope.outcome === "activated" ? "继续扩量必须绑定 monitoring-clear 结果" : "暂停或回滚必须绑定 hold-required 结果";
  for (const snapshot of envelope.stopConditionSnapshots) {
    const aggregateSnapshot = result.stopConditionSnapshots.find((item) => item.stopConditionId === snapshot.stopConditionId);
    if (!aggregateSnapshot || snapshot.state !== aggregateSnapshot.state || !snapshot.evidenceRefs.includes(result.resultId) || aggregateSnapshot.packageIds.some((packageId) => !snapshot.evidenceRefs.includes(packageId))) return `${snapshot.stopConditionId} 没有逐条继承可信运行遥测状态、result 与 package 证据`;
  }
  return null;
}

export function validateV7FormalDeploymentReceiptEnvelope(
  envelope: V7FormalDeploymentReceiptEnvelope,
  releaseStatus: V7FormalConfigReleaseStatus,
  previousRecords: V7FormalDeploymentReceiptRecord[] = [],
  aggregateResults?: V7RuntimeTelemetryAggregateRecord[]
): string | null {
  const release = releaseStatus.latestRelease;
  if (releaseStatus.stage !== "signed-release-recorded" || !release || releaseStatus.activationStatus !== "awaiting-deployment-receipt") return "当前没有有效签名发布，不能接收部署回执";
  if (envelope.schemaVersion !== 1) return "不支持的 formal deployment receipt schema";
  if (![envelope.receiptId, envelope.authorityId, envelope.authorityName, envelope.deploymentRevision, envelope.configArtifactRef, envelope.configArtifactFingerprint, envelope.decisionReason].every((value) => substantive(value, 2))) return "部署回执身份、revision、制品或决策理由不完整";
  const issued = Date.parse(envelope.issuedAt);
  const start = Date.parse(envelope.observationStartedAt);
  const end = Date.parse(envelope.observationEndedAt);
  if (![issued, start, end].every(Number.isFinite) || start < Date.parse(release.effectiveAt) || end < start || issued < end) return "部署生效、观察窗口或签发时间无效";
  if (envelope.releaseId !== release.releaseId || envelope.releaseFingerprint !== getV7FormalConfigReleaseEnvelopeFingerprint(toV7FormalConfigReleaseEnvelope(release))) return "部署回执没有精确绑定当前签名发布";
  const stage = release.rolloutPlan.stages.find((item) => item.stageId === envelope.rolloutStageId);
  if (!stage) return "部署阶段不在签名灰度计划";
  const observedHours = (end - start) / 3_600_000;
  if (envelope.outcome === "activated" && observedHours < stage.minimumObservationHours) return "activated 回执没有满足该灰度阶段的最小观察窗口";
  const sequenceIssue = validateSequence(envelope, releaseStatus, previousRecords);
  if (sequenceIssue) return sequenceIssue;
  const fieldIssue = validateFieldRevisions(envelope, releaseStatus);
  if (fieldIssue) return fieldIssue;
  const stopIssue = validateStopSnapshots(envelope);
  if (stopIssue) return stopIssue;
  if (aggregateResults) {
    const telemetryIssue = validateTelemetryBinding(envelope, previousRecords, aggregateResults);
    if (telemetryIssue) return telemetryIssue;
  }
  if (envelope.outcome === "rolled-back") {
    const rollback = envelope.rollbackReceipt;
    if (!rollback || rollback.rollbackRevision !== release.rollbackPlan.rollbackRevision || !substantive(rollback.verificationRef) || !Number.isFinite(Date.parse(rollback.startedAt)) || !Number.isFinite(Date.parse(rollback.completedAt)) || Date.parse(rollback.startedAt) < end || Date.parse(rollback.completedAt) < Date.parse(rollback.startedAt) || Date.parse(rollback.completedAt) > issued) return "回滚回执没有绑定签名 rollback revision、有效时序或验证引用";
    const rollbackMinutes = (Date.parse(rollback.completedAt) - Date.parse(rollback.startedAt)) / 60_000;
    if (rollbackMinutes > release.rollbackPlan.maximumRollbackMinutes) return "实际回滚超过签名计划的最大回滚时限";
  } else if (envelope.rollbackReceipt !== null) return "非 rolled-back 回执不能携带回滚完成记录";
  return null;
}

export function getV7FormalDeploymentStatus(
  releaseStatus: V7FormalConfigReleaseStatus,
  receiptRecords: V7FormalDeploymentReceiptRecord[] = [],
  aggregateResults?: V7RuntimeTelemetryAggregateRecord[]
): V7FormalDeploymentStatus {
  if (releaseStatus.stage !== "signed-release-recorded" || !releaseStatus.latestRelease) {
    return { schema: "buffetfishing-v7-formal-deployment-status", stage: releaseStatus.stage === "stale-or-invalid" ? "stale-or-invalid" : "blocked-by-signed-release", activationStatus: "not-active", validationStatus: "not-active", completedStages: 0, totalStages: releaseStatus.latestRelease?.rolloutPlan.stages.length ?? 0, activeAudiencePercent: 0, activeFields: [], triggeredStopConditionIds: [], activeReceipt: null, latestReceipt: receiptRecords[0] ?? null, issue: releaseStatus.issue, summary: "尚无当前有效签名发布；部署、灰度和 active 状态不能开始。" };
  }
  const chronological = [...receiptRecords].reverse();
  let issue: string | null = null;
  const accepted: V7FormalDeploymentReceiptRecord[] = [];
  for (const record of chronological) {
    if (record.trust !== "verified-server") { issue = "部署回执没有可信传输证明"; break; }
    const recordIssue = validateV7FormalDeploymentReceiptEnvelope(receiptEnvelope(record), releaseStatus, accepted, aggregateResults);
    if (recordIssue) { issue = recordIssue; break; }
    accepted.push(record);
  }
  const latestReceipt = receiptRecords[0] ?? null;
  const activated = accepted.filter((record) => record.outcome === "activated");
  const completedStages = activated.length;
  const totalStages = releaseStatus.latestRelease.rolloutPlan.stages.length;
  let stage: V7FormalDeploymentStatus["stage"] = "awaiting-canary-receipt";
  if (issue) stage = "stale-or-invalid";
  else if (latestReceipt?.outcome === "held") stage = "held";
  else if (latestReceipt?.outcome === "rolled-back") stage = "rolled-back";
  else if (completedStages === totalStages && totalStages > 0) stage = "active-full";
  else if (completedStages === 1) stage = "active-canary";
  else if (completedStages > 1) stage = "active-rollout";
  const activationStatus: V7FormalDeploymentStatus["activationStatus"] = stage === "active-canary" || stage === "active-rollout" || stage === "active-full" || stage === "held" || stage === "rolled-back" ? stage : "not-active";
  const lastActivated = activated.at(-1) ?? null;
  const activeAudiencePercent = stage === "rolled-back" ? 0 : lastActivated?.audiencePercent ?? 0;
  const activeFields = activeAudiencePercent > 0 && stage !== "stale-or-invalid" ? releaseStatus.latestRelease.fieldBindings.map((binding) => binding.fieldId) : [];
  const triggeredStopConditionIds = !issue && latestReceipt ? latestReceipt.stopConditionSnapshots.filter((item) => item.state === "triggered").map((item) => item.stopConditionId) : [];
  const validationStatus: V7FormalDeploymentStatus["validationStatus"] = stage === "active-full" ? "active" : activeAudiencePercent > 0 ? "partially-active" : "not-active";
  const summary = stage === "awaiting-canary-receipt"
    ? "签名发布已记录，等待首个 canary 部署与完整观察窗口回执。"
    : stage === "active-canary" || stage === "active-rollout"
      ? `已完成 ${completedStages}/${totalStages} 个灰度阶段，当前 ${activeAudiencePercent}% 受众 active；未完成全量前仍不可宣告全面发布。`
      : stage === "active-full"
        ? `全部 ${totalStages} 个灰度阶段均有可信通过回执，签名字段已全量 active。`
        : stage === "held"
          ? `灰度因 ${triggeredStopConditionIds.length} 条停止线暂停；不得继续扩量。`
          : stage === "rolled-back"
            ? `灰度已按签名计划回滚，当前 active 受众为 0。`
            : `部署回执链已失效：${issue}`;
  return { schema: "buffetfishing-v7-formal-deployment-status", stage, activationStatus, validationStatus, completedStages, totalStages, activeAudiencePercent, activeFields, triggeredStopConditionIds, activeReceipt: stage === "rolled-back" || stage === "stale-or-invalid" ? null : lastActivated, latestReceipt, issue, summary };
}
