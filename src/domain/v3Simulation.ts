import {
  V3_W5_SIMULATION_SNAPSHOT,
  type V3BasketEntry,
  type V3SimulationInputSnapshot,
  type V3SimulationProfile,
  type V3SourceField,
  type V3ValueState
} from "../data/v3SimulationSnapshot";

export interface V3SimulationOptions {
  profileId: V3SimulationProfile["id"];
  durationMinutes: number;
  seed: number;
}

export interface V3SourceStateCounts {
  candidate: number;
  validated: number;
  active: number;
  blocked: number;
}

export interface V3SpeciesResult {
  referenceSpecies: string;
  landed: number;
  gross: number;
}

export interface V3SimulationResultSnapshot {
  schema: "buffetfishing-v3-simulation-result";
  resultVersion: "0.2.0";
  runId: string;
  inputSnapshotId: string;
  inputFingerprint: string;
  inputRevision: number;
  adapterVersion: string;
  mechanismVersion: "v3-attempt-loop-0.2.0";
  options: V3SimulationOptions;
  profile: {
    id: V3SimulationProfile["id"];
    strategy: V3SimulationProfile["strategy"];
    basketId: string;
  };
  metrics: {
    attempts: number;
    landed: number;
    failedStrike: number;
    failedFight: number;
    elapsedSeconds: number;
    successRate: number;
    fishPerHour: number;
    grossPerHour: number;
    consumptionPerHour: number;
    netPerHour: number;
    actualRtp: number;
  };
  targets: {
    fishPerHour: number;
    grossPerHour: number;
    actualConsumptionPerHour: number;
    targetRtp: number;
  };
  deltas: {
    fishPerHour: number;
    grossPerHour: number;
    actualRtp: number;
  };
  species: V3SpeciesResult[];
  warnings: string[];
  sourceSummary: {
    book: string;
    revision: number;
    readAt: string;
    mode: "read-only";
    inputClass: V3SimulationInputSnapshot["source"]["inputClass"];
    formalStatus: V3SimulationInputSnapshot["source"]["formalStatus"];
    executionPolicy: V3SimulationInputSnapshot["source"]["executionPolicy"];
    validatedFieldCount: number;
    activeFieldCount: number;
    blockedFieldCount: number;
  };
}

const CALIBRATION_RUNNABLE_STATES = new Set<V3ValueState>([
  "candidate_direct",
  "candidate_formula",
  "validated_direct",
  "validated_formula",
  "active_direct",
  "active_formula"
]);

const FORMAL_RUNNABLE_STATES = new Set<V3ValueState>([
  "validated_direct",
  "validated_formula",
  "active_direct",
  "active_formula"
]);
const MAX_SIMULATION_ATTEMPTS = 1_000_000;

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFish(entries: V3BasketEntry[], random: () => number): V3BasketEntry {
  const total = entries.reduce((sum, entry) => sum + Math.max(0, entry.weight.value), 0);
  if (total <= 0) throw new Error("鱼篮没有可抽取的正权重鱼种");
  let cursor = random() * total;
  for (const entry of entries) {
    cursor -= Math.max(0, entry.weight.value);
    if (cursor <= 0) return entry;
  }
  return entries[entries.length - 1];
}

function round(value: number, digits = 2): number {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

function stableHash64(value: string): string {
  let hash = 0xcbf29ce484222325n;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= BigInt(value.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}

function canonicalStringify(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("输入快照包含非有限数值，无法生成内容指纹");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(",")}]`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalStringify(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  throw new Error(`输入快照包含不可序列化类型：${typeof value}`);
}

export function getV3SimulationInputFingerprint(input: V3SimulationInputSnapshot): string {
  return `v3fp-${stableHash64(canonicalStringify(input))}`;
}

function assertFiniteInteger(name: string, value: number, minimum: number, maximum: number): void {
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name}必须是 ${minimum}–${maximum} 范围内的有限整数`);
  }
}

function assertRunnableField<T>(
  fieldName: string,
  field: V3SourceField<T>,
  input: V3SimulationInputSnapshot
): void {
  const runnableStates =
    input.source.inputClass === "formal-v3" ? FORMAL_RUNNABLE_STATES : CALIBRATION_RUNNABLE_STATES;
  if (!runnableStates.has(field.valueState)) {
    throw new Error(
      `字段 ${fieldName}（${field.sourceSheet}!${field.sourceRange}）状态为 ${field.valueState}，禁止参与${input.source.executionPolicy}仿真`
    );
  }
  if (typeof field.value === "number" && !Number.isFinite(field.value)) {
    throw new Error(`字段 ${fieldName}（${field.sourceSheet}!${field.sourceRange}）不是有限数值`);
  }
}

function assertInputClass(input: V3SimulationInputSnapshot): void {
  if (input.source.inputClass === "blocked" || input.source.executionPolicy === "blocked") {
    throw new Error("输入快照处于 blocked 状态，禁止运行");
  }
  if (input.source.inputClass === "seed-fallback") {
    throw new Error("seed fallback 不得进入 V3 仿真结果快照");
  }
  if (input.source.inputClass === "calibration-fixture" && input.source.executionPolicy !== "calibration-only") {
    throw new Error("calibration fixture 只能以 calibration-only 策略运行");
  }
  if (input.source.inputClass === "calibration-fixture" && input.source.formalStatus !== "candidate") {
    throw new Error("calibration fixture 必须保持 candidate 正式状态");
  }
  if (input.source.inputClass === "formal-v3" && input.source.executionPolicy !== "formal") {
    throw new Error("正式 V3 输入必须使用 formal 运行策略");
  }
  if (
    input.source.inputClass === "formal-v3" &&
    input.source.formalStatus !== "validated" &&
    input.source.formalStatus !== "active"
  ) {
    throw new Error("正式 V3 输入必须处于 validated 或 active 状态");
  }
}

export function getV3SourceStateCounts(input: V3SimulationInputSnapshot): V3SourceStateCounts {
  const counts: V3SourceStateCounts = { candidate: 0, validated: 0, active: 0, blocked: 0 };
  const fields: V3SourceField<unknown>[] = [
    ...input.profiles.flatMap((profile) => [
      ...Object.values(profile.fields),
      ...profile.basket.flatMap((entry) => Object.values(entry))
    ]),
    ...input.blockedFields
  ];
  for (const field of fields) {
    if (field.valueState.startsWith("candidate_")) counts.candidate += 1;
    else if (field.valueState.startsWith("validated_")) counts.validated += 1;
    else if (field.valueState.startsWith("active_")) counts.active += 1;
    else counts.blocked += 1;
  }
  return counts;
}

function assertProfileIsRunnable(profile: V3SimulationProfile, input: V3SimulationInputSnapshot): void {
  for (const [fieldName, field] of Object.entries(profile.fields)) {
    assertRunnableField(`profile.fields.${fieldName}`, field, input);
  }
  for (const [index, entry] of profile.basket.entries()) {
    for (const [fieldName, field] of Object.entries(entry)) {
      assertRunnableField(`basket[${index}].${fieldName}`, field, input);
    }
  }

  const fields = profile.fields;
  if (
    fields.castWasteSeconds.value < 0 ||
    fields.waitSeconds.value < 0 ||
    fields.strikeSeconds.value < 0 ||
    fields.successFightSeconds.value <= 0 ||
    fields.failureSeconds.value < 0
  ) {
    throw new Error("耗时字段必须为非负数，且成功搏鱼耗时必须大于 0");
  }
  if (fields.castWasteSeconds.value + fields.waitSeconds.value + fields.strikeSeconds.value <= 0) {
    throw new Error("每次尝试的基础耗时必须大于 0");
  }
  if (
    fields.strikeSuccessRate.value < 0 ||
    fields.strikeSuccessRate.value > 1 ||
    fields.fightSuccessRate.value < 0 ||
    fields.fightSuccessRate.value > 1
  ) {
    throw new Error("成功率字段必须在 0–1 之间");
  }
  if (fields.actualConsumptionPerHour.value <= 0) {
    throw new Error("实际消费/小时必须大于 0");
  }
  if (profile.basket.some((entry) => entry.weight.value < 0 || entry.singleFishValue.value < 0)) {
    throw new Error("鱼篮权重和单条价值不得为负数");
  }
  if (profile.basket.reduce((sum, entry) => sum + entry.weight.value, 0) <= 0) {
    throw new Error("鱼篮至少需要一个正权重鱼种");
  }
}

export function runV3Simulation(
  options: V3SimulationOptions,
  input: V3SimulationInputSnapshot = V3_W5_SIMULATION_SNAPSHOT
): V3SimulationResultSnapshot {
  assertFiniteInteger("仿真时长", options.durationMinutes, 1, 24 * 60);
  assertFiniteInteger("随机种子", options.seed, 0, 0xffffffff);
  assertInputClass(input);
  const profile = input.profiles.find((item) => item.id === options.profileId);
  if (!profile) throw new Error(`未知 V3 仿真配置：${options.profileId}`);
  assertProfileIsRunnable(profile, input);
  const sourceStateCounts = getV3SourceStateCounts(input);
  const normalizedOptions: V3SimulationOptions = {
    profileId: options.profileId,
    durationMinutes: options.durationMinutes,
    seed: options.seed
  };
  const inputFingerprint = getV3SimulationInputFingerprint(input);
  const random = createRandom(options.seed);
  const targetSeconds = options.durationMinutes * 60;
  const minimumAttemptSeconds =
    profile.fields.castWasteSeconds.value +
    profile.fields.waitSeconds.value +
    profile.fields.strikeSeconds.value;
  if (Math.ceil(targetSeconds / minimumAttemptSeconds) > MAX_SIMULATION_ATTEMPTS) {
    throw new Error(`基础耗时过小，单次运行不得超过 ${MAX_SIMULATION_ATTEMPTS.toLocaleString("en-US")} 次尝试`);
  }
  let elapsedSeconds = 0;
  let attempts = 0;
  let landed = 0;
  let failedStrike = 0;
  let failedFight = 0;
  let gross = 0;
  const species = new Map<string, V3SpeciesResult>();
  const fields = profile.fields;

  while (elapsedSeconds < targetSeconds) {
    attempts += 1;
    elapsedSeconds += fields.castWasteSeconds.value + fields.waitSeconds.value + fields.strikeSeconds.value;
    if (random() > fields.strikeSuccessRate.value) {
      failedStrike += 1;
      continue;
    }
    if (random() > fields.fightSuccessRate.value) {
      failedFight += 1;
      elapsedSeconds += fields.failureSeconds.value;
      continue;
    }
    elapsedSeconds += fields.successFightSeconds.value;
    landed += 1;
    const fish = pickFish(profile.basket, random);
    gross += fish.singleFishValue.value;
    const current = species.get(fish.referenceSpecies.value) ?? {
      referenceSpecies: fish.referenceSpecies.value,
      landed: 0,
      gross: 0
    };
    current.landed += 1;
    current.gross += fish.singleFishValue.value;
    species.set(fish.referenceSpecies.value, current);
  }

  const elapsedHours = elapsedSeconds / 3600;
  const fishPerHour = landed / elapsedHours;
  const grossPerHour = gross / elapsedHours;
  const consumptionPerHour = fields.actualConsumptionPerHour.value;
  const netPerHour = grossPerHour - consumptionPerHour;
  const actualRtp = grossPerHour / consumptionPerHour;
  const resultNumbers = {
    elapsedHours,
    fishPerHour,
    grossPerHour,
    consumptionPerHour,
    netPerHour,
    actualRtp
  };
  for (const [name, value] of Object.entries(resultNumbers)) {
    if (!Number.isFinite(value)) throw new Error(`仿真结果 ${name} 不是有限数值，禁止生成快照`);
  }
  const targets = {
    fishPerHour: fields.targetFishPerHour.value,
    grossPerHour: fields.targetGrossPerHour.value,
    actualConsumptionPerHour: consumptionPerHour,
    targetRtp: fields.targetRtp.value
  };
  const runIdentity = canonicalStringify({
    inputFingerprint,
    adapter: input.adapterVersion,
    mechanism: "v3-attempt-loop-0.2.0",
    options: normalizedOptions
  });

  return {
    schema: "buffetfishing-v3-simulation-result",
    resultVersion: "0.2.0",
    runId: `v3run-${stableHash64(runIdentity)}`,
    inputSnapshotId: input.snapshotId,
    inputFingerprint,
    inputRevision: input.source.workbookRevision,
    adapterVersion: input.adapterVersion,
    mechanismVersion: "v3-attempt-loop-0.2.0",
    options: normalizedOptions,
    profile: {
      id: profile.id,
      strategy: profile.strategy,
      basketId: profile.basketId
    },
    metrics: {
      attempts,
      landed,
      failedStrike,
      failedFight,
      elapsedSeconds: round(elapsedSeconds, 3),
      successRate: round(attempts > 0 ? landed / attempts : 0, 4),
      fishPerHour: round(fishPerHour),
      grossPerHour: round(grossPerHour),
      consumptionPerHour: round(consumptionPerHour),
      netPerHour: round(netPerHour),
      actualRtp: round(actualRtp, 4)
    },
    targets,
    deltas: {
      fishPerHour: round(fishPerHour - targets.fishPerHour),
      grossPerHour: round(grossPerHour - targets.grossPerHour),
      actualRtp: round(actualRtp - targets.targetRtp, 4)
    },
    species: [...species.values()].sort((left, right) => right.gross - left.gross),
    warnings: [...input.warnings],
    sourceSummary: {
      book: input.source.book,
      revision: input.source.workbookRevision,
      readAt: input.source.readAt,
      mode: input.source.mode,
      inputClass: input.source.inputClass,
      formalStatus: input.source.formalStatus,
      executionPolicy: input.source.executionPolicy,
      validatedFieldCount: sourceStateCounts.validated,
      activeFieldCount: sourceStateCounts.active,
      blockedFieldCount: input.blockedFields.length
    }
  };
}
