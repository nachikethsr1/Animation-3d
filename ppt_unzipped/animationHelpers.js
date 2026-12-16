/**
 * THE LIVING PLANET — animationHelpers.js
 * Tiny pure utilities shared by scenes and the controller.
 */

/** Promise that resolves after `ms` milliseconds. */
export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Linear interpolation. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Clamp to [min, max]. */
export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/** Smoothstep — 0..1 → 0..1 with ease in/out. */
export function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/**
 * Frame-rate-independent damping.
 * Pulls `current` toward `target` smoothly without overshoot.
 * Use in update(dt): pos.x = damp(pos.x, target.x, 6, dt)
 */
export function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Await a GSAP tween or timeline.
 * Works whether or not the animation has already completed.
 */
export function awaitGsap(anim) {
  return new Promise((resolve) => {
    if (anim.progress && anim.progress() >= 1) {
      resolve();
      return;
    }
    anim.eventCallback('onComplete', resolve);
  });
}

/** Simple seeded PRNG — deterministic scenery generation for testing. */
export function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Choose a random item from an array. */
export function pick(arr, rng = Math.random) {
  return arr[Math.floor(rng() * arr.length)];
}

/** Random float in [min, max]. */
export function rand(min, max, rng = Math.random) {
  return min + rng() * (max - min);
}