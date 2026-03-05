// ── Intentional YouTube — Playback Time Tracker ──
// Tracks video playtime and reports to background for daily limit enforcement.

import { MSG, createMessage } from "@shared/messages";
import { DEFAULTS } from "@shared/constants";

let trackingInterval: ReturnType<typeof setInterval> | null = null;
let currentVideo: HTMLVideoElement | null = null;
let isPlaying = false;

/**
 * Start tracking the current video element's playtime.
 */
export function startPlaybackTracking(): void {
  findAndAttachVideo();
  observeVideoChanges();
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
  video.addEventListener("seeking", onPause); // Pause tracking during seeks
  video.addEventListener("seeked", () => {
    if (!video.paused) onPlay();
  });

  // If video is already playing
  if (!video.paused) {
    onPlay();
  }
}

function detachVideo() {
  if (currentVideo) {
    currentVideo.removeEventListener("play", onPlay);
    currentVideo.removeEventListener("pause", onPause);
    currentVideo.removeEventListener("ended", onEnded);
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
}

/**
 * Force stop all tracking (called when daily limit is hit).
 */
export function stopAllTracking() {
  isPlaying = false;
  stopReporting();
  detachVideo();

  // Pause the video
  document.querySelectorAll("video").forEach((v) => {
    try {
      v.pause();
    } catch {
      // ignore
    }
  });
}
