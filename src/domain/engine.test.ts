import { describe, expect, it } from "vitest";
import { validateFishingData } from "../data/loadFishingData";
import { seedFishingData } from "../data/seedData";
import { fishQualityFromRoll, normalizeCaughtFishQuality } from "./fishQuality";
import type { CaughtFish } from "./types";
import {
  abandonExpertOrder,
  castLine,
  completeTask,
  createDailyTasks,
  createInitialState,
  deliverMarketOrder,
  getCreelSaleSummary,
  getFishProtectionReasons,
  getMarketOrderEligibility,
  getMarketOrderReachability,
  getMethodLayer,
  getWeightedFishCandidates,
  hookFish,
  landHookedFish,
  replaceMarketOrder,
  sellFish,
  toggleFishLock,
  toggleFishProtectionRelease
} from "./engine";

const firstRandom = () => 0;

describe("seed data contract", () => {
  it("covers the v2 top-level data shape and seed counts", () => {
    const validation = validateFishingData(seedFishingData);

    expect(validation.valid).toBe(true);
    expect(seedFishingData.fish_species).toHaveLength(99);
    expect(seedFishingData.weather_types).toHaveLength(5);
    expect(seedFishingData.water_layers).toHaveLength(4);
    expect(seedFishingData.level_xp).toHaveLength(20);
    expect(seedFishingData.tackle_sets).toHaveLength(48);
    expect(seedFishingData.progression).toHaveLength(48);
    expect(seedFishingData.baskets).toHaveLength(30);
  });
});

describe("fishing engine", () => {
  it("keeps five numeric quality tiers separate from surface and broadcast labels", () => {
    expect(fishQualityFromRoll(0)).toMatchObject({ tier: 1, surface: "不达标", broadcast: "none" });
    expect(fishQualityFromRoll(0.7)).toMatchObject({ tier: 2, surface: "达标", broadcast: "none" });
    expect(fishQualityFromRoll(0.8)).toMatchObject({ tier: 3, surface: "达标", broadcast: "television" });
    expect(fishQualityFromRoll(0.95)).toMatchObject({ tier: 4, surface: "达标", broadcast: "television" });
    expect(fishQualityFromRoll(1)).toMatchObject({ tier: 5, surface: "达标", broadcast: "superstar" });
  });

  it("migrates legacy quality names without treating species rarity as the new display model", () => {
    const legacyFish = {
      id: "legacy-fish",
      speciesName: "鲤鱼",
      quality: "稀有",
      weightKg: 3.2
    } as unknown as CaughtFish;

    expect(normalizeCaughtFishQuality(legacyFish)).toMatchObject({
      qualityTier: 4,
      displayQuality: "达标",
      broadcastTier: "television"
    });
  });

  it("formats television and superstar catches as broadcasts while keeping the surface label as qualified", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const hooked = hookFish(seedFishingData, initial, { qualityBonus: 1, pointName: "深水坎" }, firstRandom);

    expect(hooked.result?.fish).toMatchObject({ qualityTier: 5, displayQuality: "达标", broadcastTier: "superstar" });
    expect(hooked.state.logs[0].message).toContain("【超星播报】");
    expect(hooked.state.logs[0].message).toContain("达标");

    const landed = landHookedFish(seedFishingData, hooked.state, hooked.result!.fish);
    expect(landed.state.logs.some((log) => log.message.includes("【超星播报】成功上岸"))).toBe(true);
  });

  it("keeps a W5 hook log anonymous until the atomic fight resolves", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const hooked = hookFish(seedFishingData, initial, { pointName: "A 迎风浅滩", concealIdentity: true }, firstRandom);

    expect(hooked.state.logs[0].message).toContain("未知目标进入搏鱼");
    expect(hooked.state.logs[0].message).not.toContain(hooked.result!.fish.speciesName);
    expect(hooked.state.logs[0].message).not.toContain(`${hooked.result!.fish.weightKg}kg`);
  });

  it("maps fishing methods to water layers", () => {
    expect(getMethodLayer(seedFishingData, "浮钓")).toBe("surface");
    expect(getMethodLayer(seedFishingData, "路亚")).toBe("mid");
    expect(getMethodLayer(seedFishingData, "底钓")).toBe("bottom");
    expect(getMethodLayer(seedFishingData, "海竿/船钓")).toBe("any");
  });

  it("applies weather and water layer modifiers to candidate weights", () => {
    const state = {
      ...createInitialState(seedFishingData, firstRandom),
      currentWeather: "晴" as const
    };
    const candidates = getWeightedFishCandidates(seedFishingData, state);

    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates[0].weatherModifier).toBe(
      seedFishingData.weather_modifiers[candidates[0].fish.temp_pref][state.currentWeather]
    );
    expect(candidates[0].layerModifier).toBeGreaterThan(0);
    expect(candidates[0].weight).toBeGreaterThan(0);
  });

  it("casts a fish, consumes resources, and stores it in the creel", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const next = castLine(seedFishingData, initial, firstRandom);

    expect(next.result).toBeDefined();
    expect(next.state.creel).toHaveLength(1);
    expect(next.state.stamina).toBeLessThan(initial.stamina);
    expect(next.result?.fish.cost).toBeGreaterThan(0);
    expect(next.state.xp).toBeGreaterThan(initial.xp);
  });

  it("separates hooking costs from successful landing rewards", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const hooked = hookFish(seedFishingData, initial, { waterLayer: "bottom", pointName: "深水坎" }, firstRandom);

    expect(hooked.result).toBeDefined();
    expect(hooked.state.creel).toHaveLength(0);
    expect(hooked.state.xp).toBe(initial.xp);
    expect(hooked.state.gold).toBeLessThan(initial.gold);
    expect(hooked.state.stamina).toBeLessThan(initial.stamina);

    const landed = landHookedFish(seedFishingData, hooked.state, hooked.result!.fish);
    expect(landed.state.creel).toHaveLength(1);
    expect(landed.state.xp).toBeGreaterThan(initial.xp);
    expect(landed.state.creel[0].id).toBe(hooked.result!.fish.id);
  });

  it("prevents selling task fish until the task is completed", () => {
    const casted = castLine(seedFishingData, createInitialState(seedFishingData, firstRandom), firstRandom).state;
    const fish = casted.creel[0];
    const protectedState = {
      ...casted,
      marketTasks: [
        {
          id: "task-test",
          day: 1,
          fishName: fish.speciesName,
          needed: 1,
          rewardGold: 100,
          rewardPoints: 40,
          completed: false
        }
      ]
    };

    const sold = sellFish(seedFishingData, protectedState, fish.id);
    expect(sold.creel).toHaveLength(1);
    expect(sold.gold).toBe(protectedState.gold);

    const completed = completeTask(protectedState, "task-test");
    expect(completed.creel).toHaveLength(0);
    expect(completed.gold).toBe(protectedState.gold + fish.price + Math.round(fish.price * 0.15));
  });

  it("separates saleable LOOP assets from protected adventure evidence", () => {
    const casted = castLine(seedFishingData, createInitialState(seedFishingData, firstRandom), firstRandom).state;
    const base = casted.creel[0];
    const captureContext = {
      evidenceRecordId: "evidence-1",
      venueId: 1,
      venueName: "苇岸浅湾",
      pointName: "芦苇湾",
      routeId: "familiar" as const,
      routeLabel: "稳健",
      ecologyRevision: "E2-R4",
      ecologyPhase: "晴后升温窗",
      tackleId: casted.activeTackle,
      primaryContribution: "近岸稳定上岸",
      contributionFactors: ["安全张力"]
    };
    const record = { ...base, id: "record", weightKg: base.weightKg + 0.2, broadcastTier: "none" as const, captureContext };
    const ordinary = { ...base, id: "ordinary", broadcastTier: "none" as const, captureContext: { ...captureContext, evidenceRecordId: "evidence-2" } };
    const state = { ...casted, marketTasks: [], creel: [record, ordinary] };

    expect(getFishProtectionReasons(state, record)).toContain("个人纪录");
    expect(getFishProtectionReasons(state, ordinary)).toEqual([]);
    expect(getCreelSaleSummary(state)).toMatchObject({ totalGold: ordinary.price, saleable: [ordinary] });

    const locked = toggleFishLock(state, ordinary.id);
    expect(getFishProtectionReasons(locked, locked.creel[1])).toContain("手动锁定");
    expect(getCreelSaleSummary(locked).saleable).toHaveLength(0);
  });

  it("keeps first-sample protection tied to evidence history and allows an explicit release", () => {
    const casted = castLine(seedFishingData, createInitialState(seedFishingData, firstRandom), firstRandom).state;
    const base = casted.creel[0];
    const captureContext = {
      evidenceRecordId: "evidence-first",
      venueId: 2,
      venueName: "第二淡水水域",
      pointName: "A 迎风浅滩",
      routeId: "open-lure" as const,
      routeLabel: "开阔边缘路亚",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: casted.activeTackle,
      contentRole: "w5-standard-candidate" as const,
      behaviorProofs: ["nearshore-follow" as const],
      primaryContribution: "近岸及时跟随",
      contributionFactors: ["行为证明"]
    };
    const first = { ...base, id: "first", weightKg: 0.8, broadcastTier: "none" as const, captureContext };
    const later = { ...base, id: "later", weightKg: 0.6, broadcastTier: "none" as const, captureContext: { ...captureContext, evidenceRecordId: "evidence-later" } };
    const evidenceBase = {
      outcome: "landed" as const,
      venueId: 2,
      venueName: "第二淡水水域",
      pointName: "A 迎风浅滩",
      routeId: "open-lure" as const,
      routeLabel: "开阔边缘路亚",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: casted.activeTackle,
      contentRole: "w5-standard-candidate" as const,
      behaviorProofs: ["nearshore-follow" as const],
      speciesName: base.speciesName,
      displayQuality: base.displayQuality,
      broadcastTier: "none" as const,
      primaryContribution: "近岸及时跟随",
      contributionFactors: ["行为证明"],
      nextAction: "检查鱼护",
      createdAtDay: 1
    };
    const state = {
      ...casted,
      marketTasks: [],
      creel: [first, later],
      sessionEvidence: [
        { ...evidenceBase, id: "evidence-later", fishId: later.id, weightKg: later.weightKg, createdAt: "2026-07-21T01:00:00.000Z" },
        { ...evidenceBase, id: "evidence-first", fishId: first.id, weightKg: first.weightKg, createdAt: "2026-07-20T01:00:00.000Z" }
      ]
    };

    expect(getFishProtectionReasons(state, first)).toEqual(expect.arrayContaining(["首次图鉴样本", "首次 W5 普通目标样本", "个人纪录"]));
    expect(getFishProtectionReasons({ ...state, creel: [later] }, later)).not.toContain("首次图鉴样本");
    const released = toggleFishProtectionRelease({ ...state, creel: [first] }, first.id);
    expect(released.creel[0].protectionReleased).toBe(true);
    expect(getFishProtectionReasons(released, released.creel[0])).toEqual([]);
    expect(getCreelSaleSummary(released).saleable.map((fish) => fish.id)).toEqual([first.id]);
  });

  it("keeps inventory, target, and environment order eligibility distinct", () => {
    const casted = castLine(seedFishingData, createInitialState(seedFishingData, firstRandom), firstRandom).state;
    const base = { ...casted.creel[0], broadcastTier: "none" as const };
    const captureContext = {
      evidenceRecordId: "daily-evidence",
      venueId: 2,
      venueName: "第二淡水水域",
      pointName: "A 迎风浅滩",
      routeId: "open-lure" as const,
      routeLabel: "开阔边缘路亚",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: casted.activeTackle,
      primaryContribution: "短停后形成有效咬口",
      contributionFactors: ["回收节奏"]
    };
    const oldFish = { ...base, id: "old", caughtAtDay: 1 };
    const newFish = { ...base, id: "new", caughtAtDay: 3 };
    const revisionFish = { ...base, id: "revision", caughtAtDay: 3, captureContext };
    const wrongRevisionFish = { ...base, id: "wrong-revision", caughtAtDay: 3, captureContext: { ...captureContext, evidenceRecordId: "other", ecologyRevision: "S2-P0-R1" } };
    const state = { ...casted, currentDay: 3, creel: [oldFish, newFish, revisionFish, wrongRevisionFish] };
    const inventory = { id: "inventory", day: 3, kind: "inventory" as const, fishName: base.speciesName, needed: 1, rewardGold: 0, rewardPoints: 20, completed: false, publishedAtDay: 3 };
    const target = { ...inventory, id: "target", kind: "target" as const };
    const environment = { ...inventory, id: "environment", kind: "environment" as const, requiredRevision: "S2-P1-R1" };

    expect(getMarketOrderEligibility({ ...state, marketTasks: [inventory] }, inventory).eligibleFish.map((fish) => fish.id)).toContain("old");
    expect(getMarketOrderEligibility({ ...state, marketTasks: [target] }, target).eligibleFish.map((fish) => fish.id)).not.toContain("old");
    expect(getMarketOrderEligibility({ ...state, marketTasks: [environment] }, environment).eligibleFish.map((fish) => fish.id)).toEqual(["revision"]);
  });

  it("requires the exact published behavior proof instead of any generic fight text", () => {
    const casted = castLine(seedFishingData, createInitialState(seedFishingData, firstRandom), firstRandom).state;
    const base = { ...casted.creel[0], caughtAtDay: 3, broadcastTier: "none" as const, protectionReleased: true };
    const context = {
      evidenceRecordId: "behavior-evidence",
      venueId: 2,
      venueName: "第二淡水水域",
      pointName: "A 迎风浅滩",
      routeId: "open-lure" as const,
      routeLabel: "开阔边缘路亚",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: casted.activeTackle,
      primaryContribution: "完成一次搏鱼",
      contributionFactors: ["存在通用复盘"]
    };
    const generic = { ...base, id: "generic", captureContext: context };
    const followed = { ...base, id: "followed", captureContext: { ...context, evidenceRecordId: "followed-evidence", behaviorProofs: ["nearshore-follow" as const] } };
    const task = { id: "behavior", day: 3, kind: "behavior" as const, fishName: base.speciesName, needed: 1, rewardGold: 0, rewardPoints: 40, completed: false, publishedAtDay: 3, requiredBehavior: "nearshore-follow" as const };
    const eligibility = getMarketOrderEligibility({ ...casted, currentDay: 3, creel: [generic, followed], marketTasks: [task] }, task);

    expect(eligibility.eligibleFish.map((fish) => fish.id)).toEqual(["followed"]);
    expect(eligibility.reason).toContain("近岸转向及时跟随");
  });

  it("delivers an exact three-part ledger without auto-consuming protected identity fish", () => {
    const casted = castLine(seedFishingData, createInitialState(seedFishingData, firstRandom), firstRandom).state;
    const ordinary = { ...casted.creel[0], id: "ordinary-daily", price: 200, broadcastTier: "none" as const };
    const television = { ...ordinary, id: "television-daily", broadcastTier: "television" as const };
    const task = { id: "delivery", day: 1, kind: "inventory" as const, fishName: ordinary.speciesName, needed: 1, rewardGold: 0, rewardPoints: 25, completed: false };
    const state = { ...casted, creel: [television, ordinary], marketTasks: [task], activityPoints: 10 };
    const delivered = deliverMarketOrder(state, task.id);

    expect(delivered.creel.map((fish) => fish.id)).toEqual(["television-daily"]);
    expect(delivered.gold).toBe(state.gold + 230);
    expect(delivered.activityPoints).toBe(35);
    expect(delivered.marketTasks[0].ledger).toMatchObject({ loopGold: 200, dailyGold: 30, activityPoints: 25, fishIds: ["ordinary-daily"] });
  });

  it("allows only one free market-order replacement per day", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const task = initial.marketTasks[0];
    const first = replaceMarketOrder(seedFishingData, initial, task.id);
    const second = replaceMarketOrder(seedFishingData, first, first.marketTasks[1].id);

    expect(first.marketReplacementDay).toBe(initial.currentDay);
    expect(first.marketTasks[0].fishName).not.toBe(task.fishName);
    expect(second.marketTasks[1].fishName).toBe(first.marketTasks[1].fishName);
  });

  it("builds the daily pool from fish the current plan can actually encounter", () => {
    const state = createInitialState(seedFishingData, firstRandom);
    const candidates = new Set(getWeightedFishCandidates(seedFishingData, state).map((candidate) => candidate.fish.name));
    const tasks = createDailyTasks(seedFishingData, state, () => 0.42);

    expect(tasks).toHaveLength(3);
    expect(tasks.every((task) => candidates.has(task.fishName))).toBe(true);
    expect(tasks.every((task) => getMarketOrderReachability(seedFishingData, state, task).reachableNow || task.kind === "environment")).toBe(true);
  });

  it("upgrades the third daily slot to a learned behavior contract only after real proof exists", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const learned = {
      ...initial,
      sessionEvidence: [{
        id: "learned-follow",
        outcome: "landed" as const,
        venueId: 2,
        venueName: "第二淡水水域",
        pointName: "A 迎风浅滩",
        routeId: "open-lure" as const,
        routeLabel: "开阔边缘路亚",
        ecologyRevision: "S2-P1-R1",
        ecologyPhase: "迎风搜索窗",
        tackleId: initial.activeTackle,
        fishId: "proof-fish",
        speciesName: "候选鱼",
        weightKg: 1,
        displayQuality: "达标" as const,
        broadcastTier: "none" as const,
        behaviorProofs: ["nearshore-follow" as const],
        primaryContribution: "近岸及时跟随",
        contributionFactors: ["行为证明"],
        nextAction: "继续验证",
        createdAtDay: 1,
        createdAt: "2026-07-20T01:00:00.000Z"
      }]
    };
    const tasks = createDailyTasks(seedFishingData, learned, () => 0.42);

    expect(tasks[2]).toMatchObject({ kind: "behavior", needed: 1, requiredBehavior: "nearshore-follow", requiredRevision: undefined });
    expect(getMarketOrderReachability(seedFishingData, learned, tasks[2])).toMatchObject({ reachableNow: true });
  });

  it("adds an optional expert commission only after repeated route and behavior proof", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const speciesName = seedFishingData.fish_species[0].name;
    const evidenceBase = {
      outcome: "landed" as const,
      venueId: 2,
      venueName: "第二淡水水域",
      pointName: "A 迎风浅滩",
      routeId: "open-lure" as const,
      routeLabel: "开阔边缘路亚",
      ecologyRevision: "S2-P1-R1",
      ecologyPhase: "迎风搜索窗",
      tackleId: initial.activeTackle,
      speciesName,
      weightKg: 1,
      displayQuality: "达标" as const,
      broadcastTier: "none" as const,
      behaviorProofs: ["nearshore-follow" as const],
      primaryContribution: "近岸及时跟随",
      contributionFactors: ["行为证明"],
      nextAction: "继续验证",
      createdAtDay: 1
    };
    const learned = {
      ...initial,
      activeVenueId: 2,
      venuePlans: {
        ...initial.venuePlans,
        2: { venueId: 2, weightSegment: initial.activeSpot, pointId: "wind-flat", mapMode: "terrain" as const, overlays: { cover: true, points: false, hotspots: false }, strategy: initial.activeStrategy, routeId: "open-lure" as const, updatedAtDay: 1 }
      },
      sessionEvidence: [
        { ...evidenceBase, id: "route-proof-2", fishId: "proof-2", createdAt: "2026-07-21T01:00:00.000Z" },
        { ...evidenceBase, id: "route-proof-1", fishId: "proof-1", createdAt: "2026-07-20T01:00:00.000Z" }
      ]
    };
    const tasks = createDailyTasks(seedFishingData, learned, () => 0.42);
    const expert = tasks[3];

    expect(tasks.filter((task) => !task.optional)).toHaveLength(3);
    expect(expert).toMatchObject({ kind: "expert", optional: true, abandoned: false, needed: 1, requiredRouteId: "open-lure", requiredBehavior: "nearshore-follow" });
    expect(getMarketOrderReachability(seedFishingData, learned, expert)).toMatchObject({ reachableNow: true });

    const caught = castLine(seedFishingData, initial, firstRandom).state.creel[0];
    const eligibleFish = {
      ...caught,
      id: "expert-candidate",
      speciesName: expert.fishName,
      caughtAtDay: learned.currentDay,
      protectionReleased: true,
      captureContext: {
        evidenceRecordId: "expert-candidate-evidence",
        venueId: 2,
        venueName: "第二淡水水域",
        pointName: "A 迎风浅滩",
        routeId: "open-lure" as const,
        routeLabel: "开阔边缘路亚",
        ecologyRevision: "S2-P1-R1",
        ecologyPhase: "迎风搜索窗",
        tackleId: initial.activeTackle,
        behaviorProofs: ["nearshore-follow" as const],
        primaryContribution: "近岸及时跟随",
        contributionFactors: ["行为证明"]
      }
    };
    expect(getMarketOrderEligibility({ ...learned, marketTasks: tasks, creel: [eligibleFish] }, expert).eligible).toBe(true);
  });

  it("abandons an expert commission without changing base DAILY completion or rewards", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const expert = { ...initial.marketTasks[0], id: "expert-extra", kind: "expert" as const, optional: true, abandoned: false };
    const state = { ...initial, marketTasks: [...initial.marketTasks, expert] };
    const abandoned = abandonExpertOrder(state, expert.id);

    expect(abandoned.marketTasks.find((task) => task.id === expert.id)?.abandoned).toBe(true);
    expect(abandoned.marketTasks.filter((task) => !task.optional && task.completed)).toHaveLength(0);
    expect(abandoned.gold).toBe(state.gold);
    expect(abandoned.activityPoints).toBe(state.activityPoints);
    expect(abandoned.logs[0].message).toContain("不影响基础 DAILY");
  });

  it("does not consume the daily free replacement when an ecology revision invalidates an environment order", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const environmentTask = {
      ...initial.marketTasks[2],
      kind: "environment" as const,
      requiredRevision: "OLD-R1"
    };
    const state = {
      ...initial,
      marketReplacementDay: initial.currentDay,
      venuePlans: {
        ...initial.venuePlans,
        [initial.activeVenueId]: { ...initial.venuePlans[initial.activeVenueId], ecologyRevision: "NEW-R2" }
      },
      marketTasks: initial.marketTasks.map((task, index) => index === 2 ? environmentTask : task)
    };

    expect(getMarketOrderReachability(seedFishingData, state, environmentTask)).toMatchObject({ ecologyChanged: true, reachableNow: false });
    const replaced = replaceMarketOrder(seedFishingData, state, environmentTask.id);
    expect(replaced.marketTasks[2].fishName).not.toBe(environmentTask.fishName);
    expect(replaced.marketReplacementDay).toBe(initial.currentDay);
    expect(replaced.logs[0].message).toContain("环境变化无损替换");
  });
});
