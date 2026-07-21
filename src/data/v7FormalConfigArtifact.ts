import type {
  V7FormalBehaviorProfileValue,
  V7FormalConfigArtifactEnvelope,
  V7FormalConfigArtifactField,
  V7FormalConfigArtifactRecord,
  V7FormalDurationDistributionValue,
  V7FormalRepairCostValue,
  V7FormalRewardBudgetValue,
  V7FormalRuntimeFieldId,
  V7FormalSessionOutputValue,
  V7FormalWeightDistributionValue
} from "../domain/types";
import type { V7FormalRuntimeConfigResolution } from "./v7FormalRuntimeConfig";
import { V7_FORMAL_RUNTIME_FIELD_IDS } from "./v7FormalRuntimeFieldAdapter";

export interface V7FormalDecodedRuntimeValues {
  "fish.weight_distribution": V7FormalWeightDistributionValue;
  "fight.duration_distribution": V7FormalDurationDistributionValue;
  "fight.behavior_profile": V7FormalBehaviorProfileValue;
  "economy.repair_cost": V7FormalRepairCostValue;
  "economy.session_output": V7FormalSessionOutputValue;
  "economy.reward_budget": V7FormalRewardBudgetValue;
}

export interface V7FormalRuntimeMaterializationStatus {
  stage: "seed-candidate" | "artifact-required" | "materialized-active" | "materialized-fallback" | "stale-or-invalid";
  requestedSource: "seed-candidate" | "previous-active" | "active-release";
  appliedSource: "seed-candidate" | "previous-active" | "active-release";
  artifact: V7FormalConfigArtifactRecord | null;
  artifactFingerprint: string | null;
  values: V7FormalDecodedRuntimeValues | null;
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

function substantive(value: string | null, minimum = 4): boolean {
  return typeof value === "string" && value.trim().length >= minimum;
}

function finite(value: number, minimum: number, maximum: number): boolean {
  return Number.isFinite(value) && value >= minimum && value <= maximum;
}

function nonNegativeInteger(value: number, maximum = 1_000_000): boolean {
  return Number.isInteger(value) && value >= 0 && value <= maximum;
}

function exactKeys(value: object, expected: string[]): boolean {
  const actual = Object.keys(value).sort();
  return canonicalJson(actual) === canonicalJson([...expected].sort());
}

export function toV7FormalConfigArtifactEnvelope(record: V7FormalConfigArtifactRecord): V7FormalConfigArtifactEnvelope {
  const { trust: _trust, importedAtDay: _day, importedAt: _at, transportVerifiedAt: _verified, ...envelope } = record;
  return envelope;
}

export function getV7FormalConfigArtifactEnvelopeFingerprint(envelope: V7FormalConfigArtifactEnvelope): string {
  return fingerprint(envelope);
}

export function getV7FormalConfigArtifactFieldFingerprint(field: V7FormalConfigArtifactField): string {
  return fingerprint(field);
}

function validateField(field: V7FormalConfigArtifactField): string | null {
  if (!exactKeys(field, ["fieldId", "activeRevision", "unit", "value"])) return `${field.fieldId} 含有未知或缺失字段`;
  if (!substantive(field.activeRevision)) return `${field.fieldId} active revision 不完整`;
  switch (field.fieldId) {
    case "fish.weight_distribution": {
      const value = field.value;
      if (!exactKeys(value, ["weightSegment", "distribution", "minimumKg", "modeKg", "maximumKg"]) || field.unit !== "kg" || value.weightSegment !== 5 || value.distribution !== "bounded-triangular") return "鱼重字段 schema 或单位不匹配";
      if (![value.minimumKg, value.modeKg, value.maximumKg].every((item) => finite(item, 0.01, 500)) || value.minimumKg > value.modeKg || value.modeKg > value.maximumKg) return "鱼重分布必须是有序且有限的 min/mode/max";
      return null;
    }
    case "fight.duration_distribution": {
      const value = field.value;
      if (!exactKeys(value, ["successP50Seconds", "successP90Seconds", "failureP50Seconds", "failureP90Seconds"]) || field.unit !== "seconds") return "搏鱼时长字段 schema 或单位必须为 seconds";
      if (![value.successP50Seconds, value.successP90Seconds, value.failureP50Seconds, value.failureP90Seconds].every((item) => finite(item, 0.1, 3_600))) return "搏鱼时长必须是有限正数";
      if (value.successP50Seconds > value.successP90Seconds || value.failureP50Seconds > value.failureP90Seconds) return "搏鱼时长 P50 不能大于 P90";
      return null;
    }
    case "fight.behavior_profile": {
      if (!exactKeys(field.value, ["openWater", "cover"]) || !exactKeys(field.value.openWater, ["burstForceMultiplier", "nearshoreTurnSeconds"]) || !exactKeys(field.value.cover, ["burstForceMultiplier", "structurePressureMultiplier"])) return "行为配置 schema 不完整";
      const values = [field.value.openWater.burstForceMultiplier, field.value.openWater.nearshoreTurnSeconds, field.value.cover.burstForceMultiplier, field.value.cover.structurePressureMultiplier];
      if (field.unit !== "multiplier" || !values.every((item) => finite(item, 0.1, 10))) return "行为配置单位或有限范围不合法";
      return null;
    }
    case "economy.repair_cost": {
      const value = field.value.byStrategy;
      if (!exactKeys(field.value, ["byStrategy"]) || !exactKeys(value, ["跑刀", "稳健", "猛攻"]) || field.unit !== "web-gold-per-attempt" || ![value["跑刀"], value["稳健"], value["猛攻"]].every((item) => nonNegativeInteger(item))) return "维修成本必须完整覆盖三种策略且为非负整数";
      return null;
    }
    case "economy.session_output": {
      const value = field.value.byRoute;
      if (!exactKeys(field.value, ["byRoute"]) || !exactKeys(value, ["familiar", "open-lure", "cover-attack"]) || field.unit !== "web-gold-per-standard-session" || ![value.familiar, value["open-lure"], value["cover-attack"]].every((item) => nonNegativeInteger(item))) return "Session 产出必须完整覆盖三条路线且为非负整数";
      return null;
    }
    case "economy.reward_budget": {
      const value = field.value;
      if (!exactKeys(value, ["oneTimeCap", "dailyCap", "includedInLoop"]) || field.unit !== "web-gold" || !nonNegativeInteger(value.oneTimeCap) || !nonNegativeInteger(value.dailyCap) || value.includedInLoop !== false) return "奖励预算必须是独立于 LOOP 的非负整数预算";
      return null;
    }
  }
}

export function validateV7FormalConfigArtifactFieldSet(fields: V7FormalConfigArtifactField[]): string | null {
  const fieldIds = fields.map((field) => field.fieldId);
  if (fieldIds.length !== V7_FORMAL_RUNTIME_FIELD_IDS.length || new Set(fieldIds).size !== fieldIds.length || !V7_FORMAL_RUNTIME_FIELD_IDS.every((fieldId) => fieldIds.includes(fieldId))) return "制品必须且只能完整包含六个 V7 runtime 字段";
  for (const field of fields) {
    const issue = validateField(field);
    if (issue) return issue;
  }
  return null;
}

export function validateV7FormalConfigArtifactEnvelope(
  envelope: V7FormalConfigArtifactEnvelope,
  resolution: V7FormalRuntimeConfigResolution
): string | null {
  const provenance = resolution.provenance;
  if (provenance.source === "seed-candidate") return "seed candidate 不接受外部正式配置正文";
  if (envelope.schemaVersion !== 1 || envelope.artifactSchema !== "buffetfishing-v7-runtime-fields-1") return "不支持的 V7 runtime artifact schema";
  if (!exactKeys(envelope, ["schemaVersion", "artifactSchema", "artifactId", "artifactKind", "authorityId", "authorityName", "issuedAt", "releaseId", "releaseFingerprint", "deploymentReceiptId", "deploymentReceiptFingerprint", "targetManifestRef", "targetManifestFingerprint", "configArtifactRef", "configRevision", "effectiveVersion", "fields"])) return "配置正文含有未知或缺失的顶层字段";
  if (![envelope.artifactId, envelope.authorityId, envelope.authorityName, envelope.configArtifactRef, envelope.configRevision].every((value) => substantive(value))) return "制品身份、authority、引用或 revision 不完整";
  if (!Number.isFinite(Date.parse(envelope.issuedAt))) return "制品签发时间无效";
  if (getV7FormalConfigArtifactEnvelopeFingerprint(envelope) !== provenance.configArtifactFingerprint) return "制品完整指纹与 resolver 授权引用不一致";
  if (envelope.configArtifactRef !== provenance.configArtifactRef || envelope.configRevision !== provenance.configRevision) return "制品引用或 revision 与 resolver 不一致";
  if (envelope.releaseId !== provenance.releaseId || envelope.releaseFingerprint !== provenance.releaseFingerprint) return "制品没有精确绑定当前 release";
  if (envelope.deploymentReceiptId !== provenance.deploymentReceiptId || envelope.deploymentReceiptFingerprint !== provenance.deploymentReceiptFingerprint) return "制品没有精确绑定当前 deployment receipt";
  if (envelope.targetManifestRef !== provenance.targetManifestRef || envelope.targetManifestFingerprint !== provenance.targetManifestFingerprint) return "制品 target manifest 绑定不一致";
  if (envelope.effectiveVersion !== provenance.effectiveVersion) return "制品 effective version 与 resolver 不一致";
  if (provenance.source === "active-release" && envelope.artifactKind !== "active-deployment") return "active release 只能物化 active-deployment 制品";
  if (provenance.source === "previous-active" && envelope.artifactKind !== "rollback-snapshot") return "上一可信 revision 只能物化 rollback-snapshot 制品";
  const fieldSetIssue = validateV7FormalConfigArtifactFieldSet(envelope.fields);
  if (fieldSetIssue) return fieldSetIssue;
  for (const field of envelope.fields) {
    const expected = provenance.fieldRevisions.find((item) => item.fieldId === field.fieldId);
    if (expected && (expected.activeRevision !== field.activeRevision || expected.adaptedValueFingerprint !== getV7FormalConfigArtifactFieldFingerprint(field))) return `${field.fieldId} revision 或 adapted-value fingerprint 与部署回执不一致`;
  }
  return null;
}

export function decodeV7FormalConfigArtifactFields(fields: V7FormalConfigArtifactField[]): V7FormalDecodedRuntimeValues | null {
  if (validateV7FormalConfigArtifactFieldSet(fields)) return null;
  const byId = Object.fromEntries(fields.map((field) => [field.fieldId, field.value])) as unknown as V7FormalDecodedRuntimeValues;
  return Object.freeze(byId);
}

export function resolveV7FormalRuntimeMaterialization(
  resolution: V7FormalRuntimeConfigResolution,
  records: V7FormalConfigArtifactRecord[] = []
): V7FormalRuntimeMaterializationStatus {
  if (resolution.provenance.source === "seed-candidate") {
    return { stage: "seed-candidate", requestedSource: "seed-candidate", appliedSource: "seed-candidate", artifact: null, artifactFingerprint: null, values: null, issue: null, summary: "当前 resolver 明确读取 seed candidate；不请求或伪造正式配置正文。" };
  }
  const matching = records.filter((record) => record.configArtifactRef === resolution.provenance.configArtifactRef && record.configRevision === resolution.provenance.configRevision);
  if (matching.length === 0) {
    return { stage: "artifact-required", requestedSource: resolution.provenance.source, appliedSource: "seed-candidate", artifact: null, artifactFingerprint: null, values: null, issue: "尚未取得当前授权引用对应的签名配置正文", summary: "引用已解析，但六字段正文尚未完整验证；本次原子回退到 seed-safe，不启用任何部分正式值。" };
  }
  let firstIssue: string | null = null;
  for (const record of matching) {
    const envelope = toV7FormalConfigArtifactEnvelope(record);
    const issue = record.trust !== "verified-server" ? "配置正文没有可信传输" : validateV7FormalConfigArtifactEnvelope(envelope, resolution);
    if (!issue) {
      const active = resolution.provenance.source === "active-release";
      return {
        stage: active ? "materialized-active" : "materialized-fallback",
        requestedSource: resolution.provenance.source,
        appliedSource: resolution.provenance.source,
        artifact: record,
        artifactFingerprint: getV7FormalConfigArtifactEnvelopeFingerprint(envelope),
        values: decodeV7FormalConfigArtifactFields(record.fields),
        issue: null,
        summary: `签名配置正文的六个字段已完整通过 schema、单位、revision 与指纹校验；以 ${resolution.provenance.configRevision} 原子物化。`
      };
    }
    firstIssue ??= issue;
  }
  return { stage: "stale-or-invalid", requestedSource: resolution.provenance.source, appliedSource: "seed-candidate", artifact: null, artifactFingerprint: null, values: null, issue: firstIssue ?? "当前引用下的配置正文不再满足完整校验", summary: "配置正文存在但无一份可完整验证；六字段全部拒绝，原子回退到 seed-safe。" };
}

export function getV7FormalConfigArtifactField(
  values: V7FormalDecodedRuntimeValues,
  fieldId: V7FormalRuntimeFieldId
): V7FormalDecodedRuntimeValues[V7FormalRuntimeFieldId] {
  return values[fieldId];
}
