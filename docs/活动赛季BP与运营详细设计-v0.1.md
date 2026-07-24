# 活动、赛季、BP 与运营详细设计 v0.1

状态：2026-07-23 L2 合同骨架；公共事件和首个真实活动包仍阻断 L3
上位合同：[全局数据结构、状态总线与配置架构详细设计 v0.1](全局数据结构状态总线与配置架构详细设计-v0.1.md)、[世界钓场生态与鱼群候选详细设计 v0.1](世界钓场生态与鱼群候选详细设计-v0.1.md)、[活跃度里程碑与周活详细设计 v0.1](活跃度里程碑与周活详细设计-v0.1.md)、[社交公共渔获排行与分享详细设计 v0.1](社交公共渔获排行与分享详细设计-v0.1.md)
边界依据：[长期生态活跃成就身份与商业边界详细设计 v0.1](长期生态活跃成就身份与商业边界详细设计-v0.1.md)、[G7 L1 月卡、BP、活动、排行进入顺序与 V6 合同 v0.1](G7-L1月卡BP活动排行进入顺序与V6合同-v0.1.md)、[首发范围商业化与运营边界 v0.1](首发范围商业化与运营边界-v0.1.md)
正式数值来源：飞书“数值 V3 总表”“数值总表”；本稿不重新推导周期、点数、奖励和概率
范围：运营日历、世界活动、活动参与、轻赛季、赛季进度、免费轨道、付费 BP、奖励结算、错过处理、发布/暂停/回滚、结季归档和运营审计；不含商品支付实现、完整社交、聊天、公会、玩家交易和海钓专项

## 1. 核心结论

S20 不是在现有每日任务上再叠一层限时任务，而是解决三个不同问题：

1. **活动**：怎样用真实世界变化制造新的判断语境；
2. **赛季**：怎样把成熟玩家已经会做的自然目标组织成一段主题旅程；
3. **BP**：在免费赛季已经证明有趣之后，怎样增加一层透明、可追溯、不会买穿核心的付费价值。

固定进入顺序不变：

```text
L0 免费完整核心
→ 月卡候选
→ 无付费、无排行生态活动
→ 单一标准化分组榜
→ 免费轻赛季
→ 已验证免费赛季上的付费 BP
→ 受控轻社交
```

S20 的产品定案：

1. 第一场活动无付费、无排行，不卖门票、活动鱼口、精确热点或收益倍率；
2. 活动必须以有来源、作用域和有效期的 `WorldPatch` 进入供给/分布/活性，不用 UI 按钮直接乘最终中鱼率；
3. 活动结束后世界安全回到下一份权威状态，捕获、知识、纪录和身份永久保留；
4. 第一赛季完全免费，只组织自然作钓、探索、鱼获处理、掌握、标准挑战和旧场回流；
5. 赛季不能新增一张要求每日清空的任务墙，路径供给必须高于完成要求；
6. 电视鱼、超星、社交、分享、付费和单一高难玩法不是赛季完成条件；
7. 永久课程、区域、角色、钓具、机器人、鱼册、纪录和私人计划不随赛季清空；
8. 免费赛季至少完整运行一个周期并通过压力/公平门，才允许叠加付费 BP；
9. 第一 BP 不售等级、跳过、经验倍率或付费专属进度任务；购买后追溯解锁已经达到的等级；
10. 免费轨道本身完整，付费轨道优先外观、展示、固定绑定资源和已验证的管理便利；
11. 赛季和 BP 达标奖励自动幂等入账，不制造“到期前逐个点领取”的领奖墙；
12. 错过活动或赛季不会损伤永久成长、基础恢复和核心装备，也不形成下周期债务；
13. 运营变更必须有定义 revision、日历窗口、签名发布回执、暂停/回滚和结算审计；
14. 正式活动参数、赛季长度、进度需求、奖励预算、BP 价格和时限继续读取两张飞书数值表或保持 `source_gap`。

## 2. 责任与非责任

### 2.1 S20 负责

- 管理活动、赛季和 BP 的定义、实例、版本与权威时间；
- 管理预告、开放、暂停、结束、结算、宽限和归档生命周期；
- 把运营生态变化安全编译为 D01 可消费的世界输入；
- 判断玩家何时具备活动/赛季曝光资格；
- 从标准领域事件生成活动参与和赛季进度候选；
- 对候选进行去重、分类封顶、资格和时间窗口裁决；
- 管理免费轨道和付费轨道的等级、回执和奖励结算；
- 管理购买 BP 后的追溯授权，不执行支付本身；
- 管理结季冻结、未完成结果、自动奖励、排行榜引用和历史回顾；
- 管理活动/赛季冲突、排期预算、入口优先级和通知意图；
- 提供灰度、暂停、回滚、kill switch、事故和补偿所需事实；
- 为 S23/S24 输出 UI 投影、配置校验器和全量验收。

### 2.2 S20 不负责

- 不生成捕获、鱼种、重量、品质、装备、任务或探索事实；
- 不用活动按钮直接提高最终鱼口、电视鱼或超星率；
- 不把活动/赛季收入混进常规 LOOP RTP；
- 不替代 S14 每日、S15 活跃、S16 生涯或 S19 榜单；
- 不把赛季任务当新的主线、课程或区域准入；
- 不执行红钻支付、退款、订阅和平台合规，交给 S21/S03；
- 不在 BP 中售卖正在失败的鱼、恢复、任务完成或探索证明；
- 不用客户端时间决定开始、结束、资格或结算；
- 不因运营结束删除玩家已有资产、知识、纪录或身份证据；
- 不承诺正式上线日、周期长度、点数、奖励或价格；
- 不用活动/赛季掩盖核心钓鱼、经济或内容不足；
- 不默认开放随机奖励箱、抽取、交易、公会竞赛或跨服大赛。

## 3. 系统分层

| 层 | 回答的问题 | 核心对象 | 是否周期清空 |
| --- | --- | --- | --- |
| 世界活动 | 当前世界为什么不同？ | EventDefinition、WorldPatch、EventRun | 运行态结束，历史保留 |
| 活动参与 | 我在这次变化里做了什么？ | EventParticipation、EventContribution | 当期结束，证据保留 |
| 轻赛季 | 这一段时间值得追什么主题？ | SeasonDefinition、SeasonRun、SeasonProgress | 主题进度冻结归档 |
| 免费轨道 | 自然进度带来哪些公共回报？ | RewardTrack、TierGrant | 已得资产不清空 |
| 付费 BP | 赛季已成立后增加什么付费价值？ | PassOffer、PassEntitlement、PaidTrack | 权益按窗口，已得资产保留 |
| 运营控制 | 怎样安全上线、暂停和结算？ | OperationsCalendar、Release、Override、Audit | 永久审计 |

活动、赛季和 BP 可以关联，但不是同一个对象：

- 活动可在没有赛季时独立运行；
- 免费赛季可包含零个或多个活动，但不能依赖单一活动完成；
- BP 只能附着在已验证的 SeasonDefinition revision 上；
- 关闭 BP 不影响免费赛季；
- 暂停一个生态活动不应暂停所有赛季进度；
- 赛季结束不能强制结束正在进行的钓鱼 Attempt。

## 4. 权威链与时间

```text
OperationsDefinition
→ ReleaseApproval
→ CalendarOccurrence
→ EventRun / SeasonRun
→ EligibilitySnapshot
→ DomainEvent
→ ContributionCandidate
→ ProgressDecisionReceipt
→ TierReached
→ RewardSettlement / Escrow / Choice
→ FreezeSnapshot
→ Archive / Review
```

### 4.1 权威时间

```ts
type AuthoritativeWindow = {
  windowId: string
  clockAuthorityRef: string
  previewStartsAt?: string
  startsAt: string
  contributionEndsAt: string
  settlementStartsAt: string
  archiveAt: string
  displayTimeZonePolicyRef: string
  lateEventPolicyRef: string
  revision: number
}
```

- 服务端时间决定状态，客户端只负责展示；
- `contributionEndsAt` 与 `archiveAt` 分开，避免结束瞬间丢失结算；
- 捕获、发布、上送、接收和裁决时间分别保存；
- 发生在窗口内但延迟到达的可信事件按 `lateEventPolicyRef` 裁决；
- 修改本地时钟不能提前进入、延后结束或重复奖励；
- 显示时区变化不重定义同一 Occurrence；
- 正式时区、重置和宽限值保持 `source_gap`。

### 4.2 定义、运行和投影分开

- `Definition`：内容意图和规则，可复用、版本化；
- `Run`：某次实际发生，冻结窗口、规则、世界补丁和奖励预算；
- `Projection`：玩家看到的当前状态，可重建；
- `Receipt`：资格、进度、奖励和结算事实，不因页面关闭丢失。

运行中修改 Definition 不回写已开放 Run。必须创建新 revision，并明确用于未来 Run、热修还是回滚。

## 5. 运营日历与冲突控制

### 5.1 OperationsCalendar

```ts
type OperationsCalendar = {
  calendarId: string
  revision: number
  occurrences: Array<{
    occurrenceId: string
    contentType: "world-event" | "season" | "pass" | "challenge" | "announcement"
    definitionRef: string
    windowRef: string
    audiencePolicyRef: string
    priority: "safety" | "world" | "season" | "information" | "commercial"
    attentionBudgetRef: string
    conflictGroupRefs: string[]
    state: "draft" | "approved" | "scheduled" | "active" | "paused" | "completed" | "cancelled"
  }>
  sourceRefs: SourceRef[]
  createdAt: string
  updatedAt: string
}
```

### 5.2 排期原则

- 一个时间段可以有多个内容，但玩家只应看到一个主要运营主题；
- 生态活动、赛季主题和商品曝光分别计入注意力预算；
- 新玩家课程期不被赛季/BP 抢首页目标；
- 失败恢复、资产安全和机器人接管永远高于运营内容；
- 同一水域不同时叠加多个无法区分来源的供给补丁；
- 同一玩法不同时运行互相矛盾的标准挑战；
- 活动结束和赛季结算避免与强制维护、迁移或经济大改重叠；
- 商业倒计时不能紧贴鱼情窗口、稀有捕获或资源见底；
- 排期冲突由发布校验阻断，不依赖运营人员肉眼记忆。

### 5.3 玩家曝光门

| 内容 | 产品门 | 玩家门 |
| --- | --- | --- |
| 第一生态活动 | 生态链可追溯、免费经济稳定 | 已学相关水域、证据与钓法 |
| 标准挑战/榜 | S19 资格、反作弊、隐私成立 | 已完成对应独立证明 |
| 免费轻赛季 | 自然目标池、奖励预算、通知压力成立 | 至少拥有两种自然目标 |
| 付费 BP | 免费赛季完整验证通过 | 玩家已能理解赛季和免费轨道 |
| 商业外观 | 不改变信息/反馈/结果 | 玩家主动进入赛季/展示上下文 |

不满足玩家门时，内容可以不显示、显示为非剧透的未来方向，或只显示世界公共事实；不能用锁图标和倒计时持续制造焦虑。

## 6. 活动定义

### 6.1 EventDefinition

```ts
type EventDefinition = {
  eventDefinitionId: string
  revision: number
  eventType: "ecology" | "research" | "community-goal" | "standard-challenge" | "celebration"
  themeRef: string
  venueScopeRefs: string[]
  speciesScopeRefs: string[]
  prerequisitePolicyRef: string
  worldPatchTemplateRefs: string[]
  participationRecipeRef: string
  contributionPolicies: string[]
  rewardPolicyRef: string
  rankingPolicyRef?: string
  monetizationPolicyRef: string
  disclosurePolicyRef: string
  accessibilityPolicyRef: string
  sourceRefs: SourceRef[]
}
```

### 6.2 首批活动类型

| 类型 | 主要变化 | 玩家核心行为 | 首轮是否允许 |
| --- | --- | --- | --- |
| 生态活动 | 种群、迁入、天气过程、水位或 phase | 阅读证据、调整计划、形成样本 | 是，第一活动 |
| 研究活动 | 围绕多条件收集公共/个人证据 | 比较、验证、保留反例 | 可后续免费验证 |
| 社区目标 | 汇总全服真实事件 | 自然参与，不按付费贡献 | 后置，需治理 |
| 标准挑战 | 固定规则的个人/分组结果 | 明确提交 | S19 单榜后 |
| 庆典活动 | 回顾、外观、纪念展示 | 浏览、选择、展示 | 可有，不改核心经济 |

第一活动固定使用 `ecology`，无排行、无付费优势。

## 7. 生态活动与 WorldPatch

### 7.1 WorldPatch

```ts
type WorldPatch = {
  patchId: string
  eventRunRef: string
  revision: number
  venueScopeRefs: string[]
  patchType: "population" | "migration" | "weather-process" | "water-level" | "feeding-phase" | "habitat-state"
  inputRefs: string[]
  startsAt: string
  endsAt: string
  precedencePolicyRef: string
  observableEvidenceRefs: string[]
  rollbackSnapshotRef: string
  checksum: string
  state: "staged" | "active" | "paused" | "ended" | "rolled-back"
}
```

活动只能修改已定义的世界输入：

- 供给/种群池；
- 粗区域分布和迁移；
- 活性 phase；
- 天气/水位/水流等环境状态；
- 玩家可观察的前置信号。

禁止直接写：

- `finalBiteRate += X%`；
- `televisionChance *= Y`；
- “接活动任务后目标鱼注入个人鱼池”；
- 付费用户独享真实鱼情；
- 购买门票后忽略区域、装备或能力规则；
- 活动结束时删除已经生成的真实鱼。

### 7.2 真实因果顺序

```text
EventRun active
→ WorldPatch 激活
→ D01 重建供给/环境/鱼群状态
→ D02 展示来源、证据和有效期
→ 玩家形成计划
→ D03–D07 按正常规则执行
→ Catch/Session/Knowledge/Record 事实
→ EventParticipation 消费事实
```

参与进度不能反向让鱼池变热。活动目标和奖励也不能指定下一条鱼。

### 7.3 暂停和回滚

- 暂停 Patch 后不再生成新的受影响 Encounter；
- 已冻结的 Attempt/Encounter 保留开始时的世界快照，除非有安全/完整性事故；
- 回滚使用 `rollbackSnapshotRef`，不能依赖“把倍率减回去”；
- 回滚后公共渔获清楚标旧 revision；
- 若 Patch 造成经济或公平事故，先停止扩量，再由 S18/S03 处理公告和补偿；
- 回滚不删除玩家合法取得的鱼、知识和纪录；确认为无效事实时走底层纠错，不由活动系统私自扣除。

## 8. EventRun 与参与生命周期

### 8.1 EventRun

```ts
type EventRun = {
  eventRunId: string
  eventDefinitionRef: string
  definitionRevision: number
  occurrenceRef: string
  windowSnapshotRef: string
  audienceSnapshotRef: string
  worldPatchRefs: string[]
  rewardBudgetSnapshotRef: string
  rankingPolicyRef?: string
  state: "scheduled" | "preview" | "active" | "paused" | "contribution-closed" | "settling" | "settled" | "archived" | "cancelled" | "rolled-back"
  stateReasonCodes: string[]
  createdAt: string
  updatedAt: string
}
```

### 8.2 状态机

```text
scheduled → preview → active → contribution-closed → settling → settled → archived
                         ↘ paused ↗
scheduled/preview → cancelled
active/paused → rolled-back → settling
```

- `preview` 只展示预告，不提前激活鱼群；
- `active` 接收参与贡献；
- `paused` 保留玩家进度和 Run，停止新世界影响/贡献；
- `contribution-closed` 不接收普通新行为，但允许可信迟到事件进入裁决；
- `settling` 生成个人/全局结果和自动奖励；
- `settled` 结果不可被普通内容编辑；
- `archived` 提供历史回顾，不再显示行动倒计时；
- `cancelled` 和 `rolled-back` 必须有玩家可理解原因与补偿政策引用。

### 8.3 EventParticipation

```ts
type EventParticipation = {
  participationId: string
  eventRunRef: string
  playerId: string
  eligibilitySnapshotRef: string
  joinedMode: "implicit-natural" | "explicit-challenge"
  contributionReceiptRefs: string[]
  progressProjectionRef: string
  controlSourceSummary: "human" | "robot" | "mixed" | "multiple"
  state: "eligible" | "participating" | "completed" | "ended-incomplete" | "ineligible" | "under-review" | "settled"
  createdAt: string
  updatedAt: string
}
```

生态活动使用 `implicit-natural`：玩家在已知规则下正常钓鱼即可形成参与事实，不要求先点“接取”才能让真实捕获有效。标准挑战使用 `explicit-challenge`，必须先理解并冻结规则。

## 9. 活动贡献与奖励分账

### 9.1 EventContributionCandidate

```ts
type EventContributionCandidate = {
  candidateId: string
  eventRunRef: string
  playerId: string
  sourceEventId: string
  sourceSystem: string
  semanticKey: string
  occurredAt: string
  receivedAt: string
  proofRefs: string[]
  controlSource: "human" | "robot" | "mixed" | "system"
  categoryRef: string
  valueRef: string
  idempotencyKey: string
}
```

裁决结果至少分：

- accepted；
- partially-accepted；
- duplicate；
- capped；
- outside-window；
- ineligible；
- wrong-revision；
- source-not-allowed；
- under-review。

每个结果都有 `EventContributionReceipt`，不能只改一个 `eventPoints` 数字。

### 9.2 四账分离

```text
鱼获基础价值                   → LOOP
每日订单/活跃稳定层             → DAILY
一次性课程/探索/成就             → GROWTH / KNOWLEDGE_IDENTITY
活动/赛季/BP 增量               → EVENT / SEASON / PASS
```

同一捕获可以产生多个领域事实，但每个奖励责任只结算一次。活动增量不能冒充鱼价，赛季奖励不能冒充每日工资，BP 不能吞掉免费轨道奖励。

### 9.3 活动奖励原则

- 第一活动的主要价值先是新判断、新证据和纪念身份；
- 若有资源奖励，使用独立 EVENT 预算；
- 不按无限鱼重、抛投数或在线时长线性发放；
- 普通 LOOP 不因活动参与达到上限而衰减；
- 不把关键恢复资源只放在狭窄活动窗口；
- 个人保护鱼、作弊事实和无效事件按规则排除；
- 机器人贡献必须有公开来源、类别上限和并发治理；
- 奖励失败进入 S03 重试/Escrow，不要求重做活动。

## 10. 轻赛季定义

### 10.1 SeasonDefinition

```ts
type SeasonDefinition = {
  seasonDefinitionId: string
  revision: number
  themeRef: string
  narrativeFrameRef?: string
  playerGateRef: string
  objectivePortfolioRef: string
  progressPolicyRef: string
  freeTrackRef: string
  paidTrackRef?: string
  eventDefinitionRefs: string[]
  leaderboardDefinitionRefs: string[]
  permanentFactPolicyRef: string
  missedTimePolicyRef: string
  notificationPolicyRef: string
  sourceRefs: SourceRef[]
}
```

### 10.2 赛季职责

赛季组织成熟玩家已经会做的自然目标：

- 正常作钓和鱼获处理；
- 不同水域/鱼种/钓法的有效 Session；
- 探索、鱼册理解和专精证据；
- 世界活动参与；
- 个人纪录与标准挑战；
- 旧场回流和自选路线；
- 人工或合格机器人作业后的玩家处置/复盘。

它不新增：

- 必须每日清空的任务表；
- 登录签到链；
- 付费专属进度来源；
- 未学鱼种/水域的强制目标；
- 强制分享、关注、排名或社交；
- 电视鱼、超星或极端随机尾部的必需门槛；
- 破坏正常计划的单一钓法周；
- 到期删除的核心能力或装备。

## 11. SeasonRun 与进度

### 11.1 SeasonRun

```ts
type SeasonRun = {
  seasonRunId: string
  seasonDefinitionRef: string
  definitionRevision: number
  occurrenceRef: string
  windowSnapshotRef: string
  rewardTrackSnapshotRefs: string[]
  includedEventRunRefs: string[]
  includedLeaderboardRefs: string[]
  releaseReceiptRef: string
  state: "scheduled" | "preview" | "active" | "contribution-closed" | "settling" | "settled" | "archived" | "paused" | "cancelled"
  createdAt: string
  updatedAt: string
}
```

### 11.2 SeasonProgressAccount

```ts
type SeasonProgressAccount = {
  accountId: string
  seasonRunRef: string
  playerId: string
  eligibilitySnapshotRef: string
  totalAcceptedProgressRef: string
  categoryProgressRefs: Record<string, string>
  contributionReceiptRefs: string[]
  reachedTierRefs: string[]
  freeGrantReceiptRefs: string[]
  paidGrantReceiptRefs: string[]
  passEntitlementRef?: string
  state: "eligible" | "active" | "completed" | "ended-incomplete" | "settling" | "settled" | "under-review"
  updatedAt: string
}
```

### 11.3 自然进度规则

- 输入来自标准领域事件，不来自页面点击；
- 同一事实按 `sourceEventId + semanticKey + seasonRunId` 幂等；
- 类别上限阻止单一低价值行为无限刷满；
- 可用路径总供给高于完成要求；
- 玩家可追踪少量目标，但未追踪的合格自然事实仍可计入；
- 探索、掌握和技术类只读取其自身权威证明；
- robot/mixed 按定义读取，不替代人工操作/理解；
- 购买 BP 不改变进度算法；
- 赛季等级不提高钓鱼属性、鱼口或经济倍率；
- 达到完成上限后，正常 LOOP、鱼册和纪录继续运行。

### 11.4 ObjectivePortfolio

不是固定清单，而是“可选目标池 + 类别覆盖 + 完成预算”：

```ts
type SeasonObjectivePortfolio = {
  portfolioId: string
  revision: number
  objectiveOfferRefs: string[]
  requiredCompletionBudgetRef: string
  categoryMinimumRefs: string[]
  categoryMaximumRefs: string[]
  rerollPolicyRef: string
  accessibilityAlternativeRefs: string[]
  sourceRefs: SourceRef[]
}
```

- Offer 数量大于必须完成量；
- 不喜欢路亚、底钓、机器人或竞争的玩家有替代路径；
- 未开放内容不会生成；
- 因生态 revision 失效的目标无损替换；
- 替换不收费，不抽“更高价值任务”；
- 类别 minimum 只保证体验多样性，不能强迫未学/不可达内容；
- 第一赛季可以没有任何显式 Objective，只按自然类别进度运行。

## 12. 免费轨道与等级

### 12.1 RewardTrackDefinition

```ts
type RewardTrackDefinition = {
  trackId: string
  revision: number
  trackType: "free" | "paid"
  seasonDefinitionRef: string
  tiers: Array<{
    tierId: string
    requiredProgressRef: string
    rewardBundleRef: string
    rewardRole: "resource" | "cosmetic" | "identity" | "management" | "choice"
    autoSettlementPolicyRef: string
  }>
  budgetRef: string
  sourceRefs: SourceRef[]
}
```

### 12.2 免费轨道完整性

免费轨道应提供完整的赛季体验：

- 能看懂主题、进度和结束结果；
- 有有意义的纪念成果和当期身份；
- 有合理的固定资源与展示奖励；
- 不需要购买才能完成赛季故事或永久收藏基线；
- 不把核心钓法、区域、装备、恢复或必要容量锁入付费层；
- 不把最好看的所有主题内容全部抽空到付费层；
- 不用大量空等级制造付费对比；
- 付费层关闭时，免费赛季仍然值得参与。

### 12.3 自动结算

```text
ProgressDecision accepted
→ TierReached
→ 向 S03 提交 RewardSettlement command（不是公共领域事件）
→ S03 Transaction / Inventory delivery
→ S03 提交后消费 RewardSettlementCommitted
→ capacity full 时进入 Escrow
→ Choice 奖励进入可审计选择授权
→ TierGrantReceipt
```

- 达到等级即自动结算，不要求点领取；
- 页面按钮只查看回执/选择真实互斥奖励；
- 资产已入账不因赛季页未打开而丢失；
- 重连、跨设备和结季重放不会重复发；
- 结算失败重试原事务，不重做进度；
- 未结选择不得静默发最差选项，安全默认/托管规则需事前公开；
- 正式 choice 时限和默认保持 `source_gap`。

## 13. BP 与付费轨道

### 13.1 启用门

Paid Track 只能在以下条件全部成立时加入新的 SeasonDefinition revision：

1. 至少一个免费轻赛季完整运行；
2. 自然进度占主要来源，不依赖额外任务墙；
3. 短时/标准/长时均有完整结果；
4. 免费玩家的核心成长、恢复和身份完整；
5. 赛季没有持续压过玩家自选目标；
6. 奖励预算、通知、退款、未成年人和地区规则已准备；
7. V6 压力、公平、后悔和信号诚信未触发停止线；
8. S21 的 Product/Offer/Payment/Refund 合同已经可用。

任何一项不成立，赛季继续免费或停止扩量，不用“加付费奖励提高留存”补救。

### 13.2 PassOffer 与 Entitlement

```ts
type PassOffer = {
  passOfferId: string
  revision: number
  seasonRunRef: string
  paidTrackRef: string
  productRef: string
  salesWindowRef: string
  entitlementPolicyRef: string
  retroactiveGrantPolicyRef: string
  expiryDisclosureRef: string
  refundPolicyRef: string
  audiencePolicyRef: string
  state: "draft" | "approved" | "available" | "paused" | "ended" | "withdrawn"
}

type PassEntitlement = {
  entitlementId: string
  playerId: string
  passOfferRef: string
  seasonRunRef: string
  transactionRef: string
  grantedAt: string
  entitlementState: "active" | "refunded" | "revoked" | "expired"
  retroactiveGrantCursor: string
  createdAt: string
  updatedAt: string
}
```

S20 消费 S21/S03 已确认的 Transaction 创建 Entitlement，不自己扣红钻或调用平台支付。

### 13.3 第一 BP 允许

- 主题外观、名片、结算卡和展示装饰；
- 固定、明确、预算受控的绑定资源；
- 已验证不改变结果的管理便利；
- 赛季纪念物和额外展示选择；
- 购买时对已经达到的 Tier 追溯自动发放。

### 13.4 第一 BP 禁止

- 购买等级、跳过、经验倍率或付费专属进度任务；
- 永久属性、核心钓法、区域准入和基础机器人；
- 鱼口、品质、电视鱼、超星、鱼价和活动倍率；
- 正在失败的鱼、断线救援或维修豁免；
- 排行分数、额外提交、标准组特权或审核优先；
- 只有付费才可完成的赛季故事；
- 随机战力箱或不透明抽取；
- 到期删除已拥有外观/资产；
- 购买后改变免费进度算法；
- 失败、资源见底、稀有捕获或鱼情窗口后的即时促销。

### 13.5 追溯授权

```text
PassEntitlement active
→ 读取当前 SeasonProgressAccount 已达到 Tier
→ 从 retroactiveGrantCursor 增量扫描
→ 对每个 paid tier 创建唯一 RewardSettlement
→ 更新 cursor
→ 后续新 Tier 与免费轨道同时自动结算
```

- 不要求玩家重新完成已达进度；
- 多设备购买回调只创建一个 Entitlement；
- 退款/撤销不能简单扣成负数，按 S21/S03 权益回收政策处理；
- 已消耗资源、选择奖励和外观使用状态需可审计；
- 赛季结束前购买的价值、剩余时间和已可解锁内容必须清楚展示；
- 不使用模糊“超值百分比”替代具体权益。

## 14. 错过、回流与追赶

### 14.1 不制造错过债

- 不设置连续登录、断签惩罚或回归减益；
- 错过活动不扣永久属性、探索度、鱼册或基础资源；
- 未完成赛季不会产生下一季负进度；
- 活动限定生态可以真正结束，但相关物种/能力不能因此成为永久核心准入孤品；
- 已获得鱼、知识、纪录、成就和资产永久保留；
- 过期目标的真实证据仍进入永久系统；
- 回流先展示上次计划、鱼护/机器人、世界变化和当前目标，再显示周期摘要；
- 不用“你错过了 X 奖励”作为首屏主文案。

### 14.2 免费追赶原则

如果赛季需要追赶机制，第一选择是：

- 路径供给本来就高于要求；
- 周/月自然进度可跨多次 Session；
- 后段开放更多等价目标，而不是提高收益倍率；
- 已完成的合格事实按规则自动计入，不要求先点追踪；
- 给短时玩家完整的较低层结果，而不是只有满级才有价值；
- 运营事故导致停服时按 Incident 统一延长/补偿，不售“补课包”。

首轮禁止付费追赶、买等级和经验倍率。未来若重启，必须作为独立 S21/V6 议题，不由本稿默认授权。

### 14.3 归档回顾

赛季/活动结束后回顾只回答：

- 玩家参与了什么；
- 留下了哪些永久事实；
- 哪些当期成果已冻结；
- 哪些奖励已自动入账或在 Escrow/Choice；
- 哪些目标自然结束；
- 当前世界和玩家下一步是什么。

不把未完成列表、损失金额或下一次付费入口放在回顾首位。

## 15. 结季与冻结

### 15.1 FreezeSnapshot

```ts
type SeasonFreezeSnapshot = {
  freezeId: string
  seasonRunRef: string
  definitionRevision: number
  windowSnapshotRef: string
  contributionCursor: string
  playerProgressDigestRef: string
  reachedTierDigestRef: string
  rewardSettlementDigestRef: string
  leaderboardFreezeRefs: string[]
  unresolvedCaseRefs: string[]
  checksum: string
  frozenAt: string
}
```

### 15.2 结算顺序

1. 关闭普通新贡献；
2. 处理允许的可信迟到事件；
3. 冻结进度 cursor 和规则 revision；
4. 完成尚未结算的免费/付费 Tier；
5. 未完成奖励进入 retry/Escrow/Choice；
6. 请求 S19 冻结赛季榜；
7. 标记 under-review 的异常成绩，不阻塞所有玩家；
8. 生成个人回顾和全局结果；
9. 发布 settled receipt；
10. 转入 archive，当前入口让位于永久目标和下一世界状态。

### 15.3 结算不变量

- 页面是否打开不影响结算；
- 赛季结束不强制中断当前 Attempt；
- Attempt 结束后按 occurredAt/window policy 裁决，不按页面时间；
- 免费和付费奖励分别对账；
- 结算重跑幂等；
- 一个异常玩家不阻塞全服结算；
- 排行复核可晚于普通轨道结算；
- 邮件只是回执展示，不是领奖资产容器；
- 归档后仍可审计和申诉，但不能新增普通进度。

## 16. 运营发布、灰度、暂停和回滚

### 16.1 OperationsRelease

```ts
type OperationsRelease = {
  releaseId: string
  contentRefs: string[]
  manifestRef: string
  audiencePolicyRef: string
  sourceSnapshotRefs: string[]
  validationReportRef: string
  approvalRefs: string[]
  rollbackManifestRef: string
  state: "draft" | "validated" | "approved" | "staged" | "canary" | "active" | "held" | "rolled-back" | "retired"
  stateReceipts: string[]
  createdAt: string
  updatedAt: string
}
```

### 16.2 发布门

至少校验：

- Definition/Run/窗口/来源 revision 完整；
- 世界 Patch 的作用域、优先级、可观察证据和 rollback 存在；
- 活动目标不会注入鱼、越过课程或依赖付费；
- Season Objective 供给高于完成要求；
- 免费路径覆盖所有玩家门允许的核心玩法；
- Reward Bundle 预算、货币 bucket、库存容量和 Escrow 路径完整；
- Paid Track 启用证据和 S21 Product/Refund 引用完整；
- 通知、入口、红点、安静时段和原子会话抑制已配置；
- 隐私、榜单、机器人来源、未成年和地区政策完整；
- 本地化、时区、日期、无障碍和降级文案完整；
- 暂停、取消、回滚、迟到事件和补偿策略存在；
- stop-line 观测和 kill switch 可用。

### 16.3 灰度原则

- 第一活动、第一赛季和第一 BP 分别灰度，不能同时作为一个变量上线；
- 灰度只改变曝光/运行资格，不给命中玩家隐藏概率优势；
- 对照组继续读取上一可信世界/赛季状态；
- 同一玩家/设备的受众分配稳定且去标识；
- held 时不签发新受众，已冻结 Attempt 保留来源；
- rolled-back 后回到签名 rollback revision；
- 活动世界差异必须在社交/公共渔获中标明 revision，避免跨组误导；
- 正式受众比例与时长来自发布配置，不由本稿拍值。

### 16.4 Live Override

紧急 Override 只能：

- 暂停新参与/贡献；
- 关闭世界 Patch；
- 延长窗口；
- 切换到已批准 rollback；
- 隐藏有害入口/文案；
- 停止商品销售；
- 延迟结算；
- 启动 Incident。

不能临时手改玩家进度、直接补等级、给特定账号改榜或无账本发货。修复玩家资产走 S03/S18 批次事务。

## 17. 通知、入口和注意力

### 17.1 信息等级

| 事件 | 默认路由 | 原则 |
| --- | --- | --- |
| 活动预告 | N3/资讯 | 可忽略，不强红点 |
| 活动已开始 | N3/订阅摘要 | 相关玩家门通过才展示 |
| 生态状态实质变化 | 地图/世界就地 | 先呈现事实，不做促销 |
| 赛季 Tier 自动到账 | N2 合并摘要 | 不逐级连弹 |
| 赛季即将结束 | N3 | 说明事实，不使用损失恐吓 |
| BP 可购买 | N3 商业 | 玩家主动赛季上下文内 |
| 活动暂停/回滚 | N2，必要时 N1 | 原因、影响和下一步 |
| 结季完成 | N2 | 回顾和回执 |
| 奖励结算异常 | N0/N2 | 资产状态和 Escrow/retry |

### 17.2 五入口归属

- `营地`：当前世界机会、赛季摘要和运营事故；
- `水域`：活动来源、环境变化、有效期和证据；
- `钓具`：只在活动规则确有装备条件时显示资格，不促销；
- `鱼护`：活动鱼获处理、保护和结算；
- `生涯`：赛季进度、历史、纪念成果、标准挑战和 BP 轨道。

不新增常驻第六入口。赛季不是首页任务大厅，BP 不是营地第一卡。

### 17.3 原子会话保护

刺鱼、搏鱼、机器人接管、交易确认、对话选择期间：

- 活动预告、赛季进度、Tier、倒计时和商品全部延后；
- 世界物理继续按冻结快照运行；
- 只有安全/资产/接管风险可以高优先级就地出现；
- 结束后合并为一个摘要；
- 结季时刻不强退、不遮输入、不改当前鱼。

## 18. 机器人、自动化和控制来源

| 结果 | 活动 | 赛季 | BP | 约束 |
| --- | --- | --- | --- | --- |
| robot 普通捕获 | 可按定义贡献 | 可有限自然进度 | 与免费相同进度，不额外 | 类别上限、来源明确 |
| mixed 捕获 | 可 | 可 | 可 | ControlSegment 冻结 |
| 人工技术证明 | robot 不可替代 | 只读人工段 | 购买不改变 | S16/S17 权威 |
| 机器人多并发 | 不放大活动预算 | 不放大赛季预算 | 不增加付费进度 | independence/cap |
| 离线结果 | 按 occurredAt/window | 可信迟到策略 | 不因购买加速 | 玩家上线后摘要 |
| 自动交付/分享/购买 | 禁止 | 禁止 | 禁止 | 玩家明确确认 |

机器人商品不因活动/赛季上线自动开放。S17 的功能行为、并发、离线时长和接管公平仍需独立门。

## 19. 反作弊、滥用与公平

### 19.1 贡献完整性

- 只接受服务端签名或可信事件；
- 同一事实跨活动/赛季分别按各自语义计一次，但不能重复结算同一 bucket；
- 多账号、机器人集群和脚本重复先聚类/限额，再审查；
- 页面停留、空抛、反复换装、打开商店和通知点击不构成主要进度；
- 异常进度进入 under-review，不阻塞正常资产和永久证据；
- 风控阈值不公开，但拒绝类别和申诉入口可读；
- 运营/合作账号不获得榜分或进度特权；
- 客服不能无 Receipt 手改进度。

### 19.2 时间公平

- 短时玩家获得连续性和有意义的低层结果；
- 标准玩家可通过多路径取得主要赛季价值；
- 长时玩家继续 LOOP、知识、纪录和身份，但赛季关键资源不随时长近似十倍；
- 不要求七日登录、每天清空或狭窄现实时间；
- 全球时区有合理窗口或多次机会；
- 活动参与不依赖付费机器人和多开；
- 付费 × 长时不能买穿关键稳定成长。

### 19.3 V6 停止线

出现任一项，相关 Run/Release 停止扩量：

- 活动、赛季或 BP 持续成为营地第一目标；
- BP 主要进度来自额外任务而不是自然游玩；
- 免费玩家不能完成标准 Session、当天恢复或保留核心方案；
- 活动结束后常规鱼价、鱼口、路线或旧水域失去意义；
- 排名/进度与付费、总在线、机器人并发或随机尾部高度绑定；
- 购买成为先于判断的最佳策略；
- 失败、资源见底、鱼情窗口、稀有揭晓或续费到期成为主要转化时刻；
- 付费独占必要信息、最高反馈烈度或永久故事；
- 玩家无法说明 BP 提供什么、到期失去什么或为什么公平；
- 压力、后悔、退款、不公平感或任务疲劳显著恶化；
- 活动世界 Patch 不可追溯、不可回滚或跨组污染公共证据。

## 20. 奖励、预算与经济治理

### 20.1 RewardBudgetSnapshot

```ts
type RewardBudgetSnapshot = {
  budgetSnapshotId: string
  runRef: string
  bucket: "EVENT" | "SEASON" | "PASS"
  rewardBundleRefs: string[]
  currencySourceRefs: string[]
  totalLiabilityRef: string
  perPlayerPolicyRef: string
  inflationGuardRef: string
  sinkDependencyRefs: string[]
  sourceRefs: SourceRef[]
  checksum: string
  frozenAt: string
}
```

### 20.2 奖励原则

- 先确定产品责任，再从数值表读取预算；
- 免费赛季不靠大额货币掩盖目标无趣；
- 付费轨道价值具体可读，不用虚假原价；
- 资源奖励不会让活动后常规 LOOP 失效；
- 永久能力和准入不放周期轨道；
- 赛季货币若无独立长期职责，不新增；
- 新货币需说明来源、去向、过期、结余、退款和通胀；
- 第一轮优先复用金币/绑钻/外观 entitlement，不创建活动币；
- 到期资源若会失效，必须在取得前清楚说明且不包含付费余额；
- 奖励回收不使用隐藏负债或下赛季扣除。

### 20.3 结余处理

- 常规货币和已获得资产永久保留；
- 专用事件进度只归档，不折算为基础金币；
- 若未来使用活动代币，结余策略必须在活动开始前冻结；
- 不在结束时临时降低兑换价值；
- 退款、撤销和误发走 S03 冲正/补偿；
- 邮件过期不删除奖励或 Escrow。

## 21. UI 信息架构

### 21.1 活动卡先回答五件事

1. 世界发生了什么；
2. 来源和有效期是什么；
3. 哪些水域/鱼种/条件受影响；
4. 玩家当前是否具备参与能力；
5. 一个值得验证的问题是什么。

不能先显示奖励总额、剩余小时和“立即前往”。

### 21.2 活动详情

```text
活动详情
├─ 世界变化：来源、revision、开始/结束、状态
├─ 可观察证据：天气、地图、公共渔获、新鲜度
├─ 参与条件：已学能力、可达水域、免费路径
├─ 我的参与：真实结果、贡献回执、控制来源
├─ 奖励：独立 EVENT 预算和自动结算
└─ 历史/事故：暂停、回滚、结束和保留事实
```

### 21.3 赛季页

```text
赛季
├─ 当前主题和我为什么可参与
├─ 自然进度：来源分类、上限、最近回执
├─ 可选方向：供给大于要求，可替换/忽略
├─ 免费轨道：完整价值和自动到账
├─ 付费轨道：仅在启用时，具体价值与剩余窗口
├─ 标准挑战：规则、来源组和提交
└─ 历史：结季冻结、永久成果和下一步
```

### 21.4 BP 购买预览

必须显示：

- 当前已经达到的等级；
- 购买后会立即追溯获得的具体内容；
- 剩余窗口和贡献结束时间；
- 后续进度与免费完全相同；
- 到期后保留/失去什么；
- 退款与地区政策入口；
- 付费不提高鱼口、榜分或进度倍率。

不得显示：

- 虚构节省百分比；
- 失败/资源不足定向文案；
- “现在不买就浪费已玩进度”；
- 默认勾选、遮挡关闭或倒计时抖动；
- 与电视鱼/超星揭晓同时出现的购买按钮。

### 21.5 可达性

- 活动/赛季状态不只靠颜色；
- 时间有绝对日期、相对时长和时区说明；
- 进度条同时有数值/语义文本；
- 自动滚动、闪光和庆典动画可减弱；
- Reward Track 可用键盘、手柄和屏幕阅读器浏览；
- 锁定内容说明真实原因，不只显示锁图标；
- 暂停、结束、结算和归档有明确文字；
- 选择奖励可回看字段并支持确认前撤销。

## 22. 事件、事务与幂等

### 22.1 输入

- `OperationsReleaseActivated/Held/RolledBack`；
- `WorldPatchActivated/Paused/Ended`；
- `CatchCommitted`、`CatchDispositionCommitted`、`FishingSessionConcluded`；
- `Quest/Exploration/Mastery/RecordCompleted`；
- `WorldEventResultAccepted`；
- `LeaderboardStandingVerified`；
- `PassTransactionConfirmed/Refunded`；
- `RewardSettlementCommitted`；
- `ModerationDecisionIssued`；
- `IncidentOpened/Resolved`。

### 22.2 输出

- `EventRunStateChanged`；
- `EventParticipationStarted/Settled`；
- `EventContributionAccepted/Rejected`；
- `SeasonContributionAccepted/Rejected`；
- `SeasonTierReached`；
- `EntitlementGranted/Revoked`；
- `SeasonFreezeCreated`；
- `OperationsNotificationRequested`；
- `OperationsStopLineTriggered`。

### 22.3 幂等键

| 行为 | 幂等键 |
| --- | --- |
| EventRun | occurrenceId+definitionRevision |
| WorldPatch 激活 | eventRunId+patchId+revision |
| 活动贡献 | eventRunId+sourceEventId+semanticKey |
| 赛季贡献 | seasonRunId+sourceEventId+semanticKey |
| Tier reached | progressAccountId+tierId |
| 免费奖励 | seasonRunId+playerId+tierId+freeTrackRevision |
| 付费奖励 | entitlementId+tierId+paidTrackRevision |
| Pass entitlement | playerId+passOfferId+transactionRef |
| Freeze | seasonRunId+contributionCursor+definitionRevision |
| 通知 | sourceReceiptRef+semanticKey+playerId |
| 补偿 | incidentId+playerId+grantRole |

## 23. 跨日、离线、重连和多设备

- 跨日不重置 Event/Season Progress；
- 每日/周活仍按 S14/S15 自身周期运行；
- 正在进行的 Attempt 不被活动/赛季结束强制中断；
- 离线机器人结果使用真实 occurredAt 和 control source；
- 迟到事件按冻结 policy，不能靠断网延长窗口；
- 多设备显示同一服务端 cursor 和 Tier 回执；
- 多设备购买回调只创建一个 Entitlement；
- 客户端离线时可以缓存只读定义，不能本地判定 Tier/发奖；
- 重连后先恢复资产/Attempt，再合并活动/赛季摘要；
- 赛季结算中断可从 Freeze cursor 幂等继续；
- 活动暂停期间离线作业按实际世界快照和暂停时间分段；
- 时区变化不重复预告、进度或奖励。

## 24. 版本、热修与迁移

### 24.1 版本规则

- 文案/本地化修正可在兼容 revision 下更新投影；
- 改窗口、目标、进度、奖励、Patch 或资格必须新 revision；
- 已 active Run 冻结原 revision，热修通过显式 Override/新快照；
- 奖励变更不能减少玩家已经达到 Tier 的承诺；
- 增加奖励时需对已达 Tier 追认，幂等补发；
- 减少未来风险奖励必须明确生效点并保护已达权益；
- 世界 Patch 热修保留前后 revision 和公共证据边界；
- 赛季归档永远显示当时规则，不用当前定义重算历史。

### 24.2 当前实现迁移

当前代码只有：

- `activityPoints` 单一整数；
- `activityClaims` 手动领取数组；
- 20/50/80、100 点和固定奖励夹具；
- 每日鱼市订单和活动分值；
- 世界生态 phase/天气/渔获的局部原型；
- 没有 Event/Season/BP/Calendar/Track/Entitlement/Freeze 聚合。

迁移裁决：

1. `activityPoints/activityClaims` 继续归 S15，不改名冒充赛季进度；
2. 手动领取夹具不能迁成 Reward Track 事实；
3. 现有生态 phase 可作为 WorldPatch 表现测试，但无 EventRun/来源时不算运营活动；
4. 静态日期和奖励不迁成正式配置；
5. 新系统从空 Event/Season 账户开始，旧 Catch/Session 只有定义明确允许追认时才消费；
6. 付费 BP 不从本地 flag 迁移，必须有 S21/S03 Transaction；
7. 没有可信配置时显示“当前无活动/赛季”，不造假倒计时或奖励。

## 25. 配置表

| 表 | 主键 | 关键字段 |
| --- | --- | --- |
| `operations_calendar` | calendar_id+revision | occurrence、window、priority、conflict |
| `authoritative_window` | window_id+revision | preview/start/end/settle/archive/timezone |
| `event_definition` | event_id+revision | type、scope、patch、participation、reward |
| `event_run` | run_id | definition snapshot、window、audience、state |
| `world_patch_template` | patch_id+revision | inputs、scope、precedence、rollback |
| `event_contribution_policy` | policy_id+revision | events、caps、sources、late policy |
| `season_definition` | season_id+revision | theme、portfolio、progress、tracks |
| `season_objective_portfolio` | portfolio_id+revision | offers、budget、alternatives、reroll |
| `season_progress_policy` | policy_id+revision | categories、caps、idempotency |
| `reward_track` | track_id+revision | free/paid、tiers、bundles、settlement |
| `pass_offer` | offer_id+revision | product、window、entitlement、refund |
| `operations_release` | release_id | manifest、audience、approval、rollback |
| `operations_override_policy` | policy_id+revision | pause、extend、rollback、kill switch |
| `operations_notification_policy` | event_type+revision | level、digest、quiet、expiry |
| `operations_stop_line` | stop_id+revision | metric、threshold source、action |

## 26. 数据来源与 source_gap

### 26.1 数值 V3 总表

优先读取：

- 循环、活跃、一次性和成就的收益责任；
- 半活跃、标准日活、高肝日/周结构；
- 主控锚点的停留、产出、RTP、消耗与任务补足；
- 收益关系、肝度差异和横向调节器；
- 活动/付费倍率字段的既有定义与停用条件；
- 可程序读取的奖励、阶段、内容和来源映射。

### 26.2 数值总表

优先读取：

- 鱼种、重量段、品质和玩法条件；
- 任务、探索、角色、装备和准入；
- 活动目标可引用的正式原始条件；
- 日/周/月/赛季/BP 已存在的唯一参数；
- 奖励、资源、价格与经济预算；
- 世界种群/生态事件输入（若已配置）。

### 26.3 保持 source_gap

- 第一活动的主题、水域、物种、Patch 参数、时长和奖励；
- 权威时区、预告、贡献结束、结算和归档窗口；
- 活动/赛季贡献类别、上限、进度需求和替代路径；
- 免费赛季长度、Tier 数、奖励和完成分布目标；
- BP 商品价格、Paid Track 奖励、销售窗口和退款；
- 迟到事件、Choice、Escrow 和结余时限；
- 灰度受众、停止线阈值、暂停/延长/补偿政策；
- 机器人贡献、独立性和反作弊参数；
- 未成年人、地区、平台、税务和概率合规；
- 活动/赛季通知频率和注意力预算。

缺少唯一来源时，结构可以进入开发，正式 Run 发布必须阻断。不得用现有 20/50/80 或本地 seed 反推赛季值。

## 27. 内容生产模板

### 27.1 第一生态活动

```yaml
event:
  type: ecology
  monetization: none
  ranking: none
  venue_scope: [source_gap]
  player_gate: learned-relevant-venue-and-method
  world_patch:
    type: [migration-or-weather-process]
    inputs: [source_gap]
    observable_evidence: required
    rollback_snapshot: required
  participation: implicit-natural
  reward_bucket: EVENT
  permanent_results: [catch, knowledge, record, identity]
  exact_hotspot_sale: forbidden
```

### 27.2 第一免费赛季

```yaml
season:
  paid_track: none
  natural_sources:
    - fishing
    - fish_handling
    - exploration
    - mastery
    - record
    - world_event
    - old_venue_return
  required_social: false
  required_television_or_superstar: false
  objective_supply_gt_requirement: true
  reward_settlement: automatic
  permanent_reset: forbidden
  complete_cycle_validation: required-before-paid-pass
```

### 27.3 第一 BP

```yaml
pass:
  prerequisite: validated-free-season-revision
  free_track_complete: true
  buy_tiers: false
  skip_tasks: false
  xp_multiplier: false
  paid_progress_sources: none
  retroactive_grants: true
  paid_rewards: [cosmetic, identity, fixed-bound-resource, validated-management]
  power_or_access: forbidden
  purchase_trigger_on_failure_or-rare-catch: forbidden
```

## 28. 当前实现审计

| 当前实现 | 可复用 | 缺口 | 裁决 |
| --- | --- | --- | --- |
| `activityPoints` | S15 活跃夹具 | 无来源事件/cap/receipt，非赛季 | 不复用为 SeasonProgress |
| `activityClaims` | 可验证旧领取 UI | 手动领取决定资产 | 迁为 S15 回执历史，不进 S20 |
| 20/50/80/100 | 状态机演示 | 无正式来源 | seed/candidate |
| 天气/生态 phase | WorldPatch 表现基础 | 无事件来源、窗口、rollback | 接 EventRun 后才是活动 |
| 每日鱼市 | 可产标准领域事件 | 不等于 Event Objective | 由 policy 可选消费 |
| 通知抽屉 | 可显示运营摘要 | 无日历/优先级/去重 | 走 S18 |
| 生涯入口 | 可容纳赛季历史 | 无 Season/Track/Freeze | 接 S20 Projection |
| 商城/购买 | 钓具交易夹具 | 无 BP Product/Entitlement/Refund | 等 S21 |

S20 是产品和数据合同完成，不代表当前网页已经有可运行活动、赛季或 BP。

## 29. 验收剧本

### 29.1 日历、窗口与发布

| ID | 场景 | 预期 |
| --- | --- | --- |
| OPS001 | 定义存在但未批准 | 不可进入 scheduled/active |
| OPS002 | preview 开始 | 只显示预告，不激活 Patch |
| OPS003 | 服务端 start 到达 | Run active，客户端时钟不参与 |
| OPS004 | 玩家改本地时间 | 不提前/延后活动 |
| OPS005 | 显示时区变化 | 同一 Occurrence 不重复 |
| OPS006 | 排期冲突 | 发布校验阻断 |
| OPS007 | 多个普通运营内容 | 只有一个主要主题 |
| OPS008 | 新玩家课程期 | BP/赛季不抢首页 |
| OPS009 | 资产安全阻塞 | 高于活动入口 |
| OPS010 | 活动和维护冲突 | 排期调整或安全策略明确 |
| OPS011 | Definition 运行中升版 | 已开 Run 冻结旧 revision |
| OPS012 | 实质热修 | 新 revision/Override/Receipt |
| OPS013 | Release 无 rollback | 发布阻断 |
| OPS014 | Release 无来源快照 | 发布阻断 |
| OPS015 | canary 玩家命中 | 读取目标 Run 和 provenance |
| OPS016 | 对照玩家未命中 | 读取上一可信状态 |
| OPS017 | held | 不签发新受众 |
| OPS018 | rolled-back | 回签名 rollback revision |
| OPS019 | 客户端离线配置 | 只读缓存，不本地开 Run |
| OPS020 | 正式参数 source_gap | 正式发布阻断 |

### 29.2 生态活动

| ID | 场景 | 预期 |
| --- | --- | --- |
| OPS021 | 第一活动 | 无付费、无排行 |
| OPS022 | 活动种群变化 | 通过 WorldPatch 进入供给层 |
| OPS023 | 活动按钮 | 不能直接提高最终鱼口 |
| OPS024 | 电视鱼概率倍率 | 第一活动配置禁止 |
| OPS025 | 活动精确热点售卖 | 禁止 |
| OPS026 | 活动预告 | 展示来源/范围/有效期，不给答案 |
| OPS027 | 已学玩家参与 | 正常作钓形成 implicit participation |
| OPS028 | 未学玩家 | 不用焦虑锁强曝光 |
| OPS029 | 玩家未先点接取 | 窗口内真实事实仍可贡献 |
| OPS030 | 活动进度增加 | 不反向提高鱼池 |
| OPS031 | Patch 暂停 | 停止新受影响 Encounter |
| OPS032 | 已冻结 Attempt 遇暂停 | 保留开始快照，除安全事故外 |
| OPS033 | Patch 回滚 | 使用 rollback snapshot |
| OPS034 | 回滚后旧公共渔获 | 标旧 ecology revision |
| OPS035 | 活动结束 | 新 Encounter 使用下一权威世界 |
| OPS036 | 活动中合法捕获 | 结束后鱼获/知识/纪录保留 |
| OPS037 | 个人保护鱼 | 按 policy 排除公共自然贡献 |
| OPS038 | 机器人捕获 | 明示来源并受类别上限 |
| OPS039 | 活动服务失效 | 核心钓鱼按安全世界状态继续 |
| OPS040 | 正式服无活动 | 显示当前无活动，不造假倒计时 |

### 29.3 活动贡献、分账与结束

| ID | 场景 | 预期 |
| --- | --- | --- |
| OPS041 | 同一 Catch 重放 | 一份 EventContributionReceipt |
| OPS042 | 窗口外 Catch | outside-window，不改进度 |
| OPS043 | 窗口内延迟上送 | 按 late policy 裁决 |
| OPS044 | 断网伪延长活动 | occurredAt/签名阻止 |
| OPS045 | 类别达到上限 | 只停活动进度，不减 LOOP |
| OPS046 | 鱼获结算 | LOOP 与 EVENT 分账 |
| OPS047 | 同时推进每日 | DAILY 和 EVENT 各自幂等 |
| OPS048 | 活动奖励失败 | 重试事务，不重做捕获 |
| OPS049 | 背包满 | 奖励进入 Escrow |
| OPS050 | 活动页未打开 | 已达奖励仍自动结算 |
| OPS051 | contribution closed | 普通新行为不再接受 |
| OPS052 | settling | 处理迟到/回执/异常 |
| OPS053 | 单玩家 under-review | 不阻塞全服结算 |
| OPS054 | 活动 cancelled | 保留已有事实，说明原因 |
| OPS055 | 活动事故 | Incident/补偿独立于原奖励 |
| OPS056 | 结算重跑 | 不重复发奖 |
| OPS057 | 邮件过期 | 不删除已到账/Escrow |
| OPS058 | 归档活动 | 不再显示行动倒计时 |
| OPS059 | 活动代币无职责 | 配置发布阻断 |
| OPS060 | 活动结束临时贬值 | 禁止 |

### 29.4 免费轻赛季

| ID | 场景 | 预期 |
| --- | --- | --- |
| OPS061 | 第一赛季 | 完全免费，无 Paid Track |
| OPS062 | Season player gate | 至少有两种自然目标才曝光 |
| OPS063 | 正常作钓 | 可产生自然赛季贡献 |
| OPS064 | 探索/掌握 | 只读权威证明 |
| OPS065 | 打开赛季页 | 不产生进度 |
| OPS066 | 每日未清 | 不阻塞赛季完成 |
| OPS067 | 七天未登录 | 无断签惩罚 |
| OPS068 | 不喜欢某钓法 | 有替代目标路径 |
| OPS069 | 未开放鱼种目标 | 不生成 |
| OPS070 | 生态失效目标 | 无损替换 |
| OPS071 | 分享/关注 | 不是必需进度 |
| OPS072 | 电视鱼/超星 | 不是必需门槛 |
| OPS073 | 付费 | 不增加进度算法 |
| OPS074 | 单一行为无限重复 | 类别 cap 阻止刷满 |
| OPS075 | robot 普通结果 | 按 policy 有限贡献 |
| OPS076 | robot 技术证明 | 不替代人工段 |
| OPS077 | 达到 Tier | 免费奖励自动入账 |
| OPS078 | 不打开页面 | Tier 奖励不丢 |
| OPS079 | 达到上限后继续钓 | LOOP/知识/纪录照常 |
| OPS080 | 赛季结束 | 永久课程/区域/资产不清空 |

### 29.5 BP 与付费轨道

| ID | 场景 | 预期 |
| --- | --- | --- |
| OPS081 | 免费赛季未完整验证 | Paid Track 发布阻断 |
| OPS082 | BP 商品无 S21 合同 | 不可售卖 |
| OPS083 | 玩家购买 BP | S20 只消费已确认 Transaction |
| OPS084 | 已达到多个 Tier | 追溯自动发放付费奖励 |
| OPS085 | 购买后新 Tier | 免费/付费分别自动结算 |
| OPS086 | 多设备购买回调 | 一个 Entitlement |
| OPS087 | 购买 BP | 不提高赛季经验倍率 |
| OPS088 | 购买等级 | 第一 BP 禁止 |
| OPS089 | 付费专属任务 | 第一 BP 禁止 |
| OPS090 | 付费鱼口/榜分 | 禁止 |
| OPS091 | 付费核心区域/钓法 | 禁止 |
| OPS092 | Paid Track 全是资源、免费空洞 | 免费完整性校验失败 |
| OPS093 | 失败后弹 BP | 商业触发校验失败 |
| OPS094 | 电视鱼揭晓弹 BP | 商业触发校验失败 |
| OPS095 | 购买预览 | 显示立即所得、剩余时间和到期责任 |
| OPS096 | 赛季末购买 | 仍清楚披露价值，不恐吓 |
| OPS097 | 退款 | 按 S21/S03 权益政策，不直接负数扣款 |
| OPS098 | 赛季结束 | 已得外观/资产保留 |
| OPS099 | Paid Track 关闭 | 免费赛季仍完整可玩 |
| OPS100 | BP 压力停止线触发 | 停止扩量，不用新奖励补救 |

### 29.6 结季、错过、通知与迁移

| ID | 场景 | 预期 |
| --- | --- | --- |
| OPS101 | contributionEndsAt 到达 | 不强制中断当前 Attempt |
| OPS102 | Attempt 后结算 | 按 occurredAt/window policy |
| OPS103 | Freeze 创建 | 绑定 cursor/revision/checksum |
| OPS104 | 未发 Tier | 结算阶段自动补齐 |
| OPS105 | Choice 未处理 | 进入授权/托管，不静默丢失 |
| OPS106 | 榜单仍审核 | 普通轨道可先结算 |
| OPS107 | Freeze 重放 | 不重复奖励 |
| OPS108 | 玩家错过活动 | 不损永久成长 |
| OPS109 | 玩家未满赛季 | 不产生下一季债务 |
| OPS110 | 回流首屏 | 先计划/资产/世界，再周期摘要 |
| OPS111 | 结束提醒 | 不用“损失/浪费”恐吓 |
| OPS112 | 搏鱼中 Tier 达成 | 延后合并显示 |
| OPS113 | 机器人接管警报 | 高于所有运营消息 |
| OPS114 | `activityPoints` | 保持 S15，不迁为 SeasonProgress |
| OPS115 | `activityClaims` | 不迁为 Reward Track 事实 |
| OPS116 | 旧生态 phase 无 EventRun | 不认定正式运营活动 |
| OPS117 | 旧 Catch 追认 | 仅定义明确允许才消费 |
| OPS118 | 本地 BP flag | 无 Transaction 不迁 Entitlement |
| OPS119 | 运营人员手改进度 | 无 Receipt 阻断 |
| OPS120 | 活动/赛季/BP 同时首发 | 单变量验证门阻断 |

## 30. 已定案、待来源与后置

### 30.1 已定案

- 活动、赛季、BP 和运营控制分成独立对象与生命周期；
- 第一活动是无付费、无排行的真实生态活动；
- WorldPatch 先进入世界因果链，进度不反向改鱼池；
- 活动结束保留鱼获、知识、纪录和身份；
- 第一赛季免费，进度来自自然游玩且路径供给高于要求；
- 不做每日任务墙、断签、强社交、电视鱼必需或付费进度；
- 永久成长与周期进度严格分开；
- Reward Track 自动幂等结算，失败进入 retry/Escrow/Choice；
- BP 晚于完整免费赛季验证，购买后追溯已达 Tier；
- 第一 BP 不售等级、跳过、经验倍率、概率、榜分和永久准入；
- 权威日历、迟到事件、结季 Freeze、灰度、暂停、回滚和 Incident 链完整；
- 活动/赛季/BP 分别单变量验证，任一失败可以停止；
- 当前活跃度和生态表现均只是上游夹具，不能冒充 S20 实现。

### 30.2 待正式来源

- 第一生态活动内容与世界 Patch 参数；
- 权威日历、时区、预告、贡献、结算和归档窗口；
- 活动/赛季进度、类别 cap、路径供给和奖励预算；
- 免费赛季时长、Tier、完成分布和压力门；
- BP 价格、Paid Track 内容、销售窗口、退款和合规；
- 迟到事件、Choice、Escrow、结余和补偿时限；
- 灰度、停止线、事故、暂停、延长和 rollback 参数；
- 机器人贡献、风控、未成年人、地区和平台政策；
- 正式通知、入口和注意力预算。

### 30.3 后置

- S21 完成 Product、Offer、支付、Entitlement、退款、月卡和商业公平；
- S22 完成通知/动效/时区/无障碍/设备设置；
- S23 把活动详情、赛季页、轨道、购买预览和归档接入五入口；
- S24 建 Calendar/Event/Season/Track/Pass/Release 校验器、模拟器和全量回归；
- 大规模社区目标、公会赛、跨服赛、随机箱、玩家交易和海钓赛季独立立项。

## 31. L2 骨架完成判定 / 升 L3 阻断项

S20 的 L2 产品合同骨架已覆盖运营日历、活动、世界 Patch、参与、贡献、分账、免费轻赛季、自然进度、免费轨道、付费 BP、追溯授权、错过保护、结季冻结、灰度、暂停、回滚、通知、机器人、公平停止线、迁移与纸面验收。

首个真实活动、赛季数值、免费完成分布、BP 商品、支付/退款与运行演练未成立前，S20 保持 L2；本节不构成 Issue 验收。
