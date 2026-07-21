import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, BatteryMedium, Bug, CheckCircle2, ChevronLeft, CircleGauge, Link2, Maximize2, Minus, MoveHorizontal, Pause, Play, Plus, RotateCcw, TriangleAlert, Waves } from "lucide-react";
import { applyV7RuntimeViewToFightLab, createFightLabState, serializeFightLabState, stepFightLab, type FightLabConfiguration } from "./createLabState";
import { FightLabCanvas } from "./FightLabCanvas";
import type { FightLabState } from "./types";
import { loadPendingFight, saveFightResult, type PendingFightSession } from "../game-mode/fightSession";

const FIXED_STEP_SECONDS = 1 / 120;

export function FightLab() {
  const pendingFightRef = useRef<PendingFightSession | null>(loadFightSessionForCurrentRun());
  const resultWrittenRef = useRef(false);
  const stateRef = useRef<FightLabState>(createSessionFightState(pendingFightRef.current));
  const renderRef = useRef<() => void>(() => undefined);
  const frameRef = useRef<number | null>(null);
  const previousTimeRef = useRef<number | null>(null);
  const accumulatorRef = useRef(0);
  const [snapshot, setSnapshot] = useState(() => serializeFightLabState(stateRef.current));

  const publish = useCallback(() => {
    renderRef.current();
    setSnapshot(serializeFightLabState(stateRef.current));
  }, []);

  const advanceBy = useCallback(
    (milliseconds: number) => {
      const state = stateRef.current;
      const stepCount = Math.max(1, Math.round(milliseconds / (FIXED_STEP_SECONDS * 1000)));
      const startedAt = performance.now();
      for (let step = 0; step < stepCount; step += 1) {
        stepFightLab(state, FIXED_STEP_SECONDS);
      }
      state.performance.physicsMs = performance.now() - startedAt;
      publish();
    },
    [publish]
  );

  const resetWithConfiguration = useCallback((configuration: Partial<FightLabConfiguration> = {}) => {
    const current = stateRef.current;
    stateRef.current = createSessionFightState(pendingFightRef.current, {
      linePreset: configuration.linePreset ?? current.configuration.linePreset,
      rodPower: configuration.rodPower ?? current.configuration.rodPower,
      rodAction: configuration.rodAction ?? current.configuration.rodAction,
      rodLoadPreset: configuration.rodLoadPreset ?? current.configuration.rodLoadPreset,
      fullBendStability: configuration.fullBendStability ?? current.configuration.fullBendStability,
      nodeCount: configuration.nodeCount ?? (current.line.nodeCount as FightLabConfiguration["nodeCount"])
    });
    accumulatorRef.current = 0;
    previousTimeRef.current = null;
    publish();
  }, [publish]);

  const reset = useCallback(() => resetWithConfiguration(), [resetWithConfiguration]);

  useEffect(() => {
    window.render_game_to_text = () => JSON.stringify(serializeFightLabState(stateRef.current));
    window.advanceTime = (milliseconds: number) => {
      stateRef.current.paused = true;
      advanceBy(Math.max(0, milliseconds));
    };
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [advanceBy]);

  useEffect(() => {
    function frame(now: number) {
      const state = stateRef.current;
      const previous = previousTimeRef.current ?? now;
      const deltaSeconds = Math.min(0.05, (now - previous) / 1000);
      previousTimeRef.current = now;

      if (!state.paused) {
        accumulatorRef.current += deltaSeconds;
        const startedAt = performance.now();
        while (accumulatorRef.current >= FIXED_STEP_SECONDS) {
          stepFightLab(state, FIXED_STEP_SECONDS);
          accumulatorRef.current -= FIXED_STEP_SECONDS;
        }
        state.performance.physicsMs = performance.now() - startedAt;
        state.performance.fps = deltaSeconds > 0 ? 1 / deltaSeconds : 60;
        renderRef.current();
      }
      frameRef.current = requestAnimationFrame(frame);
    }
    frameRef.current = requestAnimationFrame(frame);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setSnapshot(serializeFightLabState(stateRef.current)), 160);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const session = pendingFightRef.current;
    if (!session || snapshot.fight.outcome === "active" || resultWrittenRef.current) return;
    resultWrittenRef.current = true;
    saveFightResult(session, snapshot.fight.outcome, snapshot.spatial.failureCause, {
      elapsedSeconds: Number((snapshot.elapsedMs / 1000).toFixed(1)),
      primaryRisk: snapshot.spatial.primaryRisk,
      remainingFishStaminaPercent: Math.round(snapshot.fish.stamina / Math.max(1, snapshot.fish.maxStamina) * 100),
      frictionWearPercent: Math.round(snapshot.spatial.frictionWear * 100),
      structureEscapes: snapshot.spatial.structureEscapes,
      nearshoreTurnTriggered: snapshot.spatial.nearshoreTurnTriggered,
      nearshoreResponseSeconds: Number(snapshot.spatial.nearshoreResponseSeconds.toFixed(2)),
      nearshoreSlackPeakPercent: Math.round(snapshot.spatial.nearshoreSlackPeak * 100)
    });
  }, [snapshot.fight.outcome]);

  useEffect(() => {
    const pressed = new Set<string>();

    const updateAxes = () => {
      const controls = stateRef.current.controls;
      controls.moveAxis = (pressed.has("d") || pressed.has("arrowright") ? 1 : 0) - (pressed.has("a") || pressed.has("arrowleft") ? 1 : 0);
      controls.rodAxis = (pressed.has("w") || pressed.has("arrowup") ? 1 : 0) - (pressed.has("s") || pressed.has("arrowdown") ? 1 : 0);
      controls.reeling = pressed.has(" ") || pressed.has("space");
    };

    function handleKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return;
      const key = event.key.toLowerCase();
      if (key === "enter" && pendingFightRef.current && stateRef.current.fight.outcome !== "active") {
        event.preventDefault();
        window.location.hash = "#game";
        return;
      }
      if (["a", "d", "w", "s", "arrowleft", "arrowright", "arrowup", "arrowdown", " ", "space"].includes(key)) {
        event.preventDefault();
        pressed.add(key);
        updateAxes();
      }
      if (key === "f") {
        event.preventDefault();
        void document.documentElement.requestFullscreen?.();
      }
      if (key === "p") {
        stateRef.current.paused = !stateRef.current.paused;
        publish();
      }
      if (key === "r") reset();
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return;
      pressed.delete(event.key.toLowerCase());
      updateAxes();
    }

    function handlePointerDown(event: MouseEvent) {
      if (event.button === 0 && event.target instanceof HTMLCanvasElement) {
        stateRef.current.controls.reeling = true;
      }
    }

    function handlePointerUp() {
      stateRef.current.controls.reeling = false;
      pressed.delete(" ");
      pressed.delete("space");
    }

    function handleWheel(event: WheelEvent) {
      if (!(event.target instanceof HTMLCanvasElement)) return;
      event.preventDefault();
      const direction = event.deltaY > 0 ? -1 : 1;
      stateRef.current.reel.dragThreshold = Math.max(80, Math.min(450, stateRef.current.reel.dragThreshold + direction * 10));
      publish();
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("mouseup", handlePointerUp);
    window.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("mouseup", handlePointerUp);
      window.removeEventListener("wheel", handleWheel);
    };
  }, [publish, reset]);

  const setMode = (mode: FightLabState["mode"]) => {
    stateRef.current.mode = mode;
    publish();
  };

  const adjustDrag = (delta: number) => {
    stateRef.current.reel.dragThreshold = Math.max(80, Math.min(450, stateRef.current.reel.dragThreshold + delta));
    publish();
  };

  return (
    <main className={`fight-lab-shell ${pendingFightRef.current ? "session-mode" : ""}`}>
      <header className="fight-lab-header">
        <div>
          {pendingFightRef.current ? (
            <>
              <span className="lab-session-lock">BUFFET FISHING · 搏鱼记录</span>
              <div className="fight-session-title"><span>{pendingFightRef.current.venueName ?? `第 ${pendingFightRef.current.venue} 水域`}</span><h1>{pendingFightRef.current.pointName}</h1></div>
              <p>目标身份未知 · 保持有效张力，先处理当前唯一风险</p>
              {pendingFightRef.current.strikeQuality && <span className={`lab-strike-feedback ${pendingFightRef.current.strikeQuality}`}>刺鱼 {strikeQualityLabel(pendingFightRef.current.strikeQuality)} · 初始钩牢 {Math.round(snapshot.fight.hookRetention * 100)}%</span>}
            </>
          ) : (
            <>
              <a className="lab-back-link" href="#simulator"><ChevronLeft size={16} /> 返回成长模拟器</a>
              <p className="eyebrow">PHYSICS VERTICAL SLICE</p>
              <h1>搏鱼实验室</h1>
              <p>先建立可观测、可重复的物理试验场，再逐步接入鱼线、鱼竿与搏鱼操作。</p>
            </>
          )}
        </div>
        <div className="lab-header-actions">
          {!pendingFightRef.current && <button type="button" className="secondary-button compact" onClick={() => setMode(snapshot.mode === "debug" ? "game" : "debug")}><Bug size={15} /> {snapshot.mode === "debug" ? "关闭调试显示" : "打开调试显示"}</button>}
          <button type="button" className="icon-button" title="全屏（F）" onClick={() => void document.documentElement.requestFullscreen?.()}>
            <Maximize2 size={17} />
          </button>
        </div>
      </header>

      <section className="fight-lab-grid">
        <div className="fight-stage-card">
          <div className="fight-stage-toolbar">
            <div>
              <span className={`lab-live-dot ${snapshot.paused ? "paused" : ""}`} />
              {snapshot.paused ? "已暂停" : pendingFightRef.current ? `搏鱼中 · ${(snapshot.elapsedMs / 1000).toFixed(1)} 秒` : "实时运行"}
            </div>
            <div className="lab-toolbar-actions">
              <button
                type="button"
                className="secondary-button compact"
                onClick={() => {
                  stateRef.current.paused = !stateRef.current.paused;
                  publish();
                }}
              >
                {snapshot.paused ? <Play size={15} /> : <Pause size={15} />}
                {snapshot.paused ? "继续" : "暂停"}
              </button>
              <button type="button" className="secondary-button compact" onClick={reset}>
                <RotateCcw size={15} /> 重置
              </button>
            </div>
          </div>
          <FightLabCanvas
            stateRef={stateRef}
            onReady={useCallback(
              (render: () => void) => {
                renderRef.current = render;
                publish();
              },
              [publish]
            )}
          />
          {!pendingFightRef.current && <TensionGauge
            tension={snapshot.line.tension}
            loadRatio={snapshot.rod.loadRatio}
            maxTension={snapshot.rod.maxTension}
            tautness={snapshot.line.tautness}
          />}
          {!pendingFightRef.current && <FishTelemetryCard
            fish={snapshot.fish}
            rodTipTension={snapshot.line.rodTipTension}
            fishEndpointTension={snapshot.line.fishEndpointTension}
            sessionMode={false}
          />}
          {snapshot.fight.outcome === "active" && (
            <section className={`fight-primary-risk risk-${snapshot.spatial.primaryRisk}`} role="status" aria-live="polite">
              {snapshot.spatial.primaryRisk === "recover-window" || snapshot.spatial.primaryRisk === "steady" ? <CheckCircle2 size={21} /> : snapshot.spatial.primaryRisk === "cover-threat" || snapshot.spatial.primaryRisk === "structure-friction" ? <MoveHorizontal size={21} /> : <TriangleAlert size={21} />}
              <div><strong>{snapshot.spatial.primaryLabel}</strong><span>{snapshot.spatial.primaryAction}</span></div>
              <small>{snapshot.spatial.secondaryTrend}</small>
            </section>
          )}
          {pendingFightRef.current && snapshot.fight.outcome === "active" && <TacticalFightBand snapshot={snapshot} onAdjustDrag={adjustDrag} />}
          {snapshot.fight.outcome !== "active" && (
            <div className={`fight-result-overlay ${snapshot.fight.outcome}`}>
              <span>{outcomeLabel(snapshot.fight.outcome).eyebrow}</span>
              <strong>{outcomeLabel(snapshot.fight.outcome).title}</strong>
              {snapshot.spatial.failureCause && <p>{fightCauseCopy(snapshot.spatial.failureCause)}</p>}
              {pendingFightRef.current ? (
                <a className="primary-button" href="#game"><ChevronLeft size={16} /> 返回钓场结算</a>
              ) : (
                <button type="button" className="primary-button" onClick={reset}>
                  <RotateCcw size={16} /> 重新开始
                </button>
              )}
            </div>
          )}
          <div className="fight-stage-caption">
            <span>{pendingFightRef.current ? "观察鱼线与风险趋势，优先执行中央动作提示。" : "橙色为 XPBD 鱼线节点，浅色为分段竿身采样点；金色鱼竿表示进入安全满弓。"}</span>
            <span>A/D 移动 · W/S 控竿 · 空格/左键收线 · 滚轮调泄力</span>
          </div>
        </div>

        <aside className="fight-debug-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">LIVE TELEMETRY</p>
              <h2>实时观测</h2>
            </div>
            <Activity size={20} />
          </div>
          <div className="lab-config-grid">
            <label>
              <span>鱼线延展</span>
              <select
                value={snapshot.configuration.linePreset}
                onChange={(event) => resetWithConfiguration({ linePreset: event.target.value as FightLabConfiguration["linePreset"] })}
              >
                <option value="low">低延展</option>
                <option value="medium">中延展</option>
                <option value="high">高延展</option>
              </select>
            </label>
            <label>
              <span>鱼竿硬度</span>
              <select
                value={snapshot.configuration.rodPower}
                onChange={(event) => resetWithConfiguration({ rodPower: event.target.value as FightLabConfiguration["rodPower"] })}
              >
                <option value="hard">硬竿</option>
                <option value="medium">中竿</option>
                <option value="soft">软竿</option>
              </select>
            </label>
            <label>
              <span>鱼竿调性</span>
              <select
                value={snapshot.configuration.rodAction}
                onChange={(event) => resetWithConfiguration({ rodAction: event.target.value as FightLabConfiguration["rodAction"] })}
              >
                <option value="fast">Fast · 竿梢</option>
                <option value="moderate">Moderate · 前半</option>
                <option value="slow">Slow · 全竿</option>
              </select>
            </label>
            <label>
              <span>最大拉力</span>
              <select
                value={snapshot.configuration.rodLoadPreset}
                onChange={(event) => resetWithConfiguration({ rodLoadPreset: event.target.value as FightLabConfiguration["rodLoadPreset"] })}
              >
                <option value="light">轻型 · 160</option>
                <option value="standard">标准 · 420</option>
                <option value="heavy">重型 · 560</option>
              </select>
            </label>
            <label>
              <span>满弓稳线</span>
              <select
                value={snapshot.configuration.fullBendStability ? "on" : "off"}
                onChange={(event) => resetWithConfiguration({ fullBendStability: event.target.value === "on" })}
              >
                <option value="on">装备</option>
                <option value="off">不装备</option>
              </select>
            </label>
            <label>
              <span>物理节点</span>
              <select
                value={snapshot.line.nodeCount}
                onChange={(event) => resetWithConfiguration({ nodeCount: Number(event.target.value) as FightLabConfiguration["nodeCount"] })}
              >
                <option value="16">16</option>
                <option value="32">32</option>
                <option value="64">64</option>
                <option value="128">128</option>
              </select>
            </label>
          </div>
          <MetricRow label="运行时间" value={`${(snapshot.elapsedMs / 1000).toFixed(1)} s`} />
          <MetricRow label="鱼线节点" value={`${snapshot.line.nodeCount}`} />
          <MetricRow label="鱼线静长" value={`${snapshot.line.restLength.toFixed(1)} px`} />
          <MetricRow label="实际长度" value={`${snapshot.line.actualLength.toFixed(1)} px`} />
          <MetricRow label="端点直距" value={`${snapshot.line.endpointDistance.toFixed(1)} px`} />
          <MetricRow label="伸长率" value={`${(snapshot.line.stretchRatio * 100).toFixed(2)}%`} />
          <MetricRow label="松弛余量" value={`${(snapshot.line.slackRatio * 100).toFixed(2)}%`} />
          <MetricRow label="竿尖形变" value={`${snapshot.rod.deflection.toFixed(1)} px`} />
          <MetricRow label="鱼竿配置" value={`${snapshot.rod.power} / ${snapshot.rod.action}`} />
          <MetricRow label="鱼竿负载" value={`${(snapshot.rod.loadRatio * 100).toFixed(0)}% / ${snapshot.rod.maxTension}`} />
          <MetricRow label="弯曲利用率" value={`${(snapshot.rod.bendRatio * 100).toFixed(0)}%`} />
          <MetricRow label="满弓稳线" value={snapshot.rod.fullBendSkillActive ? "已激活" : snapshot.rod.fullBend ? "保持中" : "未触发"} />
          <MetricRow label="张力" value={`${snapshot.line.tension.toFixed(2)}`} accent />
          <MetricRow label="竿尖线拉力" value={`${snapshot.line.rodTipTension.toFixed(2)}`} />
          <MetricRow label="鱼端约束拉力" value={`${snapshot.line.fishEndpointTension.toFixed(2)}`} />
          <MetricRow label="张力变化率" value={`${snapshot.line.tensionRate.toFixed(0)} /s`} />
          <MetricRow label="摩擦片阈值" value={`${snapshot.reel.dragThreshold.toFixed(0)}`} />
          <MetricRow label="摇轮阻力" value={`${snapshot.reel.resistance.toFixed(1)}`} />
          <MetricRow label="实际收线" value={`${snapshot.reel.retrieveSpeed.toFixed(1)} px/s`} />
          <MetricRow label="自动出线" value={snapshot.reel.isPayingOut ? `${snapshot.reel.payoutSpeed.toFixed(1)} px/s` : "未触发"} />
          <MetricRow label="蹬地速度保留" value={`${(snapshot.player.moveRetention * 100).toFixed(0)}%`} />
          <MetricRow label="转竿阻力矩" value={`${snapshot.rod.torqueResistance.toFixed(1)}`} />
          <MetricRow label="实际转竿速度" value={`${snapshot.rod.turnSpeed.toFixed(1)}°/s`} />
          <MetricRow label="断线风险" value={`${Math.min(100, (snapshot.fight.overTensionSeconds / snapshot.fight.breakGraceSeconds) * 100).toFixed(0)}%`} />
          <MetricRow label="断竿风险" value={`${Math.min(100, (snapshot.fight.rodOverloadSeconds / snapshot.fight.rodBreakGraceSeconds) * 100).toFixed(0)}%`} />
          <MetricRow label="松线风险" value={`${Math.min(100, (snapshot.fight.slackSeconds / snapshot.fight.slackGraceSeconds) * 100).toFixed(0)}%`} />
          <MetricRow label="鱼耐力（当前 / Max）" value={`${snapshot.fish.stamina.toFixed(1)} / ${snapshot.fish.maxStamina.toFixed(1)}`} />
          <MetricRow label="鱼主动发力" value={`${snapshot.fish.outputForce.toFixed(1)}`} />
          <MetricRow label="鱼发力方向" value={formatDirection(snapshot.fish.forceDirectionX, snapshot.fish.forceDirectionY, snapshot.fish.forceDirectionDeg)} />
          <MetricRow label="线对鱼作用力" value={`${snapshot.fish.lineForce.toFixed(1)}`} />
          <MetricRow label="鱼行为" value={snapshot.fish.behavior} />
          <MetricRow label="物理耗时" value={`${snapshot.performance.physicsMs.toFixed(3)} ms`} />

          <div className="lab-placeholder-card">
            <strong>属性职责</strong>
            <p>硬度管弯多少，调性管哪里弯，最大拉力管何时过载；满弓稳线只在稳定满弓后降低脱钩风险。</p>
          </div>
        </aside>
      </section>
    </main>
  );
}

function loadFightSessionForCurrentRun(): PendingFightSession | null {
  const pending = loadPendingFight();
  if (pending || !import.meta.env.DEV || !new URLSearchParams(window.location.search).has("fightPreview")) return pending;
  return {
    fish: { weightKg: 3.6 } as PendingFightSession["fish"],
    venue: 3,
    venueName: "雾岭水库",
    pointName: "北岸岩脊",
    pointId: "__fight-preview__",
    riskProfile: "w5-open",
    strikeQuality: "firm",
    strikeTimingMs: 186,
    createdAt: Date.now()
  };
}

function createSessionFightState(
  session: PendingFightSession | null,
  configuration: Partial<FightLabConfiguration> = {}
): FightLabState {
  const state = createFightLabState(configuration);
  if (!session) return state;
  const weightScale = Math.sqrt(Math.max(0.05, session.fish.weightKg));
  state.fish.strength = Math.min(190, 66 + weightScale * 28);
  state.fish.endurance = Math.min(2.2, 0.82 + weightScale * 0.22);
  applyV7RuntimeViewToFightLab(state, session.runtimeView, session.riskProfile ?? "foundation");
  state.fish.maxStamina = 100 * state.fish.endurance;
  state.fish.stamina = state.fish.maxStamina;
  state.mode = "game";
  state.spatial.profile = session.riskProfile ?? "foundation";
  if (state.spatial.profile !== "foundation") {
    state.fight.openingGraceSeconds = 2.65;
    state.fight.slackGraceSeconds = 1.05;
  }
  if (session.strikeQuality) {
    state.fight.strikeQuality = session.strikeQuality;
    state.fight.strikeTimingMs = session.strikeTimingMs ?? 0;
    state.fight.slackGraceSeconds *= session.strikeQuality === "firm" ? 1.18 : session.strikeQuality === "shallow" ? 0.82 : 1;
    state.fight.hookRetention = session.strikeQuality === "firm" ? 0.82 : session.strikeQuality === "shallow" ? 0.52 : 0.68;
  }
  if (import.meta.env.DEV && session.pointId === "__fight-preview__") state.paused = true;
  return state;
}

function strikeQualityLabel(quality: NonNullable<PendingFightSession["strikeQuality"]>) {
  if (quality === "firm") return "牢固";
  if (quality === "shallow") return "浅钩";
  return "正常";
}

function MetricRow({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`lab-metric-row ${accent ? "accent" : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function FishTelemetryCard({
  fish,
  rodTipTension,
  fishEndpointTension,
  sessionMode
}: {
  fish: FightLabState["fish"];
  rodTipTension: number;
  fishEndpointTension: number;
  sessionMode: boolean;
}) {
  const staminaRatio = Math.max(0, Math.min(1, fish.stamina / Math.max(1, fish.maxStamina)));
  return (
    <section className="fish-telemetry-card" aria-label="鱼体实时数据">
      <div className="fish-telemetry-heading">
        <span>{sessionMode ? "搏鱼状态" : "鱼体实时数据"}</span>
        <strong>{behaviorLabel(fish.behavior)}</strong>
      </div>
      <div className="fish-stamina-heading">
        <span>耐力（当前 / Max）</span>
        <strong>{fish.stamina.toFixed(1)} / {fish.maxStamina.toFixed(1)}</strong>
      </div>
      <div className="fish-stamina-track"><span style={{ width: `${staminaRatio * 100}%` }} /></div>
      {sessionMode ? (
        <div className="fish-force-grid session-summary">
          <TelemetryDatum label="鱼方向" value={formatDirection(fish.forceDirectionX, fish.forceDirectionY, fish.forceDirectionDeg)} />
          <TelemetryDatum label="张力趋势" value={rodTipTension < 24 ? "下坠" : rodTipTension > 340 ? "过高" : "可控"} />
        </div>
      ) : (
        <>
          <div className="fish-force-grid">
            <TelemetryDatum label="鱼主动发力" value={fish.outputForce.toFixed(1)} />
            <TelemetryDatum label="发力方向" value={formatDirection(fish.forceDirectionX, fish.forceDirectionY, fish.forceDirectionDeg)} />
            <TelemetryDatum label="线对鱼作用力" value={fish.lineForce.toFixed(1)} />
            <TelemetryDatum label="竿尖线拉力" value={rodTipTension.toFixed(1)} />
          </div>
          <small>鱼端约束 {fishEndpointTension.toFixed(1)} × 传力系数 0.32</small>
        </>
      )}
    </section>
  );
}

function TelemetryDatum({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><strong>{value}</strong></div>;
}

function TacticalFightBand({
  snapshot,
  onAdjustDrag
}: {
  snapshot: ReturnType<typeof serializeFightLabState>;
  onAdjustDrag: (delta: number) => void;
}) {
  const tension = Math.max(0, Math.min(1, snapshot.rod.loadRatio));
  const hook = Math.max(0, Math.min(1, snapshot.fight.hookRetention));
  const stamina = Math.max(0, Math.min(1, snapshot.player.stamina / Math.max(1, snapshot.player.maxStamina)));
  const line = Math.max(0, Math.min(1, snapshot.reel.lineRemainingMeters / Math.max(1, snapshot.reel.lineCapacityMeters)));
  const hookTrend = snapshot.fight.hookRetentionTrend < -0.01 ? "下降" : snapshot.fight.hookRetentionTrend > 0.001 ? "恢复" : "稳定";
  const tensionState = snapshot.line.tautness < 0.05 ? "松线" : tension >= 0.9 ? "危险" : tension >= 0.65 ? "偏高" : "可控";

  return (
    <section className="tactical-fight-band" aria-label="搏鱼战术状态">
      <div className={`tactical-metric tension ${tensionState === "危险" ? "danger" : tensionState === "偏高" ? "warning" : ""}`}>
        <div className="tactical-metric-heading"><CircleGauge size={18} /><span>张力</span><strong>{Math.round(tension * 100)}%</strong></div>
        <div className="tactical-track tension-track"><i className="safe-zone" /><b style={{ left: `${Math.min(100, tension * 100)}%` }} /></div>
        <small>{tensionState} · 有效区 36–72%</small>
      </div>
      <div className={`tactical-metric hook ${hookTrend === "下降" ? "warning" : ""}`}>
        <div className="tactical-metric-heading"><Link2 size={18} /><span>钩牢</span><strong>{Math.round(hook * 100)}%</strong></div>
        <div className="tactical-track"><i style={{ width: `${hook * 100}%` }} /></div>
        <small>{hookTrend} · 独立于张力</small>
      </div>
      <div className={`tactical-metric stamina ${stamina < 0.28 ? "warning" : ""}`}>
        <div className="tactical-metric-heading"><BatteryMedium size={18} /><span>STA</span><strong>{Math.round(stamina * 100)}</strong></div>
        <div className="tactical-track"><i style={{ width: `${stamina * 100}%` }} /></div>
        <small>{snapshot.player.exertionRate > 0 ? `消耗 ${snapshot.player.exertionRate.toFixed(1)}/s` : "正在恢复"}</small>
      </div>
      <div className="tactical-metric drag">
        <div className="tactical-metric-heading"><Waves size={18} /><span>泄力</span><strong>{Math.round(snapshot.reel.dragThreshold)}</strong></div>
        <div className="drag-stepper" aria-label="调整泄力">
          <button type="button" title="降低泄力" onClick={() => onAdjustDrag(-10)}><Minus size={15} /></button>
          <span>{snapshot.reel.isPayingOut ? `出线 ${snapshot.reel.payoutSpeed.toFixed(0)}` : "锁定中"}</span>
          <button type="button" title="提高泄力" onClick={() => onAdjustDrag(10)}><Plus size={15} /></button>
        </div>
        <small>滚轮或按钮微调</small>
      </div>
      <div className={`tactical-metric line ${line < 0.2 ? "danger" : ""}`}>
        <div className="tactical-metric-heading"><Activity size={18} /><span>剩余线量</span><strong>{snapshot.reel.lineRemainingMeters.toFixed(1)} m</strong></div>
        <div className="tactical-track"><i style={{ width: `${line * 100}%` }} /></div>
        <small>总容量 {snapshot.reel.lineCapacityMeters.toFixed(0)} m</small>
      </div>
    </section>
  );
}

function formatDirection(x: number, y: number, degrees: number): string {
  const horizontal = x > 0.35 ? "右" : x < -0.35 ? "左" : "";
  const vertical = y > 0.35 ? "下" : y < -0.35 ? "上" : "";
  const label = `${horizontal}${vertical}` || "静止";
  const arrow = x > 0.35 ? (y > 0.35 ? "↘" : y < -0.35 ? "↗" : "→") : x < -0.35 ? (y > 0.35 ? "↙" : y < -0.35 ? "↖" : "←") : y > 0 ? "↓" : "↑";
  return `${arrow} ${label} ${degrees.toFixed(0)}°`;
}

function behaviorLabel(behavior: FightLabState["fish"]["behavior"]): string {
  if (behavior === "pull") return "持续拉扯";
  if (behavior === "burst") return "爆发";
  if (behavior === "recover") return "恢复";
  return "巡游";
}

function fightCauseCopy(cause: NonNullable<FightLabState["spatial"]["failureCause"]>) {
  if (cause === "jump-slack") return "跃水后余线未及时收紧，钩牢持续下降。";
  if (cause === "structure-friction") return "钻障后钓线持续接触结构并磨断。";
  if (cause === "nearshore-slack") return "近岸转向时没有保持跟随，余线导致脱钩。";
  if (cause === "rod-overload") return "鱼竿持续超过承载边界。";
  return "张力持续超过鱼线承载边界。";
}

function TensionGauge({
  tension,
  loadRatio,
  maxTension,
  tautness
}: {
  tension: number;
  loadRatio: number;
  maxTension: number;
  tautness: number;
}) {
  const percentage = Math.max(0, loadRatio * 100);
  const level = percentage >= 90 ? "danger" : percentage >= 65 ? "warning" : "safe";
  const isSlack = tautness < 0.05;
  return (
    <div
      className={`tension-gauge ${level} ${isSlack ? "slack" : ""}`}
      role="progressbar"
      aria-label="鱼竿最大拉力使用率"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(percentage))}
    >
      <div className="tension-gauge-heading">
        <span>{isSlack ? "鱼线松弛" : "当前拉力"}</span>
        <strong>{percentage.toFixed(0)}%</strong>
      </div>
      <div className="tension-gauge-track">
        <span style={{ width: `${Math.min(100, percentage)}%` }} />
      </div>
      <small>{tension.toFixed(0)} / {maxTension.toFixed(0)}</small>
    </div>
  );
}

function outcomeLabel(outcome: FightLabState["fight"]["outcome"]) {
  if (outcome === "landed") return { eyebrow: "CONTROLLED LANDING", title: "成功上岸" };
  if (outcome === "line-broken") return { eyebrow: "TENSION FAILURE", title: "鱼线断裂" };
  if (outcome === "rod-broken") return { eyebrow: "ROD OVERLOAD", title: "鱼竿过载" };
  return { eyebrow: "HOOK LOST", title: "松线脱钩" };
}
