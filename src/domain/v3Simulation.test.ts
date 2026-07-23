import { describe, expect, it } from "vitest";
import {
  V3_W5_SIMULATION_SNAPSHOT,
  type V3SimulationInputSnapshot
} from "../data/v3SimulationSnapshot";
import {
  getV3SimulationInputFingerprint,
  getV3SourceStateCounts,
  runV3Simulation
} from "./v3Simulation";

function cloneInput(): V3SimulationInputSnapshot {
  return structuredClone(V3_W5_SIMULATION_SNAPSHOT);
}

describe("V3 simulation loop", () => {
  it("keeps the current V3 snapshot explicitly calibration-only", () => {
    const input = V3_W5_SIMULATION_SNAPSHOT;
    const low = input.profiles[0];

    expect(input.source.workbookRevision).toBe(325);
    expect(input.source).toMatchObject({
      inputClass: "calibration-fixture",
      formalStatus: "candidate",
      executionPolicy: "calibration-only",
      dependencyIssue: { number: 16, status: "open" }
    });
    expect(getV3SourceStateCounts(input)).toMatchObject({
      candidate: expect.any(Number),
      validated: 0,
      active: 0,
      blocked: 1
    });
    expect(getV3SourceStateCounts(input).candidate).toBeGreaterThan(0);
    expect(low.fields.targetGrossPerHour.valueState).toBe("candidate_formula");
    expect(low.fields.targetGrossPerHour.sourceRange).toBe("D14");
    expect(low.fields.targetGrossPerHour.rawFormula).toBe("='主控锚点'!K15");
    expect(input.blockedFields).toEqual([
      expect.objectContaining({
        sourceRange: "D15:D17",
        valueState: "conflict"
      })
    ]);
  });

  it("preserves cell-level provenance for every basket value used by the run", () => {
    const fish = V3_W5_SIMULATION_SNAPSHOT.profiles[1].basket[2];

    expect(fish.weight).toMatchObject({
      value: 0.15,
      workbookRevision: 325,
      sourceSheet: "鱼篮明细",
      sourceSheetId: "27QZ68",
      sourceRange: "H16",
      rawFieldName: "权重",
      rawValue: 0.15,
      valueState: "candidate_direct"
    });
    expect(fish.singleFishValue).toMatchObject({
      value: 4440,
      sourceRange: "K16",
      rawFieldName: "单条价值",
      rawValue: 4440,
      rawFormula: "=I16*J16",
      valueState: "candidate_formula"
    });
    expect(fish.contribution).toMatchObject({
      value: 666,
      sourceRange: "L16",
      rawFormula: "=K16*H16"
    });
    expect(fish.expectedWeightKg.sourceRange).toBe("I16");
    expect(fish.unitPricePerKg.sourceRange).toBe("J16");
  });

  it("returns the same versioned result for the same input snapshot and seed", () => {
    const options = { profileId: "w5-high" as const, durationMinutes: 60, seed: 20260723 };
    const first = runV3Simulation(options);
    const second = runV3Simulation(options);

    expect(second).toEqual(first);
    expect(first.runId).toMatch(/^v3run-[0-9a-f]{16}$/);
    expect(first.inputFingerprint).toBe(getV3SimulationInputFingerprint(V3_W5_SIMULATION_SNAPSHOT));
    expect(first.inputRevision).toBe(325);
    expect(first.sourceSummary).toMatchObject({
      inputClass: "calibration-fixture",
      formalStatus: "candidate",
      executionPolicy: "calibration-only",
      validatedFieldCount: 0,
      activeFieldCount: 0
    });
    expect(first.metrics.attempts).toBeGreaterThan(0);
    expect(first.species.reduce((sum, item) => sum + item.landed, 0)).toBe(first.metrics.landed);
  });

  it("binds run identity to the complete input content", () => {
    const options = { profileId: "w5-high" as const, durationMinutes: 60, seed: 20260723 };
    const original = cloneInput();
    const changed = cloneInput();
    changed.profiles[2].fields.successFightSeconds.value = 420;
    changed.profiles[2].fields.successFightSeconds.rawValue = 420;

    const first = runV3Simulation(options, original);
    const second = runV3Simulation(options, changed);

    expect(second.metrics.landed).not.toBe(first.metrics.landed);
    expect(second.inputFingerprint).not.toBe(first.inputFingerprint);
    expect(second.runId).not.toBe(first.runId);
  });

  it("keeps run identity stable when equivalent option keys use a different insertion order", () => {
    const ordered = {
      profileId: "w5-high" as const,
      durationMinutes: 60,
      seed: 20260723
    };
    const reordered = {
      seed: 20260723,
      durationMinutes: 60,
      profileId: "w5-high" as const
    };

    const first = runV3Simulation(ordered);
    const second = runV3Simulation(reordered);

    expect(second.metrics).toEqual(first.metrics);
    expect(second.options).toEqual(first.options);
    expect(second.inputFingerprint).toBe(first.inputFingerprint);
    expect(second.runId).toBe(first.runId);
  });

  it("rejects conflicted fields in profiles and basket entries before running", () => {
    const conflictedTime = cloneInput();
    conflictedTime.profiles[1].fields.successFightSeconds.valueState = "conflict";
    conflictedTime.profiles[1].fields.successFightSeconds.value = 420;
    expect(() =>
      runV3Simulation({ profileId: "w5-mid", durationMinutes: 60, seed: 7 }, conflictedTime)
    ).toThrow(/successFightSeconds.*conflict.*禁止参与/);

    const conflictedBasket = cloneInput();
    conflictedBasket.profiles[1].basket[0].weight.valueState = "conflict";
    expect(() =>
      runV3Simulation({ profileId: "w5-mid", durationMinutes: 60, seed: 7 }, conflictedBasket)
    ).toThrow(/basket\[0\]\.weight.*conflict.*禁止参与/);
  });

  it("rejects seed fallback, blocked inputs, and candidate fields presented as formal", () => {
    const seedFallback = cloneInput();
    seedFallback.source.inputClass = "seed-fallback";
    expect(() =>
      runV3Simulation({ profileId: "w5-mid", durationMinutes: 60, seed: 7 }, seedFallback)
    ).toThrow(/seed fallback/);

    const blocked = cloneInput();
    blocked.source.inputClass = "blocked";
    blocked.source.executionPolicy = "blocked";
    blocked.source.formalStatus = "blocked";
    expect(() =>
      runV3Simulation({ profileId: "w5-mid", durationMinutes: 60, seed: 7 }, blocked)
    ).toThrow(/blocked/);

    const falseFormal = cloneInput();
    falseFormal.source.inputClass = "formal-v3";
    falseFormal.source.executionPolicy = "formal";
    falseFormal.source.formalStatus = "validated";
    expect(() =>
      runV3Simulation({ profileId: "w5-mid", durationMinutes: 60, seed: 7 }, falseFormal)
    ).toThrow(/candidate_formula.*禁止参与formal仿真/);
  });

  it("rejects non-finite, fractional, and out-of-range run options", () => {
    const base = { profileId: "w5-mid" as const, durationMinutes: 60, seed: 7 };

    expect(() => runV3Simulation({ ...base, durationMinutes: Number.NaN })).toThrow(/仿真时长/);
    expect(() => runV3Simulation({ ...base, durationMinutes: Number.POSITIVE_INFINITY })).toThrow(/仿真时长/);
    expect(() => runV3Simulation({ ...base, durationMinutes: 1.5 })).toThrow(/仿真时长/);
    expect(() => runV3Simulation({ ...base, durationMinutes: 0 })).toThrow(/仿真时长/);
    expect(() => runV3Simulation({ ...base, seed: Number.NaN })).toThrow(/随机种子/);
    expect(() => runV3Simulation({ ...base, seed: -1 })).toThrow(/随机种子/);
    expect(() => runV3Simulation({ ...base, seed: 0x1_0000_0000 })).toThrow(/随机种子/);
  });

  it("accepts supported option boundaries and rejects invalid source numerics or zero-progress attempts", () => {
    expect(runV3Simulation({ profileId: "w5-low", durationMinutes: 1, seed: 0 }).metrics.attempts).toBeGreaterThan(0);
    expect(runV3Simulation({ profileId: "w5-low", durationMinutes: 1, seed: 0xffffffff }).metrics.attempts).toBeGreaterThan(0);

    const nonFiniteSource = cloneInput();
    nonFiniteSource.profiles[0].fields.waitSeconds.value = Number.NaN;
    expect(() =>
      runV3Simulation({ profileId: "w5-low", durationMinutes: 1, seed: 0 }, nonFiniteSource)
    ).toThrow(/waitSeconds.*不是有限数值/);

    const zeroProgress = cloneInput();
    zeroProgress.profiles[0].fields.castWasteSeconds.value = 0;
    zeroProgress.profiles[0].fields.waitSeconds.value = 0;
    zeroProgress.profiles[0].fields.strikeSeconds.value = 0;
    expect(() =>
      runV3Simulation({ profileId: "w5-low", durationMinutes: 1, seed: 0 }, zeroProgress)
    ).toThrow(/基础耗时必须大于 0/);

    const excessiveAttempts = cloneInput();
    excessiveAttempts.profiles[0].fields.castWasteSeconds.value = 0.000001;
    excessiveAttempts.profiles[0].fields.waitSeconds.value = 0;
    excessiveAttempts.profiles[0].fields.strikeSeconds.value = 0;
    expect(() =>
      runV3Simulation({ profileId: "w5-low", durationMinutes: 1440, seed: 0 }, excessiveAttempts)
    ).toThrow(/不得超过 1,000,000 次尝试/);

    const overflowingResult = cloneInput();
    overflowingResult.profiles[0].basket[0].singleFishValue.value = Number.MAX_VALUE;
    expect(() =>
      runV3Simulation({ profileId: "w5-low", durationMinutes: 1, seed: 0 }, overflowingResult)
    ).toThrow(/仿真结果 grossPerHour 不是有限数值/);
  });

  it.each([0, -1])("rejects actual consumption per hour of %d", (invalidConsumption) => {
    const nonPositiveConsumption = cloneInput();
    nonPositiveConsumption.profiles[0].fields.actualConsumptionPerHour.value = invalidConsumption;

    expect(() =>
      runV3Simulation({ profileId: "w5-low", durationMinutes: 1, seed: 0 }, nonPositiveConsumption)
    ).toThrow(/实际消费\/小时必须大于 0/);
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
