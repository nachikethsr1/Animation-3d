/**
 * THE LIVING PLANET — animationDirector.js
 * Tracked GSAP timeline manager. Scenes use one instance to create
 * and clean up their timelines — so no orphaned tweens survive a
 * scene exit, and no two conflicting animations fight each other.
 *
 * Usage in a scene:
 *
 *   this.anim = new AnimationDirector();
 *
 *   // fire-and-forget tracked timeline
 *   const tl = this.anim.timeline();
 *   tl.to(obj.position, { y: 5, duration: 1 });
 *
 *   // or Promise-based
 *   await this.anim.play((tl) => {
 *     tl.to(cam.position, { z: 10, duration: 2 });
 *     tl.to(cam.position, { y: 4, duration: 1 }, '+=0');
 *   });
 *
 *   // on exit()
 *   this.anim.killAll();
 */

import { gsap } from 'gsap';

export class AnimationDirector {
  constructor() {
    this._timelines = new Set();
  }

  /** Create a tracked timeline (caller drives it). */
  timeline(options = {}) {
    const tl = gsap.timeline(options);
    this._timelines.add(tl);
    return tl;
  }

  /**
   * Promise-based convenience. `builder(tl)` adds tweens to the timeline;
   * the returned Promise resolves when the timeline completes.
   */
  play(builder, options = {}) {
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        ...options,
        onComplete: () => {
          this._timelines.delete(tl);
          if (options.onComplete) {
            try { options.onComplete(); } catch (e) { console.error(e); }
          }
          resolve();
        },
      });
      this._timelines.add(tl);
      if (typeof builder === 'function') builder(tl);
    });
  }

  /** Await an externally-created timeline. */
  await(tl) {
    return new Promise((resolve) => {
      this._timelines.add(tl);
      const existing = tl.eventCallback('onComplete');
      tl.eventCallback('onComplete', () => {
        this._timelines.delete(tl);
        if (existing) {
          try { existing(); } catch (e) { console.error(e); }
        }
        resolve();
      });
    });
  }

  kill(tl) {
    if (!tl) return;
    try { tl.kill(); } catch (e) {}
    this._timelines.delete(tl);
  }

  killAll() {
    for (const tl of this._timelines) {
      try { tl.kill(); } catch (e) {}
    }
    this._timelines.clear();
  }

  get count() {
    return this._timelines.size;
  }
}