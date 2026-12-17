/**
 * THE LIVING PLANET — inputController.js
 * Keyboard + touch routing. Emits semantic events:
 *   'tap'        → Space / Right Arrow
 *   'previous'   → Left Arrow
 *   'replay'     → R
 *   'pause'      → P
 *   'mute'       → M
 *   'fullscreen' → F
 *
 * Touch is handled by the TAP button itself (see app.js).
 * This module is the keyboard layer.
 */

export class InputController {
  constructor() {
    this._handlers = new Map(); // eventName → [callbacks]
    this._boundKeyDown = this._onKeyDown.bind(this);
    window.addEventListener('keydown', this._boundKeyDown, { passive: false });
  }

  // ── Subscription API ──────────────────────────────────

  on(event, cb) {
    if (!this._handlers.has(event)) this._handlers.set(event, []);
    this._handlers.get(event).push(cb);
    return () => this.off(event, cb);
  }

  off(event, cb) {
    const list = this._handlers.get(event);
    if (!list) return;
    const idx = list.indexOf(cb);
    if (idx >= 0) list.splice(idx, 1);
  }

  _emit(event, ...args) {
    const list = this._handlers.get(event);
    if (!list) return;
    for (const cb of list) {
      try {
        cb(...args);
      } catch (err) {
        console.error(`[InputController] handler for "${event}" failed:`, err);
      }
    }
  }

  // ── Key routing ───────────────────────────────────────

  _onKeyDown(e) {
    const t = e.target;
    // Never hijack keys while typing or while a browser modifier is held.
    if (
      t &&
      (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
    ) return;
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;

    const key = e.key;
    const control = t?.closest?.('button, a, select, [role="button"]');
    // Preserve native Space/Right Arrow activation/navigation on controls.
    // TAP remains the single advance control; Left Arrow goes back one step.
    if (control && control.id !== 'btn-tap' &&
        [' ', 'Spacebar', 'ArrowRight'].includes(key)) return;

    if (key === ' ' || key === 'Spacebar' || key === 'ArrowRight') {
      e.preventDefault();
      this._emit('tap');
    } else if (key === 'ArrowLeft') {
      e.preventDefault();
      this._emit('previous');
    } else if (key === 'r' || key === 'R') {
      this._emit('replay');
    } else if (key === 'p' || key === 'P') {
      this._emit('pause');
    } else if (key === 'm' || key === 'M') {
      this._emit('mute');
    } else if (key === 'f' || key === 'F') {
      e.preventDefault();
      this._emit('fullscreen');
    }
  }

  dispose() {
    window.removeEventListener('keydown', this._boundKeyDown);
    this._handlers.clear();
  }
}