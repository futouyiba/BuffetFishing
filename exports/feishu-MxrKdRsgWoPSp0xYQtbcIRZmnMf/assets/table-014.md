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
