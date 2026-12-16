/**
 * THE LIVING PLANET — renderer.js
 * Owns the single WebGLRenderer, the root THREE.Scene, and the
 * cinematic perspective camera. Handles resize, colour space,
 * tone mapping, and shadow config.
 *
 * One renderer. One scene. One camera. No duplicates anywhere else.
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

    // ── Resize ──────────────────────────────────────────────
    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize, { passive: true });
    this._onResize();
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = getQuality().dpr;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false); // false: CSS already sizes the canvas
  }

  /** Called once per frame by SceneManager. */
  render() {
    if (this._contextLost) return;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}