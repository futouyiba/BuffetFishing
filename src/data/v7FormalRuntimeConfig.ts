import type {
  V7FormalAudienceAssignmentEnvelope,
  V7FormalAudienceAssignmentRecord
} from "../domain/types";
import {
  getV7FormalConfigReleaseEnvelopeFingerprint,
  toV7FormalConfigReleaseEnvelope,
  type V7FormalConfigReleaseStatus
} from "./v7FormalConfigRelease";
import {
  getV7FormalDeploymentReceiptRecordEnvelopeFingerprint,
  type V7FormalDeploymentStatus
} from "./v7FormalDeployment";
import { getV7FormalContentManifestFingerprint } from "./v7FormalContentAdjudication";
import { V7_FORMAL_CONTENT_MANIFEST } from "./v7FormalContentManifest";

export interface V7FormalRuntimeConfigProvenance {
  source: "seed-candidate" | "previous-active" | "active-release";
  releaseId: string | null;
  releaseFingerprint: string | null;
  deploymentReceiptId: string | null;
  deploymentReceiptFingerprint: string | null;
  audienceAssignmentId: string | null;
  targetManifestRef: string | null;
  targetManifestFingerprint: string | null;
  configArtifactRef: string;
  configArtifactFingerprint: string;
  configRevision: string;
  effectiveVersion: string | null;
  fieldRevisions: Array<{ fieldId: string; activeRevision: string; adaptedValueFingerprint: string }>;
}

export interface V7FormalRuntimeConfigResolution {
  schema: "buffetfishing-v7-formal-runtime-config-resolution";
  stage: "seed-candidate" | "fallback-previous-active" | "awaiting-audience-assignment" | "audience-excluded" | "active-target-config" | "stale-or-invalid";
  readAuthorization: "active-target-denied" | "active-target-authorized";
  audienceState: "not-applicable" | "missing" | "included" | "excluded" | "expired-or-invalid";
  activeAudiencePercent: number;
  latestAssignment: V7FormalAudienceAssignmentRecord | null;
  issue: string | null;
  provenance: V7FormalRuntimeConfigProvenance;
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

function assignmentEnvelope(record: V7FormalAudienceAssignmentRecord): V7FormalAudienceAssignmentEnvelope {
  const { trust: _trust, importedAtDay: _day, importedAt: _at, transportVerifiedAt: _verified, ...envelope } = record;
  return envelope;
}

export function getV7FormalAudienceAssignmentEnvelopeFingerprint(envelope: V7FormalAudienceAssignmentEnvelope): string {
  return fingerprint(envelope);
}

export function isV7FormalAudienceIncluded(envelope: V7FormalAudienceAssignmentEnvelope): boolean {
  return envelope.eligible && envelope.bucketBasisPoints < envelope.audiencePercent * 100;
}

export function validateV7FormalAudienceAssignmentEnvelope(
  envelope: V7FormalAudienceAssignmentEnvelope,
  releaseStatus: V7FormalConfigReleaseStatus,
  deploymentStatus: V7FormalDeploymentStatus,
  now = new Date().toISOString()
): string | null {
  const release = releaseStatus.latestRelease;
  const activeReceipt = deploymentStatus.activeReceipt;
  if (!release || !activeReceipt || !["active-canary", "active-rollout", "active-full", "held"].includes(deploymentStatus.stage)) return "当前没有可分配受众的可信 active 部署阶段";
  if (envelope.schemaVersion !== 1) return "不支持的 formal audience assignment schema";
  if (![envelope.assignmentId, envelope.authorityId, envelope.authorityName, envelope.audienceScopeRef, envelope.cohortSubjectHash, envelope.bucketBasisVersion].every((value) => substantive(value, 4))) return "受众证明身份、范围、匿名 subject hash 或分桶版本不完整";
  const issued = Date.parse(envelope.issuedAt);
  const expires = Date.parse(envelope.expiresAt);
  const current = Date.parse(now);
  if (![issued, expires, current].every(Number.isFinite) || issued < Date.parse(activeReceipt.issuedAt) || expires <= issued || expires <= current) return "受众证明签发、过期或当前校验时间无效";
  if (deploymentStatus.stage === "held" && deploymentStatus.latestReceipt && issued > Date.parse(deploymentStatus.latestReceipt.issuedAt)) return "灰度 held 后不能向新受众签发分桶证明";
  if (envelope.releaseId !== release.releaseId || envelope.releaseFingerprint !== getV7FormalConfigReleaseEnvelopeFingerprint(toV7FormalConfigReleaseEnvelope(release))) return "受众证明没有精确绑定当前签名发布";
  if (envelope.deploymentReceiptId !== activeReceipt.receiptId || envelope.deploymentReceiptFingerprint !== getV7FormalDeploymentReceiptRecordEnvelopeFingerprint(activeReceipt)) return "受众证明没有精确绑定当前 active 部署回执";
  if (envelope.rolloutStageId !== activeReceipt.rolloutStageId || envelope.audiencePercent !== deploymentStatus.activeAudiencePercent || envelope.audienceScopeRef !== release.rolloutPlan.audienceScopeRef) return "受众证明的阶段、比例或范围与当前 active 灰度不一致";
  if (!Number.isInteger(envelope.bucketBasisPoints) || envelope.bucketBasisPoints < 0 || envelope.bucketBasisPoints > 9999) return "匿名分桶值必须位于 0–9999 basis points";
  return null;
}

function seedProvenance(): V7FormalRuntimeConfigProvenance {
  return {
    source: "seed-candidate",
    releaseId: null,
    releaseFingerprint: null,
    deploymentReceiptId: null,
    deploymentReceiptFingerprint: null,
    audienceAssignmentId: null,
    targetManifestRef: null,
    targetManifestFingerprint: getV7FormalContentManifestFingerprint(V7_FORMAL_CONTENT_MANIFEST),
    configArtifactRef: "seed://buffetfishing/runtime-seed-adapter-v2",
    configArtifactFingerprint: getV7FormalContentManifestFingerprint(V7_FORMAL_CONTENT_MANIFEST),
    configRevision: "runtime-seed-adapter-v2",
    effectiveVersion: null,
    fieldRevisions: []
  };
}

function fallbackProvenance(releaseStatus: V7FormalConfigReleaseStatus): V7FormalRuntimeConfigProvenance {
  const release = releaseStatus.latestRelease;
  if (!release) return seedProvenance();
  return {
    source: "previous-active",
    releaseId: release.releaseId,
    releaseFingerprint: getV7FormalConfigReleaseEnvelopeFingerprint(toV7FormalConfigReleaseEnvelope(release)),
    deploymentReceiptId: null,
    deploymentReceiptFingerprint: null,
    audienceAssignmentId: null,
    targetManifestRef: null,
    targetManifestFingerprint: null,
    configArtifactRef: release.rollbackPlan.rollbackConfigSnapshotRef,
    configArtifactFingerprint: release.rollbackPlan.rollbackConfigSnapshotFingerprint,
    configRevision: release.rollbackPlan.rollbackRevision,
    effectiveVersion: null,
    fieldRevisions: []
  };
}

function activeProvenance(
  releaseStatus: V7FormalConfigReleaseStatus,
  deploymentStatus: V7FormalDeploymentStatus,
  assignment: V7FormalAudienceAssignmentRecord
): V7FormalRuntimeConfigProvenance {
  const release = releaseStatus.latestRelease!;
  const receipt = deploymentStatus.activeReceipt!;
  return {
    source: "active-release",
    releaseId: release.releaseId,
    releaseFingerprint: getV7FormalConfigReleaseEnvelopeFingerprint(toV7FormalConfigReleaseEnvelope(release)),
    deploymentReceiptId: receipt.receiptId,
    deploymentReceiptFingerprint: getV7FormalDeploymentReceiptRecordEnvelopeFingerprint(receipt),
    audienceAssignmentId: assignment.assignmentId,
    targetManifestRef: release.targetManifestRef,
    targetManifestFingerprint: release.targetManifestFingerprint,
    configArtifactRef: receipt.configArtifactRef,
    configArtifactFingerprint: receipt.configArtifactFingerprint,
    configRevision: receipt.deploymentRevision,
    effectiveVersion: release.effectiveVersion,
    fieldRevisions: receipt.deployedFieldRevisions.map((field) => ({ ...field }))
  };
}

export function resolveV7FormalRuntimeConfig(
  releaseStatus: V7FormalConfigReleaseStatus,
  deploymentStatus: V7FormalDeploymentStatus,
  assignments: V7FormalAudienceAssignmentRecord[] = [],
  now = new Date().toISOString()
): V7FormalRuntimeConfigResolution {
  const latestAssignment = assignments[0] ?? null;
  const deployable = Boolean(releaseStatus.latestRelease && deploymentStatus.activeReceipt && ["active-canary", "active-rollout", "active-full", "held"].includes(deploymentStatus.stage));
  if (!deployable) {
    const provenance = releaseStatus.latestRelease ? fallbackProvenance(releaseStatus) : seedProvenance();
    const stage = provenance.source === "seed-candidate" ? "seed-candidate" : "fallback-previous-active";
    return { schema: "buffetfishing-v7-formal-runtime-config-resolution", stage, readAuthorization: "active-target-denied", audienceState: "not-applicable", activeAudiencePercent: 0, latestAssignment, issue: deploymentStatus.issue, provenance, summary: provenance.source === "seed-candidate" ? "没有可信 active 部署；运行时继续读取带来源标记的 seed candidate。" : "当前发布未处于可读取 active target 的状态；运行时回退到签名的上一可信 revision。" };
  }
  const fallback = fallbackProvenance(releaseStatus);
  if (!latestAssignment) {
    return { schema: "buffetfishing-v7-formal-runtime-config-resolution", stage: "awaiting-audience-assignment", readAuthorization: "active-target-denied", audienceState: "missing", activeAudiencePercent: deploymentStatus.activeAudiencePercent, latestAssignment: null, issue: null, provenance: fallback, summary: "已有可信 active 灰度，但当前客户端没有匿名受众证明；继续读取上一可信 revision。" };
  }
  const issue = latestAssignment.trust !== "verified-server" ? "受众证明没有可信传输" : validateV7FormalAudienceAssignmentEnvelope(assignmentEnvelope(latestAssignment), releaseStatus, deploymentStatus, now);
  if (issue) {
    return { schema: "buffetfishing-v7-formal-runtime-config-resolution", stage: "stale-or-invalid", readAuthorization: "active-target-denied", audienceState: "expired-or-invalid", activeAudiencePercent: deploymentStatus.activeAudiencePercent, latestAssignment, issue, provenance: fallback, summary: `匿名受众证明已过期或无效：${issue}；运行时回退到上一可信 revision。` };
  }
  if (!isV7FormalAudienceIncluded(latestAssignment)) {
    return { schema: "buffetfishing-v7-formal-runtime-config-resolution", stage: "audience-excluded", readAuthorization: "active-target-denied", audienceState: "excluded", activeAudiencePercent: deploymentStatus.activeAudiencePercent, latestAssignment, issue: null, provenance: fallback, summary: `当前匿名分桶未命中 ${deploymentStatus.activeAudiencePercent}% active 受众；继续读取上一可信 revision。` };
  }
  return { schema: "buffetfishing-v7-formal-runtime-config-resolution", stage: "active-target-config", readAuthorization: "active-target-authorized", audienceState: "included", activeAudiencePercent: deploymentStatus.activeAudiencePercent, latestAssignment, issue: null, provenance: activeProvenance(releaseStatus, deploymentStatus, latestAssignment), summary: `匿名可信分桶命中当前 ${deploymentStatus.activeAudiencePercent}% active 受众；运行时可读取绑定 release、receipt 与制品指纹的目标配置。` };
}
