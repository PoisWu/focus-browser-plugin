// ── Intentional YouTube — Constants ──

// ── YouTube DOM selectors ──
export const SELECTORS = {
  // Homepage feed containers
  HOME_FEED: "ytd-rich-grid-renderer, ytd-browse[page-subtype='home'] #contents",
  SHORTS_SHELF: "ytd-rich-shelf-renderer[is-shorts]",

  // Watch page
  SIDEBAR_RECOMMENDATIONS:
    "#secondary ytd-watch-next-secondary-results-renderer",
  SECONDARY_CONTAINER: "#secondary",

  // Subscriptions & search feed — ytd-video-renderer appears on both
  SUBSCRIPTION_VIDEO_CARD:
    "ytd-grid-video-renderer, ytd-rich-item-renderer, ytd-video-renderer",
  SUBSCRIPTION_FEED: "ytd-browse[page-subtype='subscriptions']",
  SEARCH_FEED: "ytd-search",

  // Channel page
  CHANNEL_NAME:
    "ytd-channel-name yt-formatted-string, h1.dynamic-text-view-model-wiz__h1, yt-dynamic-text-view-model",
  CHANNEL_VIDEO_CARD:
    "ytd-grid-video-renderer, ytd-rich-item-renderer, ytd-video-renderer",
} as const;

// ── Storage keys ──
export const STORAGE_KEYS = {
  QUEUE: "iy_queue",
  TIMER: "iy_timer",
  SETTINGS: "iy_settings",
  SESSIONS: "iy_sessions",
} as const;

// ── Defaults ──
export const DEFAULTS = {
  DAILY_LIMIT_MINUTES: 30,
  RESET_HOUR: 6,
  TIMER_REPORT_INTERVAL_MS: 1000,
  TIMER_PERSIST_DEBOUNCE_MS: 5000,
} as const;

// ── CSS class prefix (avoid collisions with YouTube) ──
export const CSS_PREFIX = "iy-" as const;

// ── Page detection ──
const CHANNEL_PATH_RE = /^\/((@[\w.-]+)|(channel\/UC[\w-]+)|(c\/[\w.-]+)|(user\/[\w.-]+))/;

export function detectPageType(url: string): "home" | "watch" | "subscriptions" | "search" | "channel" | "other" {
  const u = new URL(url);
  const path = u.pathname;

  if (path === "/" || path === "") return "home";
  if (path === "/watch") return "watch";
  if (path === "/feed/subscriptions") return "subscriptions";
  if (path === "/results") return "search";
  if (CHANNEL_PATH_RE.test(path)) return "channel";
  return "other";
}

export function getVideoIdFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.searchParams.get("v");
  } catch {
    return null;
  }
}
