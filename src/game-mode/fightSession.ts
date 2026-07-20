import type { CaughtFish } from "../domain/types";
import type { FightOutcome } from "../fight-lab/types";

const PENDING_KEY = "fg-adventure-pending-fight";
const RESULT_KEY = "fg-adventure-fight-result";

export interface PendingFightSession {
  fish: CaughtFish;
  venue: number;
  pointName: string;
  createdAt: number;
}

export interface AdventureFightResult extends PendingFightSession {
  outcome: FightOutcome;
  resolvedAt: number;
}

export function savePendingFight(session: PendingFightSession): void {
  window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(session));
  window.sessionStorage.removeItem(RESULT_KEY);
}

export function loadPendingFight(): PendingFightSession | null {
  return readSession<PendingFightSession>(PENDING_KEY);
}

export function saveFightResult(session: PendingFightSession, outcome: FightOutcome): void {
  const result: AdventureFightResult = { ...session, outcome, resolvedAt: Date.now() };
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
