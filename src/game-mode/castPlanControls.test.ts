import { describe, expect, it } from "vitest";
import {
  adjustManualRetrieveGear,
  applyManualReel,
  beginManualPresentation,
  DEPTH_BANDS,
  freezeCastPlan,
  isCastPlanNavigationLocked,
  recommendedDepthBand,
  restoreAutomatedPresentation
} from "./castPlanControls";

describe("cast plan interaction contract", () => {
  it("offers explicit depth bands instead of treating the hotspot recommendation as a control", () => {
    expect(DEPTH_BANDS.map((band) => band.id)).toEqual(["surface", "mid", "bottom"]);
    expect(recommendedDepthBand("surface")).toBe("surface");
    expect(recommendedDepthBand("mid")).toBe("mid");
    expect(recommendedDepthBand("bottom")).toBe("bottom");
  });

  it("freezes the selected depth and presentation fields for the cast", () => {
    const frozen = freezeCastPlan({
      pointId: "windward-inlet",
      pointName: "迎风浅滩",
      targetDepthBandId: "bottom",
      targetDepth: "4–7 米",
      controlTechnique: "三小一大",
      routeId: "open-lure"
    });

    expect(frozen).toEqual({
      pointId: "windward-inlet",
      pointName: "迎风浅滩",
      targetDepthBandId: "bottom",
      targetDepth: "4–7 米",
      controlTechnique: "三小一大",
      routeId: "open-lure",
      path: "当前落点直线回收"
    });
    expect(Object.isFrozen(frozen)).toBe(true);
  });

  it("turns left-button reeling and wheel input into visible manual state without resetting coverage", () => {
    const takenOver = beginManualPresentation(46);
    const reeled = applyManualReel(takenOver);
    const gearedUp = adjustManualRetrieveGear(reeled, -100);
    const gearedDown = adjustManualRetrieveGear(gearedUp, 100);

    expect(reeled).toMatchObject({ coverage: 54, retrieveGear: 3, reelActions: 1, lastInput: "reel" });
    expect(gearedUp).toMatchObject({ coverage: 54, retrieveGear: 4, lastInput: "gear" });
    expect(gearedDown.retrieveGear).toBe(3);
  });

  it("restores automation from the manual runtime state rather than creating a new plan", () => {
    const manual = applyManualReel(beginManualPresentation(74));
    const restored = restoreAutomatedPresentation(manual);

    expect(restored.mode).toBe("auto");
    expect(restored.coverage).toBe(manual.coverage);
    expect(restored.retrieveGear).toBe(manual.retrieveGear);
    expect(restored.reelActions).toBe(manual.reelActions);
  });

  it("locks hotspot and W5 route keyboard navigation while a frozen cast is live", () => {
    for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
      expect(isCastPlanNavigationLocked(key, false, true)).toBe(true);
    }
    expect(isCastPlanNavigationLocked("a", true, true)).toBe(true);
    expect(isCastPlanNavigationLocked("A", true, true)).toBe(true);
    expect(isCastPlanNavigationLocked("a", false, true)).toBe(false);
    expect(isCastPlanNavigationLocked("Enter", true, true)).toBe(false);
    expect(isCastPlanNavigationLocked("ArrowRight", true, false)).toBe(false);
  });
});
