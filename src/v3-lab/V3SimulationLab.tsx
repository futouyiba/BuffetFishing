import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Database, Download, Play, ShieldAlert } from "lucide-react";
import {
  V3_W5_SIMULATION_SNAPSHOT,
  type V3SimulationProfile
} from "../data/v3SimulationSnapshot";
import {
  runV3Simulation,
  type V3SimulationResultSnapshot
} from "../domain/v3Simulation";

const DEFAULT_OPTIONS = {
  profileId: "w5-mid" as V3SimulationProfile["id"],
  durationMinutes: 300,
  seed: 20260723
};

function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value);
}

function formatDelta(value: number, digits = 0) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${formatNumber(value, digits)}`;
}

function downloadResult(result: V3SimulationResultSnapshot) {
  const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = `${result.runId}.json`;
  anchor.click();
  URL.revokeObjectURL(href);
}

export function V3SimulationLab() {
  const [profileId, setProfileId] = useState<V3SimulationProfile["id"]>(DEFAULT_OPTIONS.profileId);
  const [durationMinutes, setDurationMinutes] = useState(DEFAULT_OPTIONS.durationMinutes);
  const [seed, setSeed] = useState(DEFAULT_OPTIONS.seed);
  const [result, setResult] = useState(() => runV3Simulation(DEFAULT_OPTIONS));
  const profile = useMemo(
    () => V3_W5_SIMULATION_SNAPSHOT.profiles.find((item) => item.id === profileId)!,
    [profileId]
  );

  function handleRun() {
    setResult(runV3Simulation({ profileId, durationMinutes, seed }));
  }

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: "v3-simulation-lab",
        source: V3_W5_SIMULATION_SNAPSHOT.source,
        scenario: V3_W5_SIMULATION_SNAPSHOT.scenario,
        blockedFields: V3_W5_SIMULATION_SNAPSHOT.blockedFields.map((field) => ({
          range: field.sourceRange,
          rawFieldName: field.rawFieldName,
          valueState: field.valueState
        })),
        result
      });
    return () => {
      delete window.render_game_to_text;
    };
  }, [result]);

  return (
    <main className="v3-lab-shell">
      <header className="v3-lab-header">
        <a href="#simulator" className="v3-back-link">
          <ArrowLeft size={16} />
          返回模拟器
        </a>
        <div>
          <p className="v3-kicker">V3 · READ-ONLY SIMULATION PIPELINE</p>
          <h1>数值闭环实验台</h1>
          <p>从 V3 来源快照运行确定性仿真，输出独立结果文件；正式母表保持只读。</p>
        </div>
        <div className="v3-source-badge">
          <Database size={18} />
          <span>
            <strong>Revision {V3_W5_SIMULATION_SNAPSHOT.source.workbookRevision}</strong>
            <small>{V3_W5_SIMULATION_SNAPSHOT.source.mode}</small>
          </span>
        </div>
      </header>

      <section className="v3-status-strip" aria-label="来源状态">
        <div>
          <span>输入快照</span>
          <strong>{V3_W5_SIMULATION_SNAPSHOT.snapshotId}</strong>
        </div>
        <div>
          <span>适配器</span>
          <strong>{V3_W5_SIMULATION_SNAPSHOT.adapterVersion}</strong>
        </div>
        <div>
          <span>场景</span>
          <strong>{V3_W5_SIMULATION_SNAPSHOT.scenario.label}</strong>
        </div>
        <div className="blocked">
          <span>阻断字段</span>
          <strong>{V3_W5_SIMULATION_SNAPSHOT.blockedFields.length} 项未参与计算</strong>
        </div>
      </section>

      <div className="v3-lab-grid">
        <aside className="v3-control-panel">
          <div className="v3-section-heading">
            <span>01 · 输入</span>
            <h2>运行参数</h2>
          </div>
          <label>
            <span>提纯策略</span>
            <select value={profileId} onChange={(event) => setProfileId(event.target.value as V3SimulationProfile["id"])}>
              {V3_W5_SIMULATION_SNAPSHOT.profiles.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.strategy} · {item.basketName}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>仿真时长（分钟）</span>
            <input
              min={1}
              max={1440}
              type="number"
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(Number(event.target.value))}
            />
          </label>
          <label>
            <span>随机种子</span>
            <input type="number" value={seed} onChange={(event) => setSeed(Number(event.target.value))} />
          </label>
          <button className="v3-run-button" type="button" onClick={handleRun}>
            <Play size={17} fill="currentColor" />
            运行并生成快照
          </button>

          <div className="v3-input-ledger">
            <h3>当前配置</h3>
            <dl>
              <div><dt>刺鱼成功率</dt><dd>{formatNumber(profile.fields.strikeSuccessRate.value * 100, 0)}%</dd></div>
              <div><dt>搏鱼成功率</dt><dd>{formatNumber(profile.fields.fightSuccessRate.value * 100, 0)}%</dd></div>
              <div><dt>成功耗时</dt><dd>{profile.fields.successFightSeconds.value}s</dd></div>
              <div><dt>失败耗时</dt><dd>{profile.fields.failureSeconds.value}s</dd></div>
              <div><dt>鱼篮</dt><dd>{profile.basketId}</dd></div>
              <div><dt>实际消耗/h</dt><dd>{formatNumber(profile.fields.actualConsumptionPerHour.value)}</dd></div>
            </dl>
          </div>
        </aside>

        <section className="v3-results-panel">
          <div className="v3-results-title">
            <div className="v3-section-heading">
              <span>02 · 结果</span>
              <h2>{result.profile.strategy}运行快照</h2>
            </div>
            <div>
              <span className="v3-run-id">{result.runId}</span>
              <button type="button" className="v3-export-button" onClick={() => downloadResult(result)}>
                <Download size={15} />
                导出 JSON
              </button>
            </div>
          </div>

          <div className="v3-metric-grid">
            <MetricCard
              label="每小时条数"
              actual={formatNumber(result.metrics.fishPerHour, 2)}
              target={formatNumber(result.targets.fishPerHour)}
              delta={formatDelta(result.deltas.fishPerHour, 2)}
            />
            <MetricCard
              label="每小时毛收益"
              actual={formatNumber(result.metrics.grossPerHour)}
              target={formatNumber(result.targets.grossPerHour)}
              delta={formatDelta(result.deltas.grossPerHour)}
            />
            <MetricCard
              label="实际 RTP"
              actual={formatNumber(result.metrics.actualRtp, 4)}
              target={formatNumber(result.targets.targetRtp, 2)}
              delta={formatDelta(result.deltas.actualRtp, 4)}
            />
            <MetricCard
              label="每小时净收益"
              actual={formatNumber(result.metrics.netPerHour)}
              target="—"
              delta={`${result.metrics.netPerHour >= 0 ? "盈余" : "缺口"}`}
            />
          </div>

          <div className="v3-detail-grid">
            <article>
              <h3>运行账本</h3>
              <dl>
                <div><dt>尝试次数</dt><dd>{result.metrics.attempts}</dd></div>
                <div><dt>成功入篮</dt><dd>{result.metrics.landed}</dd></div>
                <div><dt>刺鱼失败</dt><dd>{result.metrics.failedStrike}</dd></div>
                <div><dt>搏鱼失败</dt><dd>{result.metrics.failedFight}</dd></div>
                <div><dt>综合成功率</dt><dd>{formatNumber(result.metrics.successRate * 100, 2)}%</dd></div>
                <div><dt>结算时长</dt><dd>{formatNumber(result.metrics.elapsedSeconds)}s</dd></div>
              </dl>
            </article>
            <article>
              <h3>鱼篮产出</h3>
              <div className="v3-species-list">
                {result.species.map((item) => (
                  <div key={item.referenceSpecies}>
                    <span>{item.referenceSpecies}</span>
                    <strong>{item.landed} 条</strong>
                    <small>{formatNumber(item.gross)}</small>
                  </div>
                ))}
              </div>
            </article>
          </div>

          <div className="v3-warning-box">
            <ShieldAlert size={19} />
            <div>
              <strong>来源护栏</strong>
              <ul>
                {result.warnings.map((warning) => <li key={warning}>{warning}</li>)}
              </ul>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function MetricCard({ label, actual, target, delta }: { label: string; actual: string; target: string; delta: string }) {
  return (
    <article className="v3-metric-card">
      <span>{label}</span>
      <strong>{actual}</strong>
      <small>目标 {target}</small>
      <b>{delta}</b>
    </article>
  );
}
