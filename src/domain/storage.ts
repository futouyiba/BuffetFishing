import type { PlayerState } from "./types";

const STORAGE_KEY = "fg-fishing-v2-state";
let memoryState: PlayerState | null = null;

export interface SavedStateResult {
  state: PlayerState | null;
  mode: "localStorage" | "memory";
  warning?: string;
}

export function loadSavedState(): SavedStateResult {
  if (memoryState) {
    return { state: memoryState, mode: "memory" };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { state: null, mode: "localStorage" };
    }
    return { state: JSON.parse(raw) as PlayerState, mode: "localStorage" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "localStorage 不可用";
    return {
      state: memoryState,
      mode: "memory",
      warning: `存档读取已降级到内存：${message}`
    };
  }
}

export function saveState(state: PlayerState): SavedStateResult {
  memoryState = state;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { state, mode: "localStorage" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "localStorage 不可用";
    return {
      state,
      mode: "memory",
      warning: `存档写入已降级到内存：${message}`
    };
  }
}

export function clearSavedState(): SavedStateResult {
  memoryState = null;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    return { state: null, mode: "localStorage" };
  } catch (error) {
    const message = error instanceof Error ? error.message : "localStorage 不可用";
    return {
      state: null,
      mode: "memory",
      warning: `存档清理已降级到内存：${message}`
    };
  }
}
