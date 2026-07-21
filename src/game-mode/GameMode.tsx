import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  CloudRain,
  CloudSun,
  Coins,
  Crosshair,
  Fish,
  Gauge,
  Home,
  Layers3,
  LockKeyhole,
  MapPin,
  Map,
  Radio,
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
  getFishProtectionReasons,
  getMarketOrderEligibility,
  getMarketOrderReachability,
  getWeightedFishCandidates,
  hookFish,
  deliverMarketOrder,
  replaceMarketOrder,
  sellAllAvailableFish,
  toggleFishLock,
  toggleFishProtectionRelease,
  selectStrategy
} from "../domain/engine";
import { loadSavedState, saveState } from "../domain/storage";
import type { CaughtFish, FishingData, MarketTask, PlayerState, Strategy, TackleSet, VenuePlan, VenueRouteId, WaterLayer, WeatherType } from "../domain/types";
import { consumeFightResult, savePendingFight } from "./fightSession";
import type { FightRiskProfile } from "../fight-lab/types";
import {
  activateVenuePlan,
  addActivity,
  buyEntryTicket,
  evaluateVenueResume,
  getTackleBudgetSnapshot,
  getSecondVenueProofStatus,
  getVenuePlan,
  normalizeAdventureState,
  payVenueEntry,
  resolveW5Presentation,
  resolveW5StrikeFeedback,
  settleAdventureFight,
  W5_STRIKE_WINDOW_MS,
  type AdventureSettlement,
  updateVenuePlan
} from "./gameModeEngine";

type MapMode = "terrain" | "substrate" | "temperature";
type JourneyStage = "browse" | "spot";
type CastPhase = "planning" | "waiting" | "presenting" | "hooked" | "refused";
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
    presentation: { lure: "传统饵为主 · 小型软虫试探", workLayer: "中下层", retrieve: "慢速短程", pause: "每段停 2 拍", path: "A 区熟悉结构外侧", mainVariable: "是否加入一次软虫试探" }
  },
  {
    id: "open-lure", label: "开阔边缘路亚", strategy: "稳健", result: "标准搜索推进", tradeoff: "搜索与拟饵成本中等",
    presentation: { lure: "悬浮米诺", workLayer: "中上层", retrieve: "匀速两段 + 轻抽", pause: "转折停 1 拍", path: "A/B 开阔边缘扇形覆盖", mainVariable: "回收节奏" }
  },
  {
    id: "cover-attack", label: "遮蔽物猛攻", strategy: "猛攻", result: "高尾部身份", tradeoff: "挂底、磨线与空窗更高",
    presentation: { lure: "防挂软虫", workLayer: "结构边缘中层", retrieve: "短抽慢收", pause: "过木前停 1 拍", path: "B 区沉木外缘平行通过", mainVariable: "经过结构的路径" }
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

export function GameMode() {
  const [data, setData] = useState<FishingData | null>(null);
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [venue, setVenue] = useState(1);
  const [journeyStage, setJourneyStage] = useState<JourneyStage>("browse");
  const [phase, setPhase] = useState<CastPhase>("planning");
  const [hookedFish, setHookedFish] = useState<CaughtFish | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fishBookOpen, setFishBookOpen] = useState(false);
  const [primaryPage, setPrimaryPage] = useState<PrimaryPage>("water");
  const [contextPanel, setContextPanel] = useState<ContextPanel | null>(null);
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
  const currentGoal = isW5Candidate
    ? "迁移旧知识，并证明一条可持续路线"
    : "结合环境与渔获证据，完成当前水域计划";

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
  }, [activeRoute.id, hotspot.id, venue]);
  const venueState = player ? { ...player, currentWeather: venueProfile.weather } : null;
  const predictedFish = useMemo(() => {
    if (!data || !venueState) return [];
    return getWeightedFishCandidates(data, venueState, hotspot.layer)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 4);
  }, [data, hotspot.layer, player?.activeSpot, player?.activeStrategy, venueProfile.weather]);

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
        nextAction: settlement.operationAdvice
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
      w5Presentation: isW5Candidate ? w5Presentation : null
    });
    return () => { delete window.render_game_to_text; };
  }, [activeRoute.label, creelSaleOpen, creelSaleSummary, currentGoal, data, hotspot, isW5Candidate, journeyStage, mapMode, orderReplacementReceipt, phase, player, primaryPage, purchaseCandidate, resumeDecision, selectedOrder, selectedOrderEligibility, settlement, showCover, showHotspots, showPoints, tackleReceipt, venue, venueProfile, w5Presentation]);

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
        if (phase === "presenting" || phase === "refused") {
          event.preventDefault();
          retrieveW5Presentation();
          return;
        }
        if (fishBookOpen) setFishBookOpen(false);
        else if (journeyStage === "spot") setJourneyStage("browse");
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
    updatePlayer((state) => updateVenuePlan(selectStrategy(data!, state, route.strategy), venue, {
      strategy: route.strategy,
      routeId: route.id,
      ecologyRevision: venueProfile.ecologyRevision,
      ecologyPhase: currentEcologyPhase,
      evidenceSummary: venueProfile.evidenceSummary ?? venueProfile.advice,
      nextAction: `在${hotspot.name}验证${route.label}`
    }));
  }

  function changePrimaryPage(nextPage: PrimaryPage) {
    setPrimaryPage(nextPage);
    setContextPanel(null);
    setNotice(null);
    if (nextPage === "tackle") setSelectedTackleId(player?.activeTackle ?? null);
    if (nextPage === "water") setJourneyStage("browse");
  }

  function changeVenue(nextVenue: number) {
    const nextProfile = VENUES[nextVenue - 1];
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

  function enterVenue() {
    if (!player || !venueAccessible) {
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
    setPlayer(next);
    setNotice(null);
  }

  function beginCast() {
    if (!player || !data || !venueAccessible || phase !== "planning") return;
    const hooked = hookFish(data, player, {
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
      schedulePresentation(1550, () => {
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
      });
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

  function retrieveW5Presentation() {
    if (!isW5Candidate || (phase !== "presenting" && phase !== "refused")) return;
    clearPresentationTimers();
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

  function enterFight() {
    if (!hookedFish || !player) return;
    clearPresentationTimers();
    const strikeTimingMs = isW5Candidate && biteStartedAtRef.current !== null
      ? Math.max(0, Math.round(performance.now() - biteStartedAtRef.current))
      : undefined;
    const strikeQuality = strikeTimingMs === undefined ? undefined : resolveW5StrikeFeedback(strikeTimingMs).quality;
    saveState(player);
    savePendingFight({
      fish: hookedFish,
      venue,
      venueName: venueProfile.name,
      pointName: hotspot.name,
      routeId: activePlan?.routeId,
      routeLabel: isW5Candidate ? activeRoute.label : player.activeStrategy,
      ecologyRevision: activePlan?.ecologyRevision ?? venueProfile.ecologyRevision,
      ecologyPhase: activePlan?.ecologyPhase ?? currentEcologyPhase,
      tackleId: player.activeTackle,
      riskProfile: fightRiskProfile(venueProfile, hotspot, activeRoute),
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
    setPlayer(next);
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
      <section className="water-workspace">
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

        <section className="venue-intelligence">
          <div className="venue-context">
            <div className="context-title">
              {journeyStage === "spot" && <button type="button" onClick={() => setJourneyStage("browse")} aria-label="返回钓场概览"><ArrowLeft size={17} /></button>}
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

          <div className="water-map-frame">
            <img className="water-map-image" src={MAP_IMAGES[mapMode]} alt={`${venueProfile.name}${MAP_MODE_LABELS[mapMode]}图层`} />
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
              >
                <span>{index + 1}</span><strong>{point.name}</strong><small>{point.label}</small>
              </button>
            ))}

            <div className="map-caption">
              <span><Layers3 size={14} />{MAP_MODE_LABELS[mapMode]}图层</span>
              <span>{mapMode === "substrate" ? "沙 · 砾石 · 岩 · 泥" : mapMode === "temperature" ? "浅水偏暖 · 深水偏冷" : "等深线 1m · 结构常显"}</span>
            </div>

            {phase === "waiting" && <div className="water-phase-overlay"><Waves size={34} /><h3>正在读取鱼口</h3><p>{hotspot.name} · 请留意浮漂与水面信号</p></div>}
            {phase === "presenting" && (
              <div className="water-phase-overlay w5-presentation-overlay">
                <span className="presentation-stage">{presentationStageLabel(w5Presentation.stage)}</span>
                <h3>{w5Presentation.signal}</h3>
                <div className="presentation-progress" aria-label={`覆盖进度 ${w5Presentation.coverage}%`}><i style={{ width: `${w5Presentation.coverage}%` }} /></div>
                <strong>覆盖进度 {w5Presentation.coverage}%</strong>
                <dl>
                  <div><dt>工作层</dt><dd>{activeRoute.presentation.workLayer}</dd></div>
                  <div><dt>回收</dt><dd>{activeRoute.presentation.retrieve}</dd></div>
                  <div><dt>停顿</dt><dd>{activeRoute.presentation.pause}</dd></div>
                  <div><dt>路径</dt><dd>{activeRoute.presentation.path}</dd></div>
                </dl>
                <p>{w5Presentation.nextAction}</p>
                <button type="button" className="water-link-button presentation-retrieve" onClick={retrieveW5Presentation}>收回并记录</button>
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
          ) : (
            <section className={`spot-decision ${isW5Candidate ? "w5-decision" : ""}`}>
              <div className="spot-summary">
                <span className="spot-index">0{hotspotIndex + 1}</span>
                <div>
                  <p>{isW5Candidate ? `${data.layer_labels[hotspot.layer]} · ${hotspot.label}` : `${data.layer_labels[hotspot.layer]} · 鱼口 ${hotspot.bite}%`}</p>
                  <h3>{hotspot.name}</h3>
                  <small>{hotspot.note}</small>
                  {isW5Candidate && <span className="spot-evidence">证据：{hotspot.evidence}<b>风险：{hotspot.risk}</b></span>}
                </div>
              </div>
              <div className="spot-fish"><span>{isW5Candidate ? "内容角色" : "近期目标鱼"}</span><div>{isW5Candidate ? <><strong>熟悉鱼基线</strong><strong>普通黑鲈候选</strong></> : predictedFish.map((item) => <strong key={item.fish.name}>{item.fish.name}</strong>)}</div></div>
              {isW5Candidate ? (
                <div className="strategy-control w5-route-control">
                  <span>路线选择 · 推荐开阔边缘</span>
                  <div>{W5_ROUTES.map((route) => <button type="button" key={route.id} className={activeRoute.id === route.id ? "active" : ""} onClick={() => chooseRoute(route)} aria-pressed={activeRoute.id === route.id}>{route.label}</button>)}</div>
                  <small>{activeRoute.result} · {activeRoute.tradeoff}</small>
                </div>
              ) : (
                <div className="strategy-control"><span>作战策略</span><div>{STRATEGIES.map((strategy) => <button type="button" key={strategy} className={player.activeStrategy === strategy ? "active" : ""} onClick={() => updatePlayer((state) => updateVenuePlan(selectStrategy(data, state, strategy), venue, { strategy }))}>{strategy}</button>)}</div></div>
              )}
              {isW5Candidate && (
                <div className="w5-presentation-readout" aria-label="当前拟饵呈现计划">
                  <span>本次只验证：{activeRoute.presentation.mainVariable}</span>
                  <strong>{activeRoute.presentation.lure} · {activeRoute.presentation.workLayer}</strong>
                  <small>{activeRoute.presentation.retrieve} · {activeRoute.presentation.pause}</small>
                  <small>{activeRoute.presentation.path}</small>
                </div>
              )}
              <div className="cast-readout"><span>{isW5Candidate ? "候选试投成本" : "本竿消耗"}</span><strong>{consumption.gold + consumption.ticket_cost} 金币 · {consumption.stamina} 体力</strong><small>{isW5Candidate ? `${activeRoute.label} · 正式 W5 数值未激活` : `${activeTackle.method} · ${data.layer_labels[env.methodLayer]}`}</small></div>
              <button type="button" className="water-primary" onClick={beginCast} disabled={phase !== "planning"}><Target size={19} />{isW5Candidate ? "按当前路线试投" : "抛向这里"}</button>
            </section>
          )}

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
          onContinue={handleResumeAction}
          onAdjust={primaryPage === "tackle" ? returnToSavedPlan : () => changePrimaryPage("water")}
          onRecover={() => updatePlayer((state) => state.stamina < 10 ? advanceDay(data, state) : buyEntryTicket(state))}
          onSelectTackle={setSelectedTackleId}
          onRequestTackle={(tackleId) => setPurchaseCandidateId(tackleId)}
          onToggleFishLock={(fishId) => updatePlayer((state) => toggleFishLock(state, fishId))}
          onToggleFishProtection={(fishId) => updatePlayer((state) => toggleFishProtectionRelease(state, fishId))}
          onOpenCreelSale={() => setCreelSaleOpen(true)}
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
  if (stage === "runtime-candidate") return "运行候选";
  if (stage === "collecting") return "证据收集中";
  return "尚未开始";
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
  onContinue,
  onAdjust,
  onRecover,
  onSelectTackle,
  onRequestTackle,
  onToggleFishLock,
  onToggleFishProtection,
  onOpenCreelSale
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
  onContinue: () => void;
  onAdjust: () => void;
  onRecover: () => void;
  onSelectTackle: (tackleId: string) => void;
  onRequestTackle: (tackleId: string) => void;
  onToggleFishLock: (fishId: string) => void;
  onToggleFishProtection: (fishId: string) => void;
  onOpenCreelSale: () => void;
}) {
  const [creelFilter, setCreelFilter] = useState<"all" | "protected" | "records" | "pending">("all");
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
  const secondVenueProof = getSecondVenueProofStatus(player);
  const resumeTone = resume?.status ?? "new";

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
          <div className="page-plan-focus">
            <span>上次离开时的计划</span>
            <h3>{venueName} · {pointName}</h3>
            <p>{plan?.nextAction ?? `前往${pointName}建立第一份证据快照。`}</p>
            <dl><div><dt>当前路线</dt><dd>{routeLabel}</dd></div><div><dt>保存阶段</dt><dd>{plan?.ecologyPhase ?? "未保存"}</dd></div><div><dt>计划日</dt><dd>DAY {plan?.updatedAtDay ?? player.currentDay}</dd></div></dl>
          </div>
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
              </article>
              <article className={secondVenueProof.route.stage}>
                <header><span>RP · 路线成立</span><strong>{proofStageLabel(secondVenueProof.route.stage)}</strong></header>
                <p>{secondVenueProof.route.routeLabel} · {secondVenueProof.route.summary}</p>
                <div className="proof-checks">
                  <span className={secondVenueProof.route.standardSession ? "met" : "pending"}>标准 Session</span>
                  <span className={secondVenueProof.route.repeatableResult ? "met" : "pending"}>重复净结果候选 · 上岸 {secondVenueProof.route.landedCount}</span>
                  <span className={secondVenueProof.route.recoveryAfterFailure ? "met" : "pending"}>失败后恢复</span>
                  <span className="unverified">玩家复述待验证</span>
                </div>
              </article>
            </section>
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
  onExit
}: {
  settlement: AdventureSettlement;
  onContinue: () => void;
  onCreel: () => void;
  onTackle: () => void;
  onMove: () => void;
  onExit: () => void;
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

        <footer className="settlement-actions">
          <button type="button" className="water-primary" onClick={onContinue}>{success ? "放入鱼护并继续" : "按建议返回重试"}<ChevronRight size={17} /></button>
          <button type="button" onClick={onTackle}>调整</button>
          <button type="button" onClick={onCreel}>处理</button>
          <button type="button" onClick={onMove}>移动</button>
          <button type="button" onClick={onExit}>离场</button>
        </footer>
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
