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
