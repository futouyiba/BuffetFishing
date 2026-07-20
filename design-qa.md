# Design QA — 水域地图

## Comparison target

- Source visual truth: `/Users/songfu/.codex/generated_images/019f7b7e-1f0a-7740-a4cf-f10a988a25d0/exec-ab205865-5b5f-4901-89c5-93a4fe741d6c.png`
- Final implementation screenshot: `/Users/songfu/Documents/BuffetFishing/design-qa-implementation-final.png`
- Full-view comparison: `/Users/songfu/Documents/BuffetFishing/design-qa-comparison-final.png`
- Focused comparison: `/Users/songfu/Documents/BuffetFishing/design-qa-focused-v2.png`
- Viewport: 1440 × 1024
- State: 水域地图 / 苇岸浅湾 / 地形图层 / 遮蔽物开启 / 钓点与热点关闭

## Findings

No actionable P0, P1, or P2 findings remain.

- [P3] 实时渔获装饰比概念稿更克制
  - Location: `.catch-card.television`
  - Evidence: 概念稿使用更明显的星级装饰框；实现使用橙色边框、播报图标和消息条。
  - Impact: 不影响电视鱼识别，且避免把电视鱼误读为新的基础品质等级。
  - Follow-up: 当前已区分电视鱼与超星边框；更强动效留到消息系统扩展阶段。

- [P3] 钓场比较表的渔获信号更偏数据化
  - Location: `.venue-signal`
  - Evidence: 概念稿使用两条鱼的剪影；实现使用鱼图标、鱼种文字和电视鱼状态。
  - Impact: 信息更明确，但视觉趣味略低于概念稿。
  - Follow-up: 获得透明鱼类剪影资产后，可在不牺牲可读性的前提下替换状态图标。

## Required fidelity surfaces

- Fonts and typography: 通过。标题使用宋体类展示字体，数字和微型标签使用等宽字体，正文使用中文 UI 字体；1440px 下没有关键文字截断。最终轮已放大钓场名称、地图模式和渔获字段。
- Spacing and layout rhythm: 通过。左侧比较表与右侧情报区比例、天气条、地图、渔获区和 CTA 层级与概念稿一致；1440 × 1024 无页面滚动。
- Colors and visual tokens: 通过。暖米色纸张、深青墨色、克制橙色和灰绿色进度均映射到统一 CSS 变量。
- Image quality and asset fidelity: 通过。地图、底质、水温、纸张纹理、品牌罗盘及四种鱼类均使用真实生成的光栅资产；未用 CSS 或手绘 SVG 替代概念稿中的地图与鱼类图像。
- Copy and content: 通过。主标题为“水域地图”；钓场、天气、实时渔获、电视鱼播报、任务提示和 CTA 均符合产品规则。
- Icons: 通过。使用同一线性图标家族，尺寸与笔画在顶栏、天气、图层和状态中一致。
- Accessibility: 通过。主要按钮和图层控件有语义名称；切换项使用真实 checkbox；键盘焦点改为品牌橙色；图片有 alt；窄屏无横向溢出。

## Interaction verification

- 切换“旧桥水库”：标题、天气、判断提示和渔获列表更新。
- 切换“底质”和“水温”：主地图分别替换为对应光栅资产。
- 开启“热点”：checkbox 状态为 checked，热点标记出现。
- 打开和关闭“鱼种资料”：dialog 可见并可关闭。
- 点击“进入钓场”：进入 SPOT SELECTION，门票按规则结算。
- 同一游戏日从旧桥水库切换到回水河湾再次进入：门票保持 1，不重复扣票。
- 选择“深水坎”：钓点详情和目标鱼更新。
- 点击“抛向这里”：等待后出现“进入侧视搏鱼”。
- 浏览器控制台：0 条 error / warning。
- 五档数值模型：1 档“不达标”、2 档“达标”、3–4 档“达标 + 电视鱼播报”、5 档“达标 + 超星播报”。
- 回水河湾超星记录：基础标签仍为“达标”，卡片同时显示“超星”和高亮播报消息。
- 旧存档：`普通/良品/稀有/传奇` 可迁移到新数值档位，不再作为新界面品质语言。
- 1440 × 1024：`scrollWidth = clientWidth = 1440`，`scrollHeight = 1024`。
- 1280 × 720：`scrollWidth = clientWidth = 1280`；天气条边界已修正。
- 980 × 900：无横向溢出，主 CTA 存在。
- 390 × 844：无横向溢出，主 CTA 存在。

## Comparison history

### Pass 1

- Evidence: `design-qa-comparison-v1.png`
- [P2] 品牌罗盘因源图留白而显得过小。
- [P2] 钓场名称、地图模式和实时渔获字段相对概念稿偏小，扫描密度过高。
- Fixes: 放大并负边距裁切品牌资产；放大钓场名称、地图模式、渔获名称、重量与达标标签；增加渔获卡高度。

### Pass 2

- Evidence: `design-qa-comparison-final.png` and `design-qa-focused-v2.png`
- Earlier P2 findings resolved.
- Focused comparison covers the dense venue ledger and catch-record/CTA regions because their small typography and asset scale cannot be judged reliably from the full frame alone.
- Remaining differences are intentional product clarifications or P3 polish only.

## Implementation checklist

- [x] 选场比较层级与选定稿一致
- [x] 天气与实时渔获为核心决策信息
- [x] 三种分析图层和三种对象图层可操作
- [x] 电视鱼保持“达标”基础显示并使用播报样式
- [x] 五档品质、电视鱼与超星播报分层
- [x] 旧四档存档自动迁移
- [x] 进入钓场、选点、策略和抛投链路可操作
- [x] 桌面与窄屏无横向溢出
- [x] 控制台无错误

## Follow-up polish

- 将 V3 的“上星重量”和未来正式阈值表接入品质配置，替换当前概率阈值。
- 有透明鱼类剪影资产后，增强左侧渔获信号的视觉表现。

final result: passed
