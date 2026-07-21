import type {
  Basket,
  CastResult,
  CaughtFish,
  Consumption,
  FishingData,
  FishSpecies,
  FishingBehaviorProof,
  HookOptions,
  LogEntry,
  MarketTask,
  MarketTaskKind,
  PlayerState,
  Progression,
  ProgressState,
  Strategy,
  TacklePrice,
  TackleSet,
  VenueRouteId,
  WaterLayer,
  WeatherType
} from "./types";
import { fishBroadcastPrefix, fishQualityFromRoll } from "./fishQuality";
import { getV7RuntimeView, readV7RuntimeField, sampleV7RuntimeWeightKg } from "./v7RuntimeView";

const MAX_SPOTS = 10;
const AUTO_STOP_STAMINA = 10;
const AUTO_STOP_GOLD = 0;

export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function addLog(state: PlayerState, message: string, tone: LogEntry["tone"] = "system"): PlayerState {
  const entry: LogEntry = {
    id: createId("log"),
    at: new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    tone,
    message
  };
  return {
    ...state,
    logs: [entry, ...state.logs].slice(0, 80)
  };
}

export function pickRandom<T>(items: T[], random = Math.random): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

export function createInitialState(data: FishingData, random = Math.random): PlayerState {
  const firstTackle =
    data.tackle_sets.find((item) => item.weight_segment === 1 && item.strategy === "跑刀") ?? data.tackle_sets[0];
  const weather = pickRandom(data.weather_types, random);
  const levelOne = data.level_xp[0];
  const baseState: PlayerState = {
    level: 1,
    xp: 0,
    gold: 900,
    diamonds: 0,
    points: 0,
    stamina: levelOne?.stamina_cap ?? 500,
    energy: levelOne?.energy_cap ?? 1000,
    tickets: 3,
    activityPoints: 0,
    activityClaims: [],
    creel: [],
    sessionEvidence: [],
    migrationComparisons: [],
    routeReflections: [],
    proofReviews: [],
    proofSubmissions: [],
    initialLoopDirectionChoices: [],
    initialLoopActionReceipts: [],
    tacklePlanReturnRecords: [],
    initialLoopAdjudications: [],
    v7PlayerStudySubmissions: [],
    v7PlayerStudyAggregateResults: [],
    v7FormalContentAdjudications: [],
    v7FormalCalibrationSelections: [],
    v7FormalCalibrationEvidence: [],
    v7FormalCalibrationReviews: [],
    v7FormalConfigReleases: [],
    v7FormalDeploymentReceipts: [],
    v7FormalAudienceAssignments: [],
    v7FormalConfigArtifacts: [],
    v7RuntimeTelemetryPackages: [],
    v7RuntimeTelemetryUploadAttempts: [],
    v7RuntimeTelemetryIngestReceipts: [],
    v7RuntimeTelemetryAggregateResults: [],
    w5LureInventory: {
      "w5-open-candidate": {
        id: "w5-open-candidate",
        label: "通用拟饵（运行候选）",
        role: "universal",
        quantity: 2,
        unitCost: 24
      },
      "w5-cover-candidate": {
        id: "w5-cover-candidate",
        label: "低成本防挂替代（运行候选）",
        role: "low-cost-cover",
        quantity: 2,
        unitCost: 16
      }
    },
    w5LureTeachingProtectionUsed: false,
    sessionCostAdjustments: [],
    recoveryDecisions: [],
    ownedTackle: {
      [firstTackle.id]: {
        id: firstTackle.id,
        durability: 100,
        purchasedAtDay: 1
      }
    },
    currentDay: 1,
    currentWeather: weather,
    activeVenueId: 1,
    venuePlans: {
      1: {
        venueId: 1,
        weightSegment: 1,
        pointId: "reeds",
        mapMode: "terrain",
        overlays: { cover: true, points: false, hotspots: false },
        strategy: "跑刀",
        routeId: "familiar",
        updatedAtDay: 1
      }
    },
    activeSpot: 1,
    activeStrategy: "跑刀",
    activeTackle: firstTackle.id,
    progress: {
      1: { hours: 0, claimedStage: 0 }
    },
    marketTasks: [],
    logs: [],
    autoFishing: false
  };

  return addLog(
    {
      ...baseState,
      marketTasks: createDailyTasks(data, baseState, random)
    },
    `第 1 天开始，天气为${weather}。W1 已开放，初始跑刀套装已入库。`,
    "system"
  );
}

export function getLevelInfo(data: FishingData, xp: number) {
  return [...data.level_xp].reverse().find((level) => xp >= level.cumulative_xp) ?? data.level_xp[0];
}

export function getStaminaCap(data: FishingData, state: PlayerState): number {
  return getLevelInfo(data, state.xp).stamina_cap;
}

export function getEnergyCap(data: FishingData, state: PlayerState): number {
  return getLevelInfo(data, state.xp).energy_cap;
}

export function getBasket(data: FishingData, spot: number, strategy: Strategy): Basket {
  return (
    data.baskets.find((basket) => basket.weight_segment === spot && basket.strategy === strategy) ??
    data.baskets.find((basket) => basket.weight_segment === spot) ??
    data.baskets[0]
  );
}

export function getConsumption(data: FishingData, spot: number, strategy: Strategy): Consumption {
  return (
    data.consumption.find((item) => item.weight_segment === spot && item.strategy === strategy) ??
    data.consumption.find((item) => item.weight_segment === spot) ??
    data.consumption[0]
  );
}

export function getTacklePrice(data: FishingData, tackle: TackleSet): TacklePrice {
  return (
    data.tackle_prices.find((item) => item.weight_segment === tackle.weight_segment && item.strategy === tackle.strategy) ?? {
      id: `price-${tackle.id}`,
      weight_segment: tackle.weight_segment,
      strategy: tackle.strategy,
      price: Math.round(180 + tackle.weight_segment * 90 * (["跑刀", "稳健", "猛攻"].indexOf(tackle.strategy) + 1)),
      repair_price: Math.round(60 + tackle.weight_segment * 32)
    }
  );
}

export function getEffectiveRepairPrice(data: FishingData, state: PlayerState, tackle: TackleSet): number {
  const seedPrice = getTacklePrice(data, tackle).repair_price;
  if (state.activeRouteSession?.venueId !== 2) return seedPrice;
  const formal = readV7RuntimeField(getV7RuntimeView(state), "economy.repair_cost");
  return formal?.byStrategy[tackle.strategy] ?? seedPrice;
}

export function getProgression(data: FishingData, spot: number, strategy: Strategy): Progression {
  return (
    data.progression.find((item) => item.weight_segment === spot && item.strategy === strategy) ??
    data.progression.find((item) => item.weight_segment === spot) ??
    data.progression[0]
  );
}

export function getActiveTackle(data: FishingData, state: PlayerState): TackleSet {
  return (
    data.tackle_sets.find((item) => item.id === state.activeTackle) ??
    data.tackle_sets.find((item) => item.weight_segment === state.activeSpot && item.strategy === state.activeStrategy) ??
    data.tackle_sets[0]
  );
}

export function getMethodLayer(data: FishingData, method: string): WaterLayer {
  if (data.method_to_layer[method]) {
    return data.method_to_layer[method];
  }
  const match = Object.entries(data.method_to_layer).find(([keyword]) => method.includes(keyword));
  return match?.[1] ?? "surface";
}

export function isSpotUnlocked(state: PlayerState, spot: number): boolean {
  if (spot <= 1) {
    return true;
  }
  for (let segment = 1; segment < spot; segment += 1) {
    if ((state.progress[segment]?.claimedStage ?? 0) < 4) {
      return false;
    }
  }
  return true;
}

export function getSpotProgress(data: FishingData, state: PlayerState, spot: number) {
  const progress = state.progress[spot] ?? { hours: 0, claimedStage: 0 };
  const progression = getProgression(data, spot, state.activeStrategy);
  const nextStage = Math.min(4, progress.claimedStage + 1);
  const stage = progression.stages.find((item) => item.stage === nextStage) ?? progression.stages[3];
  const previousThreshold =
    progression.stages.find((item) => item.stage === progress.claimedStage)?.threshold_hours ?? 0;
  const range = Math.max(0.1, stage.threshold_hours - previousThreshold);
  const current = Math.max(0, progress.hours - previousThreshold);
  return {
    progress,
    nextStage,
    threshold: stage.threshold_hours,
    percent: progress.claimedStage >= 4 ? 100 : Math.max(0, Math.min(100, (current / range) * 100)),
    unlocked: isSpotUnlocked(state, spot)
  };
}

export interface WeightedFishCandidate {
  fish: FishSpecies;
  weight: number;
  weatherModifier: number;
  layerModifier: number;
}

export function getWeightedFishCandidates(
  data: FishingData,
  state: PlayerState,
  targetLayer?: WaterLayer
): WeightedFishCandidate[] {
  const basket = getBasket(data, state.activeSpot, state.activeStrategy);
  const tackle = getActiveTackle(data, state);
  const methodLayer = targetLayer ?? getMethodLayer(data, tackle.method);
  const sameSegment = data.fish_species.filter((fish) => fish.weight_segment === basket.weight_segment);
  const candidates = sameSegment.length > 0 ? sameSegment : data.fish_species;

  return candidates.map((fish) => {
    const weatherModifier = data.weather_modifiers[fish.temp_pref]?.[state.currentWeather] ?? 1;
    const layerModifier = data.water_layer_modifiers[fish.water_layer]?.[methodLayer] ?? 1;
    const valueRatio = Math.max(0.2, fish.expected_value / Math.max(1, basket.single_fish_value));
    return {
      fish,
      weight: Math.max(0.001, basket.fish_count * valueRatio * weatherModifier * layerModifier),
      weatherModifier,
      layerModifier
    };
  });
}

export function weightedPick(candidates: WeightedFishCandidate[], random = Math.random): WeightedFishCandidate {
  const total = candidates.reduce((sum, candidate) => sum + candidate.weight, 0);
  let cursor = random() * total;
  for (const candidate of candidates) {
    cursor -= candidate.weight;
    if (cursor <= 0) {
      return candidate;
    }
  }
  return candidates[candidates.length - 1];
}

export function getEnvironmentSummary(data: FishingData, state: PlayerState) {
  const tackle = getActiveTackle(data, state);
  const methodLayer = getMethodLayer(data, tackle.method);
  const candidates = getWeightedFishCandidates(data, state);
  const averageWeather = average(candidates.map((item) => item.weatherModifier));
  const averageLayer = average(candidates.map((item) => item.layerModifier));
  return {
    weather: state.currentWeather,
    methodLayer,
    layerLabel: data.layer_labels[methodLayer],
    weatherCoefficient: Number(averageWeather.toFixed(2)),
    layerCoefficient: Number(averageLayer.toFixed(2)),
    activityCoefficient: Number((averageWeather * averageLayer).toFixed(2)),
    pressure: state.currentWeather === "雨" ? "低压" : state.currentWeather === "高温" ? "偏高" : "稳定",
    wind: state.currentWeather === "雨" ? "东南 3级" : state.currentWeather === "低温" ? "北风 2级" : "微风"
  };
}

export function hookFish(
  data: FishingData,
  state: PlayerState,
  options: HookOptions = {},
  random = Math.random
): { state: PlayerState; result?: CastResult } {
  if (!isSpotUnlocked(state, state.activeSpot)) {
    return { state: addLog(state, `W${state.activeSpot} 尚未解锁，先完成前置钓点 4 阶段。`, "warning") };
  }

  const tackle = getActiveTackle(data, state);
  const owned = state.ownedTackle[tackle.id];
  if (!owned) {
    return { state: addLog(state, `需要先购买 ${tackle.rod} 套装。`, "warning") };
  }

  const consumption = getConsumption(data, state.activeSpot, state.activeStrategy);
  const totalCost = consumption.gold + consumption.ticket_cost;
  if (state.stamina < consumption.stamina) {
    return { state: addLog(state, "体力不足，无法抛竿。", "warning") };
  }
  if (state.gold < totalCost) {
    return { state: addLog(state, "货币不足，已拦截本次抛竿。", "warning") };
  }
  if (owned.durability < consumption.tackle_pct) {
    return { state: addLog(state, `${tackle.rod} 耐久不足，需要维修。`, "warning") };
  }

  const candidates = getWeightedFishCandidates(data, state, options.waterLayer);
  const picked = weightedPick(candidates, random);
  const levelInfo = getLevelInfo(data, state.xp);
  const segment = data.weight_segments.find((item) => item.id === picked.fish.weight_segment);
  const weightRoll = random();
  const formalWeightKg = state.activeRouteSession?.venueId === 2
    ? sampleV7RuntimeWeightKg(getV7RuntimeView(state), weightRoll)
    : null;
  const variance = 0.82 + weightRoll * 0.44;
  const weightKg = Number((formalWeightKg ?? Math.min(
    segment?.weight_limit ?? picked.fish.expected_weight_g / 1000,
    (picked.fish.expected_weight_g / 1000) * variance
  )).toFixed(2));
  const quality = fishQualityFromRoll(Math.min(1, random() + (options.qualityBonus ?? 0)));
  const price = Math.max(1, Math.round(weightKg * picked.fish.unit_price_kg * quality.priceFactor));
  const fish: CaughtFish = {
    id: createId("fish"),
    speciesName: picked.fish.name,
    qualityTier: quality.tier,
    displayQuality: quality.surface,
    broadcastTier: quality.broadcast,
    weightKg,
    lengthCm: Math.round(Math.sqrt(Math.max(0.1, weightKg)) * 36 + random() * 12),
    price,
    xp: levelInfo.xp_per_fish,
    cost: totalCost,
    weatherModifier: picked.weatherModifier,
    layerModifier: picked.layerModifier,
    waterLayer: picked.fish.water_layer,
    tempPref: picked.fish.temp_pref,
    caughtAtDay: state.currentDay,
    caughtAt: new Date().toISOString()
  };

  const nextOwned = {
    ...state.ownedTackle,
    [tackle.id]: {
      ...owned,
      durability: Number(Math.max(0, owned.durability - consumption.tackle_pct).toFixed(1))
    }
  };
  let nextState: PlayerState = {
    ...state,
    gold: state.gold - totalCost,
    stamina: Math.max(0, state.stamina - consumption.stamina),
    ownedTackle: nextOwned
  };

  nextState = addLog(
    nextState,
    options.concealIdentity
      ? `${options.pointName ? `${options.pointName}中鱼` : "抛竿中鱼"}：未知目标进入搏鱼，身份与精确量级将在上岸后揭示，成本 ${totalCost} 金币。`
      : `${fishBroadcastPrefix(fish.broadcastTier)}${options.pointName ? `${options.pointName}中鱼` : "抛竿中鱼"}：${fish.displayQuality}${fish.speciesName}，约 ${fish.weightKg}kg，进入搏鱼，成本 ${totalCost} 金币。`,
    "catch"
  );

  return {
    state: nextState,
    result: {
      fish,
      netGold: -totalCost,
      progressMessages: []
    }
  };
}

export function landHookedFish(
  data: FishingData,
  state: PlayerState,
  fish: CaughtFish
): { state: PlayerState; result: CastResult } {
  const levelBefore = state.level;
  const nextXp = state.xp + fish.xp;
  const nextLevelInfo = getLevelInfo(data, nextXp);
  const levelUp = nextLevelInfo.level > levelBefore;
  const fishingTime = data.fishing_time.find((item) => item.weight_segment === state.activeSpot);
  const hoursGained = Number((1 / Math.max(1, fishingTime?.fish_per_hour ?? 12)).toFixed(3));
  const progressResult = applyProgress(data, state, hoursGained);
  const rewardBudget = state.activeRouteSession?.venueId === 2
    ? readV7RuntimeField(getV7RuntimeView(state), "economy.reward_budget")
    : null;
  const requestedGrowthGold = (levelUp ? nextLevelInfo.level * 20 : 0) + progressResult.goldReward;
  const awardedGrowthGold = Math.min(requestedGrowthGold, rewardBudget?.oneTimeCap ?? requestedGrowthGold);
  let nextState: PlayerState = {
    ...state,
    xp: nextXp,
    level: nextLevelInfo.level,
    gold: state.gold + awardedGrowthGold,
    diamonds: state.diamonds + (levelUp ? 1 : 0) + progressResult.diamondReward,
    points: state.points + progressResult.pointReward,
    energy: Math.min(getEnergyCap(data, state), state.energy + Math.round(fish.xp * 0.15)),
    creel: [fish, ...state.creel],
    progress: progressResult.progress
  };
  nextState = addLog(
    nextState,
    `${fishBroadcastPrefix(fish.broadcastTier)}成功上岸 ${fish.displayQuality}${fish.speciesName}，${fish.weightKg}kg，已放入鱼护。`,
    "catch"
  );
  if (levelUp) {
    nextState = addLog(nextState, `升级到 Lv.${nextLevelInfo.level}，获得 ${nextLevelInfo.level * 20} 金币与 1 钻石。`, "progress");
  }
  for (const message of progressResult.messages) nextState = addLog(nextState, message, "progress");
  if (awardedGrowthGold < requestedGrowthGold) nextState = addLog(nextState, `正式奖励预算将本次一次性成长金币从 ${requestedGrowthGold} 限制为 ${awardedGrowthGold}。`, "warning");
  return {
    state: nextState,
    result: { fish, netGold: -fish.cost, progressMessages: progressResult.messages }
  };
}

export function castLine(data: FishingData, state: PlayerState, random = Math.random): { state: PlayerState; result?: CastResult } {
  const hooked = hookFish(data, state, {}, random);
  if (!hooked.result) return hooked;
  return landHookedFish(data, hooked.state, hooked.result.fish);
}

export function sellFish(data: FishingData, state: PlayerState, fishId: string): PlayerState {
  const fish = state.creel.find((item) => item.id === fishId);
  if (!fish) {
    return state;
  }
  const protectionReasons = getFishProtectionReasons(state, fish);
  if (protectionReasons.length > 0) {
    return addLog(state, `${fish.speciesName} 已受保护：${protectionReasons.join("、")}。先解除手动锁定或保留该成果。`, "warning");
  }
  const nextState = {
    ...state,
    gold: state.gold + fish.price,
    creel: state.creel.filter((item) => item.id !== fishId)
  };
  return addLog(nextState, `卖出 ${fish.speciesName}，入账 ${fish.price} 金币。`, "economy");
}

export function sellAllAvailableFish(data: FishingData, state: PlayerState): PlayerState {
  const available = state.creel.filter((fish) => getFishProtectionReasons(state, fish).length === 0);
  if (available.length === 0) {
    return addLog(state, "没有可出售的未保护鱼获。", "warning");
  }
  const income = available.reduce((sum, fish) => sum + fish.price, 0);
  const availableIds = new Set(available.map((fish) => fish.id));
  return addLog(
    {
      ...state,
      gold: state.gold + income,
      creel: state.creel.filter((fish) => !availableIds.has(fish.id))
    },
    `批量卖出 ${available.length} 条未保护鱼获，LOOP 基础售价入账 ${income} 金币。`,
    "economy"
  );
}

export function toggleFishLock(state: PlayerState, fishId: string): PlayerState {
  const fish = state.creel.find((item) => item.id === fishId);
  if (!fish) return state;
  const nextLocked = !fish.isLocked;
  return addLog({
    ...state,
    creel: state.creel.map((item) => item.id === fishId ? { ...item, isLocked: nextLocked } : item)
  }, `${fish.speciesName}已${nextLocked ? "手动锁定" : "解除手动锁定"}。`, "system");
}

export function toggleFishProtectionRelease(state: PlayerState, fishId: string): PlayerState {
  const fish = state.creel.find((item) => item.id === fishId);
  if (!fish) return state;
  const protectionReleased = !fish.protectionReleased;
  return addLog({
    ...state,
    creel: state.creel.map((item) => item.id === fishId ? { ...item, protectionReleased } : item)
  }, `${fish.speciesName}已${protectionReleased ? "显式解除系统保护，可进入出售或交付" : "恢复系统保护"}。`, "system");
}

export function getFishProtectionReasons(state: PlayerState, fish: CaughtFish): string[] {
  const reasons: string[] = [];
  if (fish.isLocked) reasons.push("手动锁定");
  if (!fish.protectionReleased) {
    if (fish.broadcastTier === "television") reasons.push("电视鱼");
    if (fish.broadcastTier === "superstar") reasons.push("超星");
    if (isFishProtectedByTask(state, fish.speciesName)) reasons.push("当前订单");

    if (fish.captureContext) {
      const speciesHistory = state.sessionEvidence
        .filter((record) => record.outcome === "landed" && record.speciesName === fish.speciesName && record.fishId)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      const firstSpeciesFishId = speciesHistory[0]?.fishId;
      if (firstSpeciesFishId ? firstSpeciesFishId === fish.id : !state.creel.some((item) => item.id !== fish.id && item.speciesName === fish.speciesName)) {
        reasons.push("首次图鉴样本");
      }
      if (speciesHistory.length) {
        const historicBest = Math.max(0, ...speciesHistory.map((record) => record.weightKg ?? 0));
        const recordHolder = speciesHistory.find((record) => (record.weightKg ?? 0) === historicBest)?.fishId;
        if (recordHolder === fish.id) reasons.push("个人纪录");
      } else {
        const peers = state.creel.filter((item) => item.id !== fish.id && item.speciesName === fish.speciesName);
        if (peers.every((item) => item.weightKg < fish.weightKg)) reasons.push("个人纪录");
      }

      const contentRole = fish.captureContext.contentRole;
      if (contentRole) {
        const firstRoleFishId = [...state.sessionEvidence]
          .filter((record) => record.outcome === "landed" && record.contentRole === contentRole && record.fishId)
          .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0]?.fishId;
        if (firstRoleFishId === fish.id) reasons.push(contentRole === "w5-tail-candidate" ? "首次 W5 尾部样本" : "首次 W5 普通目标样本");
      }
    }
  }
  return reasons;
}

export function getCreelSaleSummary(state: PlayerState): {
  saleable: CaughtFish[];
  protected: Array<{ fish: CaughtFish; reasons: string[] }>;
  totalGold: number;
} {
  const saleable: CaughtFish[] = [];
  const protectedFish: Array<{ fish: CaughtFish; reasons: string[] }> = [];
  for (const fish of state.creel) {
    const reasons = getFishProtectionReasons(state, fish);
    if (reasons.length > 0) protectedFish.push({ fish, reasons });
    else saleable.push(fish);
  }
  return {
    saleable,
    protected: protectedFish,
    totalGold: saleable.reduce((sum, fish) => sum + fish.price, 0)
  };
}

export function buyTackle(data: FishingData, state: PlayerState, tackleId: string): PlayerState {
  const tackle = data.tackle_sets.find((item) => item.id === tackleId);
  if (!tackle) {
    return state;
  }
  if (state.ownedTackle[tackle.id]) {
    return {
      ...addLog(state, `已切换到 ${tackle.rod}。`, "system"),
      activeTackle: tackle.id,
      activeStrategy: tackle.strategy
    };
  }

  const price = getTacklePrice(data, tackle);
  if (state.gold < price.price) {
    return addLog(state, "货币不足，无法购买该钓具套。", "warning");
  }

  return addLog(
    {
      ...state,
      gold: state.gold - price.price,
      activeTackle: tackle.id,
      activeStrategy: tackle.strategy,
      ownedTackle: {
        ...state.ownedTackle,
        [tackle.id]: {
          id: tackle.id,
          durability: 100,
          purchasedAtDay: state.currentDay
        }
      }
    },
    `购买并装备 ${tackle.rod}，花费 ${price.price} 金币。`,
    "economy"
  );
}

export function repairTackle(data: FishingData, state: PlayerState, tackleId: string): PlayerState {
  const tackle = data.tackle_sets.find((item) => item.id === tackleId);
  const owned = tackle ? state.ownedTackle[tackle.id] : undefined;
  if (!tackle || !owned) {
    return state;
  }
  const repairPrice = getEffectiveRepairPrice(data, state, tackle);
  if (state.gold < repairPrice) {
    return addLog(state, "货币不足，无法维修。", "warning");
  }
  const adjustment = state.activeRouteSession ? {
    id: `repair-payment-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sessionId: state.activeRouteSession.id,
    kind: "repair-payment" as const,
    amount: repairPrice,
    tackleId: tackle.id,
    createdAtDay: state.currentDay,
    createdAt: new Date().toISOString()
  } : null;
  return addLog(
    {
      ...state,
      gold: state.gold - repairPrice,
      sessionCostAdjustments: adjustment
        ? [adjustment, ...(state.sessionCostAdjustments ?? [])].slice(0, 80)
        : (state.sessionCostAdjustments ?? []),
      ownedTackle: {
        ...state.ownedTackle,
        [tackle.id]: {
          ...owned,
          durability: 100
        }
      }
    },
    `维修 ${tackle.rod}，实际支付 ${repairPrice} 金币${adjustment ? "，已计入当前 Session 调节账" : ""}。`,
    "economy"
  );
}

export function selectSpot(state: PlayerState, spot: number): PlayerState {
  if (!isSpotUnlocked(state, spot)) {
    return addLog(state, `W${spot} 尚未解锁。`, "warning");
  }
  return addLog({ ...state, activeSpot: spot }, `切换到 W${spot} 钓点。`, "system");
}

export function selectStrategy(data: FishingData, state: PlayerState, strategy: Strategy): PlayerState {
  const preferredTackle = data.tackle_sets.find(
    (item) => item.weight_segment === state.activeSpot && item.strategy === strategy && state.ownedTackle[item.id]
  );
  return addLog(
    {
      ...state,
      activeStrategy: strategy,
      activeTackle: preferredTackle?.id ?? state.activeTackle
    },
    `策略切换为${strategy}，中鱼概率与净收益将重新计算。`,
    "system"
  );
}

export function advanceDay(data: FishingData, state: PlayerState, random = Math.random): PlayerState {
  const nextDay = state.currentDay + 1;
  const weather = pickRandom(data.weather_types, random);
  const staminaCap = getStaminaCap(data, state);
  const nextState = {
    ...state,
    currentDay: nextDay,
    currentWeather: weather,
    stamina: Math.min(staminaCap, state.stamina + Math.round(staminaCap * 0.25)),
    activityPoints: 0,
    activityClaims: [],
    marketTasks: []
  };
  return addLog(
    {
      ...nextState,
      marketTasks: createDailyTasks(data, nextState, random)
    },
    `推进到第 ${nextDay} 天，天气刷新为${weather}，鱼市任务已更新。`,
    "system"
  );
}

export function completeTask(state: PlayerState, taskId: string): PlayerState {
  return deliverMarketOrder(state, taskId);
}

export interface MarketOrderEligibility {
  eligible: boolean;
  label: string;
  reason: string;
  eligibleFish: CaughtFish[];
  selectedFish: CaughtFish[];
  blockedCount: number;
  loopGold: number;
  dailyGold: number;
  activityPoints: number;
  incrementRate: number;
}

export interface MarketOrderReachability {
  reachableNow: boolean;
  label: string;
  reason: string;
  ecologyChanged: boolean;
}

const DAILY_INCREMENT_RATE: Record<MarketTaskKind, number> = {
  inventory: 0.15,
  target: 0.28,
  environment: 0.35,
  behavior: 0.55,
  expert: 0.55
};

export function fishingBehaviorProofLabel(proof: FishingBehaviorProof): string {
  if (proof === "structure-escape") return "结构离障恢复";
  return "近岸转向及时跟随";
}

export function getMarketOrderEligibility(state: PlayerState, task: MarketTask): MarketOrderEligibility {
  const kind = task.kind ?? "inventory";
  const publishedAtDay = task.publishedAtDay ?? task.day;
  const candidates = state.creel.filter((fish) => fish.speciesName === task.fishName);
  const eligibleFish = candidates.filter((fish) => {
    if (task.abandoned) return false;
    const protectedReasons = getFishProtectionReasons(state, fish).filter((reason) => reason !== "当前订单");
    if (protectedReasons.length > 0) return false;
    if (kind === "target" && fish.caughtAtDay < publishedAtDay) return false;
    if (kind === "environment" && fish.captureContext?.ecologyRevision !== task.requiredRevision) return false;
    if (kind === "behavior" || kind === "expert") {
      return fish.caughtAtDay >= publishedAtDay && Boolean(
        task.requiredBehavior
        && fish.captureContext?.behaviorProofs?.includes(task.requiredBehavior)
        && (kind !== "expert" || !task.requiredRouteId || fish.captureContext?.routeId === task.requiredRouteId)
      );
    }
    return true;
  }).sort((a, b) => a.price - b.price || a.caughtAtDay - b.caughtAtDay);
  const selectedFish = eligibleFish.slice(0, task.needed);
  const incrementRate = DAILY_INCREMENT_RATE[kind];
  const loopGold = selectedFish.reduce((sum, fish) => sum + fish.price, 0);
  const dailyGold = Math.round(loopGold * incrementRate);
  const eligible = selectedFish.length >= task.needed;
  const requirement = kind === "inventory"
    ? "鱼护库存可用（允许订单发布前鱼获）"
    : kind === "target"
      ? `需 DAY ${publishedAtDay} 后捕获`
      : kind === "environment"
        ? `需生态版本 ${task.requiredRevision ?? "未指定"}`
        : task.requiredBehavior
          ? task.requiredRouteId
            ? `需发布后在${marketRouteLabel(task.requiredRouteId)}捕获并证明：${fishingBehaviorProofLabel(task.requiredBehavior)}`
            : `需发布后捕获并证明：${fishingBehaviorProofLabel(task.requiredBehavior)}`
          : "需发布后捕获并带有指定行为证据";
  return {
    eligible,
    label: eligible ? "现在可交付" : `${selectedFish.length}/${task.needed} 条符合`,
    reason: requirement,
    eligibleFish,
    selectedFish,
    blockedCount: candidates.length - eligibleFish.length,
    loopGold,
    dailyGold,
    activityPoints: task.rewardPoints,
    incrementRate
  };
}

export function getMarketOrderReachability(data: FishingData, state: PlayerState, task: MarketTask): MarketOrderReachability {
  if (task.abandoned) {
    return {
      reachableNow: false,
      label: "已放弃 · 不影响基础",
      reason: "专家委托没有连续或 DAILY 基础惩罚",
      ecologyChanged: false
    };
  }
  if (task.requiredRouteId) {
    const activeRouteId = state.venuePlans[state.activeVenueId]?.routeId;
    if (state.activeVenueId !== 2 || activeRouteId !== task.requiredRouteId) {
      return {
        reachableNow: false,
        label: `切回${marketRouteLabel(task.requiredRouteId)}`,
        reason: "专家委托只读取已独立证明路线上的发布后结果",
        ecologyChanged: false
      };
    }
  }
  const currentCandidates = new Set(getWeightedFishCandidates(data, state).map((candidate) => candidate.fish.name));
  const speciesReachable = currentCandidates.has(task.fishName);
  const currentRevision = state.venuePlans[state.activeVenueId]?.ecologyRevision;
  const ecologyChanged = task.kind === "environment" && Boolean(task.requiredRevision && currentRevision && task.requiredRevision !== currentRevision);
  if (ecologyChanged) {
    return {
      reachableNow: false,
      label: "环境已变化 · 可无损替换",
      reason: `订单版本 ${task.requiredRevision}，当前版本 ${currentRevision}`,
      ecologyChanged: true
    };
  }
  if (!speciesReachable) {
    return {
      reachableNow: false,
      label: "当前方案不可达",
      reason: "切换到已解锁且能遇见该鱼的成长段或方案",
      ecologyChanged: false
    };
  }
  if (task.kind === "environment" && !task.requiredRevision) {
    return {
      reachableNow: false,
      label: "等待生态快照",
      reason: "环境订单尚未绑定接单时 revision",
      ecologyChanged: false
    };
  }
  if ((task.kind === "behavior" || task.kind === "expert") && !task.requiredBehavior) {
    return {
      reachableNow: false,
      label: "等待行为模板",
      reason: "订单尚未绑定可验证的真实行为",
      ecologyChanged: false
    };
  }
  if (task.requiredBehavior && !state.sessionEvidence.some((record) => record.behaviorProofs?.includes(task.requiredBehavior!))) {
    return {
      reachableNow: false,
      label: "行为尚未独立证明",
      reason: `先在正常 Session 中证明：${fishingBehaviorProofLabel(task.requiredBehavior)}`,
      ecologyChanged: false
    };
  }
  return {
    reachableNow: true,
    label: "当前方案可达",
    reason: "当前成长段与钓组存在真实候选鱼",
    ecologyChanged: false
  };
}

export function deliverMarketOrder(state: PlayerState, taskId: string): PlayerState {
  const task = state.marketTasks.find((item) => item.id === taskId);
  if (!task || task.completed || task.abandoned) return state;
  const eligibility = getMarketOrderEligibility(state, task);
  if (!eligibility.eligible) {
    return addLog(state, `${task.fishName} 订单尚不可交付：${eligibility.label}；${eligibility.reason}。`, "warning");
  }
  const fishIds = eligibility.selectedFish.map((fish) => fish.id);
  const removeIds = new Set(fishIds);
  const rewardBudget = state.activeRouteSession?.venueId === 2
    ? readV7RuntimeField(getV7RuntimeView(state), "economy.reward_budget")
    : null;
  const dailyAlreadyPaid = state.marketTasks.reduce((sum, item) => sum + (item.ledger?.completedAtDay === state.currentDay ? item.ledger.dailyGold : 0), 0);
  const remainingDailyBudget = rewardBudget ? Math.max(0, rewardBudget.dailyCap - dailyAlreadyPaid) : eligibility.dailyGold;
  const ledger = {
    loopGold: eligibility.loopGold,
    dailyGold: Math.min(eligibility.dailyGold, remainingDailyBudget),
    activityPoints: eligibility.activityPoints,
    fishIds,
    completedAtDay: state.currentDay,
    sessionId: state.activeRouteSession?.id,
    runtimeConfigRevision: rewardBudget ? getV7RuntimeView(state).configRevision : undefined,
    runtimeDailyBudget: rewardBudget?.dailyCap,
    runtimeDailyBudgetUsedAfter: rewardBudget ? dailyAlreadyPaid + Math.min(eligibility.dailyGold, remainingDailyBudget) : undefined
  };
  return addLog({
    ...state,
    gold: state.gold + ledger.loopGold + ledger.dailyGold,
    activityPoints: Math.min(100, state.activityPoints + ledger.activityPoints),
    creel: state.creel.filter((fish) => !removeIds.has(fish.id)),
    marketTasks: state.marketTasks.map((item) => item.id === taskId ? { ...item, completed: true, ledger } : item)
  }, `订单交付：LOOP ${ledger.loopGold} + DAILY ${ledger.dailyGold}；活跃度另计 +${ledger.activityPoints}。`, "economy");
}

export function replaceMarketOrder(data: FishingData, state: PlayerState, taskId: string): PlayerState {
  const task = state.marketTasks.find((item) => item.id === taskId);
  if (!task || task.completed || task.abandoned) return state;
  if (task.kind === "expert") {
    return addLog(state, "专家委托不占基础替换次数；可以直接无惩罚放弃。", "system");
  }
  const currentRevision = state.venuePlans[state.activeVenueId]?.ecologyRevision;
  const ecologyChanged = task.kind === "environment" && Boolean(task.requiredRevision && currentRevision && task.requiredRevision !== currentRevision);
  if (!ecologyChanged && state.marketReplacementDay === state.currentDay) {
    return addLog(state, "今日一次免费订单替换已经使用。", "warning");
  }
  const usedNames = new Set(state.marketTasks.filter((item) => item.id !== taskId).map((item) => item.fishName));
  const replacement = getWeightedFishCandidates(data, state)
    .map((candidate) => candidate.fish)
    .find((fish) => !usedNames.has(fish.name) && fish.name !== task.fishName);
  if (!replacement) return addLog(state, "当前没有可用的替换订单。", "warning");
  return addLog({
    ...state,
    marketReplacementDay: ecologyChanged ? state.marketReplacementDay : state.currentDay,
    marketTasks: state.marketTasks.map((item) => item.id === taskId ? {
      ...item,
      fishName: replacement.name,
      requiredRevision: item.kind === "environment" ? state.venuePlans[state.activeVenueId]?.ecologyRevision : item.requiredRevision,
      replacementUsed: true
    } : item)
  }, `${ecologyChanged ? "环境变化无损" : "免费"}替换订单：${task.fishName} → ${replacement.name}。`, "system");
}

export function clearLogs(state: PlayerState): PlayerState {
  return { ...state, logs: [] };
}

export function shouldAutoStop(state: PlayerState): boolean {
  return state.stamina < AUTO_STOP_STAMINA || state.gold < AUTO_STOP_GOLD;
}

export function estimateHourlyNet(data: FishingData, state: PlayerState): number {
  const basket = getBasket(data, state.activeSpot, state.activeStrategy);
  const consumption = getConsumption(data, state.activeSpot, state.activeStrategy);
  const fishingTime = data.fishing_time.find((item) => item.weight_segment === state.activeSpot);
  const castsPerHour = (fishingTime?.fish_per_hour ?? 12) * (fishingTime?.final_success_rate ?? 0.7);
  return Math.round((basket.single_fish_value - consumption.gold - consumption.ticket_cost) * castsPerHour);
}

export function isFishProtectedByTask(state: PlayerState, speciesName: string): boolean {
  return state.marketTasks.some((task) => !task.completed && !task.abandoned && task.fishName === speciesName);
}

export function abandonExpertOrder(state: PlayerState, taskId: string): PlayerState {
  const task = state.marketTasks.find((item) => item.id === taskId);
  if (!task || task.kind !== "expert" || task.completed || task.abandoned) return state;
  return addLog({
    ...state,
    marketTasks: state.marketTasks.map((item) => item.id === taskId ? { ...item, abandoned: true } : item)
  }, `已放弃专家委托：${task.fishName}；不影响基础 DAILY、活跃或连续记录。`, "system");
}

export function createDailyTasks(data: FishingData, state: PlayerState, random = Math.random): MarketTask[] {
  const pool = getWeightedFishCandidates(data, state).map((candidate) => candidate.fish);
  const selectable = [...pool];
  const selected: FishSpecies[] = [];
  while (selectable.length > 0 && selected.length < 3) {
    const index = Math.min(selectable.length - 1, Math.floor(random() * selectable.length));
    selected.push(...selectable.splice(index, 1));
  }
  const learnedBehavior = state.sessionEvidence
    .flatMap((record) => record.behaviorProofs ?? [])
    .find((proof, index, proofs) => proofs.indexOf(proof) === index);
  const kinds: MarketTaskKind[] = ["inventory", "target", learnedBehavior ? "behavior" : "environment"];
  const baseTasks = selected.map((fish, index) => ({
    id: `task-${state.currentDay}-${index}-${fish.name}`,
    day: state.currentDay,
    kind: kinds[index],
    fishName: fish.name,
    needed: index === 0 || kinds[index] === "behavior" || kinds[index] === "expert" ? 1 : 2,
    rewardGold: Math.max(80, fish.expected_value * (index + 2)),
    rewardPoints: 40 + index * 30,
    completed: false,
    publishedAtDay: state.currentDay,
    requiredRevision: kinds[index] === "environment" ? state.venuePlans[state.activeVenueId]?.ecologyRevision : undefined,
    requiredBehavior: kinds[index] === "behavior" ? learnedBehavior : undefined,
    replacementUsed: false
  }));
  const expertProof = findExpertRouteProof(state);
  if (!expertProof) return baseTasks;
  const expertFish = data.fish_species.find((fish) => fish.name === expertProof.speciesName) ?? selected[0];
  if (!expertFish) return baseTasks;
  return [...baseTasks, {
    id: `task-${state.currentDay}-expert-${expertProof.routeId}-${expertFish.name}`,
    day: state.currentDay,
    kind: "expert",
    fishName: expertFish.name,
    needed: 1,
    rewardGold: Math.max(120, expertFish.expected_value * 4),
    rewardPoints: 30,
    completed: false,
    publishedAtDay: state.currentDay,
    requiredBehavior: expertProof.behavior,
    requiredRouteId: expertProof.routeId,
    optional: true,
    abandoned: false,
    replacementUsed: false
  }];
}

function findExpertRouteProof(state: PlayerState): { routeId: VenueRouteId; behavior: FishingBehaviorProof; speciesName: string } | null {
  for (const routeId of ["open-lure", "cover-attack"] as const) {
    const landed = state.sessionEvidence.filter((record) => record.venueId === 2 && record.routeId === routeId && record.outcome === "landed");
    if (landed.length < 2) continue;
    const proofRecord = landed.find((record) => record.behaviorProofs?.length && record.speciesName);
    const behavior = proofRecord?.behaviorProofs?.[0];
    if (proofRecord?.speciesName && behavior) return { routeId, behavior, speciesName: proofRecord.speciesName };
  }
  return null;
}

function marketRouteLabel(routeId: VenueRouteId): string {
  if (routeId === "open-lure") return "开阔边缘路亚";
  if (routeId === "cover-attack") return "遮蔽物猛攻";
  return "熟悉鱼经营";
}

export function getUnlockedSpotCount(state: PlayerState): number {
  let count = 1;
  for (let spot = 2; spot <= MAX_SPOTS; spot += 1) {
    if (isSpotUnlocked(state, spot)) {
      count = spot;
    }
  }
  return count;
}

function applyProgress(
  data: FishingData,
  state: PlayerState,
  hoursGained: number
): {
  progress: Record<number, ProgressState>;
  goldReward: number;
  pointReward: number;
  diamondReward: number;
  messages: string[];
} {
  const current = state.progress[state.activeSpot] ?? { hours: 0, claimedStage: 0 };
  const nextCurrent = {
    ...current,
    hours: Number((current.hours + hoursGained).toFixed(3))
  };
  const progression = getProgression(data, state.activeSpot, state.activeStrategy);
  let claimedStage = nextCurrent.claimedStage;
  let goldReward = 0;
  let pointReward = 0;
  let diamondReward = 0;
  const messages: string[] = [];

  for (const stage of progression.stages) {
    if (stage.stage > claimedStage && nextCurrent.hours >= stage.threshold_hours) {
      claimedStage = stage.stage;
      goldReward += stage.gold_reward;
      pointReward += stage.point_reward;
      diamondReward += stage.diamond_reward;
      messages.push(
        `W${state.activeSpot} 阶段 ${stage.stage}/4 完成，奖励 ${stage.gold_reward} 金币、${stage.point_reward} 积分。`
      );
      if (stage.stage === 4 && state.activeSpot < MAX_SPOTS) {
        messages.push(`W${state.activeSpot + 1} 已解锁。`);
      }
    }
  }

  return {
    progress: {
      ...state.progress,
      [state.activeSpot]: {
        hours: nextCurrent.hours,
        claimedStage
      },
      ...(claimedStage >= 4 && state.activeSpot < MAX_SPOTS && !state.progress[state.activeSpot + 1]
        ? { [state.activeSpot + 1]: { hours: 0, claimedStage: 0 } }
        : {})
    },
    goldReward,
    pointReward,
    diamondReward,
    messages
  };
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 1;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
