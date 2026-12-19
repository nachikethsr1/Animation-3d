/**
 * THE LIVING PLANET — openingScene.js
 * The cinematic aerial forest reveal.
 *
 * Flow (driven by PresentationController):
 *   1. enter()  — build forest + mountain + lights + fog, position camera
 *   2. (presenter speaks over the scene)
 *   3. TAP → playStep('MOUNTAIN_DISAPPEAR')
 *        · mountain dissolve (2.5 s) + particle burst
 *        · EXACT 2.0 s hold after dissolve completes
 *        · resolves — controller then fades to white in 1.0 s
 *   4. EXPLORE (controller handles button + fade to black → Scene 1)
 *
 * The camera has a very subtle vertical bob so the scene feels alive
 * without ever moving the composition.
 */

import * as THREE from 'three';
import { createForest } from './forestModel.js';
import { createMountain } from './mountainModel.js';
import { AnimationDirector } from './animationDirector.js';
import { getQuality } from './qualityManager.js';
import { delay } from './animationHelpers.js';

// Camera / framing constants (well-composed aerial angle)
const CAMERA_POS = new THREE.Vector3(10, 58, 68);
const CAMERA_LOOKAT = new THREE.Vector3(-12, 12, -18);
const CAMERA_BOB_AMPLITUDE = 0.7;
const CAMERA_BOB_SPEED = 0.25;

const MOUNTAIN_POS = new THREE.Vector3(-30, 0, -40);
const MOUNTAIN_FLATTEN_RADIUS = 40;

const FOG_COLOR = 0xb4c8d8;

export class OpeningScene {
  constructor({ app, renderer, sceneManager, audioManager, controller }) {
    this.app = app;
    this.renderer = renderer;
    this.sceneManager = sceneManager;
    this.audioManager = audioManager;
    this.controller = controller;

    this.anim = new AnimationDirector();

    this.forest = null;
    this.mountain = null;
    this.lights = [];

    this._cameraBaseY = CAMERA_POS.y;
    this._elapsed = 0;
  }

  // ── Enter ─────────────────────────────────────────────

  async enter() {
    const scene = this.renderer.scene;
    const camera = this.renderer.camera;

    // ── Fog + background (atmospheric depth) ───────────
    scene.background = new THREE.Color(FOG_COLOR);
    scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0042);

    // ── Lights ─────────────────────────────────────────
    const sun = new THREE.DirectionalLight(0xfff1d6, 1.35);
    sun.position.set(70, 110, 50);
    sun.target.position.set(0, 0, -20);
    sun.castShadow = true;
    const SHADOW_SIZE = getQuality().shadowMapSize;
    sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 300;
    sun.shadow.camera.left = -110;
    sun.shadow.camera.right = 110;
    sun.shadow.camera.top = 110;
    sun.shadow.camera.bottom = -110;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.4;

    // Cool rim from behind the range — sculpts the snow peak
    const rim = new THREE.DirectionalLight(0xa8c8ff, 0.55);
    rim.position.set(-80, 45, -110);
    rim.target.position.copy(MOUNTAIN_POS);

    const hemi = new THREE.HemisphereLight(0x9fc0e0, 0x3a4a2a, 0.6);
    const ambient = new THREE.AmbientLight(0xfff4e0, 0.16);

    scene.add(sun, sun.target, rim, rim.target, hemi, ambient);
    this.lights = [sun, sun.target, rim, rim.target, hemi, ambient];

    // ── Forest (built with mountain-flattening) ────────
    this.forest = createForest({
      size: 200,
      segments: 90,
      seed: 3,
      mountainPosition: MOUNTAIN_POS,
      mountainFlattenRadius: MOUNTAIN_FLATTEN_RADIUS,
      treeCount: 260,
    });
    scene.add(this.forest.group);

    // ── Mountain ───────────────────────────────────────
    this.mountain = createMountain({
      seed: 7,
      position: MOUNTAIN_POS.clone(),
    });
    scene.add(this.mountain.group);

    // ── Camera framing ─────────────────────────────────
    camera.position.copy(CAMERA_POS);
    camera.lookAt(CAMERA_LOOKAT);
    camera.fov = 50;
    camera.updateProjectionMatrix();

    this._cameraBaseY = CAMERA_POS.y;
    this._elapsed = 0;

    // ── Ambience ───────────────────────────────────────
    this.audioManager.startAmbience('forest');
    // High-altitude air layer under the forest — the aerial view breathes
    this.audioManager.startAmbience('wind');
    this.audioManager.setAmbienceLevel('wind', 0.5);
  }

  // ── TAP step ──────────────────────────────────────────

  async playStep(stepId) {
    if (stepId === 'MOUNTAIN_DISAPPEAR') {
      await this._mountainDisappear();
    }
  }

  async _mountainDisappear() {
    if (!this.mountain) return;

    // Disintegration sound
    this.audioManager.play('disintegration', { duration: 2.5 });

    // ── Dissolve (2.5 s) ───────────────────────────────
    await this.mountain.dissolve({ duration: 2.5 });

    // ── EXACT 2.0 s hold after the mountain is gone ────
    // The 2-second hold starts after the mountain has COMPLETELY
    // disappeared — not when the button was pressed.
    await delay(2000);
  }

  // ── Per-frame update ─────────────────────────────────

  update(dt, t) {
    this._elapsed += dt;
    const camera = this.renderer.camera;
    const bob = Math.sin(this._elapsed * CAMERA_BOB_SPEED) * CAMERA_BOB_AMPLITUDE;
    const drift = Math.sin(this._elapsed * 0.11) * 0.6;
    camera.position.y = this._cameraBaseY + bob;
    camera.position.x = CAMERA_POS.x + drift;
    camera.lookAt(CAMERA_LOOKAT);
    this.forest?.update(dt, this._elapsed);
    this.mountain?.update(dt);
  }

  async exit() {
    this.audioManager.stopAllAmbience();
    this.anim.killAll();

    const scene = this.renderer.scene;

    if (this.forest?.group) scene.remove(this.forest.group);
    if (this.mountain?.group) scene.remove(this.mountain.group);

    for (const light of this.lights) {
      scene.remove(light);
      if (light.target && light.target !== light) scene.remove(light.target);
    }

    scene.fog = null;
    scene.background = null;

    // Reset camera to a neutral position — next scene will set its own
    this.renderer.camera.position.set(0, 30, 40);
    this.renderer.camera.lookAt(0, 0, 0);
  }

  dispose() {
    this.forest?.dispose();
    this.mountain?.dispose();
    this.forest = null;
    this.mountain = null;
    this.lights = [];
  }
}