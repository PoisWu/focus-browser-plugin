// ── Intentional YouTube — Homepage Replacement ──

import { MSG, createMessage } from "@shared/messages";
import { CSS_PREFIX, SELECTORS } from "@shared/constants";
import { formatTimeRemaining } from "../background/timer";
import type { QueueItem } from "@shared/types";

const PANEL_ID = `${CSS_PREFIX}home-panel`;
let homeFeedObserver: MutationObserver | null = null;

/**
 * Replace the YouTube homepage feed with our custom panel.
 */
export async function replaceHomepage(intention: string): Promise<void> {
  // Hide the algorithmic feed
  hideHomeFeed();

  // Create or update our custom panel
  await renderHomePanel(intention);

  // Watch for YouTube re-rendering the feed
  observeHomeFeed();
}

function hideHomeFeed() {
  const selectors = [
    SELECTORS.HOME_FEED,
    SELECTORS.SHORTS_SHELF,
    "ytd-rich-grid-renderer",
    "ytd-browse[page-subtype='home'] ytd-two-column-browse-results-renderer",
  ];

  for (const sel of selectors) {
    document.querySelectorAll(sel).forEach((el) => {
      (el as HTMLElement).style.setProperty("display", "none", "important");
    });
  }
}

async function renderHomePanel(intention: string) {
  // Remove existing panel if any
  document.getElementById(PANEL_ID)?.remove();

  // Fetch data
  const [queueRes, timerRes] = await Promise.all([
    chrome.runtime.sendMessage(createMessage(MSG.GET_QUEUE, {})),
    chrome.runtime.sendMessage(createMessage(MSG.GET_TIMER, {})),
  ]);

  const queue: QueueItem[] = queueRes?.data ?? [];
  const remainingMs: number = timerRes?.data?.remainingMs ?? 0;
  const limitMs: number = timerRes?.data?.limitMs ?? 0;

  const panel = document.createElement("div");
  panel.id = PANEL_ID;
  panel.className = `${CSS_PREFIX}home-panel`;
  panel.innerHTML = `
    <div class="${CSS_PREFIX}home-header">
      <h1 class="${CSS_PREFIX}home-title">Intentional YouTube</h1>
      <div class="${CSS_PREFIX}home-intention">
        <span class="${CSS_PREFIX}label">Your intention:</span>
        <span class="${CSS_PREFIX}intention-text">${escapeHtml(intention)}</span>
      </div>
      <div class="${CSS_PREFIX}home-timer">
        <span class="${CSS_PREFIX}label">Time remaining today:</span>
        <span class="${CSS_PREFIX}timer-value" id="${CSS_PREFIX}home-timer-value">
          ${formatTimeRemaining(remainingMs)}
        </span>
        <span class="${CSS_PREFIX}timer-limit">/ ${formatTimeRemaining(limitMs)}</span>
      </div>
    </div>

    <div class="${CSS_PREFIX}home-queue">
      <h2 class="${CSS_PREFIX}queue-title">
        Your Watch Queue
        <span class="${CSS_PREFIX}queue-count">${queue.length} video${queue.length !== 1 ? "s" : ""}</span>
      </h2>
      <div class="${CSS_PREFIX}queue-list" id="${CSS_PREFIX}home-queue-list">
        ${queue.length === 0 ? renderEmptyQueue() : queue.map(renderQueueCard).join("")}
      </div>
    </div>
  `;

  // Find a good insertion point
  const browse = document.querySelector("ytd-browse[page-subtype='home']");
  if (browse) {
    browse.prepend(panel);
  } else {
    const app = document.querySelector("ytd-app #content") || document.querySelector("ytd-app");
    if (app) {
      app.prepend(panel);
    } else {
      document.body.appendChild(panel);
    }
  }

  // Attach event listeners for queue item actions
  attachQueueActions(panel);
}

function renderEmptyQueue(): string {
  return `
    <div class="${CSS_PREFIX}empty-queue">
      <p>Your queue is empty.</p>
      <p>Visit your <a href="/feed/subscriptions" class="${CSS_PREFIX}link">Subscriptions</a>
         to add videos to your queue.</p>
    </div>
  `;
}

function renderQueueCard(item: QueueItem): string {
  return `
    <div class="${CSS_PREFIX}queue-card ${item.watched ? CSS_PREFIX + "watched" : ""}"
         data-video-id="${item.videoId}">
      <img class="${CSS_PREFIX}queue-thumb" src="${item.thumbnailUrl}" alt="" loading="lazy" />
      <div class="${CSS_PREFIX}queue-info">
        <a href="/watch?v=${item.videoId}" class="${CSS_PREFIX}queue-video-title">
          ${item.watched ? "✓ " : ""}${escapeHtml(item.title)}
        </a>
        <span class="${CSS_PREFIX}queue-channel">${escapeHtml(item.channelName)}</span>
      </div>
      <button class="${CSS_PREFIX}queue-remove" data-remove-id="${item.videoId}"
              title="Remove from queue">✕</button>
    </div>
  `;
}

function attachQueueActions(container: HTMLElement) {
  container.addEventListener("click", async (e) => {
    const target = e.target as HTMLElement;
    const removeId = target.closest("[data-remove-id]")?.getAttribute("data-remove-id");
    if (removeId) {
      e.preventDefault();
      await chrome.runtime.sendMessage(
        createMessage(MSG.REMOVE_FROM_QUEUE, { videoId: removeId }),
      );
    }
  });
}

function observeHomeFeed() {
  // Disconnect previous observer if any
  homeFeedObserver?.disconnect();

  const observer = new MutationObserver(() => {
    hideHomeFeed();
  });

  const target = document.querySelector("ytd-app") || document.body;
  observer.observe(target, { childList: true, subtree: true });
  homeFeedObserver = observer;
}

/**
 * Update the timer display on the homepage (called from timer tick events).
 */
export function updateHomeTimer(remainingMs: number) {
  const el = document.getElementById(`${CSS_PREFIX}home-timer-value`);
  if (el) {
    el.textContent = formatTimeRemaining(remainingMs);
  }
}

/**
 * Re-render the queue list on the homepage (called when queue changes).
 */
export function updateHomeQueue(queue: QueueItem[]) {
  const list = document.getElementById(`${CSS_PREFIX}home-queue-list`);
  if (list) {
    list.innerHTML =
      queue.length === 0
        ? renderEmptyQueue()
        : queue.map(renderQueueCard).join("");
  }
  // Update count
  const count = document.querySelector(`.${CSS_PREFIX}queue-count`);
  if (count) {
    count.textContent = `${queue.length} video${queue.length !== 1 ? "s" : ""}`;
  }
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/**
 * Clean up homepage state (observers, DOM elements).
 * Called before SPA navigation to a different page type.
 */
export function cleanupHomepage(): void {
  homeFeedObserver?.disconnect();
  homeFeedObserver = null;
  document.getElementById(PANEL_ID)?.remove();
}
