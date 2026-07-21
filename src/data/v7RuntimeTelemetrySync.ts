import type {
  V7FormalDeploymentReceiptWireResponse,
  V7RuntimeSessionTelemetryPackage,
  V7RuntimeTelemetryAggregateWireResponse,
  V7RuntimeTelemetrySyncWireResponse
} from "../domain/types";
import { getV7RuntimeTelemetryEndpointStatus } from "./v7RuntimeTelemetry";

export interface V7RuntimeTelemetrySyncResult {
  wire: V7RuntimeTelemetrySyncWireResponse | null;
  issue: string | null;
  httpStatus: number | null;
}

interface V7RuntimeTelemetrySyncFetchResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

type V7RuntimeTelemetrySyncFetch = (
  input: string,
  init: { method: "GET"; headers: Record<string, string> }
) => Promise<V7RuntimeTelemetrySyncFetchResponse>;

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

function objectValue(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function exactObjectKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  return canonicalJson(Object.keys(value).sort()) === canonicalJson([...expected].sort());
}

function decodeAggregateWire(payload: unknown): V7RuntimeTelemetryAggregateWireResponse | null {
  const wire = objectValue(payload);
  if (!wire || !exactObjectKeys(wire, ["schema", "envelope", "attestation"]) || wire.schema !== "buffetfishing-v7-runtime-telemetry-aggregate-wire-1") return null;
  const envelope = objectValue(wire.envelope);
  const attestation = objectValue(wire.attestation);
  if (!envelope || !exactObjectKeys(envelope, [
    "schemaVersion", "resultId", "authorityId", "authorityName", "issuedAt", "releaseId", "releaseFingerprint",
    "deploymentReceiptId", "deploymentReceiptFingerprint", "rolloutStageId", "audiencePercent", "bindings", "metrics",
    "stopConditionSnapshots", "verdict", "summary"
  ])) return null;
  if (!attestation || !exactObjectKeys(attestation, ["integrationId", "channel", "authorityId", "payloadFingerprint", "verifiedAt"]) || attestation.integrationId !== "v7-runtime-telemetry-aggregate-adapter-v1" || attestation.channel !== "verified-server") return null;
  return payload as V7RuntimeTelemetryAggregateWireResponse;
}

function decodeDeploymentWire(payload: unknown): V7FormalDeploymentReceiptWireResponse | null {
  const wire = objectValue(payload);
  if (!wire || !exactObjectKeys(wire, ["schema", "envelope", "attestation"]) || wire.schema !== "buffetfishing-v7-formal-deployment-receipt-wire-1") return null;
  const envelope = objectValue(wire.envelope);
  const attestation = objectValue(wire.attestation);
  if (!envelope || !exactObjectKeys(envelope, [
    "schemaVersion", "receiptId", "authorityId", "authorityName", "issuedAt", "releaseId", "releaseFingerprint",
    "deploymentRevision", "configArtifactRef", "configArtifactFingerprint", "rolloutStageId", "audiencePercent",
    "deployedFieldRevisions", "observationStartedAt", "observationEndedAt", "stopConditionSnapshots",
    "telemetryAggregateBinding", "outcome", "decisionReason", "rollbackReceipt"
  ])) return null;
  if (!attestation || !exactObjectKeys(attestation, ["integrationId", "channel", "authorityId", "payloadFingerprint", "verifiedAt"]) || attestation.integrationId !== "v7-formal-deployment-receipt-adapter-v1" || attestation.channel !== "verified-server") return null;
  return payload as V7FormalDeploymentReceiptWireResponse;
}

export function decodeV7RuntimeTelemetrySyncWireResponse(payload: unknown): { wire: V7RuntimeTelemetrySyncWireResponse | null; issue: string | null } {
  const record = objectValue(payload);
  if (!record || !exactObjectKeys(record, ["schema", "aggregate", "deployment"]) || record.schema !== "buffetfishing-v7-runtime-telemetry-sync-wire-1") return { wire: null, issue: "同步响应不是受支持的严格 wire schema" };
  const aggregate = record.aggregate === null ? null : decodeAggregateWire(record.aggregate);
  if (record.aggregate !== null && !aggregate) return { wire: null, issue: "同步响应的 aggregate wire 含未知、缺失或错误字段" };
  const deployment = record.deployment === null ? null : decodeDeploymentWire(record.deployment);
  if (record.deployment !== null && !deployment) return { wire: null, issue: "同步响应的 deployment wire 含未知、缺失或错误字段" };
  return { wire: { schema: "buffetfishing-v7-runtime-telemetry-sync-wire-1", aggregate, deployment }, issue: null };
}

export async function fetchV7RuntimeTelemetrySync(
  endpointRef: string,
  scope: V7RuntimeSessionTelemetryPackage,
  knownAggregateResultIds: string[],
  knownDeploymentReceiptIds: string[],
  fetchImpl: V7RuntimeTelemetrySyncFetch = fetch as V7RuntimeTelemetrySyncFetch
): Promise<V7RuntimeTelemetrySyncResult> {
  const endpointStatus = getV7RuntimeTelemetryEndpointStatus(endpointRef);
  if (endpointStatus.stage !== "endpoint-ready" || !endpointStatus.endpointRef) return { wire: null, issue: endpointStatus.issue ?? "遥测同步 endpoint 无效", httpStatus: null };
  const endpoint = new URL(endpointStatus.endpointRef);
  endpoint.searchParams.set("mode", "sync");
  endpoint.searchParams.set("releaseId", scope.releaseId);
  endpoint.searchParams.set("deploymentReceiptId", scope.deploymentReceiptId);
  endpoint.searchParams.set("rolloutStageId", scope.rolloutStageId);
  endpoint.searchParams.set("knownAggregateResultIds", [...new Set(knownAggregateResultIds)].sort().join(","));
  endpoint.searchParams.set("knownDeploymentReceiptIds", [...new Set(knownDeploymentReceiptIds)].sort().join(","));
  try {
    const response = await fetchImpl(endpoint.toString(), { method: "GET", headers: { accept: "application/json" } });
    if (!response.ok) return { wire: null, issue: `同步服务返回 HTTP ${response.status}`, httpStatus: response.status };
    const decoded = decodeV7RuntimeTelemetrySyncWireResponse(await response.json());
    return { wire: decoded.wire, issue: decoded.issue, httpStatus: response.status };
  } catch (error) {
    return { wire: null, issue: error instanceof Error ? `同步网络失败：${error.name}` : "同步网络失败", httpStatus: null };
  }
}
