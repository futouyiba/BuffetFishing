import { seedFishingData } from "./seedData";
import type { FishingData, ValidationResult } from "../domain/types";

const REQUIRED_KEYS: Array<keyof FishingData> = [
  "weight_segments",
  "baskets",
  "consumption",
  "level_xp",
  "fishing_time",
  "tackle_prices",
  "fish_species",
  "fish_species_count",
  "weather_types",
  "weather_modifiers",
  "water_layers",
  "layer_labels",
  "water_layer_modifiers",
  "method_to_layer",
  "fishing_methods",
  "progression",
  "tackle_sets",
  "_design"
];

const EXPECTED_REAL_COUNTS = {
  fish_species: 99,
  weather_types: 5,
  water_layers: 4,
  level_xp: 20,
  tackle_sets: 48,
  progression: 48,
  baskets: 30
};

export interface DataLoadResult {
  data: FishingData;
  validation: ValidationResult;
  source: "real-json" | "seed-fallback";
  message: string;
}

export function validateFishingData(data: unknown): ValidationResult {
  const warnings: string[] = [];
  const errors: string[] = [];

  if (!data || typeof data !== "object") {
    return { valid: false, warnings, errors: ["数据不是可读取对象"] };
  }

  const record = data as Partial<FishingData>;
  for (const key of REQUIRED_KEYS) {
    if (record[key] === undefined) {
      errors.push(`缺少顶层 key: ${key}`);
    }
  }

  if (errors.length > 0) {
    return { valid: false, warnings, errors };
  }

  const typed = record as FishingData;
  if (typed.fish_species_count !== typed.fish_species.length) {
    errors.push("fish_species_count 与 fish_species.length 不一致");
  }

  const isSeed = typed.isSeedData === true;
  if (!isSeed) {
    for (const [key, expected] of Object.entries(EXPECTED_REAL_COUNTS)) {
      const value = typed[key as keyof typeof EXPECTED_REAL_COUNTS] as unknown[];
      if (!Array.isArray(value) || value.length !== expected) {
        warnings.push(`真实数据 ${key} 数量应为 ${expected}，当前为 ${Array.isArray(value) ? value.length : "非数组"}`);
      }
    }
  } else {
    warnings.push("正在使用临时 seed 数据，正式数值需替换为 public/v2_consolidated_data.json。");
  }

  return { valid: errors.length === 0, warnings, errors };
}

export async function loadFishingData(): Promise<DataLoadResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch("/v2_consolidated_data.json", {
      signal: controller.signal,
      cache: "no-store"
    });
    window.clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as FishingData;
    const validation = validateFishingData(data);
    if (!validation.valid) {
      throw new Error(validation.errors.join("；"));
    }

    return {
      data,
      validation,
      source: "real-json",
      message: "已加载 public/v2_consolidated_data.json。"
    };
  } catch (error) {
    window.clearTimeout(timer);
    const validation = validateFishingData(seedFishingData);
    const reason = error instanceof Error ? error.message : "未知错误";
    return {
      data: seedFishingData,
      validation,
      source: "seed-fallback",
      message: `未加载到正式 JSON，已启用临时 seed：${reason}`
    };
  }
}
