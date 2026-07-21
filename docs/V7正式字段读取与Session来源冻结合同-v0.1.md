# V7 正式字段读取与 Session 来源冻结合同 v0.1

状态：运行字段读取边界与 Session provenance 冻结合同  
上位依据：《V7 运行配置受众命中与来源解析合同 v0.1》

## 1. 目标

把运行配置 resolver 从审计面板接入真实作钓 Session，保证：

1. V7 六个已有候选绑定只能从统一适配器取得读取引用；
2. seed candidate、上一可信 revision 和当前 active release 在类型上不可混淆；
3. Session 开始时冻结 config revision 与完整 release/receipt/assignment provenance；
4. 搏鱼跨页和结算只复制冻结快照，不按结算时状态重新解析；
5. 当前仓库没有签名配置正文时，不伪造或猜测正式数值。

## 2. 统一字段范围

`V7_FORMAL_RUNTIME_FIELD_IDS` 只覆盖当前已有来源绑定的六个字段：

- `fish.weight_distribution`
- `fight.duration_distribution`
- `fight.behavior_profile`
- `economy.repair_cost`
- `economy.session_output`
- `economy.reward_budget`

主题、场景、鱼种 roster、钩牢/张力分布、U5、BRP5、经营储备、路线尝试、拟饵损失等 source gap 不得由该适配器补值。

## 3. 字段读取结果

`V7FormalRuntimeFieldRead` 是引用而不是裸数值。读取状态分为：

| access | 含义 | 当前能否直接当正式值计算 |
| --- | --- | --- |
| `local-seed-candidate` | 本地 `runtime-seed-adapter-v2` 探针 | 否；只能作为明确标记的候选运行值 |
| `external-active-reference` | resolver 已授权的 active 制品字段引用 | 否；仍需签名制品正文解码器物化 |
| `external-fallback-reference` | 上一可信快照字段引用 | 否；仍需签名制品正文解码器物化 |

每项保存 field ID、运行来源、制品内引用、适配值指纹，以及 manifest 中候选来源的 ID/range/revision。接口故意不返回 `unknown value`，防止业务层把未加载的外部引用强转为数字。

## 4. Session 冻结快照

`V7FormalSessionConfigSnapshot` 在进入水域、换路线或强制新建 Session 时生成，保存：

- resolver stage、read authorization 与实际 source；
- config artifact ref/fingerprint 和 config revision；
- release ID/fingerprint；
- deployment receipt ID/fingerprint；
- audience assignment ID；
- target manifest ref/fingerprint；
- 六项字段读取引用；
- captured time 与可复算 snapshot fingerprint。

同一天、同水域、同路线的继续操作复用原 Session 和原快照；换路线或重新入场创建新 Session 并重新解析。旧存档中没有快照的活动 Session 会被丢弃，下一次操作重新建立绑定，避免生成无来源的新证据。

## 5. 跨页与结算规则

1. 待搏鱼载荷连同 Session snapshot 写入临时跨页状态；
2. 搏鱼结果原样带回 snapshot；
3. 成功和失败 `SessionEvidenceRecord` 都复制该 snapshot；
4. 如果旧测试或兼容载荷没有 snapshot，只允许回退到同一个 active Session 的已冻结快照；
5. 结算函数不得调用 runtime resolver，因此灰度扩量、held 或 rollback 不能改写进行中的 Session。

## 6. 唯一创建入口

游戏业务只导出 `startRuntimeBoundRouteSession(data, state, venue, route)`。内部原始 Session 创建函数不再导出；恢复流程换路线也必须传入 `FishingData` 并经过同一绑定入口。

这条约束阻止页面代码直接读取 target manifest 或自行选择 active/fallback 配置。

## 7. 可见审计

生涯页“运行配置来源解析”面板增加 `LATEST SESSION · FROZEN PROVENANCE`：显示最近证据或当前活动 Session 的制品引用、六项字段引用数量、source、revision 和 snapshot fingerprint。

`render_game_to_text` 同时暴露活动 Session 和最近结算证据的配置快照，供桌面、窄屏和自动化回归核对。

## 8. 当前边界与下一步

当前真实运行仍是：

```text
seed-candidate / active-target-denied / runtime-seed-adapter-v2
```

本轮完成的是授权链、引用边界和 Session 证据冻结，不是正式配置正文激活。

下一步应建立签名配置制品获取与解码合同：验证 artifact fingerprint、字段 schema、单位、完整字段集合和 adapted-value fingerprint 后，才允许把 active/fallback 引用物化成强类型运行值；失败必须原子回退，不能混用部分新值与部分 seed 值。
