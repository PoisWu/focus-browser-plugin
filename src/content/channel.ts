// ── Intentional YouTube — Channel Page: Whitelist / Blacklist Toggles ──

import { MSG, createMessage } from "@shared/messages";
import { CSS_PREFIX, SELECTORS } from "@shared/constants";
import type { Settings, ChannelEntry } from "@shared/types";
import { injectQueueButtons, cleanupSubscriptions } from "./subscriptions";

const CHANNEL_BAR_ID     = `${CSS_PREFIX}channel-bar`;
const TOGGLE_BTN_ID      = `${CSS_PREFIX}whitelist-toggle-btn`;
const TOGGLE_CLASS       = `${CSS_PREFIX}whitelist-toggle-btn`;
const WHITELISTED_CLASS  = `${CSS_PREFIX}whitelisted`;

const BLACKLIST_BTN_ID   = `${CSS_PREFIX}blacklist-toggle-btn`;
const BLACKLIST_CLASS    = `${CSS_PREFIX}blacklist-toggle-btn`;
const BLACKLISTED_CLASS  = `${CSS_PREFIX}blacklisted`;

const CHANNEL_OVERLAY_ID = `${CSS_PREFIX}channel-block-overlay`;

let channelObserver: MutationObserver | null = null;

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Called when navigating to a channel page.
 * If the channel is blacklisted shows a full-screen block overlay.
 * Otherwise injects whitelist + blacklist toggle buttons and queue buttons.
 */
export function injectChannelPage(): void {
  channelObserver?.disconnect();
  channelObserver = null;

  if (tryHandleChannelHeader()) {
    injectQueueButtons();
    return;
  }

  const observer = new MutationObserver(() => {
    if (tryHandleChannelHeader()) {
      observer.disconnect();
      channelObserver = null;
      injectQueueButtons();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  channelObserver = observer;

  injectQueueButtons();
}

/**
 * Clean up all channel page state.
 */
export function cleanupChannel(): void {
  channelObserver?.disconnect();
  channelObserver = null;
  document.getElementById(CHANNEL_BAR_ID)?.remove();
  document.getElementById(CHANNEL_OVERLAY_ID)?.remove();
  cleanupSubscriptions();
}

// ── Core logic ────────────────────────────────────────────────────────────────

/**
 * Reads channel name; async-checks blacklist then renders the floating bar.
 * Returns false when the channel name hasn't rendered yet.
 */
function tryHandleChannelHeader(): boolean {
  const nameEl      = document.querySelector<HTMLElement>(SELECTORS.CHANNEL_NAME);
  const channelName = nameEl?.textContent?.trim();
  if (!channelName) return false;

  getSettings().then((settings) => {
    const blacklist = settings?.channelBlacklist ?? [];
    const whitelist = settings?.channelWhitelist ?? [];

    const isBlacklisted = blacklist.some(
      (c) => c.name.toLowerCase() === channelName.toLowerCase(),
    );

    if (isBlacklisted) {
      document.getElementById(CHANNEL_BAR_ID)?.remove();
      showChannelBlacklistOverlay(channelName);
    } else {
      document.getElementById(CHANNEL_OVERLAY_ID)?.remove();
      renderChannelBar(channelName, whitelist, blacklist);
    }
  });

  return true;
}

/**
 * Render (or update) a fixed-position floating bar with whitelist/blacklist buttons.
 * This is independent of YouTube's DOM so it always appears reliably.
 */
function renderChannelBar(
  channelName: string,
  whitelist: ChannelEntry[],
  blacklist: ChannelEntry[],
): void {
  // Remove stale bar if channel changed
  const existing = document.getElementById(CHANNEL_BAR_ID);
  if (existing && existing.dataset.channelName === channelName) return;
  existing?.remove();

  const isWhitelisted = whitelist.some(
    (c) => c.name.toLowerCase() === channelName.toLowerCase(),
  );
  const isBlacklisted = blacklist.some(
    (c) => c.name.toLowerCase() === channelName.toLowerCase(),
  );

  const bar = document.createElement("div");
  bar.id = CHANNEL_BAR_ID;
  bar.dataset.channelName = channelName;
  bar.className = `${CSS_PREFIX}channel-bar`;

  const wlBtn = document.createElement("button");
  wlBtn.id = TOGGLE_BTN_ID;
  wlBtn.className = TOGGLE_CLASS;
  wlBtn.title = "Add / remove this channel from your whitelist";
  setWhitelistBtnState(wlBtn, isWhitelisted);

  const blBtn = document.createElement("button");
  blBtn.id = BLACKLIST_BTN_ID;
  blBtn.className = BLACKLIST_CLASS;
  blBtn.title = "Add / remove this channel from your blacklist";
  setBlacklistBtnState(blBtn, isBlacklisted);

  // Whitelist click
  wlBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    wlBtn.disabled = true;
    try {
      const settings = await getSettings();
      let list: ChannelEntry[] = settings?.channelWhitelist ?? [];
      const idx = list.findIndex(
        (c) => c.name.toLowerCase() === channelName.toLowerCase(),
      );
      list = idx >= 0
        ? list.filter((_, i) => i !== idx)
        : [...list, { name: channelName, url: window.location.href.split("?")[0] }];
      await chrome.runtime.sendMessage(
        createMessage(MSG.SET_SETTINGS, { channelWhitelist: list }),
      );
      setWhitelistBtnState(wlBtn, idx < 0);
    } finally {
      wlBtn.disabled = false;
    }
  });

  // Blacklist click
  blBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    blBtn.disabled = true;
    try {
      const settings = await getSettings();
      let list: ChannelEntry[] = settings?.channelBlacklist ?? [];
      const idx = list.findIndex(
        (c) => c.name.toLowerCase() === channelName.toLowerCase(),
      );
      if (idx >= 0) {
        list = list.filter((_, i) => i !== idx);
        await chrome.runtime.sendMessage(
          createMessage(MSG.SET_SETTINGS, { channelBlacklist: list }),
        );
        setBlacklistBtnState(blBtn, false);
      } else {
        list = [...list, { name: channelName, url: window.location.href.split("?")[0] }];
        await chrome.runtime.sendMessage(
          createMessage(MSG.SET_SETTINGS, { channelBlacklist: list }),
        );
        bar.remove();
        showChannelBlacklistOverlay(channelName);
      }
    } finally {
      blBtn.disabled = false;
    }
  });

  bar.appendChild(wlBtn);
  bar.appendChild(blBtn);
  document.documentElement.appendChild(bar);
}

// ── Button state helpers ──────────────────────────────────────────────────────

function setWhitelistBtnState(btn: HTMLButtonElement, isInList: boolean): void {
  if (isInList) {
    btn.textContent = "✓ Whitelisted";
    btn.classList.add(WHITELISTED_CLASS);
  } else {
    btn.textContent = "+ Whitelist";
    btn.classList.remove(WHITELISTED_CLASS);
  }
}

function setBlacklistBtnState(btn: HTMLButtonElement, isBlacklisted: boolean): void {
  if (isBlacklisted) {
    btn.textContent = "🚫 Blacklisted";
    btn.classList.add(BLACKLISTED_CLASS);
  } else {
    btn.textContent = "+ Blacklist";
    btn.classList.remove(BLACKLISTED_CLASS);
  }
}

// ── Block overlay ─────────────────────────────────────────────────────────────

function showChannelBlacklistOverlay(channelName: string): void {
  document.getElementById(CHANNEL_OVERLAY_ID)?.remove();

  const overlay     = document.createElement("div");
  overlay.id        = CHANNEL_OVERLAY_ID;
  overlay.className = `${CSS_PREFIX}channel-block-overlay`;

  overlay.innerHTML = `
    <div class="${CSS_PREFIX}block-card">
      <div class="${CSS_PREFIX}block-icon">🚫</div>
      <h2 class="${CSS_PREFIX}block-title">Blacklisted Channel</h2>
      <p class="${CSS_PREFIX}block-message">
        <strong>${escapeHtml(channelName)}</strong> is on your blacklist.<br/>
        This channel's content is hidden everywhere on YouTube.
      </p>
      <button id="${CSS_PREFIX}channel-unblock-btn" class="${CSS_PREFIX}block-link"
              style="border:none;cursor:pointer;">
        Remove from Blacklist
      </button>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelector(`#${CSS_PREFIX}channel-unblock-btn`)?.addEventListener(
    "click",
    async () => {
      const settings = await getSettings();
      const list     = (settings?.channelBlacklist ?? []).filter(
        (c) => c.name.toLowerCase() !== channelName.toLowerCase(),
      );
      await chrome.runtime.sendMessage(
        createMessage(MSG.SET_SETTINGS, { channelBlacklist: list }),
      );
      overlay.remove();
      injectChannelPage();
    },
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function getSettings(): Promise<Settings | undefined> {
  try {
    const res = await chrome.runtime.sendMessage(createMessage(MSG.GET_SETTINGS, {}));
    return res?.data as Settings | undefined;
  } catch {
    return undefined;
  }
}

function escapeHtml(str: string): string {
  const div         = document.createElement("div");
  div.textContent   = str;
  return div.innerHTML;
}
