import { describe, expect, it } from "vitest";
import { V3_W5_SIMULATION_SNAPSHOT } from "../data/v3SimulationSnapshot";
import { runV3Simulation } from "./v3Simulation";

describe("V3 simulation loop", () => {
  it("preserves source provenance and blocks the mislabeled kgf field", () => {
    const input = V3_W5_SIMULATION_SNAPSHOT;
    const low = input.profiles[0];

    expect(input.source.workbookRevision).toBe(325);
    expect(low.fields.targetGrossPerHour.sourceRange).toBe("D14");
    expect(low.fields.targetGrossPerHour.rawFormula).toBe("='主控锚点'!K15");
    expect(input.blockedFields).toEqual([
      expect.objectContaining({
        sourceRange: "D15:D17",
        valueState: "conflict"
      })
    ]);
  });

  it("returns the same versioned result for the same input snapshot and seed", () => {
    const options = { profileId: "w5-high" as const, durationMinutes: 60, seed: 20260723 };
    const first = runV3Simulation(options);
    const second = runV3Simulation(options);

    expect(second).toEqual(first);
    expect(first.runId).toBe("v3run-ed0ee20f");
    expect(first.inputRevision).toBe(325);
    expect(first.metrics.attempts).toBeGreaterThan(0);
    expect(first.species.reduce((sum, item) => sum + item.landed, 0)).toBe(first.metrics.landed);
  });

  it("keeps strategy distributions distinct and reports V3 target deltas", () => {
    const low = runV3Simulation({ profileId: "w5-low", durationMinutes: 240, seed: 7 });
    const high = runV3Simulation({ profileId: "w5-high", durationMinutes: 240, seed: 7 });

    expect(low.species).toEqual([
      expect.objectContaining({ referenceSpecies: "欧鳊" })
    ]);
    expect(high.species.length).toBeGreaterThan(1);
    expect(high.metrics.grossPerHour).toBeGreaterThan(low.metrics.grossPerHour);
    expect(high.targets.targetRtp).toBe(0.98);
    expect(high.deltas).toEqual(expect.objectContaining({
      fishPerHour: expect.any(Number),
      grossPerHour: expect.any(Number),
      actualRtp: expect.any(Number)
    }));
  });
});
