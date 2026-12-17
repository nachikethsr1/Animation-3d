/**
 * THE LIVING PLANET — renderer.js
 * Owns the single WebGLRenderer, the root THREE.Scene, and the
 * cinematic perspective camera. Handles resize, colour space,
 * tone mapping, and shadow config.
 *
 * One renderer, one canvas, one scene, one central loop. Most scenes use
 * the cinematic camera; the regional comparison registers three cameras
 * that render into equal scissored viewports on that same renderer.
 */

import * as THREE from 'three';
import { detectQuality, getQuality } from './qualityManager.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;

    // ── WebGL renderer ──────────────────────────────────────
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });

    // Colour-space-correct pipeline + cinematic tone mapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    // Soft shadows
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.setClearColor(0x000000, 1);

    // Detect device tier once, from the real GL context
    detectQuality(this.renderer.getContext());

    // Context-loss safety: stop issuing GL calls until the browser restores
    // the context, then rebuild the complete scene from a clean page state.
    this._contextLost = false;
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this._contextLost = true;
      console.warn('[Renderer] WebGL context lost — waiting for restore.');
    }, false);
    this.canvas.addEventListener('webglcontextrestored', () => {
      this._contextLost = false;
      window.location.reload();
    }, false);

    // ── Root scene ──────────────────────────────────────────
    // Each scene module adds/removes its own children here on enter/exit.
    // The scene keeps zero persistent children of its own so no stale
    // objects can leak between scenes.
    this.scene = new THREE.Scene();

    // ── Cinematic perspective camera ────────────────────────
    // fov 50 gives a natural, slightly telephoto-feeling "documentary" look.
    // near/far tuned for a scene scale of ~1–300 units.
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
    this.camera.position.set(0, 30, 40);
    this.camera.lookAt(0, 0, 0);

    // Optional scene-owned cameras, rendered through the same WebGLRenderer.
    this._viewportViews = null;
    this._viewportSize = new THREE.Vector2();

    // ── Resize ──────────────────────────────────────────────
    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize, { passive: true });
    this._onResize();
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = getQuality().dpr;

    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false); // false: CSS already sizes the canvas
    this._updateViewportCameraAspects(w, h);
  }

  /**
   * Register cameras that render the shared root scene into equal viewports.
   */
  setViewportCameras(cameras = null) {
    const views = Array.isArray(cameras)
      ? cameras.filter((camera) => camera?.isCamera).map((camera) => ({ scene: this.scene, camera }))
      : null;
    this.setViewportViews(views);
  }

  /**
   * Register scene/camera pairs for shared-renderer panels. This lets the
   * original regional scenes retain their own backgrounds, fog, and lights
   * without creating extra WebGLRenderers or animation loops.
   */
  setViewportViews(views = null) {
    this._viewportViews = Array.isArray(views)
      ? views.filter((view) => view?.scene?.isScene && view?.camera?.isCamera)
      : null;
    if (!this._viewportViews?.length) this._viewportViews = null;
    this._updateViewportCameraAspects();
  }

  _updateViewportCameraAspects(width = 0, height = 0) {
    if (!this._viewportViews?.length) return;

    if (!(width > 0 && height > 0)) {
      const size = this.renderer.getSize(this._viewportSize);
      width = size.x;
      height = size.y;
    }
    if (!(width > 0 && height > 0)) return;

    const count = this._viewportViews.length;
    const aspect = (width / count) / height;
    for (const { camera } of this._viewportViews) {
      if (!camera.isPerspectiveCamera) continue;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
  }

  /** Called once per frame by SceneManager. */
  render() {
    if (this._contextLost) return;

    const views = this._viewportViews;
    if (!views?.length) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const size = this.renderer.getSize(this._viewportSize);
    const width = Math.floor(size.x);
    const height = Math.floor(size.y);
    if (width < 1 || height < 1) return;

    this.renderer.setScissorTest(true);
    try {
      views.forEach(({ scene, camera }, index) => {
        const x = Math.round((index * width) / views.length);
        const right = Math.round(((index + 1) * width) / views.length);
        const panelWidth = Math.max(1, right - x);

        this.renderer.setViewport(x, 0, panelWidth, height);
        this.renderer.setScissor(x, 0, panelWidth, height);
        this.renderer.render(scene || this.scene, camera);
      });
    } finally {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, width, height);
    }
  }

  dispose() {
    this.setViewportViews(null);
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}