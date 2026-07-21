import { describe, expect, it } from "vitest";
import { advanceDay, buyTackle, createInitialState, hookFish, isSpotUnlocked, repairTackle } from "../domain/engine";
import { seedFishingData } from "../data/seedData";
import {
  activateVenuePlan,
  addActivity,
  buyEntryTicket,
  claimActivityMilestone,
  evaluateVenueResume,
  getSecondVenueProofStatus,
  getTackleBudgetSnapshot,
  getVenuePlan,
  normalizeAdventureState,
  payVenueEntry,
  resolveW5Presentation,
  resolveW5StrikeFeedback,
  settleAdventureFight,
  updateVenuePlan
} from "./gameModeEngine";

describe("adventure mode economy", () => {
  it("keeps venue tickets separate from per-cast gold costs", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const free = payVenueEntry(initial, 1);
    expect(free.paid).toBe(true);
    expect(free.state.tickets).toBe(initial.tickets);

    const paid = payVenueEntry(initial, 2);
    expect(paid.paid).toBe(true);
    expect(paid.state.tickets).toBe(initial.tickets - 1);
    expect(paid.state.gold).toBe(initial.gold);
  });

  it("uses daily activity as a bounded ticket and growth supplement", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const active = addActivity(initial, 20, "测试出钓");
    const claimed = claimActivityMilestone(active, 20);
    const duplicate = claimActivityMilestone(claimed, 20);
    expect(claimed.tickets).toBe(initial.tickets + 1);
    expect(duplicate.tickets).toBe(claimed.tickets);
  });

  it("allows a limited gold fallback for entry tickets", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const bought = buyEntryTicket(initial);
    expect(bought.tickets).toBe(initial.tickets + 1);
    expect(bought.gold).toBe(initial.gold - 120);
  });

  it("resets the bounded activity track when a new day begins", () => {
    const initial = { ...createInitialState(seedFishingData, () => 0), activityPoints: 72, activityClaims: [20, 50] };
    const next = advanceDay(seedFishingData, initial, () => 0);
    expect(next.activityPoints).toBe(0);
    expect(next.activityClaims).toEqual([]);
  });

  it("keeps the next venue locked until the previous exploration track is complete", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    expect(isSpotUnlocked(initial, 2)).toBe(false);
    const explored = { ...initial, progress: { ...initial.progress, 1: { hours: 20, claimedStage: 4 } } };
    expect(isSpotUnlocked(explored, 2)).toBe(true);
  });

  it("supports buying, equipping, damaging, and repairing a shop tackle set", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const target = seedFishingData.tackle_sets.find((item) => item.weight_segment === 1 && item.strategy === "稳健")!;
    const bought = buyTackle(seedFishingData, initial, target.id);
    expect(bought.ownedTackle[target.id]).toBeDefined();
    expect(bought.activeTackle).toBe(target.id);

    const damaged = {
      ...bought,
      ownedTackle: { ...bought.ownedTackle, [target.id]: { ...bought.ownedTackle[target.id], durability: 42 } }
    };
    const repaired = repairTackle(seedFishingData, damaged, target.id);
    expect(repaired.ownedTackle[target.id].durability).toBe(100);
    expect(repaired.gold).toBeLessThan(damaged.gold);
  });
});

describe("adventure venue context", () => {
  it("migrates legacy saves without treating the weight segment as permanent venue state", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const { activeVenueId: _activeVenueId, venuePlans: _venuePlans, sessionEvidence: _sessionEvidence, ...legacy } = initial;
    const migrated = normalizeAdventureState(legacy as typeof initial);

    expect(migrated.activeVenueId).toBe(initial.activeSpot);
    expect(getVenuePlan(migrated, migrated.activeVenueId)).toMatchObject({
      venueId: migrated.activeVenueId,
      weightSegment: initial.activeSpot,
      pointId: "reeds"
    });
    expect(migrated.sessionEvidence).toEqual([]);
  });

  it("restores an independent point, map, strategy, and weight segment for each venue", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const venueOne = updateVenuePlan(initial, 1, {
      pointId: "ridge",
      mapMode: "substrate",
      strategy: "稳健",
      routeId: "familiar",
      weightSegment: 1
    });
    const venueTwoSaved = updateVenuePlan(venueOne, 2, {
      pointId: "dropoff",
      mapMode: "temperature",
      strategy: "猛攻",
      routeId: "cover-attack",
      weightSegment: 2
    });
    const venueTwo = activateVenuePlan(venueTwoSaved, 2, "阴");

    expect(venueTwo.activeVenueId).toBe(2);
    expect(venueTwo.activeSpot).toBe(2);
    expect(venueTwo.activeStrategy).toBe("猛攻");
    expect(getVenuePlan(venueTwo, 2)).toMatchObject({ pointId: "dropoff", mapMode: "temperature", routeId: "cover-attack" });

    const restored = activateVenuePlan(venueTwo, 1, "晴");
    expect(restored.activeVenueId).toBe(1);
    expect(restored.activeSpot).toBe(1);
    expect(restored.activeStrategy).toBe("稳健");
    expect(getVenuePlan(restored, 1)).toMatchObject({ pointId: "ridge", mapMode: "substrate", routeId: "familiar" });
  });

  it("distinguishes a reusable plan from changed evidence and a recovery blocker", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const saved = updateVenuePlan(initial, 1, {
      ecologyRevision: "E2-R4",
      ecologyPhase: "晴后升温",
      evidenceSummary: "浅水与草线样本",
      nextAction: "复核芦苇湾"
    });
    const plan = getVenuePlan(saved, 1);

    expect(evaluateVenueResume(plan, {
      ecologyRevision: "E2-R4",
      ecologyPhase: "晴后升温",
      currentDay: 1
    })).toMatchObject({ status: "ready", action: "continue" });

    expect(evaluateVenueResume(plan, {
      ecologyRevision: "E2-R5",
      ecologyPhase: "低压转阴",
      currentDay: 2
    })).toMatchObject({
      status: "changed",
      action: "adjust",
      changedSince: expect.arrayContaining([
        "生态依据由 E2-R4 更新为 E2-R5",
        "生态阶段由「晴后升温」变为「低压转阴」"
      ])
    });

    expect(evaluateVenueResume(plan, {
      ecologyRevision: "E2-R4",
      ecologyPhase: "晴后升温",
      currentDay: 1,
      blockedReason: "体力不足，无法形成一次有效尝试"
    })).toMatchObject({ status: "blocked", action: "recover", label: "先恢复资源" });
  });

  it("shows purchase price, remaining resources, BRP and OR from the same runtime costs", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const candidate = seedFishingData.tackle_sets.find((item) => item.weight_segment === 1 && item.strategy === "稳健")!;
    const budget = getTackleBudgetSnapshot(seedFishingData, initial, candidate);

    expect(budget.purchasePrice).toBeGreaterThan(0);
    expect(budget.remainingGold).toBe(initial.gold - budget.purchasePrice);
    expect(budget.operatingReserve).toBeGreaterThan(budget.baselineRecoveryPack);
    expect(budget.estimatedAttemptsAfterPurchase).toBeGreaterThan(0);
    expect(budget.meetsBrp).toBe(true);
    expect(budget.meetsOr).toBe(true);

    const owned = buyTackle(seedFishingData, initial, candidate.id);
    expect(getTackleBudgetSnapshot(seedFishingData, owned, candidate).purchasePrice).toBe(0);
  });

  it("writes a landed result into the creel, venue plan, and career evidence atomically", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const hooked = hookFish(seedFishingData, initial, { pointName: "芦苇湾" }, () => 0);
    const result = settleAdventureFight(seedFishingData, hooked.state, {
      fish: hooked.result!.fish,
      venue: 1,
      venueName: "苇岸浅湾",
      pointName: "芦苇湾",
      routeId: "familiar",
      routeLabel: "稳健",
      ecologyRevision: "E2-R4",
      ecologyPhase: "晴后升温窗",
      tackleId: hooked.state.activeTackle,
      riskProfile: "foundation",
      createdAt: 1,
      resolvedAt: 2,
      outcome: "landed",
      summary: { elapsedSeconds: 18.4, primaryRisk: "nearshore-slack", remainingFishStaminaPercent: 0, frictionWearPercent: 0 }
    });

    expect(result.state.creel).toHaveLength(1);
    expect(result.state.creel[0].captureContext).toMatchObject({ venueName: "苇岸浅湾", pointName: "芦苇湾", ecologyRevision: "E2-R4" });
    expect(result.state.sessionEvidence[0]).toMatchObject({ outcome: "landed", speciesName: hooked.result!.fish.speciesName, pointName: "芦苇湾" });
    expect(result.state.creel[0].captureContext?.evidenceRecordId).toBe(result.state.sessionEvidence[0].id);
    expect(getVenuePlan(result.state, 1).evidenceSummary).toContain("已上岸");
    expect(result.settlement.kind).toBe("success");
  });

  it("preserves a W5 failure as a distinct cause chain without adding a fish", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const hooked = hookFish(seedFishingData, initial, { pointName: "B 沉木湾边缘" }, () => 0);
    const result = settleAdventureFight(seedFishingData, hooked.state, {
      fish: hooked.result!.fish,
      venue: 2,
      venueName: "旧桥水库",
      pointName: "B 沉木湾边缘",
      routeId: "cover-attack",
      routeLabel: "遮蔽物猛攻",
      ecologyRevision: "W5-R1",
      ecologyPhase: "风后结构窗",
      tackleId: hooked.state.activeTackle,
      riskProfile: "w5-cover",
      createdAt: 1,
      resolvedAt: 2,
      outcome: "line-broken",
      primaryCause: "structure-friction",
      summary: { elapsedSeconds: 8.2, primaryRisk: "structure-friction", remainingFishStaminaPercent: 76, frictionWearPercent: 100 }
    });

    expect(result.state.creel).toHaveLength(0);
    expect(result.state.sessionEvidence[0]).toMatchObject({ outcome: "failed", failureType: "钻障断线", primaryCause: expect.stringContaining("结构") });
    expect(getVenuePlan(result.state, 2).evidenceSummary).toContain("钻障断线");
    expect(result.settlement).toMatchObject({ kind: "failure", title: "钻障断线", eventRetained: true });
  });

  it("only credits a W5 structure escape when the fight summary actually recorded one", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const hooked = hookFish(seedFishingData, initial, { pointName: "B 沉木湾边缘" }, () => 0);
    const common = {
      fish: hooked.result!.fish,
      venue: 2,
      venueName: "第二淡水水域",
      pointName: "B 沉木湾边缘",
      routeId: "cover-attack" as const,
      routeLabel: "遮蔽物猛攻",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: hooked.state.activeTackle,
      riskProfile: "w5-cover" as const,
      createdAt: 1,
      resolvedAt: 2,
      outcome: "landed" as const
    };
    const escaped = settleAdventureFight(seedFishingData, hooked.state, {
      ...common,
      summary: { elapsedSeconds: 16, primaryRisk: "recover-window", remainingFishStaminaPercent: 8, frictionWearPercent: 12, structureEscapes: 1 }
    });
    const unproven = settleAdventureFight(seedFishingData, hooked.state, {
      ...common,
      summary: { elapsedSeconds: 16, primaryRisk: "steady", remainingFishStaminaPercent: 8, frictionWearPercent: 0, structureEscapes: 0 }
    });

    expect(escaped.settlement.primaryContribution).toContain("离障恢复");
    expect(escaped.state.creel[0].captureContext?.behaviorProofs).toContain("structure-escape");
    expect(unproven.settlement.primaryContribution).toContain("没有形成明确离障恢复证据");
    expect(unproven.state.creel[0].captureContext?.behaviorProofs).toEqual([]);
  });

  it("only credits a stable W5 nearshore follow after the measured response threshold", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const hooked = hookFish(seedFishingData, initial, { pointName: "A 迎风入湾口" }, () => 0);
    const common = {
      fish: hooked.result!.fish,
      venue: 2,
      venueName: "第二淡水水域",
      pointName: "A 迎风入湾口",
      routeId: "open-lure" as const,
      routeLabel: "开阔区拟饵",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: hooked.state.activeTackle,
      riskProfile: "w5-open" as const,
      createdAt: 1,
      resolvedAt: 2,
      outcome: "landed" as const
    };
    const followed = settleAdventureFight(seedFishingData, hooked.state, {
      ...common,
      summary: { elapsedSeconds: 16, primaryRisk: "nearshore-slack", remainingFishStaminaPercent: 0, frictionWearPercent: 0, nearshoreTurnTriggered: true, nearshoreResponseSeconds: 0.42 }
    });
    const passive = settleAdventureFight(seedFishingData, hooked.state, {
      ...common,
      summary: { elapsedSeconds: 16, primaryRisk: "nearshore-slack", remainingFishStaminaPercent: 0, frictionWearPercent: 0, nearshoreTurnTriggered: true, nearshoreResponseSeconds: 0 }
    });

    expect(followed.settlement.primaryContribution).toContain("及时跟随");
    expect(followed.settlement.title).toContain("W5 普通目标候选");
    expect(followed.settlement.operationAdvice).toContain("默认保护");
    expect(followed.state.creel[0].captureContext).toMatchObject({
      contentRole: "w5-standard-candidate",
      behaviorProofs: ["nearshore-follow"]
    });
    expect(followed.state.sessionEvidence[0]).toMatchObject({
      contentRole: "w5-standard-candidate",
      behaviorProofs: ["nearshore-follow"],
      sessionLoopValue: hooked.result!.fish.price,
      sessionCost: hooked.result!.fish.cost,
      sessionNetLoop: hooked.result!.fish.price - hooked.result!.fish.cost,
      oneTimeRewardGold: 0
    });
    expect(passive.settlement.primaryContribution).toContain("尚未形成稳定能力证据");
    expect(passive.state.creel[0].captureContext?.behaviorProofs).toEqual([]);
  });

  it("turns a W5 follow into an effective bite only after one readable presentation adjustment", () => {
    const first = resolveW5Presentation("open-lure", "windward-inlet", false);
    const adjusted = resolveW5Presentation("open-lure", "windward-inlet", true);

    expect(first).toMatchObject({ resolution: "refused", nextAction: expect.stringContaining("只改回收节奏") });
    expect(adjusted).toMatchObject({ resolution: "effective-bite", evidence: expect.stringContaining("单独调整") });
  });

  it("keeps cover attack tied to the timber edge instead of making it a global upgrade", () => {
    expect(resolveW5Presentation("cover-attack", "windward-inlet", true).resolution).toBe("refused");
    expect(resolveW5Presentation("cover-attack", "timber-edge", false)).toMatchObject({
      resolution: "effective-bite",
      nextAction: expect.stringContaining("沉木")
    });
  });

  it("grades the W5 candidate strike window continuously into firm, normal, and shallow feedback", () => {
    expect(resolveW5StrikeFeedback(450)).toMatchObject({ quality: "firm", slackGraceMultiplier: 1.18 });
    expect(resolveW5StrikeFeedback(451)).toMatchObject({ quality: "normal", slackGraceMultiplier: 1 });
    expect(resolveW5StrikeFeedback(950)).toMatchObject({ quality: "normal", slackGraceMultiplier: 1 });
    expect(resolveW5StrikeFeedback(951)).toMatchObject({ quality: "shallow", slackGraceMultiplier: 0.82 });
    expect(resolveW5StrikeFeedback(120)).toMatchObject({ quality: "firm", slackGraceMultiplier: 1.18 });
    expect(resolveW5StrikeFeedback(700)).toMatchObject({ quality: "normal", slackGraceMultiplier: 1 });
    expect(resolveW5StrikeFeedback(1_200)).toMatchObject({ quality: "shallow", slackGraceMultiplier: 0.82 });
  });

  it("keeps MP and RP collecting after a single W5 result", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const state = {
      ...initial,
      sessionEvidence: [{
        id: "w5-one",
        outcome: "landed" as const,
        venueId: 2,
        venueName: "第二淡水水域",
        pointName: "A 迎风浅滩",
        routeId: "open-lure" as const,
        routeLabel: "开阔边缘路亚",
        ecologyRevision: "S2-P1-R1",
        ecologyPhase: "迎风搜索窗",
        tackleId: initial.activeTackle,
        speciesName: "候选普通鱼",
        behaviorProofs: ["nearshore-follow" as const],
        primaryContribution: "近岸及时跟随",
        contributionFactors: ["行为证明"],
        nextAction: "继续建立对照",
        createdAtDay: 1,
        createdAt: "2026-07-20T01:00:00.000Z"
      }]
    };
    const proof = getSecondVenueProofStatus(state);

    expect(proof.migration).toMatchObject({ stage: "collecting", hasContrast: false, hasRevisionOrRegionCorrection: false });
    expect(proof.route).toMatchObject({ stage: "collecting", routeId: "open-lure", standardSession: true, repeatableResult: false, recoveryAfterFailure: false, playerExplanation: "unverified" });
  });

  it("forms runtime MP and RP candidates from contrast, correction, repetition, and recovery evidence", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const evidenceBase = {
      venueId: 2,
      venueName: "第二淡水水域",
      routeId: "open-lure" as const,
      routeLabel: "开阔边缘路亚",
      tackleId: initial.activeTackle,
      primaryContribution: "记录真实原因链",
      contributionFactors: ["区域对照"],
      nextAction: "继续验证",
      createdAtDay: 1
    };
    const state = {
      ...initial,
      sessionEvidence: [
        { ...evidenceBase, id: "w5-landed-2", outcome: "landed" as const, pointName: "B 沉木外缘", ecologyRevision: "S2-P2-R2", ecologyPhase: "结构退水窗", speciesName: "候选普通鱼", behaviorProofs: ["nearshore-follow" as const], sessionLoopValue: 130, sessionCost: 20, sessionNetLoop: 110, oneTimeRewardGold: 0, createdAt: "2026-07-20T03:00:00.000Z" },
        { ...evidenceBase, id: "w5-landed-1", outcome: "landed" as const, pointName: "B 沉木外缘", ecologyRevision: "S2-P2-R2", ecologyPhase: "结构退水窗", speciesName: "候选普通鱼", behaviorProofs: ["nearshore-follow" as const], sessionLoopValue: 115, sessionCost: 20, sessionNetLoop: 95, oneTimeRewardGold: 0, createdAt: "2026-07-20T02:00:00.000Z" },
        { ...evidenceBase, id: "w5-failed", outcome: "failed" as const, pointName: "A 迎风浅滩", ecologyRevision: "S2-P1-R1", ecologyPhase: "迎风搜索窗", failureType: "连续空竿", sessionLoopValue: 0, sessionCost: 20, sessionNetLoop: -20, oneTimeRewardGold: 0, createdAt: "2026-07-20T01:00:00.000Z" }
      ]
    };
    const proof = getSecondVenueProofStatus(state);

    expect(proof.migration).toMatchObject({ stage: "runtime-candidate", hasContrast: true, hasRevisionOrRegionCorrection: true });
    expect(proof.migration.evidenceTypes).toEqual(expect.arrayContaining(["鱼获样本", "搏鱼行为", "失败原因链", "生态变化"]));
    expect(proof.route).toMatchObject({ stage: "runtime-candidate", routeId: "open-lure", landedCount: 2, failedCount: 1, standardSession: true, repeatableResult: true, recoveryAfterFailure: true, playerExplanation: "unverified" });
  });
});
