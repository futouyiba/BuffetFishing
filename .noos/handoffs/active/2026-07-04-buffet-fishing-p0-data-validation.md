<!-- NOOS:THREAD:BEGIN -->
---
type: noos_thread
title: "BuffetFishing P0: 接入真实 v2_consolidated_data.json 并完成数值验收"
status: active
created_at: 2026-07-04T00:00:00+08:00
source_agent: codex
target_agent: NOOS
repo_root: /Volumes/Mac DS - Data/SharedProjects/BuffetFishing
priority: P0
---

# BuffetFishing P0: 接入真实数据并完成验收

## Task

继续当前 FG 钓鱼玩家成长模拟器 v2 项目。下一步不要优先做 UI 美化或新增功能，而是先接入真实 `v2_consolidated_data.json`，把项目从“可玩原型”推进到“可信数值工具”。

## Context

- 当前项目已在 `/Volumes/Mac DS - Data/SharedProjects/BuffetFishing` 新建 React + TypeScript + Vite Web App。
- 已实现核心闭环：选钓点、选策略、选钓具、一键抛竿、鱼护、卖鱼、升级、4 阶段时长解锁、跨日天气与任务刷新。
- 当前数据来源仍是 `src/data/seedData.ts` 的临时 seed。它已明确标注为临时数据，只用于打通工程与交互闭环，不能用于正式数值平衡判断。
- 应用会优先读取 `public/v2_consolidated_data.json`；如果正式 JSON 缺失、超时或校验失败，会退回 seed。
- 当前局域网预览服务已启动过：`http://192.168.130.77:5173/`。如果服务失效，用 `npm run dev -- --host 0.0.0.0 --port 5173` 重启。
- 最近验证：`npm test` 通过，`npm run build` 通过。

## Feedback To Preserve

用户询问“下一步应该做什么？”时，Codex 给出的反馈是：

1. 优先拿到真实 `v2_consolidated_data.json`，放到 `public/v2_consolidated_data.json`。
2. 跑 `npm test` 和 `npm run build`。
3. 让同事先做交互走查，只验流程：选点、抛竿、鱼护、卖鱼、任务、推进一天、新的开始。
4. 接真实数据后做数值验收：天气/水层倍率、中鱼候选集、收益、消耗、解锁阶段、任务鱼保护。
5. 再决定继续局域网内测，还是部署到 Vercel 或公司内网环境。
6. 关键判断：先别急着美化 UI 或加功能，先把真实 JSON 接上。这是从“可玩原型”变成“可信工具”的分界线。

## Acceptance Criteria

- `public/v2_consolidated_data.json` 存在，并被前端优先加载。
- 真实数据校验通过或产出明确的问题清单。
- 顶层 key 完整，至少覆盖：
  - `weight_segments`
  - `baskets`
  - `consumption`
  - `level_xp`
  - `fishing_time`
  - `tackle_prices`
  - `fish_species`
  - `fish_species_count`
  - `weather_types`
  - `weather_modifiers`
  - `water_layers`
  - `layer_labels`
  - `water_layer_modifiers`
  - `method_to_layer`
  - `fishing_methods`
  - `progression`
  - `tackle_sets`
  - `_design`
- 数量验收对齐规格：99 鱼种、30 baskets、48 tackle_sets、48 progression、20 level_xp、5 天气、4 水层。
- 中鱼公式仍为：篮子基础权重 × 天气修正 × 水层修正。
- 任务鱼保护、货币不足拦截、体力不足拦截、localStorage 降级、数据加载失败不白屏都保持可用。
- `npm test` 通过。
- `npm run build` 通过。

## Suggested Next-Agent Instructions

1. Use `$noos-consume-handoff` to consume this file.
2. Inspect the current repo and confirm whether `public/v2_consolidated_data.json` exists.
3. If it does not exist, ask the user for the real JSON file before doing numerical balancing work.
4. If it exists, run `npm test` and `npm run build`, then open the app and verify that the seed warning disappears.
5. Add or adjust tests only where needed to lock real-data validation and formula behavior.
6. Do not replace the implemented seed fallback; it is still useful as a no-white-screen safety path.
7. Do not prioritize UI polish until real data validation has passed.

## Relevant Files

- `src/data/loadFishingData.ts`
- `src/data/seedData.ts`
- `src/domain/types.ts`
- `src/domain/engine.ts`
- `src/domain/engine.test.ts`
- `src/App.tsx`
- `README.md`
- `exports/feishu-MxrKdRsgWoPSp0xYQtbcIRZmnMf/doc.md`

<!-- NOOS:THREAD:END -->
