import { describe, expect, it } from "vitest";
import { createInitialState } from "../domain/engine";
import type { PlayerState, SessionEvidenceRecord, V7FormalConfigArtifactRecord, V7FormalRuntimeFieldId, V7FormalSessionConfigSnapshot, V7RuntimeTelemetryAggregateEnvelope } from "../domain/types";
import { seedFishingData } from "./seedData";
import { finalizeV7RuntimeTelemetrySession } from "../game-mode/gameModeEngine";
import { createV7TelemetryServiceFixture } from "../test/v7TelemetryServiceFixture";
import { decodeV7RuntimeTelemetrySyncWireResponse, fetchV7RuntimeTelemetrySync } from "./v7RuntimeTelemetrySync";
import {
  appendV7RuntimeSessionTelemetryPackage,
  appendV7RuntimeTelemetryUploadAttempt,
  applyV7RuntimeTelemetryUploadResult,
  buildV7RuntimeSessionTelemetryPackage,
  createV7RuntimeTelemetryUploadEnvelope,
  createV7RuntimeTelemetryAggregateMetrics,
  decodeV7RuntimeTelemetryIngestWireResponse,
  getV7RuntimeTelemetryAggregateEnvelopeFingerprint,
  getV7RuntimeTelemetryEndpointStatus,
  getV7RuntimeTelemetryIngestReceiptEnvelopeFingerprint,
  getV7RuntimeTelemetryAggregateStatus,
  getV7RuntimeTelemetryOutboxStatus,
  getV7RuntimeTelemetryPackageFingerprint,
  getV7RuntimeTelemetryUploadEnvelopeFingerprint,
  importV7RuntimeTelemetryIngestReceipt,
  importV7RuntimeTelemetryAggregate,
  postV7RuntimeTelemetryUpload,
  V7_RUNTIME_TELEMETRY_STOP_CONDITION_IDS
} from "./v7RuntimeTelemetry";

const fieldIds: V7FormalRuntimeFieldId[] = [
  "fish.weight_distribution",
  "fight.duration_distribution",
  "fight.behavior_profile",
  "economy.repair_cost",
  "economy.session_output",
  "economy.reward_budget"
];

function snapshot(sessionId: string): V7FormalSessionConfigSnapshot {
  return {
    schema: "buffetfishing-v7-session-config-snapshot",
    capturedAt: `2026-07-21T0${sessionId.at(-1)}:00:00.000Z`,
    resolutionStage: "active-target-config",
    readAuthorization: "active-target-authorized",
    source: "active-release",
    appliedSource: "active-release",
    materializationStage: "materialized-active",
    materializedArtifactId: "telemetry-artifact",
    materializedArtifactFingerprint: "telemetry-artifact-fp",
    materializedFieldCount: 6,
    atomicFallbackReason: null,
    configRevision: "telemetry-r1",
    configArtifactRef: "config://telemetry-r1",
    configArtifactFingerprint: "telemetry-config-fp",
    releaseId: "telemetry-release",
    releaseFingerprint: "telemetry-release-fp",
    deploymentReceiptId: "telemetry-receipt",
    deploymentReceiptFingerprint: "telemetry-receipt-fp",
    audienceAssignmentId: `assignment-${sessionId}`,
    targetManifestRef: "manifest://telemetry",
    targetManifestFingerprint: "telemetry-manifest-fp",
    fieldReads: fieldIds.map((fieldId) => ({ fieldId, access: "materialized-active-value", runtimeSourceId: "telemetry-artifact", adaptedValueRef: `value://${fieldId}`, adaptedValueFingerprint: `field-fp-${fieldId}`, candidateSourceId: null, candidateSourceRange: null, candidateSourceRevision: null })),
    snapshotFingerprint: `snapshot-fp-${sessionId}`
  };
}

function evidence(sessionId: string, attempt: number): SessionEvidenceRecord {
  const minute = attempt === 2 ? 50 : attempt * 10;
  return {
    id: `${sessionId}-e${attempt}`,
    sessionId,
    sessionStartedAt: `2026-07-21T0${sessionId.at(-1)}:00:00.000Z`,
    runtimeConfigSnapshot: snapshot(sessionId),
    outcome: attempt === 1 ? "failed" : "landed",
    venueId: 2,
    venueName: "第二淡水水域",
    weightSegment: 5,
    pointName: "A 迎风浅滩",
    routeId: "open-lure",
    routeLabel: "开阔边缘路亚",
    ecologyRevision: "telemetry-r1",
    ecologyPhase: "active",
    tackleId: "tackle-1",
    weightKg: 2.5 + attempt,
    sessionLoopValue: attempt === 1 ? 0 : 80 + attempt,
    directAttemptCost: 3,
    maintenanceReserve: 2,
    lureLossCost: 0,
    runtimeSessionOutputTarget: 200,
    runtimeConfigConsumerSource: "active-release",
    runtimeConfigConsumerRevision: "telemetry-r1",
    oneTimeRewardGold: attempt === 0 ? 5 : 0,
    primaryContribution: "test",
    contributionFactors: ["test"],
    nextAction: "test",
    elapsedSeconds: 60 + attempt * 20,
    createdAtDay: 1,
    createdAt: `2026-07-21T0${sessionId.at(-1)}:${String(minute).padStart(2, "0")}:00.000Z`
  };
}

function artifact(): V7FormalConfigArtifactRecord {
  return {
    schemaVersion: 1,
    artifactSchema: "buffetfishing-v7-runtime-fields-1",
    artifactId: "telemetry-artifact",
    artifactKind: "active-deployment",
    authorityId: "config-authority",
    authorityName: "Config Authority",
    issuedAt: "2026-07-21T00:00:00.000Z",
    releaseId: "telemetry-release",
    releaseFingerprint: "telemetry-release-fp",
    deploymentReceiptId: "telemetry-receipt",
    deploymentReceiptFingerprint: "telemetry-receipt-fp",
    targetManifestRef: "manifest://telemetry",
    targetManifestFingerprint: "telemetry-manifest-fp",
    configArtifactRef: "config://telemetry-r1",
    configRevision: "telemetry-r1",
    effectiveVersion: "7.1.0",
    fields: [
      { fieldId: "fish.weight_distribution", activeRevision: "telemetry-r1", unit: "kg", value: { weightSegment: 5, distribution: "bounded-triangular", minimumKg: 2, modeKg: 3, maximumKg: 5 } },
      { fieldId: "fight.duration_distribution", activeRevision: "telemetry-r1", unit: "seconds", value: { successP50Seconds: 60, successP90Seconds: 100, failureP50Seconds: 50, failureP90Seconds: 90 } },
      { fieldId: "fight.behavior_profile", activeRevision: "telemetry-r1", unit: "multiplier", value: { openWater: { burstForceMultiplier: 1.2, nearshoreTurnSeconds: 2 }, cover: { burstForceMultiplier: 1.3, structurePressureMultiplier: 1.4 } } },
      { fieldId: "economy.repair_cost", activeRevision: "telemetry-r1", unit: "web-gold-per-attempt", value: { byStrategy: { 跑刀: 2, 稳健: 3, 猛攻: 4 } } },
      { fieldId: "economy.session_output", activeRevision: "telemetry-r1", unit: "web-gold-per-standard-session", value: { byRoute: { familiar: 100, "open-lure": 200, "cover-attack": 220 } } },
      { fieldId: "economy.reward_budget", activeRevision: "telemetry-r1", unit: "web-gold", value: { oneTimeCap: 5, dailyCap: 20, includedInLoop: false } }
    ],
    trust: "verified-server",
    importedAtDay: 1,
    importedAt: "2026-07-21T00:00:00.000Z",
    transportVerifiedAt: "2026-07-21T00:00:00.000Z"
  };
}

function stateWithSessions(): PlayerState {
  const state = createInitialState(seedFishingData, () => 0);
  const sessionIds = ["session-1", "session-2", "session-3"];
  return {
    ...state,
    v7FormalConfigArtifacts: [artifact()],
    v7FormalAudienceAssignments: sessionIds.map((sessionId) => ({
      schemaVersion: 1,
      assignmentId: `assignment-${sessionId}`,
      authorityId: "audience-authority",
      authorityName: "Audience Authority",
      issuedAt: "2026-07-21T00:00:00.000Z",
      expiresAt: "2026-08-21T00:00:00.000Z",
      releaseId: "telemetry-release",
      releaseFingerprint: "telemetry-release-fp",
      deploymentReceiptId: "telemetry-receipt",
      deploymentReceiptFingerprint: "telemetry-receipt-fp",
      rolloutStageId: "canary-10",
      audiencePercent: 10,
      audienceScopeRef: "audience://canary",
      cohortSubjectHash: `hash-${sessionId}`,
      bucketBasisVersion: "v1",
      bucketBasisPoints: 500,
      eligible: true,
      trust: "verified-server",
      importedAtDay: 1,
      importedAt: "2026-07-21T00:00:00.000Z",
      transportVerifiedAt: "2026-07-21T00:00:00.000Z"
    })),
    sessionEvidence: sessionIds.flatMap((sessionId) => [0, 1, 2].map((attempt) => evidence(sessionId, attempt)))
  };
}

function aggregate(packages: Array<NonNullable<ReturnType<typeof buildV7RuntimeSessionTelemetryPackage>["package"]>>): V7RuntimeTelemetryAggregateEnvelope {
  return {
    schemaVersion: 1,
    resultId: "aggregate-1",
    authorityId: "telemetry-authority",
    authorityName: "Telemetry Authority",
    issuedAt: "2026-07-21T12:00:00.000Z",
    releaseId: "telemetry-release",
    releaseFingerprint: "telemetry-release-fp",
    deploymentReceiptId: "telemetry-receipt",
    deploymentReceiptFingerprint: "telemetry-receipt-fp",
    rolloutStageId: "canary-10",
    audiencePercent: 10,
    bindings: packages.map((record) => ({ packageId: record.packageId, packageFingerprint: record.packageFingerprint, sessionId: record.sessionId, audienceAssignmentId: record.audienceAssignmentId, ingestReceiptId: `ingest-${record.sessionId}`, persistedObservationId: `persisted-${record.sessionId}` })),
    metrics: createV7RuntimeTelemetryAggregateMetrics(packages),
    stopConditionSnapshots: V7_RUNTIME_TELEMETRY_STOP_CONDITION_IDS.map((stopConditionId) => ({ stopConditionId, state: "not-triggered", packageIds: packages.map((record) => record.packageId), evidenceRefs: packages.flatMap((record) => record.evidenceRefs), rationale: "trusted aggregate threshold evaluated" })),
    verdict: "monitoring-clear",
    summary: "all nine stop conditions evaluated"
  };
}

async function persistPackages(state: PlayerState, packages: Array<NonNullable<ReturnType<typeof buildV7RuntimeSessionTelemetryPackage>["package"]>>): Promise<PlayerState> {
  let next = state;
  for (const record of packages) {
    next = appendV7RuntimeSessionTelemetryPackage(next, record);
    const upload = createV7RuntimeTelemetryUploadEnvelope(next, record.packageId, "2026-07-21T11:00:00.000Z").envelope!;
    const posted = await postV7RuntimeTelemetryUpload(
      upload,
      "https://telemetry.example.test/v1/observations",
      next.currentDay,
      async () => ({ ok: true, status: 202, json: async () => ({ accepted: true }) }),
      "2026-07-21T11:00:30.000Z"
    );
    next = appendV7RuntimeTelemetryUploadAttempt(next, posted.attempt);
    const ingest = {
      schemaVersion: 1 as const,
      receiptId: `ingest-${record.sessionId}`,
      authorityId: "telemetry-ingest-authority",
      authorityName: "Telemetry Ingest Authority",
      issuedAt: "2026-07-21T11:01:00.000Z",
      uploadId: upload.uploadId,
      requestFingerprint: posted.attempt.requestFingerprint,
      packageId: record.packageId,
      packageFingerprint: record.packageFingerprint,
      idempotencyKey: record.packageFingerprint,
      releaseId: record.releaseId,
      deploymentReceiptId: record.deploymentReceiptId,
      rolloutStageId: record.rolloutStageId,
      outcome: "accepted" as const,
      persistedObservationId: `persisted-${record.sessionId}`,
      storageRevision: "storage-r1",
      rejectionReason: null,
      aggregationWindowRef: "aggregate-window://canary-10"
    };
    const imported = importV7RuntimeTelemetryIngestReceipt(next, ingest, { integrationId: "v7-runtime-telemetry-ingest-receipt-adapter-v1", channel: "verified-server", authorityId: ingest.authorityId, payloadFingerprint: getV7RuntimeTelemetryIngestReceiptEnvelopeFingerprint(ingest), verifiedAt: "2026-07-21T11:01:30.000Z" });
    expect(imported.issue).toBeNull();
    next = imported.state;
  }
  return next;
}

describe("V7 runtime telemetry trust boundary", () => {
  it("freezes six-field consumption and actual Session metrics as client observation only", () => {
    const status = buildV7RuntimeSessionTelemetryPackage(stateWithSessions(), "session-1", "2026-07-21T11:00:00.000Z");
    expect(status.stage).toBe("eligible");
    expect(status.package).toMatchObject({ status: "client-observation-only", configRevision: "telemetry-r1", rolloutStageId: "canary-10", isStandardSession: true });
    expect(status.package?.fieldConsumptions).toHaveLength(6);
    expect(status.package?.metrics).toMatchObject({ attemptCount: 3, landedCount: 2, maintenanceReserve: 6, runtimeSessionOutputTarget: 200, oneTimeRewardGold: 5, dailyBudgetCap: 20 });
  });

  it("automatically appends the completed active Session package before leaving or switching routes", () => {
    const state = stateWithSessions();
    const frozen = finalizeV7RuntimeTelemetrySession({ ...state, activeRouteSession: { id: "session-1", venueId: 2, routeId: "open-lure", startedAtDay: 1, startedAt: "2026-07-21T01:00:00.000Z", runtimeConfigSnapshot: snapshot("session-1") } });
    expect(frozen.v7RuntimeTelemetryPackages).toHaveLength(1);
    expect(frozen.v7RuntimeTelemetryPackages[0]).toMatchObject({ sessionId: "session-1", status: "client-observation-only" });
  });

  it("rejects a Session whose consumer revision diverges from its frozen snapshot", () => {
    const state = stateWithSessions();
    state.sessionEvidence[0].runtimeConfigConsumerRevision = "tampered-r2";
    expect(buildV7RuntimeSessionTelemetryPackage(state, "session-1")).toMatchObject({ stage: "ineligible", package: null });
  });

  it("posts with a stable idempotency key and imports trusted persistence receipts", async () => {
    let state = stateWithSessions();
    const record = buildV7RuntimeSessionTelemetryPackage(state, "session-1").package!;
    state = await persistPackages(state, [record]);
    expect(state.v7RuntimeTelemetryUploadAttempts[0]).toMatchObject({ packageId: record.packageId, outcome: "dispatched", httpStatus: 202, idempotencyKey: record.packageFingerprint });
    expect(state.v7RuntimeTelemetryIngestReceipts[0]).toMatchObject({ packageId: record.packageId, outcome: "accepted", persistedObservationId: "persisted-session-1", trust: "verified-server" });
    expect(getV7RuntimeTelemetryAggregateStatus(state)).toMatchObject({ stage: "awaiting-client-observations", packageCount: 1, persistedPackageCount: 1 });

    const retry = createV7RuntimeTelemetryUploadEnvelope(state, record.packageId, "2026-07-21T11:02:00.000Z").envelope!;
    const failed = await postV7RuntimeTelemetryUpload(retry, "https://telemetry.example.test/v1/observations", state.currentDay, async () => { throw new TypeError("offline"); });
    expect(retry.idempotencyKey).toBe(record.packageFingerprint);
    expect(retry.uploadId).not.toBe(state.v7RuntimeTelemetryUploadAttempts[0].uploadId);
    expect(failed.attempt).toMatchObject({ outcome: "transport-failed", failureCode: "network:TypeError" });
  });

  it("accepts persistence receipts only after their bound request was dispatched", async () => {
    let state = stateWithSessions();
    const record = buildV7RuntimeSessionTelemetryPackage(state, "session-1", "2026-07-21T11:00:00.000Z").package!;
    state = appendV7RuntimeSessionTelemetryPackage(state, record);
    const upload = createV7RuntimeTelemetryUploadEnvelope(state, record.packageId, "2026-07-21T11:00:00.000Z").envelope!;
    const posted = await postV7RuntimeTelemetryUpload(
      upload,
      "https://telemetry.example.test/v1/observations",
      state.currentDay,
      async () => ({ ok: true, status: 202, json: async () => ({ accepted: true }) }),
      "2026-07-21T11:00:30.000Z"
    );
    state = appendV7RuntimeTelemetryUploadAttempt(state, posted.attempt);
    const receipt = {
      schemaVersion: 1 as const,
      receiptId: "ingest-timing-session-1",
      authorityId: "telemetry-ingest-authority",
      authorityName: "Telemetry Ingest Authority",
      issuedAt: "2026-07-21T11:00:29.000Z",
      uploadId: upload.uploadId,
      requestFingerprint: posted.attempt.requestFingerprint,
      packageId: record.packageId,
      packageFingerprint: record.packageFingerprint,
      idempotencyKey: record.packageFingerprint,
      releaseId: record.releaseId,
      deploymentReceiptId: record.deploymentReceiptId,
      rolloutStageId: record.rolloutStageId,
      outcome: "accepted" as const,
      persistedObservationId: "persisted-timing-session-1",
      storageRevision: "storage-r1",
      rejectionReason: null,
      aggregationWindowRef: "aggregate-window://canary-10"
    };
    const attestation = {
      integrationId: "v7-runtime-telemetry-ingest-receipt-adapter-v1" as const,
      channel: "verified-server" as const,
      authorityId: receipt.authorityId,
      payloadFingerprint: getV7RuntimeTelemetryIngestReceiptEnvelopeFingerprint(receipt),
      verifiedAt: "2026-07-21T11:00:31.000Z"
    };
    const premature = importV7RuntimeTelemetryIngestReceipt(state, receipt, attestation);
    expect(premature.issue).toBe("接收确认没有绑定已成功发出的请求或时序无效");
    expect(premature.state.v7RuntimeTelemetryIngestReceipts).toHaveLength(0);

    const subsequentReceipt = { ...receipt, issuedAt: "2026-07-21T11:00:31.000Z" };
    const subsequent = importV7RuntimeTelemetryIngestReceipt(state, subsequentReceipt, {
      ...attestation,
      payloadFingerprint: getV7RuntimeTelemetryIngestReceiptEnvelopeFingerprint(subsequentReceipt)
    });
    expect(subsequent.issue).toBeNull();
    expect(subsequent.state.v7RuntimeTelemetryIngestReceipts[0]).toMatchObject({
      receiptId: subsequentReceipt.receiptId,
      uploadId: upload.uploadId,
      requestFingerprint: posted.attempt.requestFingerprint,
      trust: "verified-server"
    });
  });

  it("drives a persistent outbox through endpoint gating, invalid response backoff, and trusted wire import", async () => {
    let state = stateWithSessions();
    const record = buildV7RuntimeSessionTelemetryPackage(state, "session-1", "2026-07-21T11:00:00.000Z").package!;
    state = appendV7RuntimeSessionTelemetryPackage(state, record);
    expect(getV7RuntimeTelemetryEndpointStatus(undefined).stage).toBe("endpoint-unconfigured");
    expect(getV7RuntimeTelemetryEndpointStatus("http://telemetry.example.test/v1").stage).toBe("endpoint-invalid");
    expect(getV7RuntimeTelemetryEndpointStatus("http://127.0.0.1:8787/v1").stage).toBe("endpoint-ready");
    expect(getV7RuntimeTelemetryOutboxStatus(state, undefined, "2026-07-21T11:00:00.000Z")).toMatchObject({ stage: "endpoint-unconfigured", pendingPackageCount: 1 });
    expect(getV7RuntimeTelemetryOutboxStatus(state, "https://telemetry.example.test/v1", "2026-07-21T11:00:00.000Z")).toMatchObject({ stage: "ready", duePackageIds: [record.packageId] });

    const firstUpload = createV7RuntimeTelemetryUploadEnvelope(state, record.packageId, "2026-07-21T11:00:00.000Z").envelope!;
    const invalidResponse = await postV7RuntimeTelemetryUpload(firstUpload, "https://telemetry.example.test/v1", state.currentDay, async () => ({ ok: true, status: 202, json: async () => ({ accepted: true }) }), "2026-07-21T11:00:00.000Z");
    const invalidApplied = applyV7RuntimeTelemetryUploadResult(state, invalidResponse);
    expect(invalidApplied.issue).toContain("wire schema");
    state = invalidApplied.state;
    expect(state.v7RuntimeTelemetryUploadAttempts[0].outcome).toBe("response-invalid");
    expect(getV7RuntimeTelemetryOutboxStatus(state, "https://telemetry.example.test/v1", "2026-07-21T11:00:04.000Z").stage).toBe("retry-scheduled");
    expect(getV7RuntimeTelemetryOutboxStatus(state, "https://telemetry.example.test/v1", "2026-07-21T11:00:06.000Z").stage).toBe("ready");

    const retryUpload = createV7RuntimeTelemetryUploadEnvelope(state, record.packageId, "2026-07-21T11:00:06.000Z").envelope!;
    const requestFingerprint = getV7RuntimeTelemetryUploadEnvelopeFingerprint(retryUpload);
    const ingest = {
      schemaVersion: 1 as const,
      receiptId: "ingest-wire-session-1",
      authorityId: "telemetry-ingest-authority",
      authorityName: "Telemetry Ingest Authority",
      issuedAt: "2026-07-21T11:00:07.000Z",
      uploadId: retryUpload.uploadId,
      requestFingerprint,
      packageId: record.packageId,
      packageFingerprint: record.packageFingerprint,
      idempotencyKey: record.packageFingerprint,
      releaseId: record.releaseId,
      deploymentReceiptId: record.deploymentReceiptId,
      rolloutStageId: record.rolloutStageId,
      outcome: "accepted" as const,
      persistedObservationId: "persisted-wire-session-1",
      storageRevision: "storage-r2",
      rejectionReason: null,
      aggregationWindowRef: "aggregate-window://canary-10"
    };
    const wire = {
      schema: "buffetfishing-v7-runtime-telemetry-ingest-wire-1" as const,
      envelope: ingest,
      attestation: { integrationId: "v7-runtime-telemetry-ingest-receipt-adapter-v1" as const, channel: "verified-server" as const, authorityId: ingest.authorityId, payloadFingerprint: getV7RuntimeTelemetryIngestReceiptEnvelopeFingerprint(ingest), verifiedAt: "2026-07-21T11:00:08.000Z" }
    };
    expect(decodeV7RuntimeTelemetryIngestWireResponse({ ...wire, clientVerdict: "monitoring-clear" }).wire).toBeNull();
    const acceptedResponse = await postV7RuntimeTelemetryUpload(retryUpload, "https://telemetry.example.test/v1", state.currentDay, async () => ({ ok: true, status: 202, json: async () => wire }), "2026-07-21T11:00:06.000Z");
    const acceptedApplied = applyV7RuntimeTelemetryUploadResult(state, acceptedResponse);
    expect(acceptedApplied.issue).toBeNull();
    expect(acceptedApplied.state.v7RuntimeTelemetryIngestReceipts[0]).toMatchObject({ receiptId: ingest.receiptId, outcome: "accepted", persistedObservationId: ingest.persistedObservationId });
    expect(getV7RuntimeTelemetryOutboxStatus(acceptedApplied.state, "https://telemetry.example.test/v1", "2026-07-21T11:00:09.000Z")).toMatchObject({ stage: "idle", pendingPackageCount: 0 });
  });

  it("accepts a verified three-Session aggregate and keeps the result append-only", async () => {
    let state = stateWithSessions();
    const packages = ["session-1", "session-2", "session-3"].map((sessionId) => buildV7RuntimeSessionTelemetryPackage(state, sessionId, "2026-07-21T11:00:00.000Z").package!);
    state = await persistPackages(state, packages);
    const envelope = aggregate(packages);
    const imported = importV7RuntimeTelemetryAggregate(state, envelope, { integrationId: "v7-runtime-telemetry-aggregate-adapter-v1", channel: "verified-server", authorityId: envelope.authorityId, payloadFingerprint: getV7RuntimeTelemetryAggregateEnvelopeFingerprint(envelope), verifiedAt: "2026-07-21T12:01:00.000Z" });
    expect(imported.issue).toBeNull();
    expect(getV7RuntimeTelemetryAggregateStatus(imported.state)).toMatchObject({ stage: "monitoring-clear", packageCount: 3, coveredStopConditionCount: 9 });
    expect(importV7RuntimeTelemetryAggregate(imported.state, envelope, { integrationId: "v7-runtime-telemetry-aggregate-adapter-v1", channel: "verified-server", authorityId: envelope.authorityId, payloadFingerprint: getV7RuntimeTelemetryAggregateEnvelopeFingerprint(envelope), verifiedAt: "2026-07-21T12:01:00.000Z" }).issue).toContain("只追加");

    const newerDraft = structuredClone(packages[0]);
    newerDraft.packageId = "v7-runtime-session:session-4:snapshot-fp-session-4";
    newerDraft.sessionId = "session-4";
    newerDraft.createdAt = "2026-07-22T11:00:00.000Z";
    newerDraft.deploymentReceiptId = "telemetry-receipt-expanded";
    newerDraft.rolloutStageId = "expanded-50";
    newerDraft.audiencePercent = 50;
    newerDraft.configRevision = "telemetry-r2";
    newerDraft.materializedArtifactFingerprint = "telemetry-artifact-r2-fp";
    newerDraft.packageFingerprint = getV7RuntimeTelemetryPackageFingerprint(newerDraft);
    const nextStage = appendV7RuntimeSessionTelemetryPackage(imported.state, newerDraft);
    expect(getV7RuntimeTelemetryAggregateStatus(nextStage)).toMatchObject({ stage: "resampling-required", packageCount: 1, persistedPackageCount: 0 });
  });

  it("runs outbox packages through the independent fixture service and imports its closed aggregation window", async () => {
    let state = stateWithSessions();
    const service = createV7TelemetryServiceFixture({ baseTime: "2026-07-21T12:00:00.000Z" });
    const packages = ["session-1", "session-2", "session-3"].map((sessionId) => buildV7RuntimeSessionTelemetryPackage(state, sessionId, "2026-07-21T11:00:00.000Z").package!);
    for (const record of packages) {
      state = appendV7RuntimeSessionTelemetryPackage(state, record);
      const upload = createV7RuntimeTelemetryUploadEnvelope(state, record.packageId, "2026-07-21T11:00:00.000Z").envelope!;
      const result = await postV7RuntimeTelemetryUpload(upload, "http://127.0.0.1:5173/__fixtures/v7-telemetry", state.currentDay, async (_input, init) => {
        const response = service.ingest(JSON.parse(init.body), {
          "idempotency-key": init.headers["idempotency-key"],
          "x-payload-fingerprint": init.headers["x-payload-fingerprint"]
        });
        return { ok: response.status >= 200 && response.status < 300, status: response.status, json: async () => response.body };
      }, "2026-07-21T11:00:00.000Z");
      const applied = applyV7RuntimeTelemetryUploadResult(state, result);
      expect(applied.issue).toBeNull();
      state = applied.state;
    }
    expect(getV7RuntimeTelemetryAggregateStatus(state)).toMatchObject({ stage: "awaiting-trusted-aggregate", packageCount: 3, persistedPackageCount: 3 });

    const sync = await fetchV7RuntimeTelemetrySync(
      "http://127.0.0.1:5173/__fixtures/v7-telemetry",
      packages[0],
      [],
      [],
      async (input) => {
        const url = new URL(input);
        const values = (key: string) => (url.searchParams.get(key) ?? "").split(",").filter(Boolean);
        const response = service.sync({
          releaseId: url.searchParams.get("releaseId") ?? "",
          deploymentReceiptId: url.searchParams.get("deploymentReceiptId") ?? "",
          rolloutStageId: url.searchParams.get("rolloutStageId") ?? "",
          knownAggregateResultIds: values("knownAggregateResultIds"),
          knownDeploymentReceiptIds: values("knownDeploymentReceiptIds")
        });
        return { ok: true, status: response.status, json: async () => response.body };
      }
    );
    expect(sync.issue).toBeNull();
    expect(sync.wire?.aggregate?.envelope).toMatchObject({ verdict: "monitoring-clear", bindings: expect.any(Array), stopConditionSnapshots: expect.any(Array) });
    expect(sync.wire?.aggregate?.envelope.bindings).toHaveLength(3);
    expect(sync.wire?.aggregate?.envelope.stopConditionSnapshots).toHaveLength(9);
    expect(decodeV7RuntimeTelemetrySyncWireResponse({ ...sync.wire, clientApproval: true }).wire).toBeNull();
    const imported = importV7RuntimeTelemetryAggregate(state, sync.wire!.aggregate!.envelope, sync.wire!.aggregate!.attestation);
    expect(imported.issue).toBeNull();
    expect(getV7RuntimeTelemetryAggregateStatus(imported.state)).toMatchObject({ stage: "monitoring-clear", coveredStopConditionCount: 9 });

    const suppressed = service.sync({
      releaseId: packages[0].releaseId,
      deploymentReceiptId: packages[0].deploymentReceiptId,
      rolloutStageId: packages[0].rolloutStageId,
      knownAggregateResultIds: [sync.wire!.aggregate!.envelope.resultId],
      knownDeploymentReceiptIds: []
    });
    expect(suppressed.body).toMatchObject({ aggregate: null, deployment: null });
  });

  it("rejects incomplete stop coverage, metric tampering, and a verdict that ignores a trigger", async () => {
    let state = stateWithSessions();
    const packages = ["session-1", "session-2", "session-3"].map((sessionId) => buildV7RuntimeSessionTelemetryPackage(state, sessionId).package!);
    state = await persistPackages(state, packages);
    const incomplete = aggregate(packages);
    incomplete.stopConditionSnapshots.pop();
    expect(importV7RuntimeTelemetryAggregate(state, incomplete, { integrationId: "v7-runtime-telemetry-aggregate-adapter-v1", channel: "verified-server", authorityId: incomplete.authorityId, payloadFingerprint: getV7RuntimeTelemetryAggregateEnvelopeFingerprint(incomplete), verifiedAt: incomplete.issuedAt }).issue).toContain("九条");

    const tampered = aggregate(packages);
    tampered.metrics.attemptCount += 1;
    expect(importV7RuntimeTelemetryAggregate(state, tampered, { integrationId: "v7-runtime-telemetry-aggregate-adapter-v1", channel: "verified-server", authorityId: tampered.authorityId, payloadFingerprint: getV7RuntimeTelemetryAggregateEnvelopeFingerprint(tampered), verifiedAt: tampered.issuedAt }).issue).toContain("重算");

    const ignored = aggregate(packages);
    ignored.stopConditionSnapshots[0].state = "triggered";
    expect(importV7RuntimeTelemetryAggregate(state, ignored, { integrationId: "v7-runtime-telemetry-aggregate-adapter-v1", channel: "verified-server", authorityId: ignored.authorityId, payloadFingerprint: getV7RuntimeTelemetryAggregateEnvelopeFingerprint(ignored), verifiedAt: ignored.issuedAt }).issue).toContain("verdict");
  });
});
