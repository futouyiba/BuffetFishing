# 俯视抛投与自动控饵界面设计验收

## 验收证据

- source visual truth path: `/Users/songfu/.codex/generated_images/019f7b7e-1f0a-7740-a4cf-f10a988a25d0/exec-14b9ce38-a1e5-4a85-b8f8-3106fa381955.png`
- implementation screenshot path（抛投前）: `/Volumes/Mac DS - Data/SharedProjects/BuffetFishing/output/spot-flow-design-qa/01-planning.png`
- implementation screenshot path（鱼情抽屉）: `/Volumes/Mac DS - Data/SharedProjects/BuffetFishing/output/spot-flow-design-qa/02-evidence-drawer.png`
- implementation screenshot path（落水后）: `/Volumes/Mac DS - Data/SharedProjects/BuffetFishing/output/spot-flow-design-qa/03-live-control.png`
- full-view comparison evidence: `/Volumes/Mac DS - Data/SharedProjects/BuffetFishing/output/spot-flow-design-qa/comparison-planning.png` 与 `/Volumes/Mac DS - Data/SharedProjects/BuffetFishing/output/spot-flow-design-qa/comparison-live.png`
- focused region comparison evidence: `/Volumes/Mac DS - Data/SharedProjects/BuffetFishing/output/spot-flow-design-qa/comparison-focused-plan.png`
- viewport: 1440 × 900，device scale factor 1
- state: 第二淡水水域 / A 迎风浅滩 / 开阔边缘路亚；分别捕获抛投前、鱼情展开、落水后自动试探。

## Findings

- 未发现可执行的 P0、P1 或 P2 差异。
- [P3] 目标稿的钓组区有一张小型拟饵插图，实现当前用真实钓组名称和工作层代替。主决策顺序与可读性没有受损；后续若形成正式拟饵资产库，可把缩略图补入同一钓组区，不应使用代码绘制的替代图。

## 必查保真面

- 字体与排版：沿用产品既有宋体展示字与无衬线正文。阶段标题、计划字段、风险、CTA 和底部实时字段形成清晰层级；1440 × 900 下没有截断或异常换行。
- 间距与版式节奏：抛投前为“阶段栏 / 地图 / 方案”三列；落水后收为“阶段栏 / 扩展地图 + 底部状态栏”。比例与目标稿一致，且保留现有产品顶栏与上下文带。
- 色彩与视觉令牌：纸张底、深青水域、橙色主动作、橄榄绿进度保持目标与既有 Field Journal 语言一致；风险色仅用于需要注意的状态。
- 图片质量与资产保真：主地图继续使用真实生成水域资产，裁切清晰且无拉伸、压缩或透明边缘问题；没有用 CSS 图画或手绘 SVG 替代主视觉。小型拟饵缩略图列为 P3 后续资产项。
- 文案与内容：玩家只看到“控饵手法：三小一大”等意图层表述；“动作谱”及动作时间线没有泄露到主界面。直线回收、水流轻微横偏、本点连续试验、人工介入与暂停查看方案均能脱离说明独立理解。
- 图标与可访问性：全部沿用 Lucide 同一图标家族；按钮有可见焦点态、语义标签和真实 button 控件，鱼情抽屉支持 Escape 关闭。

## 主交互验证

- 选中第二水域并进入钓点。
- 在计划面板切换到“开阔边缘路亚”。
- 展开与关闭右侧鱼情抽屉。
- 点击“确认落点并抛投”，验证计划面板收起、地图扩展、拟饵沿当前点直线回收、底部状态栏出现。
- 验证“人工介入”与“暂停并查看方案”均有可执行状态转换。
- `render_game_to_text` 输出 `castPlan.path = 当前落点直线回收`、`controlTechnique = 三小一大`、鱼情抽屉状态与覆盖进度。
- 1440px 视口 `scrollWidth = viewportWidth`，无横向溢出。
- 最终浏览器回放 console errors: 0，failed responses: 0；标准网页游戏客户端也已运行并产出状态与截图。

## Comparison history

- 本轮首次并排比较即未发现 P0/P1/P2；因此没有需要修复后复比的阻断项。
- 比较中发现的 favicon 404 属于运行清洁度问题，已用现有 `fg-compass.webp` 补齐，并在最终浏览器回放中确认控制台清零。
- P3 拟饵缩略图缺口未阻断：主图、布局、层级、互动状态与产品意图均已达到目标；后续应从正式资产库补图。

## Implementation Checklist

- [x] 抛投前完整计划面板
- [x] 当前点直线回收路径与落水后拟饵位置
- [x] 落水后紧凑实时状态栏
- [x] 默认关闭的鱼情/天气抽屉
- [x] 人工介入与暂停查看方案
- [x] 同视口截图、并排比较、聚焦计划区比较
- [x] 136 项自动化测试、类型检查与生产构建
- [x] 浏览器控制台与横向溢出检查

final result: passed
