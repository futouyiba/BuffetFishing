import { describe, expect, it } from "vitest";
import type { V7FormalConfigArtifactEnvelope, V7FormalConfigArtifactField, V7FormalConfigArtifactRecord } from "../domain/types";
import type { V7FormalRuntimeConfigResolution } from "./v7FormalRuntimeConfig";
import { createV7FormalSessionConfigSnapshot } from "./v7FormalRuntimeFieldAdapter";
import {
  getV7FormalConfigArtifactEnvelopeFingerprint,
  getV7FormalConfigArtifactFieldFingerprint,
  resolveV7FormalRuntimeMaterialization,
  validateV7FormalConfigArtifactEnvelope
} from "./v7FormalConfigArtifact";

const fields: V7FormalConfigArtifactField[] = [
  { fieldId: "fish.weight_distribution", activeRevision: "config-r7", unit: "kg", value: { weightSegment: 5, distribution: "bounded-triangular", minimumKg: 1.9, modeKg: 2.4, maximumKg: 3.1 } },
  { fieldId: "fight.duration_distribution", activeRevision: "config-r7", unit: "seconds", value: { successP50Seconds: 42, successP90Seconds: 58, failureP50Seconds: 25, failureP90Seconds: 35 } },
  { fieldId: "fight.behavior_profile", activeRevision: "config-r7", unit: "multiplier", value: { openWater: { burstForceMultiplier: 1.2, nearshoreTurnSeconds: 2.6 }, cover: { burstForceMultiplier: 1.35, structurePressureMultiplier: 1.25 } } },
  { fieldId: "economy.repair_cost", activeRevision: "config-r7", unit: "web-gold-per-attempt", value: { byStrategy: { 跑刀: 22, 稳健: 28, 猛攻: 36 } } },
  { fieldId: "economy.session_output", activeRevision: "config-r7", unit: "web-gold-per-standard-session", value: { byRoute: { familiar: 120, "open-lure": 155, "cover-attack": 190 } } },
  { fieldId: "economy.reward_budget", activeRevision: "config-r7", unit: "web-gold", value: { oneTimeCap: 240, dailyCap: 160, includedInLoop: false } }
];

function envelope(overrides: Partial<V7FormalConfigArtifactEnvelope> = {}): V7FormalConfigArtifactEnvelope {
  return {
    schemaVersion: 1,
    artifactSchema: "buffetfishing-v7-runtime-fields-1",
    artifactId: "artifact-v7-config-r7",
    artifactKind: "active-deployment",
    authorityId: "trusted-config-service",
    authorityName: "可信配置服务",
    issuedAt: "2026-07-21T08:00:00.000Z",
    releaseId: "release-v7",
    releaseFingerprint: "release-fp",
    deploymentReceiptId: "receipt-canary",
    deploymentReceiptFingerprint: "receipt-fp",
    targetManifestRef: "manifest://v7/target",
    targetManifestFingerprint: "manifest-fp",
    configArtifactRef: "config://v7/r7",
    configRevision: "config-r7",
    effectiveVersion: "7.0.0",
    fields: fields.map((field) => structuredClone(field)),
    ...overrides
  };
}

function resolution(artifact: V7FormalConfigArtifactEnvelope, fieldFingerprintOverride?: string): V7FormalRuntimeConfigResolution {
  return {
    schema: "buffetfishing-v7-formal-runtime-config-resolution",
    stage: "active-target-config",
    readAuthorization: "active-target-authorized",
    audienceState: "included",
    activeAudiencePercent: 10,
    latestAssignment: null,
    issue: null,
    provenance: {
      source: "active-release",
      releaseId: artifact.releaseId,
      releaseFingerprint: artifact.releaseFingerprint,
      deploymentReceiptId: artifact.deploymentReceiptId,
      deploymentReceiptFingerprint: artifact.deploymentReceiptFingerprint,
      audienceAssignmentId: "assignment-1",
      targetManifestRef: artifact.targetManifestRef,
      targetManifestFingerprint: artifact.targetManifestFingerprint,
      configArtifactRef: artifact.configArtifactRef,
      configArtifactFingerprint: getV7FormalConfigArtifactEnvelopeFingerprint(artifact),
      configRevision: artifact.configRevision,
      effectiveVersion: artifact.effectiveVersion,
      fieldRevisions: artifact.fields.map((field, index) => ({
        fieldId: field.fieldId,
        activeRevision: field.activeRevision,
        adaptedValueFingerprint: index === 0 && fieldFingerprintOverride ? fieldFingerprintOverride : getV7FormalConfigArtifactFieldFingerprint(field)
      }))
    },
    summary: "test active resolution"
  };
}

function record(artifact: V7FormalConfigArtifactEnvelope): V7FormalConfigArtifactRecord {
  return { ...artifact, trust: "verified-server", importedAtDay: 1, importedAt: "2026-07-21T08:01:00.000Z", transportVerifiedAt: "2026-07-21T08:01:00.000Z" };
}

describe("V7 signed runtime config artifact", () => {
  it("decodes all six strong field types only after every binding passes", () => {
    const artifact = envelope();
    const runtimeResolution = resolution(artifact);
    const status = resolveV7FormalRuntimeMaterialization(runtimeResolution, [record(artifact)]);

    expect(validateV7FormalConfigArtifactEnvelope(artifact, runtimeResolution)).toBeNull();
    expect(status).toMatchObject({ stage: "materialized-active", requestedSource: "active-release", appliedSource: "active-release", issue: null });
    expect(status.values?.["fish.weight_distribution"].modeKg).toBe(2.4);
    expect(status.values?.["economy.reward_budget"].includedInLoop).toBe(false);

    const snapshot = createV7FormalSessionConfigSnapshot(runtimeResolution, "2026-07-21T08:02:00.000Z", undefined, status);
    expect(snapshot).toMatchObject({ materializationStage: "materialized-active", appliedSource: "active-release", materializedFieldCount: 6, atomicFallbackReason: null });
    expect(snapshot.fieldReads.every((field) => field.access === "materialized-active-value")).toBe(true);
  });

  it("rejects a five-field artifact as a whole instead of partially decoding it", () => {
    const partial = envelope({ artifactId: "artifact-partial", fields: fields.slice(0, 5) });
    const runtimeResolution = resolution(partial);
    const status = resolveV7FormalRuntimeMaterialization(runtimeResolution, [record(partial)]);

    expect(validateV7FormalConfigArtifactEnvelope(partial, runtimeResolution)).toContain("完整包含六个");
    expect(status).toMatchObject({ stage: "stale-or-invalid", appliedSource: "seed-candidate", values: null });
  });

  it("rejects a field whose adapted-value fingerprint differs from the deployment receipt", () => {
    const artifact = envelope({ artifactId: "artifact-field-tampered" });
    const runtimeResolution = resolution(artifact, "fp1-deployment-expected");
    const status = resolveV7FormalRuntimeMaterialization(runtimeResolution, [record(artifact)]);

    expect(validateV7FormalConfigArtifactEnvelope(artifact, runtimeResolution)).toContain("adapted-value fingerprint");
    expect(status.values).toBeNull();
    expect(status.appliedSource).toBe("seed-candidate");
  });

  it("requires the exact current artifact fingerprint and never reuses a stale body", () => {
    const artifact = envelope({ artifactId: "artifact-stale" });
    const runtimeResolution = resolution(artifact);
    runtimeResolution.provenance.configArtifactFingerprint = "fp1-new-deployment-artifact";
    const status = resolveV7FormalRuntimeMaterialization(runtimeResolution, [record(artifact)]);

    expect(status).toMatchObject({ stage: "stale-or-invalid", appliedSource: "seed-candidate", values: null });
  });

  it("keeps an authorized reference atomic and seed-safe while its body is missing", () => {
    const artifact = envelope({ artifactId: "artifact-not-downloaded" });
    const status = resolveV7FormalRuntimeMaterialization(resolution(artifact), []);

    expect(status).toMatchObject({ stage: "artifact-required", requestedSource: "active-release", appliedSource: "seed-candidate", values: null });
  });
});
