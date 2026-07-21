export type Strategy = "跑刀" | "稳健" | "猛攻";
export type TempPref = "warm" | "cool" | "wide" | "weather_window";
export type WeatherType = "晴" | "阴" | "雨" | "高温" | "低温";
export type WaterLayer = "surface" | "mid" | "bottom" | "any";
export type TackleQuality = "绿" | "蓝" | "紫";
export type FishQualityTier = 1 | 2 | 3 | 4 | 5;
export type FishSurfaceQuality = "不达标" | "达标";
export type FishBroadcastTier = "none" | "television" | "superstar";
export type LegacyFishQuality = "普通" | "良品" | "稀有" | "传奇";
export type VenueMapMode = "terrain" | "substrate" | "temperature";
export type VenueRouteId = "familiar" | "open-lure" | "cover-attack";

export interface WeightSegment {
  id: number;
  fish_weight: number;
  weight_limit: number;
}

export interface Basket {
  id: string;
  weight_segment: number;
  type: string;
  strategy: Strategy;
  play_type: string;
  fish_count: number;
  single_fish_value: number;
  expected_income: number;
}

export interface Consumption {
  id: string;
  weight_segment: number;
  strategy: Strategy;
  stamina: number;
  gold: number;
  tackle_pct: number;
  repair_cost: number;
  ticket_cost: number;
}

export interface LevelXp {
  level: number;
  cumulative_xp: number;
  level_xp: number;
  xp_per_fish: number;
  stamina_cap: number;
  energy_cap: number;
}

export interface FishingTime {
  weight_segment: number;
  fish_per_hour: number;
  final_success_rate: number;
}

export interface TacklePrice {
  id: string;
  weight_segment: number;
  strategy: Strategy;
  price: number;
  repair_price: number;
}

export interface FishSpecies {
  name: string;
  weight_segment: number;
  category: string;
  star_weight_g: number;
  expected_weight_g: number;
  price: number;
  weight_g: number;
  unit_price_kg: number;
  unit_price_kg_x100: number;
  expected_value: number;
  main_venue: string;
  venues: string[];
  play_type: string;
  recommended_method: string;
  temp_pref: TempPref;
  water_layer: WaterLayer;
}

export interface FishingMethod {
  id: string;
  name: string;
  default_layer: WaterLayer;
  description: string;
}

export interface ProgressionStage {
  stage: number;
  threshold_hours: number;
  gold_reward: number;
  point_reward: number;
  diamond_reward: number;
}

export interface Progression {
  id: string;
  weight_segment: number;
  strategy: Strategy;
  stages: ProgressionStage[];
}

export interface TackleSet {
  id: string;
  weight_segment: number;
  segment_value: number;
  basket_id: string;
  strategy: Strategy;
  quality: TackleQuality;
  rod: string;
  reel: string;
  float: string;
  rig: string;
  line: string;
  sinker: string;
  bait: string;
  bait_quality: string;
  recommended: boolean;
  method: string;
}

export interface DesignNotes {
  weather_cycle: string;
  spot_unlock: string;
  casting_flow: string;
  environment_source: string;
  seed_notice?: string;
}

export interface FishingData {
  weight_segments: WeightSegment[];
  baskets: Basket[];
  consumption: Consumption[];
  level_xp: LevelXp[];
  fishing_time: FishingTime[];
  tackle_prices: TacklePrice[];
  fish_species: FishSpecies[];
  fish_species_count: number;
  weather_types: WeatherType[];
  weather_modifiers: Record<TempPref, Record<WeatherType, number>>;
  water_layers: WaterLayer[];
  layer_labels: Record<WaterLayer, string>;
  water_layer_modifiers: Record<WaterLayer, Record<WaterLayer, number>>;
  method_to_layer: Record<string, WaterLayer>;
  fishing_methods: FishingMethod[];
  progression: Progression[];
  tackle_sets: TackleSet[];
  _design: DesignNotes;
  isSeedData?: boolean;
}

export interface OwnedTackle {
  id: string;
  durability: number;
  purchasedAtDay: number;
}

export type FishingBehaviorProof = "nearshore-follow" | "structure-escape";
export type FishContentRole = "w5-standard-candidate" | "w5-tail-candidate";

export interface CatchContext {
  evidenceRecordId: string;
  venueId: number;
  venueName: string;
  pointName: string;
  routeId: VenueRouteId;
  routeLabel: string;
  ecologyRevision: string;
  ecologyPhase: string;
  tackleId: string;
  contentRole?: FishContentRole;
  behaviorProofs?: FishingBehaviorProof[];
  primaryContribution: string;
  contributionFactors: string[];
}

export interface CaughtFish {
  id: string;
  speciesName: string;
  qualityTier: FishQualityTier;
  displayQuality: FishSurfaceQuality;
  broadcastTier: FishBroadcastTier;
  /** 仅用于读取 v2 旧存档；规范化后会被移除。 */
  quality?: LegacyFishQuality;
  weightKg: number;
  lengthCm: number;
  price: number;
  xp: number;
  cost: number;
  weatherModifier: number;
  layerModifier: number;
  waterLayer: WaterLayer;
  tempPref: TempPref;
  caughtAtDay: number;
  caughtAt: string;
  /** 玩家手动保护；系统保护原因由鱼获身份、纪录、任务与首次样本动态推导。 */
  isLocked?: boolean;
  /** 玩家显式解除身份、纪录或任务保护后为 true；不影响手动锁定。 */
  protectionReleased?: boolean;
  /** 冒险模式上岸后写入，用于鱼护与生涯回看同一份作钓证据。 */
  captureContext?: CatchContext;
}

export type SessionEvidenceOutcome = "landed" | "failed";
export type MigrationMainVariable = "region" | "presentation" | "route" | "phase-response";

export interface MigrationComparisonRecord {
  id: string;
  venueId: number;
  baselineEvidenceId: string;
  resultEvidenceId: string;
  target: string;
  oldHypothesis: string;
  mainVariable: MigrationMainVariable;
  adjustment: string;
  resultInterpretation: string;
  createdAtDay: number;
  createdAt: string;
}

export interface RouteReflectionRecord {
  id: string;
  routeId: VenueRouteId;
  benefit: string;
  risk: string;
  suitableTarget: string;
  nextDirection: "continue" | "record" | "switch" | "return";
  createdAtDay: number;
  createdAt: string;
}

export interface ActiveRouteSession {
  id: string;
  venueId: number;
  routeId: VenueRouteId;
  startedAtDay: number;
  startedAt: string;
  /** Session 开始时冻结；后续灰度、暂停或回滚不能改写既有证据的读取来源。 */
  runtimeConfigSnapshot: V7FormalSessionConfigSnapshot;
}

export type V7FormalRuntimeFieldId =
  | "fish.weight_distribution"
  | "fight.duration_distribution"
  | "fight.behavior_profile"
  | "economy.repair_cost"
  | "economy.session_output"
  | "economy.reward_budget";

export interface V7FormalRuntimeFieldRead {
  fieldId: V7FormalRuntimeFieldId;
  access: "local-seed-candidate" | "external-active-reference" | "external-fallback-reference" | "materialized-active-value" | "materialized-fallback-value";
  runtimeSourceId: string;
  adaptedValueRef: string;
  adaptedValueFingerprint: string;
  candidateSourceId: string | null;
  candidateSourceRange: string | null;
  candidateSourceRevision: string | null;
}

export interface V7FormalSessionConfigSnapshot {
  schema: "buffetfishing-v7-session-config-snapshot";
  capturedAt: string;
  resolutionStage: "seed-candidate" | "fallback-previous-active" | "awaiting-audience-assignment" | "audience-excluded" | "active-target-config" | "stale-or-invalid";
  readAuthorization: "active-target-denied" | "active-target-authorized";
  source: "seed-candidate" | "previous-active" | "active-release";
  appliedSource: "seed-candidate" | "previous-active" | "active-release";
  materializationStage: "seed-candidate" | "artifact-required" | "materialized-active" | "materialized-fallback" | "stale-or-invalid";
  materializedArtifactId: string | null;
  materializedArtifactFingerprint: string | null;
  materializedFieldCount: number;
  atomicFallbackReason: string | null;
  configRevision: string;
  configArtifactRef: string;
  configArtifactFingerprint: string;
  releaseId: string | null;
  releaseFingerprint: string | null;
  deploymentReceiptId: string | null;
  deploymentReceiptFingerprint: string | null;
  audienceAssignmentId: string | null;
  targetManifestRef: string | null;
  targetManifestFingerprint: string | null;
  fieldReads: V7FormalRuntimeFieldRead[];
  snapshotFingerprint: string;
}

export type W5LureId = "w5-open-candidate" | "w5-cover-candidate";

export interface W5LureInventoryItem {
  id: W5LureId;
  label: string;
  role: "universal" | "low-cost-cover";
  quantity: number;
  unitCost: number;
}

export interface SessionCostAdjustment {
  id: string;
  sessionId: string;
  kind: "repair-payment";
  amount: number;
  tackleId: string;
  createdAtDay: number;
  createdAt: string;
}

export type RecoveryDecisionAction = "continue" | "lower-risk" | "switch-route" | "return-old-venue";

export interface RecoveryDecisionRecord {
  id: string;
  sourceEvidenceId: string;
  sessionId?: string;
  fromVenueId: number;
  fromRouteId: VenueRouteId;
  action: RecoveryDecisionAction;
  recommendedAction: RecoveryDecisionAction;
  targetVenueId: number;
  targetRouteId: VenueRouteId;
  reason: string;
  gold: number;
  baselineRecoveryPack: number;
  operatingReserve: number;
  currentLureQuantity: number | null;
  maintenanceReserve: number;
  actualRepairPaid: number;
  createdAtDay: number;
  createdAt: string;
}

export type ProofReviewKind = "migration" | "route";

export interface ProofReviewRecord {
  id: string;
  kind: ProofReviewKind;
  verdict: "needs-more-evidence" | "candidate-confirmed";
  feedback: string;
  /** 有冻结提交包时反馈绑定其版本；无提交包时仍可给补证建议。 */
  submissionId?: string;
  createdAtDay: number;
  createdAt: string;
}

export interface ProofEvidenceSnapshot {
  evidenceId: string;
  sessionId?: string;
  sessionStartedAt?: string;
  outcome: SessionEvidenceOutcome;
  venueId: number;
  venueName: string;
  weightSegment?: number;
  pointName: string;
  pointId?: string;
  routeId: VenueRouteId;
  routeLabel: string;
  ecologyRevision: string;
  ecologyPhase: string;
  primaryContribution: string;
  contributionFactors: string[];
  nextAction: string;
  sessionLoopValue: number;
  sessionCost: number;
  sessionNetLoop: number;
  oneTimeRewardGold: number;
  createdAtDay: number;
  createdAt: string;
}

export interface RouteSessionLedgerSnapshot {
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
  oneTimeRewardGold: number;
  isStandard: boolean;
  nextAction: string;
}

interface ProofSubmissionBase {
  id: string;
  version: number;
  schemaVersion: 1;
  adjudicationStatus: "awaiting-independent-review";
  createdAtDay: number;
  createdAt: string;
}

export interface MigrationProofSubmissionRecord extends ProofSubmissionBase {
  kind: "migration";
  snapshot: {
    comparison: MigrationComparisonRecord;
    baselineEvidence: ProofEvidenceSnapshot;
    resultEvidence: ProofEvidenceSnapshot;
    evidenceTypes: string[];
  };
}

export interface RouteProofSubmissionRecord extends ProofSubmissionBase {
  kind: "route";
  snapshot: {
    routeId: VenueRouteId;
    routeLabel: string;
    sessionLedger: RouteSessionLedgerSnapshot;
    reflection: RouteReflectionRecord;
    recovery: {
      stage: "recovered" | "returned";
      decision: RecoveryDecisionRecord;
      sourceEvidence: ProofEvidenceSnapshot;
      recoveryEvidence: ProofEvidenceSnapshot;
      returnEvidence: ProofEvidenceSnapshot | null;
      recoveryNetLoop: number;
      summary: string;
    };
  };
}

/** 外部复核提交只追加冻结快照；提交本身永远不代表 PROVEN。 */
export type ProofSubmissionRecord = MigrationProofSubmissionRecord | RouteProofSubmissionRecord;

export type IndependentAdjudicationVerdict = "approved" | "needs-more-evidence" | "rejected";

export interface AdjudicatedSubmissionBinding {
  kind: ProofReviewKind;
  submissionId: string;
  version: number;
  snapshotFingerprint: string;
}

/** 由独立服务产生的只读结果信封；本地 UI 不提供创建或编辑入口。 */
export interface InitialLoopAdjudicationEnvelope {
  schemaVersion: 1;
  resultId: string;
  authorityId: string;
  authorityName: string;
  verdict: IndependentAdjudicationVerdict;
  reason: string;
  issuedAt: string;
  bindings: [AdjudicatedSubmissionBinding, AdjudicatedSubmissionBinding];
  candidateFingerprint: string;
  integritySummary: string;
}

/** 只可信任服务适配层提供；玩家输入、研究员反馈与本地提交不能生成。 */
export interface InitialLoopAdjudicationTransportAttestation {
  integrationId: "independent-adjudication-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface InitialLoopAdjudicationRecord extends InitialLoopAdjudicationEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export type InitialLoopDirection = "stable" | "w5-mastery" | "cover-pursuit" | "old-venue-return" | "career-identity";

export interface InitialLoopDirectionChoiceRecord {
  id: string;
  direction: InitialLoopDirection;
  reason: string;
  createdAtDay: number;
  createdAt: string;
}

export type InitialLoopActionDestination = "water" | "career";

/** 营地把自主方向恢复到可选择状态时留下的回执；不代表入场、开局或抛投。 */
export interface InitialLoopActionReceipt {
  id: string;
  choiceId: string;
  direction: InitialLoopDirection;
  actionLabel: string;
  destination: InitialLoopActionDestination;
  previousVenueId: number;
  targetVenueId: number | null;
  targetPointId: string | null;
  targetRouteId: VenueRouteId | null;
  state: "choice-ready";
  createdAtDay: number;
  createdAt: string;
}

/** 局部购买/应用后恢复原计划的持久回执；后续 Session 可据此证明方案价值。 */
export interface TacklePlanReturnRecord {
  id: string;
  tackleId: string;
  tackleName: string;
  purchasedNew: boolean;
  spent: number;
  remainingGold: number;
  baselineRecoveryPack: number;
  operatingReserve: number;
  venueId: number;
  pointId: string;
  routeId: VenueRouteId;
  state: "choice-ready";
  createdAtDay: number;
  createdAt: string;
}

export type V7SecondWaterPerception = "different-problems" | "bigger-pricier" | "mixed";
export type V7FullSetPerception = "not-required" | "required" | "unsure";
export type V7OldWaterReturnReason = "conditions" | "recovery" | "mastery" | "collection" | "orders" | "new-water-blocked" | "other";
export type V7PostLoopGoal = InitialLoopDirection | "daily-only" | "mainline-only";
export type V7SessionPacing = "too-short" | "balanced" | "repetitive" | "too-long";

/** 外部玩家测试的原始回答；结构化选项便于群体统计，自由文本留给独立研究员编码。 */
export interface V7PlayerStudyQuestionnaire {
  participantCode: string;
  secondWaterPerception: V7SecondWaterPerception;
  secondWaterExplanation: string;
  fullSetPerception: V7FullSetPerception;
  revisionExplanation: string;
  routeChoice: VenueRouteId;
  routeTradeoffExplanation: string;
  oldWaterReturnReason: V7OldWaterReturnReason;
  oldWaterReturnExplanation: string;
  postLoopGoal: V7PostLoopGoal;
  postLoopGoalExplanation: string;
  sessionPacing: V7SessionPacing;
}

export type V7PlayerStudyRiskFlag = "bigger-pricier" | "full-set-required" | "new-water-blocked" | "daily-mainline-only" | "session-pacing-concern";

/** 单个玩家的不可变 V7 样本包；必须经过外部汇总，不能在本地升级为 validated。 */
export interface V7PlayerStudySubmissionRecord {
  id: string;
  version: number;
  schemaVersion: 1;
  status: "awaiting-independent-analysis";
  participantCode: string;
  questionnaire: V7PlayerStudyQuestionnaire;
  selfReportedRiskFlags: V7PlayerStudyRiskFlag[];
  snapshot: {
    audit: {
      runtimeStage: "collecting-runtime-evidence" | "runtime-package-ready" | "stop-condition-risk";
      validationStatus: "not-validated";
      minimumSurfaceCandidates: number;
      coreScenarioCandidates: number;
      triggeredStopConditions: number;
      minimumSurface: Array<{ id: string; runtimeState: "missing" | "partial" | "candidate"; sourceIds: string[] }>;
      coreScenarios: Array<{ id: string; runtimeState: "missing" | "partial" | "candidate"; sourceIds: string[] }>;
      stopConditions: Array<{ id: string; state: "not-triggered-runtime" | "triggered-runtime" | "not-triggered-independent-study" | "triggered-independent-study" | "not-triggered-runtime-telemetry" | "triggered-runtime-telemetry" | "player-study-required" | "unresolved-runtime"; sourceIds: string[] }>;
    };
    initialLoopCandidateFingerprint: string;
    proofBindings: [AdjudicatedSubmissionBinding, AdjudicatedSubmissionBinding];
    standardSessions: RouteSessionLedgerSnapshot[];
    sessionEvidence: ProofEvidenceSnapshot[];
    oldWaterReturn: {
      receipt: InitialLoopActionReceipt;
      resultEvidence: ProofEvidenceSnapshot;
    };
  };
  packageFingerprint: string;
  createdAtDay: number;
  createdAt: string;
}

export type V7IndependentStudyVerdict = "player-evidence-supported" | "needs-more-evidence" | "stop-condition-triggered";
export type V7StudyStopConditionId = "bigger-pricier-perception" | "full-set-tax" | "old-water-abandoned" | "route-dominance" | "cannot-explain-revision" | "daily-or-mainline-only" | "long-session-compounding";

export interface V7PlayerStudyAggregateBinding {
  submissionId: string;
  version: number;
  packageFingerprint: string;
}

export interface V7PlayerStudyAggregateThresholds {
  preregisteredMinimumSampleCount: number;
  fullSetRequiredRateMax: number;
  proactiveOldWaterReturnRateMin: number;
  revisionExplanationPassRateMin: number;
  dailyOrMainlineOnlyRateMax: number;
  pacingConcernRateMax: number;
  postLoopContinuationRateMin: number;
}

export interface V7PlayerStudyAggregateMetrics {
  sampleCount: number;
  biggerPricierRate: number;
  fullSetRequiredRate: number;
  proactiveOldWaterReturnRate: number;
  revisionExplanationPassRate: number;
  dailyOrMainlineOnlyRate: number;
  pacingConcernRate: number;
  postLoopContinuationRate: number;
  routeChoiceShare: Record<VenueRouteId, number>;
  postLoopGoalShare: Record<V7PostLoopGoal, number>;
  routeDominanceDetected: boolean;
  dominantRoute: VenueRouteId | null;
  longSessionCompoundingDetected: boolean;
}

/** 独立研究服务给出的群体结果；样本门槛由预注册方案携带，不由客户端发明。 */
export interface V7PlayerStudyAggregateEnvelope {
  schemaVersion: 1;
  resultId: string;
  authorityId: string;
  authorityName: string;
  preregistrationId: string;
  verdict: V7IndependentStudyVerdict;
  issuedAt: string;
  bindings: V7PlayerStudyAggregateBinding[];
  thresholds: V7PlayerStudyAggregateThresholds;
  metrics: V7PlayerStudyAggregateMetrics;
  triggeredStopConditionIds: V7StudyStopConditionId[];
  methodSummary: string;
  resultSummary: string;
}

export interface V7PlayerStudyAggregateTransportAttestation {
  integrationId: "v7-player-study-analysis-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7PlayerStudyAggregateRecord extends V7PlayerStudyAggregateEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export type V7FormalContentDecisionKind = "benchmark-profile" | "unit-accounting";
export type V7FormalContentDecisionVerdict = "approved" | "needs-more-evidence" | "rejected";

export interface V7FormalContentDecisionSourceRef {
  sourceId: string;
  sourceRevision: string;
  sourceRange: string;
}

export type V7BenchmarkDurationProfileId =
  | "v3-standard-basket-42s"
  | "master-standard-rod-44s"
  | "master-progressive-tackle-14.2s"
  | "master-lure-basket-36.8s"
  | "master-lure-basket-46s";

export interface V7BenchmarkProfileDecision {
  kind: "benchmark-profile";
  projectStage: "W5";
  pressureMapping: {
    v3WeightSegment: 5;
    masterExternalSegment: "W2";
    masterInternalTier: "T5";
    baselineWeightKg: 2.4;
    expectedWeightRangeKg: [1.9, 3.1];
    standardLoadKgf: 3;
    projectStageIsSourceSegment: false;
  };
  actorProfileId: string;
  tackleProfileId: string;
  basketProfileId: string;
  selectedDurationProfileId: V7BenchmarkDurationProfileId;
  successDurationSeconds: number;
  failedDurationSeconds: 25;
  timingStartEvent: string;
  timingEndEvent: string;
  successDefinition: string;
  failureDefinition: string;
}

export type V7FormalAccountLedger = "LOOP" | "GROWTH" | "DAILY" | "KNOWLEDGE_IDENTITY";

export interface V7FormalUnitConversion {
  fieldId: "economy.repair_cost" | "economy.session_output" | "economy.reward_budget";
  sourceId: string;
  sourceRevision: string;
  sourceRange: string;
  sourceUnit: string;
  targetCurrencyUnit: "web-gold";
  targetLedgers: V7FormalAccountLedger[];
  scaleNumerator: number;
  scaleDenominator: number;
  rounding: "none" | "floor" | "round" | "ceil";
  validRange: [number, number];
}

export interface V7UnitAccountingDecision {
  kind: "unit-accounting";
  projectStage: "W5";
  pressureMapping: {
    v3WeightSegment: 5;
    masterExternalSegment: "W2";
    masterInternalTier: "T5";
    projectStageIsSourceSegment: false;
  };
  conversions: V7FormalUnitConversion[];
  timeContract: {
    loopDenominator: "T_loop_active";
    sessionDenominator: "T_session";
    standardSessionMinutes: [45, 60];
    activeComponents: ["T_context", "T_decision", "T_switch", "T_setup", "T_attempt", "T_handling", "T_recovery", "T_idle_active"];
  };
  accountingInvariants: {
    ledgers: ["LOOP", "GROWTH", "DAILY", "KNOWLEDGE_IDENTITY"];
    oneTimeRewardsExcludedFromLoop: true;
    dailyRewardsExcludedFromLoop: true;
    cashAndAssetsSeparated: true;
    durabilityNotDoubleCounted: true;
  };
  basketGradeMapping: {
    v3BasketIds: [string, string, string];
    masterValueGradeIds: [string, string, string, string];
    mappingRationale: string;
  };
}

/** 授权服务给出的 V7 正式内容口径裁决；裁决只解冲突，不直接激活字段。 */
export interface V7FormalContentAdjudicationEnvelope {
  schemaVersion: 1;
  resultId: string;
  decisionKind: V7FormalContentDecisionKind;
  authorityId: string;
  authorityName: string;
  verdict: V7FormalContentDecisionVerdict;
  issuedAt: string;
  manifestVersion: "0.1.0";
  manifestFingerprint: string;
  conflictIds: string[];
  affectedFieldIds: string[];
  sourceRefs: V7FormalContentDecisionSourceRef[];
  evidenceIds: string[];
  approvalRef: string;
  effectiveVersion: string | null;
  rationale: string;
  decision: V7BenchmarkProfileDecision | V7UnitAccountingDecision;
}

export interface V7FormalContentAdjudicationTransportAttestation {
  integrationId: "v7-formal-content-adjudication-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7FormalContentAdjudicationRecord extends V7FormalContentAdjudicationEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export type V7FormalCalibrationEvidenceType =
  | "formula-single-variable"
  | "benchmark-operation"
  | "session-distribution"
  | "economy-simulation"
  | "information-understanding";

export interface V7FormalCalibrationDecisionBinding {
  decisionKind: V7FormalContentDecisionKind;
  resultId: string;
  envelopeFingerprint: string;
  approvalRef: string;
  effectiveVersion: string;
}

export interface V7FormalCalibrationEvidenceRef {
  evidenceId: string;
  type: V7FormalCalibrationEvidenceType;
}

export interface V7FormalCalibrationFieldSelection {
  configId: string;
  packageId: "w5-species" | "w5-economy";
  fieldId: string;
  fromState: "candidate";
  toState: "calibrating";
  decisionResultId: string;
  sourceId: string;
  sourceRevision: string;
  sourceRange: string;
  ownerDomain: "fish-content" | "fight" | "economy";
  unit: string;
  validRange: string;
  designIntent: string;
  evidenceRefs: V7FormalCalibrationEvidenceRef[];
  telemetryFields: string[];
  successCriteria: string;
  stopCriteria: string;
}

export interface V7FormalCalibrationEvidenceSnapshot {
  runtimeAuditFingerprint: string;
  runtimeStage: "runtime-package-ready";
  runtimeValidationStatus: "not-validated";
  standardSessionEvidenceIds: string[];
  calibrationEvidenceIds: string[];
  playerStudyResultId: string;
  playerStudyEnvelopeFingerprint: string;
  playerStudyVerdict: "player-evidence-supported";
  independentStudyStage: "independently-reviewed";
  triggeredStopConditionIds: string[];
}

/** 只批准哪些 candidate 可以开始内部校准；不代表 validated、active 或发布。 */
export interface V7FormalCalibrationSelectionEnvelope {
  schemaVersion: 1;
  selectionId: string;
  authorityId: string;
  authorityName: string;
  issuedAt: string;
  manifestVersion: "0.1.0";
  manifestFingerprint: string;
  decisionBindings: [V7FormalCalibrationDecisionBinding, V7FormalCalibrationDecisionBinding];
  fieldSelections: V7FormalCalibrationFieldSelection[];
  evidenceSnapshot: V7FormalCalibrationEvidenceSnapshot;
  approvalRef: string;
  calibrationVersion: string;
  rationale: string;
}

export interface V7FormalCalibrationSelectionTransportAttestation {
  integrationId: "v7-formal-calibration-selection-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7FormalCalibrationSelectionRecord extends V7FormalCalibrationSelectionEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export interface V7FormalCalibrationMetricDistribution {
  metricId: string;
  unit: string;
  sampleCount: number;
  excludedSampleCount: number;
  min: number;
  p10: number;
  p25: number;
  median: number;
  p75: number;
  p90: number;
  max: number;
  rawSampleRef: string;
}

export interface V7FormalCalibrationPreregisteredThreshold {
  thresholdId: string;
  metricId: string;
  statistic: "min" | "p10" | "p25" | "median" | "p75" | "p90" | "max";
  comparator: "lte" | "gte" | "between";
  value?: number;
  minimum?: number;
  maximum?: number;
  preregistrationRef: string;
}

export interface V7FormalCalibrationThresholdResult {
  thresholdId: string;
  observedValue: number;
  passed: boolean;
  explanation: string;
}

/** 单个 calibrating 字段的冻结实测包；不能自行宣告 validated。 */
export interface V7FormalCalibrationEvidenceEnvelope {
  schemaVersion: 1;
  evidenceId: string;
  authorityId: string;
  authorityName: string;
  issuedAt: string;
  selectionId: string;
  selectionFingerprint: string;
  configId: string;
  fieldId: string;
  configurationRevision: string;
  calibrationVersion: string;
  testTarget: string;
  hypothesis: string;
  testEnvironment: string;
  buildVersion: string;
  proficiencyGroups: string[];
  routeIds: string[];
  sessionGroupIds: string[];
  sampleSize: number;
  anomalyExclusionRule: string;
  excludedSampleCount: number;
  metricDistributions: V7FormalCalibrationMetricDistribution[];
  preregisteredThresholds: V7FormalCalibrationPreregisteredThreshold[];
  thresholdResults: V7FormalCalibrationThresholdResult[];
  conclusion: string;
  unresolvedRisks: string[];
  owner: string;
  triggeredStopConditionIds: string[];
}

export interface V7FormalCalibrationEvidenceTransportAttestation {
  integrationId: "v7-formal-calibration-evidence-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7FormalCalibrationEvidenceRecord extends V7FormalCalibrationEvidenceEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export interface V7FormalCalibrationReviewFieldResult {
  fieldId: string;
  evidenceId: string;
  evidenceFingerprint: string;
  verdict: "validated-for-config-review" | "needs-more-evidence" | "calibration-rejected";
  rationale: string;
}

/** 独立复核只决定是否进入正式配置评审；不等于 manifest validated/active。 */
export interface V7FormalCalibrationReviewEnvelope {
  schemaVersion: 1;
  resultId: string;
  authorityId: string;
  authorityName: string;
  issuedAt: string;
  selectionId: string;
  selectionFingerprint: string;
  fieldResults: V7FormalCalibrationReviewFieldResult[];
  verdict: "validated-for-config-review" | "needs-more-evidence" | "calibration-rejected";
  reviewRef: string;
  rationale: string;
}

export interface V7FormalCalibrationReviewTransportAttestation {
  integrationId: "v7-formal-calibration-review-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7FormalCalibrationReviewRecord extends V7FormalCalibrationReviewEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export interface V7FormalReleaseApprovalRecord {
  role: "product" | "numeric" | "configuration-release";
  authorityId: string;
  approvalRef: string;
  approvedAt: string;
}

export interface V7FormalReleaseFieldBinding {
  packageId: "w5-species" | "w5-economy";
  configId: string;
  fieldId: string;
  fromState: "validated";
  toState: "active";
  sourceId: string;
  sourceRevision: string;
  sourceRange: string;
  calibrationEvidenceId: string;
  calibrationEvidenceFingerprint: string;
  calibrationReviewResultId: string;
  activeRevision: string;
  effectiveVersion: string;
  adaptedValueRef: string;
  adaptedValueFingerprint: string;
  ownerDomain: "fish-content" | "fight" | "economy";
  unit: string;
}

export interface V7FormalReleaseRolloutStage {
  stageId: string;
  audiencePercent: number;
  minimumObservationHours: number;
}

export interface V7FormalReleaseRolloutPlan {
  mode: "canary-to-full";
  audienceScopeRef: string;
  telemetryDashboardRef: string;
  stages: V7FormalReleaseRolloutStage[];
  monitoredStopConditionIds: string[];
  holdOnAnyStopCondition: true;
}

export interface V7FormalReleaseRollbackPlan {
  rollbackRevision: string;
  rollbackConfigSnapshotRef: string;
  rollbackConfigSnapshotFingerprint: string;
  rollbackProcedureRef: string;
  owner: string;
  maximumRollbackMinutes: number;
  automaticOnStopCondition: true;
}

/** 签名发布清单只授权部署；实际激活仍需部署回执。 */
export interface V7FormalConfigReleaseEnvelope {
  schemaVersion: 1;
  releaseId: string;
  authorityId: string;
  authorityName: string;
  issuedAt: string;
  parentManifestVersion: "0.1.0";
  parentManifestFingerprint: string;
  targetManifestVersion: "0.1.0";
  targetManifestFingerprint: string;
  targetManifestRef: string;
  selectionId: string;
  selectionFingerprint: string;
  calibrationReviewResultId: string;
  calibrationReviewFingerprint: string;
  releaseVersion: string;
  effectiveVersion: string;
  effectiveAt: string;
  fieldBindings: V7FormalReleaseFieldBinding[];
  approvals: V7FormalReleaseApprovalRecord[];
  rolloutPlan: V7FormalReleaseRolloutPlan;
  rollbackPlan: V7FormalReleaseRollbackPlan;
  rationale: string;
}

export interface V7FormalConfigReleaseTransportAttestation {
  integrationId: "v7-formal-config-release-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7FormalConfigReleaseRecord extends V7FormalConfigReleaseEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
  activationState: "awaiting-deployment-receipt";
}

export interface V7FormalDeploymentFieldRevision {
  fieldId: string;
  activeRevision: string;
  adaptedValueFingerprint: string;
}

export interface V7FormalDeploymentStopConditionSnapshot {
  stopConditionId: string;
  state: "not-triggered" | "triggered";
  evidenceRefs: string[];
  observedAt: string;
}

export interface V7FormalDeploymentRollbackReceipt {
  rollbackRevision: string;
  startedAt: string;
  completedAt: string;
  verificationRef: string;
}

export interface V7FormalDeploymentTelemetryAggregateBinding {
  resultId: string;
  resultFingerprint: string;
  observedDeploymentReceiptId: string;
  observedRolloutStageId: string;
  verdict: "monitoring-clear" | "hold-required";
}

/** 可信部署系统对一个灰度阶段的不可变回执。 */
export interface V7FormalDeploymentReceiptEnvelope {
  schemaVersion: 1;
  receiptId: string;
  authorityId: string;
  authorityName: string;
  issuedAt: string;
  releaseId: string;
  releaseFingerprint: string;
  deploymentRevision: string;
  configArtifactRef: string;
  configArtifactFingerprint: string;
  rolloutStageId: string;
  audiencePercent: number;
  deployedFieldRevisions: V7FormalDeploymentFieldRevision[];
  observationStartedAt: string;
  observationEndedAt: string;
  stopConditionSnapshots: V7FormalDeploymentStopConditionSnapshot[];
  /** 下一份扩量/暂停/回滚回执绑定上一 active stage 的可信运行遥测；首个 canary 可为空。 */
  telemetryAggregateBinding?: V7FormalDeploymentTelemetryAggregateBinding | null;
  outcome: "activated" | "held" | "rolled-back";
  decisionReason: string;
  rollbackReceipt: V7FormalDeploymentRollbackReceipt | null;
}

export interface V7FormalDeploymentReceiptTransportAttestation {
  integrationId: "v7-formal-deployment-receipt-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7FormalDeploymentReceiptWireResponse {
  schema: "buffetfishing-v7-formal-deployment-receipt-wire-1";
  envelope: V7FormalDeploymentReceiptEnvelope;
  attestation: V7FormalDeploymentReceiptTransportAttestation;
}

export interface V7FormalDeploymentReceiptRecord extends V7FormalDeploymentReceiptEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

/** 匿名服务端分桶证明；客户端不保存原始账户或设备标识。 */
export interface V7FormalAudienceAssignmentEnvelope {
  schemaVersion: 1;
  assignmentId: string;
  authorityId: string;
  authorityName: string;
  issuedAt: string;
  expiresAt: string;
  releaseId: string;
  releaseFingerprint: string;
  deploymentReceiptId: string;
  deploymentReceiptFingerprint: string;
  rolloutStageId: string;
  audiencePercent: number;
  audienceScopeRef: string;
  cohortSubjectHash: string;
  bucketBasisVersion: string;
  bucketBasisPoints: number;
  eligible: boolean;
}

export interface V7FormalAudienceAssignmentTransportAttestation {
  integrationId: "v7-formal-audience-assignment-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7FormalAudienceAssignmentRecord extends V7FormalAudienceAssignmentEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export interface V7FormalWeightDistributionValue {
  weightSegment: 5;
  distribution: "bounded-triangular";
  minimumKg: number;
  modeKg: number;
  maximumKg: number;
}

export interface V7FormalDurationDistributionValue {
  successP50Seconds: number;
  successP90Seconds: number;
  failureP50Seconds: number;
  failureP90Seconds: number;
}

export interface V7FormalBehaviorProfileValue {
  openWater: { burstForceMultiplier: number; nearshoreTurnSeconds: number };
  cover: { burstForceMultiplier: number; structurePressureMultiplier: number };
}

export interface V7FormalRepairCostValue {
  byStrategy: Record<Strategy, number>;
}

export interface V7FormalSessionOutputValue {
  byRoute: Record<VenueRouteId, number>;
}

export interface V7FormalRewardBudgetValue {
  oneTimeCap: number;
  dailyCap: number;
  includedInLoop: false;
}

interface V7FormalConfigArtifactFieldBase {
  activeRevision: string;
}

export type V7FormalConfigArtifactField =
  | (V7FormalConfigArtifactFieldBase & { fieldId: "fish.weight_distribution"; unit: "kg"; value: V7FormalWeightDistributionValue })
  | (V7FormalConfigArtifactFieldBase & { fieldId: "fight.duration_distribution"; unit: "seconds"; value: V7FormalDurationDistributionValue })
  | (V7FormalConfigArtifactFieldBase & { fieldId: "fight.behavior_profile"; unit: "multiplier"; value: V7FormalBehaviorProfileValue })
  | (V7FormalConfigArtifactFieldBase & { fieldId: "economy.repair_cost"; unit: "web-gold-per-attempt"; value: V7FormalRepairCostValue })
  | (V7FormalConfigArtifactFieldBase & { fieldId: "economy.session_output"; unit: "web-gold-per-standard-session"; value: V7FormalSessionOutputValue })
  | (V7FormalConfigArtifactFieldBase & { fieldId: "economy.reward_budget"; unit: "web-gold"; value: V7FormalRewardBudgetValue });

/** 下载到客户端的签名配置正文；六字段必须整包验证与整包物化。 */
export interface V7FormalConfigArtifactEnvelope {
  schemaVersion: 1;
  artifactSchema: "buffetfishing-v7-runtime-fields-1";
  artifactId: string;
  artifactKind: "active-deployment" | "rollback-snapshot";
  authorityId: string;
  authorityName: string;
  issuedAt: string;
  releaseId: string;
  releaseFingerprint: string;
  deploymentReceiptId: string | null;
  deploymentReceiptFingerprint: string | null;
  targetManifestRef: string | null;
  targetManifestFingerprint: string | null;
  configArtifactRef: string;
  configRevision: string;
  effectiveVersion: string | null;
  fields: V7FormalConfigArtifactField[];
}

export interface V7FormalConfigArtifactTransportAttestation {
  integrationId: "v7-formal-config-artifact-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7FormalConfigArtifactRecord extends V7FormalConfigArtifactEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export type V7RuntimeTelemetryStopConditionId =
  | "bigger-pricier-perception"
  | "full-set-tax"
  | "old-water-abandoned"
  | "route-dominance"
  | "cannot-explain-revision"
  | "recovery-too-long"
  | "daily-or-mainline-only"
  | "long-session-compounding"
  | "separate-lure-shell";

export interface V7RuntimeTelemetryFieldConsumption {
  fieldId: V7FormalRuntimeFieldId;
  access: "materialized-active-value";
  adaptedValueFingerprint: string;
  consumed: true;
  evidenceRefs: string[];
}

export interface V7RuntimeSessionTelemetryMetrics {
  attemptCount: number;
  landedCount: number;
  failedCount: number;
  weightsKg: number[];
  fightDurationsSeconds: number[];
  maintenanceReserve: number;
  actualRepairPaid: number;
  sessionLoopValue: number;
  sessionCost: number;
  sessionNetLoop: number;
  runtimeSessionOutputTarget: number;
  runtimeSessionOutputVariance: number;
  oneTimeRewardGold: number;
  dailyRewardGold: number;
  dailyBudgetCap: number;
  dailyBudgetUsedAfter: number;
}

/** 客户端只能冻结观测事实；该包不能自证停止线通过或授权继续灰度。 */
export interface V7RuntimeSessionTelemetryPackage {
  schemaVersion: 1;
  packageId: string;
  status: "client-observation-only";
  createdAtDay: number;
  createdAt: string;
  sessionId: string;
  sessionStartedAt: string;
  sessionEndedAt: string;
  venueId: number;
  routeId: VenueRouteId;
  isStandardSession: boolean;
  evidenceRefs: string[];
  releaseId: string;
  releaseFingerprint: string;
  deploymentReceiptId: string;
  deploymentReceiptFingerprint: string;
  audienceAssignmentId: string;
  rolloutStageId: string;
  audiencePercent: number;
  configRevision: string;
  configArtifactRef: string;
  configArtifactFingerprint: string;
  materializedArtifactId: string;
  materializedArtifactFingerprint: string;
  sessionSnapshotFingerprint: string;
  fieldConsumptions: V7RuntimeTelemetryFieldConsumption[];
  metrics: V7RuntimeSessionTelemetryMetrics;
  packageFingerprint: string;
}

/** 可直接 POST 到遥测接收服务的客户端请求；只有包事实，没有停止线结论。 */
export interface V7RuntimeTelemetryUploadEnvelope {
  schemaVersion: 1;
  integrationId: "v7-runtime-session-observation-upload-v1";
  uploadId: string;
  createdAt: string;
  idempotencyKey: string;
  packageId: string;
  packageFingerprint: string;
  releaseId: string;
  deploymentReceiptId: string;
  rolloutStageId: string;
  configRevision: string;
  materializedArtifactFingerprint: string;
  observation: V7RuntimeSessionTelemetryPackage;
}

/** 每次网络尝试都是只追加事件；失败不会改写或删除原始观测包。 */
export interface V7RuntimeTelemetryUploadAttemptRecord {
  attemptId: string;
  uploadId: string;
  packageId: string;
  packageFingerprint: string;
  requestFingerprint: string;
  idempotencyKey: string;
  endpointRef: string;
  outcome: "dispatched" | "transport-failed" | "response-invalid";
  httpStatus: number | null;
  failureCode: string | null;
  attemptedAtDay: number;
  attemptedAt: string;
}

export interface V7RuntimeTelemetryIngestWireResponse {
  schema: "buffetfishing-v7-runtime-telemetry-ingest-wire-1";
  envelope: V7RuntimeTelemetryIngestReceiptEnvelope;
  attestation: V7RuntimeTelemetryIngestReceiptTransportAttestation;
}

export interface V7RuntimeTelemetryIngestReceiptEnvelope {
  schemaVersion: 1;
  receiptId: string;
  authorityId: string;
  authorityName: string;
  issuedAt: string;
  uploadId: string;
  requestFingerprint: string;
  packageId: string;
  packageFingerprint: string;
  idempotencyKey: string;
  releaseId: string;
  deploymentReceiptId: string;
  rolloutStageId: string;
  outcome: "accepted" | "duplicate" | "rejected";
  persistedObservationId: string | null;
  storageRevision: string | null;
  rejectionReason: string | null;
  aggregationWindowRef: string | null;
}

export interface V7RuntimeTelemetryIngestReceiptTransportAttestation {
  integrationId: "v7-runtime-telemetry-ingest-receipt-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7RuntimeTelemetryIngestReceiptRecord extends V7RuntimeTelemetryIngestReceiptEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export interface V7RuntimeTelemetryStopConditionSnapshot {
  stopConditionId: V7RuntimeTelemetryStopConditionId;
  state: "not-triggered" | "triggered";
  packageIds: string[];
  evidenceRefs: string[];
  rationale: string;
}

export interface V7RuntimeTelemetryAggregateMetrics {
  sessionCount: number;
  attemptCount: number;
  landedCount: number;
  weightP50Kg: number;
  weightP90Kg: number;
  fightDurationP50Seconds: number;
  fightDurationP90Seconds: number;
  maintenanceReserve: number;
  actualRepairPaid: number;
  sessionLoopValue: number;
  runtimeSessionOutputVariance: number;
  oneTimeRewardGold: number;
  dailyRewardGold: number;
}

export interface V7RuntimeTelemetryAggregateEnvelope {
  schemaVersion: 1;
  resultId: string;
  authorityId: string;
  authorityName: string;
  issuedAt: string;
  releaseId: string;
  releaseFingerprint: string;
  deploymentReceiptId: string;
  deploymentReceiptFingerprint: string;
  rolloutStageId: string;
  audiencePercent: number;
  bindings: Array<{ packageId: string; packageFingerprint: string; sessionId: string; audienceAssignmentId: string; ingestReceiptId: string; persistedObservationId: string }>;
  metrics: V7RuntimeTelemetryAggregateMetrics;
  stopConditionSnapshots: V7RuntimeTelemetryStopConditionSnapshot[];
  verdict: "monitoring-clear" | "hold-required";
  summary: string;
}

export interface V7RuntimeTelemetryAggregateTransportAttestation {
  integrationId: "v7-runtime-telemetry-aggregate-adapter-v1";
  channel: "verified-server";
  authorityId: string;
  payloadFingerprint: string;
  verifiedAt: string;
}

export interface V7RuntimeTelemetryAggregateWireResponse {
  schema: "buffetfishing-v7-runtime-telemetry-aggregate-wire-1";
  envelope: V7RuntimeTelemetryAggregateEnvelope;
  attestation: V7RuntimeTelemetryAggregateTransportAttestation;
}

export interface V7RuntimeTelemetrySyncWireResponse {
  schema: "buffetfishing-v7-runtime-telemetry-sync-wire-1";
  aggregate: V7RuntimeTelemetryAggregateWireResponse | null;
  deployment: V7FormalDeploymentReceiptWireResponse | null;
}

export interface V7RuntimeTelemetryAggregateRecord extends V7RuntimeTelemetryAggregateEnvelope {
  trust: "verified-server";
  importedAtDay: number;
  importedAt: string;
  transportVerifiedAt: string;
}

export interface SessionEvidenceRecord {
  id: string;
  sessionId?: string;
  sessionStartedAt?: string;
  /** 复制自 ActiveRouteSession；证据结算时不得重新解析当前配置。 */
  runtimeConfigSnapshot?: V7FormalSessionConfigSnapshot;
  outcome: SessionEvidenceOutcome;
  venueId: number;
  venueName: string;
  weightSegment?: number;
  pointName: string;
  pointId?: string;
  routeId: VenueRouteId;
  routeLabel: string;
  ecologyRevision: string;
  ecologyPhase: string;
  tackleId: string;
  contentRole?: FishContentRole;
  behaviorProofs?: FishingBehaviorProof[];
  fishId?: string;
  speciesName?: string;
  weightKg?: number;
  displayQuality?: FishSurfaceQuality;
  broadcastTier?: FishBroadcastTier;
  failureType?: string;
  primaryCause?: string;
  primaryContribution: string;
  contributionFactors: string[];
  nextAction: string;
  elapsedSeconds?: number;
  /** Session 本身的可循环价值与成本，不混入任务或首次奖励。 */
  sessionLoopValue?: number;
  directAttemptCost?: number;
  maintenanceReserve?: number;
  lureLossCost?: number;
  sessionCost?: number;
  sessionNetLoop?: number;
  runtimeSessionOutputTarget?: number;
  runtimeConfigConsumerSource?: "seed-candidate" | "previous-active" | "active-release";
  runtimeConfigConsumerRevision?: string;
  oneTimeRewardGold?: number;
  createdAtDay: number;
  createdAt: string;
}

export type MarketTaskKind = "inventory" | "target" | "environment" | "behavior" | "expert";

export interface MarketTaskLedger {
  loopGold: number;
  dailyGold: number;
  activityPoints: number;
  fishIds: string[];
  completedAtDay: number;
  sessionId?: string;
  runtimeConfigRevision?: string;
  runtimeDailyBudget?: number;
  runtimeDailyBudgetUsedAfter?: number;
}

export interface MarketTask {
  id: string;
  day: number;
  kind?: MarketTaskKind;
  fishName: string;
  needed: number;
  rewardGold: number;
  rewardPoints: number;
  completed: boolean;
  publishedAtDay?: number;
  requiredRevision?: string;
  requiredBehavior?: FishingBehaviorProof;
  /** 专家委托绑定已经独立证明的内容路线；基础三单不使用。 */
  requiredRouteId?: VenueRouteId;
  /** 额外订单不计入 DAILY 基础 3 选 2。 */
  optional?: boolean;
  /** 专家委托可无惩罚放弃，并保留可追溯状态。 */
  abandoned?: boolean;
  replacementUsed?: boolean;
  ledger?: MarketTaskLedger;
}

export interface ProgressState {
  hours: number;
  claimedStage: number;
}

export interface VenuePlan {
  venueId: number;
  /** 当前在该钓场验证的重量/成长段；不等同于 venueId。 */
  weightSegment: number;
  pointId: string;
  mapMode: VenueMapMode;
  overlays: {
    cover: boolean;
    points: boolean;
    hotspots: boolean;
  };
  strategy: Strategy;
  /** 跨钓法的内容路线；与底层跑刀/稳健/猛攻结算策略分开。 */
  routeId: VenueRouteId;
  /** 保存计划时采用的场级生态与证据版本。 */
  ecologyRevision?: string;
  ecologyPhase?: string;
  evidenceSummary?: string;
  nextAction?: string;
  updatedAtDay: number;
}

export interface LogEntry {
  id: string;
  at: string;
  tone: "catch" | "economy" | "progress" | "system" | "warning";
  message: string;
}

export interface PlayerState {
  level: number;
  xp: number;
  gold: number;
  diamonds: number;
  points: number;
  stamina: number;
  energy: number;
  tickets: number;
  activityPoints: number;
  activityClaims: number[];
  creel: CaughtFish[];
  /** 最近的成功与失败复盘；是生涯证据和鱼获 captureContext 的共同事实源。 */
  sessionEvidence: SessionEvidenceRecord[];
  /** 玩家显式保存的旧假设 → 单变量调整 → 新结果对照。 */
  migrationComparisons: MigrationComparisonRecord[];
  /** 玩家自己写下的路线收益、风险、目标与下一方向；不发任务奖励。 */
  routeReflections: RouteReflectionRecord[];
  /** 研究员只反馈证据完整性；不会把玩家自述自动提升为 PROVEN。 */
  proofReviews: ProofReviewRecord[];
  /** MP/RP 提交时冻结的外部复核版本；后续编辑不会回写旧包。 */
  proofSubmissions: ProofSubmissionRecord[];
  /** 玩家在五类循环方向中的显式选择；只记录意图，不发奖励或宣告毕业。 */
  initialLoopDirectionChoices: InitialLoopDirectionChoiceRecord[];
  /** 营地方向动作的只追加回执；动作只预选上下文，不自动入场或抛投。 */
  initialLoopActionReceipts: InitialLoopActionReceipt[];
  /** 局部购买或应用方案后返回原计划的只追加回执。 */
  tacklePlanReturnRecords: TacklePlanReturnRecord[];
  /** 可信服务适配层导入的只读裁决；玩家界面不能创建、编辑或删除。 */
  initialLoopAdjudications: InitialLoopAdjudicationRecord[];
  /** 6–8 个标准 Session 与玩家问卷的冻结导出包；只追加并等待外部群体分析。 */
  v7PlayerStudySubmissions: V7PlayerStudySubmissionRecord[];
  /** 可信独立研究服务导入的群体分析；本地只读且不可据此解除正式内容债。 */
  v7PlayerStudyAggregateResults: V7PlayerStudyAggregateRecord[];
  /** 可信授权服务导入的 W5 基准与单位口径裁决；只解冲突，不直接改写候选字段。 */
  v7FormalContentAdjudications: V7FormalContentAdjudicationRecord[];
  /** 可信配置服务导入的 candidate → calibrating 选择；仍不改写正式 manifest 或运行值。 */
  v7FormalCalibrationSelections: V7FormalCalibrationSelectionRecord[];
  /** 可信校准服务导入的逐字段原始分布与预注册门槛冻结包。 */
  v7FormalCalibrationEvidence: V7FormalCalibrationEvidenceRecord[];
  /** 独立复核服务导入的逐字段结论；通过也只进入正式配置评审。 */
  v7FormalCalibrationReviews: V7FormalCalibrationReviewRecord[];
  /** 可信发布服务导入的 validated → active 签名清单；部署回执前不改变运行配置。 */
  v7FormalConfigReleases: V7FormalConfigReleaseRecord[];
  /** 可信部署系统导入的灰度阶段回执；顺序只追加，触发停止线时必须暂停或回滚。 */
  v7FormalDeploymentReceipts: V7FormalDeploymentReceiptRecord[];
  /** 可信受众服务导入的匿名分桶证明；不保存原始账户或设备标识。 */
  v7FormalAudienceAssignments: V7FormalAudienceAssignmentRecord[];
  /** 可信配置服务下载的签名正文；只追加，只有完整六字段通过才可原子物化。 */
  v7FormalConfigArtifacts: V7FormalConfigArtifactRecord[];
  /** 客户端从已结算 Session 冻结的只读观测事实；不能自证灰度通过。 */
  v7RuntimeTelemetryPackages: V7RuntimeSessionTelemetryPackage[];
  /** 客户端向外部遥测端点发起的网络尝试；成功与失败均只追加。 */
  v7RuntimeTelemetryUploadAttempts: V7RuntimeTelemetryUploadAttemptRecord[];
  /** 可信接收服务返回的持久化确认；accepted/duplicate 才可进入聚合。 */
  v7RuntimeTelemetryIngestReceipts: V7RuntimeTelemetryIngestReceiptRecord[];
  /** 可信遥测服务导入的聚合与九条停止线结论；本地只读且只追加。 */
  v7RuntimeTelemetryAggregateResults: V7RuntimeTelemetryAggregateRecord[];
  /** 从进入水域到离场/换路线的真实 Session 批次；跨搏鱼页面持续保存。 */
  activeRouteSession?: ActiveRouteSession;
  /** W5 运行候选库存；数值不是正式内容定案。 */
  w5LureInventory: Record<W5LureId, W5LureInventoryItem>;
  /** 第一次结构性拟饵损失由教学保护吸收，之后发生真实损失。 */
  w5LureTeachingProtectionUsed: boolean;
  /** 维修实际付款按发生时的活动 Session 进入调节账。 */
  sessionCostAdjustments: SessionCostAdjustment[];
  /** W5 经营失败后的显式四向选择；用于恢复计划和后续 RP 证据。 */
  recoveryDecisions: RecoveryDecisionRecord[];
  ownedTackle: Record<string, OwnedTackle>;
  currentDay: number;
  currentWeather: WeatherType;
  /** 实际钓场；与 activeSpot（历史命名的重量/成长段）分离。 */
  activeVenueId: number;
  /** 每个钓场独立保存最近点位、图层、策略与成长段。 */
  venuePlans: Record<number, VenuePlan>;
  activeSpot: number;
  activeStrategy: Strategy;
  activeTackle: string;
  progress: Record<number, ProgressState>;
  marketTasks: MarketTask[];
  logs: LogEntry[];
  autoFishing: boolean;
  /** 当天已结算的区域通行；同一出钓日内切换钓场不重复扣票。 */
  outingPassDay?: number;
  /** DAILY 订单每日一次免费替换的使用日期。 */
  marketReplacementDay?: number;
}

export interface CastResult {
  fish: CaughtFish;
  netGold: number;
  progressMessages: string[];
}

export interface HookOptions {
  waterLayer?: WaterLayer;
  qualityBonus?: number;
  pointName?: string;
  /** 原子中鱼会话只记录未知目标，避免在日志中提前泄露身份。 */
  concealIdentity?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  warnings: string[];
  errors: string[];
}
