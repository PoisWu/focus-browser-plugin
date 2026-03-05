// ── Intentional YouTube — Block Page Overlays ──

import { CSS_PREFIX } from "@shared/constants";

const BLOCK_ID = `${CSS_PREFIX}block-overlay`;
const BLOCK_ATTR = "data-iy-block-playback";

/**
 * Show a hard block overlay (non-queued video or daily limit).
 */
export function showBlockPage(
  reason: "not-queued" | "daily-limit",
): void {
  // Remove existing block if any
  document.getElementById(BLOCK_ID)?.remove();

  const isLimit = reason === "daily-limit";

  const overlay = document.createElement("div");
  overlay.id = BLOCK_ID;
  overlay.className = `${CSS_PREFIX}block-overlay`;
  overlay.innerHTML = `
    <div class="${CSS_PREFIX}block-card">
      <div class="${CSS_PREFIX}block-icon">
        ${isLimit ? "⏱️" : "🚫"}
      </div>
      <h1 class="${CSS_PREFIX}block-title">
        ${isLimit ? "Daily Limit Reached" : "Video Not In Queue"}
      </h1>
      <p class="${CSS_PREFIX}block-message">
        ${
          isLimit
            ? "You have reached your daily YouTube limit. Come back tomorrow."
            : "This video is not in your queue. Add it from your Subscriptions first."
        }
      </p>
      ${
        !isLimit
          ? `<a href="/feed/subscriptions" class="${CSS_PREFIX}block-link">
               Go to Subscriptions
             </a>`
          : ""
      }
    </div>
  `;

  document.documentElement.appendChild(overlay);

  // Block video in the main world by setting DOM attribute directly
  // (CustomEvent detail is null across ISOLATED ↔ MAIN world boundary)
  document.documentElement.setAttribute(BLOCK_ATTR, "true");

  // Also try to pause and clear any playing video
  pauseAllVideos();
}

/**
 * Remove block overlay (e.g., when navigating to a queued video).
 */
export function removeBlockPage(): void {
  document.getElementById(BLOCK_ID)?.remove();
  // Clear the block attribute directly on the shared DOM
  document.documentElement.removeAttribute(BLOCK_ATTR);
}

/**
 * Pause all video elements on the page.
 */
function pauseAllVideos(): void {
  document.querySelectorAll("video").forEach((v) => {
    try {
      v.pause();
      v.currentTime = 0;
    } catch {
      // May fail if video not loaded
    }
  });
}
