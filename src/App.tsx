import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bell,
  CalendarDays,
  CircleDollarSign,
  CloudSun,
  Compass,
  Coins,
  Fish,
  Gauge,
  LineChart,
  PackageCheck,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Waves,
  Wrench,
  Zap
} from "lucide-react";
import { loadFishingData, type DataLoadResult } from "./data/loadFishingData";
import {
  addLog,
  advanceDay,
  buyTackle,
  castLine,
  clearLogs,
  completeTask,
  createInitialState,
  estimateHourlyNet,
  getActiveTackle,
  getBasket,
  getConsumption,
  getEnvironmentSummary,
  getLevelInfo,
  getMethodLayer,
  getSpotProgress,
  getStaminaCap,
  getTacklePrice,
  isFishProtectedByTask,
  repairTackle,
  selectSpot,
  selectStrategy,
  sellAllAvailableFish,
  sellFish,
  shouldAutoStop
} from "./domain/engine";
import { clearSavedState, loadSavedState, saveState } from "./domain/storage";
import { fishBroadcastLabel, normalizeCaughtFishQuality } from "./domain/fishQuality";
import type { CaughtFish, FishingData, FishQualityTier, PlayerState, Strategy, TackleSet } from "./domain/types";

type SortMode = "price" | "xp" | "weight";
type FilterMode = "all" | "free" | "xp" | "cost" | "weight" | "length" | "price" | "quality";

const STRATEGIES: Strategy[] = ["跑刀", "稳健", "猛攻"];

export function App() {
  const [loadResult, setLoadResult] = useState<DataLoadResult | null>(null);
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [lastCatch, setLastCatch] = useState<CaughtFish | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [slowLoading, setSlowLoading] = useState(false);
  const [storageMode, setStorageMode] = useState<"localStorage" | "memory">("localStorage");
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>("price");
  const [filterMode, setFilterMode] = useState<FilterMode>("all");

  useEffect(() => {
    const slowTimer = window.setTimeout(() => setSlowLoading(true), 3000);
    loadFishingData()
      .then((result) => {
        window.clearTimeout(slowTimer);
        setLoadResult(result);
        const saved = loadSavedState();
        setStorageMode(saved.mode);
        setStorageWarning(saved.warning ?? null);
        const initial = normalizeSavedState(result.data, saved.state ?? createInitialState(result.data));
        setPlayer(saved.warning ? addLog(initial, saved.warning, "warning") : initial);
      })
      .catch((error) => {
        window.clearTimeout(slowTimer);
        setLoadError(error instanceof Error ? error.message : "加载失败");
      });
    return () => window.clearTimeout(slowTimer);
  }, []);

  useEffect(() => {
    if (!player) {
      return;
    }
    const saved = saveState(player);
    setStorageMode(saved.mode);
    setStorageWarning(saved.warning ?? null);
  }, [player]);

  useEffect(() => {
    if (!player?.autoFishing || !loadResult) {
      return;
    }
    const timer = window.setInterval(() => {
      setPlayer((current) => {
        if (!current) {
          return current;
        }
        if (shouldAutoStop(current)) {
          return addLog({ ...current, autoFishing: false }, "自动钓鱼停止：体力或金币低于阈值。", "warning");
        }
        const next = castLine(loadResult.data, current);
        if (next.result) {
          setLastCatch(next.result.fish);
        }
        if (shouldAutoStop(next.state)) {
          return addLog({ ...next.state, autoFishing: false }, "自动钓鱼停止：体力或金币低于阈值。", "warning");
        }
        return next.state;
      });
    }, 1250);
    return () => window.clearInterval(timer);
  }, [loadResult, player?.autoFishing]);

  if (loadError) {
    return (
      <main className="app-shell">
        <section className="error-page">
          <h1>数据加载失败</h1>
          <p>{loadError}</p>
          <button className="primary-button" type="button" onClick={() => window.location.reload()}>
            <RotateCcw size={18} />
            重试
          </button>
        </section>
      </main>
    );
  }

  if (!loadResult || !player) {
    return <LoadingScreen slow={slowLoading} />;
  }

  const data = loadResult.data;
  const env = getEnvironmentSummary(data, player);
  const activeTackle = getActiveTackle(data, player);
  const levelInfo = getLevelInfo(data, player.xp);
  const nextLevel = data.level_xp.find((level) => level.level === levelInfo.level + 1);
  const xpPercent = nextLevel
    ? Math.min(100, ((player.xp - levelInfo.cumulative_xp) / Math.max(1, nextLevel.cumulative_xp - levelInfo.cumulative_xp)) * 100)
    : 100;

  function updatePlayer(updater: (state: PlayerState) => PlayerState) {
    setPlayer((current) => (current ? updater(current) : current));
  }

  function handleCast() {
    updatePlayer((state) => {
      const next = castLine(data, state);
      if (next.result) {
        setLastCatch(next.result.fish);
      }
      return next.state;
    });
  }

  function handleReset() {
    clearSavedState();
    const next = createInitialState(data);
    setLastCatch(null);
    setPlayer(next);
  }

  function handleNotification() {
    if (!("Notification" in window)) {
      updatePlayer((state) => addLog(state, "当前浏览器不支持通知权限。", "warning"));
      return;
    }
    Notification.requestPermission().then((permission) => {
      updatePlayer((state) => addLog(state, `通知权限状态：${permission}。`, "system"));
    });
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            FG
          </div>
          <div>
            <h1>钓鱼玩家成长模拟器 v2</h1>
            <p>一键抛竿、鱼护经济、时长解锁与环境权重验证台</p>
          </div>
        </div>
        <div className="top-metrics" aria-label="玩家状态">
          <Metric icon={<Gauge size={18} />} label="等级" value={`Lv.${player.level}`} sub={`${Math.round(xpPercent)}%`} />
          <Metric icon={<Coins size={18} />} label="金币" value={formatNumber(player.gold)} sub={`钻石 ${player.diamonds}`} />
          <Metric
            icon={<Zap size={18} />}
            label="体力"
            value={`${player.stamina}/${getStaminaCap(data, player)}`}
            sub={`能量 ${player.energy}`}
          />
          <Metric icon={<CloudSun size={18} />} label="天气" value={player.currentWeather} sub={`活性 ${env.activityCoefficient}`} />
        </div>
        <div className="top-actions">
          <a className="icon-button" href="#game" title="进入钓鱼冒险模式">
            <Compass size={18} />
          </a>
          <a className="icon-button" href="#fight-lab" title="打开搏鱼实验室">
            <Waves size={18} />
          </a>
          <a className="icon-button" href="#v3-lab" title="打开 V3 数值闭环实验台">
            V3
          </a>
          <button type="button" className="icon-button" onClick={() => updatePlayer((state) => advanceDay(data, state))} title="推进一天">
            <CalendarDays size={18} />
          </button>
          <button type="button" className="icon-button" onClick={handleReset} title="新的开始">
            <RotateCcw size={18} />
          </button>
          <button type="button" className="icon-button" onClick={handleNotification} title="通知权限">
            <Bell size={18} />
          </button>
        </div>
      </header>

      {loadResult.source === "seed-fallback" && (
        <section className="notice-strip">
          <strong>临时 seed 数据</strong>
          <span>{loadResult.message}</span>
        </section>
      )}
      {(storageWarning || loadResult.validation.warnings.length > 0) && (
        <section className="notice-strip subtle">
          <strong>{storageMode === "memory" ? "内存存档" : "数据提示"}</strong>
          <span>{storageWarning ?? loadResult.validation.warnings[0]}</span>
        </section>
      )}

      <div className="sim-grid">
        <div className="stack">
          <SpotPanel data={data} player={player} env={env} onSelect={(spot) => updatePlayer((state) => selectSpot(state, spot))} />
          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">策略</p>
                <h2>跑法与钓组</h2>
              </div>
              <span className="status-pill">{activeTackle.quality}品质</span>
            </div>
            <div className="segmented-control" role="group" aria-label="策略选择">
              {STRATEGIES.map((strategy) => (
                <button
                  key={strategy}
                  type="button"
                  className={strategy === player.activeStrategy ? "active" : ""}
                  onClick={() => updatePlayer((state) => selectStrategy(data, state, strategy))}
                >
                  {strategy}
                </button>
              ))}
            </div>
            <div className="tackle-readout">
              <span>{activeTackle.rod}</span>
              <strong>{activeTackle.method}</strong>
              <small>{data.layer_labels[getMethodLayer(data, activeTackle.method)]}</small>
            </div>
          </section>
          <CastPanel
            data={data}
            player={player}
            lastCatch={lastCatch}
            onCast={handleCast}
            onToggleAuto={() => updatePlayer((state) => ({ ...state, autoFishing: !state.autoFishing }))}
          />
          <EnvironmentPanel env={env} data={data} player={player} />
        </div>

        <div className="stack">
          <CreelPanel
            data={data}
            player={player}
            sortMode={sortMode}
            filterMode={filterMode}
            onSort={setSortMode}
            onFilter={setFilterMode}
            onSell={(fishId) => updatePlayer((state) => sellFish(data, state, fishId))}
            onSellAll={() => updatePlayer((state) => sellAllAvailableFish(data, state))}
          />
        </div>

        <div className="stack">
          <ShopPanel
            data={data}
            player={player}
            env={env}
            onBuy={(tackleId) => updatePlayer((state) => buyTackle(data, state, tackleId))}
            onRepair={(tackleId) => updatePlayer((state) => repairTackle(data, state, tackleId))}
          />
          <TaskPanel player={player} onComplete={(taskId) => updatePlayer((state) => completeTask(state, taskId))} />
          <LogPanel player={player} onClear={() => updatePlayer(clearLogs)} />
        </div>
      </div>
    </main>
  );
}

function LoadingScreen({ slow }: { slow: boolean }) {
  return (
    <main className="app-shell">
      <section className="loading-panel">
        <div className="loader-line" />
        <h1>正在装配钓场数据</h1>
        <p>{slow ? "加载超过 3 秒，正在等待正式 JSON 或启用本地 seed 兜底。" : "读取 v2_consolidated_data.json。"}</p>
      </section>
    </main>
  );
}

function Metric({ icon, label, value, sub }: { icon: ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="metric">
      {icon}
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{sub}</small>
      </div>
    </div>
  );
}

function SpotPanel({
  data,
  player,
  env,
  onSelect
}: {
  data: FishingData;
  player: PlayerState;
  env: ReturnType<typeof getEnvironmentSummary>;
  onSelect: (spot: number) => void;
}) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">钓点</p>
          <h2>W1-W10 时长解锁</h2>
        </div>
        <span className="status-pill">
          <Waves size={14} />
          {env.layerLabel}
        </span>
      </div>
      <div className="spot-grid">
        {Array.from({ length: 10 }, (_, index) => {
          const spot = index + 1;
          const progress = getSpotProgress(data, player, spot);
          return (
            <button
              key={spot}
              type="button"
              className={`spot-tile ${player.activeSpot === spot ? "active" : ""}`}
              aria-pressed={player.activeSpot === spot}
              disabled={!progress.unlocked}
              onClick={() => onSelect(spot)}
            >
              <span>W{spot}</span>
              <strong>{progress.unlocked ? `阶段 ${Math.min(progress.progress.claimedStage + 1, 4)}/4` : "锁定"}</strong>
              <small>
                {env.layerLabel} · 活性 {env.activityCoefficient}
              </small>
              <i style={{ inlineSize: `${progress.percent}%` }} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function CastPanel({
  data,
  player,
  lastCatch,
  onCast,
  onToggleAuto
}: {
  data: FishingData;
  player: PlayerState;
  lastCatch: CaughtFish | null;
  onCast: () => void;
  onToggleAuto: () => void;
}) {
  const basket = getBasket(data, player.activeSpot, player.activeStrategy);
  const consumption = getConsumption(data, player.activeSpot, player.activeStrategy);
  const hourlyNet = estimateHourlyNet(data, player);
  const activeTackle = getActiveTackle(data, player);
  const owned = player.ownedTackle[activeTackle.id];

  return (
    <section className="panel cast-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">抛竿</p>
          <h2>一键结算</h2>
        </div>
        <span className="status-pill">每小时 {formatNumber(hourlyNet)}</span>
      </div>
      <div className="cast-meters">
        <Metric icon={<Fish size={18} />} label="策略篮" value={basket.id.replace("basket-", "")} sub={`${basket.fish_count} 权重基数`} />
        <Metric icon={<CircleDollarSign size={18} />} label="单次成本" value={`${consumption.gold + consumption.ticket_cost}`} sub={`体力 ${consumption.stamina}`} />
        <Metric icon={<ShieldCheck size={18} />} label="耐久" value={`${owned?.durability.toFixed(1) ?? 0}%`} sub={activeTackle.rod} />
      </div>
      <div className="cast-actions">
        <button className="primary-button" type="button" onClick={onCast}>
          <Play size={18} />
          抛竿
        </button>
        <button className={player.autoFishing ? "secondary-button active" : "secondary-button"} type="button" onClick={onToggleAuto}>
          {player.autoFishing ? <Pause size={18} /> : <LineChart size={18} />}
          {player.autoFishing ? "停止自动" : "自动钓鱼"}
        </button>
      </div>
      <div className="result-card">
        {lastCatch ? (
          <>
            <span className={`quality-tag quality-${qualityClass(lastCatch.qualityTier)}`}>{lastCatch.displayQuality}</span>
            {fishBroadcastLabel(lastCatch.broadcastTier) && <span className="status-pill">{fishBroadcastLabel(lastCatch.broadcastTier)}</span>}
            <h3>{lastCatch.speciesName}</h3>
            <dl>
              <div>
                <dt>重量</dt>
                <dd>{lastCatch.weightKg}kg</dd>
              </div>
              <div>
                <dt>长度</dt>
                <dd>{lastCatch.lengthCm}cm</dd>
              </div>
              <div>
                <dt>单价</dt>
                <dd>{lastCatch.price} 金币</dd>
              </div>
              <div>
                <dt>天气</dt>
                <dd>{lastCatch.weatherModifier}x</dd>
              </div>
              <div>
                <dt>水层</dt>
                <dd>{lastCatch.layerModifier}x</dd>
              </div>
            </dl>
          </>
        ) : (
          <p>点击抛竿后，鱼种、重量、长度、单价、天气修正和水层修正会在这里生成。</p>
        )}
      </div>
    </section>
  );
}

function EnvironmentPanel({
  env,
  data,
  player
}: {
  env: ReturnType<typeof getEnvironmentSummary>;
  data: FishingData;
  player: PlayerState;
}) {
  const activeTackle = getActiveTackle(data, player);
  return (
    <section className="panel environment-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">环境因子</p>
          <h2>实时修正面板</h2>
        </div>
        <span className="status-pill">{activeTackle.method}</span>
      </div>
      <div className="env-grid">
        <EnvItem label="天气" value={env.weather} />
        <EnvItem label="水温" value={temperatureLabel(env.weather)} />
        <EnvItem label="活性系数" value={`${env.activityCoefficient}`} />
        <EnvItem label="气压" value={env.pressure} />
        <EnvItem label="风力风向" value={env.wind} />
        <EnvItem label="当前水层" value={env.layerLabel} />
      </div>
    </section>
  );
}

function EnvItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="env-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function CreelPanel({
  data,
  player,
  sortMode,
  filterMode,
  onSort,
  onFilter,
  onSell,
  onSellAll
}: {
  data: FishingData;
  player: PlayerState;
  sortMode: SortMode;
  filterMode: FilterMode;
  onSort: (mode: SortMode) => void;
  onFilter: (mode: FilterMode) => void;
  onSell: (fishId: string) => void;
  onSellAll: () => void;
}) {
  const fish = useMemo(() => {
    return player.creel
      .filter((item) => filterFish(item, filterMode))
      .sort((a, b) => {
        if (sortMode === "xp") {
          return b.xp - a.xp;
        }
        if (sortMode === "weight") {
          return a.weightKg - b.weightKg;
        }
        return b.price - a.price;
      });
  }, [filterMode, player.creel, sortMode]);
  const protectedCount = player.creel.filter((item) => isFishProtectedByTask(player, item.speciesName)).length;

  return (
    <section className="panel tall-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">鱼护</p>
          <h2>{player.creel.length} 条待处理</h2>
        </div>
        <button className="secondary-button compact" type="button" onClick={onSellAll}>
          <Coins size={16} />
          卖非任务鱼
        </button>
      </div>
      <div className="toolbar-row">
        <label>
          排序
          <select value={sortMode} onChange={(event) => onSort(event.target.value as SortMode)}>
            <option value="price">价格倒序</option>
            <option value="xp">经验倒序</option>
            <option value="weight">重量正序</option>
          </select>
        </label>
        <label>
          筛选
          <select value={filterMode} onChange={(event) => onFilter(event.target.value as FilterMode)}>
            <option value="all">全部</option>
            <option value="free">免费</option>
            <option value="xp">有经验</option>
            <option value="cost">有消耗</option>
            <option value="weight">有重量</option>
            <option value="length">有长度</option>
            <option value="price">有价格</option>
            <option value="quality">有品质</option>
          </select>
        </label>
      </div>
      <p className="panel-note">任务鱼保护：{protectedCount} 条。受保护鱼不会出现在批量卖出范围内。</p>
      <div className="fish-list">
        {fish.length === 0 ? (
          <p className="empty-state">鱼护为空。先抛一竿，把闭环跑起来。</p>
        ) : (
          fish.map((item) => {
            const protectedByTask = isFishProtectedByTask(player, item.speciesName);
            return (
              <article className="fish-row" key={item.id}>
                <span className={`quality-dot quality-${qualityClass(item.qualityTier)}`} />
                <div>
                  <h3>{item.speciesName}</h3>
                  <p>
                    {item.displayQuality}{fishBroadcastLabel(item.broadcastTier) ? ` · ${fishBroadcastLabel(item.broadcastTier)}` : ""} · {item.weightKg}kg · {item.lengthCm}cm · {data.layer_labels[item.waterLayer]}
                  </p>
                </div>
                <strong>{item.price}</strong>
                <button type="button" className="icon-button" disabled={protectedByTask} onClick={() => onSell(item.id)} title="卖鱼">
                  <Coins size={16} />
                </button>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}

function ShopPanel({
  data,
  player,
  env,
  onBuy,
  onRepair
}: {
  data: FishingData;
  player: PlayerState;
  env: ReturnType<typeof getEnvironmentSummary>;
  onBuy: (tackleId: string) => void;
  onRepair: (tackleId: string) => void;
}) {
  return (
    <section className="panel shop-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">商店</p>
          <h2>48 套钓具</h2>
        </div>
        <span className="status-pill">
          <CloudSun size={14} />
          {env.weather} · {env.activityCoefficient}
        </span>
      </div>
      <div className="shop-list">
        {data.tackle_sets.map((tackle) => (
          <TackleRow
            key={tackle.id}
            data={data}
            player={player}
            tackle={tackle}
            onBuy={onBuy}
            onRepair={onRepair}
          />
        ))}
      </div>
    </section>
  );
}

function TackleRow({
  data,
  player,
  tackle,
  onBuy,
  onRepair
}: {
  data: FishingData;
  player: PlayerState;
  tackle: TackleSet;
  onBuy: (tackleId: string) => void;
  onRepair: (tackleId: string) => void;
}) {
  const owned = player.ownedTackle[tackle.id];
  const price = getTacklePrice(data, tackle);
  const selected = player.activeTackle === tackle.id;
  return (
    <article className={`tackle-row ${selected ? "selected" : ""}`}>
      <div>
        <h3>
          W{Math.min(10, tackle.weight_segment)} · {tackle.strategy}
        </h3>
        <p>
          {tackle.rod} · {tackle.method} · {tackle.bait}
        </p>
      </div>
      <span className={`quality-tag quality-${qualityClass(tackle.quality)}`}>{tackle.quality}</span>
      <strong>{owned ? `${owned.durability.toFixed(0)}%` : price.price}</strong>
      <button className="icon-button" type="button" onClick={() => onBuy(tackle.id)} title={owned ? "装备" : "购买"}>
        <ShoppingBag size={16} />
      </button>
      <button className="icon-button" type="button" disabled={!owned || owned.durability >= 100} onClick={() => onRepair(tackle.id)} title="维修">
        <Wrench size={16} />
      </button>
    </article>
  );
}

function TaskPanel({ player, onComplete }: { player: PlayerState; onComplete: (taskId: string) => void }) {
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">协会</p>
          <h2>鱼市任务</h2>
        </div>
        <span className="status-pill">第 {player.currentDay} 天</span>
      </div>
      <div className="task-list">
        {player.marketTasks.map((task) => {
          const count = player.creel.filter((fish) => fish.speciesName === task.fishName).length;
          return (
            <article className={task.completed ? "task-row completed" : "task-row"} key={task.id}>
              <div>
                <h3>{task.fishName}</h3>
                <p>
                  {count}/{task.needed} · 奖励 {task.rewardGold} 金币 + {task.rewardPoints} 积分
                </p>
              </div>
              <button className="secondary-button compact" type="button" disabled={task.completed || count < task.needed} onClick={() => onComplete(task.id)}>
                <PackageCheck size={16} />
                交付
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function LogPanel({ player, onClear }: { player: PlayerState; onClear: () => void }) {
  return (
    <section className="panel log-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">日志</p>
          <h2>最近动作</h2>
        </div>
        <button className="icon-button" type="button" onClick={onClear} title="清空日志">
          <Trash2 size={16} />
        </button>
      </div>
      <div className="log-list">
        {player.logs.length === 0 ? (
          <p className="empty-state">暂无日志。</p>
        ) : (
          player.logs.map((log) => (
            <article className={`log-row tone-${log.tone}`} key={log.id}>
              <span>{log.at}</span>
              <p>{log.message}</p>
            </article>
          ))
        )}
      </div>
    </section>
  );
}

function normalizeSavedState(data: FishingData, saved: PlayerState): PlayerState {
  const activeTackle = data.tackle_sets.some((tackle) => tackle.id === saved.activeTackle)
    ? saved.activeTackle
    : data.tackle_sets[0].id;
  return {
    ...saved,
    tickets: saved.tickets ?? 3,
    activityPoints: saved.activityPoints ?? 0,
    activityClaims: saved.activityClaims ?? [],
    sessionEvidence: saved.sessionEvidence ?? [],
    activeSpot: Math.max(1, Math.min(10, saved.activeSpot || 1)),
    activeStrategy: STRATEGIES.includes(saved.activeStrategy) ? saved.activeStrategy : "跑刀",
    activeTackle,
    logs: saved.logs ?? [],
    creel: (saved.creel ?? []).map(normalizeCaughtFishQuality),
    progress: saved.progress ?? { 1: { hours: 0, claimedStage: 0 } },
    marketTasks: saved.marketTasks?.length ? saved.marketTasks : createInitialState(data).marketTasks
  };
}

function filterFish(fish: CaughtFish, mode: FilterMode): boolean {
  if (mode === "free") {
    return fish.cost === 0;
  }
  if (mode === "xp") {
    return fish.xp > 0;
  }
  if (mode === "cost") {
    return fish.cost > 0;
  }
  if (mode === "weight") {
    return fish.weightKg > 0;
  }
  if (mode === "length") {
    return fish.lengthCm > 0;
  }
  if (mode === "price") {
    return fish.price > 0;
  }
  if (mode === "quality") {
    return fish.qualityTier > 1;
  }
  return true;
}

function qualityClass(quality: FishQualityTier | string): string {
  if (quality === 5 || quality === "紫") {
    return "legend";
  }
  if (quality === 4 || quality === "蓝") {
    return "rare";
  }
  if (quality === 2 || quality === 3 || quality === "绿") {
    return "good";
  }
  return "common";
}

function temperatureLabel(weather: string): string {
  if (weather === "高温") {
    return "偏暖";
  }
  if (weather === "低温") {
    return "偏冷";
  }
  if (weather === "雨") {
    return "冷活跃";
  }
  return "稳定";
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("zh-CN").format(value);
}
