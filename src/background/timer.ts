// ── Intentional YouTube — Timer Logic ──
// Pure business logic for the daily playback timer.
// No chrome.* API calls here — those are in storage.ts and index.ts.

import { DEFAULTS } from "@shared/constants";
import type { TimerState } from "@shared/types";

/**
 * Get the "logical date" string for a given timestamp, based on the reset hour.
 * E.g., if resetHour = 6, then 2026-03-05 05:59 still counts as "2026-03-04".
 */
export function getLogicalDate(
  timestampMs: number,
  resetHour: number = DEFAULTS.RESET_HOUR,
): string {
  const d = new Date(timestampMs);
  // Subtract resetHour hours to get the logical date
  const adjusted = new Date(d.getTime() - resetHour * 60 * 60 * 1000);
  return adjusted.toISOString().slice(0, 10); // "YYYY-MM-DD"
}

/**
 * Check if the timer should be reset (new logical day).
 */
export function shouldResetTimer(
  timer: TimerState,
  nowMs: number = Date.now(),
  resetHour: number = DEFAULTS.RESET_HOUR,
): boolean {
  const currentDate = getLogicalDate(nowMs, resetHour);
  return timer.lastResetDate !== currentDate;
}

/**
 * Create a fresh timer state for a new day.
 */
export function createFreshTimer(
  limitMs: number = DEFAULTS.DAILY_LIMIT_MINUTES * 60 * 1000,
  nowMs: number = Date.now(),
  resetHour: number = DEFAULTS.RESET_HOUR,
): TimerState {
  return {
    usedTodayMs: 0,
    limitMs,
    lastResetDate: getLogicalDate(nowMs, resetHour),
  };
}

/**
 * Accumulate playtime and return updated state + whether the limit was exceeded.
 */
export function accumulatePlaytime(
  timer: TimerState,
  deltaMs: number,
): { timer: TimerState; exceeded: boolean } {
  const newUsed = timer.usedTodayMs + deltaMs;
  const exceeded = newUsed >= timer.limitMs;
  return {
    timer: {
      ...timer,
      usedTodayMs: Math.min(newUsed, timer.limitMs),
    },
    exceeded,
  };
}

/**
 * Get remaining time in ms.
 */
export function getRemainingMs(timer: TimerState): number {
  return Math.max(0, timer.limitMs - timer.usedTodayMs);
}

/**
 * Format milliseconds as "MM:SS" for display.
 */
export function formatTimeRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}
