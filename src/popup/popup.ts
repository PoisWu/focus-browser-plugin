// ── Intentional YouTube — Popup Script ──

import { MSG, createMessage } from "@shared/messages";
import { formatTimeRemaining } from "../background/timer";
import type { QueueItem } from "@shared/types";

// ── Elements ──
const sessionIntention = document.getElementById("session-intention")!;
const timerRemaining = document.getElementById("timer-remaining")!;
const timerLimit = document.getElementById("timer-limit")!;
const timerBarFill = document.getElementById("timer-bar-fill")!;
const queueSummary = document.getElementById("queue-summary")!;

// ── Load data on popup open ──
async function loadData() {
  try {
    // Get current tab's window ID for session lookup
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const windowId = tab?.windowId ?? 0;

    const [sessionRes, timerRes, queueRes] = await Promise.all([
      chrome.runtime.sendMessage(createMessage(MSG.GET_SESSION, { windowId })),
      chrome.runtime.sendMessage(createMessage(MSG.GET_TIMER, {})),
      chrome.runtime.sendMessage(createMessage(MSG.GET_QUEUE, {})),
    ]);

    // Session
    if (sessionRes?.data) {
      const session = sessionRes.data as { intention: string };
      sessionIntention.textContent = session.intention;
    } else {
      sessionIntention.textContent = "No active session";
    }

    // Timer
    if (timerRes?.data) {
      const { remainingMs, limitMs, usedTodayMs } = timerRes.data as {
        remainingMs: number;
        limitMs: number;
        usedTodayMs: number;
      };
      timerRemaining.textContent = formatTimeRemaining(remainingMs);
      timerLimit.textContent = `/ ${formatTimeRemaining(limitMs)}`;
      const pct = limitMs > 0 ? ((limitMs - usedTodayMs) / limitMs) * 100 : 100;
      timerBarFill.style.width = `${Math.max(0, pct)}%`;
      if (pct < 20) {
        timerBarFill.classList.add("warning");
      }
    }

    // Queue
    if (queueRes?.data) {
      const queue = queueRes.data as QueueItem[];
      const watched = queue.filter((q) => q.watched).length;
      queueSummary.textContent = `${queue.length} videos queued, ${watched} watched`;
    }
  } catch (err) {
    console.error("[IY Popup] Failed to load data:", err);
  }
}

// ── Dashboard link ──
document.getElementById("open-dashboard")!.addEventListener("click", (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: chrome.runtime.getURL("src/dashboard/dashboard.html") });
});

// ── Options link ──
document.getElementById("open-options")!.addEventListener("click", (e) => {
  e.preventDefault();
  chrome.runtime.openOptionsPage();
});

// ── Debug Mode ──
const debugToggle = document.getElementById("debug-toggle")!;
const debugPanel = document.getElementById("debug-panel")!;
let debugClickCount = 0;
let debugClickTimer: ReturnType<typeof setTimeout> | null = null;

// Triple-click to reveal debug panel
debugToggle.addEventListener("click", () => {
  debugClickCount++;
  if (debugClickTimer) clearTimeout(debugClickTimer);
  debugClickTimer = setTimeout(() => {
    debugClickCount = 0;
  }, 500);

  if (debugClickCount >= 3) {
    debugPanel.style.display =
      debugPanel.style.display === "none" ? "flex" : "none";
    debugClickCount = 0;
  }
});

// Debug: Reset Timer
document.getElementById("debug-reset-timer")!.addEventListener("click", async () => {
  await chrome.runtime.sendMessage(createMessage(MSG.RESET_TIMER, {}));
  loadData();
});

// Debug: Clear Queue
document.getElementById("debug-clear-queue")!.addEventListener("click", async () => {
  await chrome.runtime.sendMessage(createMessage(MSG.CLEAR_QUEUE, {}));
  loadData();
});

// Debug: Expire Session
document.getElementById("debug-expire-session")!.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const windowId = tab?.windowId ?? 0;
  await chrome.runtime.sendMessage(
    createMessage(MSG.CLEAR_SESSION, { windowId }),
  );
  loadData();
});

// Debug: Set Timer to 29m50s (10 seconds remaining)
document.getElementById("debug-set-timer-low")!.addEventListener("click", async () => {
  // Get current settings
  const settingsRes = await chrome.runtime.sendMessage(
    createMessage(MSG.GET_SETTINGS, {}),
  );
  const limitMs = ((settingsRes?.data as { dailyLimitMinutes: number })?.dailyLimitMinutes ?? 30) * 60 * 1000;
  // Set used time to limit - 10 seconds
  const timerRes = await chrome.runtime.sendMessage(
    createMessage(MSG.RESET_TIMER, {}),
  );
  // Now report a big chunk of playtime
  const bigDelta = limitMs - 10000; // 10 seconds remaining
  await chrome.runtime.sendMessage(
    createMessage(MSG.REPORT_PLAYTIME, { deltaMs: bigDelta }),
  );
  loadData();
});

// ── Init ──
loadData();
