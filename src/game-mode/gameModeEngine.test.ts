import { describe, expect, it } from "vitest";
import { advanceDay, buyTackle, createInitialState, isSpotUnlocked, repairTackle } from "../domain/engine";
import { seedFishingData } from "../data/seedData";
import {
  activateVenuePlan,
  addActivity,
  buyEntryTicket,
  claimActivityMilestone,
  getVenuePlan,
  normalizeAdventureState,
  payVenueEntry,
  updateVenuePlan
} from "./gameModeEngine";

describe("adventure mode economy", () => {
  it("keeps venue tickets separate from per-cast gold costs", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const free = payVenueEntry(initial, 1);
    expect(free.paid).toBe(true);
    expect(free.state.tickets).toBe(initial.tickets);

    const paid = payVenueEntry(initial, 2);
    expect(paid.paid).toBe(true);
    expect(paid.state.tickets).toBe(initial.tickets - 1);
    expect(paid.state.gold).toBe(initial.gold);
  });

  it("uses daily activity as a bounded ticket and growth supplement", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const active = addActivity(initial, 20, "测试出钓");
    const claimed = claimActivityMilestone(active, 20);
    const duplicate = claimActivityMilestone(claimed, 20);
    expect(claimed.tickets).toBe(initial.tickets + 1);
    expect(duplicate.tickets).toBe(claimed.tickets);
  });

  it("allows a limited gold fallback for entry tickets", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const bought = buyEntryTicket(initial);
    expect(bought.tickets).toBe(initial.tickets + 1);
    expect(bought.gold).toBe(initial.gold - 120);
  });

  it("resets the bounded activity track when a new day begins", () => {
    const initial = { ...createInitialState(seedFishingData, () => 0), activityPoints: 72, activityClaims: [20, 50] };
    const next = advanceDay(seedFishingData, initial, () => 0);
    expect(next.activityPoints).toBe(0);
    expect(next.activityClaims).toEqual([]);
  });

  it("keeps the next venue locked until the previous exploration track is complete", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    expect(isSpotUnlocked(initial, 2)).toBe(false);
    const explored = { ...initial, progress: { ...initial.progress, 1: { hours: 20, claimedStage: 4 } } };
    expect(isSpotUnlocked(explored, 2)).toBe(true);
  });

  it("supports buying, equipping, damaging, and repairing a shop tackle set", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const target = seedFishingData.tackle_sets.find((item) => item.weight_segment === 1 && item.strategy === "稳健")!;
    const bought = buyTackle(seedFishingData, initial, target.id);
    expect(bought.ownedTackle[target.id]).toBeDefined();
    expect(bought.activeTackle).toBe(target.id);

    const damaged = {
      ...bought,
      ownedTackle: { ...bought.ownedTackle, [target.id]: { ...bought.ownedTackle[target.id], durability: 42 } }
    };
    const repaired = repairTackle(seedFishingData, damaged, target.id);
    expect(repaired.ownedTackle[target.id].durability).toBe(100);
    expect(repaired.gold).toBeLessThan(damaged.gold);
  });
});

describe("adventure venue context", () => {
  it("migrates legacy saves without treating the weight segment as permanent venue state", () => {
    const initial = createInitialState(seedFishingData, () => 0);
    const { activeVenueId: _activeVenueId, venuePlans: _venuePlans, ...legacy } = initial;
    const migrated = normalizeAdventureState(legacy as typeof initial);

    expect(migrated.activeVenueId).toBe(initial.activeSpot);
    expect(getVenuePlan(migrated, migrated.activeVenueId)).toMatchObject({
      venueId: migrated.activeVenueId,
      weightSegment: initial.activeSpot,
      pointId: "reeds"
    });
  });

  it("restores an independent point, map, strategy, and weight segment for each venue", () => {
    const initial = normalizeAdventureState(createInitialState(seedFishingData, () => 0));
    const venueOne = updateVenuePlan(initial, 1, {
      pointId: "ridge",
      mapMode: "substrate",
      strategy: "稳健",
      weightSegment: 1
    });
    const venueTwoSaved = updateVenuePlan(venueOne, 2, {
      pointId: "dropoff",
      mapMode: "temperature",
      strategy: "猛攻",
      weightSegment: 2
    });
    const venueTwo = activateVenuePlan(venueTwoSaved, 2, "阴");

    expect(venueTwo.activeVenueId).toBe(2);
    expect(venueTwo.activeSpot).toBe(2);
    expect(venueTwo.activeStrategy).toBe("猛攻");
    expect(getVenuePlan(venueTwo, 2)).toMatchObject({ pointId: "dropoff", mapMode: "temperature" });

    const restored = activateVenuePlan(venueTwo, 1, "晴");
    expect(restored.activeVenueId).toBe(1);
    expect(restored.activeSpot).toBe(1);
    expect(restored.activeStrategy).toBe("稳健");
    expect(getVenuePlan(restored, 1)).toMatchObject({ pointId: "ridge", mapMode: "substrate" });
  });
});
