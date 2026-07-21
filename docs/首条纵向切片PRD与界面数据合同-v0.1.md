# 首条纵向切片 PRD 与界面数据合同 v0.1

状态：F0–F3 制作基线；在搏鱼视觉方向确认前先锁定真实状态、数据责任、交互和验收  
更新时间：2026-07-21  
范围：水域证据 → 当前计划 → 等待/咬口 → 刺鱼 → 搏鱼 → 成功/失败结算 → 下一步  
不包含：正式全量数值、完整钓具库、第二水域内容制作、移动端实时搏鱼和商业化

## 0. 核心裁决

首条纵向切片不是“把现有几个页面串起来”，而是证明一条可追溯的玩家因果链：

```text
我看到了什么证据
→ 我为什么形成这个计划
→ 我为这个计划带了什么配置与代价
→ 我在刺鱼和搏鱼中做了什么
→ 哪个事实首先决定了成功或失败
→ 这次结果如何改变我的下一步
```

本切片遵守四条硬规则：

1. 进入普通玩家界面的每个状态都来自真实底层事实或只读体验信号；
2. 上岸前不显示精确鱼种、重量、品质、电视鱼/星级/超星和价值；
3. 具体数值优先读取两张飞书事实源；两表均无答案时只登记 `source_gap`；
4. 当前本地物理 candidate 可以继续作为隔离探针，但不得标记为正式数值或 validated 体验。

## 1. 用户与验证目标

### 1.1 首要用户任务

给玩家一个“在当前天气下寻找大体型银鲫”的目标，玩家应能：

1. 用天气、地图结构、水层和公共渔获形成一个可解释假设；
2. 选择点位、饵、钓组与策略，并在抛投前复核完整计划；
3. 从有效咬口进入刺鱼，不被提前告知结果；
4. 在搏鱼中辨认当前唯一主风险，并用移动、转竿、收线或泄力作出回应；
5. 上岸或失败后，理解一个主因、最多两个贡献因素和一个下一步；
6. 返回原计划继续、调整、处理鱼获、移动或离场。

### 1.2 体验验证目标

| 目标 | 证明方式 |
| --- | --- |
| 计划是真实的 | 切换钓场、点位、水层或策略后，目标假设、方案、成本和风险同步变化 |
| 风险是可读的 | 不读长说明时，玩家能指出当前最可能的失败原因 |
| 操作具有分工 | 玩家能解释移动、转竿、收线和泄力分别解决什么问题 |
| 刺鱼有后果 | 不同刺鱼质量改变后续钩牢余量或风险，而不只显示评价文案 |
| 失败可学习 | 玩家能复述第一不可逆事件并提出一个合理调整 |
| 结果有连续性 | 结算后返回不丢钓场、点位、证据、方案和下一动作 |

### 1.3 不在本切片证明

- 完整概率曲线和所有天气组合；
- 正式鱼价、任务、活跃与鱼市奖励额度；
- 全装备、全角色等级和完整成长曲线；
- 第二水域的全部 W5 内容；
- 680px 以下实时搏鱼公平性；
- 月卡、BP、活动、排行和付费转化。

## 2. 权威来源与状态

| 类型 | 当前来源 | 用途 |
| --- | --- | --- |
| 用户要求 | 本对话中关于高频切场、天气、渔获、地图图层、品质、钓具、角色、物理、任务和时间公平的说明 | 决定产品方向与边界 |
| 结构化数值 | [FG 数值设计 v3 总表](https://pisn3u3ony2.feishu.cn/sheets/F62ds6uN4hB9wGt7WoRcHAlrn5b)，revision 325 | 程序读取首选 |
| 公式与详细语义 | [数值设计总表](https://pisn3u3ony2.feishu.cn/wiki/IIbQwFPYyijfJ3kN4fBcSxvhn8b)，revision 6833 | 公式、鱼力、角色、钓具与品质补充 |
| 产品合同 | 当前 `docs/` 中 active/candidate 设计合同 | 决定本网页游戏采用、裁剪和验证什么 |
| 当前实现 | `src/game-mode/`、`src/fight-lab/`、`src/domain/` | 说明已经实现到哪里，不覆盖产品需求 |

值状态统一使用：

```text
active：正式采用
validated：已通过目标范围验证
candidate：产品或运行候选
source_gap：两表均未形成可运行答案
probe_only：只允许隔离实验
```

## 3. 端到端状态机

```mermaid
stateDiagram-v2
    [*] --> WaterBrowse
    WaterBrowse --> VenueIntel: 选择水域
    VenueIntel --> PlanDraft: 进入钓场
    PlanDraft --> PlanReady: 点位/水层/饵/钓组/策略完整
    PlanReady --> Waiting: 抛投
    Waiting --> PlanDraft: 收回/调整
    Waiting --> BiteWindow: 有效咬口
    BiteWindow --> StrikeResolved: 刺鱼输入
    BiteWindow --> AttemptSettled: 错过/放弃
    StrikeResolved --> Fighting: 建立钩牢
    StrikeResolved --> AttemptSettled: 未建立钩牢
    Fighting --> AttemptSettled: 上岸/脱钩/断线/断竿/清杯/STA失控
    AttemptSettled --> PlanReady: 再抛
    AttemptSettled --> PlanDraft: 调整
    AttemptSettled --> VenueIntel: 移动
    AttemptSettled --> CatchHandling: 处理鱼获
    AttemptSettled --> [*]: 离场保存
    CatchHandling --> PlanReady: 返回原计划
```

### 3.1 状态不变量

- `BiteWindow` 至 `Fighting` 期间锁定一级导航、每日、商城和通知；
- `Fighting` 失焦时立即清除持续输入，并按公平规则暂停或裁决；
- `AttemptSettled` 之前不写入精确鱼获日志；
- 结算结果只消费已经记录的事实与原因码，不事后猜测；
- 返回任何页面时保持 `plan_id` 和选中状态，除非玩家主动新建计划。

## 4. 页面与状态需求

### 4.1 水域比较 `WaterBrowse`

玩家主问题：哪片水现在值得看？

首屏 P0：

- 水域名称、准入、通行状态；
- 当前天气摘要与更新时间；
- 近期鱼种/稀有记录信号；
- 上次计划状态与离开后变化；
- 当前目标匹配和一个主要风险。

操作：查看水域、继续上次计划、切换水域。选择不扣费；进入水域时才按当天通行规则结算。

异常：

- 无公共记录显示“样本不足”，不解释为无鱼；
- 生态 revision 改变时标记“需复核”，不自动删除原计划；
- 资源不足给恢复路线，不跳转商城。

### 4.2 钓场情报 `VenueIntel`

玩家主问题：当前证据是否支持这个目标？

布局责任：

| 区域 | 内容 |
| --- | --- |
| 上方环境条 | 天气、气温、水温、风、气压趋势、更新时间 |
| 主地图 | 稳定底图、一个主分析层、独立叠加层 |
| 右侧证据 | 公共渔获、新鲜度、粗区域、样本偏差 |
| 决策摘要 | 当前目标、支持/反对证据、风险、进入成本 |

主分析层只允许结构、底质、水温三选一；遮蔽物、钓点和渔获证据独立开关。

### 4.3 当前计划 `PlanDraft / PlanReady`

玩家主问题：这次尝试具体要验证什么？

计划完整条件：

```text
venue + environment snapshot + spot + water layer
+ target hypothesis + bait + method/rig + tackle preset + strategy
+ expected cost + primary risk + duration band
+ supporting evidence + contradicting evidence + provenance
```

`PlanReady` 主 CTA 前固定显示完整摘要。任何字段缺失或来源过期时，CTA 降级为“补齐/复核计划”，不静默使用默认值。

切换规则：

| 改动 | 必须重算/重读 |
| --- | --- |
| 水域 | 环境、鱼篮、准入、通行、全部点位 |
| 点位 | 结构、底质、水层、目标假设、挂底/磨线风险 |
| 水层 | 鱼种适配、钓法/饵适配、等待与呈现 |
| 饵/拟饵 | 目标转化、杂鱼/拒口风险、单竿消耗 |
| 钓组 | 承载、钩口、操作、续航、部件风险 |
| 策略 | 成本、目标纯度、风险、预期时长和路线人格 |

### 4.4 等待 `Waiting`

玩家主问题：当前呈现是否正在形成机会？

显示：当前抛点、饵/拟饵工作层、环境快照、低强度水面/线/浮漂状态、最多一个修正建议。

允许：轻调呈现、收回、重抛。  
禁止：显示目标鱼精确身份、成功率或预定结果。

### 4.5 咬口与刺鱼 `BiteWindow / StrikeResolved`

玩家主问题：现在是否该刺、刺牢了吗？

显示层级：

1. 唯一有效咬口信号；
2. 刺鱼窗口和当前输入；
3. 方向/时机提示；
4. 刺鱼后的动作、声音、线和竿体回应；
5. “牢固/正常/浅钩”只作为结果摘要，后续风险差异必须真实存在。

允许提前显示：估计量级、方向、冲刺/潜底/跃水等可观察行为。  
禁止提前显示：鱼种、重量、品质、稀有身份、售价、订单命中。

### 4.6 搏鱼 `Fighting`

玩家主问题：当前最大风险是什么，我此刻做什么？

```mermaid
flowchart TB
    Risk["中上：一个主风险 + 一个动作"]
    Scene["中心：鱼·线·竿·岸线·遮蔽物"]
    Context["左：方向/行为/空间事件"]
    Resources["右：泄力·线量·STA·部件风险"]
    Pressure["下：张力区 + 邻近独立钩牢趋势"]
    Risk --> Scene
    Context --> Scene
    Resources --> Scene
    Scene --> Pressure
```

普通玩家 HUD P0：

- 主风险标题；
- 一个立即行动建议；
- 张力连续位置、合理区、警戒区和不可逆边界；
- 钩牢剩余/趋势以及当前主要损耗来源；
- 玩家 STA 和当前动作负荷；
- 泄力档位、收/出线状态和剩余线量；
- 鱼方向/行为预兆和结构关系；
- 必要的断线、断竿、清杯冗余警告。

普通玩家 HUD 不显示：

- XPBD 节点、原始求解器参数；
- 张力原始值和完整变化率；
- 鱼精确体力、输出力和 AI 枚举；
- 转竿阻力矩、实际角速度、物理耗时；
- 未观察到的鱼种与品质。

输入：

| 输入 | 行为 | 最低即时反馈 |
| --- | --- | --- |
| `A / D` | 移动 | 角色位移、线角和结构关系变化 |
| `W / S` | 抬/压竿 | 竿体姿态、角速度和受力方向变化 |
| 左键/空格 | 收线 | 轮柄、线量、鱼距、STA 负荷变化 |
| 滚轮 | 调泄力 | 档位、自动出线声音与风险交换变化 |
| `Esc` | 暂停/设置 | 清除持续输入，不直接离场 |

### 4.7 成功/失败结算 `AttemptSettled`

成功四拍：

```text
鱼种/品质/重量揭晓
→ 一个关键做对之处 + 最多两个贡献因素
→ 鱼获/知识/身份意义
→ 推荐动作 + 再抛/调整/处理/移动/离场
```

失败结构：

```text
明确失败类型
→ 第一不可逆事件
→ 一个主要原因 + 最多两个贡献因素
→ 一个操作建议
→ 有充分证据时才给一个配置建议
→ 重试成本与事件保留状态
```

普通鱼允许合并“理解 + 意义”以保持节奏；电视鱼、星级、超星和纪录演出可跳过并在生涯回看。

## 5. 界面数据合同

以下是产品 ViewModel，不要求底层用相同代码结构；但页面必须从同一事实投影，不能各自重算一套结论。

### 5.1 来源引用

```ts
type EvidenceState = "active" | "validated" | "candidate" | "source_gap" | "probe_only";

interface SourceProvenance {
  sourceBook: "fg-v3" | "numeric-master" | "local-contract" | "runtime-probe";
  workbookRevision?: number;
  sourceSheet?: string;
  sheetId?: string;
  sourceRange?: string;
  rawFieldName?: string;
  localFieldName: string;
  valueState: EvidenceState;
  adaptationReason?: string;
  readAt: string;
}
```

### 5.2 当前计划

```ts
interface CurrentFishingPlanViewModel {
  planId: string;
  status: "draft" | "ready" | "stale" | "blocked";
  target: { kind: "free" | "task" | "market" | "explore" | "record"; label: string };
  venue: { id: number; name: string; ecologyRevision: string; phase: string };
  environment: { weather: string; waterTemperature: string; wind: string; pressureTrend: string; observedAt: string };
  spot: { id: string; name: string; structure: string[]; substrate: string[]; cover: string[] };
  waterLayer: "surface" | "mid" | "bottom";
  hypotheses: Array<{ fishRefId?: string; label: string; confidenceLanguage: string; basis: string[] }>;
  presentation: { methodId: string; baitId: string; rigId: string; workingLayer: string };
  tackle: { presetId: string; label: string; primaryShortfall?: string; hardBlock?: string };
  strategy: { id: string; label: string; tradeoff: string };
  expectation: { costBand: string; durationBand: string; primaryRisk: string; targetPurityLanguage: string };
  supportingEvidence: EvidenceCard[];
  contradictingEvidence: EvidenceCard[];
  provenance: SourceProvenance[];
  savedAt: string;
}
```

### 5.3 证据卡

```ts
interface EvidenceCard {
  id: string;
  kind: "weather" | "temperature" | "terrain" | "substrate" | "cover" | "public-catch" | "personal-record";
  statement: string;
  sourceLabel: string;
  freshness: "fresh" | "aging" | "stale" | "unknown";
  bias?: string;
  observedAt?: string;
  ecologyRevision?: string;
}
```

### 5.4 咬口与刺鱼

```ts
interface BiteSessionViewModel {
  sessionId: string;
  planId: string;
  phase: "waiting" | "bite-window" | "strike-resolved" | "missed";
  signal: { label: string; magnitudeLanguage: string; direction?: string };
  strikeWindow: { remainingMs?: number; timingBand?: "early" | "good" | "late" };
  strikeResult?: { quality: "shallow" | "normal" | "firm"; hookInitialBand: string; immediateRisk: string };
  concealedIdentity: true;
  provenance: SourceProvenance[];
}
```

### 5.5 搏鱼 HUD

```ts
type FightFailureRisk = "slack" | "line-break" | "rod-overload" | "spool-out" | "sta-collapse" | "structure-friction";

interface FightHudViewModel {
  sessionId: string;
  elapsedSeconds: number;
  phase: "opening" | "control" | "recovery" | "nearshore" | "resolved";
  targetIdentity: { state: "unknown"; magnitudeLanguage: string };
  primaryRisk: {
    kind: FightFailureRisk | "steady";
    proximityBand: "safe" | "watch" | "urgent" | "irreversible";
    label: string;
    immediateAction: string;
    reasonCode: string;
  };
  tension: {
    position01: number;
    trend: "falling-fast" | "falling" | "steady" | "rising" | "rising-fast";
    zone: "slack" | "control" | "warning" | "overload";
  };
  hookRetention: {
    remaining01: number;
    trend: "recovering" | "steady" | "degrading" | "critical";
    lossReason?: string;
  };
  playerSta: {
    remaining01: number;
    loadBand: "low" | "medium" | "high";
    trend: "recovering" | "steady" | "draining";
  };
  line: {
    remainingMeters?: number;
    remainingBand: "ample" | "watch" | "low" | "spool-out";
    motion: "retrieving" | "holding" | "paying-out";
  };
  drag: { settingBand: "low" | "medium" | "high"; autoPayout: boolean };
  fish: {
    direction: string;
    behaviorCue: string;
    recoveryWindow: boolean;
    structureRelation?: string;
  };
  partRisks: Array<{ part: "rod" | "reel" | "line" | "hook"; band: "safe" | "watch" | "urgent" }>;
  inputHint?: string;
  provenance: SourceProvenance[];
}
```

所有 `0–1` 数值只用于 ViewModel 与可达性替代，不要求以百分比展示给普通玩家。

### 5.6 结算

```ts
interface AttemptSettlementViewModel {
  settlementId: string;
  sessionId: string;
  planId: string;
  kind: "success" | "failure";
  result: {
    failureType?: "unhooked" | "line-broken" | "rod-broken" | "spool-out" | "sta-collapse";
    fish?: { species: string; weightKg: number; baseQuality: string; broadcastTier?: string };
  };
  firstIrreversibleEvent: { reasonCode: string; atSeconds: number; statement: string };
  primaryCause: string;
  contributionFactors: string[]; // 最多 2 条进入首屏
  operationAdvice: string;
  configurationAdvice?: string;
  retainedEvidence?: { kind: string; statement: string };
  valueEffects?: { loop?: string; growth?: string; daily?: string; identity?: string };
  retryCost: string;
  eventRetention: string;
  recommendedAction: "recast" | "adjust" | "handle-catch" | "move" | "leave";
  provenance: SourceProvenance[];
}
```

## 6. 两张飞书表到本切片的最小读取范围

不全量复制工作簿，只建立本切片需要的带 revision 快照。

| 快照 | V3 | 数值总表 | 用途 |
| --- | --- | --- | --- |
| 重量与时长锚点 | `重量段定义`、`主控锚点` | `搏鱼时间` | 目标段与体验锚点 |
| 鱼种与品质 | `鱼种参考库`、`鱼篮明细` | `鱼总表-钓法`、`鱼搏力属性` | 身份、品质、鱼端基础档 |
| 点位与方法 | `目标鱼玩法类型`、`鱼篮明细` | `场景体验设计`、`鱼总表-钓法` | 计划假设与呈现关系 |
| 钓具 | `钓具属性标杆`、`钓组消耗明细` | `钓具标准档位`、`钓具设计`、`属性条目` | 钓组短板、物理输入、成本 |
| 角色 | `人物等级属性` | `角色属性`、`角色装备` | 摇轮、转竿、移动与资源 |
| 搏鱼公式 | `体力消耗明细`、`维修消耗明细` | `公式汇总`、`搏鱼时间`、`鱼搏力属性` | 张力消费者、STA、损耗与结果 |

每个快照保存工作簿 revision、sheet、`sheet_id`、range、原字段、公式/值、状态和本地适配原因。

## 7. 当前实现差距矩阵

以下结论来自 2026-07-21 当前工作树；它们描述实现证据，不覆盖产品需求。

| 范围 | 当前已有 | 当前缺口 | 制作裁决 |
| --- | --- | --- | --- |
| 跨场计划 | `VenuePlan` 保存水域、成长段、点位、图层、策略、路线、生态 revision/phase、证据摘要与下一步 | 无目标假设、饵、rig、钓组预设、成本/风险/时长和字段 provenance | 扩成稳定的计划领域模型，而不是只在组件内拼文案 |
| 生态变化 | 有 `ready/changed/blocked` 返回判断 | 变化只给文本，尚未逐字段失效 | 按依赖标记过期项，保留不受影响的选择 |
| 咬口/刺鱼 | 有等待、呈现、有效咬口、刺鱼计时和浅钩/正常/牢固 | 首水域刺鱼链不完整；钩牢只以松线宽限倍率间接体现 | 增加独立钩牢状态和初始化来源 |
| 搏鱼物理 | 有 XPBD 鱼线、竿、轮、移动、转竿、出线、张力、鱼行为、结构/跃水/近岸风险 | 鱼力仍按鱼重本地近似；正式统一 T 与单位适配未完成 | 保留为 `probe_only`，接飞书字段后再标运行 candidate |
| 主风险 | 有部分 profile 的 `primaryRisk/label/action/trend` | foundation 不总显示；没有跨断线/钩牢/清杯/STA 的统一优先器 | 所有场景使用同一风险选择合同 |
| 玩家 STA | 领域层有长期 stamina/energy，搏鱼 player state 无 STA | HUD、耗竭、恢复和原因码均缺失 | 第二版正式接入；视觉先预留，不伪造最终系数 |
| 钩牢 | 有松线风险累积和刺鱼宽限修正 | 无独立 `hookRetention`、建立/损耗公式来源仍是 `source_gap` | 只做隔离探针，界面明确为钩牢而非张力替身 |
| 线量 | 物理有静长、实际长度、收/出线速度 | 无线杯容量与剩余线量结果，无清杯失败 | 增加 line capacity/remaining 与 `spool-out` |
| 泄力 | 有 drag threshold 与滚轮输入 | 玩家 HUD 缺少清楚档位和后果反馈 | 用档位/趋势表达，不暴露未标定原始值 |
| 结算 | 有成功/失败、主因、贡献因素、建议、成本、证据记录和返回 | 没有显式第一不可逆事件；失败类型缺清杯/STA；成功揭晓仪式仍简化 | 将原因码、时间点和鱼获/知识/身份分账接入正式 ViewModel |
| 游戏/实验室 | 已有 session mode 与 debug telemetry | 游戏模式仍与实验室视觉和信息密度混用 | 玩家 HUD 和实验室彻底分层 |

## 8. 主风险选择合同

风险优先级不能由 UI 自己判断。底层每步输出候选风险，领域层选出一个主风险：

```text
第一排序：是否即将不可逆
第二排序：失败迫近程度
第三排序：玩家当前是否能行动
第四排序：玩家是否已经学会对应动作
第五排序：若相同，保持上一个主风险直到退出滞回区
```

风险进入 HUD 必须带：

```text
kind + proximity + reason_code + immediate_action
+ entered_at + exit_rule + hysteresis + source_facts
```

必要安全提示可以并存，但视觉只允许一个主风险占据中上焦点。

## 9. 原因码与第一不可逆事件

### 9.1 最小原因码

| 结果 | 主原因码示例 | 必须记录 |
| --- | --- | --- |
| 脱钩 | `HOOK_SLACK_DEPLETED`、`HOOK_FLUCTUATION_DEPLETED`、`HOOK_STRIKE_SHALLOW` | 钩牢归零时刻、此前主要损耗来源、刺鱼质量 |
| 断线 | `LINE_OVERLOAD_BREAK`、`LINE_STRUCTURE_WEAR_BREAK` | 原始张力/磨损越界时刻、宽限、位置关系 |
| 断竿 | `ROD_OVERLOAD_BREAK` | 负载越界时刻、持续、竿责任字段 |
| 清杯 | `LINE_SPOOL_OUT` | 剩余线量归零、此前出线趋势 |
| STA 失控 | `PLAYER_STA_COLLAPSE` | STA 归零、当时动作负荷与可执行能力 |
| 上岸 | `CONTROLLED_LANDING` | 鱼距、鱼状态、张力区和保持时长 |

### 9.2 结算生成规则

- 第一不可逆事件写入后不可被后续状态覆盖；
- 主要原因直接来自该事件；
- 贡献因素最多取两个，并且不得与主因重复；
- 配置建议必须有跨尝试或明确部件证据；
- 未上岸目标只保留已观察到的方向、行为、粗位置和失败链。

## 10. 埋点与证据日志

本切片至少记录：

| 事件 | 关键字段 |
| --- | --- |
| `plan_created` | plan_id、venue、spot、layer、target kind、strategy、source revisions |
| `plan_variable_changed` | changed field、old/new、invalidated fields、reason |
| `cast_started` | plan_id、environment snapshot、attempt cost |
| `bite_window_opened` | observable signal、magnitude band、window |
| `strike_resolved` | timing band、quality、hook initial band |
| `fight_risk_changed` | from/to、reason code、proximity、player action availability |
| `fight_recovery` | prior risk、action sequence、pressure reduction、hook saved |
| `fight_resolved` | outcome、first irreversible event、elapsed、cost |
| `settlement_action` | recommended action、chosen action、plan preserved |

禁止埋点使用未揭晓鱼种或品质驱动上岸前 UI，也禁止把体验信号用于失败时商品曝光。

## 11. 固定证据场景

首轮不依赖随机抽到正确结果，必须提供可重复种子或脚本：

### S1 普通上岸

- 合理计划；
- 正常刺鱼；
- 一个低强度风险；
- 普通鱼利落上岸；
- 快速完成揭晓、入护和再抛。

### S2 极限救回

- 同鱼或同级鱼；
- 至少一次张力/钩牢/线量迫近；
- 正确移动、转竿或泄力形成可辨认救回；
- 结算指出关键做对之处。

### S3 异常逃脱

- 足够强的可观察行为；
- 明确第一不可逆事件；
- 不揭晓精确身份；
- 保留逃脱记录和一个下一动作。

### S4 计划真实性对照

- 同水域选择浅草边与深水坎；
- 验证目标假设、水层、钓法、风险和成本发生一致变化；
- 禁止两点复用同一份近期目标鱼与表层方案。

## 12. 验收清单

### 12.1 功能与状态

- [ ] 计划字段完整、可追溯、可判定 stale；
- [ ] 切换关键变量后所有依赖字段同步失效或更新；
- [ ] 等待/咬口/刺鱼/搏鱼/结算状态不可非法跳转；
- [ ] 中鱼前不泄露精确结果；
- [ ] 主风险始终唯一且与底层原因一致；
- [ ] 张力、钩牢、STA、线量各自有独立责任；
- [ ] 五种终局至少有清楚的数据出口，即使部分保持 `source_gap`；
- [ ] 结算保留第一不可逆事件和原计划；
- [ ] 返回、刷新、失焦和暂停不制造隐藏输入。

### 12.2 UX

- [ ] 玩家 3 秒内能指出当前主动作或主风险；
- [ ] 玩家不需要同时监控超过一个焦点风险；
- [ ] 不看长文案能区分松线、过载和救回；
- [ ] 普通鱼完整但不拖沓；
- [ ] 极限救回有压力建立—行动—释放；
- [ ] 失败后能说出一个正确调整；
- [ ] 结算后的选择不会丢失计划上下文。

### 12.3 数据与治理

- [ ] 进入运行的源字段都带 revision、sheet、range 和状态；
- [ ] kgf、N、游戏力、N·m-eq 不静默混算；
- [ ] 具体配置与公式语义不互相覆盖；
- [ ] 两表空白或冲突不会被本地 seed 静默填成正式值；
- [ ] 失败可回指具体字段、公式或适配问题。

### 12.4 视觉与可达性

- [ ] 选定搏鱼视觉方向后用源图与实现同视口对照；
- [ ] 风险不只靠颜色；
- [ ] 所有输入有即时动作/空间/声音反馈；
- [ ] Canvas 状态有节流后的文本等价信息；
- [ ] 键盘焦点、暂停、减少动态和失焦清理通过；
- [ ] 1440×1024 无主路径长滚动；
- [ ] 首版明确不承诺 680px 以下实时搏鱼。

## 13. 制作停止线

出现以下任一情况时，停止继续做视觉或内容扩展，回到对应来源：

1. 同一页面出现两个互相矛盾的主风险；
2. 计划变化但目标/水层/钓法/风险没有跟随；
3. UI 为了制造高潮反向修改物理或成功结果；
4. 本地 candidate 被写成飞书正式值；
5. 两表冲突被取平均或按更新时间静默覆盖；
6. 失败结算无法找到第一不可逆事件；
7. 玩家只能用“条红了”解释失败；
8. 视觉实现开始前仍未确认三套搏鱼方向中的主目标。

## 14. 当前下一步

视觉方向确认后，先按本合同建立 `CurrentFishingPlanViewModel`、`FightHudViewModel` 和 `AttemptSettlementViewModel` 的最小假数据接口；再实现玩家 HUD。物理与数值接入同步保留 provenance 和 `source_gap`，不得把 UI 演示值写回为正式配置。

## 15. 资料接口

- [产品设计制作执行蓝图 v0.1](产品设计制作执行蓝图-v0.1.md)
- [当前水域决策到搏鱼流程 UX/UI 审计 v0.1](当前水域决策到搏鱼流程UXUI审计-v0.1.md)
- [五条关键界面信息合同 v0.1](五条关键界面信息合同-v0.1.md)
- [核心作钓表层体验合同 v0.1](核心作钓表层体验合同-v0.1.md)
- [V4b 五主路径与关键决策面交互合同 v0.1](V4b五主路径与关键决策面交互合同-v0.1.md)
- [2D 网页搏鱼原型需求规格 v0.2](2D网页搏鱼原型需求规格-v0.2.md)
- [飞书数值事实源与程序读取合同 v0.1](飞书数值事实源与程序读取合同-v0.1.md)
- [V1 两张飞书数值表到本地运行字段最小映射 v0.1](V1两张飞书数值表到本地运行字段最小映射-v0.1.md)
- [核心作钓 UX/UI 页面图谱与信息层级 v0.1](核心作钓UXUI页面图谱与信息层级-v0.1.md)
