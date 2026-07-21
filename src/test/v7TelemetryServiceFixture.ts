import type {
  V7FormalConfigReleaseEnvelope,
  V7FormalDeploymentReceiptEnvelope,
  V7FormalDeploymentReceiptWireResponse,
  V7RuntimeSessionTelemetryPackage,
  V7RuntimeTelemetryAggregateEnvelope,
  V7RuntimeTelemetryAggregateMetrics,
  V7RuntimeTelemetryAggregateWireResponse,
  V7RuntimeTelemetryIngestReceiptEnvelope,
  V7RuntimeTelemetryIngestWireResponse,
  V7RuntimeTelemetryStopConditionId,
  V7RuntimeTelemetrySyncWireResponse,
  V7RuntimeTelemetryUploadEnvelope
} from "../domain/types";

const STOP_CONDITION_IDS: readonly V7RuntimeTelemetryStopConditionId[] = [
  "bigger-pricier-perception",
  "full-set-tax",
  "old-water-abandoned",
  "route-dominance",
  "cannot-explain-revision",
  "recovery-too-long",
  "daily-or-mainline-only",
  "long-session-compounding",
  "separate-lure-shell"
];

const FIELD_IDS = [
  "fish.weight_distribution",
  "fight.duration_distribution",
  "fight.behavior_profile",
  "economy.repair_cost",
  "economy.session_output",
  "economy.reward_budget"
] as const;

export interface V7TelemetryFixtureConfiguration {
  authorityId?: string;
  authorityName?: string;
  baseTime?: string;
  triggeredStopConditionIds?: V7RuntimeTelemetryStopConditionId[];
  release?: V7FormalConfigReleaseEnvelope;
  previousDeploymentReceipts?: V7FormalDeploymentReceiptEnvelope[];
}

export interface V7TelemetryFixtureHttpResult {
  status: number;
  body: unknown;
}

export interface V7TelemetryFixtureSyncQuery {
  releaseId: string;
  deploymentReceiptId: string;
  rolloutStageId: string;
  knownAggregateResultIds: string[];
  knownDeploymentReceiptIds: string[];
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

function packageFingerprint(record: V7RuntimeSessionTelemetryPackage): string {
  const { packageFingerprint: _fingerprint, ...envelope } = record;
  return fingerprint(envelope);
}

function aggregateMetrics(packages: V7RuntimeSessionTelemetryPackage[]): V7RuntimeTelemetryAggregateMetrics {
  const metrics = packages.map((record) => record.metrics);
  return {
    sessionCount: packages.length,
    attemptCount: metrics.reduce((sum, item) => sum + item.attemptCount, 0),
    landedCount: metrics.reduce((sum, item) => sum + item.landedCount, 0),
    weightP50Kg: percentile(metrics.flatMap((item) => item.weightsKg), 0.5),
    weightP90Kg: percentile(metrics.flatMap((item) => item.weightsKg), 0.9),
    fightDurationP50Seconds: percentile(metrics.flatMap((item) => item.fightDurationsSeconds), 0.5),
    fightDurationP90Seconds: percentile(metrics.flatMap((item) => item.fightDurationsSeconds), 0.9),
    maintenanceReserve: metrics.reduce((sum, item) => sum + item.maintenanceReserve, 0),
    actualRepairPaid: metrics.reduce((sum, item) => sum + item.actualRepairPaid, 0),
    sessionLoopValue: metrics.reduce((sum, item) => sum + item.sessionLoopValue, 0),
    runtimeSessionOutputVariance: metrics.reduce((sum, item) => sum + item.runtimeSessionOutputVariance, 0),
    oneTimeRewardGold: metrics.reduce((sum, item) => sum + item.oneTimeRewardGold, 0),
    dailyRewardGold: metrics.reduce((sum, item) => sum + item.dailyRewardGold, 0)
  };
}

function uploadIssue(envelope: V7RuntimeTelemetryUploadEnvelope): string | null {
  if (envelope.schemaVersion !== 1 || envelope.integrationId !== "v7-runtime-session-observation-upload-v1") return "unsupported-upload-schema";
  if (fingerprint(envelope) === "") return "unreachable";
  if (envelope.idempotencyKey !== envelope.packageFingerprint || envelope.packageId !== envelope.observation.packageId || envelope.packageFingerprint !== envelope.observation.packageFingerprint) return "upload-package-binding-mismatch";
  if (packageFingerprint(envelope.observation) !== envelope.observation.packageFingerprint) return "package-fingerprint-mismatch";
  if (envelope.releaseId !== envelope.observation.releaseId || envelope.deploymentReceiptId !== envelope.observation.deploymentReceiptId || envelope.rolloutStageId !== envelope.observation.rolloutStageId || envelope.configRevision !== envelope.observation.configRevision || envelope.materializedArtifactFingerprint !== envelope.observation.materializedArtifactFingerprint) return "upload-provenance-mismatch";
  const fieldIds = envelope.observation.fieldConsumptions.map((item) => item.fieldId).sort();
  if (canonicalJson(fieldIds) !== canonicalJson([...FIELD_IDS].sort()) || envelope.observation.fieldConsumptions.some((item) => item.access !== "materialized-active-value" || item.consumed !== true)) return "incomplete-active-field-consumption";
  const metrics = envelope.observation.metrics;
  if (metrics.attemptCount <= 0 || metrics.attemptCount !== metrics.landedCount + metrics.failedCount || metrics.weightsKg.length !== metrics.attemptCount || metrics.fightDurationsSeconds.length !== metrics.attemptCount) return "invalid-session-metrics";
  return null;
}

function signIngest(envelope: V7RuntimeTelemetryIngestReceiptEnvelope, verifiedAt: string): V7RuntimeTelemetryIngestWireResponse {
  return {
    schema: "buffetfishing-v7-runtime-telemetry-ingest-wire-1",
    envelope,
    attestation: {
      integrationId: "v7-runtime-telemetry-ingest-receipt-adapter-v1",
      channel: "verified-server",
      authorityId: envelope.authorityId,
      payloadFingerprint: fingerprint(envelope),
      verifiedAt
    }
  };
}

function signAggregate(envelope: V7RuntimeTelemetryAggregateEnvelope, verifiedAt: string): V7RuntimeTelemetryAggregateWireResponse {
  return {
    schema: "buffetfishing-v7-runtime-telemetry-aggregate-wire-1",
    envelope,
    attestation: {
      integrationId: "v7-runtime-telemetry-aggregate-adapter-v1",
      channel: "verified-server",
      authorityId: envelope.authorityId,
      payloadFingerprint: fingerprint(envelope),
      verifiedAt
    }
  };
}

export function buildV7FixtureDeploymentWire(
  release: V7FormalConfigReleaseEnvelope,
  previousReceipts: V7FormalDeploymentReceiptEnvelope[],
  aggregate: V7RuntimeTelemetryAggregateEnvelope,
  authorityId = "fixture-formal-deployment-authority",
  authorityName = "本地可信部署测试替身"
): V7FormalDeploymentReceiptWireResponse | null {
  const observed = previousReceipts.find((record) => record.receiptId === aggregate.deploymentReceiptId);
  if (!observed || observed.outcome !== "activated" || aggregate.releaseId !== release.releaseId || aggregate.releaseFingerprint !== fingerprint(release) || aggregate.deploymentReceiptFingerprint !== fingerprint(observed)) return null;
  const completedStages = previousReceipts.filter((record) => record.outcome === "activated").length;
  const nextStage = release.rolloutPlan.stages[completedStages];
  if (!nextStage) return null;
  const outcome = aggregate.verdict === "monitoring-clear" ? "activated" : "held";
  const startMs = Math.max(Date.parse(release.effectiveAt), Date.parse(aggregate.issuedAt) + 60_000);
  const endMs = startMs + nextStage.minimumObservationHours * 3_600_000;
  const observationStartedAt = new Date(startMs).toISOString();
  const observationEndedAt = new Date(endMs).toISOString();
  const issuedAt = new Date(endMs + 60_000).toISOString();
  const packageIds = aggregate.bindings.map((binding) => binding.packageId);
  const envelope: V7FormalDeploymentReceiptEnvelope = {
    schemaVersion: 1,
    receiptId: `fixture-deployment:${release.releaseId}:${nextStage.stageId}:${aggregate.resultId}`,
    authorityId,
    authorityName,
    issuedAt,
    releaseId: release.releaseId,
    releaseFingerprint: fingerprint(release),
    deploymentRevision: `fixture-deploy-${release.releaseVersion}-${nextStage.stageId}`,
    configArtifactRef: release.targetManifestRef,
    configArtifactFingerprint: release.targetManifestFingerprint,
    rolloutStageId: nextStage.stageId,
    audiencePercent: nextStage.audiencePercent,
    deployedFieldRevisions: release.fieldBindings.map((binding) => ({ fieldId: binding.fieldId, activeRevision: binding.activeRevision, adaptedValueFingerprint: binding.adaptedValueFingerprint })),
    observationStartedAt,
    observationEndedAt,
    stopConditionSnapshots: aggregate.stopConditionSnapshots.map((snapshot) => ({
      stopConditionId: snapshot.stopConditionId,
      state: snapshot.state,
      evidenceRefs: [aggregate.resultId, ...packageIds],
      observedAt: observationEndedAt
    })),
    telemetryAggregateBinding: {
      resultId: aggregate.resultId,
      resultFingerprint: fingerprint(aggregate),
      observedDeploymentReceiptId: observed.receiptId,
      observedRolloutStageId: observed.rolloutStageId,
      verdict: aggregate.verdict
    },
    outcome,
    decisionReason: outcome === "activated" ? "可信聚合覆盖九条停止线且未触发；完成下一阶段最小观察窗口后扩量。" : "可信聚合命中停止线；部署测试替身暂停后续扩量。",
    rollbackReceipt: null
  };
  return {
    schema: "buffetfishing-v7-formal-deployment-receipt-wire-1",
    envelope,
    attestation: {
      integrationId: "v7-formal-deployment-receipt-adapter-v1",
      channel: "verified-server",
      authorityId,
      payloadFingerprint: fingerprint(envelope),
      verifiedAt: issuedAt
    }
  };
}

export function createV7TelemetryServiceFixture(configuration: V7TelemetryFixtureConfiguration = {}) {
  const authorityId = configuration.authorityId ?? "fixture-runtime-telemetry-authority";
  const authorityName = configuration.authorityName ?? "本地可信遥测测试替身";
  const baseMs = Date.parse(configuration.baseTime ?? "2026-07-21T12:00:00.000Z");
  const triggered = new Set(configuration.triggeredStopConditionIds ?? []);
  const uploads = new Map<string, V7RuntimeTelemetryUploadEnvelope>();
  const receipts = new Map<string, V7RuntimeTelemetryIngestReceiptEnvelope>();
  const aggregates = new Map<string, V7RuntimeTelemetryAggregateEnvelope>();
  let sequence = 0;

  function nextTime(after?: string): string {
    sequence += 1;
    return new Date(Math.max(baseMs + sequence * 60_000, after ? Date.parse(after) + 1_000 : 0)).toISOString();
  }

  function ingest(payload: unknown, headers: Record<string, string | undefined>): V7TelemetryFixtureHttpResult {
    const envelope = payload as V7RuntimeTelemetryUploadEnvelope;
    if (!envelope || typeof envelope !== "object" || uploadIssue(envelope)) return { status: 400, body: { error: uploadIssue(envelope) ?? "invalid-upload" } };
    const requestFingerprint = fingerprint(envelope);
    if (headers["idempotency-key"] !== envelope.idempotencyKey || headers["x-payload-fingerprint"] !== requestFingerprint) return { status: 400, body: { error: "request-header-binding-mismatch" } };
    const existing = uploads.get(envelope.idempotencyKey);
    if (existing && existing.packageFingerprint !== envelope.packageFingerprint) return { status: 409, body: { error: "idempotency-conflict" } };
    const outcome = existing ? "duplicate" : "accepted";
    if (!existing) uploads.set(envelope.idempotencyKey, envelope);
    const issuedAt = nextTime(envelope.createdAt);
    const persistedObservationId = `fixture-observation:${envelope.packageFingerprint}`;
    const aggregationWindowRef = `fixture-window:${envelope.releaseId}:${envelope.deploymentReceiptId}:${envelope.rolloutStageId}`;
    const receipt: V7RuntimeTelemetryIngestReceiptEnvelope = {
      schemaVersion: 1,
      receiptId: `fixture-ingest:${envelope.uploadId}`,
      authorityId,
      authorityName,
      issuedAt,
      uploadId: envelope.uploadId,
      requestFingerprint,
      packageId: envelope.packageId,
      packageFingerprint: envelope.packageFingerprint,
      idempotencyKey: envelope.idempotencyKey,
      releaseId: envelope.releaseId,
      deploymentReceiptId: envelope.deploymentReceiptId,
      rolloutStageId: envelope.rolloutStageId,
      outcome,
      persistedObservationId,
      storageRevision: `fixture-storage-r${uploads.size}`,
      rejectionReason: null,
      aggregationWindowRef
    };
    receipts.set(envelope.uploadId, receipt);
    return { status: 202, body: signIngest(receipt, issuedAt) };
  }

  function aggregateFor(query: V7TelemetryFixtureSyncQuery): V7RuntimeTelemetryAggregateEnvelope | null {
    const scopeUploads = [...uploads.values()].filter((record) => record.releaseId === query.releaseId && record.deploymentReceiptId === query.deploymentReceiptId && record.rolloutStageId === query.rolloutStageId);
    const uniqueSessions = new Set(scopeUploads.map((record) => record.observation.sessionId));
    if (scopeUploads.length < 3 || uniqueSessions.size !== scopeUploads.length) return null;
    const key = `${query.releaseId}:${query.deploymentReceiptId}:${query.rolloutStageId}`;
    const existing = aggregates.get(key);
    if (existing) return existing;
    const packages = scopeUploads.map((record) => record.observation).sort((left, right) => left.packageId.localeCompare(right.packageId));
    const first = packages[0];
    const latestReceiptAt = Math.max(...[...receipts.values()].map((receipt) => Date.parse(receipt.issuedAt)));
    const issuedAt = nextTime(new Date(latestReceiptAt).toISOString());
    const envelope: V7RuntimeTelemetryAggregateEnvelope = {
      schemaVersion: 1,
      resultId: `fixture-aggregate:${fingerprint(key)}`,
      authorityId,
      authorityName,
      issuedAt,
      releaseId: first.releaseId,
      releaseFingerprint: first.releaseFingerprint,
      deploymentReceiptId: first.deploymentReceiptId,
      deploymentReceiptFingerprint: first.deploymentReceiptFingerprint,
      rolloutStageId: first.rolloutStageId,
      audiencePercent: first.audiencePercent,
      bindings: packages.map((record) => {
        const upload = scopeUploads.find((item) => item.packageId === record.packageId)!;
        const receipt = receipts.get(upload.uploadId)!;
        return { packageId: record.packageId, packageFingerprint: record.packageFingerprint, sessionId: record.sessionId, audienceAssignmentId: record.audienceAssignmentId, ingestReceiptId: receipt.receiptId, persistedObservationId: receipt.persistedObservationId! };
      }),
      metrics: aggregateMetrics(packages),
      stopConditionSnapshots: STOP_CONDITION_IDS.map((stopConditionId) => ({
        stopConditionId,
        state: triggered.has(stopConditionId) ? "triggered" : "not-triggered",
        packageIds: packages.map((record) => record.packageId),
        evidenceRefs: packages.flatMap((record) => record.evidenceRefs),
        rationale: "服务端测试替身从已持久化 Session 重算指标，并按固定测试策略评估停止线。"
      })),
      verdict: triggered.size ? "hold-required" : "monitoring-clear",
      summary: "本地独立服务测试替身已关闭聚合窗口并覆盖全部九条停止线。"
    };
    aggregates.set(key, envelope);
    return envelope;
  }

  function sync(query: V7TelemetryFixtureSyncQuery): V7TelemetryFixtureHttpResult {
    const aggregate = aggregateFor(query);
    const aggregateWire = aggregate && !query.knownAggregateResultIds.includes(aggregate.resultId) ? signAggregate(aggregate, aggregate.issuedAt) : null;
    const deploymentWire = aggregate && configuration.release
      ? buildV7FixtureDeploymentWire(configuration.release, configuration.previousDeploymentReceipts ?? [], aggregate)
      : null;
    const body: V7RuntimeTelemetrySyncWireResponse = {
      schema: "buffetfishing-v7-runtime-telemetry-sync-wire-1",
      aggregate: aggregateWire,
      deployment: deploymentWire && !query.knownDeploymentReceiptIds.includes(deploymentWire.envelope.receiptId) ? deploymentWire : null
    };
    return { status: 200, body };
  }

  return { ingest, sync };
}
