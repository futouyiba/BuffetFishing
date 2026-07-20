import { describe, expect, it } from "vitest";
import { createHookPreview, hotspotsForVenue, W5_ROUTES } from "./GameMode";

describe("V4b cross-water content contract", () => {
  it("gives the second freshwater venue its own A/B/C evidence and risk regions", () => {
    const foundation = hotspotsForVenue(1);
    const secondWater = hotspotsForVenue(2);

    expect(secondWater.map((point) => point.id)).toEqual([
      "windward-inlet",
      "timber-edge",
      "dam-drop"
    ]);
    expect(secondWater.every((point) => point.evidence && point.risk)).toBe(true);
    expect(secondWater.every((point) => point.bite === undefined)).toBe(true);
    expect(secondWater.map((point) => point.id)).not.toEqual(foundation.map((point) => point.id));
  });

  it("keeps the three soft-growth routes distinct without adding a new power score", () => {
    expect(W5_ROUTES.map((route) => route.id)).toEqual([
      "familiar",
      "open-lure",
      "cover-attack"
    ]);
    expect(new Set(W5_ROUTES.map((route) => route.strategy)).size).toBe(3);
    expect(W5_ROUTES.every((route) => route.result && route.tradeoff)).toBe(true);
  });

  it("conceals fish identity, exact weight, quality, and broadcast status before the fight", () => {
    const secretFish = {
      speciesName: "小体黑鲈",
      weightKg: 3.68,
      displayQuality: "达标",
      broadcastTier: "television"
    } as const;
    const preview = createHookPreview(secretFish, true, "挂底 · 磨线 · 近岸松线");
    const visibleCopy = JSON.stringify(preview);

    expect(preview).toMatchObject({ title: "目标尚未揭示", strength: "中鱼力预估" });
    expect(visibleCopy).not.toContain(secretFish.speciesName);
    expect(visibleCopy).not.toContain(String(secretFish.weightKg));
    expect(visibleCopy).not.toContain(secretFish.displayQuality);
    expect(visibleCopy).not.toContain(secretFish.broadcastTier);
  });
});
