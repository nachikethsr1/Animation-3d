/**
 * THE LIVING PLANET — sceneManager.js
 * Owns:
 *   - the single requestAnimationFrame loop (delta-time based)
 *   - the scene registry (key → scene instance)
 *   - the lifecycle of entering / exiting / disposing scenes
 *
 * Scenes follow a simple contract:
 *   enter(options)  → async — build / add objects to renderer.scene
 *   exit()          → async — stop timelines, tear down visuals
 *   dispose()       → sync  — release geometries/materials
 *   update(dt, t)   → sync  — per-frame animation (delta-time)
 *
 * The scene manager NEVER drives presentation logic. The
 * PresentationController decides which scene is active and when.
 */

export class SceneManager {
  constructor(renderer) {
    this.renderer = renderer;
    this.scenes = new Map();

    this.activeKey = null;
    this.activeScene = null;

    this._running = false;
    this._rafId = null;
    this._lastTime = 0;

    // Guards against overlapping scene switches triggered by rapid TAPs.
    this._transitioning = false;
  }

  // ── Registry ────────────────────────────────────────────

  register(key, scene) {
    if (this.scenes.has(key)) {
      console.warn(`[SceneManager] Replacing existing scene "${key}".`);
    }
    this.scenes.set(key, scene);
  }

  // ── Switching ───────────────────────────────────────────

  /**
   * Switch to a scene by key. Returns a Promise that resolves to true
   * when the new scene is fully entered, or false if the switch was
   * refused (transition in progress / unknown key / error).
   */
  async switchTo(key, options = {}) {
    if (this._transitioning) {
      console.warn(`[SceneManager] Ignoring switchTo("${key}") — already transitioning.`);
      return false;
    }

    const next = this.scenes.get(key);
    if (!next) {
      console.error(`[SceneManager] Scene "${key}" not registered.`);
      return false;
    }

    this._transitioning = true;

    try {
      // Exit + dispose active scene
      if (this.activeScene) {
        try {
          if (typeof this.activeScene.exit === 'function') {
            await this.activeScene.exit();
          }
        } catch (err) {
          console.error('[SceneManager] exit() error:', err);
        }
        try {
          if (typeof this.activeScene.dispose === 'function') {
            this.activeScene.dispose();
          }
        } catch (err) {
          console.error('[SceneManager] dispose() error:', err);
        }
      }

      // Clear root scene of any leftover children
      // (safety net — scenes should clean up themselves, but if one
      // forgot, we don't want junk visible in the next scene)
      this.renderer.scene.clear();

      this.activeKey = key;
      this.activeScene = next;

      if (typeof next.enter === 'function') {
        await next.enter(options);
      }

      return true;
    } catch (err) {
      console.error(`[SceneManager] Failed to switch to "${key}":`, err);
      // enter() may have created some objects before rejecting. Give the
      // scene a chance to release them, then detach any untracked leftovers.
      try {
        if (typeof next.exit === 'function') await next.exit();
      } catch (cleanupErr) {
        console.error(`[SceneManager] cleanup exit() error for "${key}":`, cleanupErr);
      }
      try {
        if (typeof next.dispose === 'function') next.dispose();
      } catch (cleanupErr) {
        console.error(`[SceneManager] cleanup dispose() error for "${key}":`, cleanupErr);
      }
      this.renderer.scene.clear();
      this.activeKey = null;
      this.activeScene = null;
      return false;
    } finally {
      this._transitioning = false;
    }
  }

  isTransitioning() { return this._transitioning; }
  getActiveKey() { return this.activeKey; }
  getActiveScene() { return this.activeScene; }

  // ── Render loop ─────────────────────────────────────────

  start() {
    if (this._running) return;
    this._running = true;
    this._lastTime = performance.now();
    this._loop();
  }

  stop() {
    this._running = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _loop() {
    if (!this._running) return;
    this._rafId = requestAnimationFrame(() => this._loop());

    const now = performance.now();
    // Cap delta so tab-switches / focus losses don't teleport animations.
    const dt = Math.min((now - this._lastTime) / 1000, 0.1);
    const elapsed = now / 1000;
    this._lastTime = now;

    if (this.activeScene && typeof this.activeScene.update === 'function') {
      try {
        this.activeScene.update(dt, elapsed);
      } catch (err) {
        console.error('[SceneManager] update() error:', err);
      }
    }

    this.renderer.render();
  }
}