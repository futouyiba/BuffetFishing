import { describe, expect, it } from "vitest";
import type { V7FormalRuntimeConfigResolution } from "./v7FormalRuntimeConfig";
import {
  createV7FormalSessionConfigSnapshot,
  getV7FormalSessionConfigSnapshotFingerprint,
  V7_FORMAL_RUNTIME_FIELD_IDS
} from "./v7FormalRuntimeFieldAdapter";

function resolution(source: "seed-candidate" | "previous-active" | "active-release"): V7FormalRuntimeConfigResolution {
  const active = source === "active-release";
  return {
    schema: "buffetfishing-v7-formal-runtime-config-resolution",
    stage: active ? "active-target-config" : source === "previous-active" ? "fallback-previous-active" : "seed-candidate",
    readAuthorization: active ? "active-target-authorized" : "active-target-denied",
    audienceState: active ? "included" : "not-applicable",
    activeAudiencePercent: active ? 10 : 0,
    latestAssignment: null,
    issue: null,
    provenance: {
      source,
      releaseId: active ? "release-1" : null,
      releaseFingerprint: active ? "release-fp" : null,
      deploymentReceiptId: active ? "receipt-1" : null,
      deploymentReceiptFingerprint: active ? "receipt-fp" : null,
      audienceAssignmentId: active ? "assignment-1" : null,
      targetManifestRef: active ? "manifest://v7" : null,
      targetManifestFingerprint: "manifest-fp",
      configArtifactRef: source === "seed-candidate" ? "seed://buffetfishing/runtime-seed-adapter-v2" : "artifact://v7-config",
      configArtifactFingerprint: "artifact-fp",
      configRevision: source === "seed-candidate" ? "runtime-seed-adapter-v2" : "config-r7",
      effectiveVersion: active ? "7.0.0" : null,
      fieldRevisions: active ? V7_FORMAL_RUNTIME_FIELD_IDS.map((fieldId) => ({
        fieldId,
        activeRevision: "config-r7",
        adaptedValueFingerprint: `active-${fieldId}`
      })) : []
    },
    summary: "test"
  };
}

describe("V7 formal runtime field adapter", () => {
  it("keeps seed candidates local and never upgrades their authority", () => {
    const snapshot = createV7FormalSessionConfigSnapshot(resolution("seed-candidate"), "2026-07-21T01:00:00.000Z");

    expect(snapshot.fieldReads).toHaveLength(6);
    expect(snapshot.fieldReads.every((field) => field.access === "local-seed-candidate" && field.runtimeSourceId === "runtime-seed-adapter-v2")).toBe(true);
    expect(snapshot.fieldReads.find((field) => field.fieldId === "economy.repair_cost")).toMatchObject({
      candidateSourceId: "feishu-fg-v3-r325",
      candidateSourceRevision: "325"
    });
    expect(getV7FormalSessionConfigSnapshotFingerprint(snapshot)).toBe(snapshot.snapshotFingerprint);
  });

  it("exposes active values only as signed external references", () => {
    const snapshot = createV7FormalSessionConfigSnapshot(resolution("active-release"), "2026-07-21T01:00:00.000Z");

    expect(snapshot.source).toBe("active-release");
    expect(snapshot.fieldReads.every((field) => field.access === "external-active-reference")).toBe(true);
    expect(snapshot.fieldReads[0].adaptedValueFingerprint).toBe(`active-${snapshot.fieldReads[0].fieldId}`);
    expect(snapshot).not.toHaveProperty("values");
  });

  it("gives fallback revisions a distinct non-active access mode", () => {
    const snapshot = createV7FormalSessionConfigSnapshot(resolution("previous-active"), "2026-07-21T01:00:00.000Z");

    expect(snapshot.fieldReads.every((field) => field.access === "external-fallback-reference")).toBe(true);
    expect(snapshot.readAuthorization).toBe("active-target-denied");
  });
});
