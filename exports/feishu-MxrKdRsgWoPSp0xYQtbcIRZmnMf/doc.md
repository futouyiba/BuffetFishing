# FG 钓鱼玩家成长模拟器 v2 需求规格
# FG 钓鱼玩家成长模拟器 v2 需求规格（反推版）

> **文档定位** ：本规格从 2026-07-03 跑通的 v2 模拟器（妙搭 app_179db80vc0j）反推而来，是事实型需求文档，所有公式、矩阵值、字段名都来自 v2 部署版与 `v2_consolidated_data.json`（112KB，归一化合并版）。
> **编写日期** ：2026-07-03
> **作者** ：廖宙（奇焕科技 / 数值组）
> **配套产物** ：妙搭 app `179db80vc0j` / `v2_consolidated_data.json` / `v2_features.md`

## 0. 修订记录

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| v1 | 2026-07-03 | 初版反推 |

Table summary (`table-001`): 1 data rows x 3 columns. Open the table asset when exact values or column names matter.


## 1. 背景与目标

需求经过 7-2 / 7-3 多轮迭代，v2 实际跑出的产品形态相较初版发生了显著变化：

- 鱼种从 30 篮子扩到 99 鱼种

- 天气与水层从无到有

- 钓具从单一耐久升级为 7 部件套装

- 钓点解锁从按等级改为按时长累积

- 抛竿从四阶段动画简化为一键抛竿 + 单步结算卡

**本规格目标** ：从已跑通的 v2 模拟器反推一份事实型需求文档，对齐数值组 / 研发 / PM 对当前形态的统一认知，并明确"落地过程中已调整"的差异点。后续 PRD、客户端实现、QA 测试均以本规格为准。

## 2. 系统总览

```plaintext
选钓点（W1-W10） → 选策略（跑刀/稳健/猛攻） → 选钓具（48 套） → 一键抛竿
        ↓                                                  ↓
   4 阶段时长解锁                                  中鱼公式计算权重
        ↓                                                  ↓
   等级与经验累计                                   鱼护 +1 / 收益入账
        ↓                                                  ↓
   自动钓鱼（开关）                            鱼市任务 / 卖鱼 / 推进一天
                                                          ↓
                                                   跨日结算（天气/任务/天数）
```

**核心闭环要素** ：选钓点 / 选策略 / 抛竿 / 中鱼 / 鱼护 / 卖鱼 / 升级 / 解锁。
**数据规模** ：99 鱼种 / 30 篮子（16 段×3 策略，含合并）/ 48 钓具套 / 48 推进奖励 / 5 天气 / 4 水层 / 20 等级。

## 3. 核心机制

### 3.1 中鱼公式（核心）

> **最终权重 = 篮子基础权重 × 天气修正 × 水层修正**

- 篮子基础权重：`baskets[i].fish_count` 与单鱼价值（`single_fish_value`）共同决定鱼种命中率

- 天气修正：见 3.2，落到 `weather_modifiers[fish.temp_pref][当天天气]`

- 水层修正：见 3.3，落到 `water_layer_modifiers[fish.water_layer][method_to_layer[当前钓法]]`

- 最终权重用于在该篮子内 99 鱼种（按 `weight_segment` 过滤后）做加权随机抽签

`**fishing_time** `** 中的派生量** ：每段有 `fish_per_hour`（每小时上鱼条数），再乘以 `final_success_rate`（综合成功率）后得到 `casts_per_hour`（每小时有效抛竿），是自动钓鱼每小时净收益的输入。

### 3.2 天气系统

- **天气枚举** （`weather_types`）：晴 / 阴 / 雨 / 高温 / 低温 5 项，每日从中随机 1 个

- **鱼种温度档** （`fish.temp_pref`）：warm / cool / wide / weather_window 4 档

- **修正矩阵** （`weather_modifiers`）：

| fish.temp_pref | 晴 | 阴 | 雨 | 高温 | 低温 |
| --- | --- | --- | --- | --- | --- |
| warm | 1.5 | 1.0 | 0.7 | 2.0 | 0.3 |
| cool | 0.7 | 1.0 | 1.5 | 0.3 | 2.0 |
| wide | 1.0 | 1.2 | 1.0 | 1.0 | 0.8 |
| weather_window | 0.3 | 0.5 | 2.0 | 0.2 | 2.5 |

Table summary (`table-002`): 4 data rows x 6 columns. Open the table asset when exact values or column names matter.


- 设计意图（`_design.weather_cycle`）：**每天随机一个天气，影响所有鱼种权重**

- 玩家在主区 / 选钓点 / 商店都能看到当前天气及其对各鱼种的隐含修正（v2 显式化）

### 3.3 水层系统

- **水层枚举** （`water_layers` + `layer_labels`）：

| 英文 key | 中文标签 |
| --- | --- |
| surface | 表层 |
| mid | 中层 |
| bottom | 底层 |
| any | 全层 |

Table summary (`table-003`): 4 data rows x 2 columns. Open the table asset when exact values or column names matter.


- **钓法枚举** （`fishing_methods`，5 种）：

| id | name | 默认水层 | 描述 |
| --- | --- | --- | --- |
| float_surface | 浮钓 | surface | 固定浮漂/滑动浮标/博洛尼亚 |
| float_light_bottom | 浮钓/轻底钓 | surface | 教学过渡型 |
| lure | 路亚 | mid | 亮片/米诺/软虫 |
| bottom | 底钓 | bottom | 简易水底/链斗式/环形 |
| sea | 海竿/船钓 | any | 海钓专用 |

Table summary (`table-004`): 5 data rows x 4 columns. Open the table asset when exact values or column names matter.


- **钓法→水层映射** （`method_to_layer`）：6 条映射覆盖浮钓/浮钓/轻底钓/轻底钓/底钓/路亚/海竿/船钓关键字到水层 ID

- **修正矩阵** （`water_layer_modifiers`）：行=鱼种水层偏好，列=钓法水层

| 鱼种\钓法 | surface | mid | bottom | any |
| --- | --- | --- | --- | --- |
| surface | 1.3 | 1.0 | 0.5 | 1.3 |
| mid | 1.0 | 1.3 | 0.7 | 1.3 |
| bottom | 0.5 | 0.7 | 1.3 | 1.3 |
| any | 1.0 | 1.0 | 1.0 | 1.0 |

Table summary (`table-005`): 4 data rows x 5 columns. Open the table asset when exact values or column names matter.


- 规律：**同水层 1.3、相邻 1.0、不匹配 0.5-0.7、any 通配 1.0-1.3**

### 3.4 重量段与策略（16 段 × 3 策略 = 48 套索引，30 篮子合并）

- **重量段** （`weight_segments`，16 段）：每段定义 `fish_weight`（目标重量 kg）与 `weight_limit`（上限 kg）

| 段 | fish_weight | weight_limit |
| --- | --- | --- |
| 1 | 0.1 | 0.2 |
| 2 | 0.4 | 0.6 |
| 3 | 0.8 | 1.3 |
| 4-16 | … | …（详见 v2_consolidated_data.json） |

Table summary (`table-006`): 4 data rows x 3 columns. Open the table asset when exact values or column names matter.


- **策略枚举** ：跑刀 / 稳健 / 猛攻 3 套

- **策略篮** （`baskets`，30 条）：原始索引是 16 段×3 策略 = 48 条，但因"教学过渡型合并"等规则实际保留 30 条。每条篮子含 `id / weight_segment / type / strategy / play_type / fish_count / single_fish_value / expected_income`

- 同一段内 3 个策略**可自由切换** ，切换会重算中鱼概率和净收益

### 3.5 钓具套装（48 套 × 7 部件）

- **部件清单** （7 个）：竿 / 轮 / 浮漂 / 钓组 / 线 / 铅 / 饵

- **索引结构** ：`tackle_sets` 48 条 = 16 段×3 策略

- **品质** ：绿（跑刀）/ 蓝（稳健）/ 紫（猛攻）

- **耐久消耗** ：每次抛竿按 `consumption.tackle_pct` 消耗对应套装耐久；玩家通过商店购买 / 维修恢复

- **数据示例** （`tackle_sets[0]`，1 段跑刀）：

| 字段 | 值 |
| --- | --- |
| 重量段 | 1 |
| 段数值 | 0.1（kg） |
| 策略篮 | 初始篮 |
| 策略 | 跑刀 |
| 品质 | 绿 |
| 浮漂 | 绿色固定浮漂 |
| 推荐 | √ |
| 钓组 | 简易水底 |
| 饵 | 单饵 |
| 饵品质 | 不同品质的饵 |

Table summary (`table-007`): 10 data rows x 2 columns. Open the table asset when exact values or column names matter.


### 3.6 钓点解锁（4 阶段时长累积奖励机制）

- **机制说明** （`_design.spot_unlock`）：**按重量段累积钓鱼时长解锁，每段 4 个阶段，完成 4 阶段解锁下一段**

- **结构** ：`progression` 48 条 = 16 段×3 策略；每条 4 阶段，每阶段含门槛时长 + 金币奖励 + 积分奖励

- **数据示例** （`progression[0]`，1 段跑刀）：

| 阶段 | 累积时长门槛 | 金币奖励 | 积分奖励 |
| --- | --- | --- | --- |
| 1 | 20,259 | 101,294 | 0 |
| 2 | 40,517 | 1,000 | 0 |
| 3 | 20,259 | 20,259 | 100 |
| 4 | - | 50 | - |
| 合计 | - | 202,587 | 100 |

Table summary (`table-008`): 5 data rows x 4 columns. Open the table asset when exact values or column names matter.


- 解锁机制按时长累积（4 阶段）实现，落地形态为时长累积奖励解锁

### 3.7 抛竿流程（一键抛竿 + 单步结算卡）

- **操作** ：玩家点"抛竿"按钮，2-3 秒内直接弹结算卡

- **结算卡字段** ：鱼种 / 重量 / 长度 / 单价 / 天气修正 / 水层修正 / 总收益 / 当前水层

- **玩家行为** ：确认收鱼 → 鱼护 +1，统计自增

- 抛竿流程落地形态为"一键抛竿 + 单步结算卡"

### 3.8 等级与经验（20 级表）

- **结构** （`level_xp`，20 条）：`level / cumulative_xp / level_xp / xp_per_fish / stamina_cap / energy_cap`

- **数据示例** ：

| level | cumulative_xp | level_xp | xp_per_fish | stamina_cap | energy_cap |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 | 0 | 200 | 500 | 1000 |
| 2 | 150 | 1000 | 200 | 520 | 1100 |
| 3 | 1500 | 1500 | 200 | 540 | 1200 |
| 4 | 2000 | 2500 | 300 | 560 | 1300 |
| 5 | 2700 | 3500 | 300 | 580 | 1400 |

Table summary (`table-009`): 5 data rows x 6 columns. Open the table asset when exact values or column names matter.


- 升级会**解锁更高重量段**  + 触发等级奖励（金币 / 钻石 / 套装折扣）

### 3.9 持久化（localStorage）

- **玩家数据** ：等级 / 金币 / 体力 / 经验 / 鱼护 / 已买套装

- **模拟器状态** ：当前天气 / 选中钓点 / 选中策略 / 选中套装

- **跨会话恢复** ：刷新或重开浏览器后，玩家档案与进行中的模拟器状态均自动恢复

- **待确认** ：localStorage 异常（quota 超限、隐私模式禁用等）下的完整降级方案尚未实现

## 4. 玩家档案（数据模型）

玩家档案由模拟器维护在 `localStorage` 中，核心字段：

| 字段 | 类型 | 来源 / 用途 |
| --- | --- | --- |
| `level` | int | `level_xp[].level` 反查 |
| `xp` / `cumulative_xp` | int | 累计经验；升级判定 |
| `gold` | int | 金币，消耗于钓具购买 / 维修 / 任务奖励 |
| `diamonds` | int | 钻石，付费货币 |
| `stamina` | int | 体力，抛竿消耗 |
| `energy` | int | 能量（备用池，跨段累积） |
| `creel` | list[Fish] | 鱼护，鱼对象列表 |
| `ownedTackle` | list[TackleSet] | 已购钓具套，含耐久 |
| `currentDay` | int | 游玩天数 |
| `currentWeather` | enum | 当前天气，5 选 1 |
| `activeSpot` | int | 当前选中钓点（1-10） |
| `activeStrategy` | enum | 当前选中策略（跑刀/稳健/猛攻） |
| `activeTackle` | ref | 当前选中的钓具套引用 |

Table summary (`table-010`): 13 data rows x 3 columns. Open the table asset when exact values or column names matter.


单鱼对象（`creel[]`）含：鱼种、品质、重量（kg）、长度（cm）、价格、经验、消耗、是否任务鱼、上鱼时间。

## 5. 玩法与活动

### 5.1 自动钓鱼

- **开关** ：开 → 连续抛竿；关 → 单次抛竿

- **停止条件** ：体力 < 阈值（默认 10）或 金币 < 阈值（默认 0）时自动停止

- **实时显示** ：累计收支、每小时净收益（按 `casts_per_hour` × 单次净收益估算）

### 5.2 鱼市任务（协会）

- **每日刷新** ：任务库按日活跃档位从 `progression` 与 `fish_species` 中抽取

- **交付条件** ：鱼护内必须有对应鱼种；任务鱼在鱼护内"保留"，卖鱼按钮对任务鱼禁用

- **奖励** ：凑齐 N 条 → 一笔奖励（金币 + 积分）

### 5.3 推进奖励（progression 数据）

见 3.6 节。每段 4 阶段时长累积 → 触发金币 / 积分 / 钻石 / 解锁下一段。

### 5.4 卖鱼

- **默认排序** ：价格倒序。可切到经验倒序、重量正序等

- **筛选** ：全部 / 免费 / 有经验 / 有消耗 / 有重量 / 有长度 / 有价格 / 有品质

- **任务鱼保护** ：任务鱼不出现在卖鱼列表中（按钮禁用）

- **卖鱼行为** ：按当前价格（金币）从鱼护移除并入账

### 5.5 跨日结算（推进一天）

- 刷新天气（5 选 1 随机）

- 日活跃档位判定

- 鱼市任务刷新

- 天数 +1

### 5.6 新的开始（重置）

- 重置所有玩家数据 + 模拟器状态

- 重新生成天气

- 不弹二次确认（v2 现状；待 PM 评估是否加确认）

## 6. 环境因子展示规范（v2 新增强调）

v2 把环境因子从"仅 Header 一行"升级为 **4 处显式位置** ：

| 位置 | 内容 | 数据来源 |
| --- | --- | --- |
| 顶部 Header 精简条 | 天气图标 + 水温 + 活性 | `weather_modifiers` + `fish.temp_pref` 实时 |
| 主区固定面板 | 6 项完整环境因子：天气图标+温度 / 水温 / 活性系数 / 气压 / 风力风向 / 当前水层 | 同上 |
| 选钓点面板 | 每张钓点卡片显示当前水层 + 活性系数 + 该点适合的水温区间 | 同上 |
| 商店面板（买钓具） | 右上角小卡显示当前环境因子 | 同上 |

Table summary (`table-011`): 4 data rows x 3 columns. Open the table asset when exact values or column names matter.


> **重要约定** ：环境因子数据**全部从 ** `**weather_modifiers** `** 与 ** `**fish.temp_pref** `** 实时计算** ，禁止硬编码常量。

## 7. 界面与交互要点

| 区块 | 关键 UI 约定 |
| --- | --- |
| 顶栏 | 等级 / 金币 / 体力 / 钻石 / 天气 / 推进一天 / 新的开始 / 通知权限 |
| 主区 | 钓点面板（10 段卡片）+ 一键抛竿按钮 + 自动钓鱼开关 + 累计收支 + 每小时净收益 + 6 项环境因子面板 |
| 钓点面板 | W1 默认可用，W2-W10 灰色锁住 + 解锁进度条；每张卡片显示当前水层 + 活性 + 适合水温 |
| 商店面板 | 48 套钓具，按"段×策略"索引；3 品质色标；右上角环境因子小卡 |
| 鱼护 | 单鱼行：鱼种 / 品质 / 重量 / 长度 / 价格 / 经验 / 消耗；上方排序+筛选条；卖鱼按钮 |
| 鱼市任务 | 任务卡片 ×N：任务鱼种、需求条数、奖励、是否可交付 |
| 日志 | 抛竿 / 卖鱼 / 升级 / 奖励 / 任务完成；按时间倒序；一键删除；通知权限 |

Table summary (`table-012`): 7 data rows x 2 columns. Open the table asset when exact values or column names matter.


## 8. 边界条件与异常处理

| 场景 | 处理 |
| --- | --- |
| 数据加载首选（`?url` + fetch） | 3 秒超时，失败进入兜底 1 |
| 兜底 1：vite import 内联（100KB bundle） | 100KB bundle 可接受 |
| 兜底 2：ERROR 错误页 + 重试按钮 | 必出主界面或错误页，**绝对不允许白屏** |
| 3 秒骨架屏 | 加载 > 3 秒时显示骨架屏 |
| 10 秒超时 | fetch 总超时 10 秒 |
| 重量 100x 修正 | 约定"配置 × 100、显示/运算时 / 100"，7-2 修复 |
| 货币不足 | 弹窗"货币不足"，拦截购买 |
| 自动钓鱼停止 | 体力 < 阈值 或 金币 < 阈值 → 自动停 |
| 任务鱼保护 | 卖鱼按钮对任务鱼禁用 |
| localStorage 异常 | 降级到内存存储（v2 现状未做完整降级，待确认） |

Table summary (`table-013`): 10 data rows x 2 columns. Open the table asset when exact values or column names matter.


## 9. 数据 Schema 附录

引用 `v2_consolidated_data.json`（112KB，归一化合并版）。**顶层共 19 个 key** （18 个数据 key + `_design` 设计意图说明）：

| Key | 类型 | 数量 | 说明 |
| --- | --- | --- | --- |
| `weight_segments` | list | 16 | 重量段（1-16 段），每段定义 `fish_weight` / `weight_limit`（kg） |
| `baskets` | list | 30 | 策略篮（16 段×3 策略 = 48，含合并） |
| `consumption` | list | 30 | 策略消耗（竿轮耐久 / 维修 / 体力 / 船票） |
| `level_xp` | list | 20 | 等级-经验表 |
| `fishing_time` | list | 10 | 钓鱼时长参数（每段） |
| `tackle_prices` | list | 30 | 钓具价格（按段×策略定价） |
| `fish_species` | list | 99 | 鱼种库 |
| `fish_species_count` | int | - | 99 |
| `weather_types` | list | 5 | 天气枚举 |
| `weather_modifiers` | dict | 4 温度档×5 天气 | 天气修正矩阵 |
| `water_layers` | list | 4 | 水层枚举 |
| `layer_labels` | dict | 4 | 水层中文标签 |
| `water_layer_modifiers` | dict | 4×4 | 水层修正矩阵 |
| `method_to_layer` | dict | 6 | 钓法→水层映射 |
| `fishing_methods` | list | 5 | 钓法定义 |
| `progression` | list | 48 | 推进奖励 |
| `tackle_sets` | list | 48 | 钓具套装（7 部件） |
| `_design` | dict | 5 | 设计意图说明 |

Table summary (`table-014`): 18 data rows x 4 columns. Open the table asset when exact values or column names matter.


**单鱼对象** （`fish_species[]`）：`name / weight_segment / category / star_weight_g / expected_weight_g / price / weight_g / unit_price_kg / unit_price_kg_x100 / expected_value / main_venue / venues / play_type / recommended_method / temp_pref / water_layer`

**单钓具套** （`tackle_sets[]`）：索引字段含义见 3.5 节示例

**单推进奖励** （`progression[]`）：4 阶段，每阶段含门槛时长 + 金币 + 积分；见 3.6 节示例

## 10. 后续待办（v2 现状已识别但未实现 / 暂时不做）

> 本节列**已识别但 v2 未实现或暂时搁置** 的项。属于事实性"未做"清单，不属于规划。

- **地图规则** ：钓点目前按 10 段线性展开，无地理地图

- **图鉴统计** ：未实现

- **成就打点** ：未实现。成就打点需要服务端支持

- **探索任务** ：当前按主线方式实现（按时长累积奖励），未做独立探索度

- **不同装备应对不同鱼的参数变化** ：当前未接入

- **client_id / server_id 双端一致性** ：v2 模拟器纯前端，未做服务端埋点与对齐

- **localStorage 异常降级** ：v2 现状未做完整降级（如 quota 超限、隐私模式禁用），待确认是否需要 fallback 到 IndexedDB / 内存模式

- **新的一次性奖励渠道** ：目前仅主线（progression）落地，支线 / 探索 / 成就三类暂未实现

- **重量 100x bug 复发监控** ：7-2 已修复但需要测试用例固化

- **活性系数公式** ：具体公式待补（待确认）

- **妙搭部署 + agent-browser 沙箱连不到 miaoda 域名** ：服务端自测受阻；建议在 staging 环境搭建独立预览通道

## 11. 附录：术语对照表

| 术语 | 含义 |
| --- | --- |
| 重量段 | 1-16 段，对应目标鱼重量（kg） |
| 策略 | 跑刀 / 稳健 / 猛攻 3 套 |
| 篮子 | `baskets` 中一条记录 = 重量段 + 策略 + 鱼种集合 |
| 钓具套 | `tackle_sets` 中一条 = 重量段 + 策略 + 7 部件配置 |
| 修正矩阵 | 天气或水层倍率查表 |
| 活性系数 | 派生量，受天气 + 水温影响（具体公式待补，待确认） |
| 抛竿 / 上鱼 / 收鱼 | 一次完整钓鱼动作的三个状态 |
| 鱼护 | 玩家持有的未卖出鱼集合 |
| 鱼市任务 | 每日刷新的"以鱼换奖"任务 |
| 鱼种温度档 | `temp_pref` ∈ {warm, cool, wide, weather_window} |
| 鱼种水层 | `water_layer` ∈ {surface, mid, bottom, any} |
| 钓法 | `fishing_methods` 5 种，落到 `method_to_layer` 对应水层 |
| 推进一天 | 跨日结算：天气刷新 + 任务刷新 + 天数 +1 |
| 新的开始 | 重置所有数据 |
| localStorage | 模拟器持久化层 |

Table summary (`table-015`): 15 data rows x 2 columns. Open the table asset when exact values or column names matter.


---

> **结束** ：v2 反推规格到此为止。所有数字 / 字段名 / 矩阵值均能在 v2 部署版与 `v2_consolidated_data.json` 中找到对应来源。后续如需扩展新功能或调整公式，请先更新 `_design` 字段，并同步本规格与 v2_consolidated_data.json。