import {
  V3_W5_SIMULATION_SNAPSHOT,
  type V3BasketEntry,
  type V3SimulationInputSnapshot,
  type V3SimulationProfile
} from "../data/v3SimulationSnapshot";

export interface V3SimulationOptions {
  profileId: V3SimulationProfile["id"];
  durationMinutes: number;
  seed: number;
}

export interface V3SpeciesResult {
  referenceSpecies: string;
  landed: number;
  gross: number;
}

export interface V3SimulationResultSnapshot {
  schema: "buffetfishing-v3-simulation-result";
  resultVersion: "0.1.0";
  runId: string;
  inputSnapshotId: string;
  inputRevision: number;
  adapterVersion: string;
  mechanismVersion: "v3-attempt-loop-0.1.0";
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
    blockedFieldCount: number;
  };
}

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
  const total = entries.reduce((sum, entry) => sum + Math.max(0, entry.weight), 0);
  if (total <= 0) throw new Error("鱼篮没有可抽取的正权重鱼种");
  let cursor = random() * total;
  for (const entry of entries) {
    cursor -= Math.max(0, entry.weight);
    if (cursor <= 0) return entry;
  }
  return entries[entries.length - 1];
}

function round(value: number, digits = 2): number {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

function stableHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function runV3Simulation(
  options: V3SimulationOptions,
  input: V3SimulationInputSnapshot = V3_W5_SIMULATION_SNAPSHOT
): V3SimulationResultSnapshot {
  const profile = input.profiles.find((item) => item.id === options.profileId);
  if (!profile) throw new Error(`未知 V3 仿真配置：${options.profileId}`);
  const durationMinutes = Math.max(1, Math.min(24 * 60, Math.round(options.durationMinutes)));
  const seed = Math.trunc(options.seed) >>> 0;
  const normalizedOptions = { ...options, durationMinutes, seed };
  const random = createRandom(seed);
  const targetSeconds = durationMinutes * 60;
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
    gross += fish.singleFishValue;
    const current = species.get(fish.referenceSpecies) ?? {
      referenceSpecies: fish.referenceSpecies,
      landed: 0,
      gross: 0
    };
    current.landed += 1;
    current.gross += fish.singleFishValue;
    species.set(fish.referenceSpecies, current);
  }

  const elapsedHours = elapsedSeconds / 3600;
  const fishPerHour = landed / elapsedHours;
  const grossPerHour = gross / elapsedHours;
  const consumptionPerHour = fields.actualConsumptionPerHour.value;
  const netPerHour = grossPerHour - consumptionPerHour;
  const actualRtp = consumptionPerHour > 0 ? grossPerHour / consumptionPerHour : 0;
  const targets = {
    fishPerHour: fields.targetFishPerHour.value,
    grossPerHour: fields.targetGrossPerHour.value,
    actualConsumptionPerHour: consumptionPerHour,
    targetRtp: fields.targetRtp.value
  };
  const runIdentity = JSON.stringify({
    input: input.snapshotId,
    adapter: input.adapterVersion,
    mechanism: "v3-attempt-loop-0.1.0",
    options: normalizedOptions
  });

  return {
    schema: "buffetfishing-v3-simulation-result",
    resultVersion: "0.1.0",
    runId: `v3run-${stableHash(runIdentity)}`,
    inputSnapshotId: input.snapshotId,
    inputRevision: input.source.workbookRevision,
    adapterVersion: input.adapterVersion,
    mechanismVersion: "v3-attempt-loop-0.1.0",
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
      blockedFieldCount: input.blockedFields.length
    }
  };
}
