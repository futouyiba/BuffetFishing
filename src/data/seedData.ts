import type {
  Basket,
  Consumption,
  FishingData,
  FishingMethod,
  FishSpecies,
  Progression,
  Strategy,
  TacklePrice,
  TackleQuality,
  TackleSet,
  TempPref,
  WaterLayer,
  WeatherType,
  WeightSegment
} from "../domain/types";

const strategies: Strategy[] = ["跑刀", "稳健", "猛攻"];
const qualities: Record<Strategy, TackleQuality> = {
  跑刀: "绿",
  稳健: "蓝",
  猛攻: "紫"
};
const strategyFactors: Record<Strategy, number> = {
  跑刀: 0.82,
  稳健: 1,
  猛攻: 1.32
};
const weatherTypes: WeatherType[] = ["晴", "阴", "雨", "高温", "低温"];
const waterLayers: WaterLayer[] = ["surface", "mid", "bottom", "any"];
const tempPrefs: TempPref[] = ["warm", "cool", "wide", "weather_window"];
const methodNames = ["浮钓", "浮钓/轻底钓", "路亚", "底钓", "海竿/船钓"];
const fishNames = [
  "溪哥",
  "鲫鱼",
  "白条",
  "罗非",
  "鲤鱼",
  "草鱼",
  "青鱼",
  "鲢鳙",
  "鳜鱼",
  "黑鱼",
  "翘嘴",
  "黄颡",
  "鲈鱼",
  "鲻鱼",
  "鲳鱼",
  "石斑",
  "马鲛",
  "鳕鱼",
  "鲷鱼",
  "旗鱼",
  "金枪",
  "大马哈",
  "虹鳟",
  "哲罗",
  "狗鱼",
  "鲟鱼",
  "鳗鱼",
  "鲶鱼",
  "银鱼",
  "鲮鱼",
  "鲌鱼",
  "鲦鱼",
  "鳑鲏"
];

const weightSegments: WeightSegment[] = Array.from({ length: 16 }, (_, index) => {
  const id = index + 1;
  const fishWeight = Number((0.1 * Math.pow(1.72, index)).toFixed(2));
  return {
    id,
    fish_weight: fishWeight,
    weight_limit: Number((fishWeight * 1.75 + 0.08).toFixed(2))
  };
});

const fishingMethods: FishingMethod[] = [
  {
    id: "float_surface",
    name: "浮钓",
    default_layer: "surface",
    description: "固定浮漂/滑动浮标/博洛尼亚"
  },
  {
    id: "float_light_bottom",
    name: "浮钓/轻底钓",
    default_layer: "surface",
    description: "教学过渡型"
  },
  {
    id: "lure",
    name: "路亚",
    default_layer: "mid",
    description: "亮片/米诺/软虫"
  },
  {
    id: "bottom",
    name: "底钓",
    default_layer: "bottom",
    description: "简易水底/链斗式/环形"
  },
  {
    id: "sea",
    name: "海竿/船钓",
    default_layer: "any",
    description: "海钓专用"
  }
];

const baskets: Basket[] = Array.from({ length: 10 }).flatMap((_, segmentIndex) =>
  strategies.map((strategy, strategyIndex) => {
    const segment = segmentIndex + 1;
    const base = weightSegments[segmentIndex].fish_weight;
    return {
      id: `basket-${segment}-${strategy}`,
      weight_segment: segment,
      type: segment <= 3 ? "教学过渡型" : "标准策略篮",
      strategy,
      play_type: methodNames[(segment + strategyIndex) % methodNames.length],
      fish_count: Math.max(5, Math.round(10 + segment * 1.8 + strategyIndex * 2)),
      single_fish_value: Math.round(base * 280 * strategyFactors[strategy] + 18),
      expected_income: Math.round(base * 520 * strategyFactors[strategy] + segment * 22)
    };
  })
);

const consumption: Consumption[] = baskets.map((basket) => {
  const strategyIndex = strategies.indexOf(basket.strategy);
  return {
    id: `consume-${basket.weight_segment}-${basket.strategy}`,
    weight_segment: basket.weight_segment,
    strategy: basket.strategy,
    stamina: 8 + basket.weight_segment + strategyIndex * 2,
    gold: Math.max(1, Math.round(basket.single_fish_value * (0.08 + strategyIndex * 0.04))),
    tackle_pct: Number((1.2 + basket.weight_segment * 0.12 + strategyIndex * 0.35).toFixed(2)),
    repair_cost: Math.round(20 + basket.weight_segment * 12 + strategyIndex * 18),
    ticket_cost: basket.weight_segment > 7 ? 15 + basket.weight_segment * 2 : 0
  };
});

const levelXp = Array.from({ length: 20 }, (_, index) => {
  const level = index + 1;
  const previous = index === 0 ? 0 : Math.round(150 * Math.pow(level - 1, 1.58));
  return {
    level,
    cumulative_xp: previous,
    level_xp: level === 1 ? 0 : Math.round(600 + level * level * 72),
    xp_per_fish: 160 + Math.floor(level / 4) * 60,
    stamina_cap: 500 + index * 20,
    energy_cap: 1000 + index * 100
  };
});

const fishingTime = Array.from({ length: 10 }, (_, index) => ({
  weight_segment: index + 1,
  fish_per_hour: Number((18 - index * 0.9).toFixed(1)),
  final_success_rate: Number((0.78 - index * 0.025).toFixed(2))
}));

const tacklePrices: TacklePrice[] = baskets.map((basket) => {
  const strategyIndex = strategies.indexOf(basket.strategy);
  const price = Math.round(160 + basket.weight_segment * 62 * (strategyIndex + 1));
  return {
    id: `price-${basket.weight_segment}-${basket.strategy}`,
    weight_segment: basket.weight_segment,
    strategy: basket.strategy,
    price,
    repair_price: Math.round(price * 0.28)
  };
});

const fishSpecies: FishSpecies[] = Array.from({ length: 99 }, (_, index) => {
  const segment = (index % 16) + 1;
  const segmentDef = weightSegments[segment - 1];
  const layer = waterLayers[index % waterLayers.length];
  const tempPref = tempPrefs[(index + Math.floor(index / 7)) % tempPrefs.length];
  const method = fishingMethods[index % fishingMethods.length];
  const expectedWeight = Math.round(segmentDef.fish_weight * 1000 * (0.72 + (index % 5) * 0.12));
  const unitPrice = Math.round(24 + segment * 9 + (index % 9) * 5);
  const suffix = index < fishNames.length ? "" : ` ${Math.floor(index / fishNames.length) + 1}`;
  return {
    name: `${fishNames[index % fishNames.length]}${suffix}`,
    weight_segment: segment,
    category: segment <= 4 ? "淡水小型" : segment <= 10 ? "湖库中型" : "远海大型",
    star_weight_g: Math.round(expectedWeight * 1.42),
    expected_weight_g: expectedWeight,
    price: Math.max(6, Math.round((expectedWeight / 1000) * unitPrice)),
    weight_g: expectedWeight,
    unit_price_kg: unitPrice,
    unit_price_kg_x100: unitPrice * 100,
    expected_value: Math.max(8, Math.round((expectedWeight / 1000) * unitPrice * 1.12)),
    main_venue: `W${Math.min(10, Math.max(1, Math.ceil(segment / 1.6)))}`,
    venues: [`W${Math.min(10, Math.max(1, Math.ceil(segment / 1.6)))}`],
    play_type: method.name,
    recommended_method: method.name,
    temp_pref: tempPref,
    water_layer: layer
  };
});

const progression: Progression[] = weightSegments.flatMap((segment) =>
  strategies.map((strategy, strategyIndex) => ({
    id: `progress-${segment.id}-${strategy}`,
    weight_segment: segment.id,
    strategy,
    stages: [1, 2, 3, 4].map((stage) => ({
      stage,
      threshold_hours: Number((stage * (1.2 + segment.id * 0.22 + strategyIndex * 0.08)).toFixed(1)),
      gold_reward: stage === 4 ? 50 + segment.id * 22 : 80 + segment.id * stage * 28,
      point_reward: stage === 3 ? 100 + segment.id * 6 : 0,
      diamond_reward: stage === 4 && segment.id % 4 === 0 ? 2 : 0
    }))
  }))
);

const tackleSets: TackleSet[] = weightSegments.flatMap((segment) =>
  strategies.map((strategy, strategyIndex) => {
    const method = fishingMethods[(segment.id + strategyIndex) % fishingMethods.length];
    return {
      id: `tackle-${segment.id}-${strategy}`,
      weight_segment: segment.id,
      segment_value: segment.fish_weight,
      basket_id: `basket-${Math.min(segment.id, 10)}-${strategy}`,
      strategy,
      quality: qualities[strategy],
      rod: `${qualities[strategy]}竿 ${segment.id}段`,
      reel: `${strategy}轮 ${segment.id}`,
      float: strategy === "跑刀" ? "绿色固定浮漂" : strategy === "稳健" ? "蓝色滑动浮标" : "紫色远投浮标",
      rig: method.default_layer === "bottom" ? "简易水底" : method.default_layer === "mid" ? "路亚钓组" : "轻量钓组",
      line: `${Math.max(1, Math.round(segment.fish_weight * 2))}号线`,
      sinker: method.default_layer === "bottom" ? "环形铅" : "轻铅",
      bait: strategy === "猛攻" ? "复合饵" : "单饵",
      bait_quality: `${qualities[strategy]}品质饵`,
      recommended: segment.id <= 2 && strategy === "跑刀",
      method: method.name
    };
  })
);

export const seedFishingData: FishingData = {
  weight_segments: weightSegments,
  baskets,
  consumption,
  level_xp: levelXp,
  fishing_time: fishingTime,
  tackle_prices: tacklePrices,
  fish_species: fishSpecies,
  fish_species_count: fishSpecies.length,
  weather_types: weatherTypes,
  weather_modifiers: {
    warm: { 晴: 1.5, 阴: 1.0, 雨: 0.7, 高温: 2.0, 低温: 0.3 },
    cool: { 晴: 0.7, 阴: 1.0, 雨: 1.5, 高温: 0.3, 低温: 2.0 },
    wide: { 晴: 1.0, 阴: 1.2, 雨: 1.0, 高温: 1.0, 低温: 0.8 },
    weather_window: { 晴: 0.3, 阴: 0.5, 雨: 2.0, 高温: 0.2, 低温: 2.5 }
  },
  water_layers: waterLayers,
  layer_labels: {
    surface: "表层",
    mid: "中层",
    bottom: "底层",
    any: "全层"
  },
  water_layer_modifiers: {
    surface: { surface: 1.3, mid: 1.0, bottom: 0.5, any: 1.3 },
    mid: { surface: 1.0, mid: 1.3, bottom: 0.7, any: 1.3 },
    bottom: { surface: 0.5, mid: 0.7, bottom: 1.3, any: 1.3 },
    any: { surface: 1.0, mid: 1.0, bottom: 1.0, any: 1.0 }
  },
  method_to_layer: {
    浮钓: "surface",
    "浮钓/轻底钓": "surface",
    轻底钓: "surface",
    底钓: "bottom",
    路亚: "mid",
    "海竿/船钓": "any"
  },
  fishing_methods: fishingMethods,
  progression,
  tackle_sets: tackleSets,
  _design: {
    weather_cycle: "每天随机一个天气，影响所有鱼种权重。",
    spot_unlock: "按重量段累积钓鱼时长解锁，每段 4 个阶段，完成 4 阶段解锁下一段。",
    casting_flow: "一键抛竿 + 单步结算卡。",
    environment_source: "环境因子全部从 weather_modifiers 与 fish.temp_pref 实时计算。",
    seed_notice: "当前数据为工程临时 seed，仅用于打通 v2 闭环；正式平衡必须替换为 v2_consolidated_data.json。"
  },
  isSeedData: true
};
