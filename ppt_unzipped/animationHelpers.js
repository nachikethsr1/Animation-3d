/**
 * THE LIVING PLANET — animationHelpers.js
 * Small utilities shared by scenes and the presentation controller.
 */
let _animationPaused = false;
const _pendingDelays = new Set();

/** Freeze/resume Promise delays alongside the application animation clock. */
export function setAnimationPaused(paused) {
  const next = Boolean(paused);
  if (next === _animationPaused) return;
  _animationPaused = next;
  for (const waiter of _pendingDelays) next ? waiter.pause() : waiter.resume();
}

/** Promise that resolves after `ms` active (not paused) milliseconds. */
export function delay(ms) {
  return new Promise((resolve) => {
    let remaining = Math.max(0, Number(ms) || 0);
    let timer = null;
    let startedAt = 0;
    let settled = false;
    const now = () => globalThis.performance?.now?.() ?? Date.now();
    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      _pendingDelays.delete(waiter);
      resolve();
    };
    const schedule = () => {
      if (settled || _animationPaused || timer !== null) return;
      if (remaining <= 0) { finish(); return; }
      startedAt = now();
      timer = setTimeout(() => {
        remaining = Math.max(0, remaining - (now() - startedAt));
        timer = null;
        finish();
      }, remaining);
    };
    const waiter = {
      pause() {
        if (timer === null || settled) return;
        clearTimeout(timer);
        timer = null;
        remaining = Math.max(0, remaining - (now() - startedAt));
      },
      resume: schedule,
    };
    _pendingDelays.add(waiter);
    schedule();
  });
}

export function lerp(a, b, t) { return a + (b - a) * t; }
export function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
export function smoothstep(t) { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); }
export function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}
export function awaitGsap(anim) {
  return new Promise((resolve) => {
    if (anim.progress && anim.progress() >= 1) { resolve(); return; }
    anim.eventCallback('onComplete', resolve);
  });
}
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
export function pick(arr, rng = Math.random) { return arr[Math.floor(rng() * arr.length)]; }
export function rand(min, max, rng = Math.random) { return min + rng() * (max - min); }
