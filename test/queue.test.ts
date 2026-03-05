// ── Intentional YouTube — Queue Unit Tests ──

import { describe, it, expect } from "vitest";
import {
  addToQueue,
  removeFromQueue,
  markWatched,
  isQueued,
  getQueueStats,
} from "../src/background/queue";
import type { QueueItem } from "../src/shared/types";

function makeItem(id: string, title: string = "Test Video"): QueueItem {
  return {
    videoId: id,
    title,
    channelName: "Test Channel",
    thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    addedAt: Date.now(),
    watched: false,
  };
}

describe("addToQueue", () => {
  it("adds a new video to empty queue", () => {
    const queue = addToQueue([], makeItem("abc123"));
    expect(queue).toHaveLength(1);
    expect(queue[0].videoId).toBe("abc123");
  });

  it("appends to existing queue", () => {
    const queue = addToQueue([makeItem("a")], makeItem("b"));
    expect(queue).toHaveLength(2);
    expect(queue[1].videoId).toBe("b");
  });

  it("does not add duplicate video", () => {
    const existing = [makeItem("abc123")];
    const queue = addToQueue(existing, makeItem("abc123"));
    expect(queue).toHaveLength(1);
  });

  it("does not mutate the original array", () => {
    const original = [makeItem("a")];
    const result = addToQueue(original, makeItem("b"));
    expect(original).toHaveLength(1);
    expect(result).toHaveLength(2);
  });
});

describe("removeFromQueue", () => {
  it("removes existing video", () => {
    const queue = removeFromQueue([makeItem("a"), makeItem("b")], "a");
    expect(queue).toHaveLength(1);
    expect(queue[0].videoId).toBe("b");
  });

  it("does nothing if video not found", () => {
    const queue = removeFromQueue([makeItem("a")], "xyz");
    expect(queue).toHaveLength(1);
  });

  it("returns empty for empty queue", () => {
    const queue = removeFromQueue([], "a");
    expect(queue).toHaveLength(0);
  });
});

describe("markWatched", () => {
  it("marks the correct video as watched", () => {
    const queue = markWatched([makeItem("a"), makeItem("b")], "a");
    expect(queue[0].watched).toBe(true);
    expect(queue[1].watched).toBe(false);
  });

  it("does not modify other videos", () => {
    const queue = markWatched([makeItem("a"), makeItem("b")], "a");
    expect(queue).toHaveLength(2);
  });

  it("does nothing for non-existent video", () => {
    const original = [makeItem("a")];
    const queue = markWatched(original, "xyz");
    expect(queue[0].watched).toBe(false);
  });
});

describe("isQueued", () => {
  it("returns true for queued video", () => {
    expect(isQueued([makeItem("abc")], "abc")).toBe(true);
  });

  it("returns false for non-queued video", () => {
    expect(isQueued([makeItem("abc")], "xyz")).toBe(false);
  });

  it("returns false for empty queue", () => {
    expect(isQueued([], "abc")).toBe(false);
  });
});

describe("getQueueStats", () => {
  it("returns correct stats for mixed queue", () => {
    const items = [makeItem("a"), makeItem("b"), makeItem("c")];
    items[0].watched = true;
    items[2].watched = true;
    const stats = getQueueStats(items);
    expect(stats.total).toBe(3);
    expect(stats.watched).toBe(2);
    expect(stats.remaining).toBe(1);
  });

  it("handles empty queue", () => {
    const stats = getQueueStats([]);
    expect(stats.total).toBe(0);
    expect(stats.watched).toBe(0);
    expect(stats.remaining).toBe(0);
  });
});
