// ── Intentional YouTube — Constants Unit Tests ──

import { describe, it, expect } from "vitest";
import { detectPageType, getVideoIdFromUrl } from "../src/shared/constants";

describe("detectPageType", () => {
  it("detects homepage", () => {
    expect(detectPageType("https://www.youtube.com/")).toBe("home");
    expect(detectPageType("https://www.youtube.com")).toBe("home");
    expect(detectPageType("https://youtube.com/?bp=something")).toBe("home");
  });

  it("detects watch page", () => {
    expect(detectPageType("https://www.youtube.com/watch?v=abc123")).toBe("watch");
  });

  it("detects subscriptions", () => {
    expect(detectPageType("https://www.youtube.com/feed/subscriptions")).toBe("subscriptions");
  });

  it("detects search", () => {
    expect(detectPageType("https://www.youtube.com/results?search_query=test")).toBe("search");
  });

  it("detects channel pages", () => {
    expect(detectPageType("https://www.youtube.com/@Fireship")).toBe("channel");
    expect(detectPageType("https://www.youtube.com/@Fireship/videos")).toBe("channel");
    expect(detectPageType("https://www.youtube.com/channel/UCsBjURrPoezykLs9EqgamOA")).toBe("channel");
    expect(detectPageType("https://www.youtube.com/c/Fireship")).toBe("channel");
    expect(detectPageType("https://www.youtube.com/user/someuser")).toBe("channel");
  });

  it("detects other pages", () => {
    expect(detectPageType("https://www.youtube.com/playlist?list=123")).toBe("other");
  });
});

describe("getVideoIdFromUrl", () => {
  it("extracts video ID from standard URL", () => {
    expect(getVideoIdFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("extracts video ID with extra params", () => {
    expect(getVideoIdFromUrl("https://www.youtube.com/watch?v=abc123&t=120")).toBe("abc123");
  });

  it("returns null for non-watch URLs", () => {
    expect(getVideoIdFromUrl("https://www.youtube.com/")).toBeNull();
  });

  it("returns null for invalid URLs", () => {
    expect(getVideoIdFromUrl("not a url")).toBeNull();
  });
});
