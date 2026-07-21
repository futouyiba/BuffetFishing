import type { CaughtFish, V7FormalSessionConfigSnapshot, VenueRouteId, W5LureId } from "../domain/types";
import type { FightFailureCause, FightOutcome, FightPrimaryRisk, FightRiskProfile } from "../fight-lab/types";
import type { V7RuntimeView } from "../domain/v7RuntimeView";

const PENDING_KEY = "fg-adventure-pending-fight";
const RESULT_KEY = "fg-adventure-fight-result";

export interface PendingFightSession {
  fish: CaughtFish;
  sessionId?: string;
  sessionStartedAt?: string;
  runtimeConfigSnapshot?: V7FormalSessionConfigSnapshot;
  runtimeView?: V7RuntimeView;
  venue: number;
  venueName?: string;
  pointName: string;
  pointId?: string;
  routeId?: VenueRouteId;
  routeLabel?: string;
  lureId?: W5LureId;
  ecologyRevision?: string;
  ecologyPhase?: string;
  tackleId?: string;
  riskProfile?: FightRiskProfile;
  strikeQuality?: "shallow" | "normal" | "firm";
  strikeTimingMs?: number;
  createdAt: number;
}

export interface FightResultSummary {
  elapsedSeconds: number;
  primaryRisk: FightPrimaryRisk;
  remainingFishStaminaPercent: number;
  frictionWearPercent: number;
  structureEscapes?: number;
  nearshoreTurnTriggered?: boolean;
  nearshoreResponseSeconds?: number;
  nearshoreSlackPeakPercent?: number;
}

export interface AdventureFightResult extends PendingFightSession {
  outcome: FightOutcome;
  primaryCause?: FightFailureCause;
  summary?: FightResultSummary;
  resolvedAt: number;
}

export function savePendingFight(session: PendingFightSession): void {
  window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(session));
  window.sessionStorage.removeItem(RESULT_KEY);
}

export function loadPendingFight(): PendingFightSession | null {
  return readSession<PendingFightSession>(PENDING_KEY);
}

export function saveFightResult(
  session: PendingFightSession,
  outcome: FightOutcome,
  primaryCause?: FightFailureCause,
  summary?: FightResultSummary
): void {
  const result: AdventureFightResult = { ...session, outcome, primaryCause, summary, resolvedAt: Date.now() };
  window.sessionStorage.setItem(RESULT_KEY, JSON.stringify(result));
}

export function consumeFightResult(): AdventureFightResult | null {
  const result = readSession<AdventureFightResult>(RESULT_KEY);
  if (result) {
    window.sessionStorage.removeItem(RESULT_KEY);
    window.sessionStorage.removeItem(PENDING_KEY);
  }
  return result;
}

function readSession<T>(key: string): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
