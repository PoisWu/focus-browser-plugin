// ── Intentional YouTube — Queue Logic ──
// Pure business logic for the Watch Queue.

import type { QueueItem } from "@shared/types";

/**
 * Add a video to the queue. Returns the new queue. No-op if already queued.
 */
export function addToQueue(
  queue: QueueItem[],
  item: QueueItem,
): QueueItem[] {
  if (queue.some((q) => q.videoId === item.videoId)) {
    return queue; // Already in queue
  }
  return [...queue, item];
}

/**
 * Remove a video from the queue by videoId.
 */
export function removeFromQueue(
  queue: QueueItem[],
  videoId: string,
): QueueItem[] {
  return queue.filter((q) => q.videoId !== videoId);
}

/**
 * Mark a video as watched.
 */
export function markWatched(
  queue: QueueItem[],
  videoId: string,
): QueueItem[] {
  return queue.map((q) =>
    q.videoId === videoId ? { ...q, watched: true } : q,
  );
}

/**
 * Check if a video is in the queue.
 */
export function isQueued(queue: QueueItem[], videoId: string): boolean {
  return queue.some((q) => q.videoId === videoId);
}

/**
 * Get queue stats.
 */
export function getQueueStats(queue: QueueItem[]): {
  total: number;
  watched: number;
  remaining: number;
} {
  const total = queue.length;
  const watched = queue.filter((q) => q.watched).length;
  return { total, watched, remaining: total - watched };
}
