import { addLog, createId, getConsumption, getTacklePrice, landHookedFish } from "../domain/engine";
import { normalizeCaughtFishQuality } from "../domain/fishQuality";
import { getV7RuntimeView, readV7RuntimeField } from "../domain/v7RuntimeView";
import type { CaughtFish, FishContentRole, FishingBehaviorProof, FishingData, IndependentAdjudicationVerdict, InitialLoopActionDestination, InitialLoopActionReceipt, InitialLoopAdjudicationEnvelope, InitialLoopAdjudicationRecord, InitialLoopAdjudicationTransportAttestation, InitialLoopDirection, InitialLoopDirectionChoiceRecord, MigrationComparisonRecord, PlayerState, ProofEvidenceSnapshot, ProofReviewKind, ProofReviewRecord, ProofSubmissionRecord, RecoveryDecisionAction, RecoveryDecisionRecord, RouteReflectionRecord, SessionEvidenceRecord, Strategy, TacklePlanReturnRecord, TackleSet, V7FormalAudienceAssignmentEnvelope, V7FormalAudienceAssignmentRecord, V7FormalAudienceAssignmentTransportAttestation, V7FormalCalibrationEvidenceEnvelope, V7FormalCalibrationEvidenceRecord, V7FormalCalibrationEvidenceTransportAttestation, V7FormalCalibrationReviewEnvelope, V7FormalCalibrationReviewRecord, V7FormalCalibrationReviewTransportAttestation, V7FormalCalibrationSelectionEnvelope, V7FormalCalibrationSelectionRecord, V7FormalCalibrationSelectionTransportAttestation, V7FormalConfigReleaseEnvelope, V7FormalConfigReleaseRecord, V7FormalConfigReleaseTransportAttestation, V7FormalContentAdjudicationEnvelope, V7FormalContentAdjudicationRecord, V7FormalContentAdjudicationTransportAttestation, V7FormalDeploymentReceiptEnvelope, V7FormalDeploymentReceiptRecord, V7FormalDeploymentReceiptTransportAttestation, V7PlayerStudyAggregateEnvelope, V7PlayerStudyAggregateRecord, V7PlayerStudyAggregateTransportAttestation, V7PlayerStudyQuestionnaire, V7PlayerStudyRiskFlag, V7PlayerStudySubmissionRecord, V7StudyStopConditionId, VenuePlan, VenueRouteId, W5LureId, WeatherType } from "../domain/types";
import type { V7FormalConfigArtifactEnvelope, V7FormalConfigArtifactRecord, V7FormalConfigArtifactTransportAttestation } from "../domain/types";
import {
  getV7FormalContentAdjudicationEnvelopeFingerprint,
  validateV7FormalContentAdjudicationEnvelope
} from "../data/v7FormalContentAdjudication";
import {
  getV7FormalCalibrationRuntimeAuditFingerprint,
  getV7FormalCalibrationSelectionEnvelopeFingerprint,
  getV7FormalCalibrationSelectionStatus,
  validateV7FormalCalibrationSelectionEnvelope,
  type V7FormalCalibrationCurrentEvidenceContext
} from "../data/v7FormalCalibrationSelection";
import {
  getV7FormalCalibrationEvidenceEnvelopeFingerprint,
  getV7FormalCalibrationEvidenceStatus,
  getV7FormalCalibrationReviewEnvelopeFingerprint,
  validateV7FormalCalibrationEvidenceEnvelope,
  validateV7FormalCalibrationReviewEnvelope
} from "../data/v7FormalCalibrationEvidence";
import {
  getV7FormalConfigReleaseEnvelopeFingerprint,
  getV7FormalConfigReleaseStatus,
  validateV7FormalConfigReleaseEnvelope
} from "../data/v7FormalConfigRelease";
import {
  appendTrustedV7FormalDeploymentReceipt,
  getV7FormalDeploymentStatus,
} from "../data/v7FormalDeployment";
import {
  getV7FormalAudienceAssignmentEnvelopeFingerprint,
  resolveV7FormalRuntimeConfig,
  validateV7FormalAudienceAssignmentEnvelope
} from "../data/v7FormalRuntimeConfig";
import { createV7FormalSessionConfigSnapshot } from "../data/v7FormalRuntimeFieldAdapter";
import {
  getV7FormalConfigArtifactEnvelopeFingerprint,
  resolveV7FormalRuntimeMaterialization,
  validateV7FormalConfigArtifactEnvelope
} from "../data/v7FormalConfigArtifact";
import { V7_FORMAL_CONTENT_MANIFEST, type V7FormalContentManifest } from "../data/v7FormalContentManifest";
import { appendV7RuntimeSessionTelemetryPackage, buildV7RuntimeSessionTelemetryPackage, getV7RuntimeTelemetryAggregateStatus } from "../data/v7RuntimeTelemetry";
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
  recovery?: W5RecoveryDecisionContext;
}

export interface W5RecoveryOption {
  action: RecoveryDecisionAction;
  label: string;
  description: string;
  targetVenueId: number;
  targetRouteId: VenueRouteId;
  available: boolean;
  unavailableReason?: string;
  recommended: boolean;
}

export interface W5RecoveryDecisionContext {
  sourceEvidenceId: string;
  sessionId?: string;
  fromVenueId: number;
  fromRouteId: VenueRouteId;
  gold: number;
  baselineRecoveryPack: number;
  operatingReserve: number;
  belowBrp: boolean;
  belowOperatingReserve: boolean;
  currentLureQuantity: number | null;
  maintenanceReserve: number;
  actualRepairPaid: number;
  recommendedAction: RecoveryDecisionAction;
  recommendationReason: string;
  options: W5RecoveryOption[];
}

export type RecoveryChainStage = "chosen" | "recovered" | "returned";

export interface RecoveryEvidenceChain {
  decision: RecoveryDecisionRecord;
  sourceEvidence: SessionEvidenceRecord;
  recoveryEvidence: SessionEvidenceRecord | null;
  returnEvidence: SessionEvidenceRecord | null;
  stage: RecoveryChainStage;
  recoveryNetLoop: number | null;
  summary: string;
}

export type W5PresentationResolution = "effective-bite" | "refused";

export interface W5PresentationDecision {
  resolution: W5PresentationResolution;
  signal: string;
  evidence: string;
  nextAction: string;
}

export type EvidenceProofStage = "not-started" | "collecting" | "runtime-candidate" | "self-explained";

export interface RouteSessionLedger {
  id: string;
  day: number;
  venueId: number;
  routeId: VenueRouteId;
  routeLabel: string;
  durationMinutes: number;
  attemptCount: number;
  landedCount: number;
  failedCount: number;
  loopValue: number;
  directAttemptCost: number;
  maintenanceReserve: number;
  actualRepairPaid: number;
  maintenanceAdjustment: number;
  recognizedMaintenanceCost: number;
  lureLossCost: number;
  totalCost: number;
  netLoop: number;
  runtimeOutputTarget: number | null;
  runtimeOutputVariance: number | null;
  runtimeConfigConsumerSource: "seed-candidate" | "previous-active" | "active-release" | null;
  runtimeConfigConsumerRevision: string | null;
  oneTimeRewardGold: number;
  isStandard: boolean;
  nextAction: string;
}

export interface SecondVenueProofStatus {
  migration: {
    stage: EvidenceProofStage;
    evidenceTypes: string[];
    hasContrast: boolean;
    hasRevisionOrRegionCorrection: boolean;
    latestReview: ProofReviewRecord | null;
    summary: string;
  };
  route: {
    stage: EvidenceProofStage;
    routeId: VenueRouteId | null;
    routeLabel: string;
    standardSession: boolean;
    repeatableResult: boolean;
    recoveryDecisionRecorded: boolean;
    recoveryAfterFailure: boolean;
    recoveryStage: RecoveryChainStage | "missing";
    returnedToOriginalTarget: boolean;
    recoveryChain: RecoveryEvidenceChain | null;
    playerExplanation: "unverified" | "self-recorded";
    landedCount: number;
    failedCount: number;
    sessionLedger: RouteSessionLedger | null;
    latestReview: ProofReviewRecord | null;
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

function sessionLedgerId(record: SessionEvidenceRecord): string {
  return record.sessionId ?? `legacy:${record.createdAtDay}:${record.venueId}:${record.routeId}`;
}

export function getRouteSessionLedgers(state: PlayerState): RouteSessionLedger[] {
  const groups = new Map<string, SessionEvidenceRecord[]>();
  for (const record of state.sessionEvidence ?? []) {
    const key = sessionLedgerId(record);
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups.entries()].map(([id, records]) => {
    const ordered = [...records].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const first = ordered[0];
    const last = ordered.at(-1)!;
    const sessionStartedAt = ordered.map((record) => record.sessionStartedAt).find(Boolean) ?? first.createdAt;
    const spanMinutes = Math.max(0, (Date.parse(last.createdAt) - Date.parse(sessionStartedAt)) / 60_000);
    const activeMinutes = ordered.reduce((sum, record) => sum + (record.elapsedSeconds ?? 0) / 60, 0);
    const durationMinutes = Number(Math.max(spanMinutes, activeMinutes).toFixed(1));
    const loopValue = ordered.reduce((sum, record) => sum + (record.sessionLoopValue ?? 0), 0);
    const directAttemptCost = ordered.reduce((sum, record) => sum + (record.directAttemptCost ?? record.sessionCost ?? 0), 0);
    const maintenanceReserve = ordered.reduce((sum, record) => sum + (record.maintenanceReserve ?? 0), 0);
    const actualRepairPaid = (state.sessionCostAdjustments ?? [])
      .filter((adjustment) => adjustment.sessionId === id && adjustment.kind === "repair-payment")
      .reduce((sum, adjustment) => sum + adjustment.amount, 0);
    const recognizedMaintenanceCost = actualRepairPaid > 0 ? actualRepairPaid : maintenanceReserve;
    const maintenanceAdjustment = actualRepairPaid > 0 ? actualRepairPaid - maintenanceReserve : 0;
    const lureLossCost = ordered.reduce((sum, record) => sum + (record.lureLossCost ?? 0), 0);
    const totalCost = directAttemptCost + recognizedMaintenanceCost + lureLossCost;
    const landedCount = ordered.filter((record) => record.outcome === "landed").length;
    const failedCount = ordered.length - landedCount;
    const runtimeOutputTarget = ordered.map((record) => record.runtimeSessionOutputTarget).find((value) => value !== undefined) ?? null;
    const runtimeConfigConsumerSource = ordered.map((record) => record.runtimeConfigConsumerSource).find(Boolean) ?? null;
    const runtimeConfigConsumerRevision = ordered.map((record) => record.runtimeConfigConsumerRevision).find(Boolean) ?? null;
    return {
      id,
      day: first.createdAtDay,
      venueId: first.venueId,
      routeId: first.routeId,
      routeLabel: first.routeLabel,
      durationMinutes,
      attemptCount: ordered.length,
      landedCount,
      failedCount,
      loopValue,
      directAttemptCost,
      maintenanceReserve,
      actualRepairPaid,
      maintenanceAdjustment,
      recognizedMaintenanceCost,
      lureLossCost,
      totalCost,
      netLoop: loopValue - totalCost,
      runtimeOutputTarget,
      runtimeOutputVariance: runtimeOutputTarget === null ? null : loopValue - runtimeOutputTarget,
      runtimeConfigConsumerSource,
      runtimeConfigConsumerRevision,
      oneTimeRewardGold: ordered.reduce((sum, record) => sum + (record.oneTimeRewardGold ?? 0), 0),
      isStandard: durationMinutes >= 45 && ordered.length >= 3,
      nextAction: last.nextAction
    };
  }).sort((a, b) => b.day - a.day || b.durationMinutes - a.durationMinutes);
}

export function saveMigrationComparison(
  state: PlayerState,
  input: Omit<MigrationComparisonRecord, "id" | "venueId" | "createdAtDay" | "createdAt">
): PlayerState {
  const record: MigrationComparisonRecord = {
    ...input,
    target: input.target.trim(),
    oldHypothesis: input.oldHypothesis.trim(),
    adjustment: input.adjustment.trim(),
    resultInterpretation: input.resultInterpretation.trim(),
    id: createId("migration-comparison"),
    venueId: 2,
    createdAtDay: state.currentDay,
    createdAt: new Date().toISOString()
  };
  if (!isValidMigrationComparison(state, record)) {
    return addLog(state, "迁移对照尚不成立：需要先后两条不同区域/phase 的证据，并写清目标、旧假设、单一调整与结果解释。", "warning");
  }
  return addLog({
    ...state,
    migrationComparisons: [record, ...(state.migrationComparisons ?? [])].slice(0, 20)
  }, "已保存一条旧假设 → 单变量调整 → 新结果迁移对照；不发任务或活跃奖励。", "progress");
}

export function saveRouteReflection(
  state: PlayerState,
  input: Omit<RouteReflectionRecord, "id" | "createdAtDay" | "createdAt">
): PlayerState {
  const record: RouteReflectionRecord = {
    ...input,
    benefit: input.benefit.trim(),
    risk: input.risk.trim(),
    suitableTarget: input.suitableTarget.trim(),
    id: createId("route-reflection"),
    createdAtDay: state.currentDay,
    createdAt: new Date().toISOString()
  };
  const hasRouteEvidence = state.sessionEvidence.some((evidence) => evidence.venueId === 2 && evidence.routeId === record.routeId);
  if (!hasRouteEvidence || ![record.benefit, record.risk, record.suitableTarget].every(isSubstantiveText)) {
    return addLog(state, "路线复述尚不成立：需要该路线的真实 Session，并分别写明收益、风险与适用目标。", "warning");
  }
  return addLog({
    ...state,
    routeReflections: [record, ...(state.routeReflections ?? []).filter((item) => item.routeId !== record.routeId)].slice(0, 20)
  }, "已保存玩家路线复述；该记录不发任务奖励，并保留为外部验证候选。", "progress");
}

export function replenishW5Lure(state: PlayerState, lureId: W5LureId): PlayerState {
  const item = state.w5LureInventory[lureId];
  if (!item) return state;
  const quantity = 2;
  const cost = item.unitCost * quantity;
  if (state.gold < cost) {
    return addLog(state, `金币不足，无法补给${item.label}。`, "warning");
  }
  return addLog({
    ...state,
    gold: state.gold - cost,
    w5LureInventory: {
      ...state.w5LureInventory,
      [lureId]: { ...item, quantity: item.quantity + quantity }
    }
  }, `补给 ${item.label} ×${quantity}，实际支付 ${cost} 金币。`, "economy");
}

export function getW5RecoveryDecisionContext(
  data: FishingData,
  state: PlayerState,
  sourceEvidenceId: string
): W5RecoveryDecisionContext | null {
  const evidence = state.sessionEvidence.find((record) => record.id === sourceEvidenceId);
  if (!evidence || evidence.venueId !== 2 || evidence.outcome !== "failed") return null;
  const tackle = data.tackle_sets.find((item) => item.id === state.activeTackle) ?? data.tackle_sets[0];
  if (!tackle) return null;
  const routeStrategy: Strategy = evidence.routeId === "cover-attack" ? "猛攻" : evidence.routeId === "open-lure" ? "稳健" : "跑刀";
  const budget = getTackleBudgetSnapshot(data, state, { ...tackle, weight_segment: state.activeSpot, strategy: routeStrategy });
  const lureId: W5LureId | null = evidence.routeId === "open-lure"
    ? "w5-open-candidate"
    : evidence.routeId === "cover-attack" ? "w5-cover-candidate" : null;
  const currentLureQuantity = lureId ? state.w5LureInventory[lureId].quantity : null;
  const openLureQuantity = state.w5LureInventory["w5-open-candidate"].quantity;
  const ledger = getRouteSessionLedgers(state).find((item) => item.id === evidence.sessionId) ?? null;
  const belowBrp = state.gold < budget.baselineRecoveryPack;
  const belowOperatingReserve = state.gold < budget.operatingReserve;
  const structureLoss = evidence.primaryCause?.includes("结构") || (evidence.lureLossCost ?? 0) > 0;
  let recommendedAction: RecoveryDecisionAction = "continue";
  let recommendationReason = "当前库存与储备仍支持同路线复投；继续会产生一笔新的尝试成本。";
  if (belowBrp) {
    recommendedAction = "return-old-venue";
    recommendationReason = "当前储备低于 BRP，优先回苇岸浅湾恢复选择权，不显示商品推荐。";
  } else if ((currentLureQuantity ?? 1) <= 0) {
    recommendedAction = openLureQuantity > 0 ? "lower-risk" : "switch-route";
    recommendationReason = openLureQuantity > 0
      ? "当前路线拟饵已经用尽，开阔边缘仍有通用拟饵可用。"
      : "路亚拟饵不足，切回熟悉鱼经营仍可在第二水域建立低成本结果。";
  } else if (evidence.routeId === "cover-attack" && (structureLoss || belowOperatingReserve)) {
    recommendedAction = "lower-risk";
    recommendationReason = structureLoss
      ? "结构损失已经发生，先转开阔边缘能降低下一次挂底与磨线暴露。"
      : "当前仍高于 BRP，但低于 OR；降风险可保留下一轮调整余量。";
  } else if (belowOperatingReserve) {
    recommendedAction = "switch-route";
    recommendationReason = "当前仍高于 BRP、但低于 OR；熟悉鱼经营更适合先恢复普通尝试余量。";
  }

  const options: W5RecoveryOption[] = [
    {
      action: "continue",
      label: "继续当前路线",
      description: `保留${evidence.routeLabel}与当前点位；再次尝试会新增成本。`,
      targetVenueId: 2,
      targetRouteId: evidence.routeId,
      available: currentLureQuantity === null || currentLureQuantity > 0,
      unavailableReason: currentLureQuantity === 0 ? "当前路线拟饵已用尽" : undefined,
      recommended: recommendedAction === "continue"
    },
    {
      action: "lower-risk",
      label: "降风险到开阔边缘",
      description: "回 A 区使用通用拟饵，降低挂底与磨线暴露。",
      targetVenueId: 2,
      targetRouteId: "open-lure",
      available: openLureQuantity > 0,
      unavailableReason: openLureQuantity === 0 ? "通用拟饵已用尽" : undefined,
      recommended: recommendedAction === "lower-risk"
    },
    {
      action: "switch-route",
      label: "换熟悉鱼经营",
      description: "留在第二水域 A 区，用旧方法建立低成本恢复结果。",
      targetVenueId: 2,
      targetRouteId: "familiar",
      available: true,
      recommended: recommendedAction === "switch-route"
    },
    {
      action: "return-old-venue",
      label: "回苇岸浅湾恢复",
      description: "保存当前 W5 计划，回旧场跑刀/稳健恢复后再返回。",
      targetVenueId: 1,
      targetRouteId: "familiar",
      available: true,
      recommended: recommendedAction === "return-old-venue"
    }
  ];

  return {
    sourceEvidenceId,
    sessionId: evidence.sessionId,
    fromVenueId: evidence.venueId,
    fromRouteId: evidence.routeId,
    gold: state.gold,
    baselineRecoveryPack: budget.baselineRecoveryPack,
    operatingReserve: budget.operatingReserve,
    belowBrp,
    belowOperatingReserve,
    currentLureQuantity,
    maintenanceReserve: ledger?.maintenanceReserve ?? evidence.maintenanceReserve ?? 0,
    actualRepairPaid: ledger?.actualRepairPaid ?? 0,
    recommendedAction,
    recommendationReason,
    options
  };
}

export function recordW5RecoveryDecision(
  data: FishingData,
  state: PlayerState,
  context: W5RecoveryDecisionContext,
  action: RecoveryDecisionAction
): PlayerState {
  const option = context.options.find((item) => item.action === action);
  if (!option || !option.available) {
    return addLog(state, option?.unavailableReason ?? "当前恢复方向不可用。", "warning");
  }
  const record: RecoveryDecisionRecord = {
    id: createId("recovery-decision"),
    sourceEvidenceId: context.sourceEvidenceId,
    sessionId: context.sessionId,
    fromVenueId: context.fromVenueId,
    fromRouteId: context.fromRouteId,
    action,
    recommendedAction: context.recommendedAction,
    targetVenueId: option.targetVenueId,
    targetRouteId: option.targetRouteId,
    reason: context.recommendationReason,
    gold: context.gold,
    baselineRecoveryPack: context.baselineRecoveryPack,
    operatingReserve: context.operatingReserve,
    currentLureQuantity: context.currentLureQuantity,
    maintenanceReserve: context.maintenanceReserve,
    actualRepairPaid: context.actualRepairPaid,
    createdAtDay: state.currentDay,
    createdAt: new Date().toISOString()
  };
  const targetStrategy: Strategy = option.targetRouteId === "cover-attack" ? "猛攻" : option.targetRouteId === "open-lure" ? "稳健" : "跑刀";
  let next = updateVenuePlan(state, context.fromVenueId, {
    pointId: action === "continue" ? getVenuePlan(state, context.fromVenueId).pointId : "windward-inlet",
    routeId: option.targetRouteId,
    strategy: targetStrategy,
    nextAction: action === "return-old-venue"
      ? "W5 计划已保存；在苇岸浅湾恢复到可继续选择后返回"
      : `${option.label}；先确认当前证据与成本，再决定是否试投`
  });
  const routeChanged = option.targetRouteId !== context.fromRouteId;
  if (action === "return-old-venue") {
    next = { ...finalizeV7RuntimeTelemetrySession(next), activeRouteSession: undefined };
  } else if (routeChanged) {
    next = startRuntimeBoundRouteSession(data, next, context.fromVenueId, option.targetRouteId, true);
  }
  return addLog({
    ...next,
    recoveryDecisions: [record, ...(state.recoveryDecisions ?? [])].slice(0, 30)
  }, `已选择「${option.label}」；失败原因、Session 损耗与原计划均已保留。`, "progress");
}

/** Session 离场或换路线时冻结客户端观测包；不满足 active materialized 条件时保持原状态。 */
export function finalizeV7RuntimeTelemetrySession(state: PlayerState): PlayerState {
  const sessionId = state.activeRouteSession?.id;
  if (!sessionId) return state;
  const status = buildV7RuntimeSessionTelemetryPackage(state, sessionId);
  return status.package ? appendV7RuntimeSessionTelemetryPackage(state, status.package) : state;
}

export function getRecoveryEvidenceChains(state: PlayerState): RecoveryEvidenceChain[] {
  const evidenceByTime = [...(state.sessionEvidence ?? [])]
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  return (state.recoveryDecisions ?? []).flatMap((decision) => {
    const sourceEvidence = evidenceByTime.find((record) => record.id === decision.sourceEvidenceId);
    if (!sourceEvidence || sourceEvidence.outcome !== "failed") return [];
    const decisionTime = Date.parse(decision.createdAt);
    const recoveryEvidence = evidenceByTime.find((record) => {
      if (Date.parse(record.createdAt) <= decisionTime) return false;
      if (record.venueId !== decision.targetVenueId || record.routeId !== decision.targetRouteId) return false;
      if (record.outcome !== "landed" || record.contentRole === "w5-tail-candidate") return false;
      const netLoop = record.sessionNetLoop
        ?? (record.sessionLoopValue ?? 0) - (record.sessionCost ?? record.directAttemptCost ?? 0);
      return netLoop > 0 && (record.oneTimeRewardGold ?? 0) === 0;
    }) ?? null;
    const targetDiffers = decision.targetVenueId !== decision.fromVenueId || decision.targetRouteId !== decision.fromRouteId;
    const returnEvidence = recoveryEvidence && targetDiffers
      ? evidenceByTime.find((record) => (
          Date.parse(record.createdAt) > Date.parse(recoveryEvidence.createdAt)
          && record.venueId === decision.fromVenueId
          && record.routeId === decision.fromRouteId
        )) ?? null
      : null;
    const recoveryNetLoop = recoveryEvidence
      ? recoveryEvidence.sessionNetLoop
        ?? (recoveryEvidence.sessionLoopValue ?? 0) - (recoveryEvidence.sessionCost ?? recoveryEvidence.directAttemptCost ?? 0)
      : null;
    const stage: RecoveryChainStage = returnEvidence ? "returned" : recoveryEvidence ? "recovered" : "chosen";
    const summary = stage === "returned"
      ? `已用${routeLabelForId(decision.targetRouteId)}获得普通恢复结果，并返回${sourceEvidence.routeLabel}留下新证据。`
      : stage === "recovered"
        ? `已用${routeLabelForId(decision.targetRouteId)}获得不依赖一次性奖励的正净普通结果。`
        : `已选择${routeLabelForId(decision.targetRouteId)}恢复，但尚无后续普通结果。`;
    return [{ decision, sourceEvidence, recoveryEvidence, returnEvidence, stage, recoveryNetLoop, summary }];
  }).sort((a, b) => Date.parse(b.decision.createdAt) - Date.parse(a.decision.createdAt));
}

export function requestProofReview(state: PlayerState, kind: ProofReviewKind): PlayerState {
  const proof = getSecondVenueProofStatus(state);
  const latestSubmission = getLatestProofSubmission(state, kind);
  const ready = kind === "migration"
    ? proof.migration.stage === "runtime-candidate"
    : proof.route.stage === "self-explained";
  const submissionContext = latestSubmission ? `基于冻结提交包 v${latestSubmission.version}，` : "";
  const feedback = kind === "migration"
    ? ready
      ? `研究员确认：${submissionContext}对照、单变量修正与新结果链条完整，可作为 K4 迁移候选继续积累；尚未标记 PROVEN。`
      : "研究员建议：先补齐两类证据、明确对照，并保存一次区域或 phase 变化后的单变量修正。"
    : ready
      ? `研究员确认：${submissionContext}标准 Session、奖励独立净结果、失败恢复和路线复述均可追溯；保持为路线候选，尚未标记 PROVEN。`
      : "研究员建议：先补标准 Session、正向奖励独立净结果、显式恢复选择后的普通结果，以及收益/风险/适用目标复述。";
  const review: ProofReviewRecord = {
    id: createId("proof-review"),
    kind,
    verdict: ready ? "candidate-confirmed" : "needs-more-evidence",
    feedback,
    submissionId: latestSubmission?.id,
    createdAtDay: state.currentDay,
    createdAt: new Date().toISOString()
  };
  return addLog({
    ...state,
    proofReviews: [review, ...(state.proofReviews ?? []).filter((item) => item.kind !== kind)].slice(0, 12)
  }, `${kind === "migration" ? "MP" : "RP"} 研究员反馈已归档；证明状态未自动升级。`, "progress");
}

export interface ProofSubmissionEligibility {
  eligible: boolean;
  reason: string;
  nextVersion: number;
}

export function getLatestProofSubmission(state: PlayerState, kind: ProofReviewKind): ProofSubmissionRecord | null {
  return (state.proofSubmissions ?? [])
    .filter((submission) => submission.kind === kind)
    .sort((a, b) => b.version - a.version)[0] ?? null;
}

export function getProofSubmissionEligibility(state: PlayerState, kind: ProofReviewKind): ProofSubmissionEligibility {
  const proof = getSecondVenueProofStatus(state);
  const latestVersion = getLatestProofSubmission(state, kind)?.version ?? 0;
  if (kind === "migration") {
    const comparison = (state.migrationComparisons ?? []).find((item) => isValidMigrationComparison(state, item));
    const eligible = proof.migration.stage === "runtime-candidate" && Boolean(comparison);
    return {
      eligible,
      reason: eligible
        ? "可冻结当前对照与两条来源证据；提交只进入独立复核队列。"
        : "需先形成两类证据、有效对照与一次区域或 phase 修正。",
      nextVersion: latestVersion + 1
    };
  }
  const chain = proof.route.recoveryChain;
  const reflection = proof.route.routeId
    ? (state.routeReflections ?? []).find((item) => item.routeId === proof.route.routeId)
    : null;
  const eligible = proof.route.stage === "self-explained"
    && Boolean(proof.route.sessionLedger)
    && Boolean(reflection)
    && Boolean(chain?.recoveryEvidence)
    && (chain?.stage === "recovered" || chain?.stage === "returned");
  return {
    eligible,
    reason: eligible
      ? "可冻结标准 Session、恢复链与当前玩家复述；提交只进入独立复核队列。"
      : "需先形成标准 Session、奖励独立正净结果、显式恢复结果与玩家复述。",
    nextVersion: latestVersion + 1
  };
}

export function submitProofForExternalReview(state: PlayerState, kind: ProofReviewKind): PlayerState {
  const eligibility = getProofSubmissionEligibility(state, kind);
  if (!eligibility.eligible) {
    return addLog(state, `${kind === "migration" ? "MP" : "RP"} 尚不能提交：${eligibility.reason}`, "warning");
  }

  const proof = getSecondVenueProofStatus(state);
  const createdAt = new Date().toISOString();
  let submission: ProofSubmissionRecord;
  if (kind === "migration") {
    const comparison = (state.migrationComparisons ?? []).find((item) => isValidMigrationComparison(state, item));
    const baselineEvidence = comparison
      ? state.sessionEvidence.find((item) => item.id === comparison.baselineEvidenceId)
      : null;
    const resultEvidence = comparison
      ? state.sessionEvidence.find((item) => item.id === comparison.resultEvidenceId)
      : null;
    if (!comparison || !baselineEvidence || !resultEvidence) {
      return addLog(state, "MP 提交来源已变化，请重新检查迁移对照。", "warning");
    }
    submission = {
      id: createId("proof-submission-mp"),
      kind: "migration",
      version: eligibility.nextVersion,
      schemaVersion: 1,
      adjudicationStatus: "awaiting-independent-review",
      createdAtDay: state.currentDay,
      createdAt,
      snapshot: {
        comparison: { ...comparison },
        baselineEvidence: snapshotProofEvidence(baselineEvidence),
        resultEvidence: snapshotProofEvidence(resultEvidence),
        evidenceTypes: [...proof.migration.evidenceTypes]
      }
    };
  } else {
    const routeId = proof.route.routeId;
    const sessionLedger = proof.route.sessionLedger;
    const chain = proof.route.recoveryChain;
    const reflection = routeId
      ? (state.routeReflections ?? []).find((item) => item.routeId === routeId)
      : null;
    if (!routeId || !sessionLedger || !chain?.recoveryEvidence || chain.recoveryNetLoop === null || !reflection || chain.stage === "chosen") {
      return addLog(state, "RP 提交来源已变化，请重新检查 Session、恢复链与玩家复述。", "warning");
    }
    submission = {
      id: createId("proof-submission-rp"),
      kind: "route",
      version: eligibility.nextVersion,
      schemaVersion: 1,
      adjudicationStatus: "awaiting-independent-review",
      createdAtDay: state.currentDay,
      createdAt,
      snapshot: {
        routeId,
        routeLabel: proof.route.routeLabel,
        sessionLedger: { ...sessionLedger },
        reflection: { ...reflection },
        recovery: {
          stage: chain.stage,
          decision: { ...chain.decision },
          sourceEvidence: snapshotProofEvidence(chain.sourceEvidence),
          recoveryEvidence: snapshotProofEvidence(chain.recoveryEvidence),
          returnEvidence: chain.returnEvidence ? snapshotProofEvidence(chain.returnEvidence) : null,
          recoveryNetLoop: chain.recoveryNetLoop,
          summary: chain.summary
        }
      }
    };
  }

  return addLog({
    ...state,
    proofSubmissions: [submission, ...(state.proofSubmissions ?? [])]
  }, `${kind === "migration" ? "MP" : "RP"} 外部复核包 v${submission.version} 已冻结；等待独立裁决，未获得 PROVEN。`, "progress");
}

function snapshotProofEvidence(record: SessionEvidenceRecord): ProofEvidenceSnapshot {
  return {
    evidenceId: record.id,
    sessionId: record.sessionId,
    sessionStartedAt: record.sessionStartedAt,
    outcome: record.outcome,
    venueId: record.venueId,
    venueName: record.venueName,
    weightSegment: record.weightSegment,
    pointName: record.pointName,
    pointId: record.pointId,
    routeId: record.routeId,
    routeLabel: record.routeLabel,
    ecologyRevision: record.ecologyRevision,
    ecologyPhase: record.ecologyPhase,
    primaryContribution: record.primaryContribution,
    contributionFactors: [...record.contributionFactors],
    nextAction: record.nextAction,
    sessionLoopValue: record.sessionLoopValue ?? 0,
    sessionCost: record.sessionCost ?? 0,
    sessionNetLoop: record.sessionNetLoop ?? 0,
    oneTimeRewardGold: record.oneTimeRewardGold ?? 0,
    createdAtDay: record.createdAtDay,
    createdAt: record.createdAt
  };
}

export interface ExplorationThreeCandidateStatus {
  stage: "collecting" | "candidate";
  venueId: 2;
  regionNames: string[];
  ecologyContexts: string[];
  sourceEvidenceIds: string[];
  foundationSourceEvidenceIds: string[];
  checks: {
    crossVenueFoundation: boolean;
    twoRegions: boolean;
    ordinaryAndChangedContext: boolean;
    longRouteEvidence: boolean;
    playerPlanReview: boolean;
  };
  summary: string;
}

export interface InitialLoopDirectionOption {
  direction: InitialLoopDirection;
  label: string;
  description: string;
  recommended: boolean;
}

export interface InitialLoopActionOption {
  direction: InitialLoopDirection;
  label: string;
  destination: InitialLoopActionDestination;
  destinationLabel: string;
  targetVenueId: number | null;
  targetPointId: string | null;
  targetRouteId: VenueRouteId | null;
  targetStrategy: Strategy | null;
  primary: boolean;
  systemRecommended: boolean;
  rationale: string;
}

export interface InitialLoopAuditGate {
  state: "missing" | "submitted-candidate" | "recorded-candidate" | "chosen" | "independently-approved";
  label: string;
  sourceIds: string[];
}

export interface InitialLoopAuditStatus {
  stage: "collecting" | "entry-preview" | "materials-ready-awaiting-adjudication" | "adjudicated-approved" | "adjudicated-needs-more-evidence" | "adjudicated-rejected" | "adjudication-stale";
  entryPreviewAvailable: boolean;
  candidateMaterialsComplete: boolean;
  candidateFingerprint: string | null;
  graduationStatus: "not-graduated" | "graduated";
  independentAdjudicationStatus: "not-integrated" | "awaiting-trusted-result" | "approved" | "needs-more-evidence" | "rejected" | "stale";
  gates: {
    migration: InitialLoopAuditGate;
    route: InitialLoopAuditGate;
    recovery: InitialLoopAuditGate;
    explorationThree: InitialLoopAuditGate;
    autonomousDirection: InitialLoopAuditGate;
  };
  explorationThree: ExplorationThreeCandidateStatus;
  latestDirectionChoice: InitialLoopDirectionChoiceRecord | null;
  latestAdjudication: InitialLoopAdjudicationRecord | null;
  directionOptions: InitialLoopDirectionOption[];
  summary: string;
}

const INITIAL_LOOP_DIRECTION_COPY: Record<InitialLoopDirection, { label: string; description: string }> = {
  stable: { label: "稳定经营", description: "用熟悉鱼、日常或低风险路线恢复并获得可预期结果。" },
  "w5-mastery": { label: "W5 掌握", description: "继续补区域、phase、呈现与普通 W5 路线证据。" },
  "cover-pursuit": { label: "猛攻搏金", description: "储备允许时承担遮蔽物尾部风险，追大个体、纪录或身份。" },
  "old-venue-return": { label: "旧场回流", description: "回苇岸浅湾验证新知识、探索 3、订单或个人纪录。" },
  "career-identity": { label: "生涯身份", description: "围绕鱼种、钓法、水域或经营路线积累长期记录。" }
};

export function initialLoopDirectionLabel(direction: InitialLoopDirection): string {
  return INITIAL_LOOP_DIRECTION_COPY[direction].label;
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

export function getProofSubmissionFingerprint(submission: ProofSubmissionRecord): string {
  return fingerprint({ id: submission.id, kind: submission.kind, version: submission.version, schemaVersion: submission.schemaVersion, snapshot: submission.snapshot });
}

export function getInitialLoopAdjudicationEnvelopeFingerprint(envelope: InitialLoopAdjudicationEnvelope): string {
  return fingerprint(envelope);
}

export function getExplorationThreeCandidateStatus(state: PlayerState): ExplorationThreeCandidateStatus {
  const evidence = [...(state.sessionEvidence ?? [])]
    .filter((record) => record.venueId === 2)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const regionNames = [...new Set(evidence.map((record) => record.pointName))];
  const ecologyContexts = [...new Set(evidence.map((record) => `${record.ecologyRevision} · ${record.ecologyPhase}`))];
  const foundationEvidence = [...(state.sessionEvidence ?? [])]
    .filter((record) => record.venueId === 1)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const foundationContexts = new Set(foundationEvidence.map((record) => `${record.ecologyRevision} · ${record.ecologyPhase}`));
  const crossVenueFoundation = foundationContexts.size >= 2
    && foundationEvidence.some((record) => record.outcome === "landed")
    && foundationEvidence.some((record) => record.outcome === "failed" || Boolean(record.behaviorProofs?.length));
  const migrationSubmission = getLatestProofSubmission(state, "migration");
  const routeSubmission = getLatestProofSubmission(state, "route");
  const longRouteEvidence = Boolean(
    routeSubmission?.kind === "route"
    && routeSubmission.snapshot.sessionLedger.isStandard
    && routeSubmission.snapshot.sessionLedger.oneTimeRewardGold === 0
  );
  const playerPlanReview = Boolean(
    migrationSubmission?.kind === "migration"
    && routeSubmission?.kind === "route"
    && migrationSubmission.snapshot.comparison.resultInterpretation.trim()
    && routeSubmission.snapshot.reflection.benefit.trim()
  );
  const checks = {
    crossVenueFoundation,
    twoRegions: regionNames.length >= 2,
    ordinaryAndChangedContext: ecologyContexts.length >= 2,
    longRouteEvidence,
    playerPlanReview
  };
  const candidate = Object.values(checks).every(Boolean);
  return {
    stage: candidate ? "candidate" : "collecting",
    venueId: 2,
    regionNames,
    ecologyContexts,
    sourceEvidenceIds: [...foundationEvidence, ...evidence].map((record) => record.id),
    foundationSourceEvidenceIds: foundationEvidence.map((record) => record.id),
    checks,
    summary: candidate
      ? "旧场探索 2 基础与第二水域两区域、变化环境、长期路线、玩家计划复盘均可追溯；仅为探索 3 候选。"
      : "仍需补齐旧场探索 2 基础、第二水域两区域/变化环境、长期路线或玩家计划—执行—复盘材料。"
  };
}

export function getInitialLoopAuditStatus(data: FishingData, state: PlayerState): InitialLoopAuditStatus {
  const migrationSubmission = getLatestProofSubmission(state, "migration");
  const routeSubmission = getLatestProofSubmission(state, "route");
  const submittedRecovery = routeSubmission?.kind === "route" ? routeSubmission.snapshot.recovery : null;
  const liveRecoveryChain = submittedRecovery
    ? null
    : getRecoveryEvidenceChains(state).find((chain) => chain.stage === "recovered" || chain.stage === "returned") ?? null;
  const hasRecovery = Boolean(submittedRecovery || liveRecoveryChain);
  const explorationThree = getExplorationThreeCandidateStatus(state);
  const latestDirectionChoice = (state.initialLoopDirectionChoices ?? [])[0] ?? null;
  const entryPreviewAvailable = Boolean(migrationSubmission && routeSubmission);
  const candidateMaterialsComplete = entryPreviewAvailable
    && hasRecovery
    && explorationThree.stage === "candidate"
    && Boolean(latestDirectionChoice);

  const recoveryConsumption = getConsumption(data, 1, "跑刀");
  const baselineRecoveryPack = 10 * (recoveryConsumption.gold + recoveryConsumption.ticket_cost) + recoveryConsumption.repair_cost;
  const recommendedDirection: InitialLoopDirection = state.gold < baselineRecoveryPack
    ? "stable"
    : explorationThree.stage !== "candidate"
      ? explorationThree.regionNames.length < 2 || explorationThree.ecologyContexts.length < 2
        ? "w5-mastery"
        : "old-venue-return"
      : routeSubmission?.kind === "route" && routeSubmission.snapshot.routeId === "cover-attack"
        ? "cover-pursuit"
        : "career-identity";
  const alternatives: Record<InitialLoopDirection, InitialLoopDirection[]> = {
    stable: ["w5-mastery", "old-venue-return"],
    "w5-mastery": ["stable", "old-venue-return"],
    "cover-pursuit": ["stable", "career-identity"],
    "old-venue-return": ["w5-mastery", "career-identity"],
    "career-identity": ["stable", "cover-pursuit"]
  };
  const directionOptions = [recommendedDirection, ...alternatives[recommendedDirection]].map((direction, index) => ({
    direction,
    ...INITIAL_LOOP_DIRECTION_COPY[direction],
    recommended: index === 0
  }));

  const recoverySourceIds = submittedRecovery && routeSubmission?.kind === "route"
    ? [
        routeSubmission.id,
        submittedRecovery.decision.id,
        submittedRecovery.sourceEvidence.evidenceId,
        submittedRecovery.recoveryEvidence.evidenceId
      ]
    : liveRecoveryChain
      ? [liveRecoveryChain.decision.id, liveRecoveryChain.sourceEvidence.id, liveRecoveryChain.recoveryEvidence?.id ?? ""].filter(Boolean)
      : [];
  const candidateFingerprint = candidateMaterialsComplete && migrationSubmission && routeSubmission && latestDirectionChoice
    ? fingerprint({
        migration: { id: migrationSubmission.id, version: migrationSubmission.version, fingerprint: getProofSubmissionFingerprint(migrationSubmission) },
        route: { id: routeSubmission.id, version: routeSubmission.version, fingerprint: getProofSubmissionFingerprint(routeSubmission) },
        recoverySourceIds: [...recoverySourceIds].sort(),
        explorationSourceIds: [...explorationThree.sourceEvidenceIds].sort(),
        directionChoiceId: latestDirectionChoice.id
      })
    : null;
  const adjudications = state.initialLoopAdjudications ?? [];
  const matchingAdjudication = candidateFingerprint && migrationSubmission && routeSubmission
    ? adjudications.find((record) => {
        const bindings = record.bindings ?? [];
        const migrationBinding = bindings.find((binding) => binding.kind === "migration");
        const routeBinding = bindings.find((binding) => binding.kind === "route");
        return record.trust === "verified-server"
          && record.candidateFingerprint === candidateFingerprint
          && migrationBinding?.submissionId === migrationSubmission.id
          && migrationBinding.version === migrationSubmission.version
          && migrationBinding.snapshotFingerprint === getProofSubmissionFingerprint(migrationSubmission)
          && routeBinding?.submissionId === routeSubmission.id
          && routeBinding.version === routeSubmission.version
          && routeBinding.snapshotFingerprint === getProofSubmissionFingerprint(routeSubmission);
      }) ?? null
    : null;
  const latestAdjudication = matchingAdjudication ?? adjudications[0] ?? null;
  const independentAdjudicationStatus: InitialLoopAuditStatus["independentAdjudicationStatus"] = matchingAdjudication?.verdict
    ?? (adjudications.length ? "stale" : candidateMaterialsComplete ? "awaiting-trusted-result" : "not-integrated");
  const graduationStatus: InitialLoopAuditStatus["graduationStatus"] = candidateMaterialsComplete && matchingAdjudication?.verdict === "approved"
    ? "graduated"
    : "not-graduated";
  const stage: InitialLoopAuditStatus["stage"] = matchingAdjudication?.verdict === "approved"
    ? "adjudicated-approved"
    : matchingAdjudication?.verdict === "needs-more-evidence"
      ? "adjudicated-needs-more-evidence"
      : matchingAdjudication?.verdict === "rejected"
        ? "adjudicated-rejected"
        : adjudications.length && !matchingAdjudication
          ? "adjudication-stale"
          : candidateMaterialsComplete
            ? "materials-ready-awaiting-adjudication"
            : entryPreviewAvailable ? "entry-preview" : "collecting";
  const independentlyApproved = graduationStatus === "graduated";
  return {
    stage,
    entryPreviewAvailable,
    candidateMaterialsComplete,
    candidateFingerprint,
    graduationStatus,
    independentAdjudicationStatus,
    gates: {
      migration: {
        state: independentlyApproved ? "independently-approved" : migrationSubmission ? "submitted-candidate" : "missing",
        label: independentlyApproved ? `MP v${migrationSubmission?.version} 独立裁决通过` : migrationSubmission ? `MP v${migrationSubmission.version} 已提交` : "MP 提交包缺失",
        sourceIds: migrationSubmission ? [migrationSubmission.id] : []
      },
      route: {
        state: independentlyApproved ? "independently-approved" : routeSubmission ? "submitted-candidate" : "missing",
        label: independentlyApproved ? `RP v${routeSubmission?.version} 独立裁决通过` : routeSubmission ? `RP v${routeSubmission.version} 已提交` : "RP 提交包缺失",
        sourceIds: routeSubmission ? [routeSubmission.id] : []
      },
      recovery: {
        state: hasRecovery ? "recorded-candidate" : "missing",
        label: hasRecovery ? "显式错误恢复已记录" : "显式错误恢复缺失",
        sourceIds: recoverySourceIds
      },
      explorationThree: {
        state: explorationThree.stage === "candidate" ? "recorded-candidate" : "missing",
        label: explorationThree.stage === "candidate" ? "探索 3 候选材料已形成" : "探索 3 候选材料未齐",
        sourceIds: explorationThree.sourceEvidenceIds
      },
      autonomousDirection: {
        state: latestDirectionChoice ? "chosen" : "missing",
        label: latestDirectionChoice ? `已选择：${initialLoopDirectionLabel(latestDirectionChoice.direction)}` : "自主方向尚未选择",
        sourceIds: latestDirectionChoice ? [latestDirectionChoice.id] : []
      }
    },
    explorationThree,
    latestDirectionChoice,
    latestAdjudication,
    directionOptions,
    summary: matchingAdjudication?.verdict === "approved"
      ? `独立裁决已通过当前五门材料；结果来自 ${matchingAdjudication.authorityName}，本地只读展示。`
      : matchingAdjudication?.verdict === "needs-more-evidence"
        ? `独立裁决要求补证：${matchingAdjudication.reason}；当前仍未毕业。`
        : matchingAdjudication?.verdict === "rejected"
          ? `独立裁决未通过当前候选：${matchingAdjudication.reason}；当前仍未毕业。`
          : adjudications.length
            ? "已有裁决绑定旧版候选材料；当前 MP/RP、恢复、探索或自主方向已变化，必须重新独立裁决。"
            : candidateMaterialsComplete
      ? "五类候选材料均可追溯；只读导入边界已就绪，等待可信外部结果，当前仍未毕业。"
      : entryPreviewAvailable
        ? "MP/RP 提交包已打开初始循环预览；仍需补齐恢复、探索 3 候选或自主方向。"
        : "先形成并提交 MP 与 RP 候选包，初始循环入口不会由任务清单或登录自动开启。"
  };
}

export function importInitialLoopAdjudication(
  data: FishingData,
  state: PlayerState,
  envelope: InitialLoopAdjudicationEnvelope,
  attestation: InitialLoopAdjudicationTransportAttestation
): PlayerState {
  const audit = getInitialLoopAuditStatus(data, state);
  const migrationSubmission = getLatestProofSubmission(state, "migration");
  const routeSubmission = getLatestProofSubmission(state, "route");
  const reject = (reason: string) => addLog(state, `独立裁决导入被拒绝：${reason}`, "warning");
  if (!audit.candidateMaterialsComplete || !audit.candidateFingerprint || !migrationSubmission || !routeSubmission) {
    return reject("当前五门候选材料尚未齐全");
  }
  if ((state.initialLoopAdjudications ?? []).some((record) => record.resultId === envelope.resultId)) {
    return reject("结果 ID 已导入，裁决记录只追加且不可覆盖");
  }
  if (attestation.integrationId !== "independent-adjudication-adapter-v1" || attestation.channel !== "verified-server") {
    return reject("不是可信服务适配层");
  }
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getInitialLoopAdjudicationEnvelopeFingerprint(envelope)) {
    return reject("来源或载荷完整性校验失败");
  }
  if (!isSubstantiveText(envelope.authorityName) || !isSubstantiveText(envelope.reason) || !isSubstantiveText(envelope.integritySummary)) {
    return reject("裁决来源、理由或完整性摘要不完整");
  }
  if (!Number.isFinite(Date.parse(envelope.issuedAt)) || !Number.isFinite(Date.parse(attestation.verifiedAt))) {
    return reject("裁决或传输验证时间无效");
  }
  if (envelope.candidateFingerprint !== audit.candidateFingerprint) return reject("裁决绑定的五门候选材料已变化");
  const expectedBindings = [migrationSubmission, routeSubmission];
  const bindingsValid = expectedBindings.every((submission) => envelope.bindings.some((binding) => (
    binding.kind === submission.kind
    && binding.submissionId === submission.id
    && binding.version === submission.version
    && binding.snapshotFingerprint === getProofSubmissionFingerprint(submission)
  )));
  if (!bindingsValid || envelope.bindings.length !== 2) return reject("MP/RP 冻结提交版本或指纹不匹配");

  const record: InitialLoopAdjudicationRecord = {
    ...envelope,
    trust: "verified-server",
    importedAtDay: state.currentDay,
    importedAt: new Date().toISOString(),
    transportVerifiedAt: attestation.verifiedAt
  };
  const verdictLabel: Record<IndependentAdjudicationVerdict, string> = {
    approved: "通过",
    "needs-more-evidence": "补证",
    rejected: "驳回"
  };
  return addLog({
    ...state,
    initialLoopAdjudications: [record, ...(state.initialLoopAdjudications ?? [])]
  }, `已只读导入独立裁决「${verdictLabel[record.verdict]}」；绑定当前 MP/RP 与五门材料，不产生本地奖励。`, record.verdict === "approved" ? "progress" : "warning");
}

export interface V7EvidenceItem {
  id: string;
  label: string;
  runtimeState: "missing" | "partial" | "candidate";
  validationDebt: "formal-content" | "player-sample" | "formal-content-and-player-sample";
  summary: string;
  sourceIds: string[];
}

export interface V7StopConditionItem {
  id: string;
  label: string;
  state: "not-triggered-runtime" | "triggered-runtime" | "not-triggered-independent-study" | "triggered-independent-study" | "not-triggered-runtime-telemetry" | "triggered-runtime-telemetry" | "player-study-required" | "unresolved-runtime";
  summary: string;
  sourceIds: string[];
}

export interface V7ContentAuditStatus {
  stage: "collecting-runtime-evidence" | "runtime-package-ready" | "stop-condition-risk";
  validationStatus: "not-validated";
  playerStudyStatus: V7IndependentStudyStage;
  minimumSurface: V7EvidenceItem[];
  coreScenarios: V7EvidenceItem[];
  stopConditions: V7StopConditionItem[];
  counts: {
    minimumSurfaceCandidates: number;
    coreScenarioCandidates: number;
    triggeredStopConditions: number;
    playerStudyDebts: number;
  };
  summary: string;
}

function v7EvidenceItem(
  id: string,
  label: string,
  runtimeState: V7EvidenceItem["runtimeState"],
  summary: string,
  sourceIds: string[],
  validationDebt: V7EvidenceItem["validationDebt"] = "player-sample"
): V7EvidenceItem {
  return { id, label, runtimeState, validationDebt, summary, sourceIds };
}

/** V7 只审计当前运行证据与证据债；永远不把本地小时数或 seed 行数升级成 validated。 */
export function getV7ContentAuditStatus(data: FishingData, state: PlayerState): V7ContentAuditStatus {
  const evidence = [...(state.sessionEvidence ?? [])].sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
  const landed = evidence.filter((record) => record.outcome === "landed");
  const routeIds: VenueRouteId[] = ["familiar", "open-lure", "cover-attack"];
  const routeEvidence = Object.fromEntries(routeIds.map((routeId) => [routeId, evidence.filter((record) => record.routeId === routeId)])) as Record<VenueRouteId, SessionEvidenceRecord[]>;
  const routeLedgers = getRouteSessionLedgers(state);
  const initialLoop = getInitialLoopAuditStatus(data, state);
  const independentStudy = getV7IndependentStudyStatus(state);
  const runtimeTelemetry = getV7RuntimeTelemetryAggregateStatus(state);
  const migrationSubmission = getLatestProofSubmission(state, "migration");
  const routeSubmission = getLatestProofSubmission(state, "route");
  const recoveryChains = getRecoveryEvidenceChains(state);
  const completedRecovery = recoveryChains.find((chain) => chain.stage === "recovered" || chain.stage === "returned") ?? null;
  const directionReceipts = state.initialLoopActionReceipts ?? [];
  const directionKinds = new Set(directionReceipts.map((receipt) => receipt.direction));
  const venueIds = new Set(evidence.map((record) => record.venueId));

  const familiarSources = routeEvidence.familiar.map((record) => record.id);
  const lureSources = [...routeEvidence["open-lure"], ...routeEvidence["cover-attack"]].map((record) => record.id);
  const roleSources = {
    familiar: landed.filter((record) => record.routeId === "familiar").map((record) => record.id),
    stable: landed.filter((record) => record.routeId === "open-lure").map((record) => record.id),
    w5: landed.filter((record) => record.venueId === 2 && record.contentRole !== "w5-tail-candidate").map((record) => record.id),
    tail: landed.filter((record) => record.contentRole === "w5-tail-candidate").map((record) => record.id)
  };
  const minimumSurface = [
    v7EvidenceItem("two-waters", "两片水域", venueIds.has(1) && venueIds.has(2) ? "candidate" : venueIds.size ? "partial" : "missing", venueIds.has(1) && venueIds.has(2) ? "两片水域都有真实 Session；第二水域仍是运行候选，不冒充正式内容。" : "仍缺两片水域各自的真实 Session。", evidence.map((record) => record.id), "formal-content-and-player-sample"),
    v7EvidenceItem("w1-w5", "W1–W5 压力段", [1, 2, 3, 4, 5].every((segment) => evidence.some((record) => record.weightSegment === segment)) ? "candidate" : [1, 2, 3, 4, 5].every((segment) => data.weight_segments.some((item) => item.id === segment)) ? "partial" : "missing", "seed 配置行只算部分证据；必须由 W1–W5 各段真实 Session 才形成运行候选。", evidence.filter((record) => record.weightSegment && record.weightSegment <= 5).map((record) => record.id), "formal-content-and-player-sample"),
    v7EvidenceItem("two-rhythms", "传统与路亚节奏", familiarSources.length && lureSources.length ? "candidate" : familiarSources.length || lureSources.length ? "partial" : "missing", "要求熟悉鱼经营与主动搜索/呈现路线都留下 Session，而不是只换倍率。", [...familiarSources, ...lureSources], "formal-content-and-player-sample"),
    v7EvidenceItem("four-roles", "四类内容角色", Object.values(roleSources).every((sources) => sources.length) ? "candidate" : Object.values(roleSources).some((sources) => sources.length) ? "partial" : "missing", `熟悉鱼 ${roleSources.familiar.length} / 稳健鱼 ${roleSources.stable.length} / W5 普通 ${roleSources.w5.length} / 尾部 ${roleSources.tail.length}。`, Object.values(roleSources).flat(), "formal-content-and-player-sample"),
    v7EvidenceItem("three-personas", "三种路线人格", routeIds.every((routeId) => routeEvidence[routeId].length) ? "candidate" : routeIds.some((routeId) => routeEvidence[routeId].length) ? "partial" : "missing", `熟悉经营 ${routeEvidence.familiar.length} / 开阔稳健 ${routeEvidence["open-lure"].length} / 遮蔽物猛攻 ${routeEvidence["cover-attack"].length} 条结果。`, routeIds.flatMap((routeId) => routeEvidence[routeId].map((record) => record.id))),
    v7EvidenceItem("proof-and-exploration", "MP / RP / 探索 3", initialLoop.candidateMaterialsComplete ? "candidate" : initialLoop.entryPreviewAvailable ? "partial" : "missing", initialLoop.explorationThree.summary, [migrationSubmission?.id, routeSubmission?.id, ...initialLoop.explorationThree.sourceEvidenceIds].filter((id): id is string => Boolean(id))),
    v7EvidenceItem("non-task-loop", "稳定与搏金循环", directionKinds.has("stable") && directionKinds.has("cover-pursuit") ? "candidate" : directionKinds.size ? "partial" : "missing", "只读取玩家实际准备过的稳定/猛攻方向，不用 DAILY 完成数代替循环。", directionReceipts.map((receipt) => receipt.id)),
    v7EvidenceItem("identity-line", "长期身份线", directionKinds.has("career-identity") || roleSources.tail.length ? "candidate" : "missing", "生涯方向或尾部身份记录必须至少出现一种；正式身份内容仍待制作与玩家验证。", [...directionReceipts.filter((receipt) => receipt.direction === "career-identity").map((receipt) => receipt.id), ...roleSources.tail], "formal-content-and-player-sample")
  ];

  const oldTackleW5 = landed.find((record) => record.venueId === 2 && record.routeId === "familiar" && data.tackle_sets.find((tackle) => tackle.id === record.tackleId)?.strategy === "跑刀") ?? null;
  const ordinaryW5 = landed.find((record) => record.venueId === 2 && record.routeId !== "familiar" && record.contentRole !== "w5-tail-candidate" && Boolean(record.behaviorProofs?.length)) ?? null;
  const tailW5 = landed.find((record) => record.contentRole === "w5-tail-candidate") ?? null;
  const ordinaryBeforeTail = Boolean(ordinaryW5 && (!tailW5 || Date.parse(ordinaryW5.createdAt) < Date.parse(tailW5.createdAt)));
  const purchaseReturn = (state.tacklePlanReturnRecords ?? []).find((record) => evidence.some((result) => (
    Date.parse(result.createdAt) > Date.parse(record.createdAt)
    && result.venueId === record.venueId
    && result.pointId === record.pointId
    && result.routeId === record.routeId
    && result.outcome === "landed"
  ))) ?? null;
  const purchaseResult = purchaseReturn ? evidence.find((result) => (
    Date.parse(result.createdAt) > Date.parse(purchaseReturn.createdAt)
    && result.venueId === purchaseReturn.venueId
    && result.pointId === purchaseReturn.pointId
    && result.routeId === purchaseReturn.routeId
    && result.outcome === "landed"
  )) ?? null : null;
  const oldVenueReturn = directionReceipts.find((receipt) => receipt.direction === "old-venue-return") ?? null;
  const oldVenueReturnResult = oldVenueReturn ? evidence.find((record) => record.venueId === 1 && Date.parse(record.createdAt) > Date.parse(oldVenueReturn.createdAt)) ?? null : null;
  const coreScenarios = [
    v7EvidenceItem("new-water-old-tackle", "新场旧钓组", oldTackleW5 ? "candidate" : routeEvidence.familiar.length ? "partial" : "missing", oldTackleW5 ? "旧跑刀方案在第二水域产生真实上岸结果。" : "仍需旧方法在第二水域产生有效结果。", oldTackleW5 ? [oldTackleW5.id] : familiarSources),
    v7EvidenceItem("ordinary-w5-learning", "普通 W5 学习", ordinaryBeforeTail ? "candidate" : ordinaryW5 ? "partial" : "missing", ordinaryBeforeTail ? "普通 W5 的路线与行为证据先于尾部目标出现。" : "仍需在尾部目标前留下搜索、呈现与搏鱼行为证据。", [ordinaryW5?.id, tailW5?.id].filter((id): id is string => Boolean(id))),
    v7EvidenceItem("three-routes", "三路线并存", routeIds.every((routeId) => routeEvidence[routeId].length && routeLedgers.some((ledger) => ledger.routeId === routeId)) ? "candidate" : routeIds.some((routeId) => routeEvidence[routeId].length) ? "partial" : "missing", "三路线都需要 Session 结果与成本账，不能只存在按钮。", [...routeIds.flatMap((routeId) => routeEvidence[routeId].map((record) => record.id)), ...routeLedgers.map((ledger) => ledger.id)]),
    v7EvidenceItem("purchase-and-return", "购买后继续", purchaseReturn && purchaseResult ? "candidate" : (state.tacklePlanReturnRecords ?? []).length ? "partial" : "missing", purchaseReturn && purchaseResult ? `局部方案后保留 BRP ${purchaseReturn.baselineRecoveryPack} / OR ${purchaseReturn.operatingReserve}，并在原路线获得后续结果。` : "需要持久购买回执及同一目标的后续 Session 结果。", [purchaseReturn?.id, purchaseResult?.id].filter((id): id is string => Boolean(id))),
    v7EvidenceItem("environment-migration", "环境迁移", migrationSubmission ? "candidate" : state.migrationComparisons.length ? "partial" : "missing", migrationSubmission ? "MP 冻结包保存了旧假设、单变量调整与新结果。" : "仍需形成并提交一次 phase/区域修正。", [migrationSubmission?.id, state.migrationComparisons[0]?.id].filter((id): id is string => Boolean(id))),
    v7EvidenceItem("failure-recovery", "失败恢复", completedRecovery ? "candidate" : state.recoveryDecisions.length ? "partial" : "missing", completedRecovery ? completedRecovery.summary : "仍需损失后的显式选择与普通恢复结果。", completedRecovery ? [completedRecovery.decision.id, completedRecovery.sourceEvidence.id, completedRecovery.recoveryEvidence?.id ?? ""].filter(Boolean) : state.recoveryDecisions.map((record) => record.id)),
    v7EvidenceItem("old-water-return", "旧场回流", oldVenueReturn && oldVenueReturnResult ? "candidate" : oldVenueReturn ? "partial" : "missing", oldVenueReturn && oldVenueReturnResult ? "玩家主动选择回流，并在苇岸浅湾留下后续证据。" : "需要主动回流动作及其后的旧场 Session；新场不可玩不能替代。", [oldVenueReturn?.id, oldVenueReturnResult?.id].filter((id): id is string => Boolean(id))),
    v7EvidenceItem("no-mainline-loop", "无主线循环", migrationSubmission && routeSubmission && directionKinds.size >= 3 ? "candidate" : migrationSubmission || routeSubmission || directionKinds.size ? "partial" : "missing", `MP/RP 后已准备 ${directionKinds.size} 类非 DAILY 方向；至少三类才形成运行候选。`, [migrationSubmission?.id, routeSubmission?.id, ...directionReceipts.map((receipt) => receipt.id)].filter((id): id is string => Boolean(id)))
  ];

  const routeMetrics = routeIds.map((routeId) => {
    const records = routeEvidence[routeId];
    const ledgers = routeLedgers.filter((ledger) => ledger.routeId === routeId);
    return {
      routeId,
      averageNet: ledgers.length ? ledgers.reduce((sum, ledger) => sum + ledger.netLoop, 0) / ledgers.length : null,
      averageCost: ledgers.length ? ledgers.reduce((sum, ledger) => sum + ledger.totalCost, 0) / ledgers.length : null,
      successRate: records.length ? records.filter((record) => record.outcome === "landed").length / records.length : null,
      identityCount: records.filter((record) => record.contentRole === "w5-tail-candidate").length
    };
  });
  const metricsComplete = routeMetrics.every((metric) => metric.averageNet !== null && metric.averageCost !== null && metric.successRate !== null);
  const dominantRoute = metricsComplete ? routeMetrics.find((candidate) => routeMetrics.every((other) => (
    candidate.averageNet! >= other.averageNet!
    && candidate.averageCost! <= other.averageCost!
    && candidate.successRate! >= other.successRate!
    && candidate.identityCount >= other.identityCount
  ))) ?? null : null;
  const recoveryMinutes = completedRecovery?.recoveryEvidence
    ? (Date.parse(completedRecovery.recoveryEvidence.createdAt) - Date.parse(completedRecovery.decision.createdAt)) / 60_000
    : null;
  const recoveryExceeded = Boolean(completedRecovery?.recoveryEvidence && (
    completedRecovery.recoveryEvidence.createdAtDay > completedRecovery.decision.createdAtDay
    || (recoveryMinutes ?? 0) > 60
  ));
  const runtimeStopConditions: V7StopConditionItem[] = [
    { id: "bigger-pricier-perception", label: "第二水域只被理解为更大更贵", state: "player-study-required", summary: "需要玩家解释与 70% 停止线样本；运行日志不能代替感知。", sourceIds: [] },
    { id: "full-set-tax", label: "普通 W5 必须整套换装", state: oldTackleW5 ? "not-triggered-runtime" : "unresolved-runtime", summary: oldTackleW5 ? "已有旧跑刀方案的 W5 有效结果。" : "当前没有旧方案有效结果，尚不能排除整套换装门槛。", sourceIds: oldTackleW5 ? [oldTackleW5.id] : [] },
    { id: "old-water-abandoned", label: "后续阶段无人主动回旧场", state: oldVenueReturn && oldVenueReturnResult ? "not-triggered-runtime" : "unresolved-runtime", summary: oldVenueReturn && oldVenueReturnResult ? "已有主动回流及后续旧场证据。" : "仍缺主动回流完成态。", sourceIds: [oldVenueReturn?.id, oldVenueReturnResult?.id].filter((id): id is string => Boolean(id)) },
    { id: "route-dominance", label: "一条路线全面占优", state: dominantRoute ? "triggered-runtime" : metricsComplete ? "not-triggered-runtime" : "player-study-required", summary: dominantRoute ? `${dominantRoute.routeId} 在当前小样本的收益、成本、成功与身份同时不劣，必须暂停扩量检查。` : metricsComplete ? "当前运行样本未出现四维同时占优；仍需玩家分布验证。" : "三路线样本与账本未齐，无法判断全面占优。", sourceIds: routeLedgers.map((ledger) => ledger.id) },
    { id: "cannot-explain-revision", label: "玩家不能解释 revision 修正", state: migrationSubmission ? "not-triggered-runtime" : "unresolved-runtime", summary: migrationSubmission ? "当前玩家已有冻结 MP 解释；人口比例仍需测试。" : "当前缺少可追溯的 revision/区域修正解释。", sourceIds: migrationSubmission ? [migrationSubmission.id] : [] },
    { id: "recovery-too-long", label: "合理失败恢复超过标准 Session", state: recoveryExceeded ? "triggered-runtime" : completedRecovery ? "not-triggered-runtime" : "unresolved-runtime", summary: recoveryExceeded ? `恢复耗时约 ${Math.round(recoveryMinutes ?? 0)} 分钟或跨日，触发停止风险。` : completedRecovery ? `恢复在同日约 ${Math.max(0, Math.round(recoveryMinutes ?? 0))} 分钟内形成。` : "尚无完整恢复链。", sourceIds: completedRecovery ? [completedRecovery.decision.id, completedRecovery.recoveryEvidence?.id ?? ""].filter(Boolean) : [] },
    { id: "daily-or-mainline-only", label: "循环后只剩每日或下一主线", state: directionKinds.size >= 3 ? "not-triggered-runtime" : "unresolved-runtime", summary: directionKinds.size >= 3 ? `已有 ${directionKinds.size} 类非 DAILY 行动回执。` : "仍需至少三类非 DAILY 自主行动完成态。", sourceIds: directionReceipts.map((receipt) => receipt.id) },
    { id: "long-session-compounding", label: "长时在线按比例拉开关键成长", state: "player-study-required", summary: "需要短/标准/长 Session 的玩家经济分布，单机状态不能证明时间公平。", sourceIds: routeLedgers.map((ledger) => ledger.id) },
    { id: "separate-lure-shell", label: "G5 被迫另建路亚全局页面", state: "not-triggered-runtime", summary: "传统与路亚继续复用同一水域、钓具、鱼护、生涯主路径。", sourceIds: ["shared-game-mode-shell"] }
  ];
  const aggregateDrivenStopIds = new Set<string>(["bigger-pricier-perception", "full-set-tax", "old-water-abandoned", "route-dominance", "cannot-explain-revision", "daily-or-mainline-only", "long-session-compounding"]);
  const triggeredByIndependentStudy = new Set(independentStudy.triggeredStopConditionIds);
  const independentStudyResolved = independentStudy.stage === "independently-reviewed" || independentStudy.stage === "stop-condition-triggered";
  const independentlyReviewedStopConditions: V7StopConditionItem[] = runtimeStopConditions.map((item) => {
    if (item.state === "triggered-runtime" || !independentStudyResolved || !aggregateDrivenStopIds.has(item.id)) return item;
    if (triggeredByIndependentStudy.has(item.id as V7StudyStopConditionId)) {
      return { ...item, state: "triggered-independent-study", summary: `可信群体分析触发：${independentStudy.latestResult?.resultSummary ?? item.summary}`, sourceIds: [independentStudy.latestResult?.resultId ?? ""].filter(Boolean) };
    }
    return { ...item, state: "not-triggered-independent-study", summary: `可信群体分析当前未触发该停止线；${item.summary}`, sourceIds: [independentStudy.latestResult?.resultId ?? ""].filter(Boolean) };
  });
  const telemetryResolved = (runtimeTelemetry.stage === "monitoring-clear" || runtimeTelemetry.stage === "hold-required") && runtimeTelemetry.latestResult;
  const stopConditions: V7StopConditionItem[] = independentlyReviewedStopConditions.map((item) => {
    if (!telemetryResolved) return item;
    const snapshot = runtimeTelemetry.latestResult!.stopConditionSnapshots.find((entry) => entry.stopConditionId === item.id);
    if (!snapshot) return item;
    return {
      ...item,
      state: snapshot.state === "triggered" ? "triggered-runtime-telemetry" : "not-triggered-runtime-telemetry",
      summary: `可信运行遥测${snapshot.state === "triggered" ? "触发" : "未触发"}：${snapshot.rationale}`,
      sourceIds: [runtimeTelemetry.latestResult!.resultId, ...snapshot.packageIds, ...snapshot.evidenceRefs]
    };
  });

  const minimumSurfaceCandidates = minimumSurface.filter((item) => item.runtimeState === "candidate").length;
  const coreScenarioCandidates = coreScenarios.filter((item) => item.runtimeState === "candidate").length;
  const triggeredStopConditions = stopConditions.filter((item) => item.state === "triggered-runtime" || item.state === "triggered-independent-study" || item.state === "triggered-runtime-telemetry").length;
  const playerStudyDebts = independentStudyResolved ? 0 : stopConditions.filter((item) => item.state === "player-study-required").length
    + [...minimumSurface, ...coreScenarios].filter((item) => item.validationDebt === "player-sample" || item.validationDebt === "formal-content-and-player-sample").length;
  const stage: V7ContentAuditStatus["stage"] = triggeredStopConditions
    ? "stop-condition-risk"
    : minimumSurfaceCandidates === minimumSurface.length && coreScenarioCandidates === coreScenarios.length
      ? "runtime-package-ready"
      : "collecting-runtime-evidence";
  return {
    stage,
    validationStatus: "not-validated",
    playerStudyStatus: independentStudy.stage,
    minimumSurface,
    coreScenarios,
    stopConditions,
    counts: { minimumSurfaceCandidates, coreScenarioCandidates, triggeredStopConditions, playerStudyDebts },
    summary: stage === "stop-condition-risk"
      ? `当前运行样本触发 ${triggeredStopConditions} 条停止风险；必须先检查，不能把 V7 升级为 validated。`
      : stage === "runtime-package-ready"
        ? "八个核心情景已形成可追溯运行候选包；正式内容、6–8 Session 分布、回流与玩家理解仍待外部验证。"
        : `最小内容面 ${minimumSurfaceCandidates}/${minimumSurface.length}、核心情景 ${coreScenarioCandidates}/${coreScenarios.length} 形成运行候选；继续补真实链条，不按小时数补齐。`
  };
}

export interface V7PlayerStudyEligibility {
  eligible: boolean;
  nextVersion: number;
  selectedStandardSessionIds: string[];
  checks: {
    runtimeEvidencePackage: boolean;
    standardSessionWindow: number;
    oldWaterReturn: boolean;
    proofBindings: boolean;
    questionnaireComplete: boolean;
  };
  reason: string;
}

function getV7StudySessionWindow(state: PlayerState): RouteSessionLedger[] {
  const evidence = [...(state.sessionEvidence ?? [])].sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
  const secondWaterEntry = evidence.find((record) => record.venueId === 2);
  if (!secondWaterEntry) return [];
  const entryTime = Date.parse(secondWaterEntry.sessionStartedAt ?? secondWaterEntry.createdAt);
  const sessionTimes = new Map<string, number>();
  for (const record of evidence) {
    const id = sessionLedgerId(record);
    const time = Date.parse(record.sessionStartedAt ?? record.createdAt);
    sessionTimes.set(id, Math.min(sessionTimes.get(id) ?? time, time));
  }
  return getRouteSessionLedgers(state)
    .filter((ledger) => ledger.isStandard && (sessionTimes.get(ledger.id) ?? 0) >= entryTime)
    .sort((left, right) => (sessionTimes.get(left.id) ?? 0) - (sessionTimes.get(right.id) ?? 0))
    .slice(0, 8);
}

function getV7OldWaterReturnPair(state: PlayerState): { receipt: InitialLoopActionReceipt; result: SessionEvidenceRecord } | null {
  const receipt = (state.initialLoopActionReceipts ?? []).find((item) => item.direction === "old-venue-return") ?? null;
  if (!receipt) return null;
  const result = [...(state.sessionEvidence ?? [])]
    .filter((record) => record.venueId === 1 && Date.parse(record.createdAt) > Date.parse(receipt.createdAt))
    .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt))[0] ?? null;
  return result ? { receipt, result } : null;
}

function isV7QuestionnaireComplete(input: V7PlayerStudyQuestionnaire | null): boolean {
  if (!input || input.participantCode.trim().length < 3) return false;
  return [
    input.secondWaterExplanation,
    input.revisionExplanation,
    input.routeTradeoffExplanation,
    input.oldWaterReturnExplanation,
    input.postLoopGoalExplanation
  ].every((value) => isSubstantiveText(value));
}

export function getLatestV7PlayerStudySubmission(state: PlayerState): V7PlayerStudySubmissionRecord | null {
  return [...(state.v7PlayerStudySubmissions ?? [])].sort((left, right) => right.version - left.version)[0] ?? null;
}

export function getV7PlayerStudyEligibility(
  data: FishingData,
  state: PlayerState,
  questionnaire: V7PlayerStudyQuestionnaire | null = null
): V7PlayerStudyEligibility {
  const audit = getV7ContentAuditStatus(data, state);
  const initialLoop = getInitialLoopAuditStatus(data, state);
  const migration = getLatestProofSubmission(state, "migration");
  const route = getLatestProofSubmission(state, "route");
  const standardSessions = getV7StudySessionWindow(state);
  const oldWaterReturn = getV7OldWaterReturnPair(state);
  const runtimeEvidencePackage = audit.counts.minimumSurfaceCandidates === audit.minimumSurface.length
    && audit.counts.coreScenarioCandidates === audit.coreScenarios.length;
  const proofBindings = Boolean(initialLoop.candidateFingerprint && migration && route);
  const questionnaireComplete = isV7QuestionnaireComplete(questionnaire);
  const eligible = runtimeEvidencePackage
    && standardSessions.length >= 6
    && Boolean(oldWaterReturn)
    && proofBindings
    && questionnaireComplete;
  const nextVersion = Math.max(0, ...(state.v7PlayerStudySubmissions ?? []).map((record) => record.version)) + 1;
  const reason = !runtimeEvidencePackage
    ? "需先补齐八项最低内容面和八个核心情景的运行来源。"
    : standardSessions.length < 6
      ? `第二水域进入后只有 ${standardSessions.length}/6 个标准 Session；不按在线小时数折算。`
      : !oldWaterReturn
        ? "需先完成一次主动旧场回流，并留下回流后的真实 Session 结果。"
        : !proofBindings
          ? "需先形成当前 MP/RP 冻结绑定和初始循环候选指纹。"
          : !questionnaireComplete
            ? "请使用匿名样本编号，并完整回答五个解释问题。"
            : `可冻结 ${standardSessions.length} 个标准 Session 与原始回答；提交后仍等待外部群体分析。`;
  return {
    eligible,
    nextVersion,
    selectedStandardSessionIds: standardSessions.map((ledger) => ledger.id),
    checks: {
      runtimeEvidencePackage,
      standardSessionWindow: standardSessions.length,
      oldWaterReturn: Boolean(oldWaterReturn),
      proofBindings,
      questionnaireComplete
    },
    reason
  };
}

function v7PlayerStudyRiskFlags(questionnaire: V7PlayerStudyQuestionnaire): V7PlayerStudyRiskFlag[] {
  return [
    questionnaire.secondWaterPerception === "bigger-pricier" ? "bigger-pricier" : null,
    questionnaire.fullSetPerception === "required" ? "full-set-required" : null,
    questionnaire.oldWaterReturnReason === "new-water-blocked" ? "new-water-blocked" : null,
    questionnaire.postLoopGoal === "daily-only" || questionnaire.postLoopGoal === "mainline-only" ? "daily-mainline-only" : null,
    questionnaire.sessionPacing !== "balanced" ? "session-pacing-concern" : null
  ].filter((flag): flag is V7PlayerStudyRiskFlag => Boolean(flag));
}

export function getV7PlayerStudySubmissionFingerprint(record: Omit<V7PlayerStudySubmissionRecord, "packageFingerprint"> | V7PlayerStudySubmissionRecord): string {
  const { packageFingerprint: _ignored, ...payload } = record as V7PlayerStudySubmissionRecord;
  return fingerprint(payload);
}

export function submitV7PlayerStudyPackage(
  data: FishingData,
  state: PlayerState,
  questionnaireInput: V7PlayerStudyQuestionnaire
): PlayerState {
  const questionnaire: V7PlayerStudyQuestionnaire = {
    ...questionnaireInput,
    participantCode: questionnaireInput.participantCode.trim(),
    secondWaterExplanation: questionnaireInput.secondWaterExplanation.trim(),
    revisionExplanation: questionnaireInput.revisionExplanation.trim(),
    routeTradeoffExplanation: questionnaireInput.routeTradeoffExplanation.trim(),
    oldWaterReturnExplanation: questionnaireInput.oldWaterReturnExplanation.trim(),
    postLoopGoalExplanation: questionnaireInput.postLoopGoalExplanation.trim()
  };
  const eligibility = getV7PlayerStudyEligibility(data, state, questionnaire);
  if (!eligibility.eligible) return addLog(state, `V7 玩家样本尚不能冻结：${eligibility.reason}`, "warning");

  const audit = getV7ContentAuditStatus(data, state);
  const initialLoop = getInitialLoopAuditStatus(data, state);
  const migration = getLatestProofSubmission(state, "migration");
  const route = getLatestProofSubmission(state, "route");
  const oldWaterReturn = getV7OldWaterReturnPair(state);
  const ledgers = getV7StudySessionWindow(state);
  const selectedIds = new Set(ledgers.map((ledger) => ledger.id));
  const selectedEvidence = [...state.sessionEvidence]
    .filter((record) => selectedIds.has(sessionLedgerId(record)))
    .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
  if (!initialLoop.candidateFingerprint || !migration || !route || !oldWaterReturn) {
    return addLog(state, "V7 玩家样本来源已变化，请重新检查运行证据与 MP/RP 绑定。", "warning");
  }
  const createdAt = new Date().toISOString();
  const recordWithoutFingerprint: Omit<V7PlayerStudySubmissionRecord, "packageFingerprint"> = {
    id: createId("v7-player-study"),
    version: eligibility.nextVersion,
    schemaVersion: 1,
    status: "awaiting-independent-analysis",
    participantCode: questionnaire.participantCode,
    questionnaire: { ...questionnaire },
    selfReportedRiskFlags: v7PlayerStudyRiskFlags(questionnaire),
    snapshot: {
      audit: {
        runtimeStage: audit.stage,
        validationStatus: "not-validated",
        minimumSurfaceCandidates: audit.counts.minimumSurfaceCandidates,
        coreScenarioCandidates: audit.counts.coreScenarioCandidates,
        triggeredStopConditions: audit.counts.triggeredStopConditions,
        minimumSurface: audit.minimumSurface.map((item) => ({ id: item.id, runtimeState: item.runtimeState, sourceIds: [...item.sourceIds] })),
        coreScenarios: audit.coreScenarios.map((item) => ({ id: item.id, runtimeState: item.runtimeState, sourceIds: [...item.sourceIds] })),
        stopConditions: audit.stopConditions.map((item) => ({ id: item.id, state: item.state, sourceIds: [...item.sourceIds] }))
      },
      initialLoopCandidateFingerprint: initialLoop.candidateFingerprint,
      proofBindings: [migration, route].map((submission) => ({
        kind: submission.kind,
        submissionId: submission.id,
        version: submission.version,
        snapshotFingerprint: getProofSubmissionFingerprint(submission)
      })) as V7PlayerStudySubmissionRecord["snapshot"]["proofBindings"],
      standardSessions: ledgers.map((ledger) => ({ ...ledger })),
      sessionEvidence: selectedEvidence.map(snapshotProofEvidence),
      oldWaterReturn: {
        receipt: { ...oldWaterReturn.receipt },
        resultEvidence: snapshotProofEvidence(oldWaterReturn.result)
      }
    },
    createdAtDay: state.currentDay,
    createdAt
  };
  const record: V7PlayerStudySubmissionRecord = {
    ...recordWithoutFingerprint,
    packageFingerprint: getV7PlayerStudySubmissionFingerprint(recordWithoutFingerprint)
  };
  return addLog({
    ...state,
    v7PlayerStudySubmissions: [record, ...(state.v7PlayerStudySubmissions ?? [])]
  }, `V7 玩家样本包 v${record.version} 已冻结；包含 ${record.snapshot.standardSessions.length} 个标准 Session，等待独立群体分析。`, "progress");
}

export function serializeV7PlayerStudySubmission(record: V7PlayerStudySubmissionRecord): string {
  return JSON.stringify(record, null, 2);
}

export type V7IndependentStudyStage = "not-integrated" | "awaiting-independent-result" | "independently-reviewed" | "needs-more-evidence" | "stop-condition-triggered" | "stale";

export interface V7IndependentStudyStatus {
  stage: V7IndependentStudyStage;
  latestResult: V7PlayerStudyAggregateRecord | null;
  triggeredStopConditionIds: V7StudyStopConditionId[];
  summary: string;
}

export function getV7PlayerStudyAggregateEnvelopeFingerprint(envelope: V7PlayerStudyAggregateEnvelope): string {
  return fingerprint(envelope);
}

export function getV7PlayerStudyAggregateRecordEnvelopeFingerprint(record: V7PlayerStudyAggregateRecord): string {
  const {
    trust: _trust,
    importedAtDay: _importedAtDay,
    importedAt: _importedAt,
    transportVerifiedAt: _transportVerifiedAt,
    ...envelope
  } = record;
  return getV7PlayerStudyAggregateEnvelopeFingerprint(envelope);
}

function isRate(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function validShareRecord(record: Record<string, number>, expectedKeys: string[]): boolean {
  const keys = Object.keys(record);
  if (keys.length !== expectedKeys.length || !expectedKeys.every((key) => keys.includes(key))) return false;
  if (!keys.every((key) => isRate(record[key]))) return false;
  return Math.abs(keys.reduce((sum, key) => sum + record[key], 0) - 1) <= 0.001;
}

function deriveV7StudyStopConditions(envelope: V7PlayerStudyAggregateEnvelope): V7StudyStopConditionId[] {
  const { metrics, thresholds } = envelope;
  return [
    metrics.biggerPricierRate > 0.7 ? "bigger-pricier-perception" : null,
    metrics.fullSetRequiredRate > thresholds.fullSetRequiredRateMax ? "full-set-tax" : null,
    metrics.proactiveOldWaterReturnRate < thresholds.proactiveOldWaterReturnRateMin ? "old-water-abandoned" : null,
    metrics.routeDominanceDetected ? "route-dominance" : null,
    metrics.revisionExplanationPassRate < thresholds.revisionExplanationPassRateMin ? "cannot-explain-revision" : null,
    metrics.dailyOrMainlineOnlyRate > thresholds.dailyOrMainlineOnlyRateMax ? "daily-or-mainline-only" : null,
    metrics.longSessionCompoundingDetected ? "long-session-compounding" : null
  ].filter((id): id is V7StudyStopConditionId => Boolean(id));
}

function validateV7AggregateEnvelope(state: PlayerState, envelope: V7PlayerStudyAggregateEnvelope): string | null {
  const latestSubmission = getLatestV7PlayerStudySubmission(state);
  if (!latestSubmission) return "当前没有可绑定的 V7 玩家样本包";
  if (envelope.schemaVersion !== 1) return "不支持的群体分析 schema";
  if (!isSubstantiveText(envelope.authorityName) || !isSubstantiveText(envelope.preregistrationId) || !isSubstantiveText(envelope.methodSummary) || !isSubstantiveText(envelope.resultSummary)) {
    return "分析来源、预注册、方法或结果摘要不完整";
  }
  if (!Number.isFinite(Date.parse(envelope.issuedAt))) return "群体分析时间无效";
  const { metrics, thresholds } = envelope;
  const metricRates = [metrics.biggerPricierRate, metrics.fullSetRequiredRate, metrics.proactiveOldWaterReturnRate, metrics.revisionExplanationPassRate, metrics.dailyOrMainlineOnlyRate, metrics.pacingConcernRate, metrics.postLoopContinuationRate];
  const thresholdRates = [thresholds.fullSetRequiredRateMax, thresholds.proactiveOldWaterReturnRateMin, thresholds.revisionExplanationPassRateMin, thresholds.dailyOrMainlineOnlyRateMax, thresholds.pacingConcernRateMax, thresholds.postLoopContinuationRateMin];
  if (!Number.isInteger(metrics.sampleCount) || metrics.sampleCount < 1 || !Number.isInteger(thresholds.preregisteredMinimumSampleCount) || thresholds.preregisteredMinimumSampleCount < 1) return "样本数或预注册最小样本数无效";
  if (!metricRates.every(isRate) || !thresholdRates.every(isRate)) return "群体比例或预注册阈值超出 0–1";
  if (!validShareRecord(metrics.routeChoiceShare, ["familiar", "open-lure", "cover-attack"])) return "三路线选择分布不完整或总和不为 1";
  if (!validShareRecord(metrics.postLoopGoalShare, ["stable", "w5-mastery", "cover-pursuit", "old-venue-return", "career-identity", "daily-only", "mainline-only"])) return "循环后目标分布不完整或总和不为 1";
  if (metrics.routeDominanceDetected !== Boolean(metrics.dominantRoute)) return "路线全面占优标记与路线 ID 不一致";
  if (envelope.bindings.length !== metrics.sampleCount) return "样本数与绑定包数量不一致";
  const bindingKeys = new Set(envelope.bindings.map((binding) => `${binding.submissionId}:${binding.version}:${binding.packageFingerprint}`));
  if (bindingKeys.size !== envelope.bindings.length || envelope.bindings.some((binding) => !binding.submissionId || !binding.packageFingerprint || !Number.isInteger(binding.version) || binding.version < 1)) return "样本绑定重复或字段无效";
  const currentBinding = envelope.bindings.find((binding) => binding.submissionId === latestSubmission.id);
  if (!currentBinding || currentBinding.version !== latestSubmission.version || currentBinding.packageFingerprint !== latestSubmission.packageFingerprint) return "群体结果没有绑定当前最新本地样本包";
  for (const local of state.v7PlayerStudySubmissions ?? []) {
    const binding = envelope.bindings.find((item) => item.submissionId === local.id);
    if (binding && (binding.version !== local.version || binding.packageFingerprint !== local.packageFingerprint)) return "群体结果中的已知本地样本指纹不匹配";
  }
  const boundLocal = (state.v7PlayerStudySubmissions ?? []).filter((local) => envelope.bindings.some((binding) => binding.submissionId === local.id));
  const lowerBound = (flag: V7PlayerStudyRiskFlag) => boundLocal.filter((local) => local.selfReportedRiskFlags.includes(flag)).length / metrics.sampleCount;
  if (metrics.biggerPricierRate + 0.0001 < lowerBound("bigger-pricier")
    || metrics.fullSetRequiredRate + 0.0001 < lowerBound("full-set-required")
    || metrics.dailyOrMainlineOnlyRate + 0.0001 < lowerBound("daily-mainline-only")
    || metrics.pacingConcernRate + 0.0001 < lowerBound("session-pacing-concern")) return "群体比例低于已知本地原始回答的最小占比";
  for (const routeId of ["familiar", "open-lure", "cover-attack"] as const) {
    const localShare = boundLocal.filter((local) => local.questionnaire.routeChoice === routeId).length / metrics.sampleCount;
    if (metrics.routeChoiceShare[routeId] + 0.0001 < localShare) return "路线分布低于已知本地原始选择的最小占比";
  }
  for (const goal of ["stable", "w5-mastery", "cover-pursuit", "old-venue-return", "career-identity", "daily-only", "mainline-only"] as const) {
    const localShare = boundLocal.filter((local) => local.questionnaire.postLoopGoal === goal).length / metrics.sampleCount;
    if (metrics.postLoopGoalShare[goal] + 0.0001 < localShare) return "目标分布低于已知本地原始选择的最小占比";
  }
  const derivedStops = deriveV7StudyStopConditions(envelope).sort();
  const declaredStops = [...new Set(envelope.triggeredStopConditionIds)].sort();
  if (declaredStops.length !== envelope.triggeredStopConditionIds.length || canonicalJson(derivedStops) !== canonicalJson(declaredStops)) return "声明的停止线与指标/预注册阈值不一致";
  const enoughSamples = metrics.sampleCount >= thresholds.preregisteredMinimumSampleCount;
  const supplementaryGatesPass = metrics.pacingConcernRate <= thresholds.pacingConcernRateMax
    && metrics.postLoopContinuationRate >= thresholds.postLoopContinuationRateMin;
  if (envelope.verdict === "player-evidence-supported" && (!enoughSamples || derivedStops.length || !supplementaryGatesPass)) return "样本量、停止线或补充门槛不支持通过结论";
  if (envelope.verdict === "stop-condition-triggered" && (!enoughSamples || !derivedStops.length)) return "停止线结论必须达到预注册样本数并命中至少一条停止线";
  if (envelope.verdict === "needs-more-evidence" && envelope.triggeredStopConditionIds.length) return "补样结论不能把未定比例声明为已触发停止线";
  return null;
}

export function importV7PlayerStudyAggregateResult(
  state: PlayerState,
  envelope: V7PlayerStudyAggregateEnvelope,
  attestation: V7PlayerStudyAggregateTransportAttestation
): PlayerState {
  const reject = (reason: string) => addLog(state, `V7 群体分析导入被拒绝：${reason}`, "warning");
  if ((state.v7PlayerStudyAggregateResults ?? []).some((record) => record.resultId === envelope.resultId)) return reject("结果 ID 已导入，群体分析记录只追加且不可覆盖");
  if (attestation.integrationId !== "v7-player-study-analysis-adapter-v1" || attestation.channel !== "verified-server") return reject("不是可信 V7 研究服务适配层");
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7PlayerStudyAggregateEnvelopeFingerprint(envelope)) return reject("来源或载荷完整性校验失败");
  if (!Number.isFinite(Date.parse(attestation.verifiedAt))) return reject("传输验证时间无效");
  const invalidReason = validateV7AggregateEnvelope(state, envelope);
  if (invalidReason) return reject(invalidReason);
  const record: V7PlayerStudyAggregateRecord = {
    ...envelope,
    trust: "verified-server",
    importedAtDay: state.currentDay,
    importedAt: new Date().toISOString(),
    transportVerifiedAt: attestation.verifiedAt
  };
  const verdictLabel: Record<V7PlayerStudyAggregateRecord["verdict"], string> = {
    "player-evidence-supported": "玩家证据通过独立复核",
    "needs-more-evidence": "需要更多样本",
    "stop-condition-triggered": `触发 ${record.triggeredStopConditionIds.length} 条停止线`
  };
  return addLog({
    ...state,
    v7PlayerStudyAggregateResults: [record, ...(state.v7PlayerStudyAggregateResults ?? [])]
  }, `已只读导入 V7 群体分析：${verdictLabel[record.verdict]}；正式内容与经济仍未 validated。`, record.verdict === "player-evidence-supported" ? "progress" : "warning");
}

/**
 * 只接受可信服务传入的 W5 口径裁决。即使两个结果都通过，记录也只解除冲突，
 * 不会改写 manifest、candidate binding 或运行数值。
 */
export function importV7FormalContentAdjudication(
  state: PlayerState,
  envelope: V7FormalContentAdjudicationEnvelope,
  attestation: V7FormalContentAdjudicationTransportAttestation,
  manifest: V7FormalContentManifest = V7_FORMAL_CONTENT_MANIFEST
): PlayerState {
  const reject = (reason: string) => addLog(state, `V7 正式内容口径裁决导入被拒绝：${reason}`, "warning");
  if ((state.v7FormalContentAdjudications ?? []).some((record) => record.resultId === envelope.resultId)) return reject("结果 ID 已导入，裁决记录只追加且不可覆盖");
  if (attestation.integrationId !== "v7-formal-content-adjudication-adapter-v1" || attestation.channel !== "verified-server") return reject("不是可信 V7 正式内容裁决适配层");
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7FormalContentAdjudicationEnvelopeFingerprint(envelope)) return reject("来源或载荷完整性校验失败");
  if (!Number.isFinite(Date.parse(attestation.verifiedAt))) return reject("传输验证时间无效");
  const issue = validateV7FormalContentAdjudicationEnvelope(envelope, manifest);
  if (issue) return reject(issue);
  const record: V7FormalContentAdjudicationRecord = {
    ...envelope,
    trust: "verified-server",
    importedAtDay: state.currentDay,
    importedAt: new Date().toISOString(),
    transportVerifiedAt: attestation.verifiedAt
  };
  const kindLabel = record.decisionKind === "benchmark-profile" ? "W5 基准 profile" : "W5 单位与分账";
  const verdictLabel = record.verdict === "approved" ? "通过" : record.verdict === "needs-more-evidence" ? "补证" : "驳回";
  return addLog({
    ...state,
    v7FormalContentAdjudications: [record, ...(state.v7FormalContentAdjudications ?? [])]
  }, `已只读导入${kindLabel}裁决「${verdictLabel}」；候选字段和运行数值均未改写。`, record.verdict === "approved" ? "progress" : "warning");
}

export function getV7FormalCalibrationCurrentEvidenceContext(
  data: FishingData,
  state: PlayerState
): V7FormalCalibrationCurrentEvidenceContext {
  const runtimeAudit = getV7ContentAuditStatus(data, state);
  const independentStudy = getV7IndependentStudyStatus(state);
  const latestStudy = independentStudy.latestResult;
  const stopConditions = runtimeAudit.stopConditions.map((item) => ({
    id: item.id,
    state: item.state,
    sourceIds: [...item.sourceIds]
  }));
  return {
    runtimeAuditFingerprint: getV7FormalCalibrationRuntimeAuditFingerprint({
      stage: runtimeAudit.stage,
      validationStatus: runtimeAudit.validationStatus,
      counts: { ...runtimeAudit.counts },
      stopConditions
    }),
    standardSessionEvidenceIds: getV7StudySessionWindow(state).map((ledger) => ledger.id),
    playerStudyResultId: latestStudy?.resultId ?? null,
    playerStudyEnvelopeFingerprint: latestStudy ? getV7PlayerStudyAggregateRecordEnvelopeFingerprint(latestStudy) : null,
    playerStudyVerdict: latestStudy?.verdict ?? null,
    independentStudyStage: independentStudy.stage,
    triggeredStopConditionIds: stopConditions.filter((item) => item.state === "triggered-runtime" || item.state === "triggered-independent-study").map((item) => item.id)
  };
}

export function getV7FormalCalibrationSelectionAudit(data: FishingData, state: PlayerState) {
  return getV7FormalCalibrationSelectionStatus(
    state.v7FormalContentAdjudications,
    state.v7FormalCalibrationSelections,
    V7_FORMAL_CONTENT_MANIFEST,
    getV7FormalCalibrationCurrentEvidenceContext(data, state)
  );
}

/** 可信配置服务只批准开始校准的字段；不会改写正式来源清单或运行 seed。 */
export function importV7FormalCalibrationSelection(
  data: FishingData,
  state: PlayerState,
  envelope: V7FormalCalibrationSelectionEnvelope,
  attestation: V7FormalCalibrationSelectionTransportAttestation
): PlayerState {
  const reject = (reason: string) => addLog(state, `V7 calibration selection 导入被拒绝：${reason}`, "warning");
  if ((state.v7FormalCalibrationSelections ?? []).some((record) => record.selectionId === envelope.selectionId)) return reject("selection ID 已导入，记录只追加且不可覆盖");
  if (attestation.integrationId !== "v7-formal-calibration-selection-adapter-v1" || attestation.channel !== "verified-server") return reject("不是可信 calibration selection 适配层");
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7FormalCalibrationSelectionEnvelopeFingerprint(envelope)) return reject("来源或载荷完整性校验失败");
  if (!Number.isFinite(Date.parse(attestation.verifiedAt))) return reject("传输验证时间无效");
  const issue = validateV7FormalCalibrationSelectionEnvelope(
    envelope,
    state.v7FormalContentAdjudications,
    V7_FORMAL_CONTENT_MANIFEST,
    getV7FormalCalibrationCurrentEvidenceContext(data, state)
  );
  if (issue) return reject(issue);
  const record: V7FormalCalibrationSelectionRecord = {
    ...envelope,
    trust: "verified-server",
    importedAtDay: state.currentDay,
    importedAt: new Date().toISOString(),
    transportVerifiedAt: attestation.verifiedAt
  };
  return addLog({
    ...state,
    v7FormalCalibrationSelections: [record, ...(state.v7FormalCalibrationSelections ?? [])]
  }, `已只读导入 calibration selection ${record.calibrationVersion}；选择 ${record.fieldSelections.length} 个字段开始内部校准，formal manifest 与运行值保持不变。`, "progress");
}

export function getV7FormalCalibrationEvidenceAudit(data: FishingData, state: PlayerState) {
  return getV7FormalCalibrationEvidenceStatus(
    getV7FormalCalibrationSelectionAudit(data, state),
    state.v7FormalCalibrationEvidence,
    state.v7FormalCalibrationReviews
  );
}

/** 校准服务冻结原始分布与预注册结果；客户端不能生成或编辑。 */
export function importV7FormalCalibrationEvidence(
  data: FishingData,
  state: PlayerState,
  envelope: V7FormalCalibrationEvidenceEnvelope,
  attestation: V7FormalCalibrationEvidenceTransportAttestation
): PlayerState {
  const reject = (reason: string) => addLog(state, `V7 calibration evidence 导入被拒绝：${reason}`, "warning");
  if ((state.v7FormalCalibrationEvidence ?? []).some((record) => record.evidenceId === envelope.evidenceId)) return reject("evidence ID 已导入，记录只追加且不可覆盖");
  if (attestation.integrationId !== "v7-formal-calibration-evidence-adapter-v1" || attestation.channel !== "verified-server") return reject("不是可信 calibration evidence 适配层");
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7FormalCalibrationEvidenceEnvelopeFingerprint(envelope)) return reject("来源或载荷完整性校验失败");
  if (!Number.isFinite(Date.parse(attestation.verifiedAt))) return reject("传输验证时间无效");
  const issue = validateV7FormalCalibrationEvidenceEnvelope(envelope, getV7FormalCalibrationSelectionAudit(data, state));
  if (issue) return reject(issue);
  const record: V7FormalCalibrationEvidenceRecord = { ...envelope, trust: "verified-server", importedAtDay: state.currentDay, importedAt: new Date().toISOString(), transportVerifiedAt: attestation.verifiedAt };
  return addLog({ ...state, v7FormalCalibrationEvidence: [record, ...(state.v7FormalCalibrationEvidence ?? [])] }, `已只读导入 ${record.fieldId} 的校准证据 ${record.evidenceId}；仍等待独立复核。`, "progress");
}

/** 独立结果只允许进入正式配置评审，不升级 manifest 或运行值。 */
export function importV7FormalCalibrationReview(
  data: FishingData,
  state: PlayerState,
  envelope: V7FormalCalibrationReviewEnvelope,
  attestation: V7FormalCalibrationReviewTransportAttestation
): PlayerState {
  const reject = (reason: string) => addLog(state, `V7 calibration review 导入被拒绝：${reason}`, "warning");
  if ((state.v7FormalCalibrationReviews ?? []).some((record) => record.resultId === envelope.resultId)) return reject("result ID 已导入，记录只追加且不可覆盖");
  if (attestation.integrationId !== "v7-formal-calibration-review-adapter-v1" || attestation.channel !== "verified-server") return reject("不是可信 calibration review 适配层");
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7FormalCalibrationReviewEnvelopeFingerprint(envelope)) return reject("来源或载荷完整性校验失败");
  if (!Number.isFinite(Date.parse(attestation.verifiedAt))) return reject("传输验证时间无效");
  const issue = validateV7FormalCalibrationReviewEnvelope(envelope, getV7FormalCalibrationSelectionAudit(data, state), state.v7FormalCalibrationEvidence);
  if (issue) return reject(issue);
  const record: V7FormalCalibrationReviewRecord = { ...envelope, trust: "verified-server", importedAtDay: state.currentDay, importedAt: new Date().toISOString(), transportVerifiedAt: attestation.verifiedAt };
  return addLog({ ...state, v7FormalCalibrationReviews: [record, ...(state.v7FormalCalibrationReviews ?? [])] }, `已只读导入独立校准复核 ${record.resultId}：${record.verdict}；formal manifest 保持不变。`, "progress");
}

export function getV7FormalConfigReleaseAudit(data: FishingData, state: PlayerState) {
  return getV7FormalConfigReleaseStatus(
    getV7FormalCalibrationSelectionAudit(data, state),
    getV7FormalCalibrationEvidenceAudit(data, state),
    state.v7FormalConfigReleases,
    V7_FORMAL_CONTENT_MANIFEST
  );
}

/** 发布服务只导入签名清单；部署回执前不会替换 seed 或玩家运行配置。 */
export function importV7FormalConfigRelease(
  data: FishingData,
  state: PlayerState,
  envelope: V7FormalConfigReleaseEnvelope,
  targetManifest: V7FormalContentManifest,
  attestation: V7FormalConfigReleaseTransportAttestation
): PlayerState {
  const reject = (reason: string) => addLog(state, `V7 formal config release 导入被拒绝：${reason}`, "warning");
  if ((state.v7FormalConfigReleases ?? []).some((record) => record.releaseId === envelope.releaseId)) return reject("release ID 已导入，记录只追加且不可覆盖");
  if (attestation.integrationId !== "v7-formal-config-release-adapter-v1" || attestation.channel !== "verified-server") return reject("不是可信 formal config release 适配层");
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7FormalConfigReleaseEnvelopeFingerprint(envelope)) return reject("来源或载荷完整性校验失败");
  if (!Number.isFinite(Date.parse(attestation.verifiedAt))) return reject("传输验证时间无效");
  const issue = validateV7FormalConfigReleaseEnvelope(
    envelope,
    getV7FormalCalibrationSelectionAudit(data, state),
    getV7FormalCalibrationEvidenceAudit(data, state),
    targetManifest,
    V7_FORMAL_CONTENT_MANIFEST
  );
  if (issue) return reject(issue);
  const record: V7FormalConfigReleaseRecord = {
    ...envelope,
    trust: "verified-server",
    importedAtDay: state.currentDay,
    importedAt: new Date().toISOString(),
    transportVerifiedAt: attestation.verifiedAt,
    activationState: "awaiting-deployment-receipt"
  };
  return addLog({ ...state, v7FormalConfigReleases: [record, ...(state.v7FormalConfigReleases ?? [])] }, `已只读导入签名发布 ${record.releaseVersion}；等待部署回执，运行配置尚未激活。`, "progress");
}

export function getV7FormalDeploymentAudit(data: FishingData, state: PlayerState) {
  return getV7FormalDeploymentStatus(
    getV7FormalConfigReleaseAudit(data, state),
    state.v7FormalDeploymentReceipts,
    state.v7RuntimeTelemetryAggregateResults
  );
}

/** 可信部署系统只追加阶段回执；触发停止线的 activated 回执会被拒绝。 */
export function importV7FormalDeploymentReceipt(
  data: FishingData,
  state: PlayerState,
  envelope: V7FormalDeploymentReceiptEnvelope,
  attestation: V7FormalDeploymentReceiptTransportAttestation
): PlayerState {
  const reject = (reason: string) => addLog(state, `V7 formal deployment receipt 导入被拒绝：${reason}`, "warning");
  const imported = appendTrustedV7FormalDeploymentReceipt(envelope, attestation, getV7FormalConfigReleaseAudit(data, state), state.v7FormalDeploymentReceipts, state.v7RuntimeTelemetryAggregateResults, state.currentDay);
  if (imported.issue) return reject(imported.issue);
  const record = imported.records[0];
  return addLog({ ...state, v7FormalDeploymentReceipts: imported.records }, `已只读导入部署回执 ${record.rolloutStageId}：${record.outcome}；当前 active 状态由完整回执链派生。`, record.outcome === "activated" ? "progress" : "warning");
}

export function getV7FormalRuntimeConfigAudit(data: FishingData, state: PlayerState, now = new Date().toISOString()) {
  return resolveV7FormalRuntimeConfig(
    getV7FormalConfigReleaseAudit(data, state),
    getV7FormalDeploymentAudit(data, state),
    state.v7FormalAudienceAssignments,
    now
  );
}

export function getV7FormalRuntimeMaterializationAudit(data: FishingData, state: PlayerState, now = new Date().toISOString()) {
  return resolveV7FormalRuntimeMaterialization(
    getV7FormalRuntimeConfigAudit(data, state, now),
    state.v7FormalConfigArtifacts
  );
}

/** 配置服务只追加签名正文；六字段任一校验失败都不能形成部分物化记录。 */
export function importV7FormalConfigArtifact(
  data: FishingData,
  state: PlayerState,
  envelope: V7FormalConfigArtifactEnvelope,
  attestation: V7FormalConfigArtifactTransportAttestation
): PlayerState {
  const reject = (reason: string) => addLog(state, `V7 formal config artifact 导入被拒绝：${reason}`, "warning");
  if ((state.v7FormalConfigArtifacts ?? []).some((record) => record.artifactId === envelope.artifactId)) return reject("artifact ID 已导入，记录只追加且不可覆盖");
  if (attestation.integrationId !== "v7-formal-config-artifact-adapter-v1" || attestation.channel !== "verified-server") return reject("不是可信 formal config artifact 适配层");
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7FormalConfigArtifactEnvelopeFingerprint(envelope)) return reject("来源或载荷完整性校验失败");
  if (!Number.isFinite(Date.parse(attestation.verifiedAt))) return reject("传输验证时间无效");
  const resolution = getV7FormalRuntimeConfigAudit(data, state, attestation.verifiedAt);
  const issue = validateV7FormalConfigArtifactEnvelope(envelope, resolution);
  if (issue) return reject(issue);
  const record: V7FormalConfigArtifactRecord = {
    ...envelope,
    trust: "verified-server",
    importedAtDay: state.currentDay,
    importedAt: new Date().toISOString(),
    transportVerifiedAt: attestation.verifiedAt
  };
  return addLog({ ...state, v7FormalConfigArtifacts: [record, ...(state.v7FormalConfigArtifacts ?? [])] }, `已完整验证并只读导入配置正文 ${record.artifactId}；六字段可按当前 resolver 原子物化。`, "progress");
}

/** 受众服务只提供匿名分桶证明；客户端不保存或计算原始账户/设备标识。 */
export function importV7FormalAudienceAssignment(
  data: FishingData,
  state: PlayerState,
  envelope: V7FormalAudienceAssignmentEnvelope,
  attestation: V7FormalAudienceAssignmentTransportAttestation
): PlayerState {
  const reject = (reason: string) => addLog(state, `V7 formal audience assignment 导入被拒绝：${reason}`, "warning");
  if ((state.v7FormalAudienceAssignments ?? []).some((record) => record.assignmentId === envelope.assignmentId)) return reject("assignment ID 已导入，记录只追加且不可覆盖");
  if (attestation.integrationId !== "v7-formal-audience-assignment-adapter-v1" || attestation.channel !== "verified-server") return reject("不是可信 formal audience assignment 适配层");
  if (attestation.authorityId !== envelope.authorityId || attestation.payloadFingerprint !== getV7FormalAudienceAssignmentEnvelopeFingerprint(envelope)) return reject("来源或载荷完整性校验失败");
  if (!Number.isFinite(Date.parse(attestation.verifiedAt))) return reject("传输验证时间无效");
  const issue = validateV7FormalAudienceAssignmentEnvelope(envelope, getV7FormalConfigReleaseAudit(data, state), getV7FormalDeploymentAudit(data, state), attestation.verifiedAt);
  if (issue) return reject(issue);
  const record: V7FormalAudienceAssignmentRecord = { ...envelope, trust: "verified-server", importedAtDay: state.currentDay, importedAt: new Date().toISOString(), transportVerifiedAt: attestation.verifiedAt };
  return addLog({ ...state, v7FormalAudienceAssignments: [record, ...(state.v7FormalAudienceAssignments ?? [])] }, `已只读导入匿名受众证明 ${record.assignmentId}；目标配置读取资格由可信分桶与当前 active 回执共同决定。`, "progress");
}

export function getV7IndependentStudyStatus(state: PlayerState): V7IndependentStudyStatus {
  const latestSubmission = getLatestV7PlayerStudySubmission(state);
  if (!latestSubmission) return { stage: "not-integrated", latestResult: null, triggeredStopConditionIds: [], summary: "尚未冻结本地 V7 玩家样本包。" };
  const latestResult = (state.v7PlayerStudyAggregateResults ?? [])[0] ?? null;
  if (!latestResult) return { stage: "awaiting-independent-result", latestResult: null, triggeredStopConditionIds: [], summary: "玩家样本已冻结，等待可信独立研究服务的群体结果。" };
  const currentBinding = latestResult.bindings.find((binding) => binding.submissionId === latestSubmission.id);
  if (!currentBinding || currentBinding.version !== latestSubmission.version || currentBinding.packageFingerprint !== latestSubmission.packageFingerprint) {
    return { stage: "stale", latestResult, triggeredStopConditionIds: [], summary: "最新本地样本包未包含在该群体分析中，旧结果只保留历史记录。" };
  }
  if (latestResult.verdict === "player-evidence-supported") return { stage: "independently-reviewed", latestResult, triggeredStopConditionIds: [], summary: "玩家样本达到外部预注册门槛且未命中群体停止线；正式内容与经济证据债仍保留。" };
  if (latestResult.verdict === "needs-more-evidence") return { stage: "needs-more-evidence", latestResult, triggeredStopConditionIds: [], summary: "独立研究认为当前群体样本仍不足，不能解除玩家证据债。" };
  return { stage: "stop-condition-triggered", latestResult, triggeredStopConditionIds: [...latestResult.triggeredStopConditionIds], summary: `可信群体结果触发 ${latestResult.triggeredStopConditionIds.length} 条停止线，必须暂停扩量并修正。` };
}

export function chooseInitialLoopDirection(
  state: PlayerState,
  direction: InitialLoopDirection,
  reason: string
): PlayerState {
  const hasMigrationSubmission = Boolean(getLatestProofSubmission(state, "migration"));
  const hasRouteSubmission = Boolean(getLatestProofSubmission(state, "route"));
  if (!hasMigrationSubmission || !hasRouteSubmission) {
    return addLog(state, "自主方向尚不能归档：需要先提交 MP 与 RP 候选包。", "warning");
  }
  const trimmedReason = reason.trim();
  if (!isSubstantiveText(trimmedReason)) {
    return addLog(state, "自主方向需要写明选择理由，不能只保存一个标签。", "warning");
  }
  const choice: InitialLoopDirectionChoiceRecord = {
    id: createId("initial-loop-direction"),
    direction,
    reason: trimmedReason,
    createdAtDay: state.currentDay,
    createdAt: new Date().toISOString()
  };
  return addLog({
    ...state,
    initialLoopDirectionChoices: [choice, ...(state.initialLoopDirectionChoices ?? [])]
  }, `已保存自主方向「${initialLoopDirectionLabel(direction)}」；只记录下一目标，不发奖励或宣告循环毕业。`, "progress");
}

const INITIAL_LOOP_ACTIONS: Record<InitialLoopDirection, Omit<InitialLoopActionOption, "direction" | "primary" | "systemRecommended">> = {
  stable: {
    label: "恢复熟悉鱼经营",
    destination: "water",
    destinationLabel: "第二水域 · A 迎风浅滩 · 熟悉鱼经营",
    targetVenueId: 2,
    targetPointId: "windward-inlet",
    targetRouteId: "familiar",
    targetStrategy: "跑刀",
    rationale: "先回到低成本基线，再由玩家决定是否入场和试投。"
  },
  "w5-mastery": {
    label: "继续 W5 普通掌握",
    destination: "water",
    destinationLabel: "第二水域 · A 迎风浅滩 · 开阔边缘路亚",
    targetVenueId: 2,
    targetPointId: "windward-inlet",
    targetRouteId: "open-lure",
    targetStrategy: "稳健",
    rationale: "把普通 W5 的区域、phase 与呈现证据继续做完整。"
  },
  "cover-pursuit": {
    label: "准备遮蔽物猛攻",
    destination: "water",
    destinationLabel: "第二水域 · B 沉木湾边缘 · 遮蔽物猛攻",
    targetVenueId: 2,
    targetPointId: "timber-edge",
    targetRouteId: "cover-attack",
    targetStrategy: "猛攻",
    rationale: "预选高风险尾部路线，保留入场与是否试投的最终选择。"
  },
  "old-venue-return": {
    label: "回苇岸浅湾复核",
    destination: "water",
    destinationLabel: "苇岸浅湾 · 芦苇湾 · 熟悉鱼经营",
    targetVenueId: 1,
    targetPointId: "reeds",
    targetRouteId: "familiar",
    targetStrategy: "跑刀",
    rationale: "带着新知识主动回旧场验证，不把回流当作失败兜底。"
  },
  "career-identity": {
    label: "整理生涯身份",
    destination: "career",
    destinationLabel: "生涯 · 长期身份与证据",
    targetVenueId: null,
    targetPointId: null,
    targetRouteId: null,
    targetStrategy: null,
    rationale: "回到鱼种、钓法、水域与经营记录，决定下一段身份积累。"
  }
};

/** 当前保存的玩家意图永远排第一；系统只补最多两个不覆盖意图的备选。 */
export function getInitialLoopActionOptions(data: FishingData, state: PlayerState): InitialLoopActionOption[] {
  const audit = getInitialLoopAuditStatus(data, state);
  const choice = audit.latestDirectionChoice;
  if (!choice || !audit.entryPreviewAvailable) return [];
  const systemRecommended = audit.directionOptions.find((option) => option.recommended)?.direction ?? choice.direction;
  const directions = [
    choice.direction,
    ...audit.directionOptions.map((option) => option.direction).filter((direction) => direction !== choice.direction)
  ].slice(0, 3);
  return directions.map((direction, index) => ({
    direction,
    ...INITIAL_LOOP_ACTIONS[direction],
    primary: index === 0,
    systemRecommended: direction === systemRecommended
  }));
}

/** 预选营地动作的上下文并写回执；不会建 Session、扣门票、切钓具或抛投。 */
export function executeInitialLoopAction(
  data: FishingData,
  state: PlayerState,
  direction: InitialLoopDirection,
  targetWeather: WeatherType = state.currentWeather
): PlayerState {
  const choice = (state.initialLoopDirectionChoices ?? [])[0] ?? null;
  const option = getInitialLoopActionOptions(data, state).find((candidate) => candidate.direction === direction);
  if (!choice || !option) return addLog(state, "该营地动作不在当前推荐与备选中；没有改动计划。", "warning");

  let next = state;
  if (option.destination === "water" && option.targetVenueId && option.targetPointId && option.targetRouteId && option.targetStrategy) {
    next = updateVenuePlan(next, option.targetVenueId, {
      pointId: option.targetPointId,
      routeId: option.targetRouteId,
      strategy: option.targetStrategy,
      nextAction: `${option.label}；先复核场况，再由玩家决定是否入场和试投`
    });
    next = activateVenuePlan(next, option.targetVenueId, targetWeather);
  }
  const receipt: InitialLoopActionReceipt = {
    id: createId("initial-loop-action"),
    choiceId: choice.id,
    direction,
    actionLabel: option.label,
    destination: option.destination,
    previousVenueId: state.activeVenueId,
    targetVenueId: option.targetVenueId,
    targetPointId: option.targetPointId,
    targetRouteId: option.targetRouteId,
    state: "choice-ready",
    createdAtDay: state.currentDay,
    createdAt: new Date().toISOString()
  };
  return addLog({
    ...next,
    initialLoopActionReceipts: [receipt, ...(state.initialLoopActionReceipts ?? [])]
  }, `营地已准备「${option.label}」；停在可选择状态，尚未入场或抛投。`, "progress");
}

export function recordTacklePlanReturn(
  state: PlayerState,
  input: Omit<TacklePlanReturnRecord, "id" | "state" | "createdAtDay" | "createdAt">
): PlayerState {
  const record: TacklePlanReturnRecord = {
    ...input,
    id: createId("tackle-plan-return"),
    state: "choice-ready",
    createdAtDay: state.currentDay,
    createdAt: new Date().toISOString()
  };
  return {
    ...state,
    tacklePlanReturnRecords: [record, ...(state.tacklePlanReturnRecords ?? [])]
  };
}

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
  const validComparisons = (state.migrationComparisons ?? []).filter((comparison) => isValidMigrationComparison(state, comparison));
  const hasContrast = validComparisons.length > 0;
  const hasRevisionOrRegionCorrection = validComparisons.some((comparison) => (
    evidence.find((record) => record.id === comparison.resultEvidenceId)?.outcome === "landed"
  ));
  const migrationReady = evidenceTypes.length >= 2 && hasContrast && hasRevisionOrRegionCorrection;
  const migrationStage: EvidenceProofStage = evidence.length === 0 ? "not-started" : migrationReady ? "runtime-candidate" : "collecting";

  const sessionLedgers = getRouteSessionLedgers(state).filter((ledger) => ledger.venueId === 2);
  const recoveryChains = getRecoveryEvidenceChains(state);
  const routeCandidates = (["open-lure", "cover-attack"] as const).map((routeId) => {
    const routeEvidence = evidence.filter((record) => record.routeId === routeId);
    const routeLanded = routeEvidence.filter((record) => record.outcome === "landed");
    const routeFailed = routeEvidence.filter((record) => record.outcome === "failed");
    const recoveryChain = recoveryChains
      .filter((chain) => chain.decision.fromRouteId === routeId)
      .sort((a, b) => recoveryStageRank(b.stage) - recoveryStageRank(a.stage))[0] ?? null;
    const recoveryDecisionRecorded = Boolean(recoveryChain);
    const recoveryAfterFailure = recoveryChain?.stage === "recovered" || recoveryChain?.stage === "returned";
    const routeLedgers = sessionLedgers.filter((ledger) => ledger.routeId === routeId);
    const standardLedger = routeLedgers.find((ledger) => ledger.isStandard) ?? null;
    const sustainableLedger = routeLedgers.find((ledger) => ledger.isStandard && ledger.netLoop > 0 && ledger.oneTimeRewardGold === 0) ?? null;
    return {
      routeId,
      routeLabel: routeEvidence.at(-1)?.routeLabel ?? routeLabelForId(routeId),
      landedCount: routeLanded.length,
      failedCount: routeFailed.length,
      standardLedger,
      sustainableLedger,
      recoveryChain,
      recoveryDecisionRecorded,
      recoveryAfterFailure,
      score: routeLanded.length * 3
        + Number(recoveryDecisionRecorded)
        + Number(recoveryAfterFailure) * 2
        + Number(recoveryChain?.stage === "returned")
        + routeFailed.length
    };
  }).sort((a, b) => b.score - a.score);
  const bestRoute = routeCandidates[0];
  const hasRouteEvidence = Boolean(bestRoute && bestRoute.score > 0);
  const standardSession = Boolean(bestRoute?.standardLedger);
  const repeatableResult = Boolean(bestRoute?.sustainableLedger);
  const recoveryDecisionRecorded = Boolean(bestRoute?.recoveryDecisionRecorded);
  const recoveryAfterFailure = Boolean(bestRoute?.recoveryAfterFailure);
  const recoveryChain = bestRoute?.recoveryChain ?? null;
  const recoveryStage = recoveryChain?.stage ?? "missing";
  const returnedToOriginalTarget = recoveryStage === "returned";
  const playerExplanation = hasRouteEvidence && (state.routeReflections ?? []).some((reflection) => (
    reflection.routeId === bestRoute.routeId
    && [reflection.benefit, reflection.risk, reflection.suitableTarget].every(isSubstantiveText)
  )) ? "self-recorded" : "unverified";
  const routeRuntimeReady = standardSession && repeatableResult && recoveryAfterFailure;
  const routeStage: EvidenceProofStage = !hasRouteEvidence
    ? "not-started"
    : routeRuntimeReady && playerExplanation === "self-recorded"
      ? "self-explained"
      : routeRuntimeReady ? "runtime-candidate" : "collecting";

  return {
    migration: {
      stage: migrationStage,
      evidenceTypes,
      hasContrast,
      hasRevisionOrRegionCorrection,
      latestReview: (state.proofReviews ?? []).find((review) => review.kind === "migration") ?? null,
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
      recoveryDecisionRecorded,
      recoveryAfterFailure,
      recoveryStage,
      returnedToOriginalTarget,
      recoveryChain,
      playerExplanation,
      landedCount: hasRouteEvidence ? bestRoute.landedCount : 0,
      failedCount: hasRouteEvidence ? bestRoute.failedCount : 0,
      sessionLedger: hasRouteEvidence ? bestRoute.sustainableLedger ?? bestRoute.standardLedger : null,
      latestReview: (state.proofReviews ?? []).find((review) => review.kind === "route") ?? null,
      summary: routeRuntimeReady && playerExplanation === "self-recorded"
        ? `标准 Session、奖励独立净 LOOP、显式恢复结果与玩家自述均已记录${returnedToOriginalTarget ? "，且已返回原目标" : ""}；仍保留为外部验证候选。`
        : routeRuntimeReady
        ? "标准 Session、奖励独立净 LOOP 与显式恢复结果已形成运行候选；玩家对收益、风险和目标的独立复述仍待验证。"
        : hasRouteEvidence
          ? recoveryDecisionRecorded
            ? "路线已有真实 Session 和恢复选择，仍需在所选恢复路线获得一次不依赖奖励的正净普通结果。"
            : "路线已有真实 Session，仍需补重复净结果或一次显式恢复选择及其后续普通结果。"
          : "尚未形成非熟悉路线的标准 Session。"
    }
  };
}

function isValidMigrationComparison(state: PlayerState, comparison: MigrationComparisonRecord): boolean {
  const baseline = state.sessionEvidence.find((record) => record.id === comparison.baselineEvidenceId && record.venueId === comparison.venueId);
  const result = state.sessionEvidence.find((record) => record.id === comparison.resultEvidenceId && record.venueId === comparison.venueId);
  if (!baseline || !result || Date.parse(result.createdAt) <= Date.parse(baseline.createdAt)) return false;
  const contextChanged = baseline.pointName !== result.pointName
    || baseline.ecologyRevision !== result.ecologyRevision
    || baseline.ecologyPhase !== result.ecologyPhase;
  return contextChanged && [comparison.target, comparison.oldHypothesis, comparison.adjustment, comparison.resultInterpretation].every(isSubstantiveText);
}

function recoveryStageRank(stage: RecoveryChainStage): number {
  if (stage === "returned") return 3;
  if (stage === "recovered") return 2;
  return 1;
}

function isSubstantiveText(value: string): boolean {
  return value.trim().length >= 4;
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
    migrationComparisons: state.migrationComparisons ?? [],
    routeReflections: state.routeReflections ?? [],
    proofReviews: state.proofReviews ?? [],
    proofSubmissions: state.proofSubmissions ?? [],
    initialLoopDirectionChoices: state.initialLoopDirectionChoices ?? [],
    initialLoopActionReceipts: state.initialLoopActionReceipts ?? [],
    tacklePlanReturnRecords: state.tacklePlanReturnRecords ?? [],
    initialLoopAdjudications: state.initialLoopAdjudications ?? [],
    v7PlayerStudySubmissions: state.v7PlayerStudySubmissions ?? [],
    v7PlayerStudyAggregateResults: state.v7PlayerStudyAggregateResults ?? [],
    v7FormalContentAdjudications: state.v7FormalContentAdjudications ?? [],
    v7FormalCalibrationSelections: state.v7FormalCalibrationSelections ?? [],
    v7FormalCalibrationEvidence: state.v7FormalCalibrationEvidence ?? [],
    v7FormalCalibrationReviews: state.v7FormalCalibrationReviews ?? [],
    v7FormalConfigReleases: state.v7FormalConfigReleases ?? [],
    v7FormalDeploymentReceipts: state.v7FormalDeploymentReceipts ?? [],
    v7FormalAudienceAssignments: state.v7FormalAudienceAssignments ?? [],
    v7FormalConfigArtifacts: state.v7FormalConfigArtifacts ?? [],
    v7RuntimeTelemetryPackages: state.v7RuntimeTelemetryPackages ?? [],
    v7RuntimeTelemetryUploadAttempts: state.v7RuntimeTelemetryUploadAttempts ?? [],
    v7RuntimeTelemetryIngestReceipts: state.v7RuntimeTelemetryIngestReceipts ?? [],
    v7RuntimeTelemetryAggregateResults: state.v7RuntimeTelemetryAggregateResults ?? [],
    w5LureInventory: state.w5LureInventory ?? {
      "w5-open-candidate": { id: "w5-open-candidate", label: "通用拟饵（运行候选）", role: "universal", quantity: 2, unitCost: 24 },
      "w5-cover-candidate": { id: "w5-cover-candidate", label: "低成本防挂替代（运行候选）", role: "low-cost-cover", quantity: 2, unitCost: 16 }
    },
    w5LureTeachingProtectionUsed: state.w5LureTeachingProtectionUsed ?? false,
    sessionCostAdjustments: state.sessionCostAdjustments ?? [],
    recoveryDecisions: state.recoveryDecisions ?? [],
    activeRouteSession: state.activeRouteSession?.runtimeConfigSnapshot ? state.activeRouteSession : undefined,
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

function startRouteSession(
  state: PlayerState,
  venueId: number,
  routeId: VenueRouteId,
  runtimeConfigSnapshot: ReturnType<typeof createV7FormalSessionConfigSnapshot>,
  forceNew = false
): PlayerState {
  const active = state.activeRouteSession;
  if (!forceNew && active?.venueId === venueId && active.routeId === routeId && active.startedAtDay === state.currentDay) return state;
  return {
    ...state,
    activeRouteSession: {
      id: createId("route-session"),
      venueId,
      routeId,
      startedAtDay: state.currentDay,
      startedAt: new Date().toISOString(),
      runtimeConfigSnapshot
    }
  };
}

/** 游戏内创建 Session 的唯一入口；先解析一次配置，再将六个正式字段的读取来源冻结。 */
export function startRuntimeBoundRouteSession(
  data: FishingData,
  state: PlayerState,
  venueId: number,
  routeId: VenueRouteId,
  forceNew = false,
  capturedAt = new Date().toISOString()
): PlayerState {
  const active = state.activeRouteSession;
  const reusing = !forceNew && active?.venueId === venueId && active.routeId === routeId && active.startedAtDay === state.currentDay;
  if (reusing) return state;
  const next = finalizeV7RuntimeTelemetrySession(state);
  const resolution = getV7FormalRuntimeConfigAudit(data, next, capturedAt);
  const materialization = resolveV7FormalRuntimeMaterialization(resolution, next.v7FormalConfigArtifacts);
  const snapshot = createV7FormalSessionConfigSnapshot(resolution, capturedAt, V7_FORMAL_CONTENT_MANIFEST, materialization);
  return startRouteSession(next, venueId, routeId, snapshot, forceNew);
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
  const consumption = getConsumption(data, state.activeSpot, state.activeStrategy);
  const directAttemptCost = result.fish.cost;
  const runtimeView = getV7RuntimeView(state, result.runtimeConfigSnapshot ?? state.activeRouteSession?.runtimeConfigSnapshot);
  const repairCost = result.venue === 2 ? readV7RuntimeField(runtimeView, "economy.repair_cost") : null;
  const routeStrategy: Strategy = routeId === "cover-attack" ? "猛攻" : routeId === "open-lure" ? "稳健" : state.activeStrategy;
  const maintenanceReserve = repairCost
    ? repairCost.byStrategy[routeStrategy]
    : Math.max(0, Math.round(consumption.repair_cost * consumption.tackle_pct / 100));
  const runtimeOutput = result.venue === 2 ? readV7RuntimeField(runtimeView, "economy.session_output") : null;
  const runtimeSessionOutputTarget = runtimeOutput?.byRoute[routeId];
  const fallbackLureId: W5LureId | undefined = routeId === "open-lure"
    ? "w5-open-candidate"
    : routeId === "cover-attack" ? "w5-cover-candidate" : undefined;
  const lureId = result.lureId ?? fallbackLureId;
  const isStructureLureLoss = result.venue === 2
    && result.outcome !== "landed"
    && Boolean(lureId)
    && (result.primaryCause === "structure-friction" || result.outcome === "line-broken");
  let lureLossCost = 0;
  let lureProtectionAbsorbed = false;
  let costState = state;
  if (isStructureLureLoss && lureId) {
    const item = state.w5LureInventory[lureId];
    if (!state.w5LureTeachingProtectionUsed) {
      lureProtectionAbsorbed = true;
      costState = { ...state, w5LureTeachingProtectionUsed: true };
    } else if (item.quantity > 0) {
      lureLossCost = item.unitCost;
      costState = {
        ...state,
        w5LureInventory: {
          ...state.w5LureInventory,
          [lureId]: { ...item, quantity: item.quantity - 1 }
        }
      };
    }
  }
  const totalSessionCost = directAttemptCost + maintenanceReserve + lureLossCost;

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
    const oneTimeRewardGold = Math.max(0, next.gold - state.gold);
    next = addActivity(next, 25, `成功上岸 ${contextualFish.speciesName}`);
    const nextAction = `先在鱼护判断${contextualFish.speciesName}的保留或出售价值，再回${result.pointName}决定是否复投`;
    const record: SessionEvidenceRecord = {
      id: evidenceId,
      sessionId: result.sessionId,
      sessionStartedAt: result.sessionStartedAt,
      runtimeConfigSnapshot: result.runtimeConfigSnapshot ?? state.activeRouteSession?.runtimeConfigSnapshot,
      outcome: "landed",
      venueId: result.venue,
      venueName,
      weightSegment: plan.weightSegment,
      pointName: result.pointName,
      pointId: result.pointId,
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
      directAttemptCost,
      maintenanceReserve,
      lureLossCost,
      sessionCost: totalSessionCost,
      sessionNetLoop: contextualFish.price - totalSessionCost,
      runtimeSessionOutputTarget,
      runtimeConfigConsumerSource: runtimeView.appliedSource,
      runtimeConfigConsumerRevision: runtimeView.configRevision,
      oneTimeRewardGold,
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
  if (lureProtectionAbsorbed) {
    contributionFactors.push("一次教学保护吸收了本次结构性拟饵损失；后续主动贴障不会继续全额返还");
  } else if (lureLossCost > 0 && lureId) {
    contributionFactors.push(`${state.w5LureInventory[lureId].label}真实损失 1 枚 · ${lureLossCost} LOOP`);
  }
  const nextAction = failure.operationAdvice;
  const record: SessionEvidenceRecord = {
    id: evidenceId,
    sessionId: result.sessionId,
    sessionStartedAt: result.sessionStartedAt,
    runtimeConfigSnapshot: result.runtimeConfigSnapshot ?? state.activeRouteSession?.runtimeConfigSnapshot,
    outcome: "failed",
    venueId: result.venue,
    venueName,
    weightSegment: plan.weightSegment,
    pointName: result.pointName,
    pointId: result.pointId,
    routeId,
    routeLabel,
    ecologyRevision,
    ecologyPhase,
    tackleId,
    weightKg: result.fish.weightKg,
    failureType: failure.failureType,
    primaryCause: failure.primaryCause,
    sessionLoopValue: 0,
    directAttemptCost,
    maintenanceReserve,
    lureLossCost,
    sessionCost: totalSessionCost,
    sessionNetLoop: -totalSessionCost,
    runtimeSessionOutputTarget,
    runtimeConfigConsumerSource: runtimeView.appliedSource,
    runtimeConfigConsumerRevision: runtimeView.configRevision,
    oneTimeRewardGold: 0,
    primaryContribution: failure.primaryCause,
    contributionFactors,
    nextAction,
    elapsedSeconds: result.summary?.elapsedSeconds,
    createdAtDay: state.currentDay,
    createdAt: new Date(result.resolvedAt).toISOString()
  };
  let next = appendEvidence(costState, record);
  if (lureProtectionAbsorbed) {
    next = addLog(next, "教学保护吸收了第一次结构性拟饵损失；继续贴障将发生真实库存损失。", "warning");
  } else if (lureLossCost > 0 && lureId) {
    next = addLog(next, `${state.w5LureInventory[lureId].label}因结构风险损失 1 枚，已计入当前 Session。`, "warning");
  }
  next = addLog(next, `未知目标搏鱼失败：${failure.failureType}；主因：${failure.primaryCause}。`, "warning");
  next = updateVenuePlan(next, result.venue, {
    ecologyRevision,
    ecologyPhase,
    evidenceSummary: `${result.pointName}发生${failure.failureType}；${failure.primaryCause}`,
    nextAction
  });
  const recovery = getW5RecoveryDecisionContext(data, next, evidenceId) ?? undefined;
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
      eventRetained: true,
      recovery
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
