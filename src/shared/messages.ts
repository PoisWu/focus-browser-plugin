// ── Intentional YouTube — Message Protocol ──
// All messages between content scripts ↔ background service worker

import type { QueueItem, TimerState, SessionState, Settings } from "./types";

// ── Message action types ──
export const MSG = {
  // Session
  GET_SESSION: "GET_SESSION",
  SET_SESSION: "SET_SESSION",
  CLEAR_SESSION: "CLEAR_SESSION",

  // Queue
  GET_QUEUE: "GET_QUEUE",
  ADD_TO_QUEUE: "ADD_TO_QUEUE",
  REMOVE_FROM_QUEUE: "REMOVE_FROM_QUEUE",
  MARK_WATCHED: "MARK_WATCHED",
  IS_VIDEO_QUEUED: "IS_VIDEO_QUEUED",
  CLEAR_QUEUE: "CLEAR_QUEUE",

  // Timer
  GET_TIMER: "GET_TIMER",
  REPORT_PLAYTIME: "REPORT_PLAYTIME",
  TIMER_EXPIRED: "TIMER_EXPIRED",
  RESET_TIMER: "RESET_TIMER",

  // Settings
  GET_SETTINGS: "GET_SETTINGS",
  SET_SETTINGS: "SET_SETTINGS",

  // Events (background → content)
  QUEUE_UPDATED: "QUEUE_UPDATED",
  TIMER_TICK: "TIMER_TICK",
} as const;

export type MessageAction = (typeof MSG)[keyof typeof MSG];

// ── Message payloads ──
export interface MessageMap {
  // Session
  [MSG.GET_SESSION]: { windowId: number };
  [MSG.SET_SESSION]: { intention: string; windowId: number };
  [MSG.CLEAR_SESSION]: { windowId: number };

  // Queue
  [MSG.GET_QUEUE]: {};
  [MSG.ADD_TO_QUEUE]: { item: QueueItem };
  [MSG.REMOVE_FROM_QUEUE]: { videoId: string };
  [MSG.MARK_WATCHED]: { videoId: string };
  [MSG.IS_VIDEO_QUEUED]: { videoId: string };
  [MSG.CLEAR_QUEUE]: {};

  // Timer
  [MSG.GET_TIMER]: {};
  [MSG.REPORT_PLAYTIME]: { deltaMs: number };
  [MSG.TIMER_EXPIRED]: {};
  [MSG.RESET_TIMER]: {};

  // Settings
  [MSG.GET_SETTINGS]: {};
  [MSG.SET_SETTINGS]: Partial<Settings>;

  // Events
  [MSG.QUEUE_UPDATED]: { queue: QueueItem[] };
  [MSG.TIMER_TICK]: { remaining: number; usedMs: number; limitMs: number };
}

// ── Generic message envelope ──
export interface ExtMessage<A extends MessageAction = MessageAction> {
  action: A;
  payload: A extends keyof MessageMap ? MessageMap[A] : never;
}

// ── Helper to create typed messages ──
export function createMessage<A extends MessageAction>(
  action: A,
  payload: A extends keyof MessageMap ? MessageMap[A] : never,
): ExtMessage<A> {
  return { action, payload };
}

// ── Response types ──
export interface MessageResponse {
  success: boolean;
  data?: unknown;
  error?: string;
}
