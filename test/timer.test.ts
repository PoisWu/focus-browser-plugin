// ── Intentional YouTube — Timer Unit Tests ──

import { describe, it, expect } from "vitest";
import {
  getLogicalDate,
  shouldResetTimer,
  createFreshTimer,
  accumulatePlaytime,
  getRemainingMs,
  formatTimeRemaining,
} from "../src/background/timer";
import type { TimerState } from "../src/shared/types";

describe("getLogicalDate", () => {
  it("returns same date when hour is past reset hour", () => {
    // 2026-03-05 10:00 UTC, reset at 6
    const ts = new Date("2026-03-05T10:00:00Z").getTime();
    expect(getLogicalDate(ts, 6)).toBe("2026-03-05");
  });

  it("returns previous date when hour is before reset hour", () => {
    // 2026-03-05 04:00 UTC, reset at 6
    const ts = new Date("2026-03-05T04:00:00Z").getTime();
    expect(getLogicalDate(ts, 6)).toBe("2026-03-04");
  });

  it("returns same date when hour equals reset hour", () => {
    // 2026-03-05 06:00 UTC, reset at 6
    const ts = new Date("2026-03-05T06:00:00Z").getTime();
    expect(getLogicalDate(ts, 6)).toBe("2026-03-05");
  });

  it("handles midnight reset hour (reset at 0)", () => {
    const ts = new Date("2026-03-05T15:00:00Z").getTime();
    expect(getLogicalDate(ts, 0)).toBe("2026-03-05");
  });
});

describe("shouldResetTimer", () => {
  it("returns false if same logical date", () => {
    const timer: TimerState = {
      usedTodayMs: 5000,
      limitMs: 1800000,
      lastResetDate: "2026-03-05",
    };
    const now = new Date("2026-03-05T14:00:00Z").getTime();
    expect(shouldResetTimer(timer, now, 6)).toBe(false);
  });

  it("returns true if new logical date", () => {
    const timer: TimerState = {
      usedTodayMs: 5000,
      limitMs: 1800000,
      lastResetDate: "2026-03-04",
    };
    const now = new Date("2026-03-05T14:00:00Z").getTime();
    expect(shouldResetTimer(timer, now, 6)).toBe(true);
  });

  it("returns false if before reset hour on same calendar day", () => {
    const timer: TimerState = {
      usedTodayMs: 5000,
      limitMs: 1800000,
      lastResetDate: "2026-03-04",
    };
    // 2026-03-05 05:00 — logically still March 4 (reset at 6)
    const now = new Date("2026-03-05T05:00:00Z").getTime();
    expect(shouldResetTimer(timer, now, 6)).toBe(false);
  });
});

describe("createFreshTimer", () => {
  it("creates a fresh timer with correct defaults", () => {
    const now = new Date("2026-03-05T10:00:00Z").getTime();
    const timer = createFreshTimer(1800000, now, 6);
    expect(timer.usedTodayMs).toBe(0);
    expect(timer.limitMs).toBe(1800000);
    expect(timer.lastResetDate).toBe("2026-03-05");
  });
});

describe("accumulatePlaytime", () => {
  const baseTimer: TimerState = {
    usedTodayMs: 0,
    limitMs: 1800000, // 30 minutes
    lastResetDate: "2026-03-05",
  };

  it("accumulates time correctly", () => {
    const { timer, exceeded } = accumulatePlaytime(baseTimer, 5000);
    expect(timer.usedTodayMs).toBe(5000);
    expect(exceeded).toBe(false);
  });

  it("caps at the limit and flags exceeded", () => {
    const { timer, exceeded } = accumulatePlaytime(baseTimer, 2000000);
    expect(timer.usedTodayMs).toBe(1800000);
    expect(exceeded).toBe(true);
  });

  it("detects exact limit", () => {
    const { timer, exceeded } = accumulatePlaytime(baseTimer, 1800000);
    expect(timer.usedTodayMs).toBe(1800000);
    expect(exceeded).toBe(true);
  });

  it("accumulates incrementally", () => {
    let current = baseTimer;
    for (let i = 0; i < 100; i++) {
      const { timer } = accumulatePlaytime(current, 1000);
      current = timer;
    }
    expect(current.usedTodayMs).toBe(100000);
  });
});

describe("getRemainingMs", () => {
  it("returns correct remaining time", () => {
    const timer: TimerState = {
      usedTodayMs: 600000, // 10 minutes
      limitMs: 1800000,    // 30 minutes
      lastResetDate: "2026-03-05",
    };
    expect(getRemainingMs(timer)).toBe(1200000); // 20 minutes
  });

  it("returns 0 when limit exceeded", () => {
    const timer: TimerState = {
      usedTodayMs: 2000000,
      limitMs: 1800000,
      lastResetDate: "2026-03-05",
    };
    expect(getRemainingMs(timer)).toBe(0);
  });
});

describe("formatTimeRemaining", () => {
  it("formats 30 minutes correctly", () => {
    expect(formatTimeRemaining(1800000)).toBe("30:00");
  });

  it("formats under a minute correctly", () => {
    expect(formatTimeRemaining(45000)).toBe("00:45");
  });

  it("formats zero correctly", () => {
    expect(formatTimeRemaining(0)).toBe("00:00");
  });

  it("handles negative values gracefully", () => {
    expect(formatTimeRemaining(-5000)).toBe("00:00");
  });

  it("formats hours correctly", () => {
    expect(formatTimeRemaining(3661000)).toBe("61:01");
  });
});
