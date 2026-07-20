import type {
  CaughtFish,
  FishBroadcastTier,
  FishQualityTier,
  FishSurfaceQuality,
  LegacyFishQuality
} from "./types";

export interface FishQualityProfile {
  tier: FishQualityTier;
  surface: FishSurfaceQuality;
  broadcast: FishBroadcastTier;
  priceFactor: number;
}

/**
 * 五档是底层数值模型；基础品质与播报等级是两条独立的产品表达。
 * 第 3 档起仍显示“达标”，特殊性只进入实时渔获和消息播报。
 */
export const FISH_QUALITY_PROFILES: Record<FishQualityTier, FishQualityProfile> = {
  1: { tier: 1, surface: "不达标", broadcast: "none", priceFactor: 1 },
  2: { tier: 2, surface: "达标", broadcast: "none", priceFactor: 1.1 },
  3: { tier: 3, surface: "达标", broadcast: "television", priceFactor: 1.18 },
  4: { tier: 4, surface: "达标", broadcast: "television", priceFactor: 1.55 },
  5: { tier: 5, surface: "达标", broadcast: "superstar", priceFactor: 2.2 }
};

export function fishQualityFromRoll(roll: number): FishQualityProfile {
  const normalized = Math.max(0, Math.min(1, roll));
  if (normalized > 0.985) return FISH_QUALITY_PROFILES[5];
  if (normalized > 0.9) return FISH_QUALITY_PROFILES[4];
  if (normalized > 0.78) return FISH_QUALITY_PROFILES[3];
  if (normalized > 0.62) return FISH_QUALITY_PROFILES[2];
  return FISH_QUALITY_PROFILES[1];
}

export function fishBroadcastLabel(tier: FishBroadcastTier): string | null {
  if (tier === "superstar") return "超星";
  if (tier === "television") return "电视鱼";
  return null;
}

export function fishBroadcastPrefix(tier: FishBroadcastTier): string {
  if (tier === "superstar") return "【超星播报】";
  if (tier === "television") return "【电视鱼播报】";
  return "";
}

export function normalizeCaughtFishQuality(fish: CaughtFish): CaughtFish {
  if (fish.qualityTier && fish.displayQuality && fish.broadcastTier) return fish;

  const legacyTier: Record<LegacyFishQuality, FishQualityTier> = {
    普通: 1,
    良品: 2,
    稀有: 4,
    传奇: 5
  };
  const tier = fish.quality && fish.quality in legacyTier ? legacyTier[fish.quality] : 1;
  const profile = FISH_QUALITY_PROFILES[tier];
  const { quality: _legacyQuality, ...rest } = fish;
  return {
    ...rest,
    qualityTier: profile.tier,
    displayQuality: profile.surface,
    broadcastTier: profile.broadcast
  };
}
