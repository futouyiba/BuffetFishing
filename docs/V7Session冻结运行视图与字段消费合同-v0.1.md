# V7 Session 冻结运行视图与字段消费合同 v0.1

状态：六字段真实消费者接入合同  
上位依据：《V7 签名配置制品与原子物化合同 v0.1》

## 1. 目标

签名正文通过验证后，业务仍不能直接读取 artifact record。本合同建立唯一只读 `V7RuntimeView`：

1. 从当前或证据指定的 Session snapshot 开始解析；
2. 只寻找 snapshot 冻结的 artifact ID；
3. 重新校验完整正文指纹、config revision、artifact ref 和六个字段指纹；
4. 校验失败时整个 view 回到 `runtime-seed-adapter-v2`；
5. 所有真实消费者只读取该 view，不读取最新 resolver、target manifest 或任意 artifact。

因此，灰度扩量、held、rollback、下载新正文或本地记录变化都不能让进行中的 Session 跨 revision。

## 2. RuntimeView 状态

`V7RuntimeView` 保存：

- applied source；
- config revision；
- artifact ID/完整指纹；
- 六字段强类型 values，或统一的 `null`；
- integrity issue。

如果 Session 为 seed、正文缺失、正文被篡改、字段指纹变化或 schema 不再通过，则：

```text
appliedSource = seed-candidate
configRevision = runtime-seed-adapter-v2
values = null
```

## 3. 六字段消费映射

### 3.1 鱼重分布

仅第二水域 Session 使用 `fish.weight_distribution`。一个稳定的随机数通过 bounded-triangular 逆 CDF 转换为 kg；seed view 继续使用原鱼种 expected weight ± variance，不改变既有随机调用数量。

### 3.2 搏鱼时长

跨页 pending fight 保存 Session 的 RuntimeView。`successP50Seconds` 相对 42 秒基线缩放鱼耐力；成功/失败 P50 同时进入 FightLab text state，便于运行验证。缩放限制为 0.5–2，防止异常值绕过物理安全边界。

### 3.3 搏鱼行为

- burst force multiplier 直接进入爆发行为输出力；
- open-water nearshore turn seconds 决定近岸转向事件持续时间；
- cover structure pressure multiplier 进入鱼向结构接近的加速度；
- seed view 的三个乘数保持 1，近岸转向保持原 1.35 秒。

### 3.4 维修成本

第二水域每次尝试的 maintenance reserve 与主动维修价格都读取三策略映射。维修付款仍进入当前 Session adjustment ledger，并由既有“预留 → 实付”规则避免重复核算。

### 3.5 Session 产出

正式 `economy.session_output` 是标准 Session 的目标，不是单条鱼的强制售价。成功和失败 evidence 都冻结当前路线目标；Session ledger 汇总实际 LOOP、目标和 variance。这样保留真实鱼获分布，不通过补差额伪造达标。

### 3.6 奖励预算

- `oneTimeCap` 限制一次结算内的等级/成长金币总额；
- `dailyCap` 限制当天所有订单 DAILY 增量累计；
- LOOP 鱼价与订单回收价值不受 DAILY cap 削减；
- `includedInLoop` 必须为 false。

## 4. 跨页与证据

进入 FightLab 前，pending fight 连同 RuntimeView 一次性写入 session storage。FightLab 不访问 PlayerState 或 resolver；返回结果后，结算从 Session snapshot 和已保存 artifact 重新构建同一 view。

Session evidence 保存：

- runtime output target；
- consumer applied source；
- consumer config revision；
- 原有完整 Session config snapshot。

正文 values 不重复写入长期 evidence。

## 5. 可观测性

- `render_game_to_text.v7RuntimeConsumerView` 暴露 applied source、revision、artifact、values loaded 与 integrity issue；
- FightLab text state 暴露 duration targets 与三个行为参数；
- 生涯页 Session provenance 卡显示 consumer view 是否为 6/6 values loaded 或 seed fallback；
- 路线账本在有正式目标时显示实际 / 目标 / variance。

## 6. 当前状态与下一步

当前真实项目没有正式制品，所有消费者继续走 seed，既有玩法数值不变。合成可信 active 制品测试已经证明六个字段能进入各自消费者，且 artifact 篡改会让整个 view 回到 seed。

下一步应建立运行遥测回执：每个 Session 汇总 config revision、六字段消费确认、实际鱼重/搏鱼时长、维修、产出 variance 和奖励预算使用量；可信遥测服务按 release/receipt/assignment 聚合并回写九条停止线，而不是由客户端自证灰度成功。
