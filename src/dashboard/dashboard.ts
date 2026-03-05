// ── Intentional YouTube — Dashboard Script ──

import { MSG, createMessage } from "@shared/messages";
import { formatTimeRemaining } from "../background/timer";
import type { QueueItem } from "@shared/types";

// ── Elements ──
const timerRemaining = document.getElementById("timer-remaining")!;
const timerLimit = document.getElementById("timer-limit")!;
const statTotal = document.getElementById("stat-total")!;
const statUnwatched = document.getElementById("stat-unwatched")!;
const statWatched = document.getElementById("stat-watched")!;
const queueContainer = document.getElementById("queue-container")!;
const emptyState = document.getElementById("empty-state")!;
const clearWatchedBtn = document.getElementById("clear-watched-btn")!;
const clearAllBtn = document.getElementById("clear-all-btn")!;

let currentFilter: "all" | "unwatched" | "watched" = "all";
let queueData: QueueItem[] = [];

// ── Load data ──
async function loadData() {
  try {
    const [timerRes, queueRes] = await Promise.all([
      chrome.runtime.sendMessage(createMessage(MSG.GET_TIMER, {})),
      chrome.runtime.sendMessage(createMessage(MSG.GET_QUEUE, {})),
    ]);

    // Timer
    if (timerRes?.data) {
      const { remainingMs, limitMs } = timerRes.data as {
        remainingMs: number;
        limitMs: number;
      };
      timerRemaining.textContent = formatTimeRemaining(remainingMs);
      timerLimit.textContent = formatTimeRemaining(limitMs);
    }

    // Queue
    if (queueRes?.data) {
      queueData = queueRes.data as QueueItem[];
    } else {
      queueData = [];
    }

    updateStats();
    renderQueue();
  } catch (err) {
    console.error("[IY Dashboard] Failed to load data:", err);
  }
}

// ── Stats ──
function updateStats() {
  const total = queueData.length;
  const watched = queueData.filter((q) => q.watched).length;
  statTotal.textContent = String(total);
  statWatched.textContent = String(watched);
  statUnwatched.textContent = String(total - watched);
}

// ── Render queue ──
function renderQueue() {
  // Remove all cards (keep empty state)
  queueContainer.querySelectorAll(".queue-card").forEach((el) => el.remove());

  const filtered = queueData.filter((item) => {
    if (currentFilter === "unwatched") return !item.watched;
    if (currentFilter === "watched") return item.watched;
    return true;
  });

  if (filtered.length === 0) {
    emptyState.style.display = "block";
    if (currentFilter !== "all" && queueData.length > 0) {
      emptyState.querySelector("h2")!.textContent =
        currentFilter === "watched"
          ? "No watched videos"
          : "All videos watched!";
      emptyState.querySelector("p")!.innerHTML =
        currentFilter === "watched"
          ? "Videos you watch will appear here."
          : '🎉 You\'ve watched everything in your queue.';
    } else {
      emptyState.querySelector("h2")!.textContent = "Your queue is empty";
      emptyState.querySelector("p")!.innerHTML =
        'Visit your <a href="https://youtube.com/feed/subscriptions" target="_blank">YouTube Subscriptions</a> to add videos.';
    }
    return;
  }

  emptyState.style.display = "none";

  // Sort: unwatched first, then by addedAt descending
  const sorted = [...filtered].sort((a, b) => {
    if (a.watched !== b.watched) return a.watched ? 1 : -1;
    return b.addedAt - a.addedAt;
  });

  for (const item of sorted) {
    queueContainer.appendChild(createCard(item));
  }
}

function createCard(item: QueueItem): HTMLElement {
  const card = document.createElement("div");
  card.className = `queue-card${item.watched ? " watched" : ""}`;
  card.dataset.videoId = item.videoId;

  const addedDate = new Date(item.addedAt).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  card.innerHTML = `
    <div class="card-thumb-wrap">
      <a href="https://youtube.com/watch?v=${item.videoId}" target="_blank">
        <img class="card-thumb" src="${item.thumbnailUrl}" alt="" loading="lazy" />
      </a>
      <span class="card-badge ${item.watched ? "badge-watched" : ""}">
        ${item.watched ? "✓ Watched" : "Queued"}
      </span>
    </div>
    <div class="card-body">
      <a class="card-title" href="https://youtube.com/watch?v=${item.videoId}" target="_blank">
        ${escapeHtml(item.title)}
      </a>
      <span class="card-channel">${escapeHtml(item.channelName)}</span>
    </div>
    <div class="card-footer">
      <span class="card-date">Added ${addedDate}</span>
      <div class="card-actions">
        ${
          item.watched
            ? `<button class="card-btn card-btn-unwatch" data-action="unwatch" data-id="${item.videoId}">Mark Unwatched</button>`
            : `<button class="card-btn card-btn-watch" data-action="watch" data-id="${item.videoId}">▶ Watch</button>`
        }
        <button class="card-btn card-btn-remove" data-action="remove" data-id="${item.videoId}">Remove</button>
      </div>
    </div>
  `;

  return card;
}

// ── Actions ──
queueContainer.addEventListener("click", async (e) => {
  const target = e.target as HTMLElement;
  const btn = target.closest("[data-action]") as HTMLElement | null;
  if (!btn) return;

  const action = btn.dataset.action;
  const videoId = btn.dataset.id;
  if (!videoId) return;

  switch (action) {
    case "watch":
      // Open the video in a new tab
      window.open(`https://youtube.com/watch?v=${videoId}`, "_blank");
      break;

    case "remove":
      await chrome.runtime.sendMessage(
        createMessage(MSG.REMOVE_FROM_QUEUE, { videoId }),
      );
      queueData = queueData.filter((q) => q.videoId !== videoId);
      updateStats();
      renderQueue();
      break;

    case "unwatch": {
      // Mark as unwatched (re-add with watched=false)
      const item = queueData.find((q) => q.videoId === videoId);
      if (item) {
        item.watched = false;
        // We need to save — remove and re-add
        await chrome.runtime.sendMessage(
          createMessage(MSG.REMOVE_FROM_QUEUE, { videoId }),
        );
        await chrome.runtime.sendMessage(
          createMessage(MSG.ADD_TO_QUEUE, { item }),
        );
        updateStats();
        renderQueue();
      }
      break;
    }
  }
});

// ── Filter tabs ──
document.querySelectorAll(".filter-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filter-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    currentFilter = (btn as HTMLElement).dataset.filter as typeof currentFilter;
    renderQueue();
  });
});

// ── Clear watched ──
clearWatchedBtn.addEventListener("click", async () => {
  const watched = queueData.filter((q) => q.watched);
  if (watched.length === 0) return;

  if (!confirm(`Remove ${watched.length} watched video${watched.length > 1 ? "s" : ""} from queue?`)) {
    return;
  }

  for (const item of watched) {
    await chrome.runtime.sendMessage(
      createMessage(MSG.REMOVE_FROM_QUEUE, { videoId: item.videoId }),
    );
  }

  queueData = queueData.filter((q) => !q.watched);
  updateStats();
  renderQueue();
});

// ── Clear all ──
clearAllBtn.addEventListener("click", async () => {
  if (queueData.length === 0) return;

  if (!confirm(`Remove all ${queueData.length} videos from queue?`)) {
    return;
  }

  await chrome.runtime.sendMessage(createMessage(MSG.CLEAR_QUEUE, {}));
  queueData = [];
  updateStats();
  renderQueue();
});

// ── Escape HTML ──
function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// ── Init ──
loadData();
