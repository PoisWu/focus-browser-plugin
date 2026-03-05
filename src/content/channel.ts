// ── Intentional YouTube — Channel Page: Whitelist / Blacklist Toggles ──

import { MSG, createMessage } from "@shared/messages";
import { CSS_PREFIX, SELECTORS } from "@shared/constants";
import type { Settings, ChannelEntry } from "@shared/types";
import { injectQueueButtons, cleanupSubscriptions } from "./subscriptions";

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
  document.getElementById(TOGGLE_BTN_ID)?.remove();
  document.getElementById(BLACKLIST_BTN_ID)?.remove();
  document.getElementById(CHANNEL_OVERLAY_ID)?.remove();
  cleanupSubscriptions();
}

// ── Core logic ────────────────────────────────────────────────────────────────

/**
 * Reads channel name + actions row; async-checks blacklist then renders UI.
 * Returns false when the header hasn't rendered yet.
 */
function tryHandleChannelHeader(): boolean {
  const nameEl      = document.querySelector<HTMLElement>(SELECTORS.CHANNEL_NAME);
  const channelName = nameEl?.textContent?.trim();
  if (!channelName) return false;

  const actionsRow = document.querySelector<HTMLElement>(SELECTORS.CHANNEL_ACTIONS);
  if (!actionsRow) return false;

  getSettings().then((settings) => {
    const blacklist = settings?.channelBlacklist ?? [];
    const whitelist = settings?.channelWhitelist ?? [];

    const isBlacklisted = blacklist.some(
      (c) => c.name.toLowerCase() === channelName.toLowerCase(),
    );

    if (isBlacklisted) {
      showChannelBlacklistOverlay(channelName);
    } else {
      document.getElementById(CHANNEL_OVERLAY_ID)?.remove();
      injectWhitelistBtn(actionsRow, channelName, whitelist);
      injectBlacklistBtn(actionsRow, channelName, blacklist);
    }
  });

  return true;
}

// ── Whitelist button ──────────────────────────────────────────────────────────

function injectWhitelistBtn(
  actionsRow: HTMLElement,
  channelName: string,
  whitelist: ChannelEntry[],
): void {
  if (document.getElementById(TOGGLE_BTN_ID)) return;

  const btn       = document.createElement("button");
  btn.id          = TOGGLE_BTN_ID;
  btn.className   = TOGGLE_CLASS;
  btn.title       = "Add / remove this channel from your Intentional YouTube whitelist";

  const isInList  = whitelist.some(
    (c) => c.name.toLowerCase() === channelName.toLowerCase(),
  );
  renderWhitelistBtn(btn, isInList);

  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    btn.disabled = true;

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
      renderWhitelistBtn(btn, idx < 0);
    } finally {
      btn.disabled = false;
    }
  });

  actionsRow.appendChild(btn);
}

function renderWhitelistBtn(btn: HTMLButtonElement, isInList: boolean): void {
  if (isInList) {
    btn.textContent = "✓ Whitelisted";
    btn.classList.add(WHITELISTED_CLASS);
  } else {
    btn.textContent = "+ Whitelist";
    btn.classList.remove(WHITELISTED_CLASS);
  }
}

// ── Blacklist button ──────────────────────────────────────────────────────────

function injectBlacklistBtn(
  actionsRow: HTMLElement,
  channelName: string,
  blacklist: ChannelEntry[],
): void {
  if (document.getElementById(BLACKLIST_BTN_ID)) return;

  const btn       = document.createElement("button");
  btn.id          = BLACKLIST_BTN_ID;
  btn.className   = BLACKLIST_CLASS;
  btn.title       = "Add / remove this channel from your Intentional YouTube blacklist";

  const isBlacklisted = blacklist.some(
    (c) => c.name.toLowerCase() === channelName.toLowerCase(),
  );
  renderBlacklistBtn(btn, isBlacklisted);

  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    btn.disabled = true;

    try {
      const settings = await getSettings();
      let list: ChannelEntry[] = settings?.channelBlacklist ?? [];
      const idx = list.findIndex(
        (c) => c.name.toLowerCase() === channelName.toLowerCase(),
      );

      if (idx >= 0) {
        // Remove from blacklist
        list = list.filter((_, i) => i !== idx);
        await chrome.runtime.sendMessage(
          createMessage(MSG.SET_SETTINGS, { channelBlacklist: list }),
        );
        renderBlacklistBtn(btn, false);
      } else {
        // Add to blacklist — remove whitelist button, show overlay immediately
        list = [...list, { name: channelName, url: window.location.href.split("?")[0] }];
        await chrome.runtime.sendMessage(
          createMessage(MSG.SET_SETTINGS, { channelBlacklist: list }),
        );
        document.getElementById(TOGGLE_BTN_ID)?.remove();
        document.getElementById(BLACKLIST_BTN_ID)?.remove();
        showChannelBlacklistOverlay(channelName);
      }
    } finally {
      btn.disabled = false;
    }
  });

  actionsRow.appendChild(btn);
}

function renderBlacklistBtn(btn: HTMLButtonElement, isBlacklisted: boolean): void {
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
