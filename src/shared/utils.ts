// ── Intentional YouTube — Shared Utilities ──

/**
 * Escape a string for safe HTML insertion.
 */
export function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
