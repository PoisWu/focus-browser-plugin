// ── Intentional YouTube — "Why Are You Here?" Modal ──

import { MSG, createMessage } from "@shared/messages";
import type { SessionState } from "@shared/types";
import { CSS_PREFIX } from "@shared/constants";

const MODAL_ID = `${CSS_PREFIX}modal`;

/**
 * Check if we have an active session for this window.
 * If not, show the modal. Returns a promise that resolves when the user
 * has entered their intention (or already had one).
 */
export async function ensureSessionIntent(): Promise<string> {
  // Get window ID by asking the background
  const windowId = await getWindowId();

  const response = await chrome.runtime.sendMessage(
    createMessage(MSG.GET_SESSION, { windowId }),
  );

  if (response?.success && response.data) {
    const session = response.data as SessionState;
    // Session already exists — remove body hide and return
    unhideBody();
    return session.intention;
  }

  // No session — show the modal
  return showModal(windowId);
}

export async function getWindowId(): Promise<number> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { action: "GET_WINDOW_ID" },
      (response) => {
        resolve(response?.data ?? 0);
      },
    );
  });
}

function showModal(windowId: number): Promise<string> {
  return new Promise((resolve) => {
    // Keep body hidden while modal is showing
    const modal = document.createElement("div");
    modal.id = MODAL_ID;
    modal.innerHTML = `
      <div class="${CSS_PREFIX}modal-backdrop">
        <div class="${CSS_PREFIX}modal-card">
          <div class="${CSS_PREFIX}modal-icon">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
              <circle cx="24" cy="24" r="22" stroke="#e94560" stroke-width="3" fill="none"/>
              <polygon points="20,14 20,34 36,24" fill="#e94560"/>
            </svg>
          </div>
          <h1 class="${CSS_PREFIX}modal-title">Why are you here?</h1>
          <p class="${CSS_PREFIX}modal-subtitle">
            Type your intention before browsing YouTube.<br/>
            What did you come here to watch or learn?
          </p>
          <input
            type="text"
            id="${CSS_PREFIX}modal-input"
            class="${CSS_PREFIX}modal-input"
            placeholder="e.g., Watch the React 19 tutorial by Fireship"
            autocomplete="off"
            autofocus
          />
          <div id="${CSS_PREFIX}modal-error" class="${CSS_PREFIX}modal-error" style="display:none">
            Please enter your intention.
          </div>
          <button id="${CSS_PREFIX}modal-submit" class="${CSS_PREFIX}modal-btn">
            Let's go
          </button>
        </div>
      </div>
    `;

    document.documentElement.appendChild(modal);

    const input = document.getElementById(
      `${CSS_PREFIX}modal-input`,
    ) as HTMLInputElement;
    const btn = document.getElementById(`${CSS_PREFIX}modal-submit`)!;
    const error = document.getElementById(`${CSS_PREFIX}modal-error`)!;

    // Focus input after a brief delay (YouTube may steal focus)
    setTimeout(() => input?.focus(), 100);

    async function submit() {
      const value = input.value.trim();
      if (!value) {
        error.style.display = "block";
        input.focus();
        return;
      }

      btn.textContent = "Starting...";
      btn.setAttribute("disabled", "true");

      await chrome.runtime.sendMessage(
        createMessage(MSG.SET_SESSION, { intention: value, windowId }),
      );

      modal.remove();
      unhideBody();
      resolve(value);
    }

    btn.addEventListener("click", submit);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") submit();
      error.style.display = "none";
    });
  });
}

function unhideBody() {
  document.documentElement.classList.remove(`${CSS_PREFIX}body-hidden`);
}

/**
 * Get the current session intention for display in other parts of the UI.
 */
export async function getCurrentIntention(): Promise<string | null> {
  const windowId = await getWindowId();
  const response = await chrome.runtime.sendMessage(
    createMessage(MSG.GET_SESSION, { windowId }),
  );
  if (response?.success && response.data) {
    return (response.data as SessionState).intention;
  }
  return null;
}
