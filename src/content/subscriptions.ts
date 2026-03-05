// ── Intentional YouTube — Subscriptions "Add to Queue" Buttons ──

import { MSG, createMessage } from "@shared/messages";
import { CSS_PREFIX, SELECTORS } from "@shared/constants";
import type { QueueItem, Settings, ChannelEntry } from "@shared/types";

const BUTTON_CLASS = `${CSS_PREFIX}add-queue-btn`;
const ADDED_CLASS = `${CSS_PREFIX}add-queue-added`;
const BLOCKED_CLASS = `${CSS_PREFIX}add-queue-blocked`;
const DIMMED_CLASS = `${CSS_PREFIX}card-dimmed`;
let subsObserver: MutationObserver | null = null;

// Cache whitelist/blacklist so we don't re-fetch per card
let cachedWhitelist: ChannelEntry[] | null = null;
let cachedBlacklist: ChannelEntry[] | null = null;

async function getWhitelist(): Promise<ChannelEntry[]> {
  if (cachedWhitelist !== null) return cachedWhitelist;
  try {
    const res = await chrome.runtime.sendMessage(createMessage(MSG.GET_SETTINGS, {}));
    const settings = res?.data as Settings | undefined;
    cachedWhitelist = settings?.channelWhitelist ?? [];
  } catch {
    cachedWhitelist = [];
  }
  return cachedWhitelist;
}

async function getBlacklist(): Promise<ChannelEntry[]> {
  if (cachedBlacklist !== null) return cachedBlacklist;
  try {
    const res = await chrome.runtime.sendMessage(createMessage(MSG.GET_SETTINGS, {}));
    const settings = res?.data as Settings | undefined;
    cachedBlacklist = settings?.channelBlacklist ?? [];
  } catch {
    cachedBlacklist = [];
  }
  return cachedBlacklist;
}

function isChannelBlacklisted(channelName: string, blacklist: ChannelEntry[]): boolean {
  return blacklist.some((e) => e.name.toLowerCase() === channelName.toLowerCase());
}

function isChannelAllowed(channelName: string, whitelist: ChannelEntry[]): boolean {
  // Empty whitelist means all channels are allowed
  if (whitelist.length === 0) return true;
  return whitelist.some((e) => e.name.toLowerCase() === channelName.toLowerCase());
}

/**
 * Inject "Add to Queue" buttons on subscription/search video cards.
 */
export async function injectQueueButtons(): Promise<void> {
  // Refresh caches each time the page loads
  cachedWhitelist = null;
  cachedBlacklist = null;
  const [whitelist, blacklist] = await Promise.all([getWhitelist(), getBlacklist()]);
  processVideoCards(whitelist, blacklist);
  observeNewCards(whitelist, blacklist);
}

function processVideoCards(whitelist: ChannelEntry[], blacklist: ChannelEntry[]) {
  const cards = document.querySelectorAll(SELECTORS.SUBSCRIPTION_VIDEO_CARD);
  cards.forEach((card) => {
    if (card.querySelector(`.${BUTTON_CLASS}, .${BLOCKED_CLASS}`)) return; // Already injected
    injectButton(card as HTMLElement, whitelist, blacklist);
  });
}

function injectButton(card: HTMLElement, whitelist: ChannelEntry[], blacklist: ChannelEntry[]) {
  const videoData = extractVideoData(card);
  if (!videoData) return;

  // Blacklisted channels: completely hidden (stronger than dimming)
  if (isChannelBlacklisted(videoData.channelName, blacklist)) {
    (card as HTMLElement).style.setProperty("display", "none", "important");
    return;
  }

  if (!isChannelAllowed(videoData.channelName, whitelist)) {
    // Dim the entire card
    card.classList.add(DIMMED_CLASS);
    // Show a muted indicator so user knows why there's no button
    const pill = document.createElement("span");
    pill.className = BLOCKED_CLASS;
    pill.textContent = "Not whitelisted";
    pill.title = `"${videoData.channelName}" is not in your channel whitelist`;
    const metadata =
      card.querySelector("#metadata, #meta, .metadata") ||
      card.querySelector("#details") ||
      card;
    metadata.appendChild(pill);
    return;
  }

  // Ensure card is not dimmed (may have been previously)
  card.classList.remove(DIMMED_CLASS);

  const btn = document.createElement("button");
  btn.className = BUTTON_CLASS;
  btn.textContent = "+ Queue";
  btn.title = "Add to Watch Queue";

  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();

    btn.textContent = "Adding...";
    btn.disabled = true;

    const item: QueueItem = {
      ...videoData,
      addedAt: Date.now(),
      watched: false,
    };

    const response = await chrome.runtime.sendMessage(
      createMessage(MSG.ADD_TO_QUEUE, { item }),
    );

    if (response?.success) {
      btn.textContent = "✓ Queued";
      btn.classList.add(ADDED_CLASS);
    } else {
      btn.textContent = "+ Queue";
      btn.disabled = false;
    }
  });

  // Find a good place to insert the button (near the title or metadata)
  const metadata =
    card.querySelector("#metadata, #meta, .metadata") ||
    card.querySelector("#details") ||
    card;
  metadata.appendChild(btn);
}

function extractVideoData(
  card: HTMLElement,
): Omit<QueueItem, "addedAt" | "watched"> | null {
  // Try to find the video link
  const link = card.querySelector(
    "a#video-title, a.yt-simple-endpoint[href*='/watch'], a#video-title-link, h3 a",
  ) as HTMLAnchorElement | null;

  if (!link) return null;

  const href = link.getAttribute("href") || "";
  const match = href.match(/[?&]v=([^&]+)/);
  if (!match) return null;

  const videoId = match[1];
  const title = link.textContent?.trim() || "Untitled";

  // Channel name
  const channelEl = card.querySelector(
    "#channel-name a, .ytd-channel-name a, yt-formatted-string#text a, #metadata #channel-name yt-formatted-string a",
  );
  const channelName = channelEl?.textContent?.trim() || "Unknown Channel";

  // Thumbnail
  const thumbEl = card.querySelector(
    "img#img, yt-image img, ytd-thumbnail img",
  ) as HTMLImageElement | null;
  const thumbnailUrl = thumbEl?.src || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  return { videoId, title, channelName, thumbnailUrl };
}

function observeNewCards(whitelist: ChannelEntry[], blacklist: ChannelEntry[]) {
  // Disconnect previous observer if any
  subsObserver?.disconnect();

  const observer = new MutationObserver(() => {
    processVideoCards(whitelist, blacklist);
  });

  const feed =
    document.querySelector(SELECTORS.SUBSCRIPTION_FEED) ||
    document.querySelector(SELECTORS.SEARCH_FEED) ||
    document.body;
  observer.observe(feed, { childList: true, subtree: true });
  subsObserver = observer;
}

/**
 * Check if queued and update button states. Called when queue changes.
 */
export async function refreshQueueButtonStates(queue: QueueItem[]) {
  const queuedIds = new Set(queue.map((q) => q.videoId));
  const buttons = document.querySelectorAll(`.${BUTTON_CLASS}`);

  buttons.forEach((btn) => {
    const card = btn.closest(SELECTORS.SUBSCRIPTION_VIDEO_CARD) as HTMLElement;
    if (!card) return;
    const data = extractVideoData(card);
    if (!data) return;

    if (queuedIds.has(data.videoId)) {
      (btn as HTMLButtonElement).textContent = "✓ Queued";
      (btn as HTMLButtonElement).classList.add(ADDED_CLASS);
      (btn as HTMLButtonElement).disabled = true;
    } else {
      (btn as HTMLButtonElement).textContent = "+ Queue";
      (btn as HTMLButtonElement).classList.remove(ADDED_CLASS);
      (btn as HTMLButtonElement).disabled = false;
    }
  });
}

/**
 * Clean up subscriptions state (observers).
 * Called before SPA navigation to a different page type.
 */
export function cleanupSubscriptions(): void {
  subsObserver?.disconnect();
  subsObserver = null;
  cachedWhitelist = null;
  cachedBlacklist = null;
}
