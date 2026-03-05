// ── Intentional YouTube — MAIN World Content Script ──
// Runs in YouTube's JS execution context at document_start.
// Purpose: monkey-patch HTMLMediaElement.prototype.play() to block autoplay
// and enforce playback blocks.

(function () {
  "use strict";

  const BLOCK_ATTR = "data-iy-block-playback";
  const AUTOPLAY_ENDED_ATTR = "data-iy-video-ended";

  // Save original play
  const originalPlay = HTMLMediaElement.prototype.play;

  HTMLMediaElement.prototype.play = function (
    this: HTMLMediaElement,
  ): Promise<void> {
    const root = document.documentElement;

    // If extension has set the block flag, reject play
    if (root.getAttribute(BLOCK_ATTR) === "true") {
      return Promise.reject(
        new DOMException("Blocked by Intentional YouTube", "NotAllowedError"),
      );
    }

    // If a video just ended, block autoplay of next video
    if (root.getAttribute(AUTOPLAY_ENDED_ATTR) === "true") {
      return Promise.reject(
        new DOMException(
          "Autoplay blocked by Intentional YouTube",
          "NotAllowedError",
        ),
      );
    }

    return originalPlay.call(this);
  };

  // Listen for video ended events to set the autoplay block flag
  document.addEventListener(
    "ended",
    (e) => {
      if (e.target instanceof HTMLVideoElement) {
        document.documentElement.setAttribute(AUTOPLAY_ENDED_ATTR, "true");
      }
    },
    true,
  );

  // Listen for custom events from the isolated content script
  // to control the block flag
  document.addEventListener("iy-set-block", (e) => {
    const detail = (e as CustomEvent).detail;
    if (detail?.block !== undefined) {
      document.documentElement.setAttribute(
        BLOCK_ATTR,
        String(detail.block),
      );
    }
  });

  // Listen for user-initiated play (from queue) to clear all block flags
  // and resume playback (YouTube's initial play() may have been rejected)
  document.addEventListener("iy-allow-play", () => {
    document.documentElement.removeAttribute(AUTOPLAY_ENDED_ATTR);
    document.documentElement.removeAttribute(BLOCK_ATTR);
    // Resume playback after a short delay to let the DOM settle
    setTimeout(() => {
      const video = document.querySelector("video") as HTMLVideoElement | null;
      if (video && video.paused) {
        originalPlay.call(video).catch(() => {});
      }
    }, 150);
  });

  // Also disable autoplay attribute on any video element
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof HTMLVideoElement) {
          node.autoplay = false;
          node.removeAttribute("autoplay");
        }
        if (node instanceof HTMLElement) {
          const videos = node.querySelectorAll("video");
          videos.forEach((v) => {
            v.autoplay = false;
            v.removeAttribute("autoplay");
          });
        }
      }
    }
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  console.log("[Intentional YouTube] MAIN world script loaded — autoplay patched.");
})();
