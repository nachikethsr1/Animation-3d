/**
 * THE LIVING PLANET — renderer.js
 * Owns the single WebGLRenderer, the root THREE.Scene, and the
 * cinematic perspective camera. Handles resize, colour space,
 * tone mapping, and shadow config.
 *
 * One renderer. One scene. One camera. No duplicates anywhere else.
 */

import * as THREE from 'three';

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
    const dpr = Math.min(window.devicePixelRatio || 1, 2); // cap at 2 for perf

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false); // false: CSS already sizes the canvas
  }

  /** Called once per frame by SceneManager. */
  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}