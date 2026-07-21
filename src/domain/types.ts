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

export interface SessionEvidenceRecord {
  id: string;
  outcome: SessionEvidenceOutcome;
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
  sessionCost?: number;
  sessionNetLoop?: number;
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
