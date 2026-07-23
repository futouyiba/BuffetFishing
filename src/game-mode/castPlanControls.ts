import type { WaterLayer } from "../domain/types";

export type DepthBandId = "surface" | "mid" | "bottom";
export type CastControlMode = "auto" | "manual";

export interface DepthBand {
  id: DepthBandId;
  label: string;
  description: string;
}

export interface FrozenCastPlan {
  pointId: string;
  pointName: string;
  targetDepthBandId: DepthBandId;
  targetDepth: string;
  controlTechnique: string;
  routeId: string;
  path: "当前落点直线回收";
}

export interface ManualPresentationState {
  mode: CastControlMode;
  coverage: number;
  retrieveGear: number;
  reelActions: number;
  lastInput: "none" | "reel" | "gear";
}

export const DEPTH_BANDS: readonly DepthBand[] = [
  { id: "surface", label: "0.5–1.5 米", description: "表层与浅水搜索" },
  { id: "mid", label: "2–4 米", description: "中层稳定覆盖" },
  { id: "bottom", label: "4–7 米", description: "深层与近底试探" }
];

export function recommendedDepthBand(layer: WaterLayer): DepthBandId {
  if (layer === "surface") return "surface";
  if (layer === "bottom") return "bottom";
  return "mid";
}

export function freezeCastPlan(input: Omit<FrozenCastPlan, "path">): FrozenCastPlan {
  return Object.freeze({
    ...input,
    path: "当前落点直线回收" as const
  });
}

export function beginManualPresentation(coverage: number): ManualPresentationState {
  return {
    mode: "manual",
    coverage: clampCoverage(coverage),
    retrieveGear: 3,
    reelActions: 0,
    lastInput: "none"
  };
}

export function applyManualReel(state: ManualPresentationState): ManualPresentationState {
  return {
    ...state,
    mode: "manual",
    coverage: clampCoverage(state.coverage + 2 + state.retrieveGear * 2),
    reelActions: state.reelActions + 1,
    lastInput: "reel"
  };
}

export function adjustManualRetrieveGear(state: ManualPresentationState, deltaY: number): ManualPresentationState {
  const direction = deltaY < 0 ? 1 : deltaY > 0 ? -1 : 0;
  return {
    ...state,
    mode: "manual",
    retrieveGear: Math.min(5, Math.max(1, state.retrieveGear + direction)),
    lastInput: direction === 0 ? state.lastInput : "gear"
  };
}

export function restoreAutomatedPresentation(state: ManualPresentationState): ManualPresentationState {
  return {
    ...state,
    mode: "auto",
    lastInput: "none"
  };
}

export function isCastPlanNavigationLocked(key: string, isW5Candidate: boolean, castIsLive: boolean): boolean {
  if (!castIsLive) return false;
  if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(key)) return true;
  return isW5Candidate && key.toLowerCase() === "a";
}

function clampCoverage(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}
