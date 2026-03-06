// ── Intentional YouTube — Background Service Worker ──
// Central hub for message handling, timer management, and tab tracking.

import { MSG, type ExtMessage, type MessageResponse } from "@shared/messages";
import type { QueueItem } from "@shared/types";
import {
  loadQueue,
  saveQueue,
  loadTimer,
  saveTimer,
  loadSettings,
  saveSettings,
  getSession,
  setSession,
  clearSession,
} from "./storage";
import {
  shouldResetTimer,
  accumulatePlaytime,
  getRemainingMs,
  createFreshTimer,
} from "./timer";
import {
  addToQueue,
  removeFromQueue,
  markWatched,
  isQueued,
} from "./queue";

// ── Debounced timer persistence ──
let timerDirty = false;
let timerCache: Awaited<ReturnType<typeof loadTimer>> | null = null;

async function getTimer() {
  if (!timerCache) {
    timerCache = await loadTimer();
  }
  const settings = await loadSettings();
  // Check if we need to reset for a new day
  if (shouldResetTimer(timerCache, Date.now(), settings.resetHour)) {
    timerCache = createFreshTimer(
      settings.dailyLimitMinutes * 60 * 1000,
      Date.now(),
      settings.resetHour,
    );
    await saveTimer(timerCache);
  }
  return timerCache;
}

async function persistTimerIfDirty() {
  if (timerDirty && timerCache) {
    await saveTimer(timerCache);
    timerDirty = false;
  }
}

// Use chrome.alarms for reliable MV3 periodic persistence
// (setInterval is unreliable in service workers that can be suspended)
chrome.alarms.create("iy-persist-timer", { periodInMinutes: 1 / 12 }); // every 5 seconds
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "iy-persist-timer") {
    persistTimerIfDirty();
  }
});

// ── Broadcast to all YouTube tabs ──
async function broadcastToYouTubeTabs(message: unknown) {
  const tabs = await chrome.tabs.query({ url: "*://*.youtube.com/*" });
  for (const tab of tabs) {
    if (tab.id) {
      try {
        await chrome.tabs.sendMessage(tab.id, message);
      } catch {
        // Tab may not have content script ready
      }
    }
  }
}

// ── Message handler ──
chrome.runtime.onMessage.addListener(
  (
    message: ExtMessage,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: MessageResponse) => void,
  ) => {
    handleMessage(message, sender).then(sendResponse).catch((err) => {
      sendResponse({ success: false, error: String(err) });
    });
    return true; // Keep channel open for async response
  },
);

async function handleMessage(
  message: ExtMessage,
  sender: chrome.runtime.MessageSender,
): Promise<MessageResponse> {
  const { action, payload } = message;

  switch (action) {
    // ── Utility ──
    case "GET_WINDOW_ID" as any: {
      // Return the sender tab's windowId
      const windowId = sender.tab?.windowId ?? 0;
      return { success: true, data: windowId };
    }

    case "PING" as any: {
      return { success: true, data: "pong" };
    }

    // ── Session ──
    case MSG.GET_SESSION: {
      const p = payload as { windowId: number };
      const session = await getSession(p.windowId);
      return { success: true, data: session };
    }

    case MSG.SET_SESSION: {
      const p = payload as { intention: string; windowId: number };
      const session = await setSession(p.windowId, p.intention);
      return { success: true, data: session };
    }

    case MSG.CLEAR_SESSION: {
      const p = payload as { windowId: number };
      await clearSession(p.windowId);
      return { success: true };
    }

    // ── Queue ──
    case MSG.GET_QUEUE: {
      const queue = await loadQueue();
      return { success: true, data: queue };
    }

    case MSG.ADD_TO_QUEUE: {
      const p = payload as { item: QueueItem };
      let queue = await loadQueue();
      queue = addToQueue(queue, p.item);
      await saveQueue(queue);
      await broadcastToYouTubeTabs({
        action: MSG.QUEUE_UPDATED,
        payload: { queue },
      });
      return { success: true, data: queue };
    }

    case MSG.REMOVE_FROM_QUEUE: {
      const p = payload as { videoId: string };
      let queue = await loadQueue();
      queue = removeFromQueue(queue, p.videoId);
      await saveQueue(queue);
      await broadcastToYouTubeTabs({
        action: MSG.QUEUE_UPDATED,
        payload: { queue },
      });
      return { success: true, data: queue };
    }

    case MSG.MARK_WATCHED: {
      const p = payload as { videoId: string };
      let queue = await loadQueue();
      queue = markWatched(queue, p.videoId);
      await saveQueue(queue);
      await broadcastToYouTubeTabs({
        action: MSG.QUEUE_UPDATED,
        payload: { queue },
      });
      return { success: true, data: queue };
    }

    case MSG.IS_VIDEO_QUEUED: {
      const p = payload as { videoId: string };
      const queue = await loadQueue();
      return { success: true, data: isQueued(queue, p.videoId) };
    }

    case MSG.CLEAR_QUEUE: {
      await saveQueue([]);
      await broadcastToYouTubeTabs({
        action: MSG.QUEUE_UPDATED,
        payload: { queue: [] },
      });
      return { success: true };
    }

    // ── Timer ──
    case MSG.GET_TIMER: {
      const timer = await getTimer();
      return {
        success: true,
        data: {
          ...timer,
          remainingMs: getRemainingMs(timer),
        },
      };
    }

    case MSG.REPORT_PLAYTIME: {
      const p = payload as { deltaMs: number };
      const timer = await getTimer();
      const { timer: updated, exceeded } = accumulatePlaytime(
        timer,
        p.deltaMs,
      );
      timerCache = updated;
      timerDirty = true;

      if (exceeded) {
        await saveTimer(updated); // Persist immediately on expiry
        await broadcastToYouTubeTabs({
          action: MSG.TIMER_EXPIRED,
          payload: {},
        });
      }

      // Send timer tick to all tabs
      await broadcastToYouTubeTabs({
        action: MSG.TIMER_TICK,
        payload: {
          remaining: getRemainingMs(updated),
          usedMs: updated.usedTodayMs,
          limitMs: updated.limitMs,
        },
      });

      return { success: true, data: { exceeded } };
    }

    case MSG.RESET_TIMER: {
      // Debug only — reset timer to fresh state
      const settings = await loadSettings();
      timerCache = createFreshTimer(
        settings.dailyLimitMinutes * 60 * 1000,
        Date.now(),
        settings.resetHour,
      );
      await saveTimer(timerCache);
      timerDirty = false;
      return { success: true };
    }

    // ── Settings ──
    case MSG.GET_SETTINGS: {
      const settings = await loadSettings();
      return { success: true, data: settings };
    }

    case MSG.SET_SETTINGS: {
      const partial = payload as Partial<{
        dailyLimitMinutes: number;
        resetHour: number;
      }>;
      const current = await loadSettings();
      const updated = { ...current, ...partial };
      await saveSettings(updated);

      // Update timer limit if changed
      if (partial.dailyLimitMinutes !== undefined && timerCache) {
        timerCache.limitMs = updated.dailyLimitMinutes * 60 * 1000;
        await saveTimer(timerCache);
      }

      return { success: true, data: updated };
    }

    default:
      return { success: false, error: `Unknown action: ${action}` };
  }
}

// ── Tab tracking — clean up sessions when windows close ──
chrome.windows.onRemoved.addListener(async (windowId) => {
  await clearSession(windowId);
});

// ── Web navigation — detect YouTube SPA navigations ──
chrome.webNavigation.onHistoryStateUpdated.addListener(
  (details) => {
    if (details.frameId === 0) {
      // Notify the content script about the navigation
      chrome.tabs.sendMessage(details.tabId, {
        action: "NAV_UPDATED",
        payload: { url: details.url },
      }).catch(() => {
        // Content script not ready
      });
    }
  },
  { url: [{ hostSuffix: "youtube.com" }] },
);

console.log("[Intentional YouTube] Background service worker started.");
