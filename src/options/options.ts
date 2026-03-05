// ── Intentional YouTube — Options Page Script ──

import { MSG, createMessage } from "@shared/messages";
import type { Settings, ChannelEntry } from "@shared/types";

// ── Elements ──
const dailyLimitInput = document.getElementById("daily-limit") as HTMLInputElement;
const resetHourSelect = document.getElementById("reset-hour") as HTMLSelectElement;
const showIntentionBarCheckbox = document.getElementById("show-intention-bar") as HTMLInputElement;
const saveBtn = document.getElementById("save-btn")!;
const saveStatus = document.getElementById("save-status")!;
const whitelistInput = document.getElementById("whitelist-input") as HTMLInputElement;
const whitelistAddBtn = document.getElementById("whitelist-add-btn")!;
const whitelistList = document.getElementById("whitelist-list")!;
const blacklistInput = document.getElementById("blacklist-input") as HTMLInputElement;
const blacklistAddBtn = document.getElementById("blacklist-add-btn")!;
const blacklistList = document.getElementById("blacklist-list")!;

// ── State ──
let whitelist: ChannelEntry[] = [];
let blacklist: ChannelEntry[] = [];

// ── Populate reset hour dropdown ──
for (let h = 0; h < 24; h++) {
  const opt = document.createElement("option");
  opt.value = String(h);
  const period = h < 12 ? "AM" : "PM";
  const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h;
  opt.textContent = `${displayHour}:00 ${period}`;
  resetHourSelect.appendChild(opt);
}

// ── Whitelist rendering ──
function renderWhitelist() {
  whitelistList.innerHTML = "";
  if (whitelist.length === 0) {
    const li = document.createElement("li");
    li.className = "whitelist-empty";
    li.textContent = "No channels added — all channels are allowed.";
    whitelistList.appendChild(li);
    return;
  }
  for (const entry of whitelist) {
    const li = document.createElement("li");
    li.className = "whitelist-item";
    li.innerHTML = `
      <a class="whitelist-name" href="${escapeHtml(entry.url)}" target="_blank" title="Open channel page">${escapeHtml(entry.name)}</a>
      <button class="whitelist-remove" data-channel="${escapeHtml(entry.name)}" title="Remove">&times;</button>
    `;
    whitelistList.appendChild(li);
  }
}

// ── Blacklist rendering ──
function renderBlacklist() {
  blacklistList.innerHTML = "";
  if (blacklist.length === 0) {
    const li = document.createElement("li");
    li.className = "whitelist-empty";
    li.textContent = "No channels blacklisted.";
    blacklistList.appendChild(li);
    return;
  }
  for (const entry of blacklist) {
    const li = document.createElement("li");
    li.className = "whitelist-item whitelist-item--danger";
    li.innerHTML = `
      <a class="whitelist-name" href="${escapeHtml(entry.url)}" target="_blank" title="Open channel page">${escapeHtml(entry.name)}</a>
      <button class="whitelist-remove" data-channel="${escapeHtml(entry.name)}" title="Remove">&times;</button>
    `;
    blacklistList.appendChild(li);
  }
}

async function saveWhitelist() {
  await chrome.runtime.sendMessage(
    createMessage(MSG.SET_SETTINGS, { channelWhitelist: whitelist }),
  );
  flashSaved();
}

async function saveBlacklist() {
  await chrome.runtime.sendMessage(
    createMessage(MSG.SET_SETTINGS, { channelBlacklist: blacklist }),
  );
  flashSaved();
}

function flashSaved() {
  saveStatus.textContent = "✓ Saved";
  setTimeout(() => { saveStatus.textContent = ""; }, 2000);
}

// ── Add channel (whitelist) ──
async function addChannel() {
  const value = whitelistInput.value.trim();
  if (!value) return;
  if (whitelist.some((c) => c.name.toLowerCase() === value.toLowerCase())) {
    whitelistInput.value = "";
    return; // Duplicate — silently ignore
  }
  whitelist = [...whitelist, { name: value, url: `https://www.youtube.com/@${encodeURIComponent(value)}` }];
  whitelistInput.value = "";
  renderWhitelist();
  await saveWhitelist();
}

// ── Add channel (blacklist) ──
async function addBlacklistChannel() {
  const value = blacklistInput.value.trim();
  if (!value) return;
  if (blacklist.some((c) => c.name.toLowerCase() === value.toLowerCase())) {
    blacklistInput.value = "";
    return; // Duplicate — silently ignore
  }
  blacklist = [...blacklist, { name: value, url: `https://www.youtube.com/@${encodeURIComponent(value)}` }];
  blacklistInput.value = "";
  renderBlacklist();
  await saveBlacklist();
}

whitelistAddBtn.addEventListener("click", addChannel);
whitelistInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addChannel();
});

blacklistAddBtn.addEventListener("click", addBlacklistChannel);
blacklistInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addBlacklistChannel();
});

// ── Remove channel from whitelist (delegated) ──
whitelistList.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest(".whitelist-remove") as HTMLElement | null;
  if (!btn) return;
  const channel = btn.dataset.channel!;
  whitelist = whitelist.filter((c) => c.name !== channel);
  renderWhitelist();
  await saveWhitelist();
});

// ── Remove channel from blacklist (delegated) ──
blacklistList.addEventListener("click", async (e) => {
  const btn = (e.target as HTMLElement).closest(".whitelist-remove") as HTMLElement | null;
  if (!btn) return;
  const channel = btn.dataset.channel!;
  blacklist = blacklist.filter((c) => c.name !== channel);
  renderBlacklist();
  await saveBlacklist();
});

// ── Load current settings ──
async function loadSettings() {
  const response = await chrome.runtime.sendMessage(
    createMessage(MSG.GET_SETTINGS, {}),
  );
  if (response?.success && response.data) {
    const settings = response.data as Settings;
    dailyLimitInput.value = String(settings.dailyLimitMinutes);
    resetHourSelect.value = String(settings.resetHour);
    showIntentionBarCheckbox.checked = settings.showIntentionBar ?? true;
    whitelist = settings.channelWhitelist ?? [];
    renderWhitelist();
    blacklist = settings.channelBlacklist ?? [];
    renderBlacklist();
  }
}

// ── Save timer settings ──
saveBtn.addEventListener("click", async () => {
  const dailyLimitMinutes = Math.max(1, parseInt(dailyLimitInput.value, 10) || 30);
  const resetHour = parseInt(resetHourSelect.value, 10) || 6;
  const showIntentionBar = showIntentionBarCheckbox.checked;

  dailyLimitInput.value = String(dailyLimitMinutes);

  await chrome.runtime.sendMessage(
    createMessage(MSG.SET_SETTINGS, { dailyLimitMinutes, resetHour, showIntentionBar }),
  );

  flashSaved();
});

// ── Escape HTML helper ──
function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

loadSettings();
