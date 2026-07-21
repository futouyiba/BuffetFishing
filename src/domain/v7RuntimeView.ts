import type { PlayerState, V7FormalRuntimeFieldId, V7FormalSessionConfigSnapshot } from "./types";
import {
  decodeV7FormalConfigArtifactFields,
  getV7FormalConfigArtifactEnvelopeFingerprint,
  getV7FormalConfigArtifactFieldFingerprint,
  toV7FormalConfigArtifactEnvelope,
  type V7FormalDecodedRuntimeValues
} from "../data/v7FormalConfigArtifact";

export interface V7RuntimeView {
  schema: "buffetfishing-v7-runtime-view";
  appliedSource: "seed-candidate" | "previous-active" | "active-release";
  configRevision: string;
  artifactId: string | null;
  artifactFingerprint: string | null;
  values: V7FormalDecodedRuntimeValues | null;
  integrityIssue: string | null;
}

export function getV7RuntimeView(
  state: Pick<PlayerState, "activeRouteSession" | "v7FormalConfigArtifacts">,
  snapshot: V7FormalSessionConfigSnapshot | undefined = state.activeRouteSession?.runtimeConfigSnapshot
): V7RuntimeView {
  const seed = (issue: string | null = null): V7RuntimeView => ({
    schema: "buffetfishing-v7-runtime-view",
    appliedSource: "seed-candidate",
    configRevision: "runtime-seed-adapter-v2",
    artifactId: null,
    artifactFingerprint: null,
    values: null,
    integrityIssue: issue
  });
  if (!snapshot || snapshot.appliedSource === "seed-candidate" || snapshot.materializedFieldCount === 0) return seed(snapshot?.atomicFallbackReason ?? null);
  if (!snapshot.materializedArtifactId || !snapshot.materializedArtifactFingerprint || snapshot.materializedFieldCount !== 6) return seed("Session 物化元数据不完整");
  const record = state.v7FormalConfigArtifacts.find((item) => item.artifactId === snapshot.materializedArtifactId);
  if (!record) return seed("Session 冻结的配置正文已不可用");
  const envelopeFingerprint = getV7FormalConfigArtifactEnvelopeFingerprint(toV7FormalConfigArtifactEnvelope(record));
  if (envelopeFingerprint !== snapshot.materializedArtifactFingerprint || record.configRevision !== snapshot.configRevision || record.configArtifactRef !== snapshot.configArtifactRef) return seed("Session 冻结的配置正文指纹、revision 或引用不一致");
  const fieldsById = new Map(record.fields.map((field) => [field.fieldId, field]));
  const allReadsMatch = snapshot.fieldReads.length === 6 && snapshot.fieldReads.every((read) => {
    const field = fieldsById.get(read.fieldId);
    return field
      && (read.access === "materialized-active-value" || read.access === "materialized-fallback-value")
      && read.adaptedValueFingerprint === getV7FormalConfigArtifactFieldFingerprint(field);
  });
  if (!allReadsMatch) return seed("Session 字段读取指纹与冻结正文不一致");
  const values = decodeV7FormalConfigArtifactFields(record.fields);
  if (!values) return seed("Session 冻结正文不再满足六字段 schema");
  return {
    schema: "buffetfishing-v7-runtime-view",
    appliedSource: snapshot.appliedSource,
    configRevision: snapshot.configRevision,
    artifactId: record.artifactId,
    artifactFingerprint: snapshot.materializedArtifactFingerprint,
    values,
    integrityIssue: null
  };
}

export function readV7RuntimeField<K extends V7FormalRuntimeFieldId>(
  view: V7RuntimeView,
  fieldId: K
): V7FormalDecodedRuntimeValues[K] | null {
  return view.values?.[fieldId] ?? null;
}

/** One uniform draw transformed through the bounded triangular inverse CDF. */
export function sampleV7RuntimeWeightKg(
  view: V7RuntimeView,
  randomUnit: number
): number | null {
  const distribution = readV7RuntimeField(view, "fish.weight_distribution");
  if (!distribution) return null;
  const u = Math.max(0, Math.min(1, randomUnit));
  const { minimumKg: minimum, modeKg: mode, maximumKg: maximum } = distribution;
  if (maximum === minimum) return minimum;
  const split = (mode - minimum) / (maximum - minimum);
  return u <= split
    ? minimum + Math.sqrt(u * (maximum - minimum) * (mode - minimum))
    : maximum - Math.sqrt((1 - u) * (maximum - minimum) * (maximum - mode));
}
