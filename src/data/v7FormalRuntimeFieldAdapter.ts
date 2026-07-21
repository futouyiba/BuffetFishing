import type {
  V7FormalRuntimeFieldId,
  V7FormalRuntimeFieldRead,
  V7FormalSessionConfigSnapshot
} from "../domain/types";
import type { V7FormalContentManifest } from "./v7FormalContentManifest";
import { V7_FORMAL_CONTENT_MANIFEST } from "./v7FormalContentManifest";
import type { V7FormalRuntimeConfigResolution } from "./v7FormalRuntimeConfig";
import type { V7FormalRuntimeMaterializationStatus } from "./v7FormalConfigArtifact";

export const V7_FORMAL_RUNTIME_FIELD_IDS: V7FormalRuntimeFieldId[] = [
  "fish.weight_distribution",
  "fight.duration_distribution",
  "fight.behavior_profile",
  "economy.repair_cost",
  "economy.session_output",
  "economy.reward_budget"
];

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

function candidateBinding(fieldId: V7FormalRuntimeFieldId, manifest: V7FormalContentManifest) {
  return manifest.packages.flatMap((item) => item.fieldBindings).find((item) => item.fieldId === fieldId) ?? null;
}

/**
 * 只返回经过 resolver 授权的引用，不返回可被业务误当成正式数值的 unknown payload。
 * 外部制品正文接入前，active/fallback 都必须先由后续签名制品解码器物化。
 */
export function getV7FormalRuntimeFieldReads(
  resolution: V7FormalRuntimeConfigResolution,
  manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST,
  materialization?: V7FormalRuntimeMaterializationStatus
): V7FormalRuntimeFieldRead[] {
  return V7_FORMAL_RUNTIME_FIELD_IDS.map((fieldId) => {
    const binding = candidateBinding(fieldId, manifest);
    const activeRevision = resolution.provenance.fieldRevisions.find((item) => item.fieldId === fieldId);
    const access = materialization?.stage === "materialized-active"
      ? "materialized-active-value"
      : materialization?.stage === "materialized-fallback"
        ? "materialized-fallback-value"
        : resolution.provenance.source === "active-release"
          ? "external-active-reference"
          : resolution.provenance.source === "previous-active"
            ? "external-fallback-reference"
            : "local-seed-candidate";
    const adaptedValueRef = `${resolution.provenance.configArtifactRef}#${fieldId}`;
    return {
      fieldId,
      access,
      runtimeSourceId: resolution.provenance.source === "seed-candidate" ? "runtime-seed-adapter-v2" : resolution.provenance.configArtifactRef,
      adaptedValueRef,
      adaptedValueFingerprint: activeRevision?.adaptedValueFingerprint ?? fingerprint({
        configArtifactFingerprint: resolution.provenance.configArtifactFingerprint,
        configRevision: resolution.provenance.configRevision,
        fieldId
      }),
      candidateSourceId: binding?.sourceId ?? null,
      candidateSourceRange: binding?.sourceRange ?? null,
      candidateSourceRevision: binding?.sourceRevision ?? null
    };
  });
}

export function createV7FormalSessionConfigSnapshot(
  resolution: V7FormalRuntimeConfigResolution,
  capturedAt = new Date().toISOString(),
  manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST,
  materialization?: V7FormalRuntimeMaterializationStatus
): V7FormalSessionConfigSnapshot {
  const materializationStage = materialization?.stage ?? (resolution.provenance.source === "seed-candidate" ? "seed-candidate" : "artifact-required");
  const appliedSource = materialization?.appliedSource ?? "seed-candidate";
  const unsigned = {
    schema: "buffetfishing-v7-session-config-snapshot" as const,
    capturedAt,
    resolutionStage: resolution.stage,
    readAuthorization: resolution.readAuthorization,
    source: resolution.provenance.source,
    appliedSource,
    materializationStage,
    materializedArtifactId: materialization?.artifact?.artifactId ?? null,
    materializedArtifactFingerprint: materialization?.artifactFingerprint ?? null,
    materializedFieldCount: materialization?.values ? V7_FORMAL_RUNTIME_FIELD_IDS.length : 0,
    atomicFallbackReason: materialization && materialization.appliedSource === "seed-candidate" && materialization.requestedSource !== "seed-candidate" ? materialization.issue : null,
    configRevision: resolution.provenance.configRevision,
    configArtifactRef: resolution.provenance.configArtifactRef,
    configArtifactFingerprint: resolution.provenance.configArtifactFingerprint,
    releaseId: resolution.provenance.releaseId,
    releaseFingerprint: resolution.provenance.releaseFingerprint,
    deploymentReceiptId: resolution.provenance.deploymentReceiptId,
    deploymentReceiptFingerprint: resolution.provenance.deploymentReceiptFingerprint,
    audienceAssignmentId: resolution.provenance.audienceAssignmentId,
    targetManifestRef: resolution.provenance.targetManifestRef,
    targetManifestFingerprint: resolution.provenance.targetManifestFingerprint,
    fieldReads: getV7FormalRuntimeFieldReads(resolution, manifest, materialization)
  };
  return { ...unsigned, snapshotFingerprint: fingerprint(unsigned) };
}

export function getV7FormalSessionConfigSnapshotFingerprint(snapshot: V7FormalSessionConfigSnapshot): string {
  const { snapshotFingerprint: _fingerprint, ...unsigned } = snapshot;
  return fingerprint(unsigned);
}
