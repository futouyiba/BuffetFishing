# FG 钓鱼冒险模式与成长模拟器

基于 FG 成长与循环设计实现的 React + TypeScript + PixiJS 网页原型。默认入口是可玩的钓鱼冒险模式；成长模拟器和搏鱼实验室作为设计验证工具保留。

## 四个入口

- `/#game`：冒险模式。营地整备、关卡、门票、俯视选点、中鱼、侧视搏鱼和结算回流。
- `/#fight-lab`：侧视搏鱼物理实验室。
- `/#simulator`：原成长、经济、鱼护、任务与数据模拟器。
- `/#v3-lab`：V3 数值闭环实验台。使用带来源追踪的 W5 候选快照做 calibration-only 仿真，并导出独立结果 JSON。

## 数据

应用启动时会优先读取：

```text
public/v2_consolidated_data.json
```

如果正式 JSON 不存在、超时或校验失败，会启用 `src/data/seedData.ts` 中的临时 seed 数据。seed 只用于打通工程与交互闭环，界面会持续显示提示，不能作为正式数值平衡依据。

V3 实验台当前使用 `FG 数值设计 v3 总表` revision 325 的 W5 只读校准 fixture。由于来源裁决 Issue #16 尚未完成，它明确保持 `candidate / calibration-only / 0 validated / 0 active`，不能当成正式 V3 配置。每个 profile 与鱼篮字段保留工作表、sheet ID、单元格、原值、公式、读取时间和状态；冲突字段在运行前 fail closed。结果以完整输入内容指纹生成稳定身份，下载为独立 JSON，不会自动写回 V3 或玩家资产。

## 已实现闭环

- 俯视湖面四钓点选择，水层、鱼口、品质机会和主要鱼影实时变化
- 中鱼后携带鱼种、重量、点位切换到侧视 XPBD 搏鱼
- 成功上岸才进入鱼护并获得经验/探索度；失败保留出钓成本
- W1-W4 关卡航线、探索阶段和前置锁定
- 独立出钓门票、门票商城补给与每日活跃补票
- 营地装备箱、当前段/下一段商城、跑刀/稳健/猛攻选择
- 20/50/80 三档每日活跃里程碑与跨日重置
- W1-W10 钓点选择与 4 阶段时长解锁
- 跑刀 / 稳健 / 猛攻策略切换
- 48 套钓具展示、购买、装备、维修与耐久消耗
- 一键抛竿 + 单步结算卡
- 中鱼权重 = 篮子基础权重 × 天气修正 × 水层修正
- 鱼护排序、筛选、单条卖鱼、批量卖非任务鱼
- 鱼市任务、任务鱼保护、交付奖励
- 等级、经验、金币、钻石、体力、能量和日志
- 跨日天气刷新、任务刷新、新的开始
- localStorage 存档，异常时降级到内存存储

## 命令

```bash
npm install
npm run dev
npm test
npm run build
```

## 可选的 V7 遥测端点

默认不进行任何外部遥测请求。需要连接可信接收服务时，复制 `.env.example` 并配置：

```text
VITE_V7_RUNTIME_TELEMETRY_ENDPOINT=https://telemetry.example.com/v1/runtime-observations
```

生产端点必须使用 HTTPS；本地联调只允许 `http://localhost` 或 `http://127.0.0.1`。客户端 outbox 会持久保存未确认包、使用 package fingerprint 作为幂等键并退避重试。HTTP 200/202 本身不算持久化成功，响应仍必须符合签名 ingest wire schema，才能导入可信 receipt。

同一 endpoint 的 `GET` 同步通道会在至少三个包可信持久化后拉取严格的 aggregate/deployment wire。客户端必须先导入并重算验证 aggregate，再把下一份部署回执交给完整签名发布链复核；同步结果为空时会保持等待并限频轮询。

本地端到端联调可运行 `npm run dev:telemetry-fixture`。该模式只在显式环境开关下挂载内存服务替身，支持幂等持久化、三 Session 聚合窗口、九条停止线测试策略和下一阶段部署回执；生产构建不会默认启用此路由。

## 持续集成

推送到 `main`、提交 Pull Request 或手动触发 GitHub Actions 时，会自动执行：

- 使用锁文件安装依赖（`npm ci`）
- 运行全部测试（`npm test`）
- 完成 TypeScript 检查与生产构建（`npm run build`）

Dependabot 每周一检查 npm 与 GitHub Actions 依赖更新，并以 Pull Request 形式提交变更。

## 验收重点

- 没有正式 JSON 时，应用不白屏并进入 seed 兜底。
- 有正式 JSON 时，顶层 key 与核心数量校验通过。
- 抛竿会消耗体力、金币与钓具耐久，并将鱼加入鱼护。
- 任务鱼不能卖出，交付任务后才会从鱼护移除。
- 环境因子在顶栏、主区、钓点卡与商店均可见。
