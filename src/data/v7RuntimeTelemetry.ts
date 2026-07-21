import type {
  PlayerState,
  VenueRouteId,
  V7FormalRuntimeFieldId,
  V7RuntimeSessionTelemetryMetrics,
  V7RuntimeSessionTelemetryPackage,
  V7RuntimeTelemetryIngestReceiptEnvelope,
  V7RuntimeTelemetryIngestReceiptRecord,
  V7RuntimeTelemetryIngestReceiptTransportAttestation,
  V7RuntimeTelemetryIngestWireResponse,
  V7RuntimeTelemetryAggregateEnvelope,
  V7RuntimeTelemetryAggregateMetrics,
  V7RuntimeTelemetryAggregateRecord,
  V7RuntimeTelemetryAggregateTransportAttestation,
  V7RuntimeTelemetryUploadAttemptRecord,
  V7RuntimeTelemetryUploadEnvelope,
  V7RuntimeTelemetryStopConditionId
} from "../domain/types";
import { V7_FORMAL_RELEASE_STOP_CONDITION_IDS } from "./v7FormalConfigRelease";
import { V7_FORMAL_RUNTIME_FIELD_IDS } from "./v7FormalRuntimeFieldAdapter";

export interface V7RuntimeTelemetryPackageStatus {
  stage: "eligible" | "already-recorded" | "ineligible";
  package: V7RuntimeSessionTelemetryPackage | null;
  issue: string | null;
  summary: string;
}

export interface V7RuntimeTelemetryAggregateStatus {
  stage: "awaiting-client-observations" | "awaiting-upload" | "awaiting-ingest-confirmation" | "awaiting-trusted-aggregate" | "resampling-required" | "monitoring-clear" | "hold-required" | "stale-or-invalid";
  latestResult: V7RuntimeTelemetryAggregateRecord | null;
  packageCount: number;
  persistedPackageCount: number;
  coveredStopConditionCount: number;
  issue: string | null;
  summary: string;
}

export interface V7RuntimeTelemetryEndpointStatus {
  stage: "endpoint-unconfigured" | "endpoint-invalid" | "endpoint-ready";
  endpointRef: string | null;
  endpointHost: string | null;
  issue: string | null;
}

export interface V7RuntimeTelemetryOutboxStatus {
  stage: "endpoint-unconfigured" | "endpoint-invalid" | "idle" | "ready" | "retry-scheduled" | "awaiting-ingest-confirmation" | "retry-exhausted" | "server-rejected";
  endpointHost: string | null;
  pendingPackageCount: number;
  duePackageIds: string[];
  rejectedPackageCount: number;
  exhaustedPackageCount: number;
  nextAttemptAt: string | null;
  summary: string;
}

export interface V7RuntimeTelemetryUploadResult {
  attempt: V7RuntimeTelemetryUploadAttemptRecord;
  response: unknown | null;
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

function round(value: number, digits = 3): number {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

function percentile(values: number[], ratio: number): number {
  if (!values.length) return 0;
  const ordered = [...values].sort((left, right) => left - right);
  return round(ordered[Math.max(0, Math.ceil(ordered.length * ratio) - 1)]);
}

function packageEnvelope(record: V7RuntimeSessionTelemetryPackage): Omit<V7RuntimeSessionTelemetryPackage, "packageFingerprint"> {
  const { packageFingerprint: _fingerprint, ...envelope } = record;
  return envelope;
}

export function getV7RuntimeTelemetryPackageFingerprint(record: V7RuntimeSessionTelemetryPackage): string {
  return fingerprint(packageEnvelope(record));
}

export function getV7RuntimeTelemetryAggregateEnvelopeFingerprint(envelope: V7RuntimeTelemetryAggregateEnvelope): string {
  return fingerprint(envelope);
}

export function toV7RuntimeTelemetryAggregateEnvelope(record: V7RuntimeTelemetryAggregateRecord): V7RuntimeTelemetryAggregateEnvelope {
  const { trust: _trust, importedAtDay: _day, importedAt: _at, transportVerifiedAt: _verified, ...envelope } = record;
  return envelope;
}

export function getV7RuntimeTelemetryUploadEnvelopeFingerprint(envelope: V7RuntimeTelemetryUploadEnvelope): string {
  return fingerprint(envelope);
}

export function getV7RuntimeTelemetryIngestReceiptEnvelopeFingerprint(envelope: V7RuntimeTelemetryIngestReceiptEnvelope): string {
  return fingerprint(envelope);
}

function sameStringSet(actual: string[], expected: readonly string[]): boolean {
  return actual.length === expected.length
    && new Set(actual).size === actual.length
    && canonicalJson([...actual].sort()) === canonicalJson([...expected].sort());
}

function exactSame(left: unknown, right: unknown): boolean {
  return canonicalJson(left) === canonicalJson(right);
}

function exactObjectKeys(value: Record<string, unknown>, expected: string[]): boolean {
  return exactSame(Object.keys(value).sort(), [...expected].sort());
}

function objectValue(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

export function validateV7RuntimeTelemetryClientPackage(record: V7RuntimeSessionTelemetryPackage): string | null {
  if (record.schemaVersion !== 1 || record.status !== "client-observation-only") return "客户端包 schema 或只读状态无效";
  if (getV7RuntimeTelemetryPackageFingerprint(record) !== record.packageFingerprint) return "客户端包完整性指纹不匹配";
  if (!record.packageId || !record.sessionId || !record.evidenceRefs.length || new Set(record.evidenceRefs).size !== record.evidenceRefs.length) return "客户端包身份或 evidence 引用不完整";
  if (record.fieldConsumptions.length !== V7_FORMAL_RUNTIME_FIELD_IDS.length || !sameStringSet(record.fieldConsumptions.map((field) => field.fieldId), V7_FORMAL_RUNTIME_FIELD_IDS) || record.fieldConsumptions.some((field) => field.access !== "materialized-active-value" || field.consumed !== true || !field.adaptedValueFingerprint || !field.evidenceRefs.length)) return "客户端包必须确认六字段完整 active 消费";
  const metrics = record.metrics;
  const numeric = [metrics.maintenanceReserve, metrics.actualRepairPaid, metrics.sessionLoopValue, metrics.sessionCost, metrics.runtimeSessionOutputTarget, metrics.oneTimeRewardGold, metrics.dailyRewardGold, metrics.dailyBudgetCap, metrics.dailyBudgetUsedAfter, ...metrics.weightsKg, ...metrics.fightDurationsSeconds];
  if (!Number.isInteger(metrics.attemptCount) || !Number.isInteger(metrics.landedCount) || !Number.isInteger(metrics.failedCount) || metrics.attemptCount <= 0 || metrics.landedCount < 0 || metrics.failedCount < 0 || metrics.attemptCount !== metrics.landedCount + metrics.failedCount) return "客户端包尝试计数不一致";
  if (metrics.weightsKg.length !== metrics.attemptCount || metrics.fightDurationsSeconds.length !== metrics.attemptCount || numeric.some((value) => !Number.isFinite(value) || value < 0) || metrics.dailyBudgetUsedAfter > metrics.dailyBudgetCap) return "客户端包观测数组、数值范围或奖励预算不一致";
  if (!Number.isFinite(metrics.sessionNetLoop) || !Number.isFinite(metrics.runtimeSessionOutputVariance)) return "客户端包净 LOOP 或产出偏差无效";
  return null;
}

export function createV7RuntimeTelemetryUploadEnvelope(
  state: PlayerState,
  packageId: string,
  createdAt = new Date().toISOString()
): { envelope: V7RuntimeTelemetryUploadEnvelope | null; issue: string | null } {
  const record = (state.v7RuntimeTelemetryPackages ?? []).find((item) => item.packageId === packageId);
  if (!record) return { envelope: null, issue: "找不到待上送的客户端观测包" };
  const issue = validateV7RuntimeTelemetryClientPackage(record);
  if (issue) return { envelope: null, issue };
  if (!Number.isFinite(Date.parse(createdAt))) return { envelope: null, issue: "上送创建时间无效" };
  const attemptNumber = (state.v7RuntimeTelemetryUploadAttempts ?? []).filter((item) => item.packageId === packageId).length + 1;
  return {
    envelope: {
      schemaVersion: 1,
      integrationId: "v7-runtime-session-observation-upload-v1",
      uploadId: `v7-upload:${packageId}:${attemptNumber}`,
      createdAt,
      idempotencyKey: record.packageFingerprint,
      packageId: record.packageId,
      packageFingerprint: record.packageFingerprint,
      releaseId: record.releaseId,
      deploymentReceiptId: record.deploymentReceiptId,
      rolloutStageId: record.rolloutStageId,
      configRevision: record.configRevision,
      materializedArtifactFingerprint: record.materializedArtifactFingerprint,
      observation: record
    },
    issue: null
  };
}

export function validateV7RuntimeTelemetryUploadEnvelope(envelope: V7RuntimeTelemetryUploadEnvelope): string | null {
  if (envelope.schemaVersion !== 1 || envelope.integrationId !== "v7-runtime-session-observation-upload-v1") return "不支持的遥测上送 schema 或 integration";
  if (![envelope.uploadId, envelope.idempotencyKey, envelope.packageId, envelope.packageFingerprint, envelope.releaseId, envelope.deploymentReceiptId, envelope.rolloutStageId, envelope.configRevision, envelope.materializedArtifactFingerprint].every((value) => value.trim().length > 0) || !Number.isFinite(Date.parse(envelope.createdAt))) return "遥测上送身份、来源或时间不完整";
  const issue = validateV7RuntimeTelemetryClientPackage(envelope.observation);
  if (issue) return issue;
  const record = envelope.observation;
  if (envelope.idempotencyKey !== record.packageFingerprint || envelope.packageId !== record.packageId || envelope.packageFingerprint !== record.packageFingerprint || envelope.releaseId !== record.releaseId || envelope.deploymentReceiptId !== record.deploymentReceiptId || envelope.rolloutStageId !== record.rolloutStageId || envelope.configRevision !== record.configRevision || envelope.materializedArtifactFingerprint !== record.materializedArtifactFingerprint) return "上送信封没有精确绑定观测包来源与幂等键";
  return null;
}

interface V7RuntimeTelemetryFetchResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

type V7RuntimeTelemetryFetch = (input: string, init: { method: "POST"; headers: Record<string, string>; body: string }) => Promise<V7RuntimeTelemetryFetchResponse>;

export async function postV7RuntimeTelemetryUpload(
  envelope: V7RuntimeTelemetryUploadEnvelope,
  endpointRef: string,
  attemptedAtDay: number,
  fetchImpl: V7RuntimeTelemetryFetch = fetch as V7RuntimeTelemetryFetch,
  attemptedAt = new Date().toISOString()
): Promise<V7RuntimeTelemetryUploadResult> {
  const requestFingerprint = getV7RuntimeTelemetryUploadEnvelopeFingerprint(envelope);
  const base = { attemptId: `v7-upload-attempt:${envelope.uploadId}`, uploadId: envelope.uploadId, packageId: envelope.packageId, packageFingerprint: envelope.packageFingerprint, requestFingerprint, idempotencyKey: envelope.idempotencyKey, endpointRef, attemptedAtDay, attemptedAt };
  const issue = validateV7RuntimeTelemetryUploadEnvelope(envelope);
  if (issue) return { attempt: { ...base, outcome: "transport-failed", httpStatus: null, failureCode: `invalid-request:${issue}` }, response: null };
  let endpoint: URL;
  try { endpoint = new URL(endpointRef); } catch { return { attempt: { ...base, outcome: "transport-failed", httpStatus: null, failureCode: "invalid-endpoint" }, response: null }; }
  if (endpoint.protocol !== "https:" && !((endpoint.hostname === "127.0.0.1" || endpoint.hostname === "localhost") && endpoint.protocol === "http:")) return { attempt: { ...base, outcome: "transport-failed", httpStatus: null, failureCode: "insecure-endpoint" }, response: null };
  try {
    const response = await fetchImpl(endpoint.toString(), { method: "POST", headers: { "content-type": "application/json", "idempotency-key": envelope.idempotencyKey, "x-payload-fingerprint": requestFingerprint }, body: canonicalJson(envelope) });
    if (!response.ok) return { attempt: { ...base, outcome: "transport-failed", httpStatus: response.status, failureCode: `http-${response.status}` }, response: null };
    return { attempt: { ...base, outcome: "dispatched", httpStatus: response.status, failureCode: null }, response: await response.json() };
  } catch (error) {
    return { attempt: { ...base, outcome: "transport-failed", httpStatus: null, failureCode: error instanceof Error ? `network:${error.name}` : "network:unknown" }, response: null };
  }
}

export function appendV7RuntimeTelemetryUploadAttempt(state: PlayerState, record: V7RuntimeTelemetryUploadAttemptRecord): PlayerState {
  if ((state.v7RuntimeTelemetryUploadAttempts ?? []).some((item) => item.attemptId === record.attemptId)) return state;
  return { ...state, v7RuntimeTelemetryUploadAttempts: [record, ...(state.v7RuntimeTelemetryUploadAttempts ?? [])] };
}

export function getV7RuntimeTelemetryEndpointStatus(rawEndpoint: string | undefined): V7RuntimeTelemetryEndpointStatus {
  const value = rawEndpoint?.trim() ?? "";
  if (!value) return { stage: "endpoint-unconfigured", endpointRef: null, endpointHost: null, issue: null };
  try {
    const endpoint = new URL(value);
    if (endpoint.protocol !== "https:" && !((endpoint.hostname === "127.0.0.1" || endpoint.hostname === "localhost") && endpoint.protocol === "http:")) return { stage: "endpoint-invalid", endpointRef: null, endpointHost: endpoint.host, issue: "生产遥测端点必须使用 HTTPS；HTTP 仅允许 localhost / 127.0.0.1" };
    if (endpoint.username || endpoint.password || endpoint.hash) return { stage: "endpoint-invalid", endpointRef: null, endpointHost: endpoint.host, issue: "遥测端点不能在 URL 中携带凭据或 fragment" };
    return { stage: "endpoint-ready", endpointRef: endpoint.toString(), endpointHost: endpoint.host, issue: null };
  } catch {
    return { stage: "endpoint-invalid", endpointRef: null, endpointHost: null, issue: "遥测端点不是有效 URL" };
  }
}

const V7_RUNTIME_TELEMETRY_RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 600_000, 1_800_000, 3_600_000, 7_200_000, 14_400_000] as const;

export function getV7RuntimeTelemetryOutboxStatus(
  state: PlayerState,
  rawEndpoint: string | undefined,
  now = new Date().toISOString()
): V7RuntimeTelemetryOutboxStatus {
  const endpoint = getV7RuntimeTelemetryEndpointStatus(rawEndpoint);
  const packages = state.v7RuntimeTelemetryPackages ?? [];
  if (endpoint.stage === "endpoint-unconfigured") return { stage: "endpoint-unconfigured", endpointHost: null, pendingPackageCount: packages.length, duePackageIds: [], rejectedPackageCount: 0, exhaustedPackageCount: 0, nextAttemptAt: null, summary: "未配置遥测 HTTPS endpoint；观测包只保存在本地 outbox，不会尝试网络上送。" };
  if (endpoint.stage === "endpoint-invalid") return { stage: "endpoint-invalid", endpointHost: endpoint.endpointHost, pendingPackageCount: packages.length, duePackageIds: [], rejectedPackageCount: 0, exhaustedPackageCount: 0, nextAttemptAt: null, summary: endpoint.issue ?? "遥测 endpoint 无效。" };
  const nowMs = Date.parse(now);
  const persisted = new Set((state.v7RuntimeTelemetryIngestReceipts ?? []).filter((receipt) => receipt.outcome === "accepted" || receipt.outcome === "duplicate").map((receipt) => receipt.packageId));
  const rejected = new Set((state.v7RuntimeTelemetryIngestReceipts ?? []).filter((receipt) => receipt.outcome === "rejected").map((receipt) => receipt.packageId));
  const pending = packages.filter((record) => !persisted.has(record.packageId) && !rejected.has(record.packageId));
  const duePackageIds: string[] = [];
  const nextTimes: number[] = [];
  let exhaustedPackageCount = 0;
  let awaitingConfirmationCount = 0;
  for (const record of pending) {
    const attempts = (state.v7RuntimeTelemetryUploadAttempts ?? []).filter((attempt) => attempt.packageId === record.packageId).sort((left, right) => Date.parse(left.attemptedAt) - Date.parse(right.attemptedAt));
    if (!attempts.length) { duePackageIds.push(record.packageId); continue; }
    if (attempts.length >= V7_RUNTIME_TELEMETRY_RETRY_DELAYS_MS.length) { exhaustedPackageCount += 1; continue; }
    const last = attempts.at(-1)!;
    const delay = V7_RUNTIME_TELEMETRY_RETRY_DELAYS_MS[Math.min(attempts.length - 1, V7_RUNTIME_TELEMETRY_RETRY_DELAYS_MS.length - 1)];
    const nextAt = Date.parse(last.attemptedAt) + delay;
    if (last.outcome === "dispatched" && nowMs < nextAt) awaitingConfirmationCount += 1;
    if (nowMs >= nextAt) duePackageIds.push(record.packageId);
    else nextTimes.push(nextAt);
  }
  duePackageIds.sort((left, right) => Date.parse(packages.find((item) => item.packageId === left)?.createdAt ?? "") - Date.parse(packages.find((item) => item.packageId === right)?.createdAt ?? ""));
  const nextAttemptAt = nextTimes.length ? new Date(Math.min(...nextTimes)).toISOString() : null;
  if (duePackageIds.length) return { stage: "ready", endpointHost: endpoint.endpointHost, pendingPackageCount: pending.length, duePackageIds, rejectedPackageCount: rejected.size, exhaustedPackageCount, nextAttemptAt: now, summary: `outbox 有 ${duePackageIds.length} 个包到达上送时间；每轮只处理一个，避免并发覆盖玩家存档。${rejected.size ? `另有 ${rejected.size} 个包已被服务端拒绝。` : ""}` };
  if (rejected.size) return { stage: "server-rejected", endpointHost: endpoint.endpointHost, pendingPackageCount: pending.length, duePackageIds, rejectedPackageCount: rejected.size, exhaustedPackageCount, nextAttemptAt, summary: `${rejected.size} 个观测包被可信服务明确拒绝；保留回执，不自动重试该包。` };
  if (!pending.length) return { stage: "idle", endpointHost: endpoint.endpointHost, pendingPackageCount: 0, duePackageIds: [], rejectedPackageCount: 0, exhaustedPackageCount: 0, nextAttemptAt: null, summary: "当前所有客户端观测包都已取得可信持久化确认。" };
  if (exhaustedPackageCount) return { stage: "retry-exhausted", endpointHost: endpoint.endpointHost, pendingPackageCount: pending.length, duePackageIds: [], rejectedPackageCount: 0, exhaustedPackageCount, nextAttemptAt, summary: `${exhaustedPackageCount} 个包已达到 8 次自动尝试上限；保留本地事实，等待运维处理。` };
  if (awaitingConfirmationCount) return { stage: "awaiting-ingest-confirmation", endpointHost: endpoint.endpointHost, pendingPackageCount: pending.length, duePackageIds: [], rejectedPackageCount: 0, exhaustedPackageCount: 0, nextAttemptAt, summary: `${awaitingConfirmationCount} 个请求已发出，正在等待可信持久化确认；超时后按相同幂等键重试。` };
  return { stage: "retry-scheduled", endpointHost: endpoint.endpointHost, pendingPackageCount: pending.length, duePackageIds: [], rejectedPackageCount: 0, exhaustedPackageCount: 0, nextAttemptAt, summary: `传输失败已进入退避；下次尝试 ${nextAttemptAt ?? "等待调度"}。` };
}

export function decodeV7RuntimeTelemetryIngestWireResponse(payload: unknown): { wire: V7RuntimeTelemetryIngestWireResponse | null; issue: string | null } {
  const wire = objectValue(payload);
  if (!wire || !exactObjectKeys(wire, ["schema", "envelope", "attestation"]) || wire.schema !== "buffetfishing-v7-runtime-telemetry-ingest-wire-1") return { wire: null, issue: "接收响应不是受支持的严格 wire schema" };
  const envelope = objectValue(wire.envelope);
  const attestation = objectValue(wire.attestation);
  if (!envelope || !exactObjectKeys(envelope, ["schemaVersion", "receiptId", "authorityId", "authorityName", "issuedAt", "uploadId", "requestFingerprint", "packageId", "packageFingerprint", "idempotencyKey", "releaseId", "deploymentReceiptId", "rolloutStageId", "outcome", "persistedObservationId", "storageRevision", "rejectionReason", "aggregationWindowRef"])) return { wire: null, issue: "接收响应 envelope 含未知、缺失或错误字段" };
  if (!attestation || !exactObjectKeys(attestation, ["integrationId", "channel", "authorityId", "payloadFingerprint", "verifiedAt"]) || attestation.integrationId !== "v7-runtime-telemetry-ingest-receipt-adapter-v1" || attestation.channel !== "verified-server") return { wire: null, issue: "接收响应缺少可信传输 attestation" };
  return { wire: payload as V7RuntimeTelemetryIngestWireResponse, issue: null };
}

export function applyV7RuntimeTelemetryUploadResult(
  state: PlayerState,
  result: V7RuntimeTelemetryUploadResult
): { state: PlayerState; issue: string | null } {
  if (result.attempt.outcome !== "dispatched" || result.response === null) return { state: appendV7RuntimeTelemetryUploadAttempt(state, result.attempt), issue: result.attempt.failureCode };
  const decoded = decodeV7RuntimeTelemetryIngestWireResponse(result.response);
  if (!decoded.wire) {
    const invalidAttempt: V7RuntimeTelemetryUploadAttemptRecord = { ...result.attempt, outcome: "response-invalid", failureCode: decoded.issue ?? "invalid-wire-response" };
    return { state: appendV7RuntimeTelemetryUploadAttempt(state, invalidAttempt), issue: invalidAttempt.failureCode };
  }
  const withAttempt = appendV7RuntimeTelemetryUploadAttempt(state, result.attempt);
  const imported = importV7RuntimeTelemetryIngestReceipt(withAttempt, decoded.wire.envelope, decoded.wire.attestation);
  if (imported.issue) {
    const invalidAttempt: V7RuntimeTelemetryUploadAttemptRecord = { ...result.attempt, outcome: "response-invalid", failureCode: imported.issue };
    return { state: appendV7RuntimeTelemetryUploadAttempt(state, invalidAttempt), issue: imported.issue };
  }
  return imported;
}

export function validateV7RuntimeTelemetryIngestReceiptEnvelope(
  envelope: V7RuntimeTelemetryIngestReceiptEnvelope,
  attempts: V7RuntimeTelemetryUploadAttemptRecord[],
  packages: V7RuntimeSessionTelemetryPackage[]
): string | null {
  if (envelope.schemaVersion !== 1 || ![envelope.receiptId, envelope.authorityId, envelope.authorityName, envelope.uploadId, envelope.requestFingerprint, envelope.packageId, envelope.packageFingerprint, envelope.idempotencyKey, envelope.releaseId, envelope.deploymentReceiptId, envelope.rolloutStageId].every((value) => value.trim().length > 0) || !Number.isFinite(Date.parse(envelope.issuedAt))) return "接收确认 schema、身份、来源或时间不完整";
  const attempt = attempts.find((item) => item.uploadId === envelope.uploadId && item.outcome === "dispatched");
  if (!attempt || attempt.requestFingerprint !== envelope.requestFingerprint || Date.parse(envelope.issuedAt) < Date.parse(attempt.attemptedAt)) return "接收确认没有绑定已成功发出的请求或时序无效";
  const record = packages.find((item) => item.packageId === envelope.packageId);
  if (!record || record.packageFingerprint !== envelope.packageFingerprint || envelope.idempotencyKey !== record.packageFingerprint || envelope.packageId !== attempt.packageId || envelope.packageFingerprint !== attempt.packageFingerprint || envelope.idempotencyKey !== attempt.idempotencyKey) return "接收确认没有精确绑定本地观测包与幂等键";
  if (envelope.releaseId !== record.releaseId || envelope.deploymentReceiptId !== record.deploymentReceiptId || envelope.rolloutStageId !== record.rolloutStageId) return "接收确认的 release、receipt 或 rollout stage 不匹配";
  if (envelope.outcome === "accepted" || envelope.outcome === "duplicate") {
    if (![envelope.persistedObservationId, envelope.storageRevision, envelope.aggregationWindowRef].every((value) => typeof value === "string" && value.trim().length > 0) || envelope.rejectionReason !== null) return "accepted / duplicate 必须返回持久化 ID、存储 revision、聚合窗口且不能携带拒绝原因";
  } else if (envelope.persistedObservationId !== null || envelope.storageRevision !== null || envelope.aggregationWindowRef !== null || !envelope.rejectionReason?.trim()) return "rejected 只能返回拒绝原因，不能伪造持久化记录";
  return null;
}

export function importV7RuntimeTelemetryIngestReceipt(
  state: PlayerState,
  envelope: V7RuntimeTelemetryIngestReceiptEnvelope,
  attestation: V7RuntimeTelemetryIngestReceiptTransportAttestation
): { state: PlayerState; issue: string | null } {
  if ((state.v7RuntimeTelemetryIngestReceipts ?? []).some((record) => record.receiptId === envelope.receiptId || record.uploadId === envelope.uploadId)) return { state, issue: "接收 receipt 或 upload ID 已完成，记录只追加且不可覆盖" };
  if (attestation.integrationId !== "v7-runtime-telemetry-ingest-receipt-adapter-v1" || attestation.channel !== "verified-server") return { state, issue: "不是可信遥测接收确认适配层" };
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7RuntimeTelemetryIngestReceiptEnvelopeFingerprint(envelope) || !Number.isFinite(Date.parse(attestation.verifiedAt))) return { state, issue: "接收确认的 authority、载荷指纹或传输时间无效" };
  const issue = validateV7RuntimeTelemetryIngestReceiptEnvelope(envelope, state.v7RuntimeTelemetryUploadAttempts ?? [], state.v7RuntimeTelemetryPackages ?? []);
  if (issue) return { state, issue };
  const record: V7RuntimeTelemetryIngestReceiptRecord = { ...envelope, trust: "verified-server", importedAtDay: state.currentDay, importedAt: new Date().toISOString(), transportVerifiedAt: attestation.verifiedAt };
  return { state: { ...state, v7RuntimeTelemetryIngestReceipts: [record, ...(state.v7RuntimeTelemetryIngestReceipts ?? [])] }, issue: null };
}

function deriveSessionLedger(state: PlayerState, sessionId: string) {
  const ordered = (state.sessionEvidence ?? [])
    .filter((record) => record.sessionId === sessionId)
    .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
  if (!ordered.length) return null;
  const first = ordered[0];
  const last = ordered.at(-1)!;
  const startedAt = ordered.map((record) => record.sessionStartedAt).find(Boolean) ?? first.createdAt;
  const spanMinutes = Math.max(0, (Date.parse(last.createdAt) - Date.parse(startedAt)) / 60_000);
  const activeMinutes = ordered.reduce((sum, record) => sum + (record.elapsedSeconds ?? 0) / 60, 0);
  const maintenanceReserve = ordered.reduce((sum, record) => sum + (record.maintenanceReserve ?? 0), 0);
  const actualRepairPaid = (state.sessionCostAdjustments ?? []).filter((item) => item.sessionId === sessionId && item.kind === "repair-payment").reduce((sum, item) => sum + item.amount, 0);
  const loopValue = ordered.reduce((sum, record) => sum + (record.sessionLoopValue ?? 0), 0);
  const directAttemptCost = ordered.reduce((sum, record) => sum + (record.directAttemptCost ?? record.sessionCost ?? 0), 0);
  const lureLossCost = ordered.reduce((sum, record) => sum + (record.lureLossCost ?? 0), 0);
  const totalCost = directAttemptCost + (actualRepairPaid > 0 ? actualRepairPaid : maintenanceReserve) + lureLossCost;
  const runtimeOutputTarget = ordered.map((record) => record.runtimeSessionOutputTarget).find((value) => value !== undefined) ?? null;
  return {
    venueId: first.venueId,
    routeId: first.routeId as VenueRouteId,
    attemptCount: ordered.length,
    landedCount: ordered.filter((record) => record.outcome === "landed").length,
    failedCount: ordered.filter((record) => record.outcome !== "landed").length,
    maintenanceReserve,
    actualRepairPaid,
    loopValue,
    totalCost,
    netLoop: loopValue - totalCost,
    runtimeOutputTarget,
    runtimeOutputVariance: runtimeOutputTarget === null ? null : loopValue - runtimeOutputTarget,
    oneTimeRewardGold: ordered.reduce((sum, record) => sum + (record.oneTimeRewardGold ?? 0), 0),
    isStandard: Math.max(spanMinutes, activeMinutes) >= 45 && ordered.length >= 3
  };
}

function metricsFromPackages(packages: V7RuntimeSessionTelemetryPackage[]): V7RuntimeTelemetryAggregateMetrics {
  const weights = packages.flatMap((record) => record.metrics.weightsKg);
  const durations = packages.flatMap((record) => record.metrics.fightDurationsSeconds);
  return {
    sessionCount: packages.length,
    attemptCount: packages.reduce((sum, record) => sum + record.metrics.attemptCount, 0),
    landedCount: packages.reduce((sum, record) => sum + record.metrics.landedCount, 0),
    weightP50Kg: percentile(weights, 0.5),
    weightP90Kg: percentile(weights, 0.9),
    fightDurationP50Seconds: percentile(durations, 0.5),
    fightDurationP90Seconds: percentile(durations, 0.9),
    maintenanceReserve: round(packages.reduce((sum, record) => sum + record.metrics.maintenanceReserve, 0)),
    actualRepairPaid: round(packages.reduce((sum, record) => sum + record.metrics.actualRepairPaid, 0)),
    sessionLoopValue: round(packages.reduce((sum, record) => sum + record.metrics.sessionLoopValue, 0)),
    runtimeSessionOutputVariance: round(packages.reduce((sum, record) => sum + record.metrics.runtimeSessionOutputVariance, 0)),
    oneTimeRewardGold: round(packages.reduce((sum, record) => sum + record.metrics.oneTimeRewardGold, 0)),
    dailyRewardGold: round(packages.reduce((sum, record) => sum + record.metrics.dailyRewardGold, 0))
  };
}

export function buildV7RuntimeSessionTelemetryPackage(
  state: PlayerState,
  sessionId: string,
  createdAt = new Date().toISOString()
): V7RuntimeTelemetryPackageStatus {
  const reject = (issue: string): V7RuntimeTelemetryPackageStatus => ({ stage: "ineligible", package: null, issue, summary: `该 Session 不能冻结可信观测事实：${issue}` });
  const evidence = (state.sessionEvidence ?? [])
    .filter((record) => record.sessionId === sessionId)
    .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
  if (!evidence.length) return reject("没有已结算 evidence");
  const ledger = deriveSessionLedger(state, sessionId);
  if (!ledger) return reject("缺少 Session 账本");
  const snapshots = evidence.map((record) => record.runtimeConfigSnapshot);
  if (snapshots.some((snapshot) => !snapshot)) return reject("存在未冻结配置快照的 evidence");
  const snapshot = snapshots[0]!;
  if (snapshot.source !== "active-release" || snapshot.appliedSource !== "active-release" || snapshot.materializationStage !== "materialized-active") return reject("仅接受 active release 的六字段完整物化 Session");
  if (snapshots.some((item) => item!.snapshotFingerprint !== snapshot.snapshotFingerprint)) return reject("同一 Session 内配置快照不一致");
  if (evidence.some((record) => record.runtimeConfigConsumerSource !== "active-release" || record.runtimeConfigConsumerRevision !== snapshot.configRevision)) return reject("消费者来源或 revision 与冻结快照不一致");
  if (![snapshot.releaseId, snapshot.releaseFingerprint, snapshot.deploymentReceiptId, snapshot.deploymentReceiptFingerprint, snapshot.audienceAssignmentId, snapshot.materializedArtifactId, snapshot.materializedArtifactFingerprint].every(Boolean)) return reject("release、receipt、assignment 或 artifact 来源链不完整");
  if (snapshot.fieldReads.length !== V7_FORMAL_RUNTIME_FIELD_IDS.length || !sameStringSet(snapshot.fieldReads.map((field) => field.fieldId), V7_FORMAL_RUNTIME_FIELD_IDS) || snapshot.fieldReads.some((field) => field.access !== "materialized-active-value")) return reject("六字段消费读取不是完整 materialized-active 集合");
  if (evidence.some((record) => record.weightKg === undefined || record.elapsedSeconds === undefined)) return reject("鱼重或搏鱼时长观测缺失");
  if (ledger.runtimeOutputTarget === null || ledger.runtimeOutputVariance === null) return reject("Session 产出目标或偏差缺失");
  const assignment = (state.v7FormalAudienceAssignments ?? []).find((record) => record.assignmentId === snapshot.audienceAssignmentId);
  if (!assignment || !assignment.eligible || assignment.releaseId !== snapshot.releaseId || assignment.deploymentReceiptId !== snapshot.deploymentReceiptId) return reject("匿名受众证明缺失、失配或不符合资格");
  const artifact = (state.v7FormalConfigArtifacts ?? []).find((record) => record.artifactId === snapshot.materializedArtifactId);
  const rewardBudget = artifact?.fields.find((field) => field.fieldId === "economy.reward_budget");
  if (!artifact || !rewardBudget || rewardBudget.fieldId !== "economy.reward_budget") return reject("无法从冻结制品核验奖励预算");
  const dailyLedgers = (state.marketTasks ?? []).flatMap((task) => task.ledger && task.ledger.sessionId === sessionId ? [task.ledger] : []);
  if (dailyLedgers.some((item) => item.runtimeConfigRevision !== snapshot.configRevision)) return reject("DAILY 奖励账本 revision 与 Session 不一致");
  const evidenceRefs = evidence.map((record) => record.id);
  const metrics: V7RuntimeSessionTelemetryMetrics = {
    attemptCount: ledger.attemptCount,
    landedCount: ledger.landedCount,
    failedCount: ledger.failedCount,
    weightsKg: evidence.map((record) => round(record.weightKg!)),
    fightDurationsSeconds: evidence.map((record) => round(record.elapsedSeconds!)),
    maintenanceReserve: round(ledger.maintenanceReserve),
    actualRepairPaid: round(ledger.actualRepairPaid),
    sessionLoopValue: round(ledger.loopValue),
    sessionCost: round(ledger.totalCost),
    sessionNetLoop: round(ledger.netLoop),
    runtimeSessionOutputTarget: round(ledger.runtimeOutputTarget),
    runtimeSessionOutputVariance: round(ledger.runtimeOutputVariance),
    oneTimeRewardGold: round(ledger.oneTimeRewardGold),
    dailyRewardGold: round(dailyLedgers.reduce((sum, item) => sum + item.dailyGold, 0)),
    dailyBudgetCap: rewardBudget.value.dailyCap,
    dailyBudgetUsedAfter: round(dailyLedgers.reduce((maximum, item) => Math.max(maximum, item.runtimeDailyBudgetUsedAfter ?? 0), 0))
  };
  const packageId = `v7-runtime-session:${sessionId}:${snapshot.snapshotFingerprint}`;
  const existing = (state.v7RuntimeTelemetryPackages ?? []).find((record) => record.packageId === packageId);
  if (existing) return { stage: "already-recorded", package: existing, issue: null, summary: "该 Session 的同一冻结配置观测包已经只追加记录。" };
  const draft = {
    schemaVersion: 1 as const,
    packageId,
    status: "client-observation-only" as const,
    createdAtDay: evidence.at(-1)!.createdAtDay,
    createdAt,
    sessionId,
    sessionStartedAt: evidence[0].sessionStartedAt ?? evidence[0].createdAt,
    sessionEndedAt: evidence.at(-1)!.createdAt,
    venueId: ledger.venueId,
    routeId: ledger.routeId,
    isStandardSession: ledger.isStandard,
    evidenceRefs,
    releaseId: snapshot.releaseId!,
    releaseFingerprint: snapshot.releaseFingerprint!,
    deploymentReceiptId: snapshot.deploymentReceiptId!,
    deploymentReceiptFingerprint: snapshot.deploymentReceiptFingerprint!,
    audienceAssignmentId: snapshot.audienceAssignmentId!,
    rolloutStageId: assignment.rolloutStageId,
    audiencePercent: assignment.audiencePercent,
    configRevision: snapshot.configRevision,
    configArtifactRef: snapshot.configArtifactRef,
    configArtifactFingerprint: snapshot.configArtifactFingerprint,
    materializedArtifactId: snapshot.materializedArtifactId!,
    materializedArtifactFingerprint: snapshot.materializedArtifactFingerprint!,
    sessionSnapshotFingerprint: snapshot.snapshotFingerprint,
    fieldConsumptions: snapshot.fieldReads.map((field) => ({ fieldId: field.fieldId, access: "materialized-active-value" as const, adaptedValueFingerprint: field.adaptedValueFingerprint, consumed: true as const, evidenceRefs })),
    metrics
  };
  const record: V7RuntimeSessionTelemetryPackage = { ...draft, packageFingerprint: fingerprint(draft) };
  return { stage: "eligible", package: record, issue: null, summary: "六字段消费、运行结果、维修与奖励事实已冻结；该包仍只是一份客户端观测。" };
}

export function appendV7RuntimeSessionTelemetryPackage(state: PlayerState, record: V7RuntimeSessionTelemetryPackage): PlayerState {
  if ((state.v7RuntimeTelemetryPackages ?? []).some((item) => item.packageId === record.packageId)) return state;
  if (getV7RuntimeTelemetryPackageFingerprint(record) !== record.packageFingerprint) return state;
  return { ...state, v7RuntimeTelemetryPackages: [record, ...(state.v7RuntimeTelemetryPackages ?? [])] };
}

export function validateV7RuntimeTelemetryAggregateEnvelope(
  envelope: V7RuntimeTelemetryAggregateEnvelope,
  packages: V7RuntimeSessionTelemetryPackage[],
  ingestReceipts?: V7RuntimeTelemetryIngestReceiptRecord[]
): string | null {
  if (envelope.schemaVersion !== 1) return "不支持的遥测聚合 schema";
  if (![envelope.resultId, envelope.authorityId, envelope.authorityName, envelope.summary].every((value) => value.trim().length >= 2) || !Number.isFinite(Date.parse(envelope.issuedAt))) return "聚合身份、authority、时间或摘要不完整";
  if (envelope.bindings.length < 3 || new Set(envelope.bindings.map((binding) => binding.packageId)).size !== envelope.bindings.length || new Set(envelope.bindings.map((binding) => binding.sessionId)).size !== envelope.bindings.length) return "可信聚合至少需要三个不重复 Session 观测包";
  const bound: V7RuntimeSessionTelemetryPackage[] = [];
  for (const binding of envelope.bindings) {
    const record = packages.find((item) => item.packageId === binding.packageId);
    if (!record || record.packageFingerprint !== binding.packageFingerprint || record.sessionId !== binding.sessionId || record.audienceAssignmentId !== binding.audienceAssignmentId) return "聚合绑定的客户端包不存在、已被篡改或来源不匹配";
    const packageIssue = validateV7RuntimeTelemetryClientPackage(record);
    if (packageIssue) return packageIssue;
    if (ingestReceipts) {
      const receipt = ingestReceipts.find((item) => item.receiptId === binding.ingestReceiptId && item.persistedObservationId === binding.persistedObservationId);
      if (!receipt || (receipt.outcome !== "accepted" && receipt.outcome !== "duplicate") || receipt.packageId !== record.packageId || receipt.packageFingerprint !== record.packageFingerprint || receipt.trust !== "verified-server") return "聚合绑定的观测包没有可信持久化确认";
    }
    bound.push(record);
  }
  if (bound.some((record) => record.releaseId !== envelope.releaseId || record.releaseFingerprint !== envelope.releaseFingerprint || record.deploymentReceiptId !== envelope.deploymentReceiptId || record.deploymentReceiptFingerprint !== envelope.deploymentReceiptFingerprint || record.rolloutStageId !== envelope.rolloutStageId || record.audiencePercent !== envelope.audiencePercent)) return "聚合混入了不同 release、receipt 或 rollout stage 的观测包";
  const first = bound[0];
  if (bound.some((record) => record.configRevision !== first.configRevision || record.configArtifactFingerprint !== first.configArtifactFingerprint || record.materializedArtifactFingerprint !== first.materializedArtifactFingerprint)) return "聚合混入了不同 config revision 或 artifact 指纹的观测包";
  if (!exactSame(envelope.metrics, metricsFromPackages(bound))) return "聚合指标不能由绑定观测包精确重算";
  const stopIds = envelope.stopConditionSnapshots.map((item) => item.stopConditionId);
  if (!sameStringSet(stopIds, V7_FORMAL_RELEASE_STOP_CONDITION_IDS)) return "聚合必须且只能覆盖全部九条 V7 停止线";
  const boundIds = bound.map((record) => record.packageId);
  for (const snapshot of envelope.stopConditionSnapshots) {
    if (!snapshot.rationale.trim() || !snapshot.packageIds.length || snapshot.packageIds.some((id) => !boundIds.includes(id)) || snapshot.evidenceRefs.some((ref) => !bound.some((record) => record.evidenceRefs.includes(ref)))) return `${snapshot.stopConditionId} 的包或 evidence 绑定不完整`;
  }
  const expectedVerdict = envelope.stopConditionSnapshots.some((item) => item.state === "triggered") ? "hold-required" : "monitoring-clear";
  if (envelope.verdict !== expectedVerdict) return "聚合 verdict 与九条停止线状态不一致";
  return null;
}

export function importV7RuntimeTelemetryAggregate(
  state: PlayerState,
  envelope: V7RuntimeTelemetryAggregateEnvelope,
  attestation: V7RuntimeTelemetryAggregateTransportAttestation
): { state: PlayerState; issue: string | null } {
  if ((state.v7RuntimeTelemetryAggregateResults ?? []).some((record) => record.resultId === envelope.resultId)) return { state, issue: "result ID 已导入，记录只追加且不可覆盖" };
  if (attestation.integrationId !== "v7-runtime-telemetry-aggregate-adapter-v1" || attestation.channel !== "verified-server") return { state, issue: "不是可信遥测聚合适配层" };
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7RuntimeTelemetryAggregateEnvelopeFingerprint(envelope) || !Number.isFinite(Date.parse(attestation.verifiedAt))) return { state, issue: "来源、载荷完整性或传输时间校验失败" };
  const issue = validateV7RuntimeTelemetryAggregateEnvelope(envelope, state.v7RuntimeTelemetryPackages ?? [], state.v7RuntimeTelemetryIngestReceipts ?? []);
  if (issue) return { state, issue };
  const record: V7RuntimeTelemetryAggregateRecord = { ...envelope, trust: "verified-server", importedAtDay: state.currentDay, importedAt: new Date().toISOString(), transportVerifiedAt: attestation.verifiedAt };
  return { state: { ...state, v7RuntimeTelemetryAggregateResults: [record, ...(state.v7RuntimeTelemetryAggregateResults ?? [])] }, issue: null };
}

export function getV7RuntimeTelemetryAggregateStatus(state: PlayerState): V7RuntimeTelemetryAggregateStatus {
  const allPackages = state.v7RuntimeTelemetryPackages ?? [];
  if (!allPackages.length) return { stage: "awaiting-client-observations", latestResult: null, packageCount: 0, persistedPackageCount: 0, coveredStopConditionCount: 0, issue: null, summary: "尚无 active materialized Session 观测包；客户端不能自证灰度状态。" };
  const latestPackage = [...allPackages].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))[0];
  const sameScope = (record: V7RuntimeSessionTelemetryPackage) => record.releaseId === latestPackage.releaseId
    && record.deploymentReceiptId === latestPackage.deploymentReceiptId
    && record.rolloutStageId === latestPackage.rolloutStageId
    && record.audiencePercent === latestPackage.audiencePercent
    && record.configRevision === latestPackage.configRevision
    && record.materializedArtifactFingerprint === latestPackage.materializedArtifactFingerprint;
  const packages = allPackages.filter(sameScope);
  const receipts = state.v7RuntimeTelemetryIngestReceipts ?? [];
  const persistedIds = new Set(receipts.filter((receipt) => (receipt.outcome === "accepted" || receipt.outcome === "duplicate") && packages.some((record) => record.packageId === receipt.packageId && record.packageFingerprint === receipt.packageFingerprint)).map((receipt) => receipt.packageId));
  const persistedPackageCount = persistedIds.size;
  const attempts = state.v7RuntimeTelemetryUploadAttempts ?? [];
  const undispatched = packages.filter((record) => !persistedIds.has(record.packageId) && !attempts.some((attempt) => attempt.packageId === record.packageId && attempt.outcome === "dispatched"));
  const matchingResult = (state.v7RuntimeTelemetryAggregateResults ?? []).find((result) => result.releaseId === latestPackage.releaseId && result.deploymentReceiptId === latestPackage.deploymentReceiptId && result.rolloutStageId === latestPackage.rolloutStageId && result.audiencePercent === latestPackage.audiencePercent) ?? null;
  const olderResult = (state.v7RuntimeTelemetryAggregateResults ?? [])[0] ?? null;
  if (!matchingResult && olderResult) return { stage: "resampling-required", latestResult: olderResult, packageCount: packages.length, persistedPackageCount, coveredStopConditionCount: 0, issue: null, summary: `当前 ${latestPackage.rolloutStageId} / ${latestPackage.configRevision} 与上一聚合范围不同；旧结果保留只读，但必须重新上送并聚合至少三个当前 Session。` };
  if (undispatched.length) return { stage: "awaiting-upload", latestResult: matchingResult, packageCount: packages.length, persistedPackageCount, coveredStopConditionCount: 0, issue: null, summary: `当前范围有 ${undispatched.length} 个客户端观测包尚未成功发出；失败可按相同幂等键重试。` };
  if (persistedPackageCount < packages.length) return { stage: "awaiting-ingest-confirmation", latestResult: matchingResult, packageCount: packages.length, persistedPackageCount, coveredStopConditionCount: 0, issue: null, summary: `已发出 ${packages.length} 个观测包，可信接收服务确认持久化 ${persistedPackageCount} 个；未确认包不能进入聚合。` };
  if (packages.length < 3) return { stage: "awaiting-client-observations", latestResult: matchingResult, packageCount: packages.length, persistedPackageCount, coveredStopConditionCount: 0, issue: null, summary: `当前 release/stage 已持久化 ${persistedPackageCount}/3 个不重复 Session；继续采样，不复用上一阶段结论。` };
  if (!matchingResult) return { stage: "awaiting-trusted-aggregate", latestResult: null, packageCount: packages.length, persistedPackageCount, coveredStopConditionCount: 0, issue: null, summary: `当前范围已有 ${persistedPackageCount} 个持久化观测；等待可信服务重算指标并覆盖九条停止线。` };
  const issue = validateV7RuntimeTelemetryAggregateEnvelope(matchingResult, packages, receipts);
  if (issue) return { stage: "stale-or-invalid", latestResult: matchingResult, packageCount: packages.length, persistedPackageCount, coveredStopConditionCount: 0, issue, summary: `最新可信聚合记录已失效：${issue}` };
  return {
    stage: matchingResult.verdict,
    latestResult: matchingResult,
    packageCount: packages.length,
    persistedPackageCount,
    coveredStopConditionCount: matchingResult.stopConditionSnapshots.length,
    issue: null,
    summary: matchingResult.verdict === "hold-required" ? "可信遥测聚合命中至少一条停止线；后续灰度必须暂停，由部署系统另行回执。" : "可信遥测聚合覆盖九条停止线且当前未触发；是否继续灰度仍由部署系统回执决定。"
  };
}

export function createV7RuntimeTelemetryAggregateMetrics(packages: V7RuntimeSessionTelemetryPackage[]): V7RuntimeTelemetryAggregateMetrics {
  return metricsFromPackages(packages);
}

export const V7_RUNTIME_TELEMETRY_STOP_CONDITION_IDS = V7_FORMAL_RELEASE_STOP_CONDITION_IDS as readonly V7RuntimeTelemetryStopConditionId[];
