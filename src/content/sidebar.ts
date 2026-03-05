// ── Intentional YouTube — Sidebar Replacement ──

import { MSG, createMessage } from "@shared/messages";
import { CSS_PREFIX, SELECTORS, getVideoIdFromUrl } from "@shared/constants";
import { formatTimeRemaining } from "../background/timer";
import type { QueueItem } from "@shared/types";

const SIDEBAR_ID = `${CSS_PREFIX}sidebar`;
let sidebarObserver: MutationObserver | null = null;

/**
 * Replace the YouTube watch page sidebar (recommendations) with our queue sidebar.
 */
export async function replaceSidebar(intention: string): Promise<void> {
  hideSidebarRecommendations();
  await renderSidebar(intention);
  observeSidebarRecommendations();
}

function hideSidebarRecommendations() {
  const recs = document.querySelectorAll(
    SELECTORS.SIDEBAR_RECOMMENDATIONS,
  );
  recs.forEach((el) => {
    (el as HTMLElement).style.setProperty("display", "none", "important");
  });

  // Also hide related videos and chat replay
  document
    .querySelectorAll(
      "#related, ytd-watch-next-secondary-results-renderer, #chat",
    )
    .forEach((el) => {
      (el as HTMLElement).style.setProperty("display", "none", "important");
    });
}

async function renderSidebar(intention: string) {
  document.getElementById(SIDEBAR_ID)?.remove();

  const [queueRes, timerRes] = await Promise.all([
    chrome.runtime.sendMessage(createMessage(MSG.GET_QUEUE, {})),
    chrome.runtime.sendMessage(createMessage(MSG.GET_TIMER, {})),
  ]);

  const queue: QueueItem[] = queueRes?.data ?? [];
  const remainingMs: number = timerRes?.data?.remainingMs ?? 0;
  const currentVideoId = getVideoIdFromUrl(window.location.href);

  const sidebar = document.createElement("div");
  sidebar.id = SIDEBAR_ID;
  sidebar.className = `${CSS_PREFIX}sidebar`;

  sidebar.innerHTML = `
    <div class="${CSS_PREFIX}sidebar-section">
      <div class="${CSS_PREFIX}sidebar-intention">
        <span class="${CSS_PREFIX}label">Session intention:</span>
        <span class="${CSS_PREFIX}intention-text">${escapeHtml(intention)}</span>
      </div>
    </div>

    <div class="${CSS_PREFIX}sidebar-section">
      <div class="${CSS_PREFIX}sidebar-timer">
        <span class="${CSS_PREFIX}label">Time remaining:</span>
        <span class="${CSS_PREFIX}timer-value" id="${CSS_PREFIX}sidebar-timer-value">
          ${formatTimeRemaining(remainingMs)}
        </span>
      </div>
    </div>

    <div class="${CSS_PREFIX}sidebar-section">
      <h3 class="${CSS_PREFIX}sidebar-queue-title">Watch Queue</h3>
      <div class="${CSS_PREFIX}sidebar-queue-list" id="${CSS_PREFIX}sidebar-queue-list">
        ${queue.map((item) => renderSidebarQueueItem(item, currentVideoId)).join("")}
        ${queue.length === 0 ? `<p class="${CSS_PREFIX}empty-sidebar-queue">Queue is empty</p>` : ""}
      </div>
    </div>
  `;

  // Insert into the secondary column
  const secondary =
    document.querySelector(SELECTORS.SECONDARY_CONTAINER) ||
    document.querySelector("#secondary-inner") ||
    document.querySelector("#secondary");

  if (secondary) {
    secondary.prepend(sidebar);
  }

  attachSidebarActions(sidebar);
}

function renderSidebarQueueItem(
  item: QueueItem,
  currentVideoId: string | null,
): string {
  const isCurrent = item.videoId === currentVideoId;
  const classes = [
    `${CSS_PREFIX}sidebar-queue-item`,
    isCurrent ? `${CSS_PREFIX}current` : "",
    item.watched ? `${CSS_PREFIX}watched` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `
    <div class="${classes}" data-video-id="${item.videoId}">
      <a href="/watch?v=${item.videoId}" class="${CSS_PREFIX}sidebar-item-link">
        <span class="${CSS_PREFIX}sidebar-item-status">
          ${isCurrent ? "▶" : item.watched ? "✓" : "○"}
        </span>
        <span class="${CSS_PREFIX}sidebar-item-title">${escapeHtml(item.title)}</span>
      </a>
      <button class="${CSS_PREFIX}sidebar-item-remove" data-remove-id="${item.videoId}"
              title="Remove">✕</button>
    </div>
  `;
}

function attachSidebarActions(container: HTMLElement) {
  container.addEventListener("click", async (e) => {
    const target = e.target as HTMLElement;
    const removeBtn = target.closest("[data-remove-id]");
    if (removeBtn) {
      e.preventDefault();
      e.stopPropagation();
      const videoId = removeBtn.getAttribute("data-remove-id")!;
      await chrome.runtime.sendMessage(
        createMessage(MSG.REMOVE_FROM_QUEUE, { videoId }),
      );
    }

    // When clicking a queue item link, signal the main-world script to allow play
    const link = target.closest(`.${CSS_PREFIX}sidebar-item-link`);
    if (link) {
      document.dispatchEvent(new CustomEvent("iy-allow-play"));
    }
  });
}

function observeSidebarRecommendations() {
  // Disconnect previous observer if any
  sidebarObserver?.disconnect();

  const observer = new MutationObserver(() => {
    hideSidebarRecommendations();
  });
  const target =
    document.querySelector(SELECTORS.SECONDARY_CONTAINER) || document.body;
  observer.observe(target, { childList: true, subtree: true });
  sidebarObserver = observer;
}

/**
 * Update sidebar timer display.
 */
export function updateSidebarTimer(remainingMs: number) {
  const el = document.getElementById(`${CSS_PREFIX}sidebar-timer-value`);
  if (el) {
    el.textContent = formatTimeRemaining(remainingMs);
  }
}

/**
 * Re-render the sidebar queue list.
 */
export function updateSidebarQueue(queue: QueueItem[]) {
  const list = document.getElementById(`${CSS_PREFIX}sidebar-queue-list`);
  if (!list) return;
  const currentVideoId = getVideoIdFromUrl(window.location.href);
  list.innerHTML =
    queue.length === 0
      ? `<p class="${CSS_PREFIX}empty-sidebar-queue">Queue is empty</p>`
      : queue.map((item) => renderSidebarQueueItem(item, currentVideoId)).join("");
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Clean up sidebar state (observers, DOM elements).
 * Called before SPA navigation to a different page type.
 */
export function cleanupSidebar(): void {
  sidebarObserver?.disconnect();
  sidebarObserver = null;
  document.getElementById(SIDEBAR_ID)?.remove();
}
