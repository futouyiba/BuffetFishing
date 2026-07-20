import { describe, expect, it } from "vitest";
import { validateFishingData } from "../data/loadFishingData";
import { seedFishingData } from "../data/seedData";
import { fishQualityFromRoll, normalizeCaughtFishQuality } from "./fishQuality";
import type { CaughtFish } from "./types";
import {
  castLine,
  completeTask,
  createInitialState,
  getMethodLayer,
  getWeightedFishCandidates,
  hookFish,
  landHookedFish,
  sellFish
} from "./engine";

const firstRandom = () => 0;

describe("seed data contract", () => {
  it("covers the v2 top-level data shape and seed counts", () => {
    const validation = validateFishingData(seedFishingData);

    expect(validation.valid).toBe(true);
    expect(seedFishingData.fish_species).toHaveLength(99);
    expect(seedFishingData.weather_types).toHaveLength(5);
    expect(seedFishingData.water_layers).toHaveLength(4);
    expect(seedFishingData.level_xp).toHaveLength(20);
    expect(seedFishingData.tackle_sets).toHaveLength(48);
    expect(seedFishingData.progression).toHaveLength(48);
    expect(seedFishingData.baskets).toHaveLength(30);
  });
});

describe("fishing engine", () => {
  it("keeps five numeric quality tiers separate from surface and broadcast labels", () => {
    expect(fishQualityFromRoll(0)).toMatchObject({ tier: 1, surface: "不达标", broadcast: "none" });
    expect(fishQualityFromRoll(0.7)).toMatchObject({ tier: 2, surface: "达标", broadcast: "none" });
    expect(fishQualityFromRoll(0.8)).toMatchObject({ tier: 3, surface: "达标", broadcast: "television" });
    expect(fishQualityFromRoll(0.95)).toMatchObject({ tier: 4, surface: "达标", broadcast: "television" });
    expect(fishQualityFromRoll(1)).toMatchObject({ tier: 5, surface: "达标", broadcast: "superstar" });
  });

  it("migrates legacy quality names without treating species rarity as the new display model", () => {
    const legacyFish = {
      id: "legacy-fish",
      speciesName: "鲤鱼",
      quality: "稀有",
      weightKg: 3.2
    } as unknown as CaughtFish;

    expect(normalizeCaughtFishQuality(legacyFish)).toMatchObject({
      qualityTier: 4,
      displayQuality: "达标",
      broadcastTier: "television"
    });
  });

  it("formats television and superstar catches as broadcasts while keeping the surface label as qualified", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const hooked = hookFish(seedFishingData, initial, { qualityBonus: 1, pointName: "深水坎" }, firstRandom);

    expect(hooked.result?.fish).toMatchObject({ qualityTier: 5, displayQuality: "达标", broadcastTier: "superstar" });
    expect(hooked.state.logs[0].message).toContain("【超星播报】");
    expect(hooked.state.logs[0].message).toContain("达标");

    const landed = landHookedFish(seedFishingData, hooked.state, hooked.result!.fish);
    expect(landed.state.logs.some((log) => log.message.includes("【超星播报】成功上岸"))).toBe(true);
  });

  it("maps fishing methods to water layers", () => {
    expect(getMethodLayer(seedFishingData, "浮钓")).toBe("surface");
    expect(getMethodLayer(seedFishingData, "路亚")).toBe("mid");
    expect(getMethodLayer(seedFishingData, "底钓")).toBe("bottom");
    expect(getMethodLayer(seedFishingData, "海竿/船钓")).toBe("any");
  });

  it("applies weather and water layer modifiers to candidate weights", () => {
    const state = {
      ...createInitialState(seedFishingData, firstRandom),
      currentWeather: "晴" as const
    };
    const candidates = getWeightedFishCandidates(seedFishingData, state);

    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates[0].weatherModifier).toBe(
      seedFishingData.weather_modifiers[candidates[0].fish.temp_pref][state.currentWeather]
    );
    expect(candidates[0].layerModifier).toBeGreaterThan(0);
    expect(candidates[0].weight).toBeGreaterThan(0);
  });

  it("casts a fish, consumes resources, and stores it in the creel", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const next = castLine(seedFishingData, initial, firstRandom);

    expect(next.result).toBeDefined();
    expect(next.state.creel).toHaveLength(1);
    expect(next.state.stamina).toBeLessThan(initial.stamina);
    expect(next.result?.fish.cost).toBeGreaterThan(0);
    expect(next.state.xp).toBeGreaterThan(initial.xp);
  });

  it("separates hooking costs from successful landing rewards", () => {
    const initial = createInitialState(seedFishingData, firstRandom);
    const hooked = hookFish(seedFishingData, initial, { waterLayer: "bottom", pointName: "深水坎" }, firstRandom);

    expect(hooked.result).toBeDefined();
    expect(hooked.state.creel).toHaveLength(0);
    expect(hooked.state.xp).toBe(initial.xp);
    expect(hooked.state.gold).toBeLessThan(initial.gold);
    expect(hooked.state.stamina).toBeLessThan(initial.stamina);

    const landed = landHookedFish(seedFishingData, hooked.state, hooked.result!.fish);
    expect(landed.state.creel).toHaveLength(1);
    expect(landed.state.xp).toBeGreaterThan(initial.xp);
    expect(landed.state.creel[0].id).toBe(hooked.result!.fish.id);
  });

  it("prevents selling task fish until the task is completed", () => {
    const casted = castLine(seedFishingData, createInitialState(seedFishingData, firstRandom), firstRandom).state;
    const fish = casted.creel[0];
    const protectedState = {
      ...casted,
      marketTasks: [
        {
          id: "task-test",
          day: 1,
          fishName: fish.speciesName,
          needed: 1,
          rewardGold: 100,
          rewardPoints: 40,
          completed: false
        }
      ]
    };

    const sold = sellFish(seedFishingData, protectedState, fish.id);
    expect(sold.creel).toHaveLength(1);
    expect(sold.gold).toBe(protectedState.gold);

    const completed = completeTask(protectedState, "task-test");
    expect(completed.creel).toHaveLength(0);
    expect(completed.gold).toBe(protectedState.gold + 100);
  });
});
