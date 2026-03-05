// ── Intentional YouTube — Isolated Content Script (Entry Point) ──
// Runs in ISOLATED world at document_start on all youtube.com pages.
// Orchestrates: modal, homepage, sidebar, queue buttons, blocking, timer display.

// IMMEDIATELY hide body to prevent content flash (before any imports execute)
document.documentElement.classList.add("iy-body-hidden");

import { MSG, createMessage } from "@shared/messages";
import { detectPageType, getVideoIdFromUrl, CSS_PREFIX } from "@shared/constants";
import type { QueueItem } from "@shared/types";

import { ensureSessionIntent, getCurrentIntention, getWindowId } from "./modal";
import { replaceHomepage, updateHomeTimer, updateHomeQueue, cleanupHomepage } from "./homepage";
import { replaceSidebar, updateSidebarTimer, updateSidebarQueue, cleanupSidebar } from "./sidebar";
import { injectQueueButtons, refreshQueueButtonStates, cleanupSubscriptions } from "./subscriptions";
import { injectChannelPage, cleanupChannel } from "./channel";
import { injectIntentionBar, cleanupIntentionBar } from "./intentionBar";
import { showBlockPage, removeBlockPage } from "./blocker";
import { startPlaybackTracking, stopAllTracking } from "./tracker";

// ── State ──
let currentIntention: string | null = null;
let currentPageType: ReturnType<typeof detectPageType> = "other";
let dailyLimitReached = false;
let handlePageTimer: ReturnType<typeof setTimeout> | null = null;
let isHandlingPage = false;

// ── Initialization ──
async function init() {
  // Wait for the DOM to be at least interactive
  if (document.readyState === "loading") {
    await new Promise<void>((resolve) => {
      document.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
    });
  }

  // First: check if daily limit is already reached
  try {
    const timerRes = await chrome.runtime.sendMessage({
      action: MSG.GET_TIMER,
      payload: {},
    });
    if (timerRes?.data?.remainingMs <= 0) {
      dailyLimitReached = true;
    }
  } catch {
    // Background may not be ready
  }

  // Prompt for intention (blocks until user submits)
  let windowId = 0;
  try {
    windowId = await getWindowId();
    currentIntention = await ensureSessionIntent();
  } catch {
    // If session check fails, still unhide body
    document.documentElement.classList.remove(`${CSS_PREFIX}body-hidden`);
    currentIntention = "Unknown";
  }

  // Inject persistent intention banner below the YT header (if enabled in settings)
  try {
    const settingsRes = await chrome.runtime.sendMessage(createMessage(MSG.GET_SETTINGS, {}));
    const showBar = settingsRes?.data?.showIntentionBar ?? true;
    if (showBar) {
      injectIntentionBar(currentIntention!, windowId, (newText) => {
        currentIntention = newText;
      });
    } else {
      cleanupIntentionBar();
    }
  } catch {
    injectIntentionBar(currentIntention!, windowId, (newText) => {
      currentIntention = newText;
    });
  }

  // Now handle the current page
  await handlePage();
}

/**
 * Clean up all page-specific state before navigating.
 */
function cleanupCurrentPage() {
  stopAllTracking();
  removeBlockPage();
  cleanupHomepage();
  cleanupSidebar();
  cleanupSubscriptions();
  cleanupChannel();
}

/**
 * Debounced page handler — prevents duplicate calls from NAV_UPDATED + yt-navigate-finish
 * firing for the same SPA navigation.
 */
function scheduleHandlePage() {
  if (handlePageTimer) {
    clearTimeout(handlePageTimer);
  }
  handlePageTimer = setTimeout(() => {
    handlePageTimer = null;
    handlePage();
  }, 50);
}

async function handlePage() {
  // Prevent re-entrant calls
  if (isHandlingPage) return;
  isHandlingPage = true;

  try {
    const url = window.location.href;
    const newPageType = detectPageType(url);

    // Clean up previous page state if page type changed
    if (newPageType !== currentPageType) {
      cleanupCurrentPage();
    }
    currentPageType = newPageType;

    // If daily limit is reached, block everything except browsing
    if (dailyLimitReached && currentPageType === "watch") {
      showBlockPage("daily-limit");
      return;
    }

    switch (currentPageType) {
      case "home":
        await replaceHomepage(currentIntention || "");
        break;

      case "watch":
        await handleWatchPage(url);
        break;

      case "subscriptions":
      case "search":
        injectQueueButtons();
        break;

      case "channel":
        injectChannelPage();
        break;

      case "other":
        // No special handling for MVP
        break;
    }
  } finally {
    isHandlingPage = false;
  }
}

async function handleWatchPage(url: string) {
  const videoId = getVideoIdFromUrl(url);
  if (!videoId) return;

  // Check if video is in queue
  try {
    const response = await chrome.runtime.sendMessage({
      action: MSG.IS_VIDEO_QUEUED,
      payload: { videoId },
    });

    if (!response?.data) {
      // Not in queue — hard block
      showBlockPage("not-queued");
      return;
    }

    // Video is queued — allow it
    removeBlockPage();

    // Signal main-world to allow playback (clears autoplay-ended flag + resumes)
    document.dispatchEvent(new CustomEvent("iy-allow-play"));

    // Mark as watched
    await chrome.runtime.sendMessage({
      action: MSG.MARK_WATCHED,
      payload: { videoId },
    });

    // Replace sidebar with queue
    await replaceSidebar(currentIntention || "");

    // Start playback tracking for timer
    startPlaybackTracking();
  } catch {
    // If check fails, allow playback (fail open for now)
    removeBlockPage();
    document.dispatchEvent(new CustomEvent("iy-allow-play"));
    await replaceSidebar(currentIntention || "");
    startPlaybackTracking();
  }
}

// ── Listen for SPA navigation events from background ──
chrome.runtime.onMessage.addListener((message, _sender, _sendResponse) => {
  if (message.action === "NAV_UPDATED") {
    // YouTube SPA navigation — re-evaluate the page (debounced)
    scheduleHandlePage();
  }

  if (message.action === MSG.TIMER_EXPIRED) {
    dailyLimitReached = true;
    stopAllTracking();
    if (currentPageType === "watch") {
      showBlockPage("daily-limit");
    }
  }

  if (message.action === MSG.TIMER_TICK) {
    const { remaining } = message.payload;
    updateHomeTimer(remaining);
    updateSidebarTimer(remaining);
  }

  if (message.action === MSG.QUEUE_UPDATED) {
    const queue: QueueItem[] = message.payload.queue;
    updateHomeQueue(queue);
    updateSidebarQueue(queue);
    refreshQueueButtonStates(queue);
  }
});

// ── Also listen for YouTube's own navigation events (debounced) ──
document.addEventListener("yt-navigate-finish", () => {
  scheduleHandlePage();
});

// ── Start ──
init();
