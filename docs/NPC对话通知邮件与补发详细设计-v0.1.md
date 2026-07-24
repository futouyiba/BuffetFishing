# NPC、对话、通知、邮件与补发详细设计 v0.1

状态：2026-07-23 L2 合同骨架；真实内容、可靠送达、Escrow 与补偿 SLA 尚未达到 L3
上游：[全局数据结构、状态总线与配置架构](全局数据结构状态总线与配置架构详细设计-v0.1.md)、[通用任务框架](通用任务框架详细设计-v0.1.md)、[货币、资产账本、退款与补发](货币资产账本退款与补发详细设计-v0.1.md)、[主线任务与课程章节](主线任务与课程章节详细设计-v0.1.md)、[支线任务与场景故事](支线任务与场景故事详细设计-v0.1.md)
跨域：[机器人资产、行为与作业](机器人资产行为与作业详细设计-v0.1.md)、[成就、鱼册、纪录与身份](成就鱼册纪录与身份详细设计-v0.1.md)、[全链路界面信息与集成验收](全链路界面信息与集成验收详细设计-v0.1.md)
下游：S19 社交/公共渔获/排行、S20 活动/赛季、S21 商业、S22 设置、S23 全系统界面、S24 内容生产与发布

## 1. 结论

NPC、对话、通知、邮件和补发不应合并成“系统弹一段文字”。它们承担不同责任：

| 系统 | 核心责任 |
| --- | --- |
| NPC | 在世界中承载人物、服务、观点和关系变化 |
| 对话 | 组织叙事、解释、选择与可恢复会话 |
| 通知 | 在正确时机把已发生或需要处理的事实引向玩家注意力 |
| 邮件 | 保存可回看、跨会话、较正式的信息与回执 |
| 补发 | 对已确认应得资产进行幂等恢复，不靠重复完成或手工改余额 |

本系统定案：

1. **消息不是事实源。**任务完成、奖励、交易、机器人风险和世界变化先在各自领域成立；通知、邮件和对白只引用事实回执，不能凭“弹过了”推进状态。
2. **NPC 不是永久感叹号任务机。**同一人物可以无任务地提供氛围、服务、旧事回顾、传闻与知识入口；不是每次交谈都发任务或奖励。
3. **NPC 传闻与系统事实分开。**人物可以偏见、误解或引用过期经验，但必须带来源、时间和置信语义；不得知道隐藏概率、私密钓点或玩家未公开信息。
4. **关系不是通用送礼经验条。**人物关系由故事事实、选择、帮助方式和结果形成有名阶段；不靠重复送鱼、付费礼物或刷对话提高。
5. **对话使用版本化图和持久 Session。**跳过、断线、切设备、回到场景都能恢复到确定节点；不可逆选择必须明确后果并生成 ChoiceReceipt。
6. **点击对白不等于能力证明或高价值奖励。**纯对话只能承担情感、解释、选择和 StoryState；课程/探索/任务仍读取权威 Evidence。
7. **核心会话有注意力保护。**咬口、刺鱼和搏鱼期间隐藏全局通知、邮件、每日、社交和商业；仅 N0 公平阻断与 N1 当前风险就地出现。
8. **通知按 N0–N3 路由。**N0 资产/公平阻断，N1 当前会话风险/接管，N2 完成/证据/回执，N3 社会/活动/商业；越低优先级越应合并、延迟和弱提示。
9. **红点只表示已发生且不处理会损失明确价值的事项。**未完成每日、普通成就进度、新品、普通渔获和“有内容可看”不使用强红点。
10. **同一事实只产生一个逻辑通知。**画面提示、声音、震动、浏览器推送和邮件是同一 Notification 的不同渠道，有共同去重键和送达回执。
11. **通知动作只导航或确认。**不能从推送直接自动买物品、交鱼、领奖、换钓具、接受任务、进入水域或接管未加载的搏鱼状态。
12. **普通奖励自动结算，邮件不充当领奖墙。**邮件只能投影 P0/S03 `RewardSettlement` 与 P0/S02 `RewardEscrow`；物品容量不足进入同一 `RewardEscrow`，删除或过期邮件不删除资产。
13. **只有真实选择型附件才需要玩家决定。**例如三选一纪念物；选择状态独立持久，不得把普通货币、任务奖励和活跃奖励改成手动领取制造回访。
14. **补发由 Incident、EligibilitySnapshot 与唯一 CompensationGrant 驱动。**每账号/Incident/revision 只交付一次，保留原预算归属并标 compensation，不能靠客服直接改余额。
15. **跨日、跨设备和离线不会丢消息。**服务端保存 Message/Notification 状态；本地浏览器权限只影响某渠道，不影响站内中心和事实结算。
16. **商业消息受最严节流。**失败、低 OR、接管、断线、纪录、电视鱼、超星和鱼情窗口不能触发商品；商业通知不得覆盖个人目标或风险信息。
17. **正式内容与送达参数不在本文虚构。**当前 `LogEntry`、单个 `notice` 字符串、通知权限按钮和通知抽屉里的最新日志都是实现夹具。

## 2. 玩家问题与体验目标

玩家需要知道：

- 这句话是谁说的，是人物观点还是系统确认？
- 我上次对话到哪里，选择是否已经提交？
- 当前提醒为什么重要，是否还来得及处理？
- 声音、震动和浏览器通知是不是重复三次同一件事？
- 奖励已经到账、在托管，还是确实需要我做选择？
- 邮件删掉后资产会不会消失？
- 掉线或换设备后能否继续对话、接管和补发？
- 为什么收到补偿，包含什么，是否已经交付？

目标体验是“重要的事可靠到达，普通的事安静归档，正在钓鱼时不被外围系统打断”。

## 3. 责任边界

### 3.1 S18 负责

- NPC 定义、世界实例、服务角色、人物可见性与关系投影；
- Dialogue Graph、节点、会话、选择、跳过、恢复、演出和本地化；
- StoryAction/Quest/Service 的安全引用与回执；
- Notification Candidate、策略、优先级、聚合、去重、过期和渠道路由；
- 站内消息中心、邮件、已读/归档、附件/托管引用；
- Incident 通知、CompensationGrant 的玩家呈现、自动送达与对账；
- 跨会话、跨设备、浏览器权限、离线摘要与历史检索；
- 红点、安静模式、注意力保护、可达性、防骚扰、审计与验收。

### 3.2 S18 不负责

- 判断任务/探索/成就是否完成；
- 创建鱼、资产、钱包分录、奖励或补偿资格；
- 修改世界供给、鱼情、价格、概率和物理；
- 执行外部支付退款、社交 Feed、排行榜、活动或商业 Offer；
- 决定机器人 fallback 和接管阈值；
- 用 NPC 对话替代 AccessDecision、PROVEN 或资产事务；
- 让客户端 toast 成为唯一送达证明；
- 把内部配置、发布、遥测与研究审批发给普通玩家。

## 4. 系统总图

```text
权威领域事件/回执
├─ Quest / Story / Unlock
├─ Reward / Transaction / Compensation
├─ Robot / Takeover / Job
├─ Catch / Record / Achievement
├─ World / Event / Social
└─ Support / Incident
        │
        ▼
CommunicationCandidate
        │ policy / priority / dedup / attention state
        ▼
CommunicationEnvelope
├─ InAppNotification
├─ Browser/System DeliveryAttempt
├─ MessageCenterItem
├─ MailMessageInstance
└─ NPC/Dialogue Availability Projection
        │
        ▼
DeliveryReceipt / ReadReceipt / ActionReceipt
```

渠道失败不回滚原领域事实；消息动作也不直接修改原领域状态。

## 5. NPC 系统

### 5.1 `NPCDefinition`

```ts
type NPCDefinition = {
  npcDefinitionId: string
  revision: number
  publicNameKey: string
  roleTags: Array<"mentor" | "buyer" | "technician" | "warden" | "monitor" | "local" | "rival" | "story-character">
  biographyKey: string
  knowledgeBoundaryRef: string
  serviceCapabilityRefs: string[]
  dialogueSetRefs: string[]
  relationshipDefinitionRef?: string
  schedulePolicyRef: string
  fallbackContactPolicyRef: string
  presentationRef: string
  privacyPolicyRef: string
  sourceRefs: SourceRef[]
  status: "draft" | "active" | "retired"
}
```

角色职能建议继续复用 S10：岸边导师/老钓手、收购者、钓具技师、水域管理员/监测站、同行/地方人物。正式姓名、对白与演出保持内容 source_gap。

### 5.2 `NPCWorldInstance`

```ts
type NPCWorldInstance = {
  npcInstanceId: string
  definitionRef: string
  definitionRevision: number
  worldContextRef: string
  venueRef?: string
  locationRef?: string
  scheduleSnapshotRef: string
  storyStateRefs: string[]
  serviceStateRefs: string[]
  visibility: "hidden" | "present" | "remote-contact" | "temporarily-away" | "retired"
  currentDialogueOfferRefs: string[]
  projectionRevision: number
}
```

NPC 位置和可见性是世界投影，不进入玩家存档的物理权威。关键服务不能因不合理真实时间永久不可用；应有替班、远程联系或下一自然时段方案。

### 5.3 知识边界

```ts
type NPCKnowledgeStatement = {
  statementId: string
  npcRef: string
  statementKind: "system-fact" | "personal-experience" | "rumor" | "opinion" | "outdated-observation"
  subjectRef: string
  sourceContextRef?: string
  observedAt?: string
  confidenceBand: "confirmed" | "likely" | "uncertain" | "disputed"
  disclosurePolicyRef: string
}
```

- 系统事实来自公开稳定资料；
- 人物经验只描述其经历；
- 传闻提出问题，不给精确概率/最优点；
- 过期信息注明时间；
- NPC 不读取隐藏鱼身份、RNG、私密笔记、完整资产或未公开社交内容。

### 5.4 服务与人物分离

NPC 可以承载商店、维修、鱼市、课程或水域管理入口，但业务事务仍由对应系统处理：

```text
NPC 对话提出/解释服务
→ 玩家打开正式 Service Context
→ S03/S07/S09 等生成 Quote/Offer/Instance
→ 事务完成
→ NPC 对话读取 Receipt 并响应
```

对白按钮不能自己扣钱、发鱼、修装备或完成任务。

## 6. 人物关系

### 6.1 不用通用好感经验

关系从故事事实与选择产生，不鼓励每日送礼或重复对话。每条关系定义有自己的有名阶段，例如：

```text
unmet → acquainted → familiar → trusted
                    └→ strained → reconciled
```

不是所有 NPC 都需要关系系统；纯服务角色可以没有 RelationshipDefinition。

```ts
type NPCRelationshipDefinition = {
  relationshipDefinitionId: string
  revision: number
  npcRef: string
  stateDefinitions: Array<{ stateId: string; displayNameKey: string; semanticMeaningKey: string }>
  transitionRuleRefs: string[]
  visibleEvidencePolicyRef: string
  unlockPolicyRef?: string
  sourceRefs: SourceRef[]
}

type NPCRelationshipState = {
  relationshipStateId: string
  ownerId: string
  npcRef: string
  definitionRevision: number
  currentStateId: string
  supportingStoryFactRefs: string[]
  choiceReceiptRefs: string[]
  transitionReceiptRefs: string[]
  projectionRevision: number
  updatedAt: string
}
```

### 6.2 关系边界

- 关系可以改变对白、故事入口、纪念展示和非关键服务语气；
- 不能永久封锁主线、基础维修、免费恢复和必要区域；
- 付费礼物不能买关系阶段；
- 重复送鱼不能无限累积；
- 关系变化说明由哪些故事事实造成；
- 不把关系总和变成战力或市场折扣主轴；
- 永久叙事选择可在档案回看另一种可能，但不补发另一支奖励。

## 7. 对话定义

### 7.1 Dialogue Graph

```ts
type DialogueDefinition = {
  dialogueId: string
  revision: number
  ownerNpcRef?: string
  dialogueRole: "ambient" | "quest-offer" | "quest-progress" | "quest-result" | "service-intro" | "tutorial" | "story" | "recovery" | "returning-player"
  entryNodeRefs: string[]
  nodeRefs: string[]
  availabilityRuleRef: string
  resumePolicyRef: string
  skipPolicyRef: string
  localizationBundleRef: string
  voiceBundleRef?: string
  presentationRef: string
  sourceRefs: SourceRef[]
  status: "draft" | "active" | "retired"
}

type DialogueNodeDefinition = {
  nodeId: string
  nodeType: "line" | "choice" | "condition" | "action" | "service-link" | "wait" | "end"
  speakerRef?: string
  textKey?: string
  stageDirectionKey?: string
  conditionRef?: string
  optionRefs?: string[]
  actionRefs?: string[]
  nextNodeRefs: string[]
  checkpoint: boolean
  skippable: boolean
  accessibilityTextKey?: string
}
```

### 7.2 Dialogue Session

```ts
type DialogueSession = {
  dialogueSessionId: string
  ownerId: string
  dialogueRef: string
  dialogueRevision: number
  npcInstanceRef?: string
  contextSnapshotRef: string
  state: "open" | "waiting-choice" | "waiting-service" | "suspended" | "completed" | "abandoned" | "invalidated"
  currentNodeRef: string
  visitedNodeRefs: string[]
  committedChoiceRefs: string[]
  actionReceiptRefs: string[]
  lastCheckpointNodeRef: string
  sessionCursor: number
  startedAt: string
  updatedAt: string
  completedAt?: string
}
```

客户端刷新按 sessionId+cursor 返回同一节点，不从头重放动作。

### 7.3 节点执行顺序

```text
读取冻结 context
→ 解析当前 Node
→ line 只展示
→ condition 由服务端选择合法边
→ choice 等待明确确认
→ action 调用 Story/Quest/Service 命令并记录 Receipt
→ 写 checkpoint/cursor
→ 转下一节点或完成
```

同一 action node 重放必须返回原 receipt。

## 8. 选择、后果和分支

### 8.1 Choice Definition

```ts
type DialogueChoiceDefinition = {
  choiceId: string
  revision: number
  choiceKind: "narrative-view" | "method-route" | "asset-use" | "npc-allegiance" | "ending-preference" | "reward-selection"
  optionRefs: string[]
  commitPolicy: "on-confirm" | "on-next-action" | "on-asset-transfer"
  reversibleUntil?: "before-confirm" | "next-action" | "episode-complete"
  consequenceDisclosure: "full" | "category" | "narrative-only"
  exclusionPolicyRef?: string
  rewardEquivalencePolicyRef?: string
  sourceRefs: SourceRef[]
}

type DialogueChoiceReceipt = {
  choiceReceiptId: string
  ownerId: string
  dialogueSessionId: string
  choiceRef: string
  choiceRevision: number
  optionRef: string
  disclosedConsequenceRef: string
  consequenceFingerprint: string
  committedAt: string
}
```

### 8.2 披露

- 资产、路线、互斥、奖励和服务后果必须 full/category；
- 只有纯叙事观点可 narrative-only；
- 选择前说明是否永久、可逆到何时、影响什么；
- 选择后不因刷新、换设备或付费重抽；
- 主线/基础服务/免费核心不进入永久互斥；
- 奖励分支阶段价值等价，不要求同物品；
- `reward-selection` 是少数允许真实选择型附件/奖励的来源。

## 9. 对话、任务与 StoryState

### 9.1 Action 类型

```ts
type DialogueActionRef =
  | { kind: "story-state"; actionRef: string }
  | { kind: "quest-offer"; offerRef: string }
  | { kind: "quest-start"; commandRef: string }
  | { kind: "quest-review"; questInstanceRef: string }
  | { kind: "service-open"; serviceContextRef: string }
  | { kind: "relationship-transition"; transitionRef: string }
  | { kind: "knowledge-statement"; statementRef: string }
  | { kind: "notification-schedule"; communicationPolicyRef: string }
```

Dialogue action 不能直接包含 `gold +=`、`item grant`、`progress=true` 或 `teleport-and-cast`。

### 9.2 任务边界

- 对话可以发现/介绍 Offer，但不会因翻页自动接取；
- 玩家明确接受后由 S09 创建 QuestInstance；
- 任务进度来自领域 Evidence，不来自重复询问 NPC；
- 完成后 NPC 读取 CompletionReceipt 表现反馈；
- 奖励自动结算或 Escrow，不靠“再找 NPC 领奖”；
- 真正的资产交付选择走 S02 Reservation/Transaction；
- 主线可追认支线能力，不重复发教学奖励。

### 9.3 对话 Episode 边界

纯对话 Episode 可完成人物/故事节点，但高价值成长必须由真实任务、探索、选择后果或一次性预算支撑。点击完一段话不能伪造钓鱼能力。

## 10. 演出、跳过、回看和可达性

### 10.1 跳过

- line、镜头、语音和动画可跳过；
- 未确认的选择不能被跳过；
- 资产/互斥后果确认不能被自动播放越过；
- 跳过仍按节点顺序提交幂等 action；
- 跳过不重复奖励或 StoryAction；
- 支持“跳到下一个选择/重要信息”。

### 10.2 自动播放与速度

- 文本速度、自动播放、语音、字幕、说话人标签可配置；
- 自动播放在 choice/service/error 处停止；
- 背景失焦不自动提交选择；
- 语音结束不是业务完成依据；
- 已完成对话可从档案回看，但回看不重放 action。

### 10.3 可达性

- 完整字幕与非语音声音说明；
- 说话人不只靠颜色；
- 键鼠/手柄可顺序访问选项；
- 选项焦点和确认分离；
- 屏幕阅读器读角色、正文、选择后果和状态；
- 减少动态时替换镜头/震动但保留信息；
- 长文本支持暂停、历史和字号；
- 重要数字与资产后果使用明确文本。

## 11. Notification 模型

### 11.1 Candidate 与 Envelope

```ts
type CommunicationCandidate = {
  candidateId: string
  ownerId: string
  sourceSystem: string
  sourceEventId: string
  sourceReceiptRef: string
  communicationPurpose: "blocker" | "risk" | "action-required" | "result" | "evidence" | "world" | "social" | "commercial"
  semanticKey: string
  occurredAt: string
  expiresAt?: string
  contextRefs: string[]
  recommendedActionRef?: string
  policyHintRef?: string
}

type CommunicationEnvelope = {
  communicationId: string
  ownerId: string
  candidateRef: string
  policyRef: string
  priority: "N0" | "N1" | "N2" | "N3"
  attentionMode: "interrupt-in-place" | "persistent-banner" | "toast" | "digest" | "center-only" | "suppressed"
  semanticKey: string
  dedupWindowRef: string
  titleKey: string
  bodyKey: string
  parameterSnapshot: Record<string, string | number>
  actionRef?: string
  channelPlanRefs: string[]
  state: "queued" | "delivering" | "delivered" | "partially-delivered" | "expired" | "suppressed" | "archived"
  createdAt: string
}
```

### 11.2 四级

| 级 | 内容 | 默认行为 |
| --- | --- | --- |
| N0 | 资产一致性、公平、输入和安全阻断 | 当前上下文就地、持久，必须可理解 |
| N1 | 当前会话风险、机器人接管、鱼护/资源紧急门 | 就地提示；必要时跨设备通知 |
| N2 | 完成、奖励回执、证据、解锁、补发结果 | 原子会话后合并；消息中心可回看 |
| N3 | 社会动态、活动资讯、新内容、商业 | 节流、digest、弱入口或静默 |

商业永远是 N3，不能伪装成 N0/N1。

### 11.3 Attention Context

```ts
type AttentionContext =
  | "safe-navigation"
  | "dialogue"
  | "casting"
  | "bite"
  | "hookset"
  | "fight-atomic"
  | "landing-reveal"
  | "purchase-confirmation"
  | "accessibility-critical"
```

路由：

- `fight-atomic`：只允许当前搏鱼 N0/N1 就地显示；N2/N3 队列化；
- `dialogue`：N0/N1 可持久角标但不遮选项，N2/N3 延后；
- `purchase-confirmation`：只允许该交易 N0，营销通知延后；
- `landing-reveal`：合并同一捕获的 N2，避免电视鱼/纪录/鱼册弹三次；
- `safe-navigation`：按正常 toast/banner/digest。

## 12. 去重、聚合和节流

### 12.1 去重

- `sourceEventId + semanticKey + ownerId` 生成唯一逻辑通知；
- 渠道重试不新建 Envelope；
- 同一任务完成、奖励到账和解锁可组合成一份完成摘要；
- 同一捕获的电视鱼、纪录、鱼册更新按 presentation policy 合并；
- 相同机器人风险在冷却窗内合并，但严重度升级立即更新；
- 重连/多窗口返回同一 Communication；
- 已读/未读不参与业务幂等。

### 12.2 Digest

适合 digest：普通 Session 证据、多个 N2、社会动态、活动资讯和低优先级世界变化。Digest 保存每个 sourceReceiptRef，可展开；不能把关键失败原因压成一句“有 12 条新消息”。

### 12.3 频控

- 每个 purpose/来源/渠道有独立 policy；
- N0 不因商业频控丢失；
- N1 可合并同因，但不能静默过期；
- N2 在安全点批量展示；
- N3 有日/周频控和安静模式；
- 同一玩家拒绝/关闭某类后遵循偏好；
- 不用逐步升频逼迫点击。

## 13. 渠道与送达回执

### 13.1 渠道

```text
in-app-in-place
in-app-toast/banner
message-center
mailbox
browser/system notification
sound
haptics
external/mobile (后置)
```

声音、震动和系统通知是同一事件的替代表达，不各自创建未读。

```ts
type DeliveryAttempt = {
  deliveryAttemptId: string
  communicationId: string
  channel: string
  deviceRef?: string
  state: "queued" | "sent" | "delivered" | "failed" | "permission-denied" | "expired"
  providerRef?: string
  failureReason?: string
  attemptedAt: string
}

type CommunicationReceipt = {
  receiptId: string
  communicationId: string
  state: "delivered" | "seen" | "opened" | "actioned" | "dismissed" | "archived"
  deviceRef?: string
  serverCursor: string
  occurredAt: string
}
```

“sent”不等于玩家已看见，“seen”也不等于业务动作完成。

### 13.2 权限与降级

- 浏览器权限 denied 只关闭该渠道；
- 站内中心和持久 N0/N1 保留；
- 权限询问在玩家启用相关能力时解释价值，不首屏强弹；
- 多设备避免同一通知重复鸣响，依 policy 选择最近活动设备；
- 渠道故障有站内 fallback；
- S22 保存声音、震动、安静时段和设备偏好，S18执行路由。

## 14. 动作与深链

```ts
type CommunicationAction = {
  actionId: string
  actionType: "open-context" | "open-receipt" | "resume-dialogue" | "review-job" | "prepare-takeover" | "open-escrow" | "open-support"
  targetRef: string
  preconditionPolicyRef: string
  fallbackTargetRef: string
  expiresAt?: string
}
```

动作原则：

- 先重新验证当前权限和上下文；
- 过期动作打开结果/历史，不伪造原状态；
- `prepare-takeover` 只加载快照，仍需 ready 后明确接管；
- 通知不能自动接受 Quest/Choice；
- 不自动购买、换装、入场、抛投、交鱼、领奖、维修或分享；
- 目标失效时回到安全上下文并解释。

## 15. 红点与未读

### 15.1 强红点条件

只在已发生且不处理会损失明确价值时：

- Reward Escrow/选择型附件需要处理且有明确安全期限；
- 机器人作业因鱼护/资源/风险阻断；
- 交易/退款/补偿需要玩家补充必要信息；
- 永久选择尚待确认但不会在不处理时自动提交；
- 合规/账号安全要求。

### 15.2 不用强红点

- 未完成每日/周任务；
- 普通成就进度；
- 普通鱼获、鱼册更新和已自动到账奖励；
- 新品、礼包、月卡和活动倒计时；
- 可选支线/对话；
- 社会点赞和普通排行变化。

未读是阅读状态，不是价值风险。消息中心可以显示数量，但不能全局常驻焦虑标记。

## 16. 消息中心

### 16.1 信息架构

```text
消息中心
├─ 需要处理：真实阻断、Escrow、选择、支持
├─ 结果回执：任务、奖励、交易、补发、机器人结算
├─ 世界与人物：NPC、支线、生态、回流摘要
├─ 社会：S19 后续接入
└─ 资讯：活动、更新、商业（弱提示）
```

默认先显示“需要处理”，而不是按发送者把 50 条营销邮件排在前面。

### 16.2 MessageCenterItem

```ts
type MessageCenterItem = {
  itemId: string
  ownerId: string
  communicationRef: string
  category: "action-required" | "receipt" | "world-story" | "social" | "information"
  sourceReceiptRefs: string[]
  state: "unseen" | "seen" | "opened" | "actioned" | "archived"
  pinnedUntilResolved: boolean
  actionRef?: string
  createdAt: string
  archivedAt?: string
}
```

归档只改变投影，不删除领域回执。

## 17. 邮箱

### 17.1 邮件职责

适合邮件：

- 正式补偿/退款/交易摘要；
- 较长的世界/NPC 回信；
- 离线机器人批次报告；
- 活动/赛季结算回顾；
- 客服处理结果；
- 真正需要选择的纪念奖励；
- 版本更新和合规通知。

不适合邮件：每条普通捕获、每次活跃、每个页面操作、所有商店新品。

### 17.2 Definition 与 Instance

```ts
type MailTemplateDefinition = {
  mailTemplateId: string
  revision: number
  mailType: "system-receipt" | "story-letter" | "npc-letter" | "transaction" | "compensation" | "support" | "event-summary" | "commercial"
  senderRef: string
  subjectKey: string
  bodyKey: string
  parameterSchemaRef: string
  attachmentPolicyRef?: string
  retentionPolicyRef: string
  actionPolicyRef?: string
  localizationBundleRef: string
  sourceRefs: SourceRef[]
}

type MailMessageInstance = {
  mailMessageId: string
  accountId: string
  characterId?: string
  templateRef: string
  templateRevision: number
  sourceEventId: string
  sourceReceiptRefs: string[]
  parameterSnapshot: Record<string, string | number>
  state: "delivered" | "opened" | "archived" | "expired-content" | "revoked"
  attachmentRefs: string[]
  actionRef?: string
  sentAt: string
  openedAt?: string
  archivedAt?: string
  contentExpiresAt?: string
}
```

邮件内容版本在发送时冻结；之后模板修改不改历史语义。

### 17.3 容量与保留

- 邮箱不能“满了所以新补偿丢失”；
- 可对普通资讯自动归档/只保留摘要，但交易、补偿和支持回执按政策长期检索；
- 内容过期只影响活动入口或长文展示，不删除已到账资产、Escrow、Choice 或 Ledger；
- 玩家删除/归档邮件不撤销奖励；
- 被错误发送的邮件用 RevocationNotice 纠正，不篡改已读历史；
- 账号级和角色级邮件明确分开。

## 18. 附件与 RewardEscrow

`RewardSettlement` 与 `RewardEscrow` 的唯一 schema、状态机和幂等键来自 [P0 公共领域合同](P0公共领域合同裁决与工程就绪门-v0.1.md)。S18 不创建精简版奖励对象，不拥有资产，也不以 `MailAttachmentRef` 代替托管回执。

### 18.1 三类附件

| 类型 | 行为 |
| --- | --- |
| Receipt reference | 只展示已经提交的 Transaction/RewardSettlement |
| Escrow reference | 指向因容量/资格等待而已托管的资产 |
| Choice entitlement | 玩家必须从明确选项中选择一次 |

```ts
type MailAttachmentRef = {
  attachmentRefId: string
  mailMessageId: string
  attachmentType: "receipt" | "escrow" | "choice-entitlement"
  targetRef: string
  state: "available" | "resolved" | "under-review" | "expired-to-safe-default"
  resolutionReceiptRef?: string
  expiresAt?: string
}
```

### 18.2 自动奖励不变手动领取

- 金币、绑钻、经验、普通物品和自动权益先尝试事务提交；
- 容量不足进入 S02 `RewardEscrow`；
- 邮件只是打开 Escrow 管理页，不是资产存在的唯一容器；
- 邮件归档/过期不影响 Escrow；
- 只有设计上确实有价值的互斥选择才使用 Choice；
- Choice 到期策略必须事前披露，可延长、转安全默认或继续托管，不能静默作废高价值资产。

## 19. 补发系统

### 19.1 两类“补发”

1. **Delivery retry：**原 RewardSettlement/Transaction 已建立，技术失败继续原 `RewardDeliveryAttempt`；容量不足不算 retry，进入同一 RewardEscrow/ChoiceEscrow；
2. **Compensation：**Incident 造成应得价值缺失或体验损害，建立独立 CompensationGrant。

两者不能混用。Retry 保留原 bucket；Compensation 进入 COMPENSATION，但补原奖励时仍引用原预算和业务。

### 19.2 Incident

```ts
type CompensationIncident = {
  incidentId: string
  revision: number
  incidentType: "reward-delivery" | "transaction-error" | "service-outage" | "rollback" | "content-misconfiguration" | "manual-support-resolution"
  affectedWindow: TimeWindow
  affectedSourceRefs: string[]
  eligibilityPolicyRef: string
  compensationPackageRef: string
  communicationPolicyRef: string
  state: "investigating" | "approved" | "delivering" | "closed" | "cancelled"
  sourceRefs: SourceRef[]
}

type CompensationGrant = {
  grantId: string
  incidentId: string
  incidentRevision: number
  accountId: string
  characterId?: string
  rewardPackageRef: string
  eligibilitySnapshotRef: string
  originalBusinessRefs: string[]
  idempotencyKey: string
  state: "prepared" | "delivering" | "delivered" | "escrowed" | "rejected" | "under-review"
  transactionRef?: string
  mailMessageRef?: string
  createdAt: string
}
```

### 19.3 流程

```text
确认 Incident 和影响窗口
→ 冻结 EligibilityPolicy/revision
→ 生成每账号唯一候选
→ 预检已交付、原交易和重复补偿
→ Prepare CompensationGrant
→ S03 原子 Transaction 或 S02 Escrow
→ 写交付回执
→ S18 发送原因/组成/状态摘要
→ 对账 Incident 覆盖率并关闭
```

### 19.4 规则

- 每账号/Incident/revision 唯一；
- 说明原因、组成、原业务和当前状态；
- 不要求重复完成任务、再钓一条鱼或联系客服领取；
- 不占正常 DAILY/成长预算，除非补的是原额度；
- 不用补偿掩盖持续经济失衡；
- 误发用冲正/纠错事务，不删除邮件和历史；
- 多个 Incident 不得对同一损失无限叠加；
- 客服手工处理必须建立 incident/reason/evidence，不直接改余额；
- 大规模补发有批次、cursor、失败重试和覆盖率审计。

## 20. NPC/邮件叙事关系

- NPC 可以在世界中提出问题，离线后通过人物信件延续故事；
- 信件正文冻结人物当时知道的事实，不读取未来状态；
- 玩家回复若影响故事，必须进入 DialogueSession/ChoiceReceipt，不用“读邮件即选择”；
- NPC 邮件附件只能来自明确 Story/Reward 事务；
- 人物回信不泄露精确热点、隐藏概率和私密资产；
- 退休/离场 NPC 的历史对话和信件保留；
- 同一故事不同时用 NPC 弹窗、任务卡、邮件和通知四次抢焦点。

## 21. 跨日、离线和跨设备

- Conversation Session、Choice、Notification、Mail 和 Compensation 全部服务端持久化；
- 客户端时间不决定过期；
- 跨日不清未读、Escrow、补发、交易或故事会话；
- 日/周周期消息在过期后打开历史摘要，不重新激活旧任务；
- 多设备用 server cursor 合并 read/action receipt；
- 同一选择只能一个设备提交；
- 同一附件/补发只能交付一次；
- 浏览器通知失败不影响站内状态；
- 回流摘要优先当前计划、鱼护/机器人、世界变化和个人目标，不先展示错过/商城；
- 离线期间大量 N2/N3 合并，不在上线瞬间连弹十张卡。

## 22. 商业与骚扰停止线

禁止商业消息触发于：

- 失败、资源见底、低 OR、断线、挂底和损坏；
- 机器人接管、未响应或特殊鱼；
- 电视鱼、超星、破纪录和鱼情窗口；
- 奖励补发、退款、客服和账号安全；
- 玩家正在购买其它商品或确认资产选择；
- 咬口、刺鱼、搏鱼和上岸揭晓。

商业 N3 必须：

- 明确商业属性；
- 服从 opt-out、安静时段、频控和地区/未成年人策略；
- 不伪装成 NPC 私人关心、系统警告或奖励已到账；
- 不使用强红点；
- 不因关闭推送降低免费权益；
- 不让 NPC 关系依赖购买。

## 23. 配置表

| 表 | 主键 | 关键字段 |
| --- | --- | --- |
| `npc_definition` | npc_id+revision | role、knowledge、service、dialogue、schedule |
| `npc_relationship` | relationship_id+revision | states、transitions、evidence、unlock |
| `npc_knowledge_statement` | statement_id+revision | kind、source、time、confidence |
| `dialogue_definition` | dialogue_id+revision | role、entry、availability、skip、locale |
| `dialogue_node` | node_id+revision | type、speaker、text、condition、action、edge |
| `dialogue_choice` | choice_id+revision | options、commit、reversible、disclosure |
| `communication_policy` | policy_id+revision | priority、attention、dedup、expiry、channels |
| `communication_template` | template_id+revision | title/body、parameter schema、actions |
| `notification_frequency` | policy_id+revision | cooldown、digest、quiet、caps |
| `mail_template` | mail_id+revision | sender、subject/body、attachment、retention |
| `mail_attachment_policy` | policy_id+revision | receipt/escrow/choice、expiry、fallback |
| `compensation_incident` | incident_id+revision | window、eligibility、package、communication |
| `communication_accessibility` | policy_id+revision | captions、screen reader、motion、input |

### 23.1 发布阻断

- NPC 知道隐藏概率/私密点位/未来结果；
- NPC 每次对话都发任务或高价值奖励；
- 关系只能靠重复送礼/付费提升；
- Dialogue Graph 有不可达/死循环/无恢复节点；
- Choice 缺后果披露、确认或幂等 Receipt；
- Action node 直接写资产/进度；
- 搏鱼期间允许 N2/N3/商业弹窗；
- 同一事件无 semantic dedup key；
- 商业可升到 N0/N1 或使用强红点；
- 普通奖励 deliveryPolicy 被改为邮件手领；
- 邮件删除会删除资产；
- 邮箱容量会拒收补偿/交易回执；
- 附件过期会静默销毁高价值资产；
- Compensation 没有 incident/eligibility/idempotency；
- 正式时限、补偿内容或数值无 sourceRefs；
- 第二水域人物/对话需要专用代码字段。

## 24. 内容模板

### 24.1 导师教程对话

```yaml
role: tutorial
entry: explain_problem
nodes:
  - line: explain_visible_signal
  - service_link: open_guided_practice
  - line: explain_failure_reason_after_receipt
rewards: none_from_clicking_dialogue
resume: last_checkpoint
skip: until_next_important_node
```

### 24.2 NPC 传闻

```yaml
statement_kind: rumor
confidence: uncertain
reveals: [question, approximate_venue, observation_time]
hides: [exact_spot, probability, guaranteed_species]
action: open_side_story_preview
auto_accept: false
```

### 24.3 机器人接管通知

```yaml
priority: N1
attention:
  safe_navigation: persistent_banner_and_system_channel
  fight_atomic: in_place_only
dedup: job_run_attempt_trigger
body_requires: [current_controller, fallback, state_continues, takeover_value]
action: prepare_takeover
commercial_allowed: false
```

### 24.4 奖励补发邮件

```yaml
mail_type: compensation
priority: N2
contains: [incident_reason, original_business, package_summary, delivery_state]
attachment: transaction_or_escrow_reference
manual_claim: false
deleting_mail_affects_asset: false
```

## 25. 当前实现审计与迁移

### 25.1 当前夹具

| 当前实现 | 问题 | S18 替代 |
| --- | --- | --- |
| `LogEntry[]` | 混合系统日志、通知和玩家历史 | Communication + MessageCenter 分层 |
| `addLog(message,tone)` | 任意调用方直接写展示文本 | 领域事件→Policy→Envelope |
| 单个 `notice: string` | 无来源、优先级、去重、过期 | InAppNotification Projection |
| 通知抽屉显示 `logs[0]` | 不是消息中心 | 分类、回执、动作和历史 |
| `Notification.requestPermission()`按钮 | 只有权限，无送达模型 | ChannelPreference + DeliveryAttempt |
| 水面 toast | 可能与原子会话冲突 | AttentionContext 路由 |
| 无 NPCDefinition/DialogueSession | 人物与故事无法持久 | NPC/Dialogue Aggregate |
| 无关系状态 | 支线人物变化无落点 | RelationshipState |
| 无 Mailbox | 无跨会话正式载体 | Account MailboxIndex/Message |
| 无 Compensation UI | 只有 S03 合同，无送达/解释 | Incident/Grant/Mail/Receipt |
| 研究/配置日志进入玩家页 | 内部治理污染玩家注意力 | 服务域隔离，不生成玩家 Candidate |

### 25.2 迁移顺序

1. 为现有 `LogEntry` 分类 system-debug/player-result/player-risk；
2. 只迁移可追溯领域回执的玩家结果，纯调试日志不进消息中心；
3. 建 CommunicationCandidate/Envelope/Receipt 与站内中心；
4. 将水面 `notice` 改为 AttentionContext 投影；
5. 建浏览器通知 Channel/DeliveryAttempt，不再用权限状态充当通知记录；
6. 建 Mailbox 和交易/补发/机器人报告模板；
7. 接 S03 Reward Escrow/Compensation；
8. 建首批 NPCDefinition、Dialogue Graph、Session 和 ChoiceReceipt；
9. 接 S10/S11 StoryAction/Quest Offer/Completion；
10. 建关系投影和人物回信；
11. 隔离 V7 内部研究/发布/遥测日志；
12. 删除任意业务层直接 `addLog` 的正式写权，保留开发调试渠道。

## 26. 指标与日志

### 26.1 指标

- NPC 对话开始/恢复/完成/放弃和选择分布；
- Dialogue action 幂等、死路、断线恢复和文本跳过；
- N0–N3 候选、合并、抑制、送达、打开和动作完成；
- 原子会话期间被正确延后的 N2/N3；
- 每玩家通知频率、关闭渠道和骚扰投诉；
- 强红点数量与真实价值风险对应率；
- 邮件打开率只作诊断，不作为奖励设计目标；
- Reward retry、Escrow、Compensation 覆盖/重复/失败/对账；
- 多设备重复送达与重复动作率；
- 商业消息是否越权触发失败/接管/纪录等禁区；
- 不能用点击率压过任务完成、补发成功和风险处理质量。

### 26.2 最小日志

```text
ownerId, npcDefinitionId, npcInstanceId, dialogueId, dialogueRevision,
dialogueSessionId, nodeId, sessionCursor, choiceReceiptId, actionReceiptRef,
candidateId, sourceSystem, sourceEventId, sourceReceiptRef, semanticKey,
communicationId, policyId, priority, attentionContext, attentionMode,
channel, deliveryAttemptId, deliveryState, communicationReceiptState,
messageCenterItemId, mailMessageId, attachmentRef, escrowRef,
incidentId, incidentRevision, compensationGrantId, transactionRef,
deviceRef, serverCursor, createdAt, expiresAt, reasonCodes, riskFlags
```

## 27. 验收剧本

### 27.1 NPC 与关系

| ID | 场景 | 预期 |
| --- | --- | --- |
| COM001 | NPC 无任务 | 仍可氛围/服务/回顾，不显示永久感叹号 |
| COM002 | NPC 传闻 | 标注来源/时间/置信，不给精确答案 |
| COM003 | NPC 尝试读隐藏鱼 | 配置发布阻断 |
| COM004 | NPC 尝试读私密笔记 | 阻断 |
| COM005 | NPC 服务入口 | 打开正式 Service Context，不直接交易 |
| COM006 | NPC 商店购买 | S03/S07 Quote/Receipt 为权威 |
| COM007 | 关键服务 NPC 暂离 | 有替班/远程/自然时段恢复 |
| COM008 | 不合理真实时间门 | 发布阻断 |
| COM009 | 没有关系定义的服务 NPC | 不强造好感条 |
| COM010 | 故事事实成立 | 可推进有名关系阶段 |
| COM011 | 重复送普通鱼 | 不无限提高关系 |
| COM012 | 付费礼物 | 不能购买关系阶段 |
| COM013 | 关系变化 | 能查看支持事实与选择 |
| COM014 | 关系紧张 | 不永久封锁主线/基础维修 |
| COM015 | 回看另一分支 | 不补发未选奖励 |
| COM016 | NPC 退场 | 历史对话/信件保留 |
| COM017 | 第二水域 NPC | 仅配置生产，无专用字段 |
| COM018 | NPC 每次交谈发任务 | 内容校验失败 |
| COM019 | NPC 说过期观察 | 明确 observedAt/置信 |
| COM020 | NPC 观点与系统事实冲突 | UI 清楚标来源，不静默合并 |

### 27.2 对话与选择

| ID | 场景 | 预期 |
| --- | --- | --- |
| COM021 | 开始对话 | 创建唯一 DialogueSession |
| COM022 | 刷新页面 | 恢复 checkpoint/cursor |
| COM023 | 多设备打开同会话 | 统一服务端 cursor |
| COM024 | line 节点重放 | 不重复 action |
| COM025 | condition 节点 | 服务端选择合法边 |
| COM026 | choice 节点 | 未确认不前进 |
| COM027 | 背景自动播放 | 不提交 choice |
| COM028 | 不可逆选择 | 提前说明后果和永久性 |
| COM029 | 资产后果 choice | 必须 full/category 披露 |
| COM030 | 纯叙事观点 | 可 narrative-only |
| COM031 | 选择重复提交 | 返回原 ChoiceReceipt |
| COM032 | 换设备后改选 | 已提交则拒绝 |
| COM033 | 付费重抽选择 | 禁止 |
| COM034 | 跳过普通台词 | 到下一重要节点 |
| COM035 | 跳过选择确认 | 不允许 |
| COM036 | 跳过演出 | StoryAction 仍幂等执行一次 |
| COM037 | 回看已完成对话 | 不重放 Action/Reward |
| COM038 | 对话 action 直接加金币 | 发布阻断 |
| COM039 | 对话 action 创建 Quest Offer | 可，仍需玩家明确接受 |
| COM040 | 点击完纯对白 | 不发高价值成长奖励 |
| COM041 | 任务已完成 | NPC 读取 CompletionReceipt 响应 |
| COM042 | 奖励失败 | 对话不要求重做任务 |
| COM043 | 服务中断 | Session waiting-service 可恢复 |
| COM044 | 对话定义升版 | 已开 Session 冻结旧 revision |
| COM045 | 对话死路/无终局 | 发布校验阻断 |

### 27.3 通知路由

| ID | 场景 | 预期 |
| --- | --- | --- |
| COM046 | 资产一致性阻断 | N0 就地持久显示 |
| COM047 | 机器人紧急接管 | N1，说明 fallback 和状态推进 |
| COM048 | 普通任务完成 | N2，在安全点合并 |
| COM049 | 社会点赞 | N3/digest/弱提示 |
| COM050 | 商业消息 | 永远 N3 |
| COM051 | 搏鱼中 N2 | 队列化，不遮挡输入 |
| COM052 | 搏鱼中商业 | 抑制/延后 |
| COM053 | 搏鱼中当前风险 N1 | 只就地显示 |
| COM054 | 对话 choice 中 N2 | 延后，不遮选项 |
| COM055 | 购买确认中其它营销 | 延后 |
| COM056 | 同一领域事件重放 | 一个 Communication |
| COM057 | 声音+震动+推送 | 同一逻辑通知，无三个未读 |
| COM058 | 同一捕获电视鱼+纪录+鱼册 | 合并为一次结果摘要 |
| COM059 | 风险同因重复 | 冷却窗内合并 |
| COM060 | 风险严重度升级 | 立即更新而非静默合并 |
| COM061 | 多个普通 N2 | 形成可展开 digest |
| COM062 | Digest | 保留每个 sourceReceiptRef |
| COM063 | 通知 expired | 动作打开历史/结果，不复活事件 |
| COM064 | 通知动作目标失效 | 回安全上下文并解释 |
| COM065 | 通知直接自动买物品 | 禁止 |
| COM066 | 通知直接接受任务 | 禁止 |
| COM067 | 接管通知动作 | 只 prepare，ready 后再明确接管 |
| COM068 | 客户端 toast 关闭 | 不删除 MessageCenterItem |
| COM069 | N0 渠道失败 | 站内持久 fallback |
| COM070 | 内部遥测事件 | 不生成玩家通知 |

### 27.4 渠道、权限和红点

| ID | 场景 | 预期 |
| --- | --- | --- |
| COM071 | 浏览器不支持通知 | 站内中心照常工作 |
| COM072 | 权限 denied | 只关闭 browser channel |
| COM073 | 多设备送达 | 按 policy 避免重复鸣响 |
| COM074 | sent provider receipt | 不等于玩家 seen |
| COM075 | seen notification | 不等于业务 actioned |
| COM076 | 声音关闭 | 视觉/站内状态不丢 |
| COM077 | 所有远程渠道关闭 | 风险作业需安全 fallback |
| COM078 | 安静时段 | N3 延后，N0/N1按安全策略 |
| COM079 | 奖励已自动到账 | 不使用强红点 |
| COM080 | 未完成每日 | 不使用强红点 |
| COM081 | 商城新品 | 不使用强红点 |
| COM082 | Escrow 有明确处理风险 | 可强红点并解释期限 |
| COM083 | 普通未读很多 | 可显示中心计数，不全局焦虑标记 |
| COM084 | 用户关闭某类 N3 | 后续遵循偏好 |
| COM085 | 权限首屏强弹 | 验收失败 |

### 27.5 邮件和附件

| ID | 场景 | 预期 |
| --- | --- | --- |
| COM086 | 交易回执邮件 | 引用已提交 Transaction |
| COM087 | 普通奖励 | 自动入账，邮件只展示 |
| COM088 | 背包满 | 资产进 Reward Escrow |
| COM089 | 删除 Escrow 邮件 | Escrow 仍存在 |
| COM090 | 邮件内容过期 | 已到账资产/Receipt 不消失 |
| COM091 | 邮箱大量消息 | 不拒收补偿/交易回执 |
| COM092 | 归档邮件 | 只改投影 |
| COM093 | 错发邮件 | 发 Revocation/Correction，不篡改历史 |
| COM094 | 模板升版 | 历史邮件保留发送时版本 |
| COM095 | 选择型纪念物 | 使用 Choice entitlement |
| COM096 | 选择未确认 | 不默认发多个互斥奖励 |
| COM097 | 选择附件重复提交 | 只生成一次 ResolutionReceipt |
| COM098 | 选择即将到期 | 事前说明安全默认/托管策略 |
| COM099 | 高价值附件静默过期 | 验收失败 |
| COM100 | NPC 回信需要回复 | 进入 Dialogue/Choice，不以已读代替 |

### 27.6 补发、跨设备与迁移

| ID | 场景 | 预期 |
| --- | --- | --- |
| COM101 | 原 RewardSettlement 技术失败 | 重试原事务，不另建补偿 |
| COM102 | 服务事故批准补偿 | 建 Incident/revision |
| COM103 | 账号符合资格 | 建唯一 CompensationGrant |
| COM104 | 同 Incident 重跑 | 不重复交付 |
| COM105 | 补发物品容量不足 | 进入 Escrow |
| COM106 | 补原 DAILY 奖励 | 保留原 bucket 并标 compensation |
| COM107 | 额外事故补偿 | 进入 COMPENSATION |
| COM108 | 玩家未上线 | 自动交付/托管仍完成 |
| COM109 | 玩家不读邮件 | 补偿不丢 |
| COM110 | 客服直接改余额 | 架构校验失败 |
| COM111 | 客服解决 | 必须有 incident/reason/evidence |
| COM112 | 误补偿 | 用冲正/纠错事务，历史保留 |
| COM113 | 两事故同一损失 | 去重/政策阻止无限叠加 |
| COM114 | 大批量补发局部失败 | cursor 重试未完成账号 |
| COM115 | 跨日 | 不清邮件、Escrow、Choice、补发 |
| COM116 | 两设备提交同附件 | 只有一个成功 |
| COM117 | 离线积累十个 N2 | 上线合并摘要，不连弹 |
| COM118 | 旧 LogEntry 无来源 | 不迁为正式通知 |
| COM119 | 正式时限/补偿无来源 | 发布阻断 |
| COM120 | 生涯/营地消息入口 | 需要处理优先于资讯和商业 |

## 28. 已定案、待来源与后置

### 28.1 已定案

- NPC、对话、通知、邮件、补发五套责任分离；
- 消息引用领域事实，不成为进度/资产源；
- NPC 知识边界、非任务机和语义关系阶段；
- Dialogue Graph/Session、选择披露、幂等 Action、跳过/回看；
- N0–N3、AttentionContext、去重、digest、频控和安全动作；
- 强红点只对应明确价值风险；
- 邮箱不满仓拒收，删除/过期不删资产；
- 普通奖励自动入账，Escrow 独立于邮件，Choice 只用于真实选择；
- Reward retry 与 Compensation 分开；
- Incident/Eligibility/Grant/Transaction/Message 全链路；
- 跨日、跨设备、离线和渠道权限降级；
- 商业消息的触发禁区和最严节流。

### 28.2 待正式来源/内容

- 正式 NPC roster、姓名、关系、日程和服务映射；
- 主支线完整对白、分支、语音、镜头和本地化；
- 关系阶段与 StoryFact 配方；
- Notification dedup/cooldown/digest/expiry/quiet 参数；
- 浏览器/移动/外部渠道与送达 SLA；
- Mail retention、Choice 安全默认和归档时长；
- Incident 资格、补偿包、覆盖窗口和客服升级 SLA；
- 地区、未成年人、隐私和商业通知策略。

### 28.3 后置

- S19 接社会动态、公共渔获、分享、排行、举报和治理消息；
- S20 接活动/赛季日历、结算和过期摘要；
- S21 接商品、支付、退款与商业通信；
- S22 接通知/声音/震动/安静时段/设备设置；
- S23 把 NPC、对话、消息中心、邮箱与五入口整合；
- S24 建 Dialogue/Communication/Mail/Compensation 校验器、回放和全量验收。

## 29. L2 骨架完成判定 / 升 L3 阻断项

S18 的 L2 产品合同骨架已覆盖 NPC、关系、对话、通知、渠道、消息中心、邮件、附件、Escrow、补发、跨设备、注意力保护与商业停止线，并提供纸面验收场景。

正式人物内容、渠道服务、RewardDeliveryAttempt 联调、送达 SLA 与可执行异常验收未成立前，S18 保持 L2；本节不构成 Issue 验收。
