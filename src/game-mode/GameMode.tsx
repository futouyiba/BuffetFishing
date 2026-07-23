import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  CircleDot,
  CloudRain,
  CloudSun,
  Coins,
  Crosshair,
  Download,
  Fish,
  Gauge,
  Home,
  Hand,
  Layers3,
  LockKeyhole,
  MapPin,
  Map,
  Radio,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Target,
  Thermometer,
  Ticket,
  TrendingUp,
  Trees,
  Waves,
  Wind,
  Wrench,
  X,
  Zap
} from "lucide-react";
import { loadFishingData } from "../data/loadFishingData";
import { getV7FormalContentAdjudicationStatus } from "../data/v7FormalContentAdjudication";
import { getV7FormalContentSourceAudit } from "../data/v7FormalContentManifest";
import {
  addLog,
  abandonExpertOrder,
  advanceDay,
  buyTackle,
  createInitialState,
  getActiveTackle,
  getConsumption,
  getCreelSaleSummary,
  getEnvironmentSummary,
  getEffectiveRepairPrice,
  getFishProtectionReasons,
  getMarketOrderEligibility,
  getMarketOrderReachability,
  getTacklePrice,
  hookFish,
  deliverMarketOrder,
  replaceMarketOrder,
  repairTackle,
  sellAllAvailableFish,
  toggleFishLock,
  toggleFishProtectionRelease,
  selectStrategy
} from "../domain/engine";
import { loadSavedState, saveState } from "../domain/storage";
import { getV7RuntimeView } from "../domain/v7RuntimeView";
import {
  applyV7RuntimeTelemetryUploadResult,
  createV7RuntimeTelemetryUploadEnvelope,
  getV7RuntimeTelemetryAggregateStatus,
  getV7RuntimeTelemetryEndpointStatus,
  getV7RuntimeTelemetryOutboxStatus,
  importV7RuntimeTelemetryAggregate,
  postV7RuntimeTelemetryUpload
} from "../data/v7RuntimeTelemetry";
import { fetchV7RuntimeTelemetrySync } from "../data/v7RuntimeTelemetrySync";
import type { CaughtFish, FishingData, InitialLoopDirection, MarketTask, MigrationMainVariable, PlayerState, ProofReviewKind, RecoveryDecisionAction, Strategy, TackleSet, V7PlayerStudyQuestionnaire, V7PlayerStudySubmissionRecord, VenuePlan, VenueRouteId, W5LureId, WaterLayer, WeatherType } from "../domain/types";
import { consumeFightResult, savePendingFight } from "./fightSession";
import {
  adjustManualRetrieveGear,
  applyManualReel,
  beginManualPresentation,
  DEPTH_BANDS,
  freezeCastPlan,
  isCastPlanFrozen,
  isCastPlanNavigationLocked,
  recommendedDepthBand,
  resolveCastPlanIdentity,
  restoreAutomatedPresentation,
  type CastPlanPhase,
  type DepthBandId,
  type FrozenCastPlan,
  type ManualPresentationState
} from "./castPlanControls";
import { CastInputSurface, DepthBandSelector } from "./castPlanControlsView";
import type { FightRiskProfile } from "../fight-lab/types";
import {
  activateVenuePlan,
  addActivity,
  buyEntryTicket,
  chooseInitialLoopDirection,
  evaluateVenueResume,
  executeInitialLoopAction,
  getInitialLoopAuditStatus,
  getInitialLoopActionOptions,
  getLatestProofSubmission,
  getLatestV7PlayerStudySubmission,
  getProofSubmissionEligibility,
  getTackleBudgetSnapshot,
  getSecondVenueProofStatus,
  getV7ContentAuditStatus,
  getV7FormalCalibrationEvidenceAudit,
  getV7FormalCalibrationSelectionAudit,
  getV7FormalConfigReleaseAudit,
  getV7FormalDeploymentAudit,
  getV7FormalRuntimeConfigAudit,
  getV7FormalRuntimeMaterializationAudit,
  getV7IndependentStudyStatus,
  getV7PlayerStudyEligibility,
  getVenuePlan,
  initialLoopDirectionLabel,
  normalizeAdventureState,
  importV7FormalDeploymentReceipt,
  payVenueEntry,
  resolveW5Presentation,
  resolveW5StrikeFeedback,
  replenishW5Lure,
  recordTacklePlanReturn,
  requestProofReview,
  recordW5RecoveryDecision,
  saveMigrationComparison,
  saveRouteReflection,
  serializeV7PlayerStudySubmission,
  startRuntimeBoundRouteSession,
  submitProofForExternalReview,
  submitV7PlayerStudyPackage,
  settleAdventureFight,
  W5_STRIKE_WINDOW_MS,
  type AdventureSettlement,
  updateVenuePlan
} from "./gameModeEngine";

type MapMode = "terrain" | "substrate" | "temperature";
type JourneyStage = "browse" | "spot";
type PrimaryPage = "camp" | "water" | "tackle" | "creel" | "career";
type ContextPanel = "target" | "notes" | "daily" | "notifications";

interface VenueProfile {
  id: number;
  name: string;
  zone: string;
  exploration: number;
  travel: string;
  requiredLevel: number;
  weather: WeatherType;
  temperature: string;
  wind: string;
  pressure: string;
  catchSignal: string;
  televisionSignal?: string;
  advice: string;
  ecologyRevision: string;
  contentMode?: "w5-candidate";
  ecologyPhase?: string;
  evidenceSummary?: string;
}

interface Hotspot {
  id: string;
  name: string;
  label: string;
  layer: WaterLayer;
  x: number;
  y: number;
  bite?: number;
  qualityBonus: number;
  note: string;
  evidence?: string;
  risk?: string;
}

interface RouteProfile {
  id: VenueRouteId;
  label: string;
  strategy: Strategy;
  result: string;
  tradeoff: string;
  lureId?: W5LureId;
  presentation: {
    lure: string;
    workLayer: string;
    retrieve: string;
    pause: string;
    path: string;
    mainVariable: string;
  };
}

interface CatchRecord {
  id: string;
  time: string;
  angler: string;
  species: string;
  weight: string;
  image: string;
  broadcastTier?: "television" | "superstar";
}

interface TackleReturnReceipt {
  tackleName: string;
  spent: number;
  remaining: number;
  baselineRecoveryPack: number;
  operatingReserve: number;
  returnTarget: string;
}

interface MarketOrderReplacementReceipt {
  previousFishName: string;
  nextFishName: string;
  mode: "daily-free" | "ecology-free";
  revision?: string;
}

type W5PresentationStage = "idle" | "covering" | "following" | "trial" | "effective-bite" | "refused" | "missed" | "retrieved";

interface W5PresentationSession {
  stage: W5PresentationStage;
  coverage: number;
  signal: string;
  evidence: string;
  nextAction: string;
  adjustedMainVariable: boolean;
  strikeWindowMs: number;
  strikeWindowRemainingMs: number;
}

const STRATEGIES: Strategy[] = ["跑刀", "稳健", "猛攻"];
export const W5_ROUTES: RouteProfile[] = [
  {
    id: "familiar", label: "熟悉鱼经营", strategy: "跑刀", result: "低成本基线", tradeoff: "目标尾部较低",
    presentation: { lure: "传统饵为主 · 小型软虫试探", workLayer: "中下层", retrieve: "慢速短程", pause: "每段停 2 拍", path: "当前落点直线回收", mainVariable: "是否加入一次软虫试探" }
  },
  {
    id: "open-lure", label: "开阔边缘路亚", strategy: "稳健", result: "标准搜索推进", tradeoff: "搜索与拟饵成本中等", lureId: "w5-open-candidate",
    presentation: { lure: "悬浮米诺", workLayer: "中上层", retrieve: "匀速两段 + 轻抽", pause: "转折停 1 拍", path: "当前落点直线回收", mainVariable: "回收节奏" }
  },
  {
    id: "cover-attack", label: "遮蔽物猛攻", strategy: "猛攻", result: "高尾部身份", tradeoff: "挂底、磨线与空窗更高", lureId: "w5-cover-candidate",
    presentation: { lure: "防挂软虫", workLayer: "结构边缘中层", retrieve: "短抽慢收", pause: "过木前停 1 拍", path: "当前落点直线回收", mainVariable: "落点与结构距离" }
  }
];

const VENUES: VenueProfile[] = [
  {
    id: 1,
    name: "苇岸浅湾",
    zone: "近岸",
    exploration: 88,
    travel: "30秒",
    requiredLevel: 1,
    weather: "晴",
    temperature: "18°C",
    wind: "西南风 2级",
    pressure: "气压上升",
    catchSignal: "鲫鱼 · 鲤鱼活跃",
    televisionSignal: "小体黑鲈",
    advice: "晴后升温，浅水结构与遮蔽物正在形成觅食窗口。",
    ecologyRevision: "A1-E2-R1",
    ecologyPhase: "晴后升温窗"
  },
  {
    id: 2,
    name: "第二淡水水域",
    zone: "W5 候选",
    exploration: 24,
    travel: "45秒",
    requiredLevel: 1,
    weather: "阴",
    temperature: "16°C",
    wind: "东风 1级",
    pressure: "气压平稳",
    catchSignal: "熟悉鱼 · 追饵信号",
    advice: "先用旧方法建立基线，再根据风、饵鱼与遮蔽物证据选择搜索路线。",
    contentMode: "w5-candidate",
    ecologyPhase: "PHASE · 迎风搜索窗",
    evidenceSummary: "迎风浅滩出现小鱼活动；沉木湾只有少量追饵记录，不能视作永久热点。",
    ecologyRevision: "S2-P1-R1"
  },
  {
    id: 3,
    name: "回水河湾",
    zone: "内湾",
    exploration: 55,
    travel: "1分10秒",
    requiredLevel: 1,
    weather: "阴",
    temperature: "17°C",
    wind: "微风",
    pressure: "缓慢回升",
    catchSignal: "翘嘴 · 草鱼活跃",
    televisionSignal: "翘嘴",
    advice: "回水与主流交界处鱼情波动较大，但近期有高品质记录。",
    ecologyRevision: "RIVER-E1-R1",
    ecologyPhase: "缓慢回升窗"
  },
  {
    id: 4,
    name: "雾松深潭",
    zone: "深水",
    exploration: 64,
    travel: "1分30秒",
    requiredLevel: 2,
    weather: "雨",
    temperature: "14°C",
    wind: "北风 3级",
    pressure: "气压下降",
    catchSignal: "底层鱼口偏慢",
    advice: "深层温度稳定，但低压与降雨正在降低当前鱼口。",
    ecologyRevision: "DEEP-E1-R1",
    ecologyPhase: "低压降雨窗"
  }
];

const FOUNDATION_HOTSPOTS: Hotspot[] = [
  { id: "reeds", name: "芦苇湾", label: "鱼口稳定", layer: "surface", x: 25, y: 30, bite: 88, qualityBonus: 0, note: "暖浅水与水草交界，适合低成本试探。" },
  { id: "ridge", name: "北侧山脊", label: "结构聚鱼", layer: "mid", x: 47, y: 24, bite: 76, qualityBonus: 0.02, note: "等深线快速收窄，中层巡游鱼经过频繁。" },
  { id: "dropoff", name: "深水坎", label: "大鱼巡游", layer: "bottom", x: 50, y: 66, bite: 58, qualityBonus: 0.05, note: "深坑边缘鱼口慢，但重量与电视鱼机会更高。" },
  { id: "timber", name: "沉木区", label: "遮蔽物", layer: "mid", x: 76, y: 49, bite: 69, qualityBonus: 0.035, note: "沉木提供伏击与安全空间，需要兼顾挂底风险。" }
];

const W5_HOTSPOTS: Hotspot[] = [
  {
    id: "windward-inlet",
    name: "A 迎风浅滩",
    label: "建立基线",
    layer: "surface",
    x: 24,
    y: 31,
    qualityBonus: 0,
    note: "可先用熟悉钓法采样，再决定是否切换主动搜索。",
    evidence: "风向 + 小鱼活动 + 浅层温差",
    risk: "鱼情移动快 · 目标纯度低"
  },
  {
    id: "timber-edge",
    name: "B 沉木湾边缘",
    label: "遮蔽物取舍",
    layer: "mid",
    x: 72,
    y: 45,
    qualityBonus: 0,
    note: "比较开阔边缘与贴障路径，追饵记录仅作为有限样本。",
    evidence: "沉木 + 阴影 + 追饵记录",
    risk: "挂底 · 磨线 · 近岸松线"
  },
  {
    id: "dam-drop",
    name: "C 坝坡落差",
    label: "后开区域",
    layer: "bottom",
    x: 49,
    y: 68,
    qualityBonus: 0,
    note: "用于 phase 变化后的计划修正，不提供固定的大鱼答案。",
    evidence: "等深线 + 温差 + 远距离信号",
    risk: "空窗 · 线量 · 搜索成本"
  }
];

export function hotspotsForVenue(venueId: number): Hotspot[] {
  return venueId === 2 ? W5_HOTSPOTS : FOUNDATION_HOTSPOTS;
}

const MAP_IMAGES: Record<MapMode, string> = {
  terrain: "/assets/lake-terrain.webp",
  substrate: "/assets/lake-substrate.webp",
  temperature: "/assets/lake-temperature.webp"
};

const MAP_MODE_LABELS: Record<MapMode, string> = {
  terrain: "地形",
  substrate: "底质",
  temperature: "水温"
};

const CATCH_IMAGES = {
  crucian: "/assets/fish-crucian.webp",
  carp: "/assets/fish-carp.webp",
  bass: "/assets/fish-bass.webp",
  culter: "/assets/fish-culter.webp"
};

const LIVE_CATCHES: Record<number, CatchRecord[]> = {
  1: [
    { id: "1-a", time: "09:42", angler: "青禾", species: "鲫鱼", weight: "0.62 kg", image: CATCH_IMAGES.crucian },
    { id: "1-b", time: "09:35", angler: "林川", species: "鲤鱼", weight: "3.18 kg", image: CATCH_IMAGES.carp },
    { id: "1-c", time: "09:28", angler: "山野", species: "小体黑鲈", weight: "3.68 kg", image: CATCH_IMAGES.bass, broadcastTier: "television" },
    { id: "1-d", time: "09:18", angler: "风声", species: "翘嘴", weight: "2.14 kg", image: CATCH_IMAGES.culter }
  ],
  2: [
    { id: "2-a", time: "09:47", angler: "远桥", species: "鲤鱼", weight: "4.06 kg", image: CATCH_IMAGES.carp },
    { id: "2-b", time: "09:31", angler: "白桦", species: "翘嘴", weight: "1.92 kg", image: CATCH_IMAGES.culter },
    { id: "2-c", time: "09:16", angler: "苔石", species: "鲫鱼", weight: "0.74 kg", image: CATCH_IMAGES.crucian },
    { id: "2-d", time: "08:58", angler: "阿钓", species: "小体黑鲈", weight: "2.88 kg", image: CATCH_IMAGES.bass }
  ],
  3: [
    { id: "3-a", time: "09:44", angler: "回声", species: "翘嘴", weight: "3.12 kg", image: CATCH_IMAGES.culter, broadcastTier: "superstar" },
    { id: "3-b", time: "09:29", angler: "芦花", species: "鲫鱼", weight: "0.55 kg", image: CATCH_IMAGES.crucian },
    { id: "3-c", time: "09:04", angler: "南汀", species: "鲤鱼", weight: "2.73 kg", image: CATCH_IMAGES.carp },
    { id: "3-d", time: "08:51", angler: "飞羽", species: "翘嘴", weight: "1.78 kg", image: CATCH_IMAGES.culter }
  ],
  4: [
    { id: "4-a", time: "09:40", angler: "雾灯", species: "小体黑鲈", weight: "2.42 kg", image: CATCH_IMAGES.bass },
    { id: "4-b", time: "09:11", angler: "深蓝", species: "鲤鱼", weight: "3.67 kg", image: CATCH_IMAGES.carp },
    { id: "4-c", time: "08:47", angler: "北风", species: "鲫鱼", weight: "0.69 kg", image: CATCH_IMAGES.crucian },
    { id: "4-d", time: "08:25", angler: "岸影", species: "翘嘴", weight: "2.02 kg", image: CATCH_IMAGES.culter }
  ]
};

const V7_RUNTIME_TELEMETRY_ENDPOINT = import.meta.env.VITE_V7_RUNTIME_TELEMETRY_ENDPOINT;

export function GameMode() {
  const [data, setData] = useState<FishingData | null>(null);
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [venue, setVenue] = useState(1);
  const [journeyStage, setJourneyStage] = useState<JourneyStage>("browse");
  const [phase, setPhase] = useState<CastPlanPhase>("planning");
  const [hookedFish, setHookedFish] = useState<CaughtFish | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fishBookOpen, setFishBookOpen] = useState(false);
  const [primaryPage, setPrimaryPage] = useState<PrimaryPage>("water");
  const [contextPanel, setContextPanel] = useState<ContextPanel | null>(null);
  const [fishEvidenceOpen, setFishEvidenceOpen] = useState(false);
  const [manualControl, setManualControl] = useState(false);
  const [selectedDepthBandId, setSelectedDepthBandId] = useState<DepthBandId>("mid");
  const [frozenCastPlan, setFrozenCastPlan] = useState<FrozenCastPlan | null>(null);
  const [manualPresentation, setManualPresentation] = useState<ManualPresentationState>(() => beginManualPresentation(0));
  const [selectedTackleId, setSelectedTackleId] = useState<string | null>(null);
  const [purchaseCandidateId, setPurchaseCandidateId] = useState<string | null>(null);
  const [tackleReceipt, setTackleReceipt] = useState<TackleReturnReceipt | null>(null);
  const [settlement, setSettlement] = useState<AdventureSettlement | null>(null);
  const [creelSaleOpen, setCreelSaleOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orderReplacementReceipt, setOrderReplacementReceipt] = useState<MarketOrderReplacementReceipt | null>(null);
  const waitingTimerRef = useRef<number | null>(null);
  const presentationTimersRef = useRef<number[]>([]);
  const biteStartedAtRef = useRef<number | null>(null);
  const telemetryOutboxRunningRef = useRef(false);
  const telemetryOutboxTimerRef = useRef<number | null>(null);
  const [telemetryOutboxTick, setTelemetryOutboxTick] = useState(0);
  const telemetrySyncRunningRef = useRef(false);
  const telemetrySyncTimerRef = useRef<number | null>(null);
  const telemetrySyncLastRequestRef = useRef<{ key: string; at: number } | null>(null);
  const [telemetrySyncTick, setTelemetrySyncTick] = useState(0);
  const [telemetrySyncIssue, setTelemetrySyncIssue] = useState<string | null>(null);
  const [w5Presentation, setW5Presentation] = useState<W5PresentationSession>({
    stage: "idle",
    coverage: 0,
    signal: "尚未开始覆盖",
    evidence: "",
    nextAction: "按当前路线试投",
    adjustedMainVariable: false,
    strikeWindowMs: W5_STRIKE_WINDOW_MS,
    strikeWindowRemainingMs: 0
  });

  useEffect(() => {
    loadFishingData()
      .then((result) => {
        const saved = loadSavedState();
        let initial = normalizeAdventureState(saved.state ?? createInitialState(result.data));
        const fightResult = consumeFightResult();
        if (fightResult) {
          const resolved = settleAdventureFight(result.data, initial, fightResult);
          initial = resolved.state;
          setSettlement(resolved.settlement);
          setJourneyStage("spot");
        }
        const initialVenueId = Math.min(VENUES.length, Math.max(1, initial.activeVenueId));
        const initialVenueProfile = VENUES[initialVenueId - 1] ?? VENUES[0];
        initial = {
          ...initial,
          marketTasks: initial.marketTasks.map((task) => task.kind === "environment" && !task.requiredRevision
            ? { ...task, requiredRevision: initialVenueProfile.ecologyRevision }
            : task)
        };
        const initialHotspots = hotspotsForVenue(initialVenueId);
        if (!initialHotspots.some((point) => point.id === getVenuePlan(initial, initialVenueId).pointId)) {
          initial = updateVenuePlan(initial, initialVenueId, { pointId: initialHotspots[0].id });
        }
        setData(result.data);
        setPlayer(initial);
        setVenue(initialVenueId);
      })
      .catch((error) => setLoadError(error instanceof Error ? error.message : "钓场数据加载失败"));
    return () => {
      if (waitingTimerRef.current !== null) window.clearTimeout(waitingTimerRef.current);
      for (const timer of presentationTimersRef.current) window.clearTimeout(timer);
      presentationTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (player) saveState(player);
  }, [player]);

  useEffect(() => {
    if (!player || telemetryOutboxRunningRef.current) return;
    if (telemetryOutboxTimerRef.current !== null) {
      window.clearTimeout(telemetryOutboxTimerRef.current);
      telemetryOutboxTimerRef.current = null;
    }
    const now = new Date().toISOString();
    const status = getV7RuntimeTelemetryOutboxStatus(player, V7_RUNTIME_TELEMETRY_ENDPOINT, now);
    if (status.stage === "ready" && status.duePackageIds[0]) {
      const prepared = createV7RuntimeTelemetryUploadEnvelope(player, status.duePackageIds[0], now);
      const endpoint = getV7RuntimeTelemetryEndpointStatus(V7_RUNTIME_TELEMETRY_ENDPOINT);
      if (!prepared.envelope || !endpoint.endpointRef) return;
      telemetryOutboxRunningRef.current = true;
      void postV7RuntimeTelemetryUpload(prepared.envelope, endpoint.endpointRef, player.currentDay, fetch, now)
        .then((result) => setPlayer((current) => current ? applyV7RuntimeTelemetryUploadResult(current, result).state : current))
        .finally(() => {
          telemetryOutboxRunningRef.current = false;
          setTelemetryOutboxTick((value) => value + 1);
        });
      return;
    }
    if (status.nextAttemptAt) {
      const delay = Math.max(250, Math.min(60_000, Date.parse(status.nextAttemptAt) - Date.now()));
      telemetryOutboxTimerRef.current = window.setTimeout(() => setTelemetryOutboxTick((value) => value + 1), delay);
    }
    return () => {
      if (telemetryOutboxTimerRef.current !== null) window.clearTimeout(telemetryOutboxTimerRef.current);
      telemetryOutboxTimerRef.current = null;
    };
  }, [player, telemetryOutboxTick]);

  useEffect(() => {
    if (!data || !player || telemetrySyncRunningRef.current) return;
    if (telemetrySyncTimerRef.current !== null) {
      window.clearTimeout(telemetrySyncTimerRef.current);
      telemetrySyncTimerRef.current = null;
    }
    const endpoint = getV7RuntimeTelemetryEndpointStatus(V7_RUNTIME_TELEMETRY_ENDPOINT);
    const telemetry = getV7RuntimeTelemetryAggregateStatus(player);
    const latestPackage = [...player.v7RuntimeTelemetryPackages].sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))[0] ?? null;
    if (endpoint.stage !== "endpoint-ready" || !endpoint.endpointRef || !latestPackage || telemetry.persistedPackageCount < 3) return;
    const release = getV7FormalConfigReleaseAudit(data, player);
    const deployment = getV7FormalDeploymentAudit(data, player);
    const needsAggregate = telemetry.stage === "awaiting-trusted-aggregate";
    const needsDeployment = Boolean(
      telemetry.latestResult
      && (telemetry.stage === "monitoring-clear" || telemetry.stage === "hold-required")
      && release.stage === "signed-release-recorded"
      && deployment.latestReceipt?.receiptId === latestPackage.deploymentReceiptId
    );
    if (!needsAggregate && !needsDeployment) return;
    const knownAggregateResultIds = player.v7RuntimeTelemetryAggregateResults.map((record) => record.resultId);
    const knownDeploymentReceiptIds = player.v7FormalDeploymentReceipts.map((record) => record.receiptId);
    const requestKey = [latestPackage.releaseId, latestPackage.deploymentReceiptId, latestPackage.rolloutStageId, ...knownAggregateResultIds.sort(), ...knownDeploymentReceiptIds.sort()].join("|");
    const lastRequest = telemetrySyncLastRequestRef.current;
    const elapsed = lastRequest?.key === requestKey ? Date.now() - lastRequest.at : Number.POSITIVE_INFINITY;
    if (elapsed < 5_000) {
      telemetrySyncTimerRef.current = window.setTimeout(() => setTelemetrySyncTick((value) => value + 1), Math.max(250, 5_000 - elapsed));
      return;
    }
    telemetrySyncLastRequestRef.current = { key: requestKey, at: Date.now() };
    telemetrySyncRunningRef.current = true;
    void fetchV7RuntimeTelemetrySync(endpoint.endpointRef, latestPackage, knownAggregateResultIds, knownDeploymentReceiptIds)
      .then((result) => {
        setTelemetrySyncIssue(result.issue);
        if (!result.wire) return;
        setPlayer((current) => {
          if (!current) return current;
          let next = current;
          if (result.wire?.aggregate) {
            next = importV7RuntimeTelemetryAggregate(next, result.wire.aggregate.envelope, result.wire.aggregate.attestation).state;
          }
          if (result.wire?.deployment) {
            next = importV7FormalDeploymentReceipt(data, next, result.wire.deployment.envelope, result.wire.deployment.attestation);
          }
          return next;
        });
        if (!result.wire.aggregate && !result.wire.deployment) {
          telemetrySyncTimerRef.current = window.setTimeout(() => setTelemetrySyncTick((value) => value + 1), 5_000);
        }
      })
      .finally(() => { telemetrySyncRunningRef.current = false; });
    return () => {
      if (telemetrySyncTimerRef.current !== null) window.clearTimeout(telemetrySyncTimerRef.current);
      telemetrySyncTimerRef.current = null;
    };
  }, [data, player, telemetrySyncTick]);

  const venueProfile = VENUES[venue - 1] ?? VENUES[0];
  const venueHotspots = hotspotsForVenue(venue);
  const isW5Candidate = venueProfile.contentMode === "w5-candidate";
  const activePlan = player ? getVenuePlan(player, venue) : null;
  const plannedHotspotIndex = venueHotspots.findIndex((point) => point.id === activePlan?.pointId);
  const hotspotIndex = plannedHotspotIndex >= 0 ? plannedHotspotIndex : 0;
  const hotspot = venueHotspots[hotspotIndex];
  const activeRoute = W5_ROUTES.find((route) => route.id === activePlan?.routeId) ?? W5_ROUTES[0];
  const purchaseCandidate = purchaseCandidateId && data
    ? data.tackle_sets.find((tackle) => tackle.id === purchaseCandidateId) ?? null
    : null;
  const creelSaleSummary = player ? getCreelSaleSummary(player) : null;
  const selectedOrder = selectedOrderId && player ? player.marketTasks.find((task) => task.id === selectedOrderId) ?? null : null;
  const selectedOrderEligibility = selectedOrder && player ? getMarketOrderEligibility(player, selectedOrder) : null;
  const mapMode = activePlan?.mapMode ?? "terrain";
  const showCover = activePlan?.overlays.cover ?? true;
  const showPoints = activePlan?.overlays.points ?? false;
  const showHotspots = activePlan?.overlays.hotspots ?? false;
  const hookPreview = hookedFish ? createHookPreview(hookedFish, isW5Candidate, hotspot.risk) : null;
  const currentEcologyPhase = venueProfile.ecologyPhase ?? `${venueProfile.weather}常态`;
  const recoveryBlock = player
    ? player.stamina < 10
      ? "体力不足，无法形成一次有效尝试"
      : venue > 1 && player.tickets <= 0 && player.outingPassDay !== player.currentDay
        ? "缺少当前收费水域的通行资源"
        : undefined
    : undefined;
  const resumeDecision = activePlan && player
    ? evaluateVenueResume(activePlan, {
        ecologyRevision: venueProfile.ecologyRevision,
        ecologyPhase: currentEcologyPhase,
        currentDay: player.currentDay,
        blockedReason: recoveryBlock
      })
    : null;
  const latestLoopDirection = player?.initialLoopDirectionChoices?.[0] ?? null;
  const currentGoal = latestLoopDirection
    ? `自主方向 · ${initialLoopDirectionLabel(latestLoopDirection.direction)}`
    : isW5Candidate
      ? "迁移旧知识，并证明一条可持续路线"
      : "结合环境与渔获证据，完成当前水域计划";
  const recommendedDepthBandId = recommendedDepthBand(hotspot.layer);
  const selectedDepthBand = DEPTH_BANDS.find((band) => band.id === selectedDepthBandId) ?? DEPTH_BANDS[1];
  const controlTechnique = isW5Candidate
    ? activeRoute.id === "open-lure" ? "三小一大" : activeRoute.id === "cover-attack" ? "短抽慢收" : "缓收停顿"
    : player?.activeStrategy === "猛攻" ? "短抽慢收" : player?.activeStrategy === "跑刀" ? "匀收快搜" : "三小一大";
  const castIsLive = phase === "waiting" || phase === "presenting";
  const castPlanIsFrozen = isCastPlanFrozen(phase);
  const targetDepth = castPlanIsFrozen && frozenCastPlan ? frozenCastPlan.targetDepth : selectedDepthBand.label;
  const displayedControlTechnique = castPlanIsFrozen && frozenCastPlan ? frozenCastPlan.controlTechnique : controlTechnique;
  const automaticCoverage = phase === "waiting" ? 54 : w5Presentation.coverage;
  const castCoverage = manualControl
    ? manualPresentation.coverage
    : Math.max(automaticCoverage, manualPresentation.coverage);
  const lureTravel = Math.max(0.08, 1 - castCoverage / 100);
  const lurePosition = {
    x: 50 + (hotspot.x - 50) * lureTravel,
    y: 92 + (hotspot.y - 92) * lureTravel
  };
  const estimatedDepth = phase === "planning"
    ? "尚未入水"
    : hotspot.layer === "surface"
      ? `${(0.7 + castCoverage * 0.006).toFixed(1)} 米`
      : hotspot.layer === "mid"
        ? `${(2.2 + castCoverage * 0.015).toFixed(1)} 米`
        : hotspot.layer === "bottom" ? `${(4.1 + castCoverage * 0.022).toFixed(1)} 米` : `${(1.4 + castCoverage * 0.018).toFixed(1)} 米`;

  useEffect(() => {
    for (const timer of presentationTimersRef.current) window.clearTimeout(timer);
    presentationTimersRef.current = [];
    setW5Presentation({
      stage: "idle",
      coverage: 0,
      signal: "尚未开始覆盖",
      evidence: "",
      nextAction: "按当前路线试投",
      adjustedMainVariable: false,
      strikeWindowMs: W5_STRIKE_WINDOW_MS,
      strikeWindowRemainingMs: 0
    });
    biteStartedAtRef.current = null;
    setHookedFish(null);
    setPhase("planning");
    setManualControl(false);
    setSelectedDepthBandId(recommendedDepthBandId);
    setFrozenCastPlan(null);
    setManualPresentation(beginManualPresentation(0));
    setFishEvidenceOpen(false);
  }, [activeRoute.id, hotspot.id, recommendedDepthBandId, venue]);
  const venueState = player ? { ...player, currentWeather: venueProfile.weather } : null;
  useEffect(() => {
    if (!player || !data) return;
    window.render_game_to_text = () => JSON.stringify({
      mode: "adventure",
      screen: primaryPage === "water" ? "water-map" : primaryPage,
      layout: { viewportWidth: window.innerWidth, scrollWidth: document.documentElement.scrollWidth },
      journeyStage,
      mapMode,
      overlays: { cover: showCover, points: showPoints, hotspots: showHotspots },
      venue: venueProfile.name,
      venueId: venue,
      weightSegment: player.activeSpot,
      contentMode: venueProfile.contentMode ?? "foundation",
      ecologyPhase: venueProfile.ecologyPhase ?? "stable",
      route: isW5Candidate ? activeRoute.label : player.activeStrategy,
      lurePresentation: isW5Candidate ? activeRoute.presentation : null,
      primaryPage,
      resources: { gold: player.gold, tickets: player.tickets, stamina: player.stamina },
      activeRouteSession: player.activeRouteSession ?? null,
      latestSessionConfigSnapshot: player.sessionEvidence.find((record) => record.runtimeConfigSnapshot)?.runtimeConfigSnapshot
        ?? player.activeRouteSession?.runtimeConfigSnapshot
        ?? null,
      v7RuntimeConsumerView: (() => {
        const view = getV7RuntimeView(player);
        return { appliedSource: view.appliedSource, configRevision: view.configRevision, artifactId: view.artifactId, valuesLoaded: Boolean(view.values), integrityIssue: view.integrityIssue };
      })(),
      w5LureInventory: player.w5LureInventory,
      w5LureTeachingProtectionUsed: player.w5LureTeachingProtectionUsed,
      currentGoal,
      resume: resumeDecision,
      tacklePurchase: purchaseCandidate ? {
        candidate: purchaseCandidate.id,
        budget: getTackleBudgetSnapshot(data, player, purchaseCandidate)
      } : null,
      tackleReceipt,
      settlement: settlement ? {
        kind: settlement.kind,
        title: settlement.title,
        primaryCause: settlement.primaryCause ?? null,
        primaryContribution: settlement.primaryContribution,
        nextAction: settlement.operationAdvice,
        lureLossCost: settlement.recovery
          ? player.sessionEvidence.find((record) => record.id === settlement.recovery?.sourceEvidenceId)?.lureLossCost ?? 0
          : 0,
        recovery: settlement.recovery ?? null
      } : null,
      creelSale: creelSaleOpen && creelSaleSummary ? {
        saleableCount: creelSaleSummary.saleable.length,
        protectedCount: creelSaleSummary.protected.length,
        loopGold: creelSaleSummary.totalGold
      } : null,
      dailyOrders: player.marketTasks.map((task) => {
        const eligibility = getMarketOrderEligibility(player, task);
        const reachability = getMarketOrderReachability(data, player, task);
        return {
          id: task.id,
          kind: task.kind ?? "inventory",
          optional: task.optional ?? false,
          abandoned: task.abandoned ?? false,
          requiredRouteId: task.requiredRouteId ?? null,
          fishName: task.fishName,
          needed: task.needed,
          label: task.completed ? "已交付" : eligibility.label,
          requirement: eligibility.reason,
          reachability,
          incrementRate: eligibility.incrementRate,
          requiredBehavior: task.requiredBehavior ?? null,
          ledger: task.ledger ?? null
        };
      }),
      selectedOrder: selectedOrder && selectedOrderEligibility ? {
        id: selectedOrder.id,
        eligible: selectedOrderEligibility.eligible,
        loopGold: selectedOrderEligibility.loopGold,
        dailyGold: selectedOrderEligibility.dailyGold,
        activityPoints: selectedOrderEligibility.activityPoints,
        blockedCount: selectedOrderEligibility.blockedCount
      } : null,
      orderReplacementReceipt,
      dailyReplacement: {
        usedDay: player.marketReplacementDay ?? null,
        usedToday: player.marketReplacementDay === player.currentDay
      },
      creel: primaryPage === "creel" ? {
        count: player.creel.length,
        loopValue: player.creel.reduce((sum, fish) => sum + fish.price, 0),
        fish: player.creel.map((fish) => ({
          id: fish.id,
          species: fish.speciesName,
          weightKg: fish.weightKg,
          quality: fish.displayQuality,
          loopPrice: fish.price,
          protection: getFishProtectionReasons(player, fish),
          protectionReleased: fish.protectionReleased ?? false,
          contentRole: fish.captureContext?.contentRole ?? null,
          behaviorProofs: fish.captureContext?.behaviorProofs ?? [],
          evidenceRecordId: fish.captureContext?.evidenceRecordId ?? null
        }))
      } : { count: player.creel.length },
      careerEvidence: primaryPage === "career" ? player.sessionEvidence.slice(0, 4).map((record) => ({
        id: record.id,
        outcome: record.outcome,
        location: `${record.venueName} · ${record.pointName}`,
        route: record.routeLabel,
        contentRole: record.contentRole ?? null,
        behaviorProofs: record.behaviorProofs ?? [],
        sessionNetLoop: record.sessionNetLoop ?? null,
        oneTimeRewardGold: record.oneTimeRewardGold ?? null,
        primary: record.primaryContribution,
        nextAction: record.nextAction
      })) : null,
      secondVenueProof: primaryPage === "career" ? getSecondVenueProofStatus(player) : null,
      initialLoopAudit: primaryPage === "career" || primaryPage === "camp" ? getInitialLoopAuditStatus(data, player) : null,
      initialLoopActions: primaryPage === "camp" ? getInitialLoopActionOptions(data, player) : null,
      initialLoopActionReceipts: player.initialLoopActionReceipts,
      initialLoopAdjudications: player.initialLoopAdjudications,
      v7ContentAudit: primaryPage === "career" ? getV7ContentAuditStatus(data, player) : null,
      v7FormalContentSources: primaryPage === "career" ? getV7FormalContentSourceAudit(data) : null,
      v7FormalContentDecisions: primaryPage === "career" ? (() => {
        const status = getV7FormalContentAdjudicationStatus(player.v7FormalContentAdjudications);
        return {
          stage: status.stage,
          validationStatus: status.validationStatus,
          manifestVersion: status.manifestVersion,
          manifestFingerprint: status.manifestFingerprint,
          candidateBindingsRemain: status.candidateBindingsRemain,
          counts: status.counts,
          summary: status.summary,
          decisions: status.decisions.map((decision) => ({
            kind: decision.kind,
            label: decision.label,
            state: decision.state,
            conflictIds: decision.conflictIds,
            affectedFieldIds: decision.affectedFieldIds,
            latestResult: decision.latestResult ? {
              resultId: decision.latestResult.resultId,
              authorityName: decision.latestResult.authorityName,
              verdict: decision.latestResult.verdict,
              approvalRef: decision.latestResult.approvalRef,
              effectiveVersion: decision.latestResult.effectiveVersion
            } : null,
            issue: decision.issue
          }))
        };
      })() : null,
      v7FormalCalibrationSelection: primaryPage === "career" ? (() => {
        const status = getV7FormalCalibrationSelectionAudit(data, player);
        return {
          stage: status.stage,
          selectionState: status.selectionState,
          validationStatus: status.validationStatus,
          eligibleCandidateFields: status.eligibleCandidateFields,
          selectedFields: status.selectedFields,
          manifestCandidateBindingsRemain: status.manifestCandidateBindingsRemain,
          decisionBindingsReady: status.decisionContext.ready,
          latestSelection: status.latestSelection ? {
            selectionId: status.latestSelection.selectionId,
            authorityName: status.latestSelection.authorityName,
            calibrationVersion: status.latestSelection.calibrationVersion,
            fieldCount: status.latestSelection.fieldSelections.length,
            standardSessionCount: status.latestSelection.evidenceSnapshot.standardSessionEvidenceIds.length
          } : null,
          issue: status.issue,
          summary: status.summary
        };
      })() : null,
      v7FormalCalibrationEvidence: primaryPage === "career" ? (() => {
        const status = getV7FormalCalibrationEvidenceAudit(data, player);
        return {
          stage: status.stage,
          validationStatus: status.validationStatus,
          selectedFields: status.selectedFields.length,
          evidencedFields: status.evidencedFields.length,
          reviewedFields: status.independentlyReviewedFields.length,
          latestReviewVerdict: status.latestReview?.verdict ?? null,
          issue: status.issue,
          summary: status.summary
        };
      })() : null,
      v7FormalConfigRelease: primaryPage === "career" ? (() => {
        const status = getV7FormalConfigReleaseAudit(data, player);
        return {
          stage: status.stage,
          activationStatus: status.activationStatus,
          validationStatus: status.validationStatus,
          formalReadyPackages: status.formalReadyPackages,
          formalRequiredPackages: status.formalRequiredPackages,
          selectedFields: status.selectedFields.length,
          releasableFields: status.releasableFields.length,
          releasedFields: status.releasedFields.length,
          latestRelease: status.latestRelease ? {
            releaseId: status.latestRelease.releaseId,
            releaseVersion: status.latestRelease.releaseVersion,
            effectiveVersion: status.latestRelease.effectiveVersion,
            fieldCount: status.latestRelease.fieldBindings.length,
            rolloutStages: status.latestRelease.rolloutPlan.stages.length
          } : null,
          issue: status.issue,
          summary: status.summary
        };
      })() : null,
      v7FormalDeployment: primaryPage === "career" ? (() => {
        const status = getV7FormalDeploymentAudit(data, player);
        return {
          stage: status.stage,
          activationStatus: status.activationStatus,
          validationStatus: status.validationStatus,
          completedStages: status.completedStages,
          totalStages: status.totalStages,
          activeAudiencePercent: status.activeAudiencePercent,
          activeFields: status.activeFields.length,
          triggeredStopConditionIds: status.triggeredStopConditionIds,
          latestReceipt: status.latestReceipt ? {
            receiptId: status.latestReceipt.receiptId,
            rolloutStageId: status.latestReceipt.rolloutStageId,
            audiencePercent: status.latestReceipt.audiencePercent,
            outcome: status.latestReceipt.outcome,
            deploymentRevision: status.latestReceipt.deploymentRevision
          } : null,
          issue: status.issue,
          summary: status.summary
        };
      })() : null,
      v7FormalRuntimeConfig: primaryPage === "career" ? (() => {
        const status = getV7FormalRuntimeConfigAudit(data, player);
        return {
          stage: status.stage,
          readAuthorization: status.readAuthorization,
          audienceState: status.audienceState,
          activeAudiencePercent: status.activeAudiencePercent,
          configSource: status.provenance.source,
          configRevision: status.provenance.configRevision,
          configArtifactRef: status.provenance.configArtifactRef,
          releaseId: status.provenance.releaseId,
          deploymentReceiptId: status.provenance.deploymentReceiptId,
          audienceAssignmentId: status.provenance.audienceAssignmentId,
          activeFieldRevisions: status.provenance.fieldRevisions.length,
          issue: status.issue,
          summary: status.summary
        };
      })() : null,
      v7FormalRuntimeMaterialization: primaryPage === "career" ? (() => {
        const status = getV7FormalRuntimeMaterializationAudit(data, player);
        return {
          stage: status.stage,
          requestedSource: status.requestedSource,
          appliedSource: status.appliedSource,
          artifactId: status.artifact?.artifactId ?? null,
          artifactFingerprint: status.artifactFingerprint,
          materializedFieldCount: status.values ? 6 : 0,
          issue: status.issue,
          summary: status.summary
        };
      })() : null,
      v7RuntimeTelemetry: primaryPage === "career" ? (() => {
        const status = getV7RuntimeTelemetryAggregateStatus(player);
        const outbox = getV7RuntimeTelemetryOutboxStatus(player, V7_RUNTIME_TELEMETRY_ENDPOINT);
        return {
          stage: status.stage,
          clientObservationPackages: status.packageCount,
          uploadAttempts: player.v7RuntimeTelemetryUploadAttempts.length,
          dispatchedPackages: new Set(player.v7RuntimeTelemetryUploadAttempts.filter((record) => record.outcome === "dispatched").map((record) => record.packageId)).size,
          trustedPersistedPackages: status.persistedPackageCount,
          ingestReceipts: player.v7RuntimeTelemetryIngestReceipts.length,
          outbox: {
            stage: outbox.stage,
            endpointHost: outbox.endpointHost,
            pendingPackages: outbox.pendingPackageCount,
            duePackages: outbox.duePackageIds.length,
            rejectedPackages: outbox.rejectedPackageCount,
            exhaustedPackages: outbox.exhaustedPackageCount,
            nextAttemptAt: outbox.nextAttemptAt,
            summary: outbox.summary
          },
          trustedSync: {
            aggregateResults: player.v7RuntimeTelemetryAggregateResults.length,
            deploymentReceipts: player.v7FormalDeploymentReceipts.length,
            issue: telemetrySyncIssue
          },
          trustedStopConditionCoverage: status.coveredStopConditionCount,
          verdict: status.latestResult?.verdict ?? null,
          resultId: status.latestResult?.resultId ?? null,
          issue: status.issue,
          summary: status.summary
        };
      })() : null,
      v7PlayerStudy: primaryPage === "career" ? {
        eligibility: getV7PlayerStudyEligibility(data, player),
        independentStudy: (() => {
          const status = getV7IndependentStudyStatus(player);
          return {
            stage: status.stage,
            triggeredStopConditionIds: status.triggeredStopConditionIds,
            summary: status.summary,
            latestResult: status.latestResult ? {
              resultId: status.latestResult.resultId,
              authorityName: status.latestResult.authorityName,
              preregistrationId: status.latestResult.preregistrationId,
              verdict: status.latestResult.verdict,
              sampleCount: status.latestResult.metrics.sampleCount,
              packageFingerprints: status.latestResult.bindings.map((binding) => binding.packageFingerprint),
              resultSummary: status.latestResult.resultSummary
            } : null
          };
        })(),
        submissions: player.v7PlayerStudySubmissions.map((record) => ({
          id: record.id,
          version: record.version,
          status: record.status,
          participantCode: record.participantCode,
          standardSessionCount: record.snapshot.standardSessions.length,
          riskFlags: record.selfReportedRiskFlags,
          validationStatus: record.snapshot.audit.validationStatus,
          packageFingerprint: record.packageFingerprint
        }))
      } : null,
      sessionCostAdjustments: primaryPage === "career" ? player.sessionCostAdjustments : null,
      proofReviews: primaryPage === "career" ? player.proofReviews : null,
      proofSubmissions: primaryPage === "career" ? player.proofSubmissions : null,
      recoveryDecisions: player.recoveryDecisions,
      migrationComparisons: primaryPage === "career" ? player.migrationComparisons.map((comparison) => ({
        id: comparison.id,
        baselineEvidenceId: comparison.baselineEvidenceId,
        resultEvidenceId: comparison.resultEvidenceId,
        mainVariable: comparison.mainVariable,
        target: comparison.target,
        oldHypothesis: comparison.oldHypothesis,
        adjustment: comparison.adjustment,
        resultInterpretation: comparison.resultInterpretation,
        createdAt: comparison.createdAt
      })) : null,
      routeReflections: primaryPage === "career" ? player.routeReflections.map((reflection) => ({
        routeId: reflection.routeId,
        benefit: reflection.benefit,
        risk: reflection.risk,
        suitableTarget: reflection.suitableTarget,
        nextDirection: reflection.nextDirection,
        createdAt: reflection.createdAt
      })) : null,
      hotspot: hotspot.name,
      spotEvidence: hotspot.evidence ?? null,
      spotRisk: hotspot.risk ?? null,
      weather: venueProfile.weather,
      liveCatches: LIVE_CATCHES[venue].map((record) => ({
        species: record.species,
        weight: record.weight,
        broadcastTier: record.broadcastTier ?? "none"
      })),
      phase,
      fishEvidenceOpen,
      castPlan: journeyStage === "spot" ? {
        targetDepth,
        selectedDepthBandId,
        controlTechnique: displayedControlTechnique,
        path: "当前落点直线回收",
        currentDrift: "轻微",
        autoControl: manualControl ? "manual" : "auto",
        coverage: castCoverage,
        frozen: frozenCastPlan,
        manualInput: manualControl ? {
          retrieveGear: manualPresentation.retrieveGear,
          reelActions: manualPresentation.reelActions,
          lastInput: manualPresentation.lastInput
        } : null
      } : null,
      w5Presentation: isW5Candidate ? w5Presentation : null
    });
    return () => { delete window.render_game_to_text; };
  }, [activeRoute.label, castCoverage, creelSaleOpen, creelSaleSummary, currentGoal, data, displayedControlTechnique, fishEvidenceOpen, frozenCastPlan, hotspot, isW5Candidate, journeyStage, manualControl, manualPresentation.lastInput, manualPresentation.reelActions, manualPresentation.retrieveGear, mapMode, orderReplacementReceipt, phase, player, primaryPage, purchaseCandidate, resumeDecision, selectedDepthBandId, selectedOrder, selectedOrderEligibility, settlement, showCover, showHotspots, showPoints, tackleReceipt, targetDepth, venue, venueProfile, w5Presentation]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!player || !data) return;
      if (settlement) {
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault();
          closeSettlementTo("water");
        }
        return;
      }
      if (creelSaleOpen) {
        if (event.key === "Escape") {
          event.preventDefault();
          setCreelSaleOpen(false);
        } else if (event.key === "Enter" && (creelSaleSummary?.saleable.length ?? 0) > 0) {
          event.preventDefault();
          confirmCreelSale();
        }
        return;
      }
      if (event.key === "Escape") {
        if (fishEvidenceOpen) {
          event.preventDefault();
          setFishEvidenceOpen(false);
          return;
        }
        if (phase === "presenting" || phase === "refused") {
          event.preventDefault();
          retrieveW5Presentation();
          return;
        }
        if (fishBookOpen) setFishBookOpen(false);
        else if (journeyStage === "spot" && !castPlanIsFrozen) setJourneyStage("browse");
      }
      if (
        journeyStage === "browse" &&
        event.key === "Enter" &&
        event.target instanceof HTMLElement &&
        event.target.closest(".venue-row")
      ) {
        event.preventDefault();
        enterVenue();
        return;
      }
      if (journeyStage !== "spot") return;
      if (isCastPlanNavigationLocked(event.key, isW5Candidate, phase)) {
        event.preventDefault();
        return;
      }
      if (isW5Candidate && event.key.toLowerCase() === "a") {
        event.preventDefault();
        const routeIndex = W5_ROUTES.findIndex((route) => route.id === activeRoute.id);
        chooseRoute(W5_ROUTES[(routeIndex + 1) % W5_ROUTES.length]);
      } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        chooseHotspot((hotspotIndex + 1) % venueHotspots.length);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        chooseHotspot((hotspotIndex + venueHotspots.length - 1) % venueHotspots.length);
      } else if (event.key === "Enter") {
        event.preventDefault();
        if (phase === "planning") beginCast();
        else if (phase === "hooked") enterFight();
        else if (phase === "refused") adjustW5Presentation();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  if (loadError) return <main className="water-loading"><h1>钓场暂时无法进入</h1><p>{loadError}</p></main>;
  if (!data || !player) return <main className="water-loading"><Waves size={28} /><h1>正在展开水域地图</h1></main>;

  const env = getEnvironmentSummary(data, venueState ?? player);
  const activeTackle = getActiveTackle(data, player);
  const consumption = getConsumption(data, player.activeSpot, player.activeStrategy);
  const venueAccessible = venueProfile.requiredLevel <= player.level;

  function updatePlayer(updater: (current: PlayerState) => PlayerState) {
    setPlayer((current) => current ? updater(current) : current);
  }

  function updateActivePlan(patch: Parameters<typeof updateVenuePlan>[2]) {
    updatePlayer((state) => updateVenuePlan(state, venue, {
      ecologyRevision: venueProfile.ecologyRevision,
      ecologyPhase: currentEcologyPhase,
      evidenceSummary: venueProfile.evidenceSummary ?? venueProfile.advice,
      nextAction: `前往${hotspot.name}，按${isW5Candidate ? activeRoute.label : state.activeStrategy}继续验证`,
      ...patch
    }));
  }

  function chooseHotspot(index: number) {
    const point = venueHotspots[index];
    if (point) updateActivePlan({ pointId: point.id });
  }

  function chooseRoute(route: RouteProfile) {
    updatePlayer((state) => startRuntimeBoundRouteSession(data!, updateVenuePlan(selectStrategy(data!, state, route.strategy), venue, {
      strategy: route.strategy,
      routeId: route.id,
      ecologyRevision: venueProfile.ecologyRevision,
      ecologyPhase: currentEcologyPhase,
      evidenceSummary: venueProfile.evidenceSummary ?? venueProfile.advice,
      nextAction: `在${hotspot.name}验证${route.label}`
    }), venue, route.id));
  }

  function changePrimaryPage(nextPage: PrimaryPage) {
    if (castPlanIsFrozen) {
      setNotice("本竿方案已冻结；请先完成、收回或暂停本竿。");
      return;
    }
    setPrimaryPage(nextPage);
    setContextPanel(null);
    setNotice(null);
    if (nextPage === "tackle") setSelectedTackleId(player?.activeTackle ?? null);
    if (nextPage === "water") setJourneyStage("browse");
  }

  function changeVenue(nextVenue: number) {
    const nextProfile = VENUES[nextVenue - 1];
    clearPendingCastTimers();
    setVenue(nextVenue);
    setJourneyStage("browse");
    setPhase("planning");
    setHookedFish(null);
    setNotice(null);
    setPlayer((current) => {
      if (!current) return current;
      let next = activateVenuePlan(current, nextVenue, nextProfile.weather);
      const nextHotspots = hotspotsForVenue(nextVenue);
      if (!nextHotspots.some((point) => point.id === getVenuePlan(next, nextVenue).pointId)) {
        next = updateVenuePlan(next, nextVenue, { pointId: nextHotspots[0].id });
      }
      return next;
    });
  }

  function clearPendingCastTimers() {
    if (waitingTimerRef.current !== null) window.clearTimeout(waitingTimerRef.current);
    waitingTimerRef.current = null;
    clearPresentationTimers();
  }

  function enterVenue() {
    if (!player || !data || !venueAccessible) {
      setNotice(`需要 Lv.${venueProfile.requiredLevel} 才能进入 ${venueProfile.name}`);
      return;
    }
    let next = player;
    const outingPassActive = player.outingPassDay === player.currentDay;
    if (venue > 1 && !outingPassActive) {
      const entry = payVenueEntry(next, venue, venueProfile.name);
      next = entry.state;
      if (!entry.paid) {
        setPlayer(next);
        setNotice("门票不足，无法进入当前钓场");
        return;
      }
      next = { ...next, outingPassDay: next.currentDay };
      next = addActivity(next, 4, `进入 ${venueProfile.name}`);
    }
    setJourneyStage("spot");
    next = updateVenuePlan(next, venue, { overlays: { ...getVenuePlan(next, venue).overlays, points: true } });
    next = updateVenuePlan(next, venue, {
      ecologyRevision: venueProfile.ecologyRevision,
      ecologyPhase: currentEcologyPhase,
      evidenceSummary: venueProfile.evidenceSummary ?? venueProfile.advice,
      nextAction: `在${hotspot.name}执行${isW5Candidate ? activeRoute.label : next.activeStrategy}计划`
    });
    next = startRuntimeBoundRouteSession(data, next, venue, getVenuePlan(next, venue).routeId, true);
    setPlayer(next);
    setNotice(null);
  }

  function beginCast() {
    if (!player || !data || !venueAccessible || phase !== "planning") return;
    if (isW5Candidate && activeRoute.lureId && player.w5LureInventory[activeRoute.lureId].quantity <= 0) {
      setNotice("当前路线拟饵已用尽；可在钓具页补给低成本运行候选，或切换熟悉鱼路线恢复。");
      return;
    }
    const plan = freezeCastPlan({
      pointId: hotspot.id,
      pointName: hotspot.name,
      targetDepthBandId: selectedDepthBand.id,
      targetDepth: selectedDepthBand.label,
      controlTechnique,
      routeId: activePlan?.routeId ?? "familiar"
    });
    setFrozenCastPlan(plan);
    setManualControl(false);
    setManualPresentation(restoreAutomatedPresentation(beginManualPresentation(0)));
    setFishEvidenceOpen(false);
    const sessionState = startRuntimeBoundRouteSession(data, player, venue, activePlan?.routeId ?? "familiar");
    const hooked = hookFish(data, sessionState, {
      waterLayer: hotspot.layer,
      qualityBonus: hotspot.qualityBonus,
      pointName: hotspot.name,
      concealIdentity: isW5Candidate
    });
    setPlayer(hooked.state);
    if (!hooked.result) return;
    setHookedFish(hooked.result.fish);

    if (isW5Candidate) {
      const adjustedMainVariable = w5Presentation.adjustedMainVariable;
      clearPresentationTimers();
      setPhase("presenting");
      setW5Presentation((current) => ({
        ...current,
        stage: "covering",
        coverage: 18,
        signal: `${activeRoute.presentation.lure}进入${activeRoute.presentation.workLayer}`,
        evidence: "",
        nextAction: `沿${activeRoute.presentation.path}继续覆盖`
      }));
      schedulePresentation(450, () => setW5Presentation((current) => ({
        ...current,
        stage: "following",
        coverage: 46,
        signal: "尾波贴近拟饵，出现跟随；身份尚未揭示",
        nextAction: `保持${activeRoute.presentation.retrieve}`
      })));
      schedulePresentation(950, () => setW5Presentation((current) => ({
        ...current,
        stage: "trial",
        coverage: 74,
        signal: "轻触与试探出现，尚未形成有效咬口",
        nextAction: `执行${activeRoute.presentation.pause}`
      })));
      schedulePresentation(1550, () => resolvePresentationOutcome(adjustedMainVariable));
      return;
    }

    setPhase("waiting");
    waitingTimerRef.current = window.setTimeout(() => {
      setPhase("hooked");
      setPlayer((current) => current ? addActivity(current, 6, `${hotspot.name}中鱼`) : current);
    }, 1350);
  }

  function clearPresentationTimers() {
    for (const timer of presentationTimersRef.current) window.clearTimeout(timer);
    presentationTimersRef.current = [];
  }

  function schedulePresentation(delay: number, callback: () => void) {
    presentationTimersRef.current.push(window.setTimeout(callback, delay));
  }

  function resolvePresentationOutcome(adjustedMainVariable: boolean) {
    const decision = resolveW5Presentation(activeRoute.id, hotspot.id, adjustedMainVariable);
    if (decision.resolution === "refused") {
      setHookedFish(null);
      setPhase("refused");
      setW5Presentation((current) => ({ ...current, stage: "refused", coverage: 100, signal: decision.signal, evidence: decision.evidence, nextAction: decision.nextAction }));
      updatePlayer((state) => addLog(updateVenuePlan(state, venue, {
        evidenceSummary: decision.evidence,
        nextAction: decision.nextAction
      }), `${hotspot.name}呈现样本：${decision.signal}`, "system"));
      return;
    }
    setPhase("hooked");
    biteStartedAtRef.current = performance.now();
    setW5Presentation((current) => ({ ...current, stage: "effective-bite", coverage: 92, signal: decision.signal, evidence: decision.evidence, nextAction: decision.nextAction, strikeWindowRemainingMs: W5_STRIKE_WINDOW_MS }));
    setPlayer((current) => current ? addActivity(current, 6, `${hotspot.name}形成有效咬口`) : current);
    for (let elapsed = 200; elapsed < W5_STRIKE_WINDOW_MS; elapsed += 200) {
      schedulePresentation(elapsed, () => setW5Presentation((current) => ({ ...current, strikeWindowRemainingMs: Math.max(0, W5_STRIKE_WINDOW_MS - elapsed) })));
    }
    schedulePresentation(W5_STRIKE_WINDOW_MS, () => {
      setPhase((currentPhase) => {
        if (currentPhase !== "hooked") return currentPhase;
        setHookedFish(null);
        setW5Presentation((current) => ({
          ...current,
          stage: "missed",
          coverage: 100,
          signal: "有效咬口窗口结束，未及时刺鱼",
          evidence: "呈现已形成有效咬口，但刺鱼时机没有被执行",
          nextAction: "保持呈现变量，只修正刺鱼时机",
          strikeWindowRemainingMs: 0
        }));
        updatePlayer((state) => addLog(updateVenuePlan(state, venue, {
          evidenceSummary: "呈现已形成有效咬口，但刺鱼时机没有被执行",
          nextAction: "保持呈现变量，只修正刺鱼时机"
        }), `${hotspot.name}错失有效咬口窗口`, "warning"));
        return "refused";
      });
    });
  }

  function retrieveW5Presentation() {
    if (!isW5Candidate || (phase !== "presenting" && phase !== "refused")) return;
    clearPresentationTimers();
    setManualControl(false);
    setManualPresentation((current) => restoreAutomatedPresentation(current));
    biteStartedAtRef.current = null;
    setHookedFish(null);
    setPhase("planning");
    setW5Presentation((current) => ({
      ...current,
      stage: "retrieved",
      coverage: Math.max(current.coverage, 1),
      signal: phase === "presenting" ? "主动收回，本次覆盖未形成完整结论" : current.signal,
      evidence: phase === "presenting" ? "呈现中途收回；只记录覆盖进度，不推断目标身份" : current.evidence,
      nextAction: phase === "presenting" ? "按原变量重新完成一次覆盖" : current.nextAction
    }));
  }

  function adjustW5Presentation() {
    if (!isW5Candidate || phase !== "refused") return;
    clearPresentationTimers();
    biteStartedAtRef.current = null;
    setPhase("planning");
    setW5Presentation((current) => ({
      ...current,
      stage: "idle",
      coverage: 0,
      signal: `已只调整：${activeRoute.presentation.mainVariable}`,
      nextAction: "保持其他呈现参数不变，再完成一次覆盖",
      adjustedMainVariable: true
    }));
    updateActivePlan({ nextAction: `只改${activeRoute.presentation.mainVariable}后，在${hotspot.name}复投` });
  }

  function interveneManually() {
    if (!castIsLive) return;
    if (!manualControl) {
      clearPresentationTimers();
      if (waitingTimerRef.current !== null) window.clearTimeout(waitingTimerRef.current);
      waitingTimerRef.current = null;
      setManualControl(true);
      setManualPresentation(beginManualPresentation(castCoverage));
      setW5Presentation((current) => ({
        ...current,
        signal: "人工接管中 · 左键收线，滚轮调整收线档",
        nextAction: "输入会继承当前覆盖进度；可随时恢复自动方案"
      }));
      setNotice("已人工接管：左键收线，滚轮调整收线档；冻结方案与当前覆盖进度保持不变。");
      return;
    }
    resumeAutomatedPlan();
  }

  function resumeAutomatedPlan() {
    if (!castIsLive || !manualControl) return;
    const resumed = restoreAutomatedPresentation(manualPresentation);
    setManualPresentation(resumed);
    setManualControl(false);
    setW5Presentation((current) => ({
      ...current,
      coverage: Math.max(current.coverage, resumed.coverage),
      signal: "已恢复冻结的自动方案",
      nextAction: `从覆盖 ${resumed.coverage}% 继续，不重置落点与目标深度`
    }));
    if (isW5Candidate) {
      const adjustedMainVariable = w5Presentation.adjustedMainVariable;
      schedulePresentation(450, () => setW5Presentation((current) => ({
        ...current,
        stage: "trial",
        coverage: Math.min(88, Math.max(current.coverage + 12, resumed.coverage)),
        signal: "自动方案已从人工接管点继续",
        nextAction: `按${activeRoute.presentation.pause}完成本次覆盖`
      })));
      schedulePresentation(1050, () => resolvePresentationOutcome(adjustedMainVariable));
    } else {
      waitingTimerRef.current = window.setTimeout(() => {
        setPhase("hooked");
        setPlayer((current) => current ? addActivity(current, 6, `${hotspot.name}中鱼`) : current);
      }, 900);
    }
    setNotice(`已恢复自动方案：从覆盖 ${resumed.coverage}% 继续，本竿冻结方案未改变。`);
  }

  function handleManualReel() {
    if (!manualControl || !castIsLive) return;
    setManualPresentation((current) => {
      const next = applyManualReel(current);
      setW5Presentation((presentation) => ({
        ...presentation,
        coverage: Math.max(presentation.coverage, next.coverage),
        signal: `人工收线 · ${next.retrieveGear} 档`,
        nextAction: `覆盖推进至 ${next.coverage}%`
      }));
      return next;
    });
  }

  function handleManualWheel(deltaY: number) {
    if (!manualControl || !castIsLive) return;
    setManualPresentation((current) => {
      const next = adjustManualRetrieveGear(current, deltaY);
      setW5Presentation((presentation) => ({
        ...presentation,
        signal: `人工接管中 · 收线 ${next.retrieveGear} 档`,
        nextAction: "左键收线；恢复自动方案时从当前覆盖继续"
      }));
      return next;
    });
  }

  function pauseAndReviewPlan() {
    if (!castIsLive) return;
    if (isW5Candidate) retrieveW5Presentation();
    else {
      if (waitingTimerRef.current !== null) window.clearTimeout(waitingTimerRef.current);
      waitingTimerRef.current = null;
      setHookedFish(null);
      setPhase("planning");
    }
    setManualControl(false);
    setManualPresentation((current) => restoreAutomatedPresentation(current));
    setNotice("已暂停本竿并返回方案；当前落点保持不变。");
  }

  function enterFight() {
    if (!hookedFish || !player) return;
    clearPresentationTimers();
    const castIdentity = resolveCastPlanIdentity(frozenCastPlan, {
      pointId: hotspot.id,
      pointName: hotspot.name,
      routeId: activePlan?.routeId ?? activeRoute.id
    });
    const frozenHotspot = venueHotspots.find((point) => point.id === castIdentity.pointId) ?? hotspot;
    const frozenRoute = W5_ROUTES.find((route) => route.id === castIdentity.routeId) ?? activeRoute;
    const strikeTimingMs = isW5Candidate && biteStartedAtRef.current !== null
      ? Math.max(0, Math.round(performance.now() - biteStartedAtRef.current))
      : undefined;
    const strikeQuality = strikeTimingMs === undefined ? undefined : resolveW5StrikeFeedback(strikeTimingMs).quality;
    saveState(player);
    savePendingFight({
      fish: hookedFish,
      sessionId: player.activeRouteSession?.id,
      sessionStartedAt: player.activeRouteSession?.startedAt,
      runtimeConfigSnapshot: player.activeRouteSession?.runtimeConfigSnapshot,
      runtimeView: getV7RuntimeView(player),
      venue,
      venueName: venueProfile.name,
      pointName: castIdentity.pointName,
      pointId: castIdentity.pointId,
      routeId: castIdentity.routeId,
      routeLabel: isW5Candidate ? frozenRoute.label : player.activeStrategy,
      lureId: isW5Candidate ? frozenRoute.lureId : undefined,
      ecologyRevision: activePlan?.ecologyRevision ?? venueProfile.ecologyRevision,
      ecologyPhase: activePlan?.ecologyPhase ?? currentEcologyPhase,
      tackleId: player.activeTackle,
      riskProfile: fightRiskProfile(venueProfile, frozenHotspot, frozenRoute),
      strikeQuality,
      strikeTimingMs,
      createdAt: Date.now()
    });
    window.location.hash = "#fight-lab";
  }

  function handleResumeAction() {
    if (resumeDecision?.action === "recover") {
      setPrimaryPage("camp");
      setJourneyStage("browse");
      return;
    }
    setPrimaryPage("water");
    enterVenue();
  }

  function handleInitialLoopAction(direction: InitialLoopDirection) {
    if (!data || !player) return;
    const option = getInitialLoopActionOptions(data, player).find((candidate) => candidate.direction === direction);
    if (!option) {
      setNotice("当前方向动作已经变化，请回营地重新确认。");
      return;
    }
    const targetProfile = option.targetVenueId ? VENUES[option.targetVenueId - 1] : null;
    setPlayer(executeInitialLoopAction(data, player, direction, targetProfile?.weather ?? player.currentWeather));
    setContextPanel(null);
    setSettlement(null);
    setHookedFish(null);
    setPhase("planning");
    if (option.destination === "career") {
      setPrimaryPage("career");
      setNotice(null);
      return;
    }
    if (option.targetVenueId) setVenue(option.targetVenueId);
    setPrimaryPage("water");
    setJourneyStage("browse");
    setNotice("计划已预选；请先复核场况，再显式进入钓场。");
  }

  function returnToSavedPlan() {
    setPrimaryPage("water");
    setJourneyStage("spot");
    setContextPanel(null);
    setNotice(null);
  }

  function confirmTacklePurchase() {
    if (!purchaseCandidate || !player || !data) return;
    const budget = getTackleBudgetSnapshot(data, player, purchaseCandidate);
    if (budget.remainingGold < 0) return;
    const route = W5_ROUTES.find((item) => item.strategy === purchaseCandidate.strategy) ?? W5_ROUTES[0];
    const wasOwned = Boolean(player.ownedTackle[purchaseCandidate.id]);
    const next = updateVenuePlan(buyTackle(data, player, purchaseCandidate.id), venue, {
      strategy: purchaseCandidate.strategy,
      routeId: route.id,
      ecologyRevision: venueProfile.ecologyRevision,
      ecologyPhase: currentEcologyPhase,
      evidenceSummary: activePlan?.evidenceSummary ?? venueProfile.evidenceSummary ?? venueProfile.advice,
      nextAction: `返回${hotspot.name}，验证${tackleSolution(purchaseCandidate.strategy).improvement}`
    });
    setPlayer(recordTacklePlanReturn(next, {
      tackleId: purchaseCandidate.id,
      tackleName: purchaseCandidate.rod,
      purchasedNew: !wasOwned,
      spent: wasOwned ? 0 : budget.purchasePrice,
      remainingGold: budget.remainingGold,
      baselineRecoveryPack: budget.baselineRecoveryPack,
      operatingReserve: budget.operatingReserve,
      venueId: venue,
      pointId: hotspot.id,
      routeId: route.id
    }));
    setTackleReceipt({
      tackleName: purchaseCandidate.rod,
      spent: wasOwned ? 0 : budget.purchasePrice,
      remaining: budget.remainingGold,
      baselineRecoveryPack: budget.baselineRecoveryPack,
      operatingReserve: budget.operatingReserve,
      returnTarget: `${venueProfile.name} · ${hotspot.name}`
    });
    setPurchaseCandidateId(null);
    setSelectedTackleId(purchaseCandidate.id);
    returnToSavedPlan();
  }

  function closeSettlementTo(destination: "water" | "creel" | "tackle" | "browse") {
    setSettlement(null);
    setContextPanel(null);
    if (destination === "browse") {
      setPrimaryPage("water");
      setJourneyStage("browse");
      return;
    }
    setPrimaryPage(destination);
    setJourneyStage("spot");
  }

  function chooseSettlementRecovery(action: RecoveryDecisionAction) {
    if (!player || !settlement?.recovery) return;
    const option = settlement.recovery.options.find((item) => item.action === action);
    if (!option?.available) return;
    let next = recordW5RecoveryDecision(data!, player, settlement.recovery, action);
    const targetProfile = VENUES[option.targetVenueId - 1] ?? VENUES[0];
    next = activateVenuePlan(next, option.targetVenueId, targetProfile.weather);
    setPlayer(next);
    setVenue(option.targetVenueId);
    setSettlement(null);
    setContextPanel(null);
    setPrimaryPage("water");
    setJourneyStage(action === "return-old-venue" ? "browse" : "spot");
    setPhase("planning");
  }

  function confirmCreelSale() {
    if (!data) return;
    updatePlayer((state) => sellAllAvailableFish(data, state));
    setCreelSaleOpen(false);
  }

  function confirmMarketOrder() {
    if (!selectedOrder) return;
    updatePlayer((state) => deliverMarketOrder(state, selectedOrder.id));
    setSelectedOrderId(null);
  }

  function replaceOrder(task: MarketTask) {
    if (!player || !data) return;
    const reachability = getMarketOrderReachability(data, player, task);
    const next = replaceMarketOrder(data, player, task.id);
    const replaced = next.marketTasks.find((item) => item.id === task.id);
    if (replaced && replaced.fishName !== task.fishName) {
      setOrderReplacementReceipt({
        previousFishName: task.fishName,
        nextFishName: replaced.fishName,
        mode: reachability.ecologyChanged ? "ecology-free" : "daily-free",
        revision: replaced.requiredRevision
      });
    }
    setPlayer(next);
  }

  function abandonOrder(task: MarketTask) {
    updatePlayer((state) => abandonExpertOrder(state, task.id));
    if (selectedOrderId === task.id) setSelectedOrderId(null);
  }

  function recordMigrationComparison(input: Parameters<typeof saveMigrationComparison>[1]) {
    updatePlayer((state) => saveMigrationComparison(state, input));
  }

  function recordRouteReflection(input: Parameters<typeof saveRouteReflection>[1]) {
    updatePlayer((state) => saveRouteReflection(state, input));
  }

  return (
    <main className="water-shell">
      <header className="water-topbar">
        <div className="water-brand">
          <img src="/assets/fg-compass.webp" alt="FG Field Journal 罗盘标志" />
          <div><p>FG FIELD JOURNAL</p><h1>{primaryPageLabel(primaryPage)}</h1></div>
        </div>
        {phase === "hooked" ? (
          <div className="bite-session-lock" role="status">
            <Zap size={20} />
            <div><span>有效咬口窗口</span><strong>先完成刺鱼；全局主路径暂时锁定</strong></div>
          </div>
        ) : (
          <>
            <nav className="water-global-nav" aria-label="一级主路径">
              <GlobalNavButton label="营地" icon={<Home size={16} />} active={primaryPage === "camp"} onClick={() => changePrimaryPage("camp")} />
              <GlobalNavButton label="水域" icon={<Map size={16} />} active={primaryPage === "water"} onClick={() => changePrimaryPage("water")} />
              <GlobalNavButton label="钓具" icon={<Wrench size={16} />} active={primaryPage === "tackle"} onClick={() => changePrimaryPage("tackle")} />
              <GlobalNavButton label="鱼护" icon={<Fish size={16} />} active={primaryPage === "creel"} onClick={() => changePrimaryPage("creel")} />
              <GlobalNavButton label="生涯" icon={<BookOpen size={16} />} active={primaryPage === "career"} onClick={() => changePrimaryPage("career")} />
            </nav>
            <div className="water-resources" aria-label="玩家状态">
              <Resource icon={<Coins size={17} />} value={formatNumber(player.gold)} label="当前储备" />
              <Resource icon={<Ticket size={17} />} value={`${player.tickets}`} label="通行资源" />
              <Resource icon={<Fish size={17} />} value={`${player.creel.length} 条`} label="鱼护现有鱼获" />
              <div className="water-day"><span>DAY {player.currentDay}</span><small>2026-07-20</small></div>
            </div>
          </>
        )}
      </header>

      {phase !== "hooked" && (
        <section className="water-context-band" aria-label="当前产品上下文">
          <div className="context-goal"><Target size={15} /><span>当前目标</span><strong>{currentGoal}</strong></div>
          <div className="context-plan"><MapPin size={15} /><span>{venueProfile.name}</span><strong>{hotspot.name} · {isW5Candidate ? activeRoute.label : player.activeStrategy}</strong></div>
          <span className={`context-change ${resumeDecision?.status ?? "new"}`}>{resumeDecision?.changedSince[0] ?? "正在建立计划"}</span>
          <nav aria-label="上下文入口">
            <button type="button" className={contextPanel === "target" ? "active" : ""} onClick={() => setContextPanel(contextPanel === "target" ? null : "target")}><Target size={14} />当前目标</button>
            <button type="button" className={contextPanel === "notes" ? "active" : ""} onClick={() => setContextPanel(contextPanel === "notes" ? null : "notes")}><BookOpen size={14} />探索笔记</button>
            <button type="button" className={contextPanel === "daily" ? "active" : ""} onClick={() => setContextPanel(contextPanel === "daily" ? null : "daily")}><CalendarDays size={14} />每日</button>
            <button type="button" className={contextPanel === "notifications" ? "active" : ""} onClick={() => setContextPanel(contextPanel === "notifications" ? null : "notifications")}><Bell size={14} />通知</button>
          </nav>
        </section>
      )}

      {contextPanel && phase !== "hooked" && (contextPanel === "daily" ? (
        <section className="water-context-drawer daily-orders-panel" aria-label="每日鱼市订单">
          <header><div><strong>每日鱼市订单</strong><span>基础 {Math.min(2, player.marketTasks.filter((task) => !task.optional && task.completed).length)}/2 · 今日活跃 {player.activityPoints}/100</span></div><button type="button" onClick={() => setContextPanel(null)} aria-label="关闭上下文抽屉"><X size={15} /></button></header>
          {orderReplacementReceipt && (
            <div className={`daily-replacement-receipt ${orderReplacementReceipt.mode}`} role="status">
              <ShieldCheck size={17} />
              <div><strong>{orderReplacementReceipt.mode === "ecology-free" ? "环境变化已无损替换" : "今日免费替换已使用"}</strong><span>{orderReplacementReceipt.previousFishName} → {orderReplacementReceipt.nextFishName}{orderReplacementReceipt.revision ? ` · ${orderReplacementReceipt.revision}` : ""}</span></div>
              <button type="button" onClick={() => setOrderReplacementReceipt(null)} aria-label="关闭替换结果"><X size={14} /></button>
            </div>
          )}
          <div className="daily-order-grid">
            {player.marketTasks.filter((task) => !task.optional).map((task) => {
              const eligibility = getMarketOrderEligibility(player, task);
              const reachability = getMarketOrderReachability(data, player, task);
              return (
                <article key={task.id} className={task.completed ? "completed" : eligibility.eligible ? "eligible" : "pending"}>
                  <div><span>{marketTaskKindLabel(task)}</span><b>{task.completed ? "已交付" : eligibility.label}</b></div>
                  <strong>{task.fishName} × {task.needed}</strong>
                  <em className={reachability.reachableNow ? "reachable" : "blocked"}>{reachability.label}</em>
                  <small>{eligibility.reason}</small>
                  <dl><div><dt>当前合格</dt><dd>{eligibility.eligibleFish.length} 条</dd></div><div><dt>DAILY 候选</dt><dd>+{Math.round(eligibility.incrementRate * 100)}%</dd></div></dl>
                  {task.ledger ? <p>LOOP {task.ledger.loopGold} + DAILY {task.ledger.dailyGold} · 活跃 +{task.ledger.activityPoints}</p> : <footer><button type="button" onClick={() => setSelectedOrderId(task.id)}>查看交付</button><button type="button" onClick={() => replaceOrder(task)} disabled={!reachability.ecologyChanged && player.marketReplacementDay === player.currentDay}>{reachability.ecologyChanged ? "无损替换" : "免费替换"}</button></footer>}
                </article>
              );
            })}
          </div>
          {player.marketTasks.filter((task) => task.optional).map((task) => {
            const eligibility = getMarketOrderEligibility(player, task);
            const reachability = getMarketOrderReachability(data, player, task);
            return (
              <section className="daily-expert-section" key={task.id} aria-label="额外专家委托">
                <header><div><strong>额外专家委托</strong><span>可放弃 · 不计入基础 3 选 2</span></div></header>
                <div className="daily-order-grid daily-expert-grid">
                  <article className={task.abandoned ? "abandoned" : task.completed ? "completed" : eligibility.eligible ? "eligible" : "pending"}>
                    <div><span>{marketTaskKindLabel(task)}</span><b>{task.abandoned ? "已放弃" : task.completed ? "已交付" : eligibility.label}</b></div>
                    <strong>{task.fishName} × {task.needed}</strong>
                    <em className={reachability.reachableNow ? "reachable" : "blocked"}>{reachability.label}</em>
                    <small>{eligibility.reason}</small>
                    <dl><div><dt>当前合格</dt><dd>{eligibility.eligibleFish.length} 条</dd></div><div><dt>DAILY 候选</dt><dd>+{Math.round(eligibility.incrementRate * 100)}%</dd></div></dl>
                    {task.ledger ? <p>LOOP {task.ledger.loopGold} + DAILY {task.ledger.dailyGold} · 活跃 +{task.ledger.activityPoints}</p> : task.abandoned ? <p>无奖励、无连续惩罚；基础 DAILY 进度不变。</p> : <footer><button type="button" onClick={() => setSelectedOrderId(task.id)}>查看交付</button><button type="button" onClick={() => abandonOrder(task)}>放弃委托</button></footer>}
                  </article>
                </div>
              </section>
            );
          })}
        </section>
      ) : (
        <section className="water-context-drawer" role="status">
          <strong>{contextPanelLabel(contextPanel)}</strong>
          <span>{contextPanel === "target" ? currentGoal : contextPanel === "notes" ? activePlan?.evidenceSummary ?? "尚未保存证据快照" : player.logs[0]?.message ?? "当前没有需要处理的通知。"}</span>
          <button type="button" onClick={() => setContextPanel(null)} aria-label="关闭上下文抽屉"><X size={15} /></button>
        </section>
      ))}

      {tackleReceipt && primaryPage === "water" && phase !== "hooked" && (
        <section className="tackle-return-receipt" role="status">
          <ShieldCheck size={19} />
          <div><span>钓具方案已恢复到原计划</span><strong>{tackleReceipt.tackleName} · {tackleReceipt.returnTarget}</strong><small>{tackleReceipt.spent > 0 ? `支出 ${tackleReceipt.spent}` : "应用持有方案"} · 剩余 {tackleReceipt.remaining} · BRP {tackleReceipt.baselineRecoveryPack} / OR {tackleReceipt.operatingReserve}</small></div>
          <button type="button" onClick={() => setTackleReceipt(null)} aria-label="关闭购买结果"><X size={15} /></button>
        </section>
      )}

      {primaryPage === "water" ? (
      <section className={`water-workspace ${journeyStage === "spot" ? "spot-active" : ""}`}>
        <aside className="venue-ledger" aria-label="钓场比较">
          <div className="ledger-title">
            <div><p>VENUE LEDGER</p><h2>切换钓场</h2></div>
            <span>本次出钓可自由切换</span>
          </div>
          <div className="ledger-columns" aria-hidden="true">
            <span>钓场</span><span>前往</span><span>探索度</span><span>天气</span><span>渔获信号</span>
          </div>
          <div className="venue-list">
            {VENUES.map((profile) => {
              const accessible = profile.requiredLevel <= player.level;
              return (
                <button
                  type="button"
                  key={profile.id}
                  className={`venue-row ${venue === profile.id ? "active" : ""}`}
                  onClick={() => changeVenue(profile.id)}
                  aria-pressed={venue === profile.id}
                >
                  <span className="venue-name">
                    <i>{accessible ? <Crosshair size={20} /> : <LockKeyhole size={18} />}</i>
                    <strong>{profile.name}</strong>
                    <small>{profile.zone} · 等级 {profile.requiredLevel}</small>
                  </span>
                  <span className="venue-travel">{profile.travel}</span>
                  <span className="venue-explore"><strong>{profile.exploration}%</strong><i><b style={{ width: `${profile.exploration}%` }} /></i></span>
                  <span className="venue-weather">{profile.weather === "雨" ? <CloudRain size={22} /> : <CloudSun size={22} />}<small>{profile.weather}</small></span>
                  <span className="venue-signal"><Fish size={18} /><small>{profile.catchSignal}</small>{profile.televisionSignal && <em><Radio size={13} />刚出电视鱼</em>}</span>
                </button>
              );
            })}
          </div>
          <div className="ledger-advice">
            <div><TrendingUp size={17} /><span>当前判断</span></div>
            <strong>{venueProfile.name}</strong>
            <p>{venueProfile.advice}</p>
            {venueProfile.evidenceSummary && <p className="w5-evidence-summary"><Radio size={13} />{venueProfile.evidenceSummary}</p>}
            {resumeDecision && (
              <div className={`venue-resume-card ${resumeDecision.status}`}>
                <span>返回计划 · {resumeDecision.label}</span>
                <strong>{activePlan?.nextAction ?? `前往${hotspot.name}建立计划`}</strong>
                <small>{resumeDecision.changedSince[0]}</small>
                <button type="button" onClick={handleResumeAction}>{resumeDecision.label}<ChevronRight size={14} /></button>
              </div>
            )}
            <small>天气与渔获每 2 分钟更新；当天首次进入收费水域结算门票，之后切换不重复扣票。</small>
          </div>
        </aside>

        <section className={`venue-intelligence ${journeyStage === "spot" ? "spot-mode" : ""}`}>
          <div className="venue-context">
            <div className="context-title">
              {journeyStage === "spot" && <button type="button" onClick={() => setJourneyStage("browse")} aria-label="返回钓场概览" disabled={castPlanIsFrozen}><ArrowLeft size={17} /></button>}
              <div>
                <p>{journeyStage === "browse" ? "VENUE INTELLIGENCE" : "SPOT SELECTION"}</p>
                <h2>{venueProfile.name}</h2>
                {venueProfile.ecologyPhase && <small className="ecology-phase">{venueProfile.ecologyPhase} · 证据需随 phase 复核</small>}
              </div>
            </div>
            <div className="weather-strip" aria-label="当前天气">
              <WeatherItem icon={<CloudSun size={22} />} label={venueProfile.weather} value="24°C" />
              <WeatherItem icon={<Thermometer size={22} />} label="水温" value={venueProfile.temperature} />
              <WeatherItem icon={<Wind size={22} />} label={venueProfile.wind} value="" />
              <WeatherItem icon={<TrendingUp size={22} />} label={venueProfile.pressure} value="" />
            </div>
          </div>

          <div className={`spot-map-stage ${phase === "planning" ? "planning" : "live"}`}>
            {journeyStage === "spot" && (
              <aside className="cast-stage-label" aria-label="当前抛投阶段">
                <div>
                  <p>{phase === "planning" ? "抛投前" : "落水后"}</p>
                  <strong>{phase === "planning" ? "规划落点与方案" : manualControl ? "人工接管中" : "LIVE 试探中"}</strong>
                </div>
                <span>本点连续试验</span>
                <small>保持当前点</small>
                <button type="button" onClick={() => setJourneyStage("browse")} disabled={castPlanIsFrozen}><ArrowLeft size={14} />更换钓场或钓点</button>
              </aside>
            )}

          <CastInputSurface
            active={manualControl && castIsLive}
            onReel={handleManualReel}
            onRetrieveGear={handleManualWheel}
          >
            <img className="water-map-image" src={MAP_IMAGES[mapMode]} alt={`${venueProfile.name}${MAP_MODE_LABELS[mapMode]}图层`} />
            {journeyStage === "spot" && (
              <>
                <svg className="cast-line-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="当前落点的直线回收路径">
                  <line x1="50" y1="92" x2={hotspot.x} y2={hotspot.y} />
                </svg>
                <span className="cast-origin" style={{ left: "50%", top: "92%" }} aria-label="玩家位置"><Crosshair size={18} /></span>
                {castIsLive && <span className="lure-live-marker" style={{ left: `${lurePosition.x}%`, top: `${lurePosition.y}%` }} aria-label={`拟饵当前位置，估计深度 ${estimatedDepth}`}><CircleDot size={20} /></span>}
              </>
            )}
            <div className="map-mode-control" role="group" aria-label="主地图图层">
              {(["terrain", "substrate", "temperature"] as MapMode[]).map((mode) => (
                <button type="button" key={mode} className={mapMode === mode ? "active" : ""} onClick={() => updateActivePlan({ mapMode: mode })} aria-pressed={mapMode === mode}>
                  {MAP_MODE_LABELS[mode]}
                </button>
              ))}
            </div>
            <div className="map-overlay-control" aria-label="地图对象图层">
              <MapToggle label="遮蔽物" checked={showCover} onChange={(cover) => updateActivePlan({ overlays: { ...getVenuePlan(player, venue).overlays, cover } })} />
              <MapToggle label="钓点" checked={showPoints} onChange={(points) => updateActivePlan({ overlays: { ...getVenuePlan(player, venue).overlays, points } })} />
              <MapToggle label="渔获证据" checked={showHotspots} onChange={(hotspots) => updateActivePlan({ overlays: { ...getVenuePlan(player, venue).overlays, hotspots } })} />
            </div>

            <span className="structure-label ridge-label">{isW5Candidate ? "入水口" : "山脊"}</span>
            <span className="structure-label hollow-label">{isW5Candidate ? "沉木湾" : "凹地"}</span>
            <span className="structure-label pit-label">{isW5Candidate ? "坝坡" : "深坑"}</span>

            {showCover && (
              <div className="cover-markers" aria-label="遮蔽物">
                <span className="cover-reeds"><Trees size={15} />{isW5Candidate ? "草线" : "芦苇丛"}</span>
                <span className="cover-timber"><Layers3 size={15} />沉木</span>
                <span className="cover-piles"><MapPin size={15} />{isW5Candidate ? "坝坡落差" : "桥桩"}</span>
              </div>
            )}
            {showHotspots && <span className="recent-hotspot"><Radio size={15} />{isW5Candidate ? "追饵记录 · 样本有限" : "近 15 分钟渔获范围 · 样本有限"}</span>}
            {(showPoints || journeyStage === "spot") && venueHotspots.map((point, index) => (
              <button
                type="button"
                key={point.id}
                className={`water-point ${index === hotspotIndex ? "active" : ""}`}
                style={{ left: `${point.x}%`, top: `${point.y}%` }}
                onClick={() => chooseHotspot(index)}
                aria-pressed={index === hotspotIndex}
                disabled={castPlanIsFrozen}
              >
                <span>{index + 1}</span><strong>{point.name}</strong><small>{point.label}</small>
              </button>
            ))}

            <div className="map-caption">
              <span><Layers3 size={14} />{MAP_MODE_LABELS[mapMode]}图层</span>
              <span>{mapMode === "substrate" ? "沙 · 砾石 · 岩 · 泥" : mapMode === "temperature" ? "浅水偏暖 · 深水偏冷" : "等深线 1m · 结构常显"}</span>
            </div>

            {phase === "waiting" && (
              <div className={`live-water-signal ${manualControl ? "manual" : ""}`}>
                {manualControl ? <Hand size={18} /> : <Waves size={18} />}
                <div>
                  <strong>{manualControl ? `人工收线 · ${manualPresentation.retrieveGear} 档` : "拟饵已落水 · 正在自动试探"}</strong>
                  <small>{manualControl ? `覆盖 ${castCoverage}% · 左键继续收线，滚轮调整档位` : `${hotspot.name} · 直线回收，水流仅造成轻微横偏`}</small>
                </div>
              </div>
            )}
            {phase === "presenting" && (
              <div className={`live-water-signal ${manualControl ? "manual" : ""}`}>
                {manualControl ? <Hand size={18} /> : <RefreshCw size={18} />}
                <div><strong>{w5Presentation.signal}</strong><small>{presentationStageLabel(w5Presentation.stage)} · 覆盖 {w5Presentation.coverage}% · {w5Presentation.nextAction}</small></div>
              </div>
            )}
            {phase === "refused" && (
              <div className="water-phase-overlay w5-presentation-overlay refused">
                <span className="presentation-stage">{presentationStageLabel(w5Presentation.stage)}</span>
                <h3>{w5Presentation.signal}</h3>
                <p>{w5Presentation.evidence}</p>
                <strong>{w5Presentation.nextAction}</strong>
                <div className="presentation-actions">
                  <button type="button" className="water-primary compact" onClick={adjustW5Presentation}>只改{activeRoute.presentation.mainVariable}后再试</button>
                  <button type="button" className="water-link-button" onClick={retrieveW5Presentation}>按原方案收回</button>
                </div>
              </div>
            )}
            {phase === "hooked" && hookedFish && hookPreview && (
              <div className="water-phase-overlay hooked">
                <Fish size={38} />
                <p>{isW5Candidate ? "有效咬口" : "中鱼"}</p>
                <h3>{hookPreview.title}</h3>
                <strong>{hookPreview.strength} · {hookPreview.guidance}</strong>
                {isW5Candidate && <div className="strike-window-track"><i style={{ width: `${w5Presentation.strikeWindowRemainingMs / Math.max(1, w5Presentation.strikeWindowMs) * 100}%` }} /></div>}
                {isW5Candidate && <small className="strike-window-copy">W5 candidate · 刺鱼窗口 {(w5Presentation.strikeWindowRemainingMs / 1000).toFixed(1)} s</small>}
                <button type="button" className="water-primary compact" onClick={enterFight}>{isW5Candidate ? "刺鱼并进入侧视搏鱼" : "进入侧视搏鱼"} <ChevronRight size={17} /></button>
              </div>
            )}
          </CastInputSurface>

          {journeyStage === "spot" && phase === "planning" && (
            <aside className="cast-plan-panel" aria-label="本竿抛投方案">
              <section><span>落点</span><strong>{hotspot.name}</strong><small>{hotspot.label} · {data.layer_labels[hotspot.layer]}</small></section>
              <section className="depth-plan">
                <span>目标水层</span>
                <DepthBandSelector
                  selectedId={selectedDepthBand.id}
                  recommendedId={recommendedDepthBandId}
                  onSelect={setSelectedDepthBandId}
                />
              </section>
              <section><span>拟饵钓组</span><strong>{isW5Candidate ? activeRoute.presentation.lure : `${activeTackle.rod} · ${activeTackle.bait}`}</strong><small>{isW5Candidate ? activeRoute.presentation.workLayer : `${activeTackle.method} · ${data.layer_labels[env.methodLayer]}方案`}</small></section>
              <section className="technique-plan"><span>控饵手法</span><strong>{controlTechnique}</strong><small><RefreshCw size={13} />自动循环 · 沿当前落点直线回收</small></section>
              <section className="risk-plan"><span>主要风险</span><strong>{hotspot.risk ?? "水流轻微横偏"}</strong><small>水流只造成轻微偏移，不改变本点重复试验。</small></section>
              <div className="plan-variation">
                <span>{isW5Candidate ? "路线" : "策略"}</span>
                {isW5Candidate ? (
                  <div>{W5_ROUTES.map((route) => <button type="button" key={route.id} className={activeRoute.id === route.id ? "active" : ""} onClick={() => chooseRoute(route)}>{route.label}</button>)}</div>
                ) : (
                  <div>{STRATEGIES.map((strategy) => <button type="button" key={strategy} className={player.activeStrategy === strategy ? "active" : ""} onClick={() => updatePlayer((state) => updateVenuePlan(selectStrategy(data, state, strategy), venue, { strategy }))}>{strategy}</button>)}</div>
                )}
              </div>
              <footer>
                <small>本竿 {consumption.gold + consumption.ticket_cost} 金币 · {consumption.stamina} 体力</small>
                <button type="button" className="water-primary" onClick={beginCast}><Target size={19} />冻结方案并抛投</button>
              </footer>
            </aside>
          )}

          {journeyStage === "spot" && (
            <button type="button" className="fish-evidence-handle" onClick={() => setFishEvidenceOpen(true)} aria-expanded={fishEvidenceOpen}><Fish size={17} /><span>鱼情</span><ChevronRight size={14} /></button>
          )}
          {journeyStage === "spot" && fishEvidenceOpen && (
            <aside className="fish-evidence-drawer" aria-label="当前鱼情与天气证据">
              <header><div><p>LIVE EVIDENCE</p><h3>鱼情与天气</h3></div><button type="button" onClick={() => setFishEvidenceOpen(false)} aria-label="关闭鱼情面板"><X size={17} /></button></header>
              <section className="evidence-weather"><WeatherItem icon={venueProfile.weather === "雨" ? <CloudRain size={20} /> : <CloudSun size={20} />} label={venueProfile.weather} value="24°C" /><WeatherItem icon={<Thermometer size={20} />} label="水温" value={venueProfile.temperature} /></section>
              <p>{venueProfile.advice}</p>
              <div className="evidence-catches">{LIVE_CATCHES[venue].map((record) => <CatchCard key={record.id} record={record} />)}</div>
              <small>鱼情用于换点判断；保持当前点时无需持续展开。</small>
            </aside>
          )}
          </div>

          {journeyStage === "browse" ? (
            <section className="catch-journal" aria-label="本场实时渔获">
              <div className="catch-heading"><div><p>{isW5Candidate ? "EVIDENCE SAMPLE" : "LIVE CATCH LOG"}</p><h3>{isW5Candidate ? "第二水域候选样本" : "本场实时渔获"}</h3></div><span><Radio size={14} />{isW5Candidate ? "不构成固定热点答案" : "每 2 分钟更新"}</span></div>
              <div className="catch-grid">
                {LIVE_CATCHES[venue].map((record) => <CatchCard key={record.id} record={record} />)}
              </div>
              <div className="venue-decision">
                <div className="venue-task"><span>本场可推进</span><strong><Ticket size={17} /> 2</strong></div>
                <button type="button" className="water-link-button" onClick={() => setFishBookOpen(true)}><BookOpen size={17} />查看鱼种资料 <ChevronRight size={15} /></button>
                <button type="button" className="water-primary" onClick={handleResumeAction} disabled={!venueAccessible}><Target size={20} />{venueAccessible ? resumeDecision?.label ?? "进入钓场" : `Lv.${venueProfile.requiredLevel} 后进入`}</button>
              </div>
            </section>
          ) : castIsLive ? (
            <section className="live-control-bar" aria-label="落水后的控饵状态">
              <div><span>目标水层 · 已冻结</span><strong>{targetDepth}</strong></div>
              <div><span>估计深度</span><strong>{estimatedDepth}</strong></div>
              <div><span>当前手法</span><strong>{displayedControlTechnique}</strong></div>
              <div className="control-owner">
                <span>控制权</span>
                <strong>{manualControl ? "人工接管" : "自动循环"}</strong>
                {manualControl && <small aria-live="polite">收线 {manualPresentation.retrieveGear} 档 · 左键已执行 {manualPresentation.reelActions} 次</small>}
              </div>
              <div className="live-coverage"><span>覆盖进度</span><strong>{castCoverage}%</strong><i><b style={{ width: `${castCoverage}%` }} /></i></div>
              <div className="live-risk"><span>当前风险</span><strong>{hotspot.risk ?? "水流轻微横偏"}</strong></div>
              <button type="button" className="manual-button" onClick={interveneManually}><Hand size={18} />{manualControl ? "恢复自动方案" : "人工介入"}</button>
              <button type="button" className="review-button" onClick={pauseAndReviewPlan}><CircleDot size={17} />暂停并查看方案</button>
            </section>
          ) : null}

          {notice && <div className="water-notice" role="status">{notice}<button type="button" onClick={() => setNotice(null)} aria-label="关闭提示"><X size={15} /></button></div>}
        </section>
      </section>
      ) : (
        <PrimaryPageView
          page={primaryPage}
          player={player}
          plan={activePlan}
          resume={resumeDecision}
          venueName={venueProfile.name}
          pointName={hotspot.name}
          routeLabel={isW5Candidate ? activeRoute.label : player.activeStrategy}
          activeTackle={activeTackle}
          data={data}
          selectedTackleId={selectedTackleId}
          isW5Candidate={isW5Candidate}
          telemetrySyncIssue={telemetrySyncIssue}
          onContinue={handleResumeAction}
          onAdjust={primaryPage === "tackle" ? returnToSavedPlan : () => changePrimaryPage("water")}
          onRecover={() => updatePlayer((state) => state.stamina < 10 ? advanceDay(data, state) : buyEntryTicket(state))}
          onSelectTackle={setSelectedTackleId}
          onRequestTackle={(tackleId) => setPurchaseCandidateId(tackleId)}
          onRepairTackle={(tackleId) => updatePlayer((state) => repairTackle(data, state, tackleId))}
          onReplenishLure={(lureId) => updatePlayer((state) => replenishW5Lure(state, lureId))}
          onRequestProofReview={(kind) => updatePlayer((state) => requestProofReview(state, kind))}
          onSubmitProof={(kind) => updatePlayer((state) => submitProofForExternalReview(state, kind))}
          onChooseInitialLoopDirection={(direction, reason) => updatePlayer((state) => chooseInitialLoopDirection(state, direction, reason))}
          onExecuteInitialLoopAction={handleInitialLoopAction}
          onToggleFishLock={(fishId) => updatePlayer((state) => toggleFishLock(state, fishId))}
          onToggleFishProtection={(fishId) => updatePlayer((state) => toggleFishProtectionRelease(state, fishId))}
          onOpenCreelSale={() => setCreelSaleOpen(true)}
          onSaveMigrationComparison={recordMigrationComparison}
          onSaveRouteReflection={recordRouteReflection}
          onSubmitV7PlayerStudy={(questionnaire) => updatePlayer((state) => submitV7PlayerStudyPackage(data, state, questionnaire))}
        />
      )}

      {purchaseCandidate && (
        <TacklePurchaseDrawer
          tackle={purchaseCandidate}
          player={player}
          data={data}
          target={`${venueProfile.name} · ${hotspot.name}`}
          onCancel={() => setPurchaseCandidateId(null)}
          onConfirm={confirmTacklePurchase}
        />
      )}

      {settlement && (
        <AdventureSettlementModal
          settlement={settlement}
          onContinue={() => closeSettlementTo("water")}
          onCreel={() => closeSettlementTo("creel")}
          onTackle={() => closeSettlementTo("tackle")}
          onMove={() => closeSettlementTo("water")}
          onExit={() => closeSettlementTo("browse")}
          onRecovery={chooseSettlementRecovery}
        />
      )}

      {creelSaleOpen && creelSaleSummary && (
        <CreelSaleDrawer
          summary={creelSaleSummary}
          onCancel={() => setCreelSaleOpen(false)}
          onConfirm={confirmCreelSale}
        />
      )}

      {selectedOrder && selectedOrderEligibility && (
        <MarketOrderDrawer task={selectedOrder} eligibility={selectedOrderEligibility} onCancel={() => setSelectedOrderId(null)} onConfirm={confirmMarketOrder} />
      )}

      {fishBookOpen && (
        <div className="journal-modal-backdrop" role="presentation" onMouseDown={() => setFishBookOpen(false)}>
          <section className="journal-modal" role="dialog" aria-modal="true" aria-labelledby="fish-book-title" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setFishBookOpen(false)} aria-label="关闭鱼种资料"><X size={19} /></button>
            <p>VENUE FIELD GUIDE</p>
            <h2 id="fish-book-title">{venueProfile.name}鱼种资料</h2>
            <span>资料回答“这里理论上有什么”；实时渔获回答“这里现在正在出什么”。</span>
            <div className="fish-book-grid">
              {[
                ["鲫鱼", "表层 / 中层", CATCH_IMAGES.crucian],
                ["鲤鱼", "中层 / 底层", CATCH_IMAGES.carp],
                ["小体黑鲈", "结构边缘", CATCH_IMAGES.bass],
                ["翘嘴", "表层窗口", CATCH_IMAGES.culter]
              ].map(([name, habitat, image]) => (
                <article key={name}><img src={image} alt={`${name}图鉴插画`} /><div><strong>{name}</strong><small>{habitat}</small></div></article>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function primaryPageLabel(page: PrimaryPage) {
  if (page === "camp") return "营地计划";
  if (page === "tackle") return "钓具配置";
  if (page === "creel") return "鱼护管理";
  if (page === "career") return "生涯记录";
  return "水域地图";
}

function contextPanelLabel(panel: ContextPanel) {
  if (panel === "target") return "当前目标";
  if (panel === "notes") return "探索笔记";
  if (panel === "daily") return "每日进度";
  return "通知";
}

function presentationStageLabel(stage: W5PresentationStage) {
  if (stage === "covering") return "覆盖推进";
  if (stage === "following") return "跟随信号";
  if (stage === "trial") return "轻触试探";
  if (stage === "effective-bite") return "有效咬口";
  if (stage === "refused") return "拒绝 · 证据已记录";
  if (stage === "missed") return "错失刺鱼窗口";
  if (stage === "retrieved") return "主动收回";
  return "等待试投";
}

function marketTaskKindLabel(task: MarketTask) {
  if (task.kind === "target") return "目标订单";
  if (task.kind === "environment") return "环境订单";
  if (task.kind === "behavior") return "行为订单";
  if (task.kind === "expert") return "专家订单";
  return "库存订单";
}

function proofStageLabel(stage: ReturnType<typeof getSecondVenueProofStatus>["migration"]["stage"]) {
  if (stage === "self-explained") return "自述已记录";
  if (stage === "runtime-candidate") return "运行候选";
  if (stage === "collecting") return "证据收集中";
  return "尚未开始";
}

function adjudicationStatusCopy(status: ReturnType<typeof getInitialLoopAuditStatus>["independentAdjudicationStatus"]) {
  if (status === "approved") return "可信外部结果：通过";
  if (status === "needs-more-evidence") return "可信外部结果：需要补证";
  if (status === "rejected") return "可信外部结果：驳回";
  if (status === "stale") return "旧裁决与当前材料不匹配";
  if (status === "awaiting-trusted-result") return "只读导入边界已就绪，等待可信结果";
  return "独立裁决服务尚未接入";
}

function v7RuntimeStateLabel(state: ReturnType<typeof getV7ContentAuditStatus>["coreScenarios"][number]["runtimeState"]) {
  if (state === "candidate") return "运行候选";
  if (state === "partial") return "部分证据";
  return "缺少证据";
}

function v7StopStateLabel(state: ReturnType<typeof getV7ContentAuditStatus>["stopConditions"][number]["state"]) {
  if (state === "triggered-runtime") return "运行样本触发";
  if (state === "triggered-independent-study") return "可信群体结果触发";
  if (state === "triggered-runtime-telemetry") return "可信运行遥测触发";
  if (state === "not-triggered-runtime") return "当前未触发";
  if (state === "not-triggered-independent-study") return "独立研究未触发";
  if (state === "not-triggered-runtime-telemetry") return "可信运行遥测未触发";
  if (state === "player-study-required") return "需玩家研究";
  return "运行证据不足";
}

function v7RuntimeTelemetryStageLabel(stage: ReturnType<typeof getV7RuntimeTelemetryAggregateStatus>["stage"]) {
  if (stage === "awaiting-client-observations") return "等待当前范围采样";
  if (stage === "awaiting-upload") return "观测包待上送";
  if (stage === "awaiting-ingest-confirmation") return "等待可信持久化确认";
  if (stage === "awaiting-trusted-aggregate") return "等待可信聚合";
  if (stage === "resampling-required") return "范围变化 · 必须重采样";
  if (stage === "monitoring-clear") return "当前聚合未触发";
  if (stage === "hold-required") return "当前聚合要求暂停";
  return "聚合失效";
}

function v7RuntimeOutboxStageLabel(stage: ReturnType<typeof getV7RuntimeTelemetryOutboxStatus>["stage"]) {
  if (stage === "endpoint-unconfigured") return "端点未配置";
  if (stage === "endpoint-invalid") return "端点配置无效";
  if (stage === "idle") return "outbox 已清空";
  if (stage === "ready") return "等待本轮上送";
  if (stage === "retry-scheduled") return "已安排退避重试";
  if (stage === "awaiting-ingest-confirmation") return "等待持久化确认";
  if (stage === "retry-exhausted") return "自动重试已用尽";
  return "服务端明确拒绝";
}

function v7IndependentStudyLabel(stage: ReturnType<typeof getV7IndependentStudyStatus>["stage"]) {
  if (stage === "independently-reviewed") return "玩家证据 · 独立复核完成";
  if (stage === "needs-more-evidence") return "独立研究 · 需要补样";
  if (stage === "stop-condition-triggered") return "可信群体结果 · 停止扩量";
  if (stage === "stale") return "旧群体结果已过期";
  if (stage === "awaiting-independent-result") return "等待可信群体结果";
  return "尚无玩家样本包";
}

function v7FormalSourceStateLabel(state: ReturnType<typeof getV7FormalContentSourceAudit>["packages"][number]["sourceState"]) {
  if (state === "field-mapped") return "字段已映射";
  if (state === "source-identified") return "来源已识别 · 待字段映射";
  return "正式来源缺口";
}

function v7FormalDecisionStateLabel(state: ReturnType<typeof getV7FormalContentAdjudicationStatus>["decisions"][number]["state"]) {
  if (state === "approved") return "授权通过 · 待校准选择";
  if (state === "needs-more-evidence") return "授权评审 · 需要补证";
  if (state === "rejected") return "授权评审 · 已驳回";
  if (state === "stale") return "来源变化 · 裁决过期";
  if (state === "invalid-record") return "记录无效";
  return "等待可信授权结果";
}

function v7FormalCalibrationStageLabel(stage: ReturnType<typeof getV7FormalCalibrationSelectionAudit>["stage"]) {
  if (stage === "calibration-selection-recorded") return "校准选择已冻结";
  if (stage === "awaiting-calibration-selection") return "等待可信字段选择";
  if (stage === "stale-or-invalid") return "选择已过期或无效";
  return "被授权裁决门阻塞";
}

function v7FormalCalibrationEvidenceStageLabel(stage: ReturnType<typeof getV7FormalCalibrationEvidenceAudit>["stage"]) {
  if (stage === "independently-reviewed-awaiting-config-release") return "独立复核完成 · 待正式发布";
  if (stage === "evidence-packages-ready-awaiting-independent-review") return "字段证据齐备 · 待独立复核";
  if (stage === "awaiting-field-evidence") return "等待逐字段冻结证据";
  if (stage === "needs-more-evidence") return "独立复核 · 需要补证";
  if (stage === "calibration-rejected") return "本轮校准被驳回";
  if (stage === "stale-or-invalid") return "证据或复核已过期";
  return "被校准选择门阻塞";
}

function v7FormalConfigReleaseStageLabel(stage: ReturnType<typeof getV7FormalConfigReleaseAudit>["stage"]) {
  if (stage === "signed-release-recorded") return "签名清单已记录 · 待部署回执";
  if (stage === "awaiting-signed-release") return "发布前置门齐备 · 待签名";
  if (stage === "blocked-by-formal-source-gaps") return "被正式来源缺口阻塞";
  if (stage === "stale-or-invalid") return "发布清单已过期或无效";
  return "被独立校准复核阻塞";
}

function v7FormalDeploymentStageLabel(stage: ReturnType<typeof getV7FormalDeploymentAudit>["stage"]) {
  if (stage === "active-full") return "全量 active · 回执完整";
  if (stage === "active-rollout") return "灰度扩量中";
  if (stage === "active-canary") return "canary active";
  if (stage === "held") return "停止线触发 · 已暂停";
  if (stage === "rolled-back") return "已完成回滚";
  if (stage === "awaiting-canary-receipt") return "等待 canary 部署回执";
  if (stage === "stale-or-invalid") return "部署回执链已过期或无效";
  return "被签名发布门阻塞";
}

function v7FormalRuntimeConfigStageLabel(stage: ReturnType<typeof getV7FormalRuntimeConfigAudit>["stage"]) {
  if (stage === "active-target-config") return "目标 active 配置 · 读取已授权";
  if (stage === "audience-excluded") return "未命中灰度 · 安全回退";
  if (stage === "awaiting-audience-assignment") return "等待匿名受众证明";
  if (stage === "fallback-previous-active") return "上一可信 revision";
  if (stage === "stale-or-invalid") return "证明失效 · 安全回退";
  return "seed candidate · 有来源标记";
}

function v7FormalFieldLabel(fieldId: string) {
  const labels: Record<string, string> = {
    "venue.theme_id": "主题标识",
    "venue.display_name": "正式名称",
    "venue.region_roster": "区域清单",
    "venue.spatial_asset_set": "空间资产",
    "venue.narrative_identity": "叙事身份",
    "fish.species_roster": "正式鱼种",
    "fish.weight_distribution": "鱼重分布",
    "fish.content_roles": "内容角色",
    "fight.duration_distribution": "搏鱼时长",
    "fight.hook_holding_distribution": "钩牢分布",
    "fight.tension_distribution": "张力分布",
    "fight.behavior_profile": "行为配置",
    "economy.u5": "U5 单位价值",
    "economy.old_water_income_window": "旧场收益窗",
    "economy.brp5": "BRP5 恢复包",
    "economy.operating_reserve": "经营储备",
    "economy.route_attempt_cost": "路线尝试成本",
    "economy.lure_loss_cost": "拟饵损失",
    "economy.repair_cost": "维修成本",
    "economy.session_output": "Session 产出",
    "economy.reward_budget": "奖励预算"
  };
  return labels[fieldId] ?? fieldId;
}

function downloadV7PlayerStudySubmission(record: V7PlayerStudySubmissionRecord) {
  const blob = new Blob([serializeV7PlayerStudySubmission(record)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `buffetfishing-v7-study-v${record.version}-${record.participantCode.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function recoveryActionLabel(action: RecoveryDecisionAction) {
  if (action === "lower-risk") return "降风险到开阔边缘";
  if (action === "switch-route") return "换熟悉鱼经营";
  if (action === "return-old-venue") return "回苇岸浅湾恢复";
  return "继续当前路线";
}

function GlobalNavButton({ label, icon, active, onClick }: { label: string; icon: React.ReactNode; active: boolean; onClick: () => void }) {
  return <button type="button" className={active ? "active" : ""} onClick={onClick} aria-current={active ? "page" : undefined}>{icon}<span>{label}</span></button>;
}

function PrimaryPageView({
  page,
  player,
  plan,
  resume,
  venueName,
  pointName,
  routeLabel,
  activeTackle,
  data,
  selectedTackleId,
  isW5Candidate,
  telemetrySyncIssue,
  onContinue,
  onAdjust,
  onRecover,
  onSelectTackle,
  onRequestTackle,
  onRepairTackle,
  onReplenishLure,
  onRequestProofReview,
  onSubmitProof,
  onChooseInitialLoopDirection,
  onExecuteInitialLoopAction,
  onToggleFishLock,
  onToggleFishProtection,
  onOpenCreelSale,
  onSaveMigrationComparison,
  onSaveRouteReflection,
  onSubmitV7PlayerStudy
}: {
  page: PrimaryPage;
  player: PlayerState;
  plan: VenuePlan | null;
  resume: ReturnType<typeof evaluateVenueResume> | null;
  venueName: string;
  pointName: string;
  routeLabel: string;
  activeTackle: TackleSet;
  data: FishingData;
  selectedTackleId: string | null;
  isW5Candidate: boolean;
  telemetrySyncIssue: string | null;
  onContinue: () => void;
  onAdjust: () => void;
  onRecover: () => void;
  onSelectTackle: (tackleId: string) => void;
  onRequestTackle: (tackleId: string) => void;
  onRepairTackle: (tackleId: string) => void;
  onReplenishLure: (lureId: W5LureId) => void;
  onRequestProofReview: (kind: ProofReviewKind) => void;
  onSubmitProof: (kind: ProofReviewKind) => void;
  onChooseInitialLoopDirection: (direction: InitialLoopDirection, reason: string) => void;
  onExecuteInitialLoopAction: (direction: InitialLoopDirection) => void;
  onToggleFishLock: (fishId: string) => void;
  onToggleFishProtection: (fishId: string) => void;
  onOpenCreelSale: () => void;
  onSaveMigrationComparison: (input: Parameters<typeof saveMigrationComparison>[1]) => void;
  onSaveRouteReflection: (input: Parameters<typeof saveRouteReflection>[1]) => void;
  onSubmitV7PlayerStudy: (input: V7PlayerStudyQuestionnaire) => void;
}) {
  const [creelFilter, setCreelFilter] = useState<"all" | "protected" | "records" | "pending">("all");
  const [careerEditor, setCareerEditor] = useState<"migration" | "route" | "v7-study" | null>(null);
  const [comparisonDraft, setComparisonDraft] = useState({
    baselineEvidenceId: "",
    resultEvidenceId: "",
    target: "",
    oldHypothesis: "",
    mainVariable: "region" as MigrationMainVariable,
    adjustment: "",
    resultInterpretation: ""
  });
  const [reflectionDraft, setReflectionDraft] = useState<{
    routeId: VenueRouteId;
    benefit: string;
    risk: string;
    suitableTarget: string;
    nextDirection: "continue" | "record" | "switch" | "return";
  }>({
    routeId: "open-lure" as VenueRouteId,
    benefit: "",
    risk: "",
    suitableTarget: "",
    nextDirection: "continue" as const
  });
  const [v7StudyDraft, setV7StudyDraft] = useState<V7PlayerStudyQuestionnaire>({
    participantCode: "",
    secondWaterPerception: "different-problems",
    secondWaterExplanation: "",
    fullSetPerception: "not-required",
    revisionExplanation: "",
    routeChoice: "open-lure",
    routeTradeoffExplanation: "",
    oldWaterReturnReason: "mastery",
    oldWaterReturnExplanation: "",
    postLoopGoal: "w5-mastery",
    postLoopGoalExplanation: "",
    sessionPacing: "balanced"
  });
  const [loopDirectionDraft, setLoopDirectionDraft] = useState<InitialLoopDirection>(player.initialLoopDirectionChoices?.[0]?.direction ?? "w5-mastery");
  const [loopDirectionReason, setLoopDirectionReason] = useState(player.initialLoopDirectionChoices?.[0]?.reason ?? "");
  const pageCopy = {
    camp: { eyebrow: "RETURN PLAN", title: "继续上次计划", subtitle: "先看变化，再决定继续、调整或恢复。" },
    water: { eyebrow: "VENUE", title: "水域地图", subtitle: "比较环境与证据。" },
    tackle: { eyebrow: "TACKLE BENCH", title: "当前钓组", subtitle: "配置必须服务于当前点位和路线。" },
    creel: { eyebrow: "CREEL", title: "本次鱼护", subtitle: "先识别价值与任务关联，再决定处理。" },
    career: { eyebrow: "CAREER", title: "成长记录", subtitle: "展示已经证明的能力和仍待验证的目标。" }
  }[page];
  const tackleOptions = data.tackle_sets.filter((tackle) => tackle.weight_segment === player.activeSpot);
  const selectedTackle = tackleOptions.find((tackle) => tackle.id === selectedTackleId) ?? activeTackle;
  const selectedSolution = tackleSolution(selectedTackle.strategy);
  const selectedBudget = getTackleBudgetSnapshot(data, player, selectedTackle);
  const selectedOwned = Boolean(player.ownedTackle[selectedTackle.id]);
  const durability = player.ownedTackle[selectedTackle.id]?.durability ?? 100;
  const repairPrice = getEffectiveRepairPrice(data, player, selectedTackle);
  const tackleShortfall = isW5Candidate
    ? pointName.startsWith("B")
      ? "沉木边缘的耐磨与横向控鱼余量"
      : "主动搜索覆盖与拟饵工作层"
    : "当前目标下的回收效率与失误余量";
  const creelValue = player.creel.reduce((sum, fish) => sum + fish.price, 0);
  const protectedFish = player.creel.filter((fish) => getFishProtectionReasons(player, fish).length > 0);
  const filteredFish = player.creel.filter((fish) => {
    const reasons = getFishProtectionReasons(player, fish);
    if (creelFilter === "protected") return reasons.length > 0;
    if (creelFilter === "records") return reasons.includes("个人纪录") || fish.broadcastTier !== "none";
    if (creelFilter === "pending") return reasons.length === 0;
    return true;
  });
  const saleSummary = getCreelSaleSummary(player);
  const latestEvidence = player.sessionEvidence[0] ?? null;
  const latestSessionConfigSnapshot = player.sessionEvidence.find((record) => record.runtimeConfigSnapshot)?.runtimeConfigSnapshot
    ?? player.activeRouteSession?.runtimeConfigSnapshot
    ?? null;
  const activeV7RuntimeView = getV7RuntimeView(player, latestSessionConfigSnapshot ?? undefined);
  const secondVenueProof = getSecondVenueProofStatus(player);
  const initialLoopAudit = getInitialLoopAuditStatus(data, player);
  const v7ContentAudit = getV7ContentAuditStatus(data, player);
  const v7FormalContentSources = getV7FormalContentSourceAudit(data);
  const v7FormalContentDecisions = getV7FormalContentAdjudicationStatus(player.v7FormalContentAdjudications);
  const v7FormalCalibrationSelection = getV7FormalCalibrationSelectionAudit(data, player);
  const v7FormalCalibrationEvidence = getV7FormalCalibrationEvidenceAudit(data, player);
  const v7FormalConfigRelease = getV7FormalConfigReleaseAudit(data, player);
  const v7FormalDeployment = getV7FormalDeploymentAudit(data, player);
  const v7FormalRuntimeConfig = getV7FormalRuntimeConfigAudit(data, player);
  const v7FormalRuntimeMaterialization = getV7FormalRuntimeMaterializationAudit(data, player);
  const v7RuntimeTelemetry = getV7RuntimeTelemetryAggregateStatus(player);
  const v7RuntimeOutbox = getV7RuntimeTelemetryOutboxStatus(player, V7_RUNTIME_TELEMETRY_ENDPOINT);
  const v7IndependentStudy = getV7IndependentStudyStatus(player);
  const v7StudyEligibility = getV7PlayerStudyEligibility(data, player, v7StudyDraft);
  const latestV7StudySubmission = getLatestV7PlayerStudySubmission(player);
  const initialLoopActions = getInitialLoopActionOptions(data, player);
  const latestLoopActionReceipt = player.initialLoopActionReceipts?.[0] ?? null;
  const migrationSubmission = getLatestProofSubmission(player, "migration");
  const routeSubmission = getLatestProofSubmission(player, "route");
  const migrationSubmissionEligibility = getProofSubmissionEligibility(player, "migration");
  const routeSubmissionEligibility = getProofSubmissionEligibility(player, "route");
  const savedMigrationComparison = player.migrationComparisons[0] ?? null;
  const savedRouteReflection = player.routeReflections.find((reflection) => reflection.routeId === secondVenueProof.route.routeId) ?? null;
  const orderedW5Evidence = [...player.sessionEvidence]
    .filter((evidence) => evidence.venueId === 2)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const comparisonBaseline = orderedW5Evidence.find((evidence) => evidence.id === comparisonDraft.baselineEvidenceId);
  const comparisonResult = orderedW5Evidence.find((evidence) => evidence.id === comparisonDraft.resultEvidenceId);
  const comparisonContextChanged = Boolean(comparisonBaseline && comparisonResult && (
    comparisonBaseline.pointName !== comparisonResult.pointName
    || comparisonBaseline.ecologyRevision !== comparisonResult.ecologyRevision
    || comparisonBaseline.ecologyPhase !== comparisonResult.ecologyPhase
  ));
  const comparisonReady = Boolean(
    comparisonBaseline
    && comparisonResult
    && Date.parse(comparisonResult.createdAt) > Date.parse(comparisonBaseline.createdAt)
    && comparisonContextChanged
    && [comparisonDraft.target, comparisonDraft.oldHypothesis, comparisonDraft.adjustment, comparisonDraft.resultInterpretation].every((value) => value.trim().length >= 4)
  );
  const reflectionReady = [reflectionDraft.benefit, reflectionDraft.risk, reflectionDraft.suitableTarget].every((value) => value.trim().length >= 4)
    && orderedW5Evidence.some((evidence) => evidence.routeId === reflectionDraft.routeId);
  const resumeTone = resume?.status ?? "new";

  function toggleMigrationEditor() {
    if (careerEditor === "migration") {
      setCareerEditor(null);
      return;
    }
    if (savedMigrationComparison) {
      setComparisonDraft({
        baselineEvidenceId: savedMigrationComparison.baselineEvidenceId,
        resultEvidenceId: savedMigrationComparison.resultEvidenceId,
        target: savedMigrationComparison.target,
        oldHypothesis: savedMigrationComparison.oldHypothesis,
        mainVariable: savedMigrationComparison.mainVariable,
        adjustment: savedMigrationComparison.adjustment,
        resultInterpretation: savedMigrationComparison.resultInterpretation
      });
    }
    setCareerEditor("migration");
  }

  function toggleRouteEditor() {
    if (careerEditor === "route") {
      setCareerEditor(null);
      return;
    }
    if (savedRouteReflection) {
      setReflectionDraft({
        routeId: savedRouteReflection.routeId,
        benefit: savedRouteReflection.benefit,
        risk: savedRouteReflection.risk,
        suitableTarget: savedRouteReflection.suitableTarget,
        nextDirection: savedRouteReflection.nextDirection
      });
    } else if (secondVenueProof.route.routeId) {
      setReflectionDraft((draft) => ({ ...draft, routeId: secondVenueProof.route.routeId! }));
    }
    setCareerEditor("route");
  }

  return (
    <section className={`journal-primary-page page-${page}`} aria-labelledby="primary-page-title">
      <aside className="journal-page-selector">
        <p>{pageCopy.eyebrow}</p>
        <h2>{pageCopy.title}</h2>
        <span>{pageCopy.subtitle}</span>
        {page === "tackle" ? (
          <div className="page-selector-list tackle-selector-list">
            {tackleOptions.map((tackle) => (
              <button type="button" key={tackle.id} className={selectedTackle.id === tackle.id ? "active" : ""} onClick={() => onSelectTackle(tackle.id)}>
                <strong>{tackleSolution(tackle.strategy).label}</strong>
                <small>{player.ownedTackle[tackle.id] ? "持有 · 可直接应用" : `${getTackleBudgetSnapshot(data, player, tackle).purchasePrice} 金币 · 局部方案`}</small>
              </button>
            ))}
          </div>
        ) : page === "creel" ? (
          <div className="page-selector-list creel-filter-list">
            {([
              ["all", "全部", player.creel.length],
              ["protected", "受保护", protectedFish.length],
              ["records", "纪录 / 身份", player.creel.filter((fish) => fish.broadcastTier !== "none" || getFishProtectionReasons(player, fish).includes("个人纪录")).length],
              ["pending", "待处理", saleSummary.saleable.length]
            ] as const).map(([filter, label, count]) => (
              <button type="button" key={filter} className={creelFilter === filter ? "active" : ""} onClick={() => setCreelFilter(filter)}>
                <strong>{label}</strong><small>{count} 条</small>
              </button>
            ))}
          </div>
        ) : page === "career" ? (
          <div className="page-selector-list">
            <button type="button" className="active"><strong>当前能力</strong><small>K0–K4 证据</small></button>
            <button type="button"><strong>水域掌握</strong><small>MP / RP</small></button>
            <button type="button"><strong>长期身份</strong><small>纪录与电视鱼</small></button>
          </div>
        ) : (
          <div className="page-selector-list">
            <button type="button" className="active"><strong>当前出钓</strong><small>DAY {player.currentDay} · {venueName}</small></button>
            <button type="button"><strong>保存的计划</strong><small>{plan ? "1 个可恢复计划" : "尚未形成计划"}</small></button>
            <button type="button"><strong>近期证据</strong><small>{plan?.ecologyPhase ?? "等待首次采样"}</small></button>
          </div>
        )}
      </aside>

      <section className="journal-page-main">
        <header>
          <div><p>{pageCopy.eyebrow}</p><h2 id="primary-page-title">{pageCopy.title}</h2></div>
          <span className={`resume-status ${resumeTone}`}>{resume?.label ?? "建立计划"}</span>
        </header>

        {page === "camp" && (
          <>
            <div className="page-plan-focus">
              <span>上次离开时的计划</span>
              <h3>{venueName} · {pointName}</h3>
              <p>{plan?.nextAction ?? `前往${pointName}建立第一份证据快照。`}</p>
              <dl><div><dt>当前路线</dt><dd>{routeLabel}</dd></div><div><dt>保存阶段</dt><dd>{plan?.ecologyPhase ?? "未保存"}</dd></div><div><dt>计划日</dt><dd>DAY {plan?.updatedAtDay ?? player.currentDay}</dd></div></dl>
            </div>
            {initialLoopAudit.entryPreviewAvailable && <section className={`initial-loop-brief ${initialLoopAudit.stage}`} aria-label="初始循环入口预览"><header><span>INITIAL LOOP PREVIEW</span><strong>{initialLoopAudit.graduationStatus === "graduated" ? "独立裁决通过" : initialLoopAudit.candidateMaterialsComplete ? "候选材料齐全" : "入口预览已打开"}</strong></header><p>{initialLoopAudit.summary}</p><div><span>{initialLoopAudit.gates.migration.label}</span><span>{initialLoopAudit.gates.route.label}</span><span>{initialLoopAudit.gates.autonomousDirection.label}</span></div><small>{adjudicationStatusCopy(initialLoopAudit.independentAdjudicationStatus)} · {initialLoopAudit.graduationStatus === "graduated" ? "只读毕业事实，不在本地发奖励" : "当前仍未毕业 · 不发循环奖励"}</small></section>}
            {initialLoopActions.length > 0 && (
              <section className="initial-loop-actions" aria-label="自主方向下一步">
                <header>
                  <div><span>NEXT ACTION</span><strong>一项当前行动，最多两个备选</strong></div>
                  <small>执行只预选上下文，不自动入场、不切钓具、不抛投</small>
                </header>
                <div className="initial-loop-action-grid">
                  {initialLoopActions.map((option) => (
                    <article key={option.direction} className={option.primary ? "primary" : "alternative"}>
                      <div className="loop-action-kicker"><span>{option.primary ? "已保存方向" : "备选"}</span>{option.systemRecommended && <b>系统当前建议</b>}</div>
                      <h3>{option.label}</h3>
                      <strong>{option.destinationLabel}</strong>
                      <p>{option.rationale}</p>
                      <button type="button" onClick={() => onExecuteInitialLoopAction(option.direction)}>{option.primary ? "准备当前行动" : "改走此备选"}<ChevronRight size={15} /></button>
                    </article>
                  ))}
                </div>
                {latestLoopActionReceipt && <footer><ShieldCheck size={15} /><span>最近回执：{latestLoopActionReceipt.actionLabel} · 已停在可选择状态</span></footer>}
              </section>
            )}
          </>
        )}

        {page === "tackle" && (
          <div className="page-plan-focus tackle-plan-focus">
            <span>当前目标下的主要短板</span>
            <h3>{tackleShortfall}</h3>
            <p>{selectedSolution.label}用于“{venueName} · {pointName} · {routeLabel}”。它解决的是可验证压力，不提供跨钓法总战力。</p>
            <div className="tackle-responsibility-grid">
              <article><span>预计改善</span><strong>{selectedSolution.improvement}</strong></article>
              <article><span>主要代价</span><strong>{selectedSolution.tradeoff}</strong></article>
            </div>
            <dl><div><dt>复用 / 替换</dt><dd>{selectedSolution.reuse}</dd></div><div><dt>工作方案</dt><dd>{selectedTackle.method} · {selectedTackle.rig}</dd></div><div><dt>状态</dt><dd>{selectedOwned ? `已持有 · 耐久 ${durability}%` : "候选局部方案"}</dd></div></dl>
            {selectedOwned && durability < 100 && <div className="tackle-maintenance-action"><div><span>维修调节账</span><strong>预留先记账，实际付款后替换预留</strong><small>本次维修 {repairPrice} LOOP · 付款后计入当前 Session，不重复扣款</small></div><button type="button" onClick={() => onRepairTackle(selectedTackle.id)} disabled={player.gold < repairPrice}><Wrench size={16} />实际维修</button></div>}
            {isW5Candidate && <section className="w5-lure-inventory" aria-label="W5 拟饵运行候选库存">
              <header><div><span>W5 LURE INVENTORY</span><strong>真实库存与受控损失</strong></div><small>{player.w5LureTeachingProtectionUsed ? "教学保护已使用" : "首次结构性损失受教学保护"}</small></header>
              <div>{Object.values(player.w5LureInventory).map((item) => {
                const packCost = item.unitCost * 2;
                const remaining = player.gold - packCost;
                return <article key={item.id}><div><strong>{item.label}</strong><small>{item.role === "universal" ? "开阔边缘通用" : "遮蔽物低成本替代"}</small></div><b>×{item.quantity}</b><p>补给 2 枚 · {packCost} LOOP<br />补给后 {remaining} · BRP {selectedBudget.baselineRecoveryPack}</p><button type="button" onClick={() => onReplenishLure(item.id)} disabled={remaining < 0}>补给运行候选</button></article>;
              })}</div>
              <p>数值与名称均为运行候选；库存耗尽时仍可切回熟悉鱼路线，不触发付费阻断。</p>
            </section>}
          </div>
        )}

        {page === "creel" && (
          <div className="page-creel-focus">
            <div className="creel-summary"><span>当前鱼获资产</span><strong>{player.creel.length} 条</strong><small>LOOP 保守清算 {formatNumber(creelValue)} 金币 · 受保护 {protectedFish.length} 条</small></div>
            <div className="creel-decision-list">
              {filteredFish.length ? filteredFish.map((fish) => {
                const reasons = getFishProtectionReasons(player, fish);
                const systemReasons = reasons.filter((reason) => reason !== "手动锁定");
                const task = player.marketTasks.find((item) => !item.completed && !item.abandoned && item.fishName === fish.speciesName);
                const taskEligibility = task ? getMarketOrderEligibility(player, task) : null;
                const qualifiesForTask = Boolean(taskEligibility?.eligibleFish.some((candidate) => candidate.id === fish.id));
                return (
                  <article key={fish.id} className={reasons.length ? "protected" : "saleable"}>
                    <div className="creel-fish-heading"><Fish size={19} /><div><strong>{fish.speciesName} · {fish.weightKg} kg</strong><small>{fish.displayQuality} · {fish.captureContext?.venueName ?? "历史鱼获"} / {fish.captureContext?.pointName ?? `DAY ${fish.caughtAtDay}`}</small></div><b>{fish.price} LOOP</b></div>
                    <div className="creel-value-tags">
                      <span>基础售价 {fish.price}</span>
                      <span>{task && taskEligibility ? qualifiesForTask ? `DAILY 合格候选 +${Math.round(taskEligibility.incrementRate * 100)}%` : `DAILY 未达资格 · ${taskEligibility.reason}` : "无当前订单增量"}</span>
                      {fish.captureContext?.contentRole && <span>{fish.captureContext.contentRole === "w5-tail-candidate" ? "W5 尾部身份候选" : "W5 普通目标候选"}</span>}
                      {fish.captureContext?.behaviorProofs?.map((proof) => <span key={proof}>{proof === "structure-escape" ? "已证明 · 结构离障" : "已证明 · 近岸跟随"}</span>)}
                      {fish.captureContext && <span>证据已归档</span>}
                      {fish.protectionReleased && <span>系统保护已显式解除</span>}
                      {reasons.map((reason) => <span className="protected" key={reason}>{reason}</span>)}
                    </div>
                    {fish.captureContext && <p>{fish.captureContext.primaryContribution}</p>}
                    <div className="creel-item-actions">
                      <button type="button" onClick={() => onToggleFishLock(fish.id)}>{fish.isLocked ? "解除手动锁定" : "手动锁定"}</button>
                      {(systemReasons.length > 0 || fish.protectionReleased) && <button type="button" onClick={() => onToggleFishProtection(fish.id)}>{fish.protectionReleased ? "恢复系统保护" : "显式解除系统保护"}</button>}
                      <span>{reasons.length ? "默认排除出售" : "可在常规市场出售"}</span>
                    </div>
                  </article>
                );
              }) : <p className="creel-empty">当前筛选下没有鱼获。上岸鱼会带着水域、点位、路线和复盘证据进入这里。</p>}
            </div>
          </div>
        )}

        {page === "career" && (
          <div className="page-career-focus">
            <article><Gauge size={22} /><span>当前等级</span><strong>Lv.{player.level}</strong><small>{player.xp} XP</small></article>
            <article><Target size={22} /><span>当前能力证明</span><strong>{routeLabel}</strong><small>{venueName} · {pointName}</small></article>
            <article><Zap size={22} /><span>今日投入</span><strong>{player.activityPoints}/100</strong><small>以真实行动记录，不用登录替代</small></article>
            <section className="career-proof-cards" aria-label="第二水域迁移与路线证据">
              <article className={secondVenueProof.migration.stage}>
                <header><span>MP · 迁移能力</span><strong>{proofStageLabel(secondVenueProof.migration.stage)}</strong></header>
                <p>{secondVenueProof.migration.summary}</p>
                <div className="proof-checks">
                  <span className={secondVenueProof.migration.evidenceTypes.length >= 2 ? "met" : "pending"}>两类证据 · {secondVenueProof.migration.evidenceTypes.join(" / ") || "尚无"}</span>
                  <span className={secondVenueProof.migration.hasContrast ? "met" : "pending"}>形成对照</span>
                  <span className={secondVenueProof.migration.hasRevisionOrRegionCorrection ? "met" : "pending"}>区域 / phase 变化后修正</span>
                </div>
                {savedMigrationComparison && <div className="saved-proof-summary"><span>旧假设</span><p>{savedMigrationComparison.oldHypothesis}</p><span>单变量调整</span><p>{savedMigrationComparison.adjustment}</p><span>新结果解释</span><p>{savedMigrationComparison.resultInterpretation}</p></div>}
                {migrationSubmission?.kind === "migration" && <div className="proof-submission"><span>外部复核包 v{migrationSubmission.version} · 等待独立裁决</span><p>冻结对照：{migrationSubmission.snapshot.comparison.oldHypothesis} → {migrationSubmission.snapshot.comparison.adjustment}</p><small>来源 {migrationSubmission.snapshot.baselineEvidence.evidenceId} / {migrationSubmission.snapshot.resultEvidence.evidenceId} · 后续编辑不会回写本版本 · 未获得 PROVEN</small></div>}
                {secondVenueProof.migration.latestReview && <div className={`proof-review ${secondVenueProof.migration.latestReview.verdict}`}><span>研究员反馈 · 不升级 PROVEN</span><p>{secondVenueProof.migration.latestReview.feedback}</p></div>}
                <div className="proof-card-actions"><button type="button" className="proof-record-button" onClick={toggleMigrationEditor}>{player.migrationComparisons.length ? "更新迁移对照" : "记录迁移对照"}</button><button type="button" className="proof-review-button" onClick={() => onRequestProofReview("migration")}>请求研究员反馈</button><button type="button" className="proof-submit-button" disabled={!migrationSubmissionEligibility.eligible} title={migrationSubmissionEligibility.reason} onClick={() => onSubmitProof("migration")}>{migrationSubmission ? `提交新版本 v${migrationSubmissionEligibility.nextVersion}` : `冻结并提交 v${migrationSubmissionEligibility.nextVersion}`}</button></div>
              </article>
              <article className={secondVenueProof.route.stage}>
                <header><span>RP · 路线成立</span><strong>{proofStageLabel(secondVenueProof.route.stage)}</strong></header>
                <p>{secondVenueProof.route.routeLabel} · {secondVenueProof.route.summary}</p>
                <div className="proof-checks">
                  <span className={secondVenueProof.route.standardSession ? "met" : "pending"}>标准 Session</span>
                  <span className={secondVenueProof.route.repeatableResult ? "met" : "pending"}>奖励独立净 LOOP</span>
                  <span className={secondVenueProof.route.recoveryDecisionRecorded ? "met" : "pending"}>显式恢复选择</span>
                  <span className={secondVenueProof.route.recoveryAfterFailure ? "met" : "pending"}>普通恢复结果</span>
                  {secondVenueProof.route.returnedToOriginalTarget && <span className="met">已返回原目标</span>}
                  <span className={secondVenueProof.route.playerExplanation === "self-recorded" ? "met" : "unverified"}>{secondVenueProof.route.playerExplanation === "self-recorded" ? "玩家自述已记录" : "玩家复述待验证"}</span>
                </div>
                {secondVenueProof.route.recoveryChain && <div className={`recovery-proof-chain ${secondVenueProof.route.recoveryChain.stage}`}><span>恢复链 · {secondVenueProof.route.recoveryChain.stage === "returned" ? "已恢复并返回" : secondVenueProof.route.recoveryChain.stage === "recovered" ? "普通结果成立" : "已选择待结果"}</span><p>{secondVenueProof.route.recoveryChain.summary}</p><small>选择：{recoveryActionLabel(secondVenueProof.route.recoveryChain.decision.action)}{secondVenueProof.route.recoveryChain.recoveryEvidence ? ` · 恢复净 LOOP ${secondVenueProof.route.recoveryChain.recoveryNetLoop}` : ""}</small></div>}
                {secondVenueProof.route.sessionLedger && <dl className="route-session-ledger"><div><dt>标准 Session</dt><dd>{secondVenueProof.route.sessionLedger.durationMinutes} 分钟 · {secondVenueProof.route.sessionLedger.attemptCount} 次尝试</dd></div><div><dt>循环账</dt><dd>{secondVenueProof.route.sessionLedger.loopValue} − {secondVenueProof.route.sessionLedger.totalCost} = {secondVenueProof.route.sessionLedger.netLoop} LOOP</dd></div><div><dt>成本拆分</dt><dd>尝试 {secondVenueProof.route.sessionLedger.directAttemptCost} · 维修确认 {secondVenueProof.route.sessionLedger.recognizedMaintenanceCost} · 拟饵损失 {secondVenueProof.route.sessionLedger.lureLossCost}</dd></div><div><dt>维修调节</dt><dd>预留 {secondVenueProof.route.sessionLedger.maintenanceReserve} → 实付 {secondVenueProof.route.sessionLedger.actualRepairPaid || "待发生"}{secondVenueProof.route.sessionLedger.actualRepairPaid > 0 ? ` · 差额 ${secondVenueProof.route.sessionLedger.maintenanceAdjustment >= 0 ? "+" : ""}${secondVenueProof.route.sessionLedger.maintenanceAdjustment}` : ""}</dd></div>{secondVenueProof.route.sessionLedger.runtimeOutputTarget !== null && <div><dt>正式产出目标</dt><dd>{secondVenueProof.route.sessionLedger.loopValue} / {secondVenueProof.route.sessionLedger.runtimeOutputTarget} · 差异 {secondVenueProof.route.sessionLedger.runtimeOutputVariance! >= 0 ? "+" : ""}{secondVenueProof.route.sessionLedger.runtimeOutputVariance} · {secondVenueProof.route.sessionLedger.runtimeConfigConsumerRevision}</dd></div>}</dl>}
                {savedRouteReflection && <div className="saved-proof-summary"><span>收益</span><p>{savedRouteReflection.benefit}</p><span>风险</span><p>{savedRouteReflection.risk}</p><span>适用目标</span><p>{savedRouteReflection.suitableTarget}</p></div>}
                {routeSubmission?.kind === "route" && <div className="proof-submission"><span>外部复核包 v{routeSubmission.version} · 等待独立裁决</span><p>冻结 {routeSubmission.snapshot.routeLabel}：{routeSubmission.snapshot.sessionLedger.durationMinutes} 分钟，净 LOOP {routeSubmission.snapshot.sessionLedger.netLoop}；恢复链 {routeSubmission.snapshot.recovery.stage === "returned" ? "已恢复并返回" : "普通结果成立"}</p><small>冻结复述：{routeSubmission.snapshot.reflection.benefit} · 后续编辑不会回写本版本 · 未获得 PROVEN</small></div>}
                {secondVenueProof.route.latestReview && <div className={`proof-review ${secondVenueProof.route.latestReview.verdict}`}><span>研究员反馈 · 不升级 PROVEN</span><p>{secondVenueProof.route.latestReview.feedback}</p></div>}
                <div className="proof-card-actions"><button type="button" className="proof-record-button" onClick={toggleRouteEditor}>{secondVenueProof.route.playerExplanation === "self-recorded" ? "更新路线复述" : "写下路线判断"}</button><button type="button" className="proof-review-button" onClick={() => onRequestProofReview("route")}>请求研究员反馈</button><button type="button" className="proof-submit-button" disabled={!routeSubmissionEligibility.eligible} title={routeSubmissionEligibility.reason} onClick={() => onSubmitProof("route")}>{routeSubmission ? `提交新版本 v${routeSubmissionEligibility.nextVersion}` : `冻结并提交 v${routeSubmissionEligibility.nextVersion}`}</button></div>
              </article>
            </section>
            <section className={`initial-loop-audit ${initialLoopAudit.stage}`} aria-label="初始循环资格审计">
              <header><div><span>INITIAL LOOP AUDIT</span><strong>初始循环候选材料</strong></div><b>{initialLoopAudit.graduationStatus === "graduated" ? "独立裁决通过 · 已毕业" : initialLoopAudit.independentAdjudicationStatus === "needs-more-evidence" ? "独立裁决 · 需要补证" : initialLoopAudit.independentAdjudicationStatus === "rejected" ? "独立裁决 · 未通过" : initialLoopAudit.independentAdjudicationStatus === "stale" ? "旧裁决已过期" : initialLoopAudit.candidateMaterialsComplete ? "材料齐全 · 待可信结果" : initialLoopAudit.entryPreviewAvailable ? "入口预览 · 仍需补证" : "证据收集中"}</b></header>
              <p>{initialLoopAudit.summary}</p>
              <div className="initial-loop-gates">
                {([
                  ["MP 提交候选", initialLoopAudit.gates.migration],
                  ["RP 提交候选", initialLoopAudit.gates.route],
                  ["显式错误恢复", initialLoopAudit.gates.recovery],
                  ["探索 3 候选", initialLoopAudit.gates.explorationThree],
                  ["自主方向", initialLoopAudit.gates.autonomousDirection]
                ] as const).map(([label, gate]) => <article key={label} className={gate.state === "missing" ? "missing" : gate.state === "independently-approved" ? "approved" : "candidate"}><span>{label}</span><strong>{gate.label}</strong><small>{gate.sourceIds.length ? `${gate.sourceIds.length} 个可追溯来源` : "尚无可用来源"}</small></article>)}
              </div>
              <div className="exploration-three-audit">
                <div><span>第二水域探索 3 候选</span><strong>{initialLoopAudit.explorationThree.stage === "candidate" ? "候选材料已形成" : "继续收集"}</strong><p>{initialLoopAudit.explorationThree.summary}</p></div>
                <div className="proof-checks"><span className={initialLoopAudit.explorationThree.checks.crossVenueFoundation ? "met" : "pending"}>另一水域探索 2 基础 · {initialLoopAudit.explorationThree.foundationSourceEvidenceIds.length}</span><span className={initialLoopAudit.explorationThree.checks.twoRegions ? "met" : "pending"}>两区域 · {initialLoopAudit.explorationThree.regionNames.length}</span><span className={initialLoopAudit.explorationThree.checks.ordinaryAndChangedContext ? "met" : "pending"}>普通 / 变化环境 · {initialLoopAudit.explorationThree.ecologyContexts.length}</span><span className={initialLoopAudit.explorationThree.checks.longRouteEvidence ? "met" : "pending"}>长期路线证据</span><span className={initialLoopAudit.explorationThree.checks.playerPlanReview ? "met" : "pending"}>玩家计划—执行—复盘</span></div>
              </div>
              <div className={`loop-adjudication-boundary ${initialLoopAudit.independentAdjudicationStatus}`}><span>裁决边界 · 只读</span><strong>{adjudicationStatusCopy(initialLoopAudit.independentAdjudicationStatus)}</strong><p>{initialLoopAudit.latestAdjudication ? `${initialLoopAudit.latestAdjudication.authorityName} · ${initialLoopAudit.latestAdjudication.reason} · 结果 ${initialLoopAudit.latestAdjudication.resultId}` : "当前客户端没有可信外部结果；研究员反馈、提交按钮和玩家输入都不能生成 PROVEN。"} {initialLoopAudit.candidateFingerprint && `候选指纹 ${initialLoopAudit.candidateFingerprint}。`} 本地不提供创建、编辑或删除裁决的入口。</p></div>
              <div className="loop-direction-choice">
                <header><div><span>AUTONOMOUS DIRECTION</span><strong>选择下一阶段方向</strong></div>{initialLoopAudit.latestDirectionChoice && <small>当前：{initialLoopDirectionLabel(initialLoopAudit.latestDirectionChoice.direction)} · {initialLoopAudit.latestDirectionChoice.reason}</small>}</header>
                <div className="loop-direction-options">{initialLoopAudit.directionOptions.map((option) => <button type="button" key={option.direction} className={loopDirectionDraft === option.direction ? "selected" : ""} onClick={() => setLoopDirectionDraft(option.direction)} disabled={!initialLoopAudit.entryPreviewAvailable}><span>{option.recommended ? "当前推荐" : "备选"}</span><strong>{option.label}</strong><small>{option.description}</small></button>)}</div>
                <label><span>为什么选择这个方向</span><input value={loopDirectionReason} onChange={(event) => setLoopDirectionReason(event.target.value)} placeholder="写下资源、证据或长期目标上的理由" disabled={!initialLoopAudit.entryPreviewAvailable} /></label>
                <footer><span>只保存玩家意图，不自动改点位、路线或抛投。</span><button type="button" disabled={!initialLoopAudit.entryPreviewAvailable || loopDirectionReason.trim().length < 4} onClick={() => onChooseInitialLoopDirection(loopDirectionDraft, loopDirectionReason)}>保存自主方向</button></footer>
              </div>
            </section>
            <section className={`v7-content-audit ${v7ContentAudit.stage}`} aria-label="V7 内容量与策略扩展审计">
              <header>
                <div><span>V7 CONTENT AUDIT</span><strong>内容量与策略扩展，不按小时数结算</strong></div>
                <b>{v7ContentAudit.stage === "stop-condition-risk" ? `停止风险 ${v7ContentAudit.counts.triggeredStopConditions}` : v7ContentAudit.stage === "runtime-package-ready" ? "运行候选包已齐" : "运行证据收集中"}</b>
              </header>
              <p>{v7ContentAudit.summary}</p>
              <div className="v7-audit-summary">
                <article><span>最小内容面</span><strong>{v7ContentAudit.counts.minimumSurfaceCandidates}/{v7ContentAudit.minimumSurface.length}</strong><small>正式内容仍待制作</small></article>
                <article><span>核心情景</span><strong>{v7ContentAudit.counts.coreScenarioCandidates}/{v7ContentAudit.coreScenarios.length}</strong><small>只读真实 Session 链</small></article>
                <article><span>停止风险</span><strong>{v7ContentAudit.counts.triggeredStopConditions}</strong><small>出现即暂停扩量</small></article>
                <article><span>外部证据债</span><strong>{v7ContentAudit.counts.playerStudyDebts}</strong><small>当前固定 not-validated</small></article>
              </div>
              <section className={`v7-formal-source-audit ${v7FormalContentSources.stage}`} aria-label="V7 正式内容来源与缺口">
                <header>
                  <div><span>FORMAL CONTENT SOURCES · MANIFEST {v7FormalContentSources.manifestVersion}</span><strong>正式主题、鱼种与经济来源清单</strong></div>
                  <b>{v7FormalContentSources.counts.formalReady}/{v7FormalContentSources.counts.packages} 正式就绪</b>
                </header>
                <p>{v7FormalContentSources.summary}</p>
                <div className="v7-formal-source-summary">
                  <span>来源已识别 <b>{v7FormalContentSources.counts.sourcesIdentified}/{v7FormalContentSources.counts.packages}</b></span>
                  <span>候选来源定位 <b>{v7FormalContentSources.counts.candidateBindings}</b></span>
                  <span>字段已映射 <b>{v7FormalContentSources.counts.fieldsMapped}/{v7FormalContentSources.counts.fieldsRequired}</b></span>
                  <span>待评审冲突 <b>{v7FormalContentSources.counts.reviewConflicts}</b></span>
                  <span>口径裁决 <b>{v7FormalContentDecisions.counts.approved}/{v7FormalContentDecisions.counts.required}</b></span>
                  <span>校准选择 <b>{v7FormalCalibrationSelection.selectedFields.length}/{v7FormalCalibrationSelection.eligibleCandidateFields.length}</b></span>
                  <span>完整性错误 <b>{v7FormalContentSources.integrityErrors.length}</b></span>
                  <span>运行数据 <b>{v7FormalContentSources.runtimeDataState === "seed-data" ? "seed 探针" : "来源未证明"}</b></span>
                </div>
                <div className="v7-formal-source-packages">
                  {v7FormalContentSources.packages.map((item) => <article key={item.id} className={item.sourceState}>
                    <header><div><span>{v7FormalSourceStateLabel(item.sourceState)}</span><strong>{item.label}</strong></div><b>{item.valueState}</b></header>
                    <p>{item.summary}</p>
                    <div><span>缺失字段 {item.missingFields.length}</span><strong>{item.missingFields.slice(0, 4).map(v7FormalFieldLabel).join(" · ")}{item.missingFields.length > 4 ? ` · +${item.missingFields.length - 4}` : ""}</strong></div>
                    {item.fieldBindings[0] && <div className="v7-candidate-binding"><span>候选来源定位 {item.candidateBindingCount}</span><strong>{item.fieldBindings[0].sourceRange} · r{item.fieldBindings[0].sourceRevision}</strong><small>{item.fieldBindings[0].observedValueSummary}</small></div>}
                    {item.sourceConflicts.length > 0 && <div className="v7-source-conflict"><span>待评审冲突 {item.sourceConflicts.length}</span><strong>{item.sourceConflicts[0].summary}</strong></div>}
                    <footer><span>{item.sourceIds.length} 个已登记引用</span><small>下一门：{item.activationGates[0]}</small></footer>
                  </article>)}
                </div>
                <section className={`v7-formal-decisions ${v7FormalContentDecisions.stage}`} aria-label="V7 正式内容口径裁决">
                  <header>
                    <div><span>AUTHORIZED DECISION CONTRACTS</span><strong>基准 profile 与单位分账 · 只读结果</strong></div>
                    <b>{v7FormalContentDecisions.counts.approved}/{v7FormalContentDecisions.counts.required} 授权通过</b>
                  </header>
                  <p>{v7FormalContentDecisions.summary}</p>
                  <div className="v7-formal-decision-grid">
                    {v7FormalContentDecisions.decisions.map((decision) => <article key={decision.kind} className={decision.state}>
                      <header><div><span>{decision.kind}</span><strong>{decision.label}</strong></div><b>{v7FormalDecisionStateLabel(decision.state)}</b></header>
                      <p>{decision.latestResult ? `${decision.latestResult.authorityName} · ${decision.latestResult.rationale}` : decision.nextGate}</p>
                      <div><span>绑定冲突</span><strong>{decision.conflictIds.join(" · ")}</strong></div>
                      <div><span>影响候选字段</span><strong>{decision.affectedFieldIds.map(v7FormalFieldLabel).join(" · ")}</strong></div>
                      {decision.latestResult
                        ? <small>批准 {decision.latestResult.approvalRef} · 生效 {decision.latestResult.effectiveVersion ?? "无"} · 结果 {decision.latestResult.resultId}</small>
                        : <small>{decision.sourceRefs.length} 个精确 revision/range 待授权绑定 · 本地不可创建结果</small>}
                      {decision.issue && <small className="issue">{decision.issue}</small>}
                    </article>)}
                  </div>
                  <footer><ShieldCheck size={14} /><p>裁决只能解除已登记冲突；即使两项通过，6 条绑定仍保持 candidate，必须另行选择 calibrating 字段。本地没有创建、编辑、批准或激活入口。</p></footer>
                </section>
                <section className={`v7-calibration-selection ${v7FormalCalibrationSelection.stage}`} aria-label="V7 正式内容校准选择">
                  <header>
                    <div><span>CALIBRATING SELECTION · READ ONLY</span><strong>只选择内部校准字段，不改写正式清单</strong></div>
                    <b>{v7FormalCalibrationStageLabel(v7FormalCalibrationSelection.stage)}</b>
                  </header>
                  <p>{v7FormalCalibrationSelection.summary}</p>
                  <div className="v7-calibration-gates">
                    <span className={v7FormalCalibrationSelection.decisionContext.ready ? "met" : "pending"}>两个当前授权裁决</span>
                    <span className="pending">6–8 个标准 Session</span>
                    <span className="pending">独立玩家研究结果</span>
                    <span className="pending">停止线为 0</span>
                  </div>
                  {v7FormalCalibrationSelection.latestSelection && <article>
                    <div><span>{v7FormalCalibrationSelection.latestSelection.authorityName}</span><strong>{v7FormalCalibrationSelection.latestSelection.calibrationVersion}</strong></div>
                    <b>{v7FormalCalibrationSelection.selectedFields.length} 个字段 · {v7FormalCalibrationSelection.latestSelection.evidenceSnapshot.standardSessionEvidenceIds.length} 个标准 Session</b>
                    <small>selection {v7FormalCalibrationSelection.latestSelection.selectionId} · {v7FormalCalibrationSelection.latestSelection.approvalRef}</small>
                  </article>}
                  {v7FormalCalibrationSelection.issue && <small className="issue">{v7FormalCalibrationSelection.issue}</small>}
                  <footer><ShieldCheck size={14} /><p>可选范围严格限于当前 6 条 candidate；主题、鱼种 roster、钩牢、张力与恢复等 source gap 不能被加入。本地没有生成、编辑或提交 selection 的入口。</p></footer>
                </section>
                <section className={`v7-calibration-evidence ${v7FormalCalibrationEvidence.stage}`} aria-label="V7 正式内容校准证据">
                  <header>
                    <div><span>CALIBRATION EVIDENCE · INDEPENDENT REVIEW</span><strong>逐字段冻结原始分布，不用平均感受代替证据</strong></div>
                    <b>{v7FormalCalibrationEvidenceStageLabel(v7FormalCalibrationEvidence.stage)}</b>
                  </header>
                  <p>{v7FormalCalibrationEvidence.summary}</p>
                  <div className="v7-calibration-evidence-counts">
                    <span>已选字段 <b>{v7FormalCalibrationEvidence.selectedFields.length}</b></span>
                    <span>证据包 <b>{v7FormalCalibrationEvidence.evidencedFields.length}</b></span>
                    <span>独立复核 <b>{v7FormalCalibrationEvidence.independentlyReviewedFields.length}</b></span>
                    <span>正式状态 <b>{v7FormalCalibrationEvidence.validationStatus}</b></span>
                  </div>
                  {v7FormalCalibrationEvidence.latestReview && <article>
                    <div><span>{v7FormalCalibrationEvidence.latestReview.authorityName}</span><strong>{v7FormalCalibrationEvidence.latestReview.verdict}</strong></div>
                    <b>{v7FormalCalibrationEvidence.latestReview.fieldResults.length} 个字段</b>
                    <small>review {v7FormalCalibrationEvidence.latestReview.resultId} · {v7FormalCalibrationEvidence.latestReview.reviewRef}</small>
                  </article>}
                  {v7FormalCalibrationEvidence.issue && <small className="issue">{v7FormalCalibrationEvidence.issue}</small>}
                  <footer><ShieldCheck size={14} /><p>每包必须保存目标/假设、revision、环境与版本、熟练度/路线/Session 分组、样本与剔除、原始分布、预注册门槛、结论、风险和负责人。本地没有生成或批准入口；复核通过也只进入正式配置评审。</p></footer>
                </section>
                <section className={`v7-formal-release ${v7FormalConfigRelease.stage}`} aria-label="V7 正式配置发布清单">
                  <header>
                    <div><span>VALIDATED → ACTIVE · SIGNED RELEASE</span><strong>完整三包、双评审、灰度与回滚缺一不可</strong></div>
                    <b>{v7FormalConfigReleaseStageLabel(v7FormalConfigRelease.stage)}</b>
                  </header>
                  <p>{v7FormalConfigRelease.summary}</p>
                  <div className="v7-formal-release-gates">
                    <span className={v7FormalCalibrationEvidence.stage === "independently-reviewed-awaiting-config-release" ? "met" : "pending"}>逐字段独立复核</span>
                    <span className={v7FormalConfigRelease.formalReadyPackages === v7FormalConfigRelease.formalRequiredPackages ? "met" : "pending"}>正式内容包 {v7FormalConfigRelease.formalReadyPackages}/{v7FormalConfigRelease.formalRequiredPackages}</span>
                    <span className={v7FormalConfigRelease.latestRelease ? "met" : "pending"}>产品 + 数值 + 发布批准</span>
                    <span className={v7FormalConfigRelease.latestRelease ? "met" : "pending"}>九条停止线 + 回滚</span>
                  </div>
                  {v7FormalConfigRelease.latestRelease && <article>
                    <div><span>{v7FormalConfigRelease.latestRelease.authorityName}</span><strong>{v7FormalConfigRelease.latestRelease.releaseVersion}</strong></div>
                    <b>{v7FormalConfigRelease.releasedFields.length} 个字段 · {v7FormalConfigRelease.latestRelease.rolloutPlan.stages.length} 段灰度</b>
                    <small>release {v7FormalConfigRelease.latestRelease.releaseId} · effective {v7FormalConfigRelease.latestRelease.effectiveVersion} · {v7FormalConfigRelease.activationStatus}</small>
                  </article>}
                  {v7FormalConfigRelease.issue && <small className="issue">{v7FormalConfigRelease.issue}</small>}
                  <footer><ShieldCheck size={14} /><p>目标 manifest 必须先消除所有 source gap、candidate、空白字段、未决冲突和历史默认。签名清单只授权部署；没有可信部署回执时，客户端仍为 not-active，不替换 seed 或玩家运行配置。</p></footer>
                </section>
                <section className={`v7-formal-deployment ${v7FormalDeployment.stage}`} aria-label="V7 正式配置部署回执">
                  <header>
                    <div><span>DEPLOYMENT RECEIPTS · ROLLOUT LEDGER</span><strong>阶段顺序、观察窗口、停止线与回滚共同决定 active</strong></div>
                    <b>{v7FormalDeploymentStageLabel(v7FormalDeployment.stage)}</b>
                  </header>
                  <p>{v7FormalDeployment.summary}</p>
                  <div className="v7-formal-deployment-counts">
                    <span>灰度阶段 <b>{v7FormalDeployment.completedStages}/{v7FormalDeployment.totalStages}</b></span>
                    <span>active 受众 <b>{v7FormalDeployment.activeAudiencePercent}%</b></span>
                    <span>active 字段 <b>{v7FormalDeployment.activeFields.length}</b></span>
                    <span>发布状态 <b>{v7FormalDeployment.validationStatus}</b></span>
                  </div>
                  {v7FormalDeployment.latestReceipt && <article>
                    <div><span>{v7FormalDeployment.latestReceipt.authorityName}</span><strong>{v7FormalDeployment.latestReceipt.rolloutStageId} · {v7FormalDeployment.latestReceipt.outcome}</strong></div>
                    <b>{v7FormalDeployment.latestReceipt.audiencePercent}% · {v7FormalDeployment.latestReceipt.deploymentRevision}</b>
                    <small>receipt {v7FormalDeployment.latestReceipt.receiptId} · 停止线 {v7FormalDeployment.triggeredStopConditionIds.length}</small>
                  </article>}
                  {v7FormalDeployment.issue && <small className="issue">{v7FormalDeployment.issue}</small>}
                  <footer><ShieldCheck size={14} /><p>每个阶段必须精确绑定 release 指纹、部署制品、全部字段 revision、签名受众比例、完整观察窗口和九条停止线。命中停止线只能 held 或 rolled-back；本地没有生成、跳级或改写回执的入口。</p></footer>
                </section>
                <section className={`v7-runtime-config ${v7FormalRuntimeConfig.stage}`} aria-label="V7 运行配置来源解析">
                  <header>
                    <div><span>RUNTIME CONFIG RESOLUTION · PROVENANCE</span><strong>匿名受众证明决定目标配置读取权</strong></div>
                    <b>{v7FormalRuntimeConfigStageLabel(v7FormalRuntimeConfig.stage)}</b>
                  </header>
                  <p>{v7FormalRuntimeConfig.summary}</p>
                  <div className="v7-runtime-config-facts">
                    <span>读取权限 <b>{v7FormalRuntimeConfig.readAuthorization}</b></span>
                    <span>受众状态 <b>{v7FormalRuntimeConfig.audienceState}</b></span>
                    <span>配置来源 <b>{v7FormalRuntimeConfig.provenance.source}</b></span>
                    <span>revision <b>{v7FormalRuntimeConfig.provenance.configRevision}</b></span>
                  </div>
                  <article>
                    <div><span>CONFIG ARTIFACT</span><strong>{v7FormalRuntimeConfig.provenance.configArtifactRef}</strong></div>
                    <b>{v7FormalRuntimeConfig.provenance.fieldRevisions.length} 个 active 字段</b>
                    <small>release {v7FormalRuntimeConfig.provenance.releaseId ?? "none"} · receipt {v7FormalRuntimeConfig.provenance.deploymentReceiptId ?? "none"} · assignment {v7FormalRuntimeConfig.provenance.audienceAssignmentId ?? "none"}</small>
                  </article>
                  <article aria-label="V7 配置正文物化">
                    <div><span>SIGNED ARTIFACT · ATOMIC MATERIALIZATION</span><strong>{v7FormalRuntimeMaterialization.artifact?.artifactId ?? "无外部正式正文"}</strong></div>
                    <b>{v7FormalRuntimeMaterialization.values ? "6/6 已物化" : "0/6 已物化"}</b>
                    <small>{v7FormalRuntimeMaterialization.stage} · requested {v7FormalRuntimeMaterialization.requestedSource} · applied {v7FormalRuntimeMaterialization.appliedSource}</small>
                    <small>{v7FormalRuntimeMaterialization.summary}</small>
                  </article>
                  <article aria-label="V7 Session 配置来源">
                    <div><span>LATEST SESSION · FROZEN PROVENANCE</span><strong>{latestSessionConfigSnapshot?.configArtifactRef ?? "等待首个绑定 Session"}</strong></div>
                    <b>{latestSessionConfigSnapshot ? `${latestSessionConfigSnapshot.fieldReads.length} 个字段引用` : "尚无快照"}</b>
                    <small>{latestSessionConfigSnapshot
                      ? `${latestSessionConfigSnapshot.source} · ${latestSessionConfigSnapshot.configRevision} · ${latestSessionConfigSnapshot.snapshotFingerprint}`
                      : "进入水域或换路线时解析一次；结算证据只复制开始时的配置，不读取之后的新状态。"}</small>
                    <small>consumer view · {activeV7RuntimeView.appliedSource} · {activeV7RuntimeView.values ? "6/6 values loaded" : "seed fallback"}{activeV7RuntimeView.integrityIssue ? ` · ${activeV7RuntimeView.integrityIssue}` : ""}</small>
                  </article>
                  {v7FormalRuntimeConfig.issue && <small className="issue">{v7FormalRuntimeConfig.issue}</small>}
                  <footer><ShieldCheck size={14} /><p>客户端只保存匿名 subject hash 与 0–9999 分桶证明，不保存原始账户或设备标识。未命中、过期、held 后新证明、rolled-back 或回执链失效时，目标 manifest 读取权立即关闭并回退到带指纹的上一可信 revision。</p></footer>
                </section>
                <section className={`v7-runtime-config ${v7RuntimeTelemetry.stage}`} aria-label="V7 Session 运行遥测">
                  <header>
                    <div><span>SESSION TELEMETRY · TRUSTED AGGREGATE</span><strong>客户端观测与停止线结论分离</strong></div>
                    <b>{v7RuntimeTelemetryStageLabel(v7RuntimeTelemetry.stage)}</b>
                  </header>
                  <p>{v7RuntimeTelemetry.summary}</p>
                  <div className="v7-runtime-config-facts">
                    <span>客户端观测包 <b>{v7RuntimeTelemetry.packageCount}</b></span>
                    <span>成功发出 <b>{new Set(player.v7RuntimeTelemetryUploadAttempts.filter((record) => record.outcome === "dispatched").map((record) => record.packageId)).size}</b></span>
                    <span>可信持久化 <b>{v7RuntimeTelemetry.persistedPackageCount}/{v7RuntimeTelemetry.packageCount}</b></span>
                    <span>可信停止线覆盖 <b>{v7RuntimeTelemetry.coveredStopConditionCount}/9</b></span>
                    <span>可信结果 <b>{v7RuntimeTelemetry.latestResult?.resultId ?? "none"}</b></span>
                    <span>本地放行权 <b>none</b></span>
                  </div>
                  <article aria-label="V7 遥测持久 outbox">
                    <div><span>PERSISTENT OUTBOX · HTTPS INGEST</span><strong>{v7RuntimeOutbox.endpointHost ?? "未配置外部端点"}</strong></div>
                    <b>{v7RuntimeOutboxStageLabel(v7RuntimeOutbox.stage)}</b>
                    <small>{v7RuntimeOutbox.summary}</small>
                    <small>pending {v7RuntimeOutbox.pendingPackageCount} · due {v7RuntimeOutbox.duePackageIds.length} · rejected {v7RuntimeOutbox.rejectedPackageCount} · exhausted {v7RuntimeOutbox.exhaustedPackageCount}{v7RuntimeOutbox.nextAttemptAt ? ` · next ${v7RuntimeOutbox.nextAttemptAt}` : ""}</small>
                  </article>
                  <article aria-label="V7 遥测可信同步链">
                    <div><span>SIGNED SYNC · AGGREGATE → DEPLOYMENT</span><strong>{v7RuntimeTelemetry.latestResult ? "已取得聚合" : "等待聚合窗口"}</strong></div>
                    <b>{player.v7RuntimeTelemetryAggregateResults.length} 个聚合结果 · {player.v7FormalDeploymentReceipts.length} 个部署回执</b>
                    <small>同一 endpoint 以 GET 拉取严格 wire；客户端先校验 aggregate，再把下一份 deployment decision 交给完整发布链复核。</small>
                    {telemetrySyncIssue && <small className="issue">{telemetrySyncIssue}</small>}
                  </article>
                  {v7RuntimeTelemetry.latestResult && <article>
                    <div><span>{v7RuntimeTelemetry.latestResult.authorityName}</span><strong>{v7RuntimeTelemetry.latestResult.rolloutStageId} · {v7RuntimeTelemetry.latestResult.audiencePercent}%</strong></div>
                    <b>{v7RuntimeTelemetry.latestResult.bindings.length} 个绑定 Session</b>
                    <small>release {v7RuntimeTelemetry.latestResult.releaseId} · receipt {v7RuntimeTelemetry.latestResult.deploymentReceiptId}</small>
                  </article>}
                  {v7RuntimeTelemetry.issue && <small className="issue">{v7RuntimeTelemetry.issue}</small>}
                  <footer><ShieldCheck size={14} /><p>客户端只冻结已结算 Session 的六字段消费与实际结果。只有可信服务能绑定至少三个观测包、重算指标并给出完整九条停止线；即使 monitoring-clear，是否继续灰度仍须新的部署回执。</p></footer>
                </section>
                <footer><ShieldCheck size={15} /><p>revision 325 / 6833 只表示事实源已识别，不等于字段已采用。此处没有导入、编辑或激活入口；必须补齐字段范围、状态、证据、批准与生效版本。</p></footer>
              </section>
              <div className="v7-player-study-gate">
                <header><div><span>PLAYER STUDY PACKAGE</span><strong>6–8 个标准 Session · 外部玩家样本</strong></div><b>{v7IndependentStudyLabel(v7IndependentStudy.stage)}</b></header>
                <div className="v7-study-checks">
                  <span className={v7StudyEligibility.checks.runtimeEvidencePackage ? "met" : "pending"}>运行候选 8+8</span>
                  <span className={v7StudyEligibility.checks.standardSessionWindow >= 6 ? "met" : "pending"}>标准 Session {v7StudyEligibility.checks.standardSessionWindow}/6–8</span>
                  <span className={v7StudyEligibility.checks.oldWaterReturn ? "met" : "pending"}>主动回流 + 结果</span>
                  <span className={v7StudyEligibility.checks.proofBindings ? "met" : "pending"}>MP/RP 冻结绑定</span>
                </div>
                <p>{v7StudyEligibility.reason}</p>
                {v7IndependentStudy.latestResult && <div className={`v7-independent-result ${v7IndependentStudy.stage}`}><header><div><span>READ-ONLY AGGREGATE RESULT</span><strong>{v7IndependentStudy.latestResult.authorityName} · {v7IndependentStudy.latestResult.preregistrationId}</strong></div><b>{v7IndependentStudy.latestResult.metrics.sampleCount} 个绑定样本</b></header><p>{v7IndependentStudy.summary}</p><div><span>更大更贵 <b>{Math.round(v7IndependentStudy.latestResult.metrics.biggerPricierRate * 100)}%</b></span><span>整套换装 <b>{Math.round(v7IndependentStudy.latestResult.metrics.fullSetRequiredRate * 100)}%</b></span><span>主动回流 <b>{Math.round(v7IndependentStudy.latestResult.metrics.proactiveOldWaterReturnRate * 100)}%</b></span><span>循环后继续 <b>{Math.round(v7IndependentStudy.latestResult.metrics.postLoopContinuationRate * 100)}%</b></span></div><small>{v7IndependentStudy.latestResult.resultSummary} · 结果 {v7IndependentStudy.latestResult.resultId} · 本地不能创建、编辑或删除。</small></div>}
                {latestV7StudySubmission && <div className="v7-study-submission"><div><span>样本 {latestV7StudySubmission.participantCode} · 冻结 v{latestV7StudySubmission.version} · {v7IndependentStudyLabel(v7IndependentStudy.stage)}</span><strong>{latestV7StudySubmission.snapshot.standardSessions.length} 个标准 Session · 原始风险标记 {latestV7StudySubmission.selfReportedRiskFlags.length}</strong><small>{latestV7StudySubmission.packageFingerprint} · validation 仍为 {latestV7StudySubmission.snapshot.audit.validationStatus}</small></div><button type="button" onClick={() => downloadV7PlayerStudySubmission(latestV7StudySubmission)}><Download size={15} />下载 JSON</button></div>}
                <footer><span>只用匿名样本编号；负面回答同样保留，70% 停线必须由外部多样本汇总。</span><button type="button" onClick={() => setCareerEditor("v7-study")}>{latestV7StudySubmission ? "记录新样本版本" : "记录玩家样本"}</button></footer>
              </div>
              <div className="v7-surface-ledger">
                <header><span>MINIMUM SURFACE</span><strong>八项最小可验证内容面</strong></header>
                <div>{v7ContentAudit.minimumSurface.map((item) => <article key={item.id} className={item.runtimeState}><span>{v7RuntimeStateLabel(item.runtimeState)}</span><strong>{item.label}</strong><p>{item.summary}</p><small>{item.sourceIds.length} 个运行来源 · {item.validationDebt === "player-sample" ? "待玩家样本" : item.validationDebt === "formal-content" ? "待正式内容" : "待正式内容与玩家样本"}</small></article>)}</div>
              </div>
              <div className="v7-scenario-ledger">
                <header><span>CORE SCENARIOS</span><strong>八个核心情景</strong></header>
                <div>{v7ContentAudit.coreScenarios.map((item) => <article key={item.id} className={item.runtimeState}><div><span>{v7RuntimeStateLabel(item.runtimeState)}</span><strong>{item.label}</strong></div><p>{item.summary}</p><small>{item.sourceIds.length ? `${item.sourceIds.length} 个可追溯来源` : "尚无运行来源"} · 仍非 validated</small></article>)}</div>
              </div>
              <div className="v7-stop-ledger">
                <header><span>STOP CONDITIONS</span><strong>九条停止线</strong></header>
                <div>{v7ContentAudit.stopConditions.map((item) => <article key={item.id} className={item.state}><span>{v7StopStateLabel(item.state)}</span><strong>{item.label}</strong><p>{item.summary}</p></article>)}</div>
              </div>
              <footer><ShieldCheck size={16} /><p>该面板只汇总运行证据与可信外部结果。玩家样本状态：{v7IndependentStudyLabel(v7IndependentStudy.stage)}；正式主题、鱼种与经济仍未验证，本地不能把候选升级为 V7 validated。</p></footer>
            </section>
            {careerEditor === "v7-study" && (
              <section className="career-proof-editor v7-study-editor" aria-label="记录 V7 玩家样本">
                <header><div><span>V7 PLAYER STUDY</span><strong>记录原始理解，不在本地判卷</strong></div><button type="button" onClick={() => setCareerEditor(null)} aria-label="关闭 V7 玩家样本"><X size={15} /></button></header>
                <p>请使用匿名样本编号。答案会与当前 6–8 个标准 Session、回流证据和 MP/RP 指纹一起冻结；提交仍是 `awaiting-independent-analysis`。</p>
                <div className="proof-editor-grid v7-study-form">
                  <label><span>匿名样本编号</span><input value={v7StudyDraft.participantCode} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, participantCode: event.target.value }))} placeholder="例如 P-007；不要填写姓名或联系方式" /></label>
                  <label><span>第二水域最像什么</span><select value={v7StudyDraft.secondWaterPerception} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, secondWaterPerception: event.target.value as V7PlayerStudyQuestionnaire["secondWaterPerception"] }))}><option value="different-problems">不同问题与新策略</option><option value="mixed">既有新问题，也像数值升级</option><option value="bigger-pricier">主要是鱼更大、东西更贵</option></select></label>
                  <label className="wide"><span>为什么这样理解第二水域</span><textarea value={v7StudyDraft.secondWaterExplanation} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, secondWaterExplanation: event.target.value }))} placeholder="请用自己的话说明搜索、呈现、结构风险或装备压力" /></label>
                  <label><span>普通 W5 是否必须整套换装</span><select value={v7StudyDraft.fullSetPerception} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, fullSetPerception: event.target.value as V7PlayerStudyQuestionnaire["fullSetPerception"] }))}><option value="not-required">不需要，局部方案可成立</option><option value="unsure">不确定</option><option value="required">需要整套换装</option></select></label>
                  <label><span>主要选择路线</span><select value={v7StudyDraft.routeChoice} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, routeChoice: event.target.value as VenueRouteId }))}><option value="familiar">熟悉鱼经营</option><option value="open-lure">开阔边缘路亚</option><option value="cover-attack">遮蔽物猛攻</option></select></label>
                  <label className="wide"><span>如何解释一次 revision / phase 修正</span><textarea value={v7StudyDraft.revisionExplanation} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, revisionExplanation: event.target.value }))} placeholder="说明旧判断为什么失效，以及本次只改了什么" /></label>
                  <label className="wide"><span>这条路线的收益与代价</span><textarea value={v7StudyDraft.routeTradeoffExplanation} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, routeTradeoffExplanation: event.target.value }))} placeholder="不要只写强或弱；说明时间、成本、成功率和身份上的取舍" /></label>
                  <label><span>主动回旧场的原因</span><select value={v7StudyDraft.oldWaterReturnReason} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, oldWaterReturnReason: event.target.value as V7PlayerStudyQuestionnaire["oldWaterReturnReason"] }))}><option value="mastery">探索或专精</option><option value="conditions">特殊环境条件</option><option value="recovery">资源恢复</option><option value="collection">收藏或纪录</option><option value="orders">订单机会</option><option value="new-water-blocked">新场无法继续</option><option value="other">其他自主理由</option></select></label>
                  <label><span>6–8 个 Session 的节奏</span><select value={v7StudyDraft.sessionPacing} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, sessionPacing: event.target.value as V7PlayerStudyQuestionnaire["sessionPacing"] }))}><option value="balanced">节奏合适</option><option value="too-short">太短，内容未展开</option><option value="repetitive">重复感明显</option><option value="too-long">太长或负担过高</option></select></label>
                  <label className="wide"><span>为什么回旧场</span><textarea value={v7StudyDraft.oldWaterReturnExplanation} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, oldWaterReturnExplanation: event.target.value }))} placeholder="说明是恢复、条件、专精、收藏还是因为新场不可玩" /></label>
                  <label><span>完成循环材料后最想做什么</span><select value={v7StudyDraft.postLoopGoal} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, postLoopGoal: event.target.value as V7PlayerStudyQuestionnaire["postLoopGoal"] }))}><option value="stable">稳定经营</option><option value="w5-mastery">W5 掌握</option><option value="cover-pursuit">猛攻搏金</option><option value="old-venue-return">旧场回流</option><option value="career-identity">生涯身份</option><option value="daily-only">只知道清每日</option><option value="mainline-only">只知道追下一主线</option></select></label>
                  <label><span>为什么选择这个目标</span><textarea value={v7StudyDraft.postLoopGoalExplanation} onChange={(event) => setV7StudyDraft((draft) => ({ ...draft, postLoopGoalExplanation: event.target.value }))} placeholder="说明下一阶段吸引你的具体价值" /></label>
                </div>
                <footer><span>{v7StudyEligibility.reason} 提交不会改变 V7 的 not-validated 状态。</span><button type="button" className="water-primary" disabled={!v7StudyEligibility.eligible} onClick={() => { onSubmitV7PlayerStudy(v7StudyDraft); setCareerEditor(null); }}>冻结玩家样本 v{v7StudyEligibility.nextVersion}</button></footer>
              </section>
            )}
            {careerEditor === "migration" && (
              <section className="career-proof-editor" aria-label="记录迁移对照">
                <header><div><span>MP EVIDENCE NOTE</span><strong>旧假设 → 单变量调整 → 新结果</strong></div><button type="button" onClick={() => setCareerEditor(null)} aria-label="关闭迁移对照"><X size={15} /></button></header>
                <p>这是玩家证据笔记，不是任务。两条证据必须有先后关系，并发生区域、revision 或 phase 变化。</p>
                <div className="proof-editor-grid">
                  <label><span>基线证据</span><select value={comparisonDraft.baselineEvidenceId} onChange={(event) => setComparisonDraft((draft) => ({ ...draft, baselineEvidenceId: event.target.value }))}><option value="">选择较早证据</option>{orderedW5Evidence.map((evidence) => <option key={evidence.id} value={evidence.id}>{evidence.pointName} · {evidence.ecologyPhase} · {evidence.outcome === "landed" ? "上岸" : "失败"}</option>)}</select></label>
                  <label><span>新结果证据</span><select value={comparisonDraft.resultEvidenceId} onChange={(event) => setComparisonDraft((draft) => ({ ...draft, resultEvidenceId: event.target.value }))}><option value="">选择较晚证据</option>{orderedW5Evidence.map((evidence) => <option key={evidence.id} value={evidence.id}>{evidence.pointName} · {evidence.ecologyPhase} · {evidence.outcome === "landed" ? "上岸" : "失败"}</option>)}</select></label>
                  <label><span>当前目标</span><input value={comparisonDraft.target} onChange={(event) => setComparisonDraft((draft) => ({ ...draft, target: event.target.value }))} placeholder="例如：在新 phase 找回普通目标鱼" /></label>
                  <label><span>只改一个主变量</span><select value={comparisonDraft.mainVariable} onChange={(event) => setComparisonDraft((draft) => ({ ...draft, mainVariable: event.target.value as MigrationMainVariable }))}><option value="region">区域</option><option value="presentation">呈现节奏</option><option value="route">路线</option><option value="phase-response">phase 应对</option></select></label>
                  <label><span>原来的假设</span><textarea value={comparisonDraft.oldHypothesis} onChange={(event) => setComparisonDraft((draft) => ({ ...draft, oldHypothesis: event.target.value }))} placeholder="写下当时为什么认为旧方案会成立" /></label>
                  <label><span>本次调整</span><textarea value={comparisonDraft.adjustment} onChange={(event) => setComparisonDraft((draft) => ({ ...draft, adjustment: event.target.value }))} placeholder="只描述所选主变量如何改变" /></label>
                  <label className="wide"><span>如何解释新结果</span><textarea value={comparisonDraft.resultInterpretation} onChange={(event) => setComparisonDraft((draft) => ({ ...draft, resultInterpretation: event.target.value }))} placeholder="说明结果支持或否定了什么，不把单次鱼获写成永久答案" /></label>
                </div>
                <footer><span>{comparisonBaseline && comparisonResult ? comparisonContextChanged ? "上下文变化成立；仍需保证新结果晚于基线。" : "两条证据没有区域 / phase / revision 变化。" : "先选择一条基线和一条新结果。"}</span><button type="button" className="water-primary" disabled={!comparisonReady} onClick={() => { onSaveMigrationComparison(comparisonDraft); setCareerEditor(null); }}>保存证据对照</button></footer>
              </section>
            )}
            {careerEditor === "route" && (
              <section className="career-proof-editor" aria-label="记录路线复述">
                <header><div><span>RP SELF EXPLANATION</span><strong>用自己的话说明路线</strong></div><button type="button" onClick={() => setCareerEditor(null)} aria-label="关闭路线复述"><X size={15} /></button></header>
                <p>系统只检查是否基于真实 Session 且三部分都已填写，不替玩家判定内容正确，也不发任务奖励。</p>
                <div className="proof-editor-grid">
                  <label><span>路线</span><select value={reflectionDraft.routeId} onChange={(event) => setReflectionDraft((draft) => ({ ...draft, routeId: event.target.value as VenueRouteId }))}><option value="open-lure">开阔边缘路亚</option><option value="cover-attack">遮蔽物猛攻</option></select></label>
                  <label><span>下一方向</span><select value={reflectionDraft.nextDirection} onChange={(event) => setReflectionDraft((draft) => ({ ...draft, nextDirection: event.target.value as typeof draft.nextDirection }))}><option value="continue">继续经营</option><option value="record">追纪录</option><option value="switch">换路线</option><option value="return">回流旧场</option></select></label>
                  <label><span>这条路线的收益</span><textarea value={reflectionDraft.benefit} onChange={(event) => setReflectionDraft((draft) => ({ ...draft, benefit: event.target.value }))} placeholder="不要只写收益高；说明靠什么成立" /></label>
                  <label><span>主要风险</span><textarea value={reflectionDraft.risk} onChange={(event) => setReflectionDraft((draft) => ({ ...draft, risk: event.target.value }))} placeholder="说明会在哪种条件下失效或亏损" /></label>
                  <label className="wide"><span>适用目标</span><textarea value={reflectionDraft.suitableTarget} onChange={(event) => setReflectionDraft((draft) => ({ ...draft, suitableTarget: event.target.value }))} placeholder="说明适合普通目标、搜索、纪录或恢复中的哪一种" /></label>
                </div>
                <footer><span>{orderedW5Evidence.some((evidence) => evidence.routeId === reflectionDraft.routeId) ? "已找到该路线的真实 Session。" : "该路线尚无真实 Session，不能保存复述。"}</span><button type="button" className="water-primary" disabled={!reflectionReady} onClick={() => { onSaveRouteReflection(reflectionDraft); setCareerEditor(null); }}>保存玩家自述</button></footer>
              </section>
            )}
            <section className="career-evidence-ledger">
              <header><span>SESSION EVIDENCE</span><strong>{player.sessionEvidence.length} 条真实复盘</strong></header>
              {player.sessionEvidence.slice(0, 4).map((evidence) => (
                <article key={evidence.id} className={evidence.outcome}>
                  <div><span>{evidence.outcome === "landed" ? "已证明" : "待修正"}</span><strong>{evidence.venueName} · {evidence.pointName}</strong></div>
                  <p>{evidence.outcome === "landed" ? `${evidence.displayQuality ?? ""}${evidence.speciesName ?? "鱼获"} · ${evidence.weightKg ?? "—"} kg` : evidence.failureType}</p>
                  <small>{evidence.primaryContribution}</small>
                  <b>{evidence.routeLabel} · {evidence.ecologyPhase} · 净 LOOP {evidence.sessionNetLoop ?? "待记账"}</b>
                </article>
              ))}
              {!player.sessionEvidence.length && <p>尚无正式 Session 证据。成功与失败都会在这里保留原因链，而不是只累计次数。</p>}
            </section>
          </div>
        )}
      </section>

      <aside className="journal-page-inspector">
        <p>CONTEXT INSPECTOR</p>
        <h3>{page === "tackle" ? "短板与储备" : page === "creel" ? "保护与循环账" : page === "career" ? "最近的能力证据" : "变化与下一步"}</h3>
        {page === "tackle" ? (
          <>
            <div className="tackle-budget-inspector">
              <span>购买后余额</span><strong>{formatNumber(selectedBudget.remainingGold)}</strong>
              <small>{selectedBudget.purchasePrice > 0 ? `本次总价 ${selectedBudget.purchasePrice}` : "已持有，应用不扣款"}</small>
            </div>
            <div className={`reserve-check ${selectedBudget.meetsOr ? "safe" : selectedBudget.meetsBrp ? "warning" : "blocked"}`}>
              <strong>OR {selectedBudget.operatingReserve} / BRP {selectedBudget.baselineRecoveryPack}</strong>
              <span>{selectedBudget.meetsOr ? `高于运营储备，预计仍可尝试 ${selectedBudget.estimatedAttemptsAfterPurchase} 次` : selectedBudget.meetsBrp ? "低于运营储备；保留基础恢复，但建议试用或低成本路线" : "将跌破基础恢复包，不建议购买"}</span>
              <small>当前 seed 运行探针，不代表正式经济定价。</small>
            </div>
            <div className="evidence-insight"><span>历史证据</span><p>{plan?.evidenceSummary ?? "尚无压力记录；可以先使用持有方案建立样本。"}</p></div>
          </>
        ) : page === "creel" ? (
          <>
            <div className={`reserve-check ${saleSummary.saleable.length ? "safe" : "warning"}`}>
              <strong>{saleSummary.saleable.length} 条可出售 · {saleSummary.totalGold} LOOP</strong>
              <span>{saleSummary.protected.length} 条受保护，批量出售会自动排除</span>
              <small>DAILY 订单增量与鱼本身基础售价分账，不重复计算。</small>
            </div>
            <div className="evidence-insight"><span>处理原则</span><p>保留纪录、身份、首次样本和当前订单鱼；普通鱼可进入常规市场，继续为下一次尝试提供循环资源。</p></div>
          </>
        ) : page === "career" ? (
          <>
            <div className={`resume-insight ${latestEvidence?.outcome === "failed" ? "changed" : "ready"}`}>
              <strong>{latestEvidence ? latestEvidence.outcome === "landed" ? "最近一次已形成证明" : "最近一次留下可修正证据" : "等待首次 Session 证据"}</strong>
              <span>{latestEvidence?.primaryContribution ?? "上岸和失败都会记录同一条原因链。"}</span>
              <span>{latestEvidence?.nextAction ?? "先完成一次真实作钓结果。"}</span>
            </div>
            <div className="evidence-insight"><span>MP / RP</span><p>{secondVenueProof.migration.summary} {secondVenueProof.route.summary}</p></div>
            <div className="evidence-insight"><span>初始循环审计</span><p>{initialLoopAudit.summary}</p></div>
          </>
        ) : (
          <>
            <div className={`resume-insight ${resumeTone}`}>
              <strong>{resume?.label ?? "建立当前计划"}</strong>
              {(resume?.changedSince.length ? resume.changedSince : ["还没有保存过本水域的生态快照。"] ).map((change) => <span key={change}>{change}</span>)}
            </div>
            <div className="evidence-insight"><span>证据快照</span><p>{plan?.evidenceSummary ?? "尚未保存证据；进入水域后先观察环境、结构与渔获样本。"}</p></div>
          </>
        )}
        <div className="resource-insight"><span>可用资源</span><strong><Coins size={14} />{formatNumber(player.gold)}<Ticket size={14} />{player.tickets}<Zap size={14} />{player.stamina}</strong></div>
      </aside>

      <footer className="journal-page-actions">
        <span>{page === "tackle" ? `确认后返回 ${venueName} · ${pointName}，不自动抛投。` : page === "creel" ? "出售只结算 LOOP 基础售价；受保护鱼不会被静默处理。" : resume?.action === "recover" ? "当前计划被资源条件阻断，先在营地确认恢复方式。" : "动作会回到同一个水域上下文，不会丢失点位、图层与路线。"}</span>
        <button type="button" className="water-link-button" onClick={onAdjust}>{page === "tackle" ? "取消并返回原计划" : "返回水域调整"}</button>
        {page === "tackle" ? (
          <button type="button" className="water-primary" onClick={() => onRequestTackle(selectedTackle.id)} disabled={selectedBudget.remainingGold < 0}><ShoppingBag size={17} />{selectedOwned ? "应用持有方案" : "查看购买确认"}</button>
        ) : page === "creel" ? (
          <button type="button" className="water-primary" onClick={onOpenCreelSale} disabled={saleSummary.saleable.length === 0}><Coins size={17} />查看常规出售确认</button>
        ) : (
          <button type="button" className="water-primary" onClick={resume?.action === "recover" ? onRecover : onContinue}>{resume?.label ?? "开始建立计划"}<ChevronRight size={17} /></button>
        )}
      </footer>
    </section>
  );
}

function tackleSolution(strategy: Strategy) {
  if (strategy === "稳健") {
    return {
      label: "开阔边缘搜索",
      improvement: "拟饵工作层、覆盖节奏与有效回收窗口",
      tradeoff: "高负载控鱼与贴障耐磨不占优",
      reuse: "复用现有轮座与通用线杯；替换路亚工作组"
    };
  }
  if (strategy === "猛攻") {
    return {
      label: "遮蔽物控制",
      improvement: "耐磨、转向与近岸横向控鱼余量",
      tradeoff: "自重、成本与开阔水搜索效率下降",
      reuse: "复用承载部件；替换耐磨线与贴障末端"
    };
  }
  return {
    label: "经济通用恢复",
    improvement: "低成本复用、维修余量与熟悉鱼经营",
    tradeoff: "目标纯度与极限个体上限较低",
    reuse: "沿用当前竿轮线；只补基础末端与常用饵"
  };
}

function AdventureSettlementModal({
  settlement,
  onContinue,
  onCreel,
  onTackle,
  onMove,
  onExit,
  onRecovery
}: {
  settlement: AdventureSettlement;
  onContinue: () => void;
  onCreel: () => void;
  onTackle: () => void;
  onMove: () => void;
  onExit: () => void;
  onRecovery: (action: RecoveryDecisionAction) => void;
}) {
  const success = settlement.kind === "success";
  return (
    <div className="journal-modal-backdrop settlement-backdrop" role="presentation">
      <section className={`adventure-settlement ${settlement.kind}`} role="dialog" aria-modal="true" aria-labelledby="settlement-title">
        <header>
          <p>{success ? "LANDED · RESULT REVEAL" : "ATTEMPT ENDED · CAUSE CHAIN"}</p>
          <span>{settlement.venueName} · {settlement.pointName} · {settlement.routeLabel}</span>
          <h2 id="settlement-title" className={settlement.title.length > 18 ? "long-title" : undefined}>{settlement.title}</h2>
          {success && settlement.fish && <strong>{settlement.fish.weightKg} kg · {settlement.fish.displayQuality} · 基础售价 {settlement.fish.price} LOOP</strong>}
        </header>

        <div className="settlement-beats">
          <article className="primary">
            <span>{success ? "关键做对之处" : "主要原因"}</span>
            <strong>{success ? settlement.primaryContribution : settlement.primaryCause}</strong>
          </article>
          <article>
            <span>贡献因素</span>
            {settlement.contributionFactors.slice(0, 2).map((factor) => <small key={factor}>{factor}</small>)}
          </article>
          <article>
            <span>{success ? "鱼获 / 知识意义" : "可执行建议"}</span>
            <strong>{settlement.operationAdvice}</strong>
            {settlement.configurationAdvice && <small>配置建议：{settlement.configurationAdvice}</small>}
          </article>
          <article>
            <span>重试与事件</span>
            <small>{settlement.retryCost}</small>
            <strong>{settlement.eventRetained ? "当前点位计划与证据仍保留" : "当前事件已结束"}</strong>
          </article>
        </div>

        {!success && settlement.recovery && <section className="w5-recovery-decision" aria-label="经营失败后的恢复选择">
          <header><div><span>RECOVERY DECISION</span><strong>这次损失后，怎样保住下一轮选择权？</strong></div><p>{settlement.recovery.recommendationReason}</p></header>
          <dl><div><dt>当前储备</dt><dd>{settlement.recovery.gold}</dd></div><div><dt>BRP / OR</dt><dd>{settlement.recovery.baselineRecoveryPack} / {settlement.recovery.operatingReserve}</dd></div><div><dt>当前拟饵</dt><dd>{settlement.recovery.currentLureQuantity ?? "传统路线"}</dd></div><div><dt>维修账</dt><dd>预留 {settlement.recovery.maintenanceReserve} · 实付 {settlement.recovery.actualRepairPaid || "未发生"}</dd></div></dl>
          <div>{settlement.recovery.options.map((option) => <button type="button" key={option.action} className={option.recommended ? "recommended" : ""} disabled={!option.available} onClick={() => onRecovery(option.action)}><span>{option.recommended ? "当前推荐" : option.available ? "可选择" : "不可用"}</span><strong>{option.label}</strong><small>{option.available ? option.description : option.unavailableReason}</small></button>)}</div>
          <p>这是基于当前库存与调节账的运行建议，不是强制答案；失败页不提供付费入口。</p>
        </section>}

        {!settlement.recovery && <footer className="settlement-actions">
          <button type="button" className="water-primary" onClick={onContinue}>{success ? "放入鱼护并继续" : "按建议返回重试"}<ChevronRight size={17} /></button>
          <button type="button" onClick={onTackle}>调整</button>
          <button type="button" onClick={onCreel}>处理</button>
          <button type="button" onClick={onMove}>移动</button>
          <button type="button" onClick={onExit}>离场</button>
        </footer>}
      </section>
    </div>
  );
}

function MarketOrderDrawer({
  task,
  eligibility,
  onCancel,
  onConfirm
}: {
  task: MarketTask;
  eligibility: ReturnType<typeof getMarketOrderEligibility>;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="journal-modal-backdrop" role="presentation" onMouseDown={onCancel}>
      <section className="tackle-purchase-drawer market-order-drawer" role="dialog" aria-modal="true" aria-labelledby="market-order-title" onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onCancel} aria-label="关闭订单确认"><X size={19} /></button>
        <p>DAILY ORDER · CANDIDATE</p>
        <h2 id="market-order-title">{marketTaskKindLabel(task)} · {task.fishName} × {task.needed}</h2>
        <span>{eligibility.reason}。电视鱼、超星、纪录、首次样本和手动锁定鱼获不会自动交付。</span>
        <div className="market-order-status"><strong>{eligibility.label}</strong><small>合格 {eligibility.eligibleFish.length} 条 · 自动排除 {eligibility.blockedCount} 条</small></div>
        <div className="market-order-ledger" aria-label="订单三行分账">
          <div><span>LOOP · 鱼本身基础售价</span><strong>+{eligibility.loopGold}</strong></div>
          <div><span>DAILY · 订单候选增量 +{Math.round(eligibility.incrementRate * 100)}%</span><strong>+{eligibility.dailyGold}</strong></div>
          <div><span>活跃度 · 单独记录</span><strong>+{eligibility.activityPoints}</strong></div>
        </div>
        <small className="market-order-seed-note">当前百分比为 seed 运行候选，不是正式经济定价。</small>
        <footer><button type="button" onClick={onCancel}>取消</button><button type="button" className="water-primary" onClick={onConfirm} disabled={!eligibility.eligible}>确认交付</button></footer>
      </section>
    </div>
  );
}

function CreelSaleDrawer({
  summary,
  onCancel,
  onConfirm
}: {
  summary: ReturnType<typeof getCreelSaleSummary>;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="journal-modal-backdrop" role="presentation" onMouseDown={onCancel}>
      <section className="tackle-purchase-drawer creel-sale-drawer" role="dialog" aria-modal="true" aria-labelledby="creel-sale-title" onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onCancel} aria-label="关闭出售确认"><X size={19} /></button>
        <p>REGULAR MARKET · LOOP</p>
        <h2 id="creel-sale-title">确认常规出售</h2>
        <span>只结算鱼本身的基础售价；DAILY 订单增量不会混入本次收入。</span>
        <div className="creel-sale-ledger">
          <div><span>出售条数</span><strong>{summary.saleable.length}</strong></div>
          <div><span>LOOP 基础售价合计</span><strong>{summary.totalGold}</strong></div>
          <div><span>自动排除</span><strong>{summary.protected.length} 条</strong></div>
        </div>
        {summary.protected.length > 0 && (
          <div className="creel-sale-protected">
            <strong>受保护鱼获不会出售</strong>
            {summary.protected.slice(0, 4).map(({ fish, reasons }) => <span key={fish.id}>{fish.speciesName} {fish.weightKg} kg · {reasons.join("、")}</span>)}
          </div>
        )}
        <footer>
          <button type="button" className="water-link-button" onClick={onCancel}>取消并继续比较</button>
          <button type="button" className="water-primary" onClick={onConfirm} disabled={!summary.saleable.length}>确认出售 {summary.saleable.length} 条<ChevronRight size={17} /></button>
        </footer>
      </section>
    </div>
  );
}

function TacklePurchaseDrawer({
  tackle,
  player,
  data,
  target,
  onCancel,
  onConfirm
}: {
  tackle: TackleSet;
  player: PlayerState;
  data: FishingData;
  target: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const solution = tackleSolution(tackle.strategy);
  const budget = getTackleBudgetSnapshot(data, player, tackle);
  const owned = Boolean(player.ownedTackle[tackle.id]);
  return (
    <div className="tackle-purchase-backdrop" role="presentation" onMouseDown={onCancel}>
      <section className="tackle-purchase-drawer" role="dialog" aria-modal="true" aria-labelledby="tackle-purchase-title" onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onCancel} aria-label="关闭购买确认"><X size={19} /></button>
        <p>TACTICAL PURCHASE</p>
        <h2 id="tackle-purchase-title">{owned ? "应用持有方案" : "确认局部方案"}</h2>
        <span>解决哪个已证明短板</span>
        <strong>{solution.label} · {solution.improvement}</strong>
        <div className="purchase-responsibility">
          <article><span>改善</span><p>{solution.improvement}</p></article>
          <article><span>代价</span><p>{solution.tradeoff}</p></article>
          <article><span>替换 / 复用</span><p>{solution.reuse}</p></article>
          <article><span>保存预设</span><p>{tackle.rod} · {tackle.method}</p></article>
        </div>
        <div className="purchase-budget-grid">
          <div><span>总价</span><strong>{budget.purchasePrice}</strong></div>
          <div><span>购买后余额</span><strong>{budget.remainingGold}</strong></div>
          <div><span>BRP</span><strong>{budget.baselineRecoveryPack}</strong></div>
          <div><span>OR</span><strong>{budget.operatingReserve}</strong></div>
        </div>
        <div className={`purchase-guard ${budget.meetsOr ? "safe" : budget.meetsBrp ? "warning" : "blocked"}`}>
          <ShieldCheck size={18} />
          <div><strong>{budget.meetsOr ? "购买后仍高于运营储备" : budget.meetsBrp ? "只保留基础恢复包" : "购买后将跌破基础恢复包"}</strong><span>{budget.meetsOr ? `预计仍可形成 ${budget.estimatedAttemptsAfterPurchase} 次尝试` : "优先选择持有方案、试用或低成本恢复路线"}</span></div>
        </div>
        <div className="purchase-return-target"><MapPin size={16} /><span>确认后返回</span><strong>{target}</strong><small>保留证据、点位、图层和路线；不会自动抛投。</small></div>
        <footer>
          <button type="button" className="water-link-button" onClick={onCancel}>取消并继续比较</button>
          <button type="button" className="water-primary" onClick={onConfirm} disabled={budget.remainingGold < 0}>{owned ? "应用并返回原计划" : "确认购买并返回"}<ChevronRight size={17} /></button>
        </footer>
      </section>
    </div>
  );
}

function Resource({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return <div className="water-resource" title={label}>{icon}<strong>{value}</strong></div>;
}

function WeatherItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <div className="weather-item">{icon}<div><strong>{label}</strong>{value && <small>{value}</small>}</div></div>;
}

function MapToggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="map-toggle">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <i aria-hidden="true"><b /></i>
    </label>
  );
}

function CatchCard({ record }: { record: CatchRecord }) {
  const broadcastLabel = record.broadcastTier === "superstar" ? "超星" : record.broadcastTier === "television" ? "电视鱼" : null;
  return (
    <article className={`catch-card ${record.broadcastTier ? "television" : ""} ${record.broadcastTier === "superstar" ? "superstar" : ""}`}>
      <div className="catch-meta"><span>{record.time}</span>{broadcastLabel && <em><Radio size={12} />{broadcastLabel}</em>}</div>
      <img src={record.image} alt={`${record.species}自然图鉴插画`} />
      <div className="catch-copy"><small>{record.angler}</small><strong>{record.species}</strong><span>{record.weight}</span><b>达标</b></div>
      {broadcastLabel && <p><Radio size={13} />本场刚出{broadcastLabel}，渔获记录已高亮播报</p>}
    </article>
  );
}

function formatNumber(value: number) { return new Intl.NumberFormat("zh-CN").format(value); }
function fishThreat(weight: number) { return weight >= 4 ? "高" : weight >= 1.2 ? "中" : "低"; }
export function createHookPreview(fish: Pick<CaughtFish, "weightKg">, isW5Candidate: boolean, spotRisk?: string) {
  return {
    title: "目标尚未揭示",
    strength: `${fishThreat(fish.weightKg)}鱼力预估`,
    guidance: isW5Candidate
      ? `先稳定张力 · 留意${spotRisk?.split(" · ")[0] ?? "鱼的初始方向"}`
      : "先稳定张力并判断初始方向"
  };
}
function fightRiskProfile(venueProfile: VenueProfile, hotspot: Hotspot, route: RouteProfile): FightRiskProfile {
  if (venueProfile.contentMode !== "w5-candidate") return "foundation";
  return hotspot.id === "timber-edge" || route.id === "cover-attack" ? "w5-cover" : "w5-open";
}
