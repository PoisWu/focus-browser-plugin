// ── Intentional YouTube — Persistent Intention Banner ──
// Full-width strip below the YT masthead showing the user's intention.
// Editable in-place without restarting the session.

import { MSG, createMessage } from "@shared/messages";
import { CSS_PREFIX } from "@shared/constants";

const BAR_ID = `${CSS_PREFIX}intention-bar`;
const BAR_CLASS = `${CSS_PREFIX}intention-bar`;
const EDITING_CLASS = `${CSS_PREFIX}intention-bar--editing`;
const HTML_CLASS = `${CSS_PREFIX}has-intention-bar`;

let storedWindowId: number | null = null;

/**
 * Inject or update the intention banner.
 * Call once after session intent is resolved.
 */
export function injectIntentionBar(
  intention: string,
  windowId: number,
  onIntentionChanged?: (newIntention: string) => void,
): void {
  storedWindowId = windowId;

  // If already exists, just update
  const existing = document.getElementById(BAR_ID);
  if (existing) {
    updateText(existing, intention);
    return;
  }

  document.documentElement.classList.add(HTML_CLASS);

  const bar = document.createElement("div");
  bar.id = BAR_ID;
  bar.className = BAR_CLASS;
  bar.innerHTML = `
    <span class="${CSS_PREFIX}intention-bar__label">My intention:</span>
    <span class="${CSS_PREFIX}intention-bar__text"></span>
    <button class="${CSS_PREFIX}intention-bar__edit-btn" title="Edit intention">&#9998;</button>
    <input class="${CSS_PREFIX}intention-bar__input" type="text" autocomplete="off" />
    <button class="${CSS_PREFIX}intention-bar__save-btn">Save</button>
    <button class="${CSS_PREFIX}intention-bar__cancel-btn">Cancel</button>
  `;

  const textSpan = bar.querySelector(`.${CSS_PREFIX}intention-bar__text`) as HTMLElement;
  const editBtn = bar.querySelector(`.${CSS_PREFIX}intention-bar__edit-btn`) as HTMLButtonElement;
  const input = bar.querySelector(`.${CSS_PREFIX}intention-bar__input`) as HTMLInputElement;
  const saveBtn = bar.querySelector(`.${CSS_PREFIX}intention-bar__save-btn`) as HTMLButtonElement;
  const cancelBtn = bar.querySelector(`.${CSS_PREFIX}intention-bar__cancel-btn`) as HTMLButtonElement;

  textSpan.textContent = intention;

  // ── Edit mode ──
  editBtn.addEventListener("click", () => {
    input.value = textSpan.textContent || "";
    bar.classList.add(EDITING_CLASS);
    input.focus();
    input.select();
  });

  // ── Save ──
  async function save() {
    const value = input.value.trim();
    if (!value) return;

    bar.classList.remove(EDITING_CLASS);
    textSpan.textContent = value;

    if (storedWindowId !== null) {
      await chrome.runtime.sendMessage(
        createMessage(MSG.SET_SESSION, { intention: value, windowId: storedWindowId }),
      );
    }

    onIntentionChanged?.(value);
  }

  saveBtn.addEventListener("click", save);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") save();
    if (e.key === "Escape") cancel();
  });

  // ── Cancel ──
  function cancel() {
    bar.classList.remove(EDITING_CLASS);
  }

  cancelBtn.addEventListener("click", cancel);

  document.body.appendChild(bar);
}

/**
 * Update the displayed intention text (without toggling edit mode).
 */
export function updateIntentionBar(intention: string): void {
  const bar = document.getElementById(BAR_ID);
  if (bar) updateText(bar, intention);
}

function updateText(bar: HTMLElement, intention: string) {
  const textSpan = bar.querySelector(`.${CSS_PREFIX}intention-bar__text`);
  if (textSpan) textSpan.textContent = intention;
}

/**
 * Remove the intention bar entirely.
 */
export function cleanupIntentionBar(): void {
  document.getElementById(BAR_ID)?.remove();
  document.documentElement.classList.remove(HTML_CLASS);
  storedWindowId = null;
}
