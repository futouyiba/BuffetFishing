import { describe, expect, it } from "vitest";
import type { CaughtFish, PlayerState, V7FormalConfigArtifactEnvelope, V7FormalConfigArtifactField, V7FormalConfigArtifactRecord } from "./types";
import { createInitialState, deliverMarketOrder, hookFish, landHookedFish, repairTackle } from "./engine";
import { seedFishingData } from "../data/seedData";
import {
  getV7FormalConfigArtifactEnvelopeFingerprint,
  getV7FormalConfigArtifactFieldFingerprint,
  resolveV7FormalRuntimeMaterialization
} from "../data/v7FormalConfigArtifact";
import type { V7FormalRuntimeConfigResolution } from "../data/v7FormalRuntimeConfig";
import { createV7FormalSessionConfigSnapshot } from "../data/v7FormalRuntimeFieldAdapter";
import { getV7RuntimeView, sampleV7RuntimeWeightKg } from "./v7RuntimeView";
import { settleAdventureFight } from "../game-mode/gameModeEngine";
import { applyV7RuntimeViewToFightLab, createFightLabState, stepFightLab } from "../fight-lab/createLabState";

const fields: V7FormalConfigArtifactField[] = [
  { fieldId: "fish.weight_distribution", activeRevision: "consumer-r1", unit: "kg", value: { weightSegment: 5, distribution: "bounded-triangular", minimumKg: 2, modeKg: 3, maximumKg: 4 } },
  { fieldId: "fight.duration_distribution", activeRevision: "consumer-r1", unit: "seconds", value: { successP50Seconds: 84, successP90Seconds: 100, failureP50Seconds: 30, failureP90Seconds: 40 } },
  { fieldId: "fight.behavior_profile", activeRevision: "consumer-r1", unit: "multiplier", value: { openWater: { burstForceMultiplier: 1.75, nearshoreTurnSeconds: 2.2 }, cover: { burstForceMultiplier: 1.9, structurePressureMultiplier: 1.6 } } },
  { fieldId: "economy.repair_cost", activeRevision: "consumer-r1", unit: "web-gold-per-attempt", value: { byStrategy: { 跑刀: 11, 稳健: 22, 猛攻: 33 } } },
  { fieldId: "economy.session_output", activeRevision: "consumer-r1", unit: "web-gold-per-standard-session", value: { byRoute: { familiar: 100, "open-lure": 200, "cover-attack": 300 } } },
  { fieldId: "economy.reward_budget", activeRevision: "consumer-r1", unit: "web-gold", value: { oneTimeCap: 5, dailyCap: 1, includedInLoop: false } }
];

function artifactEnvelope(): V7FormalConfigArtifactEnvelope {
  return {
    schemaVersion: 1,
    artifactSchema: "buffetfishing-v7-runtime-fields-1",
    artifactId: "consumer-artifact",
    artifactKind: "active-deployment",
    authorityId: "trusted-consumer-config",
    authorityName: "可信消费者配置",
    issuedAt: "2026-07-21T09:00:00.000Z",
    releaseId: "consumer-release",
    releaseFingerprint: "consumer-release-fp",
    deploymentReceiptId: "consumer-receipt",
    deploymentReceiptFingerprint: "consumer-receipt-fp",
    targetManifestRef: "manifest://consumer-v7",
    targetManifestFingerprint: "consumer-manifest-fp",
    configArtifactRef: "config://consumer-r1",
    configRevision: "consumer-r1",
    effectiveVersion: "7.1.0",
    fields: fields.map((field) => structuredClone(field))
  };
}

function materializedState(): PlayerState {
  const artifact = artifactEnvelope();
  const resolution: V7FormalRuntimeConfigResolution = {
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
      audienceAssignmentId: "consumer-assignment",
      targetManifestRef: artifact.targetManifestRef,
      targetManifestFingerprint: artifact.targetManifestFingerprint,
      configArtifactRef: artifact.configArtifactRef,
      configArtifactFingerprint: getV7FormalConfigArtifactEnvelopeFingerprint(artifact),
      configRevision: artifact.configRevision,
      effectiveVersion: artifact.effectiveVersion,
      fieldRevisions: artifact.fields.map((field) => ({ fieldId: field.fieldId, activeRevision: field.activeRevision, adaptedValueFingerprint: getV7FormalConfigArtifactFieldFingerprint(field) }))
    },
    summary: "consumer test"
  };
  const record: V7FormalConfigArtifactRecord = { ...artifact, trust: "verified-server", importedAtDay: 1, importedAt: "2026-07-21T09:01:00.000Z", transportVerifiedAt: "2026-07-21T09:01:00.000Z" };
  const materialization = resolveV7FormalRuntimeMaterialization(resolution, [record]);
  const snapshot = createV7FormalSessionConfigSnapshot(resolution, "2026-07-21T09:02:00.000Z", undefined, materialization);
  const initial = createInitialState(seedFishingData, () => 0);
  return {
    ...initial,
    activeVenueId: 2,
    v7FormalConfigArtifacts: [record],
    activeRouteSession: { id: "consumer-session", venueId: 2, routeId: "open-lure", startedAtDay: 1, startedAt: "2026-07-21T09:02:00.000Z", runtimeConfigSnapshot: snapshot }
  };
}

function caughtFish(state: PlayerState): CaughtFish {
  return {
    id: "consumer-fish",
    speciesName: "消费者测试鱼",
    qualityTier: 1,
    displayQuality: "达标",
    broadcastTier: "none",
    weightKg: 3,
    lengthCm: 60,
    price: 50,
    xp: 1_000,
    cost: 10,
    weatherModifier: 1,
    layerModifier: 1,
    waterLayer: "mid",
    tempPref: "wide",
    caughtAtDay: state.currentDay,
    caughtAt: "2026-07-21T09:03:00.000Z"
  };
}

describe("V7 Session runtime consumer view", () => {
  it("reconstructs only the exact frozen artifact and rejects later tampering", () => {
    const state = materializedState();
    const view = getV7RuntimeView(state);
    expect(view).toMatchObject({ appliedSource: "active-release", configRevision: "consumer-r1", integrityIssue: null });
    expect(sampleV7RuntimeWeightKg(view, 0.25)).toBeCloseTo(2.7071, 4);

    const tampered = structuredClone(state);
    const weight = tampered.v7FormalConfigArtifacts[0].fields.find((field) => field.fieldId === "fish.weight_distribution")!;
    if (weight.fieldId === "fish.weight_distribution") weight.value.modeKg = 3.5;
    expect(getV7RuntimeView(tampered)).toMatchObject({ appliedSource: "seed-candidate", values: null });
  });

  it("uses the frozen triangular weight distribution during W5 hooking", () => {
    const state = materializedState();
    const rolls = [0, 0.25, 0];
    const hooked = hookFish(seedFishingData, state, { concealIdentity: true }, () => rolls.shift() ?? 0);
    expect(hooked.result?.fish.weightKg).toBe(2.71);
  });

  it("applies repair and standard-Session output fields during settlement", () => {
    const state = materializedState();
    const result = settleAdventureFight(seedFishingData, state, {
      fish: caughtFish(state),
      sessionId: state.activeRouteSession!.id,
      sessionStartedAt: state.activeRouteSession!.startedAt,
      runtimeConfigSnapshot: state.activeRouteSession!.runtimeConfigSnapshot,
      venue: 2,
      venueName: "第二淡水水域",
      pointName: "A 迎风浅滩",
      routeId: "open-lure",
      routeLabel: "开阔边缘路亚",
      createdAt: 1,
      resolvedAt: 2,
      outcome: "line-broken",
      primaryCause: "nearshore-slack"
    });
    expect(result.state.sessionEvidence[0]).toMatchObject({
      maintenanceReserve: 22,
      runtimeSessionOutputTarget: 200,
      runtimeConfigConsumerSource: "active-release",
      runtimeConfigConsumerRevision: "consumer-r1"
    });

    const damaged = {
      ...state,
      ownedTackle: { ...state.ownedTackle, [state.activeTackle]: { ...state.ownedTackle[state.activeTackle], durability: 40 } }
    };
    const repaired = repairTackle(seedFishingData, damaged, state.activeTackle);
    expect(damaged.gold - repaired.gold).toBe(11);
    expect(repaired.sessionCostAdjustments[0]).toMatchObject({ sessionId: "consumer-session", amount: 11 });
  });

  it("caps one-time growth and DAILY increments without reducing LOOP value", () => {
    const state = materializedState();
    const landed = landHookedFish(seedFishingData, state, caughtFish(state));
    expect(landed.state.gold - state.gold).toBe(5);

    const marketState: PlayerState = {
      ...state,
      creel: [{ ...caughtFish(state), id: "market-fish", price: 100 }],
      marketTasks: [{ id: "budget-order", day: state.currentDay, kind: "inventory", fishName: "消费者测试鱼", needed: 1, rewardGold: 0, rewardPoints: 20, completed: false, publishedAtDay: state.currentDay }]
    };
    const delivered = deliverMarketOrder(marketState, "budget-order");
    expect(delivered.marketTasks[0].ledger).toMatchObject({ loopGold: 100, dailyGold: 1 });
    expect(delivered.gold - marketState.gold).toBe(101);
  });

  it("feeds duration and behavior fields into FightLab physics tuning", () => {
    const view = getV7RuntimeView(materializedState());
    const formal = createFightLabState();
    const seed = createFightLabState();
    applyV7RuntimeViewToFightLab(formal, view, "w5-cover");
    expect(formal.runtimeConfig).toMatchObject({ appliedSource: "active-release", successDurationTargetSeconds: 84, failureDurationTargetSeconds: 30, burstForceMultiplier: 1.9, structurePressureMultiplier: 1.6 });
    expect(formal.fish.endurance).toBe(2);

    formal.fish.behavior = "burst";
    seed.fish.behavior = "burst";
    stepFightLab(formal, 1 / 120);
    stepFightLab(seed, 1 / 120);
    expect(formal.fish.outputForce).toBeGreaterThan(seed.fish.outputForce);
  });
});
