import { describe, expect, it } from "vitest";
import type { V7StudyStopConditionId } from "../domain/types";
import { advanceDay, buyTackle, createInitialState, hookFish, isSpotUnlocked, repairTackle } from "../domain/engine";
import { seedFishingData } from "../data/seedData";
import {
  activateVenuePlan,
  addActivity,
  buyEntryTicket,
  claimActivityMilestone,
  chooseInitialLoopDirection,
  evaluateVenueResume,
  executeInitialLoopAction,
  getInitialLoopActionOptions,
  getInitialLoopAdjudicationEnvelopeFingerprint,
  getLatestProofSubmission,
  getInitialLoopAuditStatus,
  getProofSubmissionEligibility,
  getProofSubmissionFingerprint,
  getSecondVenueProofStatus,
  getRouteSessionLedgers,
  getRecoveryEvidenceChains,
  getTackleBudgetSnapshot,
  getV7ContentAuditStatus,
  getV7IndependentStudyStatus,
  getV7PlayerStudyAggregateEnvelopeFingerprint,
  getV7PlayerStudyEligibility,
  getV7PlayerStudySubmissionFingerprint,
  getVenuePlan,
  getW5RecoveryDecisionContext,
  normalizeAdventureState,
  importInitialLoopAdjudication,
  importV7PlayerStudyAggregateResult,
  payVenueEntry,
  replenishW5Lure,
  recordTacklePlanReturn,
  recordW5RecoveryDecision,
  requestProofReview,
  resolveW5Presentation,
  resolveW5StrikeFeedback,
  saveMigrationComparison,
  saveRouteReflection,
  serializeV7PlayerStudySubmission,
  startRuntimeBoundRouteSession,
  submitProofForExternalReview,
  submitV7PlayerStudyPackage,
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
    const { activeVenueId: _activeVenueId, venuePlans: _venuePlans, sessionEvidence: _sessionEvidence, migrationComparisons: _migrationComparisons, routeReflections: _routeReflections, proofSubmissions: _proofSubmissions, initialLoopDirectionChoices: _initialLoopDirectionChoices, initialLoopActionReceipts: _initialLoopActionReceipts, tacklePlanReturnRecords: _tacklePlanReturnRecords, initialLoopAdjudications: _initialLoopAdjudications, v7PlayerStudySubmissions: _v7PlayerStudySubmissions, v7PlayerStudyAggregateResults: _v7PlayerStudyAggregateResults, v7FormalContentAdjudications: _v7FormalContentAdjudications, v7FormalCalibrationSelections: _v7FormalCalibrationSelections, v7FormalCalibrationEvidence: _v7FormalCalibrationEvidence, v7FormalCalibrationReviews: _v7FormalCalibrationReviews, v7FormalConfigReleases: _v7FormalConfigReleases, v7FormalDeploymentReceipts: _v7FormalDeploymentReceipts, v7FormalAudienceAssignments: _v7FormalAudienceAssignments, ...legacy } = initial;
    const migrated = normalizeAdventureState(legacy as typeof initial);

    expect(migrated.activeVenueId).toBe(initial.activeSpot);
    expect(getVenuePlan(migrated, migrated.activeVenueId)).toMatchObject({
      venueId: migrated.activeVenueId,
      weightSegment: initial.activeSpot,
      pointId: "reeds"
    });
    expect(migrated.sessionEvidence).toEqual([]);
    expect(migrated.migrationComparisons).toEqual([]);
    expect(migrated.routeReflections).toEqual([]);
    expect(migrated.proofSubmissions).toEqual([]);
    expect(migrated.initialLoopDirectionChoices).toEqual([]);
    expect(migrated.initialLoopActionReceipts).toEqual([]);
    expect(migrated.tacklePlanReturnRecords).toEqual([]);
    expect(migrated.v7PlayerStudySubmissions).toEqual([]);
    expect(migrated.v7PlayerStudyAggregateResults).toEqual([]);
    expect(migrated.v7FormalContentAdjudications).toEqual([]);
    expect(migrated.v7FormalCalibrationSelections).toEqual([]);
    expect(migrated.v7FormalCalibrationEvidence).toEqual([]);
    expect(migrated.v7FormalCalibrationReviews).toEqual([]);
    expect(migrated.v7FormalConfigReleases).toEqual([]);
    expect(migrated.v7FormalDeploymentReceipts).toEqual([]);
    expect(migrated.v7FormalAudienceAssignments).toEqual([]);
    expect(migrated.initialLoopAdjudications).toEqual([]);
  });

  it("keeps route Session batches distinct across re-entry and route changes", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const first = startRuntimeBoundRouteSession(seedFishingData, initial, 2, "open-lure", true);
    const resumed = startRuntimeBoundRouteSession(seedFishingData, first, 2, "open-lure");
    const switched = startRuntimeBoundRouteSession(seedFishingData, resumed, 2, "cover-attack");

    expect(resumed.activeRouteSession?.id).toBe(first.activeRouteSession?.id);
    expect(switched.activeRouteSession?.id).not.toBe(first.activeRouteSession?.id);
    expect(switched.activeRouteSession).toMatchObject({ venueId: 2, routeId: "cover-attack", startedAtDay: initial.currentDay });
    expect(first.activeRouteSession?.runtimeConfigSnapshot).toMatchObject({
      source: "seed-candidate",
      configRevision: "runtime-seed-adapter-v2",
      readAuthorization: "active-target-denied"
    });
    expect(first.activeRouteSession?.runtimeConfigSnapshot.fieldReads).toHaveLength(6);
    expect(resumed.activeRouteSession?.runtimeConfigSnapshot.snapshotFingerprint).toBe(first.activeRouteSession?.runtimeConfigSnapshot.snapshotFingerprint);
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

    const returned = recordTacklePlanReturn(owned, {
      tackleId: candidate.id,
      tackleName: candidate.rod,
      purchasedNew: true,
      spent: budget.purchasePrice,
      remainingGold: budget.remainingGold,
      baselineRecoveryPack: budget.baselineRecoveryPack,
      operatingReserve: budget.operatingReserve,
      venueId: 2,
      pointId: "windward-inlet",
      routeId: "open-lure"
    });
    expect(returned.tacklePlanReturnRecords[0]).toMatchObject({
      tackleId: candidate.id,
      venueId: 2,
      pointId: "windward-inlet",
      routeId: "open-lure",
      state: "choice-ready"
    });
    expect(returned.gold).toBe(owned.gold);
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

  it("uses one teaching protection before a structure failure causes a real lure loss", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const hooked = hookFish(seedFishingData, initial, { pointName: "B 沉木湾边缘" }, () => 0);
    const failure = {
      fish: hooked.result!.fish,
      venue: 2,
      venueName: "第二淡水水域",
      pointName: "B 沉木湾边缘",
      routeId: "cover-attack" as const,
      routeLabel: "遮蔽物猛攻",
      lureId: "w5-cover-candidate" as const,
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "结构窗",
      tackleId: hooked.state.activeTackle,
      riskProfile: "w5-cover" as const,
      createdAt: 1,
      resolvedAt: 2,
      outcome: "line-broken" as const,
      primaryCause: "structure-friction" as const,
      summary: { elapsedSeconds: 8, primaryRisk: "structure-friction" as const, remainingFishStaminaPercent: 70, frictionWearPercent: 100 }
    };
    const protectedLoss = settleAdventureFight(seedFishingData, hooked.state, failure);
    const actualLoss = settleAdventureFight(seedFishingData, protectedLoss.state, { ...failure, resolvedAt: 3 });

    expect(protectedLoss.state.w5LureTeachingProtectionUsed).toBe(true);
    expect(protectedLoss.state.w5LureInventory["w5-cover-candidate"].quantity).toBe(2);
    expect(protectedLoss.state.sessionEvidence[0].lureLossCost).toBe(0);
    expect(actualLoss.state.w5LureInventory["w5-cover-candidate"].quantity).toBe(1);
    expect(actualLoss.state.sessionEvidence[0].lureLossCost).toBe(16);
    expect(actualLoss.state.sessionEvidence[0].sessionCost).toBe(hooked.result!.fish.cost + 16);
  });

  it("replenishes candidate lures as a real low-cost inventory transaction", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const next = replenishW5Lure(initial, "w5-cover-candidate");

    expect(next.w5LureInventory["w5-cover-candidate"].quantity).toBe(4);
    expect(next.gold).toBe(initial.gold - 32);
  });

  it("offers four explicit recovery directions and recommends lowering risk after a cover loss", () => {
    const initial = startRuntimeBoundRouteSession(seedFishingData, normalizeAdventureState(createInitialState(seedFishingData, () => 0)), 2, "cover-attack", true);
    const hooked = hookFish(seedFishingData, initial, { pointName: "B 沉木湾边缘" }, () => 0);
    const result = settleAdventureFight(seedFishingData, hooked.state, {
      fish: hooked.result!.fish,
      sessionId: initial.activeRouteSession!.id,
      sessionStartedAt: initial.activeRouteSession!.startedAt,
      runtimeConfigSnapshot: initial.activeRouteSession!.runtimeConfigSnapshot,
      venue: 2,
      venueName: "第二淡水水域",
      pointName: "B 沉木湾边缘",
      routeId: "cover-attack",
      routeLabel: "遮蔽物猛攻",
      lureId: "w5-cover-candidate",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "结构窗",
      tackleId: hooked.state.activeTackle,
      riskProfile: "w5-cover",
      createdAt: 1,
      resolvedAt: 2,
      outcome: "line-broken",
      primaryCause: "structure-friction",
      summary: { elapsedSeconds: 8, primaryRisk: "structure-friction", remainingFishStaminaPercent: 70, frictionWearPercent: 100 }
    });

    expect(result.settlement.recovery).toMatchObject({ recommendedAction: "lower-risk", belowBrp: false, currentLureQuantity: 2 });
    expect(result.state.sessionEvidence[0].runtimeConfigSnapshot).toEqual(initial.activeRouteSession!.runtimeConfigSnapshot);
    expect(result.settlement.recovery?.options.map((option) => option.action)).toEqual(["continue", "lower-risk", "switch-route", "return-old-venue"]);
    const chosen = recordW5RecoveryDecision(seedFishingData, result.state, result.settlement.recovery!, "lower-risk");
    expect(chosen.recoveryDecisions[0]).toMatchObject({ action: "lower-risk", recommendedAction: "lower-risk", targetVenueId: 2, targetRouteId: "open-lure" });
    expect(getVenuePlan(chosen, 2)).toMatchObject({ pointId: "windward-inlet", routeId: "open-lure", strategy: "稳健" });
    expect(chosen.activeRouteSession).toMatchObject({ venueId: 2, routeId: "open-lure" });
  });

  it("prioritizes the old-venue recovery route below BRP without adding rewards or payment prompts", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const state = {
      ...initial,
      gold: 0,
      sessionEvidence: [{
        id: "low-brp-failure",
        outcome: "failed" as const,
        venueId: 2,
        venueName: "第二淡水水域",
        pointName: "A 迎风浅滩",
        routeId: "open-lure" as const,
        routeLabel: "开阔边缘路亚",
        ecologyRevision: "S2-P1-R1",
        ecologyPhase: "迎风搜索窗",
        tackleId: initial.activeTackle,
        failureType: "断线",
        primaryCause: "高张力持续超过钓线安全范围",
        primaryContribution: "高张力",
        contributionFactors: ["真实失败"],
        nextAction: "恢复后再试",
        createdAtDay: 1,
        createdAt: "2026-07-20T01:00:00.000Z"
      }]
    };
    const context = getW5RecoveryDecisionContext(seedFishingData, state, "low-brp-failure")!;
    const chosen = recordW5RecoveryDecision(seedFishingData, state, context, "return-old-venue");

    expect(context).toMatchObject({ belowBrp: true, recommendedAction: "return-old-venue" });
    expect(context.recommendationReason).toContain("不显示商品推荐");
    expect(chosen.activeRouteSession).toBeUndefined();
    expect(chosen.gold).toBe(0);
    expect(chosen.activityPoints).toBe(state.activityPoints);
    expect(getVenuePlan(chosen, 2).nextAction).toContain("苇岸浅湾");
  });

  it("disables exhausted lure routes while keeping the familiar recovery route available", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const state = {
      ...initial,
      w5LureInventory: {
        ...initial.w5LureInventory,
        "w5-open-candidate": { ...initial.w5LureInventory["w5-open-candidate"], quantity: 0 },
        "w5-cover-candidate": { ...initial.w5LureInventory["w5-cover-candidate"], quantity: 0 }
      },
      sessionEvidence: [{
        id: "exhausted-lure-failure",
        outcome: "failed" as const,
        venueId: 2,
        venueName: "第二淡水水域",
        pointName: "B 沉木湾边缘",
        routeId: "cover-attack" as const,
        routeLabel: "遮蔽物猛攻",
        ecologyRevision: "S2-P1-R1",
        ecologyPhase: "结构窗",
        tackleId: initial.activeTackle,
        failureType: "钻障断线",
        primaryCause: "结构摩擦",
        primaryContribution: "结构摩擦",
        contributionFactors: ["真实失败"],
        nextAction: "选择恢复路线",
        lureLossCost: 16,
        createdAtDay: 1,
        createdAt: "2026-07-20T01:00:00.000Z"
      }]
    };
    const context = getW5RecoveryDecisionContext(seedFishingData, state, "exhausted-lure-failure")!;

    expect(context.recommendedAction).toBe("switch-route");
    expect(context.options.find((option) => option.action === "continue")).toMatchObject({ available: false, unavailableReason: "当前路线拟饵已用尽" });
    expect(context.options.find((option) => option.action === "lower-risk")).toMatchObject({ available: false, unavailableReason: "通用拟饵已用尽" });
    expect(context.options.find((option) => option.action === "switch-route")).toMatchObject({ available: true, recommended: true });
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
      oneTimeRewardGold: 40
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
    expect(proof.route).toMatchObject({ stage: "collecting", routeId: "open-lure", standardSession: false, repeatableResult: false, recoveryAfterFailure: false, playerExplanation: "unverified" });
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
      recoveryDecisions: [{
        id: "recovery-choice",
        sourceEvidenceId: "w5-failed",
        fromVenueId: 2,
        fromRouteId: "open-lure" as const,
        action: "continue" as const,
        recommendedAction: "continue" as const,
        targetVenueId: 2,
        targetRouteId: "open-lure" as const,
        reason: "当前路线仍可低成本继续",
        gold: initial.gold,
        baselineRecoveryPack: 62,
        operatingReserve: 84,
        currentLureQuantity: 2,
        maintenanceReserve: 0,
        actualRepairPaid: 0,
        createdAtDay: 1,
        createdAt: "2026-07-20T01:30:00.000Z"
      }],
      sessionEvidence: [
        { ...evidenceBase, id: "w5-landed-2", outcome: "landed" as const, pointName: "B 沉木外缘", ecologyRevision: "S2-P2-R2", ecologyPhase: "结构退水窗", speciesName: "候选普通鱼", behaviorProofs: ["nearshore-follow" as const], sessionLoopValue: 130, sessionCost: 20, sessionNetLoop: 110, oneTimeRewardGold: 0, createdAt: "2026-07-20T03:00:00.000Z" },
        { ...evidenceBase, id: "w5-landed-1", outcome: "landed" as const, pointName: "B 沉木外缘", ecologyRevision: "S2-P2-R2", ecologyPhase: "结构退水窗", speciesName: "候选普通鱼", behaviorProofs: ["nearshore-follow" as const], sessionLoopValue: 115, sessionCost: 20, sessionNetLoop: 95, oneTimeRewardGold: 0, createdAt: "2026-07-20T02:00:00.000Z" },
        { ...evidenceBase, id: "w5-failed", outcome: "failed" as const, pointName: "A 迎风浅滩", ecologyRevision: "S2-P1-R1", ecologyPhase: "迎风搜索窗", failureType: "连续空竿", sessionLoopValue: 0, sessionCost: 20, sessionNetLoop: -20, oneTimeRewardGold: 0, createdAt: "2026-07-20T01:00:00.000Z" }
      ]
    };
    const inferredOnly = getSecondVenueProofStatus(state);
    expect(inferredOnly.migration).toMatchObject({ stage: "collecting", hasContrast: false, hasRevisionOrRegionCorrection: false });

    const compared = saveMigrationComparison(state, {
      baselineEvidenceId: "w5-failed",
      resultEvidenceId: "w5-landed-1",
      target: "在新 phase 找回普通目标",
      oldHypothesis: "迎风浅滩仍会延续旧窗口",
      mainVariable: "region",
      adjustment: "只把区域调整到沉木外缘",
      resultInterpretation: "新区域恢复普通结果，旧热点不能直接沿用"
    });
    const proof = getSecondVenueProofStatus(compared);
    const ledger = getRouteSessionLedgers(compared)[0];

    expect(proof.migration).toMatchObject({ stage: "runtime-candidate", hasContrast: true, hasRevisionOrRegionCorrection: true });
    expect(proof.migration.evidenceTypes).toEqual(expect.arrayContaining(["鱼获样本", "搏鱼行为", "失败原因链", "生态变化"]));
    expect(proof.route).toMatchObject({ stage: "runtime-candidate", routeId: "open-lure", landedCount: 2, failedCount: 1, standardSession: true, repeatableResult: true, recoveryDecisionRecorded: true, recoveryAfterFailure: true, recoveryStage: "recovered", playerExplanation: "unverified" });
    expect(ledger).toMatchObject({ durationMinutes: 120, attemptCount: 3, landedCount: 2, failedCount: 1, loopValue: 245, totalCost: 60, netLoop: 185, oneTimeRewardGold: 0, isStandard: true });

    const reflected = saveRouteReflection(compared, {
      routeId: "open-lure",
      benefit: "覆盖开阔边缘并获得稳定普通结果",
      risk: "phase 变化后旧浅滩会产生搜索空窗",
      suitableTarget: "适合普通目标与路线恢复，不适合贴障纪录",
      nextDirection: "continue"
    });
    expect(getSecondVenueProofStatus(reflected).route).toMatchObject({ stage: "self-explained", playerExplanation: "self-recorded" });
    expect(reflected.gold).toBe(compared.gold);
    expect(reflected.activityPoints).toBe(compared.activityPoints);
  });

  it("does not infer RP recovery from a failure followed by an unrelated landing", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const common = {
      venueId: 2,
      venueName: "第二淡水水域",
      routeId: "open-lure" as const,
      routeLabel: "开阔边缘路亚",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: initial.activeTackle,
      primaryContribution: "真实原因链",
      contributionFactors: ["Session 样本"],
      nextAction: "继续验证",
      createdAtDay: 1,
      sessionLoopValue: 100,
      sessionCost: 20,
      oneTimeRewardGold: 0
    };
    const state = {
      ...initial,
      sessionEvidence: [
        { ...common, id: "unrelated-landed", outcome: "landed" as const, pointName: "A 迎风浅滩", createdAt: "2026-07-20T02:00:00.000Z" },
        { ...common, id: "unrelated-failed", outcome: "failed" as const, pointName: "B 沉木外缘", failureType: "钻障断线", sessionLoopValue: 0, sessionNetLoop: -20, createdAt: "2026-07-20T01:00:00.000Z" }
      ]
    };

    expect(getSecondVenueProofStatus(state).route).toMatchObject({ recoveryDecisionRecorded: false, recoveryAfterFailure: false, recoveryStage: "missing" });
  });

  it("links a cross-venue recovery result and a later return to the original target", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const base = {
      venueName: "第二淡水水域",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: initial.activeTackle,
      primaryContribution: "恢复链样本",
      contributionFactors: ["显式恢复"],
      nextAction: "继续验证",
      createdAtDay: 1,
      oneTimeRewardGold: 0
    };
    const state = {
      ...initial,
      recoveryDecisions: [{
        id: "return-choice",
        sourceEvidenceId: "return-source",
        fromVenueId: 2,
        fromRouteId: "cover-attack" as const,
        action: "return-old-venue" as const,
        recommendedAction: "return-old-venue" as const,
        targetVenueId: 1,
        targetRouteId: "familiar" as const,
        reason: "低于 BRP，回旧场恢复",
        gold: 20,
        baselineRecoveryPack: 62,
        operatingReserve: 114,
        currentLureQuantity: 0,
        maintenanceReserve: 4,
        actualRepairPaid: 0,
        createdAtDay: 1,
        createdAt: "2026-07-20T01:10:00.000Z"
      }],
      sessionEvidence: [
        { ...base, id: "return-target", outcome: "failed" as const, venueId: 2, pointName: "B 沉木外缘", routeId: "cover-attack" as const, routeLabel: "遮蔽物猛攻", failureType: "复投样本", sessionLoopValue: 0, sessionCost: 10, createdAt: "2026-07-20T01:40:00.000Z" },
        { ...base, id: "return-recovery", outcome: "landed" as const, venueId: 1, venueName: "苇岸浅湾", pointName: "芦苇湾", routeId: "familiar" as const, routeLabel: "熟悉鱼经营", speciesName: "普通恢复鱼", sessionLoopValue: 80, sessionCost: 15, sessionNetLoop: 65, createdAt: "2026-07-20T01:25:00.000Z" },
        { ...base, id: "return-source", outcome: "failed" as const, venueId: 2, pointName: "B 沉木外缘", routeId: "cover-attack" as const, routeLabel: "遮蔽物猛攻", failureType: "钻障断线", sessionLoopValue: 0, sessionCost: 20, createdAt: "2026-07-20T01:00:00.000Z" }
      ]
    };
    const chain = getRecoveryEvidenceChains(state)[0];

    expect(chain).toMatchObject({ stage: "returned", recoveryNetLoop: 65 });
    expect(chain.recoveryEvidence?.id).toBe("return-recovery");
    expect(chain.returnEvidence?.id).toBe("return-target");
    expect(chain.summary).toContain("返回遮蔽物猛攻");

    const withNewerIncompleteChoice = {
      ...state,
      recoveryDecisions: [{
        ...state.recoveryDecisions[0],
        id: "newer-choice",
        sourceEvidenceId: "return-target",
        createdAt: "2026-07-20T01:50:00.000Z"
      }, ...state.recoveryDecisions]
    };
    expect(getRecoveryEvidenceChains(withNewerIncompleteChoice)[0].stage).toBe("chosen");
    expect(getSecondVenueProofStatus(withNewerIncompleteChoice).route).toMatchObject({ recoveryStage: "returned", returnedToOriginalTarget: true });
  });

  it("does not merge two short same-day outings into a standard Session", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const base = {
      outcome: "landed" as const,
      venueId: 2,
      venueName: "第二淡水水域",
      pointName: "A 迎风浅滩",
      routeId: "open-lure" as const,
      routeLabel: "开阔边缘路亚",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: initial.activeTackle,
      primaryContribution: "普通结果",
      contributionFactors: ["路线样本"],
      nextAction: "继续验证",
      createdAtDay: 1,
      sessionLoopValue: 80,
      sessionCost: 20,
      oneTimeRewardGold: 0
    };
    const state = {
      ...initial,
      sessionEvidence: [
        { ...base, id: "b-2", sessionId: "outing-b", sessionStartedAt: "2026-07-20T03:00:00.000Z", createdAt: "2026-07-20T03:30:00.000Z" },
        { ...base, id: "b-1", sessionId: "outing-b", sessionStartedAt: "2026-07-20T03:00:00.000Z", createdAt: "2026-07-20T03:05:00.000Z" },
        { ...base, id: "a-2", sessionId: "outing-a", sessionStartedAt: "2026-07-20T01:00:00.000Z", createdAt: "2026-07-20T01:30:00.000Z" },
        { ...base, id: "a-1", sessionId: "outing-a", sessionStartedAt: "2026-07-20T01:00:00.000Z", createdAt: "2026-07-20T01:05:00.000Z" }
      ]
    };
    const ledgers = getRouteSessionLedgers(state);

    expect(ledgers).toHaveLength(2);
    expect(ledgers.every((ledger) => ledger.attemptCount === 2 && !ledger.isStandard)).toBe(true);
    expect(getSecondVenueProofStatus(state).route.standardSession).toBe(false);
  });

  it("reconciles a maintenance reserve to the actual repair payment without double-counting", () => {
    const initial = startRuntimeBoundRouteSession(seedFishingData, normalizeAdventureState(createInitialState(seedFishingData, () => 0)), 2, "open-lure", true);
    const sessionId = initial.activeRouteSession!.id;
    const damaged = {
      ...initial,
      ownedTackle: {
        ...initial.ownedTackle,
        [initial.activeTackle]: { ...initial.ownedTackle[initial.activeTackle], durability: 40 }
      },
      sessionEvidence: [{
        id: "repair-evidence",
        sessionId,
        sessionStartedAt: "2026-07-20T01:00:00.000Z",
        outcome: "landed" as const,
        venueId: 2,
        venueName: "第二淡水水域",
        pointName: "A 迎风浅滩",
        routeId: "open-lure" as const,
        routeLabel: "开阔边缘路亚",
        ecologyRevision: "S2-P1-R1",
        ecologyPhase: "迎风搜索窗",
        tackleId: initial.activeTackle,
        primaryContribution: "普通结果",
        contributionFactors: ["路线样本"],
        nextAction: "维修后复投",
        createdAtDay: 1,
        createdAt: "2026-07-20T01:50:00.000Z",
        sessionLoopValue: 100,
        directAttemptCost: 10,
        maintenanceReserve: 4,
        lureLossCost: 0
      }]
    };
    const repaired = repairTackle(seedFishingData, damaged, damaged.activeTackle);
    const ledger = getRouteSessionLedgers(repaired)[0];
    const actual = repaired.sessionCostAdjustments[0].amount;

    expect(ledger).toMatchObject({ maintenanceReserve: 4, actualRepairPaid: actual, recognizedMaintenanceCost: actual, maintenanceAdjustment: actual - 4 });
    expect(ledger.totalCost).toBe(10 + actual);
  });

  it("stores researcher feedback while keeping MP and RP below PROVEN", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const migrationReviewed = requestProofReview(initial, "migration");
    const routeReviewed = requestProofReview(migrationReviewed, "route");

    expect(routeReviewed.proofReviews).toHaveLength(2);
    expect(routeReviewed.proofReviews.every((review) => review.verdict === "needs-more-evidence")).toBe(true);
    expect(getSecondVenueProofStatus(routeReviewed).migration.stage).toBe("not-started");
    expect(getSecondVenueProofStatus(routeReviewed).route.stage).toBe("not-started");
    expect(routeReviewed.gold).toBe(initial.gold);
    expect(routeReviewed.activityPoints).toBe(initial.activityPoints);
  });

  it("freezes immutable MP and RP submission versions without granting rewards or PROVEN", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const evidenceBase = {
      venueId: 2,
      venueName: "第二淡水水域",
      routeId: "open-lure" as const,
      routeLabel: "开阔边缘路亚",
      tackleId: initial.activeTackle,
      primaryContribution: "提交包真实原因链",
      contributionFactors: ["区域对照"],
      nextAction: "继续验证",
      createdAtDay: 1,
      sessionId: "submission-session",
      sessionStartedAt: "2026-07-20T01:00:00.000Z"
    };
    const withEvidence = {
      ...initial,
      recoveryDecisions: [{
        id: "submission-recovery-choice",
        sourceEvidenceId: "submission-failed",
        sessionId: "submission-session",
        fromVenueId: 2,
        fromRouteId: "open-lure" as const,
        action: "continue" as const,
        recommendedAction: "continue" as const,
        targetVenueId: 2,
        targetRouteId: "open-lure" as const,
        reason: "仍可用当前路线低成本恢复",
        gold: initial.gold,
        baselineRecoveryPack: 62,
        operatingReserve: 84,
        currentLureQuantity: 2,
        maintenanceReserve: 4,
        actualRepairPaid: 0,
        createdAtDay: 1,
        createdAt: "2026-07-20T01:30:00.000Z"
      }],
      sessionEvidence: [
        { ...evidenceBase, id: "submission-landed-2", outcome: "landed" as const, pointName: "B 沉木外缘", ecologyRevision: "S2-P2-R2", ecologyPhase: "结构退水窗", speciesName: "候选普通鱼", behaviorProofs: ["nearshore-follow" as const], sessionLoopValue: 130, directAttemptCost: 16, maintenanceReserve: 4, sessionCost: 20, sessionNetLoop: 110, oneTimeRewardGold: 0, createdAt: "2026-07-20T03:00:00.000Z" },
        { ...evidenceBase, id: "submission-landed-1", outcome: "landed" as const, pointName: "B 沉木外缘", ecologyRevision: "S2-P2-R2", ecologyPhase: "结构退水窗", speciesName: "候选普通鱼", behaviorProofs: ["nearshore-follow" as const], sessionLoopValue: 115, directAttemptCost: 16, maintenanceReserve: 4, sessionCost: 20, sessionNetLoop: 95, oneTimeRewardGold: 0, createdAt: "2026-07-20T02:00:00.000Z" },
        { ...evidenceBase, id: "submission-failed", outcome: "failed" as const, pointName: "A 迎风浅滩", ecologyRevision: "S2-P1-R1", ecologyPhase: "迎风搜索窗", failureType: "连续空竿", sessionLoopValue: 0, directAttemptCost: 16, maintenanceReserve: 4, sessionCost: 20, sessionNetLoop: -20, oneTimeRewardGold: 0, createdAt: "2026-07-20T01:00:00.000Z" },
        { ...evidenceBase, id: "foundation-landed", sessionId: "foundation-session", sessionStartedAt: "2026-07-19T01:00:00.000Z", outcome: "landed" as const, venueId: 1, venueName: "苇岸浅湾", pointName: "北侧山脊", routeId: "familiar" as const, routeLabel: "熟悉鱼经营", ecologyRevision: "A1-E1-R1", ecologyPhase: "晴热升温", speciesName: "首段条件目标", behaviorProofs: ["nearshore-follow" as const], sessionLoopValue: 70, sessionCost: 12, sessionNetLoop: 58, createdAt: "2026-07-19T02:00:00.000Z" },
        { ...evidenceBase, id: "foundation-failed", sessionId: "foundation-session", sessionStartedAt: "2026-07-19T01:00:00.000Z", outcome: "failed" as const, venueId: 1, venueName: "苇岸浅湾", pointName: "芦苇湾", routeId: "familiar" as const, routeLabel: "熟悉鱼经营", ecologyRevision: "A1-E0-R1", ecologyPhase: "温和稳定", failureType: "窗口变化后旧计划失效", sessionLoopValue: 0, sessionCost: 12, sessionNetLoop: -12, createdAt: "2026-07-19T01:00:00.000Z" }
      ]
    };
    const compared = saveMigrationComparison(withEvidence, {
      baselineEvidenceId: "submission-failed",
      resultEvidenceId: "submission-landed-1",
      target: "在新 phase 找回普通目标",
      oldHypothesis: "旧提交假设：迎风浅滩会延续窗口",
      mainVariable: "region",
      adjustment: "旧提交调整：只移动到沉木外缘",
      resultInterpretation: "旧提交解释：区域修正恢复普通结果"
    });
    const ready = saveRouteReflection(compared, {
      routeId: "open-lure",
      benefit: "旧提交收益：覆盖开阔边缘并形成正净结果",
      risk: "旧提交风险：phase 变化后出现搜索空窗",
      suitableTarget: "适合普通目标和低成本恢复",
      nextDirection: "continue"
    });

    expect(getProofSubmissionEligibility(ready, "migration")).toMatchObject({ eligible: true, nextVersion: 1 });
    expect(getProofSubmissionEligibility(ready, "route")).toMatchObject({ eligible: true, nextVersion: 1 });
    const firstMigration = submitProofForExternalReview(ready, "migration");
    const firstBoth = submitProofForExternalReview(firstMigration, "route");
    expect(firstBoth.proofSubmissions).toHaveLength(2);
    expect(firstBoth.gold).toBe(ready.gold);
    expect(firstBoth.activityPoints).toBe(ready.activityPoints);
    expect(firstBoth.proofSubmissions.every((item) => item.adjudicationStatus === "awaiting-independent-review")).toBe(true);

    const editedComparison = saveMigrationComparison(firstBoth, {
      baselineEvidenceId: "submission-failed",
      resultEvidenceId: "submission-landed-1",
      target: "更新后的迁移目标",
      oldHypothesis: "新编辑假设：不应回写旧包",
      mainVariable: "region",
      adjustment: "新编辑调整：仍保持单变量",
      resultInterpretation: "新编辑解释：只进入下一版本"
    });
    const edited = saveRouteReflection(editedComparison, {
      routeId: "open-lure",
      benefit: "新编辑收益：这段文字只能进入新版本",
      risk: "新编辑风险：仍需独立复核",
      suitableTarget: "新编辑目标：普通路线经营",
      nextDirection: "record"
    });
    const secondMigration = submitProofForExternalReview(edited, "migration");
    const secondBoth = submitProofForExternalReview(secondMigration, "route");
    const migrationV1 = secondBoth.proofSubmissions.find((item) => item.kind === "migration" && item.version === 1);
    const migrationV2 = getLatestProofSubmission(secondBoth, "migration");
    const routeV1 = secondBoth.proofSubmissions.find((item) => item.kind === "route" && item.version === 1);
    const routeV2 = getLatestProofSubmission(secondBoth, "route");
    if (!migrationV1 || migrationV1.kind !== "migration" || !migrationV2 || migrationV2.kind !== "migration") throw new Error("missing MP submission versions");
    if (!routeV1 || routeV1.kind !== "route" || !routeV2 || routeV2.kind !== "route") throw new Error("missing RP submission versions");

    expect(migrationV1.snapshot.comparison.oldHypothesis).toContain("旧提交假设");
    expect(migrationV2).toMatchObject({ version: 2, adjudicationStatus: "awaiting-independent-review" });
    expect(migrationV2.snapshot.comparison.oldHypothesis).toContain("新编辑假设");
    expect(routeV1.snapshot.reflection.benefit).toContain("旧提交收益");
    expect(routeV2).toMatchObject({ version: 2, adjudicationStatus: "awaiting-independent-review" });
    expect(routeV2.snapshot.reflection.benefit).toContain("新编辑收益");
    expect(routeV1.snapshot.sessionLedger).toMatchObject({ id: "submission-session", isStandard: true, netLoop: 185, oneTimeRewardGold: 0 });
    expect(routeV1.snapshot.recovery).toMatchObject({ stage: "recovered", recoveryNetLoop: 95 });

    const reviewed = requestProofReview(secondBoth, "route");
    expect(reviewed.proofReviews[0]).toMatchObject({ submissionId: routeV2.id, verdict: "candidate-confirmed" });
    expect(reviewed.proofReviews[0].feedback).toContain("冻结提交包 v2");
    expect(getSecondVenueProofStatus(reviewed).route.stage).toBe("self-explained");

    const beforeDirection = getInitialLoopAuditStatus(seedFishingData, secondBoth);
    expect(beforeDirection).toMatchObject({
      stage: "entry-preview",
      entryPreviewAvailable: true,
      candidateMaterialsComplete: false,
      graduationStatus: "not-graduated",
      independentAdjudicationStatus: "not-integrated"
    });
    expect(beforeDirection.explorationThree).toMatchObject({
      stage: "candidate",
      checks: { crossVenueFoundation: true, twoRegions: true, ordinaryAndChangedContext: true, longRouteEvidence: true, playerPlanReview: true }
    });
    expect(beforeDirection.directionOptions).toHaveLength(3);
    expect(beforeDirection.directionOptions.filter((option) => option.recommended)).toHaveLength(1);

    const directed = chooseInitialLoopDirection(secondBoth, beforeDirection.directionOptions[0].direction, "根据当前证据与储备选择下一条长期路线");
    const afterDirection = getInitialLoopAuditStatus(seedFishingData, directed);
    expect(afterDirection).toMatchObject({
      stage: "materials-ready-awaiting-adjudication",
      candidateMaterialsComplete: true,
      graduationStatus: "not-graduated",
      independentAdjudicationStatus: "awaiting-trusted-result"
    });
    expect(afterDirection.gates.autonomousDirection).toMatchObject({ state: "chosen", sourceIds: [directed.initialLoopDirectionChoices[0].id] });
    expect(directed.gold).toBe(secondBoth.gold);
    expect(directed.activityPoints).toBe(secondBoth.activityPoints);

    const actionCases = [
      ["stable", 2, "windward-inlet", "familiar", "跑刀"],
      ["w5-mastery", 2, "windward-inlet", "open-lure", "稳健"],
      ["cover-pursuit", 2, "timber-edge", "cover-attack", "猛攻"],
      ["old-venue-return", 1, "reeds", "familiar", "跑刀"],
      ["career-identity", null, null, null, null]
    ] as const;
    for (const [direction, targetVenueId, targetPointId, targetRouteId, targetStrategy] of actionCases) {
      const withSession = startRuntimeBoundRouteSession(seedFishingData, secondBoth, 1, "familiar", true);
      const chosen = chooseInitialLoopDirection(withSession, direction, `验证 ${direction} 的营地可执行落点`);
      const options = getInitialLoopActionOptions(seedFishingData, chosen);
      expect(options.length).toBeLessThanOrEqual(3);
      expect(options[0]).toMatchObject({ direction, primary: true });
      expect(options.filter((option) => option.systemRecommended)).toHaveLength(1);

      const executed = executeInitialLoopAction(seedFishingData, chosen, direction, "晴");
      expect(executed.initialLoopActionReceipts[0]).toMatchObject({
        choiceId: chosen.initialLoopDirectionChoices[0].id,
        direction,
        targetVenueId,
        targetPointId,
        targetRouteId,
        state: "choice-ready"
      });
      expect(executed.gold).toBe(chosen.gold);
      expect(executed.tickets).toBe(chosen.tickets);
      expect(executed.outingPassDay).toBe(chosen.outingPassDay);
      expect(executed.activeTackle).toBe(chosen.activeTackle);
      expect(executed.activeRouteSession).toEqual(chosen.activeRouteSession);
      if (targetVenueId && targetPointId && targetRouteId && targetStrategy) {
        expect(executed.activeVenueId).toBe(targetVenueId);
        expect(getVenuePlan(executed, targetVenueId)).toMatchObject({
          pointId: targetPointId,
          routeId: targetRouteId,
          strategy: targetStrategy
        });
      } else {
        expect(executed.activeVenueId).toBe(chosen.activeVenueId);
      }
    }

    const currentMigration = getLatestProofSubmission(directed, "migration")!;
    const currentRoute = getLatestProofSubmission(directed, "route")!;
    const makeEnvelope = (verdict: "approved" | "needs-more-evidence" | "rejected") => ({
      schemaVersion: 1 as const,
      resultId: `independent-result-${verdict}`,
      authorityId: "external-review-lab",
      authorityName: "独立复核实验室",
      verdict,
      reason: verdict === "approved" ? "五门材料与冻结提交包一致" : verdict === "needs-more-evidence" ? "需要补充另一环境窗口样本" : "当前证据不能支持毕业结论",
      issuedAt: "2026-07-21T04:00:00.000Z",
      bindings: [currentMigration, currentRoute].map((submission) => ({
        kind: submission.kind,
        submissionId: submission.id,
        version: submission.version,
        snapshotFingerprint: getProofSubmissionFingerprint(submission)
      })) as [
        { kind: "migration"; submissionId: string; version: number; snapshotFingerprint: string },
        { kind: "route"; submissionId: string; version: number; snapshotFingerprint: string }
      ],
      candidateFingerprint: afterDirection.candidateFingerprint!,
      integritySummary: "服务端已核对冻结版本、五门来源与裁决记录"
    });
    const approvedEnvelope = makeEnvelope("approved");
    const rejectedTransport = {
      integrationId: "independent-adjudication-adapter-v1" as const,
      channel: "verified-server" as const,
      authorityId: approvedEnvelope.authorityId,
      payloadFingerprint: "tampered-payload",
      verifiedAt: "2026-07-21T04:01:00.000Z"
    };
    const rejectedImport = importInitialLoopAdjudication(seedFishingData, directed, approvedEnvelope, rejectedTransport);
    expect(rejectedImport.initialLoopAdjudications).toEqual([]);
    expect(rejectedImport.logs[0].message).toContain("完整性校验失败");

    for (const verdict of ["approved", "needs-more-evidence", "rejected"] as const) {
      const envelope = makeEnvelope(verdict);
      const imported = importInitialLoopAdjudication(seedFishingData, directed, envelope, {
        ...rejectedTransport,
        payloadFingerprint: getInitialLoopAdjudicationEnvelopeFingerprint(envelope)
      });
      const adjudicated = getInitialLoopAuditStatus(seedFishingData, imported);
      expect(imported.initialLoopAdjudications[0]).toMatchObject({ resultId: envelope.resultId, verdict, trust: "verified-server" });
      expect(adjudicated.independentAdjudicationStatus).toBe(verdict);
      expect(adjudicated.graduationStatus).toBe(verdict === "approved" ? "graduated" : "not-graduated");
      expect(imported.gold).toBe(directed.gold);
      expect(imported.activityPoints).toBe(directed.activityPoints);
      if (verdict === "approved") {
        expect(adjudicated.stage).toBe("adjudicated-approved");
        expect(adjudicated.gates.migration.state).toBe("independently-approved");
        const changedDirection = chooseInitialLoopDirection(imported, "stable", "裁决后主动改变长期方向以验证过期边界");
        expect(getInitialLoopAuditStatus(seedFishingData, changedDirection)).toMatchObject({
          stage: "adjudication-stale",
          independentAdjudicationStatus: "stale",
          graduationStatus: "not-graduated"
        });
      }
    }

    let v7State = secondBoth;
    for (const [direction] of actionCases) {
      v7State = chooseInitialLoopDirection(v7State, direction, `V7 核心场景：${direction}`);
      v7State = executeInitialLoopAction(seedFishingData, v7State, direction, "晴");
    }
    const oldTackle = seedFishingData.tackle_sets.find((tackle) => tackle.id === secondBoth.activeTackle);
    expect(oldTackle?.strategy).toBe("跑刀");
    v7State = recordTacklePlanReturn(v7State, {
      tackleId: oldTackle!.id,
      tackleName: oldTackle!.rod,
      purchasedNew: true,
      spent: 48,
      remainingGold: v7State.gold,
      baselineRecoveryPack: 62,
      operatingReserve: 84,
      venueId: 2,
      pointId: "windward-inlet",
      routeId: "open-lure"
    });
    const v7Anchor = Math.max(
      Date.parse(v7State.tacklePlanReturnRecords[0].createdAt),
      ...v7State.initialLoopActionReceipts.map((receipt) => Date.parse(receipt.createdAt))
    ) + 1_000;
    const v7Iso = (minutes: number) => new Date(v7Anchor + minutes * 60_000).toISOString();
    const withV7Evidence = {
      ...v7State,
      sessionEvidence: [
        ...v7State.sessionEvidence,
        {
          ...evidenceBase,
          id: "v7-old-tackle-w1",
          sessionId: "v7-old-tackle-session",
          sessionStartedAt: v7Iso(1),
          outcome: "landed" as const,
          weightSegment: 1,
          pointName: "A 迎风浅滩",
          pointId: "windward-inlet",
          routeId: "familiar" as const,
          routeLabel: "熟悉鱼经营",
          ecologyRevision: "S2-P1-R3",
          ecologyPhase: "旧方法迁移窗",
          speciesName: "旧方法普通目标",
          contentRole: "w5-standard-candidate" as const,
          behaviorProofs: ["nearshore-follow" as const],
          sessionLoopValue: 30,
          directAttemptCost: 20,
          maintenanceReserve: 0,
          sessionCost: 20,
          sessionNetLoop: 10,
          oneTimeRewardGold: 0,
          createdAt: v7Iso(16)
        },
        {
          ...evidenceBase,
          id: "v7-ordinary-w5-w2",
          sessionId: "v7-ordinary-session",
          sessionStartedAt: v7Iso(2),
          outcome: "landed" as const,
          weightSegment: 2,
          pointName: "A 迎风浅滩",
          pointId: "windward-inlet",
          ecologyRevision: "S2-P1-R4",
          ecologyPhase: "普通目标学习窗",
          speciesName: "候选普通鱼",
          contentRole: "w5-standard-candidate" as const,
          behaviorProofs: ["nearshore-follow" as const],
          sessionLoopValue: 75,
          directAttemptCost: 20,
          maintenanceReserve: 5,
          sessionCost: 25,
          sessionNetLoop: 50,
          oneTimeRewardGold: 0,
          createdAt: v7Iso(17)
        },
        {
          ...evidenceBase,
          id: "v7-cover-failed-w3",
          sessionId: "v7-cover-failed-session",
          sessionStartedAt: v7Iso(3),
          outcome: "failed" as const,
          weightSegment: 3,
          pointName: "B 沉木外缘",
          pointId: "timber-edge",
          routeId: "cover-attack" as const,
          routeLabel: "遮蔽物猛攻",
          ecologyRevision: "S2-P2-R3",
          ecologyPhase: "遮蔽物试探窗",
          failureType: "遮蔽物脱钩",
          primaryContribution: "猛攻路线成本暴露",
          sessionLoopValue: 0,
          directAttemptCost: 45,
          maintenanceReserve: 5,
          sessionCost: 50,
          sessionNetLoop: -50,
          oneTimeRewardGold: 0,
          createdAt: v7Iso(18)
        },
        {
          ...evidenceBase,
          id: "v7-tail-w4",
          sessionId: "v7-tail-session",
          sessionStartedAt: v7Iso(4),
          outcome: "landed" as const,
          weightSegment: 4,
          pointName: "B 沉木外缘",
          pointId: "timber-edge",
          routeId: "cover-attack" as const,
          routeLabel: "遮蔽物猛攻",
          ecologyRevision: "S2-P2-R4",
          ecologyPhase: "尾部身份窗口",
          speciesName: "尾部身份候选鱼",
          contentRole: "w5-tail-candidate" as const,
          behaviorProofs: ["nearshore-follow" as const],
          sessionLoopValue: 260,
          directAttemptCost: 50,
          maintenanceReserve: 10,
          sessionCost: 60,
          sessionNetLoop: 200,
          oneTimeRewardGold: 0,
          createdAt: v7Iso(19)
        },
        {
          ...evidenceBase,
          id: "v7-purchase-return-w5",
          sessionId: "v7-purchase-return-session",
          sessionStartedAt: v7Iso(5),
          outcome: "landed" as const,
          weightSegment: 5,
          pointName: "A 迎风浅滩",
          pointId: "windward-inlet",
          ecologyRevision: "S2-P1-R5",
          ecologyPhase: "方案回归窗",
          speciesName: "方案回归目标",
          contentRole: "w5-standard-candidate" as const,
          behaviorProofs: ["nearshore-follow" as const],
          sessionLoopValue: 90,
          directAttemptCost: 25,
          maintenanceReserve: 5,
          sessionCost: 30,
          sessionNetLoop: 60,
          oneTimeRewardGold: 0,
          createdAt: v7Iso(20)
        },
        {
          ...evidenceBase,
          id: "v7-old-water-return",
          sessionId: "v7-old-water-return-session",
          sessionStartedAt: v7Iso(6),
          outcome: "landed" as const,
          venueId: 1,
          venueName: "苇岸浅湾",
          weightSegment: 1,
          pointName: "芦苇湾",
          pointId: "reeds",
          routeId: "familiar" as const,
          routeLabel: "熟悉鱼经营",
          ecologyRevision: "A1-E2-R2",
          ecologyPhase: "主动回流窗",
          speciesName: "旧场回流目标",
          behaviorProofs: ["nearshore-follow" as const],
          sessionLoopValue: 40,
          directAttemptCost: 16,
          maintenanceReserve: 4,
          sessionCost: 20,
          sessionNetLoop: 20,
          oneTimeRewardGold: 0,
          createdAt: v7Iso(21)
        }
      ]
    };
    const v7Ready = getV7ContentAuditStatus(seedFishingData, withV7Evidence);
    expect(v7Ready).toMatchObject({
      stage: "runtime-package-ready",
      validationStatus: "not-validated",
      counts: { minimumSurfaceCandidates: 8, coreScenarioCandidates: 8, triggeredStopConditions: 0 }
    });
    expect(v7Ready.minimumSurface.every((item) => item.runtimeState === "candidate")).toBe(true);
    expect(v7Ready.coreScenarios.every((item) => item.runtimeState === "candidate")).toBe(true);
    expect(v7Ready.stopConditions.filter((item) => item.state === "player-study-required").map((item) => item.id)).toEqual(expect.arrayContaining([
      "bigger-pricier-perception",
      "long-session-compounding"
    ]));

    const recoveryTooLong = {
      ...withV7Evidence,
      sessionEvidence: withV7Evidence.sessionEvidence.map((record) => record.id === "submission-landed-1"
        ? { ...record, createdAtDay: 2, createdAt: "2026-07-20T04:00:00.000Z" }
        : record)
    };
    const v7Stopped = getV7ContentAuditStatus(seedFishingData, recoveryTooLong);
    expect(v7Stopped.stage).toBe("stop-condition-risk");
    expect(v7Stopped.stopConditions.find((item) => item.id === "recovery-too-long")).toMatchObject({ state: "triggered-runtime" });

    const studyEvidence = Array.from({ length: 6 }, (_, sessionIndex) => {
      const routeId = (["familiar", "open-lure", "cover-attack"] as const)[sessionIndex % 3];
      const routeLabel = routeId === "familiar" ? "熟悉鱼经营" : routeId === "open-lure" ? "开阔边缘路亚" : "遮蔽物猛攻";
      const attemptCost = routeId === "familiar" ? 10 : routeId === "open-lure" ? 20 : 40;
      const landedValue = routeId === "familiar" ? 30 : routeId === "open-lure" ? 50 : 80;
      const sessionStartMinute = 90 + sessionIndex * 70;
      return Array.from({ length: 3 }, (_, attemptIndex) => ({
        ...evidenceBase,
        id: `v7-study-${sessionIndex}-${attemptIndex}`,
        sessionId: `v7-study-session-${sessionIndex}`,
        sessionStartedAt: v7Iso(sessionStartMinute),
        outcome: attemptIndex < 2 ? "landed" as const : "failed" as const,
        venueId: 2,
        venueName: "第二淡水水域",
        weightSegment: 5,
        pointName: routeId === "cover-attack" ? "B 沉木外缘" : "A 迎风浅滩",
        pointId: routeId === "cover-attack" ? "timber-edge" : "windward-inlet",
        routeId,
        routeLabel,
        ecologyRevision: `S2-STUDY-R${sessionIndex + 1}`,
        ecologyPhase: `玩家测试窗口 ${sessionIndex + 1}`,
        speciesName: attemptIndex < 2 ? "普通测试目标" : undefined,
        failureType: attemptIndex < 2 ? undefined : "玩家测试失败样本",
        contentRole: attemptIndex < 2
          ? routeId === "cover-attack" && attemptIndex === 0 ? "w5-tail-candidate" as const : "w5-standard-candidate" as const
          : undefined,
        behaviorProofs: attemptIndex < 2 ? ["nearshore-follow" as const] : undefined,
        sessionLoopValue: attemptIndex < 2 ? landedValue : 0,
        directAttemptCost: attemptCost,
        maintenanceReserve: 0,
        sessionCost: attemptCost,
        sessionNetLoop: (attemptIndex < 2 ? landedValue : 0) - attemptCost,
        oneTimeRewardGold: 0,
        createdAt: v7Iso(sessionStartMinute + 10 + attemptIndex * 20)
      }));
    }).flat();
    const studyReadyState = { ...withV7Evidence, sessionEvidence: [...withV7Evidence.sessionEvidence, ...studyEvidence] };
    expect(getV7PlayerStudyEligibility(seedFishingData, studyReadyState).checks).toMatchObject({
      runtimeEvidencePackage: true,
      standardSessionWindow: 7,
      oldWaterReturn: true,
      proofBindings: true,
      questionnaireComplete: false
    });
    const negativeQuestionnaire = {
      participantCode: "P-007",
      secondWaterPerception: "bigger-pricier" as const,
      secondWaterExplanation: "我主要感觉鱼更大且装备价格更高，没有说清搜索差异",
      fullSetPerception: "required" as const,
      revisionExplanation: "天气变化后我仍沿用旧热点，没有理解为什么需要修正",
      routeChoice: "cover-attack" as const,
      routeTradeoffExplanation: "遮蔽物路线尾部更高，但空窗、断线和补给成本也更明显",
      oldWaterReturnReason: "new-water-blocked" as const,
      oldWaterReturnExplanation: "因为新场连续失败无法继续，所以才返回旧场",
      postLoopGoal: "daily-only" as const,
      postLoopGoalExplanation: "完成材料后我只知道继续清每日，没有找到自主目标",
      sessionPacing: "too-long" as const
    };
    const studyEligibility = getV7PlayerStudyEligibility(seedFishingData, studyReadyState, negativeQuestionnaire);
    expect(studyEligibility).toMatchObject({ eligible: true, nextVersion: 1 });
    const studySubmitted = submitV7PlayerStudyPackage(seedFishingData, studyReadyState, negativeQuestionnaire);
    const frozenStudy = studySubmitted.v7PlayerStudySubmissions[0];
    expect(frozenStudy).toMatchObject({
      version: 1,
      schemaVersion: 1,
      status: "awaiting-independent-analysis",
      participantCode: "P-007",
      selfReportedRiskFlags: ["bigger-pricier", "full-set-required", "new-water-blocked", "daily-mainline-only", "session-pacing-concern"],
      snapshot: {
        audit: { validationStatus: "not-validated", minimumSurfaceCandidates: 8, coreScenarioCandidates: 8 },
        standardSessions: expect.any(Array),
        oldWaterReturn: { receipt: { direction: "old-venue-return" }, resultEvidence: { venueId: 1 } }
      }
    });
    expect(frozenStudy.snapshot.standardSessions).toHaveLength(7);
    expect(frozenStudy.snapshot.sessionEvidence.every((record) => studyEligibility.selectedStandardSessionIds.includes(record.sessionId!))).toBe(true);
    expect(frozenStudy.packageFingerprint).toBe(getV7PlayerStudySubmissionFingerprint(frozenStudy));
    expect(JSON.parse(serializeV7PlayerStudySubmission(frozenStudy))).toEqual(frozenStudy);
    expect(studySubmitted.gold).toBe(studyReadyState.gold);
    expect(studySubmitted.activityPoints).toBe(studyReadyState.activityPoints);
    expect(getV7ContentAuditStatus(seedFishingData, studySubmitted).validationStatus).toBe("not-validated");

    const frozenBeforeLiveEdit = serializeV7PlayerStudySubmission(frozenStudy);
    const liveEdited = {
      ...studySubmitted,
      sessionEvidence: studySubmitted.sessionEvidence.map((record) => record.id === "v7-study-0-0" ? { ...record, sessionNetLoop: 9999 } : record)
    };
    expect(serializeV7PlayerStudySubmission(liveEdited.v7PlayerStudySubmissions[0])).toBe(frozenBeforeLiveEdit);

    const aggregateBindings = [
      { submissionId: frozenStudy.id, version: frozenStudy.version, packageFingerprint: frozenStudy.packageFingerprint },
      { submissionId: "external-study-2", version: 1, packageFingerprint: "fp1-external-study-2" },
      { submissionId: "external-study-3", version: 1, packageFingerprint: "fp1-external-study-3" },
      { submissionId: "external-study-4", version: 1, packageFingerprint: "fp1-external-study-4" }
    ];
    const aggregateThresholds = {
      preregisteredMinimumSampleCount: 4,
      fullSetRequiredRateMax: 0.5,
      proactiveOldWaterReturnRateMin: 0.5,
      revisionExplanationPassRateMin: 0.5,
      dailyOrMainlineOnlyRateMax: 0.5,
      pacingConcernRateMax: 0.5,
      postLoopContinuationRateMin: 0.5
    };
    const supportedAggregate = {
      schemaVersion: 1 as const,
      resultId: "v7-aggregate-supported",
      authorityId: "independent-player-research-lab",
      authorityName: "独立玩家研究实验室",
      preregistrationId: "v7-preregistered-study-01",
      verdict: "player-evidence-supported" as const,
      issuedAt: "2026-07-21T06:00:00.000Z",
      bindings: aggregateBindings,
      thresholds: aggregateThresholds,
      metrics: {
        sampleCount: 4,
        biggerPricierRate: 0.25,
        fullSetRequiredRate: 0.25,
        proactiveOldWaterReturnRate: 0.75,
        revisionExplanationPassRate: 0.75,
        dailyOrMainlineOnlyRate: 0.25,
        pacingConcernRate: 0.25,
        postLoopContinuationRate: 0.75,
        routeChoiceShare: { familiar: 0.25, "open-lure": 0.5, "cover-attack": 0.25 },
        postLoopGoalShare: { stable: 0.25, "w5-mastery": 0.25, "cover-pursuit": 0, "old-venue-return": 0, "career-identity": 0.25, "daily-only": 0.25, "mainline-only": 0 },
        routeDominanceDetected: false,
        dominantRoute: null,
        longSessionCompoundingDetected: false
      },
      triggeredStopConditionIds: [],
      methodSummary: "按预注册方案汇总四个冻结样本包，并独立编码玩家解释。",
      resultSummary: "当前群体样本达到门槛，未命中七条玩家与分布停止线。"
    };
    const aggregateAttestation = {
      integrationId: "v7-player-study-analysis-adapter-v1" as const,
      channel: "verified-server" as const,
      authorityId: supportedAggregate.authorityId,
      payloadFingerprint: getV7PlayerStudyAggregateEnvelopeFingerprint(supportedAggregate),
      verifiedAt: "2026-07-21T06:01:00.000Z"
    };
    const rejectedAggregate = importV7PlayerStudyAggregateResult(studySubmitted, supportedAggregate, { ...aggregateAttestation, payloadFingerprint: "tampered" });
    expect(rejectedAggregate.v7PlayerStudyAggregateResults).toEqual([]);
    expect(rejectedAggregate.logs[0].message).toContain("完整性校验失败");

    const contradictedAggregate = { ...supportedAggregate, resultId: "v7-aggregate-contradicted", metrics: { ...supportedAggregate.metrics, biggerPricierRate: 0 } };
    const contradictedImport = importV7PlayerStudyAggregateResult(studySubmitted, contradictedAggregate, {
      ...aggregateAttestation,
      payloadFingerprint: getV7PlayerStudyAggregateEnvelopeFingerprint(contradictedAggregate)
    });
    expect(contradictedImport.v7PlayerStudyAggregateResults).toEqual([]);
    expect(contradictedImport.logs[0].message).toContain("低于已知本地原始回答");

    const aggregateReviewed = importV7PlayerStudyAggregateResult(studySubmitted, supportedAggregate, aggregateAttestation);
    expect(getV7IndependentStudyStatus(aggregateReviewed)).toMatchObject({ stage: "independently-reviewed", triggeredStopConditionIds: [] });
    const reviewedAudit = getV7ContentAuditStatus(seedFishingData, aggregateReviewed);
    expect(reviewedAudit).toMatchObject({ validationStatus: "not-validated", playerStudyStatus: "independently-reviewed", counts: { playerStudyDebts: 0, triggeredStopConditions: 0 } });
    expect(reviewedAudit.stopConditions.filter((item) => item.state === "not-triggered-independent-study")).toHaveLength(7);
    expect(aggregateReviewed.gold).toBe(studySubmitted.gold);
    expect(aggregateReviewed.activityPoints).toBe(studySubmitted.activityPoints);

    const insufficientAggregate = {
      ...supportedAggregate,
      resultId: "v7-aggregate-needs-more",
      verdict: "needs-more-evidence" as const,
      bindings: aggregateBindings.slice(0, 2),
      metrics: {
        ...supportedAggregate.metrics,
        sampleCount: 2,
        biggerPricierRate: 0.5,
        fullSetRequiredRate: 0.5,
        proactiveOldWaterReturnRate: 0.5,
        revisionExplanationPassRate: 0.5,
        dailyOrMainlineOnlyRate: 0.5,
        pacingConcernRate: 0.5,
        postLoopContinuationRate: 0.5,
        routeChoiceShare: { familiar: 0, "open-lure": 0.5, "cover-attack": 0.5 },
        postLoopGoalShare: { stable: 0, "w5-mastery": 0.5, "cover-pursuit": 0, "old-venue-return": 0, "career-identity": 0, "daily-only": 0.5, "mainline-only": 0 }
      },
      resultSummary: "当前只有两个样本，继续按预注册方案补样。"
    };
    const needsMore = importV7PlayerStudyAggregateResult(studySubmitted, insufficientAggregate, {
      ...aggregateAttestation,
      payloadFingerprint: getV7PlayerStudyAggregateEnvelopeFingerprint(insufficientAggregate)
    });
    expect(getV7IndependentStudyStatus(needsMore).stage).toBe("needs-more-evidence");
    expect(getV7ContentAuditStatus(seedFishingData, needsMore).counts.playerStudyDebts).toBeGreaterThan(0);

    const stoppedAggregate = {
      ...supportedAggregate,
      resultId: "v7-aggregate-stopped",
      verdict: "stop-condition-triggered" as const,
      metrics: {
        ...supportedAggregate.metrics,
        biggerPricierRate: 0.75,
        fullSetRequiredRate: 0.75,
        proactiveOldWaterReturnRate: 0.25,
        revisionExplanationPassRate: 0.25,
        dailyOrMainlineOnlyRate: 0.75,
        pacingConcernRate: 0.5,
        postLoopContinuationRate: 0.25,
        routeChoiceShare: { familiar: 0, "open-lure": 0.25, "cover-attack": 0.75 },
        postLoopGoalShare: { stable: 0.25, "w5-mastery": 0, "cover-pursuit": 0, "old-venue-return": 0, "career-identity": 0, "daily-only": 0.75, "mainline-only": 0 },
        routeDominanceDetected: true,
        dominantRoute: "cover-attack" as const,
        longSessionCompoundingDetected: true
      },
      triggeredStopConditionIds: ["bigger-pricier-perception", "full-set-tax", "old-water-abandoned", "route-dominance", "cannot-explain-revision", "daily-or-mainline-only", "long-session-compounding"] as V7StudyStopConditionId[],
      resultSummary: "群体样本同时触发感知、换装、回流、路线、修正、目标和长时成长停止线。"
    };
    const stopped = importV7PlayerStudyAggregateResult(studySubmitted, stoppedAggregate, {
      ...aggregateAttestation,
      payloadFingerprint: getV7PlayerStudyAggregateEnvelopeFingerprint(stoppedAggregate)
    });
    expect(getV7IndependentStudyStatus(stopped)).toMatchObject({ stage: "stop-condition-triggered" });
    expect(getV7ContentAuditStatus(seedFishingData, stopped)).toMatchObject({
      stage: "stop-condition-risk",
      playerStudyStatus: "stop-condition-triggered",
      counts: { triggeredStopConditions: 7, playerStudyDebts: 0 }
    });

    const newLocalSample = submitV7PlayerStudyPackage(seedFishingData, aggregateReviewed, negativeQuestionnaire);
    expect(newLocalSample.v7PlayerStudySubmissions[0].version).toBe(2);
    expect(getV7IndependentStudyStatus(newLocalSample).stage).toBe("stale");
    expect(getV7ContentAuditStatus(seedFishingData, newLocalSample).counts.playerStudyDebts).toBeGreaterThan(0);
  });

  it("rejects an incomplete external review submission without changing the candidate state", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const submitted = submitProofForExternalReview(initial, "route");

    expect(getProofSubmissionEligibility(initial, "route").eligible).toBe(false);
    expect(submitted.proofSubmissions).toEqual([]);
    expect(submitted.logs[0].tone).toBe("warning");
    expect(getSecondVenueProofStatus(submitted).route.stage).toBe("not-started");

    const directionBlocked = chooseInitialLoopDirection(initial, "stable", "先恢复资源再继续");
    expect(directionBlocked.initialLoopDirectionChoices).toEqual([]);
    expect(getInitialLoopAuditStatus(seedFishingData, directionBlocked)).toMatchObject({ stage: "collecting", entryPreviewAvailable: false, graduationStatus: "not-graduated" });
  });
});
