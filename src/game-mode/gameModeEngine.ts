import { addLog } from "../domain/engine";
import { normalizeCaughtFishQuality } from "../domain/fishQuality";
import type { PlayerState, VenuePlan, WeatherType } from "../domain/types";

export const ACTIVITY_MILESTONES = [
  { points: 20, label: "晨钓补给", reward: "门票 +1" },
  { points: 50, label: "协会津贴", reward: "金币 +180" },
  { points: 80, label: "全天勋章", reward: "钻石 +1" }
] as const;

export function normalizeAdventureState(state: PlayerState): PlayerState {
  const legacyState = state as PlayerState & {
    activeVenueId?: number;
    venuePlans?: Record<number, VenuePlan>;
  };
  const activeVenueId = positiveInteger(legacyState.activeVenueId) ?? positiveInteger(state.activeSpot) ?? 1;
  const venuePlans = { ...(legacyState.venuePlans ?? {}) };
  venuePlans[activeVenueId] = normalizeVenuePlan(
    venuePlans[activeVenueId],
    activeVenueId,
    state.activeSpot,
    state.activeStrategy,
    state.currentDay
  );
  return {
    ...state,
    tickets: state.tickets ?? 3,
    activityPoints: state.activityPoints ?? 0,
    activityClaims: state.activityClaims ?? [],
    creel: (state.creel ?? []).map(normalizeCaughtFishQuality),
    activeVenueId,
    venuePlans
  };
}

export function getVenuePlan(state: PlayerState, venueId: number): VenuePlan {
  return normalizeVenuePlan(
    state.venuePlans?.[venueId],
    venueId,
    state.activeSpot,
    state.activeStrategy,
    state.currentDay
  );
}

export function updateVenuePlan(
  state: PlayerState,
  venueId: number,
  patch: Partial<Omit<VenuePlan, "venueId">>
): PlayerState {
  const current = getVenuePlan(state, venueId);
  const next: VenuePlan = {
    ...current,
    ...patch,
    overlays: patch.overlays ? { ...current.overlays, ...patch.overlays } : current.overlays,
    venueId,
    updatedAtDay: state.currentDay
  };
  const isActive = state.activeVenueId === venueId;
  return {
    ...state,
    activeSpot: isActive ? next.weightSegment : state.activeSpot,
    activeStrategy: isActive ? next.strategy : state.activeStrategy,
    venuePlans: { ...state.venuePlans, [venueId]: next }
  };
}

export function activateVenuePlan(state: PlayerState, venueId: number, weather: WeatherType): PlayerState {
  const plan = getVenuePlan(state, venueId);
  return {
    ...state,
    activeVenueId: venueId,
    activeSpot: plan.weightSegment,
    activeStrategy: plan.strategy,
    currentWeather: weather,
    venuePlans: { ...state.venuePlans, [venueId]: plan }
  };
}

function normalizeVenuePlan(
  plan: VenuePlan | undefined,
  venueId: number,
  fallbackWeightSegment: number,
  fallbackStrategy: PlayerState["activeStrategy"],
  currentDay: number
): VenuePlan {
  return {
    venueId,
    weightSegment: positiveInteger(plan?.weightSegment) ?? positiveInteger(fallbackWeightSegment) ?? 1,
    pointId: plan?.pointId || "reeds",
    mapMode: plan?.mapMode ?? "terrain",
    overlays: {
      cover: plan?.overlays?.cover ?? true,
      points: plan?.overlays?.points ?? false,
      hotspots: plan?.overlays?.hotspots ?? false
    },
    strategy: plan?.strategy ?? fallbackStrategy,
    updatedAtDay: positiveInteger(plan?.updatedAtDay) ?? currentDay
  };
}

function positiveInteger(value: number | undefined): number | undefined {
  return Number.isInteger(value) && (value ?? 0) > 0 ? value : undefined;
}

export function addActivity(state: PlayerState, points: number, reason: string): PlayerState {
  const nextPoints = Math.min(100, state.activityPoints + Math.max(0, points));
  if (nextPoints === state.activityPoints) return state;
  return addLog({ ...state, activityPoints: nextPoints }, `${reason}，今日活跃 +${points}。`, "progress");
}

export function claimActivityMilestone(state: PlayerState, points: number): PlayerState {
  if (state.activityPoints < points || state.activityClaims.includes(points)) return state;
  let next: PlayerState = { ...state, activityClaims: [...state.activityClaims, points] };
  if (points === 20) next = { ...next, tickets: next.tickets + 1 };
  else if (points === 50) next = { ...next, gold: next.gold + 180 };
  else if (points === 80) next = { ...next, diamonds: next.diamonds + 1 };
  const milestone = ACTIVITY_MILESTONES.find((item) => item.points === points);
  return addLog(next, `领取活跃里程碑「${milestone?.label ?? points}」：${milestone?.reward ?? "奖励"}。`, "economy");
}

export function buyEntryTicket(state: PlayerState): PlayerState {
  const price = 120;
  if (state.gold < price) return addLog(state, "金币不足，无法购买门票。", "warning");
  return addLog({ ...state, gold: state.gold - price, tickets: state.tickets + 1 }, `购买 1 张普通门票，花费 ${price} 金币。`, "economy");
}

export function payVenueEntry(state: PlayerState, venueId: number, venueName = `钓场 ${venueId}`): { state: PlayerState; paid: boolean } {
  if (venueId <= 1) return { state, paid: true };
  if (state.tickets <= 0) return { state: addLog(state, `${venueName}需要 1 张普通门票。`, "warning"), paid: false };
  return {
    state: addLog({ ...state, tickets: state.tickets - 1 }, `使用 1 张门票进入${venueName}。`, "economy"),
    paid: true
  };
}
