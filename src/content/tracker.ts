// ── Intentional YouTube — Playback Time Tracker ──
// Tracks video playtime and reports to background for daily limit enforcement.

import { MSG, createMessage } from "@shared/messages";
import { DEFAULTS } from "@shared/constants";

let trackingInterval: ReturnType<typeof setInterval> | null = null;
let currentVideo: HTMLVideoElement | null = null;
let isPlaying = false;
let videoObserver: MutationObserver | null = null;

/**
 * Start tracking the current video element's playtime.
 * Safe to call multiple times — idempotent.
 */
export function startPlaybackTracking(): void {
  findAndAttachVideo();
  if (!videoObserver) {
    observeVideoChanges();
  }
}

function findAndAttachVideo() {
  const video = document.querySelector("video") as HTMLVideoElement | null;
  if (video && video !== currentVideo) {
    detachVideo();
    attachVideo(video);
  }
}

function attachVideo(video: HTMLVideoElement) {
  currentVideo = video;

  video.addEventListener("play", onPlay);
  video.addEventListener("pause", onPause);
  video.addEventListener("ended", onEnded);
  video.addEventListener("seeking", onPause);
  video.addEventListener("seeked", onSeeked);

  // If video is already playing
  if (!video.paused) {
    onPlay();
  }
}

function onSeeked() {
  if (currentVideo && !currentVideo.paused) onPlay();
}

function detachVideo() {
  if (currentVideo) {
    currentVideo.removeEventListener("play", onPlay);
    currentVideo.removeEventListener("pause", onPause);
    currentVideo.removeEventListener("ended", onEnded);
    currentVideo.removeEventListener("seeking", onPause);
    currentVideo.removeEventListener("seeked", onSeeked);
    currentVideo = null;
  }
  stopReporting();
}

function onPlay() {
  if (isPlaying) return;
  isPlaying = true;
  startReporting();
}

function onPause() {
  isPlaying = false;
  stopReporting();
}

function onEnded() {
  isPlaying = false;
  stopReporting();
}

function startReporting() {
  if (trackingInterval) return;
  trackingInterval = setInterval(async () => {
    if (!isPlaying) return;

    try {
      const response = await chrome.runtime.sendMessage(
        createMessage(MSG.REPORT_PLAYTIME, {
          deltaMs: DEFAULTS.TIMER_REPORT_INTERVAL_MS,
        }),
      );

      if (response?.data?.exceeded) {
        // Timer expired — the background will broadcast TIMER_EXPIRED
        // which the isolated.ts handler will catch. Stop tracking.
        stopReporting();
        isPlaying = false;
      }
    } catch {
      // Extension context may have been invalidated
    }
  }, DEFAULTS.TIMER_REPORT_INTERVAL_MS);
}

function stopReporting() {
  if (trackingInterval) {
    clearInterval(trackingInterval);
    trackingInterval = null;
  }
}

/**
 * Watch for YouTube replacing the <video> element during SPA navigation.
 * Only one observer is created; subsequent calls are no-ops.
 */
function observeVideoChanges() {
  const observer = new MutationObserver(() => {
    const video = document.querySelector("video") as HTMLVideoElement | null;
    if (video && video !== currentVideo) {
      detachVideo();
      attachVideo(video);
    }
  });

  const target =
    document.querySelector("#movie_player") ||
    document.querySelector("ytd-player") ||
    document.body;
  observer.observe(target, { childList: true, subtree: true });
  videoObserver = observer;
}

/**
 * Force stop all tracking (called when daily limit is hit).
 */
export function stopAllTracking() {
  isPlaying = false;
  stopReporting();
  detachVideo();

  // Disconnect the video observer so it can't restart tracking
  videoObserver?.disconnect();
  videoObserver = null;

  // Pause the video
  document.querySelectorAll("video").forEach((v) => {
    try {
      v.pause();
    } catch {
      // ignore
    }
  });
}
