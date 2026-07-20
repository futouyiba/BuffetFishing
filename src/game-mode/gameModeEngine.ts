import { addLog, createId, getConsumption, getTacklePrice, landHookedFish } from "../domain/engine";
import { normalizeCaughtFishQuality } from "../domain/fishQuality";
import type { CaughtFish, FishContentRole, FishingBehaviorProof, FishingData, PlayerState, SessionEvidenceRecord, TackleSet, VenuePlan, VenueRouteId, WeatherType } from "../domain/types";
import type { AdventureFightResult } from "./fightSession";

export interface VenueResumeContext {
  ecologyRevision: string;
  ecologyPhase: string;
  currentDay: number;
  blockedReason?: string;
}

export interface VenueResumeDecision {
  status: "new" | "ready" | "changed" | "blocked";
  action: "continue" | "adjust" | "recover";
  label: string;
  changedSince: string[];
}

export interface TackleBudgetSnapshot {
  purchasePrice: number;
  remainingGold: number;
  baselineRecoveryPack: number;
  operatingReserve: number;
  meetsBrp: boolean;
  meetsOr: boolean;
  estimatedAttemptsAfterPurchase: number;
}

export interface AdventureSettlement {
  id: string;
  kind: "success" | "failure";
  title: string;
  venueName: string;
  pointName: string;
  routeLabel: string;
  fish?: CaughtFish;
  failureType?: string;
  primaryCause?: string;
  primaryContribution: string;
  contributionFactors: string[];
  operationAdvice: string;
  configurationAdvice?: string;
  retryCost: string;
  eventRetained: boolean;
}

export type W5PresentationResolution = "effective-bite" | "refused";

export interface W5PresentationDecision {
  resolution: W5PresentationResolution;
  signal: string;
  evidence: string;
  nextAction: string;
}

export type EvidenceProofStage = "not-started" | "collecting" | "runtime-candidate";

export interface SecondVenueProofStatus {
  migration: {
    stage: EvidenceProofStage;
    evidenceTypes: string[];
    hasContrast: boolean;
    hasRevisionOrRegionCorrection: boolean;
    summary: string;
  };
  route: {
    stage: EvidenceProofStage;
    routeId: VenueRouteId | null;
    routeLabel: string;
    standardSession: boolean;
    repeatableResult: boolean;
    recoveryAfterFailure: boolean;
    playerExplanation: "unverified";
    landedCount: number;
    failedCount: number;
    summary: string;
  };
}

export const W5_STRIKE_WINDOW_MS = 1400;

export function resolveW5StrikeFeedback(strikeTimingMs: number): {
  quality: "shallow" | "normal" | "firm";
  label: "浅钩" | "正常" | "牢固";
  slackGraceMultiplier: number;
} {
  if (strikeTimingMs <= 450) return { quality: "firm", label: "牢固", slackGraceMultiplier: 1.18 };
  if (strikeTimingMs <= 950) return { quality: "normal", label: "正常", slackGraceMultiplier: 1 };
  return { quality: "shallow", label: "浅钩", slackGraceMultiplier: 0.82 };
}

export const ACTIVITY_MILESTONES = [
  { points: 20, label: "晨钓补给", reward: "门票 +1" },
  { points: 50, label: "协会津贴", reward: "金币 +180" },
  { points: 80, label: "全天勋章", reward: "钻石 +1" }
] as const;

export function getSecondVenueProofStatus(state: PlayerState): SecondVenueProofStatus {
  const evidence = [...(state.sessionEvidence ?? [])]
    .filter((record) => record.venueId === 2)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const landed = evidence.filter((record) => record.outcome === "landed");
  const evidenceTypes = [
    landed.length ? "鱼获样本" : null,
    evidence.some((record) => record.behaviorProofs?.length) ? "搏鱼行为" : null,
    evidence.some((record) => record.outcome === "failed") ? "失败原因链" : null,
    new Set(evidence.map((record) => `${record.ecologyRevision} · ${record.ecologyPhase}`)).size > 1 ? "生态变化" : null
  ].filter((item): item is string => Boolean(item));
  const hasContrast = evidence.some((record, index) => evidence.slice(index + 1).some((next) => (
    record.pointName !== next.pointName
    || record.ecologyRevision !== next.ecologyRevision
    || record.ecologyPhase !== next.ecologyPhase
    || record.outcome !== next.outcome
  )));
  const hasRevisionOrRegionCorrection = evidence.some((record, index) => {
    if (record.outcome !== "landed") return false;
    return evidence.slice(0, index).some((earlier) => (
      earlier.pointName !== record.pointName
      || earlier.ecologyRevision !== record.ecologyRevision
      || earlier.ecologyPhase !== record.ecologyPhase
    ));
  });
  const migrationReady = evidenceTypes.length >= 2 && hasContrast && hasRevisionOrRegionCorrection;
  const migrationStage: EvidenceProofStage = evidence.length === 0 ? "not-started" : migrationReady ? "runtime-candidate" : "collecting";

  const routeCandidates = (["open-lure", "cover-attack"] as const).map((routeId) => {
    const routeEvidence = evidence.filter((record) => record.routeId === routeId);
    const routeLanded = routeEvidence.filter((record) => record.outcome === "landed");
    const routeFailed = routeEvidence.filter((record) => record.outcome === "failed");
    const recoveryAfterFailure = routeEvidence.some((record, index) => (
      record.outcome === "landed" && routeEvidence.slice(0, index).some((earlier) => earlier.outcome === "failed")
    ));
    const positiveRewardIndependentResults = routeLanded.filter((record) => (
      (record.sessionNetLoop ?? Number.NEGATIVE_INFINITY) > 0 && (record.oneTimeRewardGold ?? 0) === 0
    )).length;
    return {
      routeId,
      routeLabel: routeEvidence.at(-1)?.routeLabel ?? routeLabelForId(routeId),
      landedCount: routeLanded.length,
      failedCount: routeFailed.length,
      positiveRewardIndependentResults,
      recoveryAfterFailure,
      score: routeLanded.length * 3 + Number(recoveryAfterFailure) * 2 + routeFailed.length
    };
  }).sort((a, b) => b.score - a.score);
  const bestRoute = routeCandidates[0];
  const hasRouteEvidence = Boolean(bestRoute && bestRoute.score > 0);
  const standardSession = Boolean(bestRoute && bestRoute.landedCount >= 1);
  const repeatableResult = Boolean(bestRoute && bestRoute.positiveRewardIndependentResults >= 2);
  const recoveryAfterFailure = Boolean(bestRoute?.recoveryAfterFailure);
  const routeRuntimeReady = standardSession && repeatableResult && recoveryAfterFailure;
  const routeStage: EvidenceProofStage = !hasRouteEvidence ? "not-started" : routeRuntimeReady ? "runtime-candidate" : "collecting";

  return {
    migration: {
      stage: migrationStage,
      evidenceTypes,
      hasContrast,
      hasRevisionOrRegionCorrection,
      summary: migrationReady
        ? "已形成两类以上证据、对照与一次区域/生态变化后的运行修正候选。"
        : evidence.length
          ? "已有第二水域证据，仍需补齐对照或区域/生态变化后的有效修正。"
          : "尚未在第二水域留下迁移证据。"
    },
    route: {
      stage: routeStage,
      routeId: hasRouteEvidence ? bestRoute.routeId : null,
      routeLabel: hasRouteEvidence ? bestRoute.routeLabel : "尚未选择证明路线",
      standardSession,
      repeatableResult,
      recoveryAfterFailure,
      playerExplanation: "unverified",
      landedCount: hasRouteEvidence ? bestRoute.landedCount : 0,
      failedCount: hasRouteEvidence ? bestRoute.failedCount : 0,
      summary: routeRuntimeReady
        ? "标准 Session、重复结果与失败恢复已形成运行候选；玩家对收益、风险和目标的独立复述仍待验证。"
        : hasRouteEvidence
          ? "路线已有真实 Session，仍需补重复净结果或失败后的恢复证据。"
          : "尚未形成非熟悉路线的标准 Session。"
    }
  };
}

export function normalizeAdventureState(state: PlayerState): PlayerState {
  const legacyState = state as PlayerState & {
    activeVenueId?: number;
    venuePlans?: Record<number, VenuePlan>;
  };
  const activeVenueId = positiveInteger(legacyState.activeVenueId) ?? positiveInteger(state.activeSpot) ?? 1;
  const venuePlans = { ...(legacyState.venuePlans ?? {}) };
  venuePlans[activeVenueId] = normalizeVenuePlan(
    venuePlans[activeVenueId],
    activeVenueId,
    state.activeSpot,
    state.activeStrategy,
    state.currentDay
  );
  return {
    ...state,
    tickets: state.tickets ?? 3,
    activityPoints: state.activityPoints ?? 0,
    activityClaims: state.activityClaims ?? [],
    creel: (state.creel ?? []).map(normalizeCaughtFishQuality),
    sessionEvidence: state.sessionEvidence ?? [],
    activeVenueId,
    venuePlans
  };
}

export function getVenuePlan(state: PlayerState, venueId: number): VenuePlan {
  return normalizeVenuePlan(
    state.venuePlans?.[venueId],
    venueId,
    state.activeSpot,
    state.activeStrategy,
    state.currentDay
  );
}

export function updateVenuePlan(
  state: PlayerState,
  venueId: number,
  patch: Partial<Omit<VenuePlan, "venueId">>
): PlayerState {
  const current = getVenuePlan(state, venueId);
  const next: VenuePlan = {
    ...current,
    ...patch,
    overlays: patch.overlays ? { ...current.overlays, ...patch.overlays } : current.overlays,
    venueId,
    updatedAtDay: state.currentDay
  };
  const isActive = state.activeVenueId === venueId;
  return {
    ...state,
    activeSpot: isActive ? next.weightSegment : state.activeSpot,
    activeStrategy: isActive ? next.strategy : state.activeStrategy,
    venuePlans: { ...state.venuePlans, [venueId]: next }
  };
}

export function activateVenuePlan(state: PlayerState, venueId: number, weather: WeatherType): PlayerState {
  const plan = getVenuePlan(state, venueId);
  return {
    ...state,
    activeVenueId: venueId,
    activeSpot: plan.weightSegment,
    activeStrategy: plan.strategy,
    currentWeather: weather,
    venuePlans: { ...state.venuePlans, [venueId]: plan }
  };
}

export function evaluateVenueResume(plan: VenuePlan, context: VenueResumeContext): VenueResumeDecision {
  if (context.blockedReason) {
    return {
      status: "blocked",
      action: "recover",
      label: "先恢复资源",
      changedSince: [context.blockedReason]
    };
  }

  if (!plan.ecologyRevision || !plan.ecologyPhase) {
    return {
      status: "new",
      action: "adjust",
      label: "建立当前计划",
      changedSince: ["尚未锁定当前生态与证据快照"]
    };
  }

  const changedSince: string[] = [];
  if (plan.ecologyRevision !== context.ecologyRevision) {
    changedSince.push(`生态依据由 ${plan.ecologyRevision} 更新为 ${context.ecologyRevision}`);
  }
  if (plan.ecologyPhase !== context.ecologyPhase) {
    changedSince.push(`生态阶段由「${plan.ecologyPhase}」变为「${context.ecologyPhase}」`);
  }
  if (plan.updatedAtDay < context.currentDay) {
    changedSince.push(`计划保存于 DAY ${plan.updatedAtDay}，当前为 DAY ${context.currentDay}`);
  }

  if (changedSince.length > 0) {
    return { status: "changed", action: "adjust", label: "复核后调整", changedSince };
  }
  return { status: "ready", action: "continue", label: "继续原计划", changedSince: ["离开后没有影响当前判断的变化"] };
}

/**
 * Runtime probe for the current seed economy. It follows the BRP/OR responsibility
 * contract without claiming these generated gold values are final balance values.
 */
export function getTackleBudgetSnapshot(
  data: FishingData,
  state: PlayerState,
  tackle: TackleSet
): TackleBudgetSnapshot {
  const purchasePrice = state.ownedTackle[tackle.id] ? 0 : getTacklePrice(data, tackle).price;
  const recoveryConsumption = getConsumption(data, 1, "跑刀");
  const targetConsumption = getConsumption(data, tackle.weight_segment, tackle.strategy);
  const baselineRecoveryPack =
    10 * (recoveryConsumption.gold + recoveryConsumption.ticket_cost) + recoveryConsumption.repair_cost;
  const standardFailureCost =
    targetConsumption.gold + targetConsumption.ticket_cost + Math.ceil(targetConsumption.repair_cost * 0.25);
  const operatingReserve = baselineRecoveryPack + standardFailureCost * 2;
  const remainingGold = state.gold - purchasePrice;
  const usableAfterRecovery = Math.max(0, remainingGold - baselineRecoveryPack);
  const attemptCost = Math.max(1, targetConsumption.gold + targetConsumption.ticket_cost);

  return {
    purchasePrice,
    remainingGold,
    baselineRecoveryPack,
    operatingReserve,
    meetsBrp: remainingGold >= baselineRecoveryPack,
    meetsOr: remainingGold >= operatingReserve,
    estimatedAttemptsAfterPurchase: Math.floor(usableAfterRecovery / attemptCost)
  };
}

export function resolveW5Presentation(
  routeId: VenueRouteId,
  pointId: string,
  adjustedMainVariable: boolean
): W5PresentationDecision {
  if (routeId === "familiar") {
    return {
      resolution: "effective-bite",
      signal: "连续轻触转为稳定带线",
      evidence: "熟悉鱼基线形成有效咬口；它证明可恢复，不证明 W5 路亚路线成立",
      nextAction: "刺鱼并建立稳定张力"
    };
  }

  if (routeId === "cover-attack") {
    if (pointId === "timber-edge") {
      return {
        resolution: "effective-bite",
        signal: "结构外缘出现短击，随后连续压线",
        evidence: "贴障路径形成有效咬口，同时保留钻障与磨线风险",
        nextAction: "刺鱼后优先观察是否向沉木内转向"
      };
    }
    return {
      resolution: "refused",
      signal: "短击未转化，鱼影离开当前路径",
      evidence: "遮蔽物猛攻离开 B 区结构外缘后，路径与路线目标不匹配",
      nextAction: "只改经过结构的路径，或回到 B 区沉木外缘"
    };
  }

  if (pointId === "windward-inlet" && !adjustedMainVariable) {
    return {
      resolution: "refused",
      signal: "跟随一段后短击，未形成连续压线",
      evidence: "开阔边缘已有跟随，说明区域可见；当前回收节奏尚未转化为有效攻击",
      nextAction: "只改回收节奏：减少连续匀收，增加一次短停"
    };
  }

  return {
    resolution: "effective-bite",
    signal: adjustedMainVariable ? "短停后重新跟随，连续两次压线" : "跟随加速，连续压线",
    evidence: adjustedMainVariable ? "单独调整主变量后，试探转化为有效咬口" : "当前工作层与覆盖路径形成有效咬口",
    nextAction: "现在刺鱼；身份仍需上岸后揭示"
  };
}

export function settleAdventureFight(
  data: FishingData,
  state: PlayerState,
  result: AdventureFightResult
): { state: PlayerState; settlement: AdventureSettlement } {
  const plan = getVenuePlan(state, result.venue);
  const evidenceId = createId("evidence");
  const venueName = result.venueName ?? `水域 ${result.venue}`;
  const routeId = result.routeId ?? plan.routeId;
  const routeLabel = result.routeLabel ?? routeLabelForId(routeId);
  const ecologyRevision = result.ecologyRevision ?? plan.ecologyRevision ?? "未标记 revision";
  const ecologyPhase = result.ecologyPhase ?? plan.ecologyPhase ?? "未标记 phase";
  const tackleId = result.tackleId ?? state.activeTackle;
  const elapsedFactor = result.summary ? `搏鱼 ${result.summary.elapsedSeconds.toFixed(1)} 秒` : "搏鱼时长未记录";

  if (result.outcome === "landed") {
    const primaryContribution = successContribution(result);
    const contentRole = w5ContentRole(result, routeId);
    const behaviorProofs = behaviorProofsForResult(result);
    const firstW5RoleSample = Boolean(contentRole && !state.sessionEvidence.some((record) => record.outcome === "landed" && record.contentRole === contentRole));
    const contributionFactors = [
      `${routeLabel}完成一次有效上岸`,
      elapsedFactor
    ];
    if (result.strikeQuality) {
      contributionFactors.push(`刺鱼反馈：${result.strikeQuality === "firm" ? "牢固" : result.strikeQuality === "shallow" ? "浅钩" : "正常"}${result.strikeTimingMs === undefined ? "" : ` · ${result.strikeTimingMs} ms`}`);
    }
    if ((result.summary?.frictionWearPercent ?? 0) > 0) {
      contributionFactors.push(`结构摩擦磨损 ${result.summary?.frictionWearPercent}%`);
    }
    for (const proof of behaviorProofs) {
      contributionFactors.push(`行为证明：${proof === "structure-escape" ? "结构离障恢复" : "近岸转向及时跟随"}`);
    }
    const contextualFish: CaughtFish = {
      ...result.fish,
      captureContext: {
        evidenceRecordId: evidenceId,
        venueId: result.venue,
        venueName,
        pointName: result.pointName,
        routeId,
        routeLabel,
        ecologyRevision,
        ecologyPhase,
        tackleId,
        contentRole,
        behaviorProofs,
        primaryContribution,
        contributionFactors
      }
    };
    let next = landHookedFish(data, state, contextualFish).state;
    next = addActivity(next, 25, `成功上岸 ${contextualFish.speciesName}`);
    const nextAction = `先在鱼护判断${contextualFish.speciesName}的保留或出售价值，再回${result.pointName}决定是否复投`;
    const record: SessionEvidenceRecord = {
      id: evidenceId,
      outcome: "landed",
      venueId: result.venue,
      venueName,
      pointName: result.pointName,
      routeId,
      routeLabel,
      ecologyRevision,
      ecologyPhase,
      tackleId,
      contentRole,
      behaviorProofs,
      fishId: contextualFish.id,
      speciesName: contextualFish.speciesName,
      weightKg: contextualFish.weightKg,
      displayQuality: contextualFish.displayQuality,
      broadcastTier: contextualFish.broadcastTier,
      sessionLoopValue: contextualFish.price,
      sessionCost: contextualFish.cost,
      sessionNetLoop: contextualFish.price - contextualFish.cost,
      oneTimeRewardGold: 0,
      primaryContribution,
      contributionFactors,
      nextAction,
      elapsedSeconds: result.summary?.elapsedSeconds,
      createdAtDay: next.currentDay,
      createdAt: new Date(result.resolvedAt).toISOString()
    };
    next = appendEvidence(next, record);
    next = updateVenuePlan(next, result.venue, {
      ecologyRevision,
      ecologyPhase,
      evidenceSummary: `${result.pointName}已上岸${contextualFish.displayQuality}${contextualFish.speciesName}；${primaryContribution}`,
      nextAction
    });
    return {
      state: next,
      settlement: {
        id: evidenceId,
        kind: "success",
        title: `${contentRole ? contentRole === "w5-tail-candidate" ? "W5 尾部身份候选 · " : "W5 普通目标候选 · " : ""}${contextualFish.displayQuality}${contextualFish.speciesName}`,
        venueName,
        pointName: result.pointName,
        routeLabel,
        fish: contextualFish,
        primaryContribution,
        contributionFactors,
        operationAdvice: firstW5RoleSample
          ? "首次 W5 目标样本会在鱼护中默认保护；先比较能力证据与基础售价，再决定保留或显式解除保护"
          : "放入鱼护并继续判断这条鱼的能力证据、订单资格与基础售价",
        retryCost: "本竿成本已在中鱼时结算；继续抛投会开始新的尝试",
        eventRetained: true
      }
    };
  }

  const failure = failureSettlementCopy(result);
  const contributionFactors = [
    failure.factor,
    elapsedFactor
  ];
  const nextAction = failure.operationAdvice;
  const record: SessionEvidenceRecord = {
    id: evidenceId,
    outcome: "failed",
    venueId: result.venue,
    venueName,
    pointName: result.pointName,
    routeId,
    routeLabel,
    ecologyRevision,
    ecologyPhase,
    tackleId,
    failureType: failure.failureType,
    primaryCause: failure.primaryCause,
    sessionLoopValue: 0,
    sessionCost: result.fish.cost,
    sessionNetLoop: -result.fish.cost,
    oneTimeRewardGold: 0,
    primaryContribution: failure.primaryCause,
    contributionFactors,
    nextAction,
    elapsedSeconds: result.summary?.elapsedSeconds,
    createdAtDay: state.currentDay,
    createdAt: new Date(result.resolvedAt).toISOString()
  };
  let next = appendEvidence(state, record);
  next = addLog(next, `未知目标搏鱼失败：${failure.failureType}；主因：${failure.primaryCause}。`, "warning");
  next = updateVenuePlan(next, result.venue, {
    ecologyRevision,
    ecologyPhase,
    evidenceSummary: `${result.pointName}发生${failure.failureType}；${failure.primaryCause}`,
    nextAction
  });
  return {
    state: next,
    settlement: {
      id: evidenceId,
      kind: "failure",
      title: failure.failureType,
      venueName,
      pointName: result.pointName,
      routeLabel,
      failureType: failure.failureType,
      primaryCause: failure.primaryCause,
      primaryContribution: failure.primaryCause,
      contributionFactors,
      operationAdvice: failure.operationAdvice,
      configurationAdvice: failure.configurationAdvice,
      retryCost: "本竿消耗与耐久已结算；重试会产生一笔新的单竿成本",
      eventRetained: true
    }
  };
}

function appendEvidence(state: PlayerState, record: SessionEvidenceRecord): PlayerState {
  return { ...state, sessionEvidence: [record, ...(state.sessionEvidence ?? [])].slice(0, 40) };
}

function successContribution(result: AdventureFightResult): string {
  if (result.riskProfile === "w5-cover") return (result.summary?.structureEscapes ?? 0) > 0
    ? "在遮蔽物压力下保持离障方向，并兑现了一次离障恢复"
    : "在结构压力下完成上岸，但本次没有形成明确离障恢复证据";
  if (result.riskProfile === "w5-open") return result.summary?.nearshoreTurnTriggered && (result.summary?.nearshoreResponseSeconds ?? 0) >= 0.35
    ? "跃水与近岸转向后及时跟随角度，恢复了有效张力"
    : result.summary?.nearshoreTurnTriggered
      ? "完成近岸转向后的上岸，但跟随输入尚未形成稳定能力证据"
    : "跃水后及时跟随角度，恢复了有效张力";
  return "在近岸阶段保持安全张力并完成稳定上岸";
}

function w5ContentRole(result: AdventureFightResult, routeId: VenueRouteId): FishContentRole | undefined {
  if (result.venue !== 2 || routeId === "familiar") return undefined;
  return result.fish.broadcastTier === "none" ? "w5-standard-candidate" : "w5-tail-candidate";
}

function behaviorProofsForResult(result: AdventureFightResult): FishingBehaviorProof[] {
  const proofs: FishingBehaviorProof[] = [];
  if ((result.summary?.structureEscapes ?? 0) > 0) proofs.push("structure-escape");
  if (result.summary?.nearshoreTurnTriggered && (result.summary.nearshoreResponseSeconds ?? 0) >= 0.35) proofs.push("nearshore-follow");
  return proofs;
}

function failureSettlementCopy(result: AdventureFightResult): {
  failureType: string;
  primaryCause: string;
  factor: string;
  operationAdvice: string;
  configurationAdvice?: string;
} {
  if (result.primaryCause === "jump-slack") return {
    failureType: "跃水脱钩",
    primaryCause: "跃水后余线未及时收紧，钩牢持续下降",
    factor: "快速转向放大了松线窗口",
    operationAdvice: "按建议重试：先跟随鱼的角度，再收紧余线"
  };
  if (result.primaryCause === "structure-friction") return {
    failureType: "钻障断线",
    primaryCause: "转向过迟，钓线持续接触结构并累积磨损",
    factor: `摩擦磨损达到 ${result.summary?.frictionWearPercent ?? 100}%`,
    operationAdvice: "先回开阔边缘或提前横向离障，再开始新的尝试",
    configurationAdvice: "若同一区域重复发生，可比较耐磨线局部方案"
  };
  if (result.primaryCause === "nearshore-slack") return {
    failureType: "近岸脱钩",
    primaryCause: "鱼在近岸转向时产生余线，张力未及时恢复",
    factor: result.summary?.nearshoreSlackPeakPercent
      ? `近岸转向余线峰值 ${result.summary.nearshoreSlackPeakPercent}%`
      : "最后阶段仍需保持跟随，不能把到岸等同于已上岸",
    operationAdvice: "保持跟随并稳定收线，不要在终点硬拉"
  };
  if (result.primaryCause === "rod-overload" || result.outcome === "rod-broken") return {
    failureType: "断竿",
    primaryCause: "竿体负载持续超过当前方案的安全承载",
    factor: "高负载期间仍保持回收或逆向硬拉",
    operationAdvice: "停摇并顺鱼移动，等负载回落后再回收",
    configurationAdvice: "重复过载时再比较更高承载或更合适调性的局部方案"
  };
  return {
    failureType: result.outcome === "line-broken" ? "断线" : "脱钩",
    primaryCause: result.primaryCause === "over-tension" ? "高张力持续超过钓线安全范围" : "松线累计使钩牢归零",
    factor: "当前输入没有在风险窗口内恢复安全张力",
    operationAdvice: result.primaryCause === "over-tension" ? "停摇并顺鱼移动，降低峰值张力" : "先收紧余线，再压竿跟随"
  };
}

function routeLabelForId(routeId: VenuePlan["routeId"]): string {
  if (routeId === "open-lure") return "开阔边缘路亚";
  if (routeId === "cover-attack") return "遮蔽物猛攻";
  return "熟悉鱼经营";
}

function normalizeVenuePlan(
  plan: VenuePlan | undefined,
  venueId: number,
  fallbackWeightSegment: number,
  fallbackStrategy: PlayerState["activeStrategy"],
  currentDay: number
): VenuePlan {
  return {
    venueId,
    weightSegment: positiveInteger(plan?.weightSegment) ?? positiveInteger(fallbackWeightSegment) ?? 1,
    pointId: plan?.pointId || "reeds",
    mapMode: plan?.mapMode ?? "terrain",
    overlays: {
      cover: plan?.overlays?.cover ?? true,
      points: plan?.overlays?.points ?? false,
      hotspots: plan?.overlays?.hotspots ?? false
    },
    strategy: plan?.strategy ?? fallbackStrategy,
    routeId: plan?.routeId ?? routeForStrategy(plan?.strategy ?? fallbackStrategy),
    ecologyRevision: plan?.ecologyRevision,
    ecologyPhase: plan?.ecologyPhase,
    evidenceSummary: plan?.evidenceSummary,
    nextAction: plan?.nextAction,
    updatedAtDay: positiveInteger(plan?.updatedAtDay) ?? currentDay
  };
}

function routeForStrategy(strategy: PlayerState["activeStrategy"]): VenuePlan["routeId"] {
  if (strategy === "猛攻") return "cover-attack";
  if (strategy === "稳健") return "open-lure";
  return "familiar";
}

function positiveInteger(value: number | undefined): number | undefined {
  return Number.isInteger(value) && (value ?? 0) > 0 ? value : undefined;
}

export function addActivity(state: PlayerState, points: number, reason: string): PlayerState {
  const nextPoints = Math.min(100, state.activityPoints + Math.max(0, points));
  if (nextPoints === state.activityPoints) return state;
  return addLog({ ...state, activityPoints: nextPoints }, `${reason}，今日活跃 +${points}。`, "progress");
}

export function claimActivityMilestone(state: PlayerState, points: number): PlayerState {
  if (state.activityPoints < points || state.activityClaims.includes(points)) return state;
  let next: PlayerState = { ...state, activityClaims: [...state.activityClaims, points] };
  if (points === 20) next = { ...next, tickets: next.tickets + 1 };
  else if (points === 50) next = { ...next, gold: next.gold + 180 };
  else if (points === 80) next = { ...next, diamonds: next.diamonds + 1 };
  const milestone = ACTIVITY_MILESTONES.find((item) => item.points === points);
  return addLog(next, `领取活跃里程碑「${milestone?.label ?? points}」：${milestone?.reward ?? "奖励"}。`, "economy");
}

export function buyEntryTicket(state: PlayerState): PlayerState {
  const price = 120;
  if (state.gold < price) return addLog(state, "金币不足，无法购买门票。", "warning");
  return addLog({ ...state, gold: state.gold - price, tickets: state.tickets + 1 }, `购买 1 张普通门票，花费 ${price} 金币。`, "economy");
}

export function payVenueEntry(state: PlayerState, venueId: number, venueName = `钓场 ${venueId}`): { state: PlayerState; paid: boolean } {
  if (venueId <= 1) return { state, paid: true };
  if (state.tickets <= 0) return { state: addLog(state, `${venueName}需要 1 张普通门票。`, "warning"), paid: false };
  return {
    state: addLog({ ...state, tickets: state.tickets - 1 }, `使用 1 张门票进入${venueName}。`, "economy"),
    paid: true
  };
}
