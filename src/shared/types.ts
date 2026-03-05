// ── Intentional YouTube — Shared Types ──

export interface QueueItem {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  addedAt: number; // Date.now() timestamp
  watched: boolean;
}

export interface TimerState {
  usedTodayMs: number;
  limitMs: number;
  lastResetDate: string; // "YYYY-MM-DD" based on reset hour
}

export interface SessionState {
  intention: string;
  startedAt: number;
  windowId: number;
}

export interface ChannelEntry {
  name: string;
  url: string; // e.g. "https://www.youtube.com/@Fireship"
}

export interface Settings {
  dailyLimitMinutes: number;
  resetHour: number; // 0-23, default 6
  channelWhitelist: ChannelEntry[]; // empty = allow all
  channelBlacklist: ChannelEntry[]; // always blocked, takes priority over whitelist
  showIntentionBar: boolean; // default true
}

export type PageType =
  | "home"
  | "watch"
  | "subscriptions"
  | "search"
  | "channel"
  | "other";
