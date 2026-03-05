// ── Intentional YouTube — Storage Helpers ──
// Typed wrappers around chrome.storage for persistence.

import { STORAGE_KEYS, DEFAULTS } from "@shared/constants";
import type { QueueItem, TimerState, SessionState, Settings, ChannelEntry } from "@shared/types";
import { createFreshTimer } from "./timer";

// ── Queue ──

export async function loadQueue(): Promise<QueueItem[]> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.QUEUE);
  return (result[STORAGE_KEYS.QUEUE] as QueueItem[]) ?? [];
}

export async function saveQueue(queue: QueueItem[]): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.QUEUE]: queue });
}

// ── Timer ──

export async function loadTimer(): Promise<TimerState> {
  const result = await chrome.storage.local.get(STORAGE_KEYS.TIMER);
  const stored = result[STORAGE_KEYS.TIMER] as TimerState | undefined;
  if (!stored) {
    return createFreshTimer();
  }
  return stored;
}

export async function saveTimer(timer: TimerState): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.TIMER]: timer });
}

// ── Settings ──

export async function loadSettings(): Promise<Settings> {
  const result = await chrome.storage.sync.get(STORAGE_KEYS.SETTINGS);
  const stored = result[STORAGE_KEYS.SETTINGS] as Settings | undefined;
  // Migrate old string[] whitelist entries to ChannelEntry[]
  const rawList: unknown[] = (stored as unknown as Record<string, unknown>)?.channelWhitelist as unknown[] ?? [];
  const channelWhitelist: ChannelEntry[] = rawList.map((e) => {
    if (typeof e === "string") {
      return { name: e, url: `https://www.youtube.com/@${encodeURIComponent(e)}` };
    }
    return e as ChannelEntry;
  });

  const rawBlacklist: unknown[] = (stored as unknown as Record<string, unknown>)?.channelBlacklist as unknown[] ?? [];
  const channelBlacklist: ChannelEntry[] = rawBlacklist.map((e) => {
    if (typeof e === "string") {
      return { name: e, url: `https://www.youtube.com/@${encodeURIComponent(e)}` };
    }
    return e as ChannelEntry;
  });

  return {
    dailyLimitMinutes: stored?.dailyLimitMinutes ?? DEFAULTS.DAILY_LIMIT_MINUTES,
    resetHour: stored?.resetHour ?? DEFAULTS.RESET_HOUR,
    channelWhitelist,
    channelBlacklist,
    showIntentionBar: stored?.showIntentionBar ?? true,
  };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.sync.set({ [STORAGE_KEYS.SETTINGS]: settings });
}

// ── Sessions ──
// Sessions are stored as a map of windowId → SessionState.

export async function loadSessions(): Promise<Record<number, SessionState>> {
  const result = await chrome.storage.session.get(STORAGE_KEYS.SESSIONS);
  return (result[STORAGE_KEYS.SESSIONS] as Record<number, SessionState>) ?? {};
}

export async function saveSessions(
  sessions: Record<number, SessionState>,
): Promise<void> {
  await chrome.storage.session.set({ [STORAGE_KEYS.SESSIONS]: sessions });
}

export async function getSession(
  windowId: number,
): Promise<SessionState | null> {
  const sessions = await loadSessions();
  return sessions[windowId] ?? null;
}

export async function setSession(
  windowId: number,
  intention: string,
): Promise<SessionState> {
  const sessions = await loadSessions();
  const session: SessionState = {
    intention,
    startedAt: Date.now(),
    windowId,
  };
  sessions[windowId] = session;
  await saveSessions(sessions);
  return session;
}

export async function clearSession(windowId: number): Promise<void> {
  const sessions = await loadSessions();
  delete sessions[windowId];
  await saveSessions(sessions);
}
