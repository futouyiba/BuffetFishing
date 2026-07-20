import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  CloudRain,
  CloudSun,
  Coins,
  Crosshair,
  Fish,
  Gauge,
  Layers3,
  LockKeyhole,
  MapPin,
  Radio,
  Target,
  Thermometer,
  Ticket,
  TrendingUp,
  Trees,
  Waves,
  Wind,
  X,
  Zap
} from "lucide-react";
import { loadFishingData } from "../data/loadFishingData";
import {
  addLog,
  createInitialState,
  getActiveTackle,
  getConsumption,
  getEnvironmentSummary,
  getStaminaCap,
  getWeightedFishCandidates,
  hookFish,
  landHookedFish,
  selectStrategy
} from "../domain/engine";
import { fishBroadcastLabel } from "../domain/fishQuality";
import { loadSavedState, saveState } from "../domain/storage";
import type { CaughtFish, FishingData, PlayerState, Strategy, WaterLayer, WeatherType } from "../domain/types";
import { consumeFightResult, savePendingFight, type AdventureFightResult } from "./fightSession";
import {
  activateVenuePlan,
  addActivity,
  getVenuePlan,
  normalizeAdventureState,
  payVenueEntry,
  updateVenuePlan
} from "./gameModeEngine";

type MapMode = "terrain" | "substrate" | "temperature";
type JourneyStage = "browse" | "spot";
type CastPhase = "planning" | "waiting" | "hooked";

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
}

interface Hotspot {
  id: string;
  name: string;
  label: string;
  layer: WaterLayer;
  x: number;
  y: number;
  bite: number;
  qualityBonus: number;
  note: string;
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

const STRATEGIES: Strategy[] = ["跑刀", "稳健", "猛攻"];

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
    advice: "晴后升温，浅水结构与遮蔽物正在形成觅食窗口。"
  },
  {
    id: 2,
    name: "旧桥水库",
    zone: "近岸",
    exploration: 72,
    travel: "45秒",
    requiredLevel: 1,
    weather: "阴",
    temperature: "16°C",
    wind: "东风 1级",
    pressure: "气压平稳",
    catchSignal: "鲤鱼 · 翘嘴活跃",
    advice: "桥桩阴影稳定，结构边缘比开阔水面更值得优先试探。"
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
    advice: "回水与主流交界处鱼情波动较大，但近期有高品质记录。"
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
    advice: "深层温度稳定，但低压与降雨正在降低当前鱼口。"
  }
];

const HOTSPOTS: Hotspot[] = [
  { id: "reeds", name: "芦苇湾", label: "鱼口稳定", layer: "surface", x: 25, y: 30, bite: 88, qualityBonus: 0, note: "暖浅水与水草交界，适合低成本试探。" },
  { id: "ridge", name: "北侧山脊", label: "结构聚鱼", layer: "mid", x: 47, y: 24, bite: 76, qualityBonus: 0.02, note: "等深线快速收窄，中层巡游鱼经过频繁。" },
  { id: "dropoff", name: "深水坎", label: "大鱼巡游", layer: "bottom", x: 50, y: 66, bite: 58, qualityBonus: 0.05, note: "深坑边缘鱼口慢，但重量与电视鱼机会更高。" },
  { id: "timber", name: "沉木区", label: "遮蔽物", layer: "mid", x: 76, y: 49, bite: 69, qualityBonus: 0.035, note: "沉木提供伏击与安全空间，需要兼顾挂底风险。" }
];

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
  const waitingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    loadFishingData()
      .then((result) => {
        const saved = loadSavedState();
        let initial = normalizeAdventureState(saved.state ?? createInitialState(result.data));
        const fightResult = consumeFightResult();
        if (fightResult) {
          if (fightResult.outcome === "landed") {
            initial = landHookedFish(result.data, initial, fightResult.fish).state;
            initial = addActivity(initial, 25, `成功上岸 ${fightResult.fish.speciesName}`);
          } else {
            initial = addLog(initial, `${fightResult.fish.speciesName} 搏鱼失败：${outcomeLabel(fightResult.outcome)}。`, "warning");
          }
          setJourneyStage("spot");
        }
        setData(result.data);
        setPlayer(initial);
        setVenue(Math.min(VENUES.length, Math.max(1, initial.activeVenueId)));
      })
      .catch((error) => setLoadError(error instanceof Error ? error.message : "钓场数据加载失败"));
    return () => {
      if (waitingTimerRef.current !== null) window.clearTimeout(waitingTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (player) saveState(player);
  }, [player]);

  const venueProfile = VENUES[venue - 1] ?? VENUES[0];
  const activePlan = player ? getVenuePlan(player, venue) : null;
  const plannedHotspotIndex = HOTSPOTS.findIndex((point) => point.id === activePlan?.pointId);
  const hotspotIndex = plannedHotspotIndex >= 0 ? plannedHotspotIndex : 0;
  const hotspot = HOTSPOTS[hotspotIndex];
  const mapMode = activePlan?.mapMode ?? "terrain";
  const showCover = activePlan?.overlays.cover ?? true;
  const showPoints = activePlan?.overlays.points ?? false;
  const showHotspots = activePlan?.overlays.hotspots ?? false;
  const venueState = player ? { ...player, activeSpot: venue, currentWeather: venueProfile.weather } : null;
  const predictedFish = useMemo(() => {
    if (!data || !venueState) return [];
    return getWeightedFishCandidates(data, venueState, hotspot.layer)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 4);
  }, [data, hotspot.layer, venue, venueProfile.weather]);

  useEffect(() => {
    if (!player || !data) return;
    window.render_game_to_text = () => JSON.stringify({
      mode: "adventure",
      screen: "water-map",
      journeyStage,
      mapMode,
      overlays: { cover: showCover, points: showPoints, hotspots: showHotspots },
      venue: venueProfile.name,
      venueId: venue,
      weightSegment: player.activeSpot,
      hotspot: hotspot.name,
      weather: venueProfile.weather,
      liveCatches: LIVE_CATCHES[venue].map((record) => ({
        species: record.species,
        weight: record.weight,
        broadcastTier: record.broadcastTier ?? "none"
      })),
      phase
    });
    return () => { delete window.render_game_to_text; };
  }, [data, hotspot.name, journeyStage, mapMode, phase, player, showCover, showHotspots, showPoints, venue, venueProfile]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!player || !data) return;
      if (event.key === "Escape") {
        if (fishBookOpen) setFishBookOpen(false);
        else if (journeyStage === "spot") setJourneyStage("browse");
      }
      if (journeyStage !== "spot") return;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        chooseHotspot((hotspotIndex + 1) % HOTSPOTS.length);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        chooseHotspot((hotspotIndex + HOTSPOTS.length - 1) % HOTSPOTS.length);
      } else if (event.key === "Enter") {
        event.preventDefault();
        if (phase === "planning") beginCast();
        else if (phase === "hooked") enterFight();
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
    updatePlayer((state) => updateVenuePlan(state, venue, patch));
  }

  function chooseHotspot(index: number) {
    const point = HOTSPOTS[index];
    if (point) updateActivePlan({ pointId: point.id });
  }

  function changeVenue(nextVenue: number) {
    const nextProfile = VENUES[nextVenue - 1];
    setVenue(nextVenue);
    setJourneyStage("browse");
    setPhase("planning");
    setHookedFish(null);
    setNotice(null);
    setPlayer((current) => current ? activateVenuePlan(current, nextVenue, nextProfile.weather) : current);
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
    setPlayer(next);
    setJourneyStage("spot");
    next = updateVenuePlan(next, venue, { overlays: { ...getVenuePlan(next, venue).overlays, points: true } });
    setPlayer(next);
    setNotice(null);
  }

  function beginCast() {
    if (!player || !data || !venueAccessible || phase !== "planning") return;
    const hooked = hookFish(data, player, {
      waterLayer: hotspot.layer,
      qualityBonus: hotspot.qualityBonus,
      pointName: hotspot.name
    });
    setPlayer(hooked.state);
    if (!hooked.result) return;
    setHookedFish(hooked.result.fish);
    setPhase("waiting");
    waitingTimerRef.current = window.setTimeout(() => {
      setPhase("hooked");
      setPlayer((current) => current ? addActivity(current, 6, `${hotspot.name}中鱼`) : current);
    }, 1350);
  }

  function enterFight() {
    if (!hookedFish || !player) return;
    saveState(player);
    savePendingFight({ fish: hookedFish, venue, pointName: hotspot.name, createdAt: Date.now() });
    window.location.hash = "#fight-lab";
  }

  return (
    <main className="water-shell">
      <header className="water-topbar">
        <div className="water-brand">
          <img src="/assets/fg-compass.webp" alt="FG Field Journal 罗盘标志" />
          <div><p>FG FIELD JOURNAL</p><h1>水域地图</h1></div>
        </div>
        <div className="water-resources" aria-label="玩家状态">
          <Resource icon={<Gauge size={17} />} value={`Lv.${player.level}`} label="等级" />
          <Resource icon={<Coins size={17} />} value={formatNumber(player.gold)} label="金币" />
          <Resource icon={<Ticket size={17} />} value={`${player.tickets}`} label="门票" />
          <Resource icon={<Zap size={17} />} value={`${player.stamina}/${getStaminaCap(data, player)}`} label="体力" />
          <div className="water-day"><span>DAY {player.currentDay}</span><small>2026-07-20</small></div>
        </div>
      </header>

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
            <small>天气与渔获每 2 分钟更新；当天首次进入收费水域结算门票，之后切换不重复扣票。</small>
          </div>
        </aside>

        <section className="venue-intelligence">
          <div className="venue-context">
            <div className="context-title">
              {journeyStage === "spot" && <button type="button" onClick={() => setJourneyStage("browse")} aria-label="返回钓场概览"><ArrowLeft size={17} /></button>}
              <div><p>{journeyStage === "browse" ? "VENUE INTELLIGENCE" : "SPOT SELECTION"}</p><h2>{venueProfile.name}</h2></div>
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
              <MapToggle label="热点" checked={showHotspots} onChange={(hotspots) => updateActivePlan({ overlays: { ...getVenuePlan(player, venue).overlays, hotspots } })} />
            </div>

            <span className="structure-label ridge-label">山脊</span>
            <span className="structure-label hollow-label">凹地</span>
            <span className="structure-label pit-label">深坑</span>

            {showCover && (
              <div className="cover-markers" aria-label="遮蔽物">
                <span className="cover-reeds"><Trees size={15} />芦苇丛</span>
                <span className="cover-timber"><Layers3 size={15} />沉木</span>
                <span className="cover-piles"><MapPin size={15} />桥桩</span>
              </div>
            )}
            {showHotspots && <span className="recent-hotspot"><Radio size={15} />近 15 分钟热点</span>}
            {(showPoints || journeyStage === "spot") && HOTSPOTS.map((point, index) => (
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
            {phase === "hooked" && hookedFish && (
              <div className="water-phase-overlay hooked">
                <Fish size={38} />
                <p>中鱼</p>
                <h3>{hookedFish.displayQuality}{hookedFish.speciesName}</h3>
                {fishBroadcastLabel(hookedFish.broadcastTier) && <em className="hook-broadcast"><Radio size={13} />{fishBroadcastLabel(hookedFish.broadcastTier)}</em>}
                <strong>{hookedFish.weightKg} kg · {fishThreat(hookedFish.weightKg)}鱼力</strong>
                <button type="button" className="water-primary compact" onClick={enterFight}>进入侧视搏鱼 <ChevronRight size={17} /></button>
              </div>
            )}
          </div>

          {journeyStage === "browse" ? (
            <section className="catch-journal" aria-label="本场实时渔获">
              <div className="catch-heading"><div><p>LIVE CATCH LOG</p><h3>本场实时渔获</h3></div><span><Radio size={14} />每 2 分钟更新</span></div>
              <div className="catch-grid">
                {LIVE_CATCHES[venue].map((record) => <CatchCard key={record.id} record={record} />)}
              </div>
              <div className="venue-decision">
                <div className="venue-task"><span>本场可推进</span><strong><Ticket size={17} /> 2</strong></div>
                <button type="button" className="water-link-button" onClick={() => setFishBookOpen(true)}><BookOpen size={17} />查看鱼种资料 <ChevronRight size={15} /></button>
                <button type="button" className="water-primary" onClick={enterVenue} disabled={!venueAccessible}><Target size={20} />{venueAccessible ? "进入钓场" : `Lv.${venueProfile.requiredLevel} 后进入`}</button>
              </div>
            </section>
          ) : (
            <section className="spot-decision">
              <div className="spot-summary">
                <span className="spot-index">0{hotspotIndex + 1}</span>
                <div><p>{data.layer_labels[hotspot.layer]} · 鱼口 {hotspot.bite}%</p><h3>{hotspot.name}</h3><small>{hotspot.note}</small></div>
              </div>
              <div className="spot-fish"><span>近期目标鱼</span><div>{predictedFish.map((item) => <strong key={item.fish.name}>{item.fish.name}</strong>)}</div></div>
              <div className="strategy-control"><span>作战策略</span><div>{STRATEGIES.map((strategy) => <button type="button" key={strategy} className={player.activeStrategy === strategy ? "active" : ""} onClick={() => updatePlayer((state) => updateVenuePlan(selectStrategy(data, state, strategy), venue, { strategy }))}>{strategy}</button>)}</div></div>
              <div className="cast-readout"><span>本竿消耗</span><strong>{consumption.gold + consumption.ticket_cost} 金币 · {consumption.stamina} 体力</strong><small>{activeTackle.method} · {data.layer_labels[env.methodLayer]}</small></div>
              <button type="button" className="water-primary" onClick={beginCast} disabled={phase !== "planning"}><Target size={19} />抛向这里</button>
            </section>
          )}

          {notice && <div className="water-notice" role="status">{notice}<button type="button" onClick={() => setNotice(null)} aria-label="关闭提示"><X size={15} /></button></div>}
        </section>
      </section>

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
function outcomeLabel(outcome: AdventureFightResult["outcome"]) {
  if (outcome === "line-broken") return "鱼线断裂";
  if (outcome === "rod-broken") return "鱼竿过载";
  if (outcome === "unhooked") return "松线脱钩";
  return outcome === "landed" ? "成功上岸" : "搏鱼结束";
}
