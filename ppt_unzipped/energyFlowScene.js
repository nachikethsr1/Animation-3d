/**
 * THE LIVING PLANET — energyFlowScene.js
 * Scene 1: ENERGY FLOW
 *
 * The recovered Gemini grassland frames the original four-tier energy pyramid:
 *   1. Producers capture sunlight; the original plants remain visible.
 *   2. The original deer model approaches and grazes on a ground-level patch.
 *   3. The original tiger approaches, jumps to contact, and the deer falls.
 *   4. The original T-Rex arrives atop the pyramid and continuously roars.
 *
 * Predation remains non-graphic, and a note distinguishes the prehistoric
 * illustrative T-Rex from modern tigers and deer.
 */

import * as THREE from 'three';
import { gsap } from 'gsap';
import { createDeer } from './deerModel.js';
import { createTiger } from './tigerModel.js';
import { createDinosaur } from './dinosaurModel.js';
import { AnimationDirector } from './animationDirector.js';
import { getQuality } from './qualityManager.js';
import { getLabelTexture } from './labelFactory.js';
import { delay, damp } from './animationHelpers.js';
import { disposeObject } from './disposeUtils.js';
import { createContactShadow } from './contactShadow.js';
import { createPrehistoricTerrain } from './prehistoricTerrain.js';
import { PYRAMID_SPECS, buildEnergyPyramid, buildProducersLevel } from './energyPyramidGeometry.js';

// ── Colour palette ────────────────────────────────────────────
const BG_COLOR       = 0xefeae0;      // warm off-white
const TIER_TOPS      = [0x4a6a2a, 0x6b8a3a, 0x8a9a4a, 0x9aaa5a];
const TIER_SIDES     = [0xd8cfb8, 0xc8bfa8, 0xb8af98, 0xa8a088];
const TITLE_COLOR    = '#2a241a';

// ── Pyramid constants ─────────────────────────────────────────
const PYRAMID = {
  tiers: PYRAMID_SPECS.map((spec, index) => ({
    size: spec.width,
    width: spec.width,
    depth: spec.depth,
    height: spec.height,
    y: PYRAMID_SPECS.slice(0, index).reduce((sum, tier) => sum + tier.height, 0),
    label: spec.label,
  })),
};

// ── Camera waypoints ──────────────────────────────────────────
const CAM = {
  overview:    { pos: new THREE.Vector3(0, 16, 37),  look: new THREE.Vector3(0, 3, -7) },
  plants:      { pos: new THREE.Vector3(0, 14, 35),   look: new THREE.Vector3(-2.5, 3.0, -7) },
  deer:        { pos: new THREE.Vector3(0, 8, 19),    look: new THREE.Vector3(-3.7, 1.0, 6.2) },
  tiger:       { pos: new THREE.Vector3(0, 7, 17),    look: new THREE.Vector3(-3.7, 1.0, 5.7) },
  dinosaur:    { pos: new THREE.Vector3(0, 12, 8),    look: new THREE.Vector3(0, 6.2, -17.5) },
  complete:    { pos: new THREE.Vector3(0, 16, 37),   look: new THREE.Vector3(0, 3, -7) },
};

// ──────────────────────────────────────────────────────────────

export class EnergyFlowScene {
  constructor({ app, renderer, sceneManager, audioManager, controller }) {
    this.app = app;
    this.renderer = renderer;
    this.sceneManager = sceneManager;
    this.audioManager = audioManager;
    this.controller = controller;

    this.anim = new AnimationDirector();

    this.terrain = null;
    this.pyramidGroup = null;
    this.plants = [];
    this.feedingVegetation = null;
    this.deer = null;
    this.deerMotionRoot = null;
    this.deerContactShadow = null;
    this.tiger = null;
    this.dinosaur = null;
    this._attackPhase = 'idle';
    this.sunlightRays = null;
    this.arrows = [];
    this.lights = [];

    this._labels = new Map(); // id → { el, worldPos }
    this._energyLabels = new Map();
    this._scienceNoteEl = null;

    this._cameraPos = CAM.overview.pos.clone();
    this._cameraLook = CAM.overview.look.clone();
    this._cameraTarget = { pos: CAM.overview.pos.clone(), look: CAM.overview.look.clone() };

    this._elapsed = 0;
    this._pedestals = {};
    this._shakeAmp = 0;
    this._shakeDecay = 0;
  }

  // ── Enter ─────────────────────────────────────────────

  async enter() {
    const scene = this.renderer.scene;
    const camera = this.renderer.camera;

    // Use the recovered Gemini grassland as Scene 1's main environment.
    // The existing energy-scene lights are retained over the source terrain.
    this.terrain = createPrehistoricTerrain({ qualityScale: getQuality().foliageScale });
    scene.add(this.terrain.group);
    scene.background = new THREE.Color(this.terrain.config.fogColor);
    scene.fog = new THREE.FogExp2(this.terrain.config.fogColor, this.terrain.config.fogDensity);

    // ── Lights ────────────────────────────────────────
    const sun = new THREE.DirectionalLight(0xfff4dd, 1.25);
    sun.position.set(18, 30, 14);
    sun.castShadow = true;
    const SHADOW_SIZE = getQuality().shadowMapSize;
    sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 80;
    sun.shadow.camera.left = -25;
    sun.shadow.camera.right = 25;
    sun.shadow.camera.top = 25;
    sun.shadow.camera.bottom = -25;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.3;
    sun.target.position.set(0, 3, 0);

    // Cool fill + warm rim give the pyramid dimensional modelling
    const fill = new THREE.DirectionalLight(0xbfd4e6, 0.4);
    fill.position.set(-16, 20, -8);
    fill.target.position.set(0, 3, 0);
    const rim = new THREE.DirectionalLight(0xffd9a0, 0.5);
    rim.position.set(0, 14, -26);
    rim.target.position.set(0, 4, 0);

    const hemi = new THREE.HemisphereLight(0xfff2d8, 0x7a6a4a, 0.6);
    const ambient = new THREE.AmbientLight(0xffffff, 0.22);

    scene.add(sun, sun.target, fill, fill.target, rim, rim.target, hemi, ambient);
    this.lights = [sun, sun.target, fill, fill.target, rim, rim.target, hemi, ambient];

    // ── Pyramid ───────────────────────────────────────
    this._buildPyramid();

    // ── Plants on tier 1 top surface (y = 1.5) ────────
    this._buildPlants();

    // ── Camera ────────────────────────────────────────
    camera.position.copy(CAM.overview.pos);
    camera.lookAt(CAM.overview.look);
    camera.fov = 48;
    camera.updateProjectionMatrix();

    this._cameraPos.copy(CAM.overview.pos);
    this._cameraLook.copy(CAM.overview.look);
    this._cameraTarget.pos.copy(CAM.overview.pos);
    this._cameraTarget.look.copy(CAM.overview.look);

    this._elapsed = 0;

    // No animals yet — they enter on TAP
    // Barely-there air bed so the diagram space never feels dead
    this.audioManager.startAmbience('wind');
    this.audioManager.setAmbienceLevel('wind', 0.3);
  }

  // ── Pyramid geometry ──────────────────────────────────

  _buildPyramid() {
    const built = buildEnergyPyramid(this.renderer.scene);
    this.pyramidGroup = built.pyramidGroup;
    this.pyramidGroup.position.set(0, this.terrain.getTerrainHeight(0, -18), -18);
    this.pyramidGroup.updateMatrixWorld(true);
    this._pyramidLevels = built.levelMeshes;
    this._levelTopHeights = built.levelTopHeights;
    this._pedestals = Object.fromEntries(PYRAMID.tiers.map((tier, index) => [`tier${index}`, tier]));

    // Keep the existing application label language on the original Gemini tiers.
    built.levelMeshes.forEach(({ tierGroup }, index) => {
      const tier = PYRAMID.tiers[index];
      const texture = this._makeLabelTexture(tier.label);
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(tier.size * 0.62, 4.5), 0.58),
        new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
      );
      label.position.set(0, tier.height * 0.54, tier.depth / 2 + 0.035);
      tierGroup.add(label);
    });
  }

  _makeLabelTexture(text) {
    return getLabelTexture(text, {
      font: '600 40px "Inter", system-ui, sans-serif',
      color: '#3a3226',
      letterSpacing: '6px',
    });
  }

  // ── Plants on the bottom tier ─────────────────────────

  _buildPlants() {
    const topY = this._levelTopHeights[0];
    const sourceProducers = buildProducersLevel(
      topY,
      PYRAMID_SPECS[0].width,
      PYRAMID_SPECS[0].depth
    );
    this.producerGroup = sourceProducers.group;
    this.pyramidGroup.add(this.producerGroup);
    this.plants = sourceProducers.swayPivots.map(({ pivot, phase, amp }) => ({
      group: pivot,
      phase,
      amp,
    }));

    // Reuse a few of the original pyramid producer models as a ground-level
    // feeding patch so the deer can visibly approach and graze in the terrain.
    this.feedingVegetation = new THREE.Group();
    this.feedingVegetation.name = 'OriginalPyramidProducerFeedingPatch';
    const patchX = -4.5;
    const patchZ = 8.0;
    this.feedingVegetation.position.set(patchX, this.terrain.getTerrainHeight(patchX, patchZ), patchZ);
    this.renderer.scene.add(this.feedingVegetation);
    const patchLayout = [
      [-1.0, -0.45], [0.0, -0.5], [1.0, -0.45],
      [-0.7, 0.35], [0.35, 0.35], [1.15, 0.4],
      [-0.9, 1.05], [0.1, 1.1], [1.0, 1.0],
    ];
    const patchSourceIndices = [0, 4, 8, 12, 16, 20, 24, 28, 32];
    patchSourceIndices.forEach((sourceIndex, index) => {
      const plant = sourceProducers.swayPivots[sourceIndex]?.pivot;
      if (!plant) return;
      this.producerGroup.remove(plant);
      plant.position.set(patchLayout[index][0], 0, patchLayout[index][1]);
      this.feedingVegetation.add(plant);
    });
  }


  // ── TAP steps ─────────────────────────────────────────

  async playStep(stepId) {
    switch (stepId) {
      case 'ZOOM_TO_PLANTS': return this._zoomToPlants();
      case 'SHOW_DEER':      return this._showDeer();
      case 'SHOW_TIGER':     return this._showTiger();
      case 'SHOW_DINOSAUR':  return this._showDinosaur();
    }
  }

  // ── Step 1: zoom to plants + sunlight ─────────────────

  async _zoomToPlants() {
    this._moveCamera(CAM.plants, 2.0);

    // Sunlight rays — a translucent cone directed onto the ground-level
    // producer patch and the visible plants on the original pyramid.
    this.sunlightRays = this._buildSunlightRays();
    this.sunlightRays.group.position.copy(this.feedingVegetation.position);
    this.renderer.scene.add(this.sunlightRays.group);

    gsap.fromTo(
      this.sunlightRays.material,
      { opacity: 0 },
      { opacity: 0.35, duration: 1.2, ease: 'power2.out' }
    );

    this.audioManager.play('transition');

    // Slight sway on all plants — tracked so exit() can kill the
    // infinite tweens (otherwise GSAP pins the plant objects forever)
    this._swayTweens = [];
    for (const p of this.plants) {
      this._swayTweens.push(gsap.to(p.group.rotation, {
        z: 0.05,
        duration: 1.5,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
      }));
    }

    await delay(2000);
  }

  _buildSunlightRays() {
    // A cone of light from high above, translucent, warm yellow
    const geo = new THREE.ConeGeometry(8, 22, 16, 1, true);
    geo.translate(0, 11, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff2b0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.3, 0);

    const group = new THREE.Group();
    group.add(mesh);
    return { group, mesh, material: mat };
  }

  // ── Step 2: deer enters and grazes ────────────────────

  async _showDeer() {
    this._moveCamera(CAM.deer, 1.5);
    this.deer = createDeer();
    this.deer.setWalkInPlace(true);

    const start = { x: -1.7, z: 4.5 };
    const target = { x: -4.5, z: 6.6 };
    const startGround = this.terrain.getTerrainHeight(start.x, start.z);
    const targetGround = this.terrain.getTerrainHeight(target.x, target.z);
    const pivotHeight = 0.85;
    this.deerMotionRoot = new THREE.Group();
    this.deerMotionRoot.name = 'DeerTerrainMotionRoot';
    this.deerMotionRoot.position.set(start.x, startGround + pivotHeight, start.z);
    this.deerMotionRoot.add(this.deer.group);
    this.deer.group.position.y = -pivotHeight;
    this.deer.group.rotation.y = Math.atan2(target.x - start.x, target.z - start.z);
    this.renderer.scene.add(this.deerMotionRoot);

    this.deerContactShadow = createContactShadow(1.1);
    this.deerContactShadow.position.set(start.x, startGround + 0.015, start.z);
    this.renderer.scene.add(this.deerContactShadow);

    this._attackPhase = 'deer-approaching-plants';
    this.deer.setWalk(1);
    this.audioManager.play('transition');
    await new Promise((resolve) => {
      gsap.to(this.deerMotionRoot.position, {
        x: target.x,
        y: targetGround + pivotHeight,
        z: target.z,
        duration: 2.8,
        ease: 'power2.inOut',
        onComplete: resolve,
      });
    });

    this.deer.setWalk(0);
    await new Promise((resolve) => {
      gsap.to(this.deer.group.rotation, {
        y: 0,
        duration: 0.55,
        ease: 'power2.inOut',
        onComplete: resolve,
      });
    });
    this.deer.setGrazing(true);
    this._attackPhase = 'deer-eating-plants';
    this.audioManager.play('step');
    await delay(1700);
  }

  // ── Step 3: tiger enters (non-graphic predation) ──────

  async _showTiger() {
    this._moveCamera(CAM.tiger, 1.5);
    if (!this.deer || !this.deerMotionRoot) return;

    this.tiger = createTiger();
    this.tiger.group.scale.setScalar(0.68);
    this.tiger.group.rotation.y = 0; // Gemini model faces along +Z, toward the deer.
    this.tiger.setWalkInPlace(true);
    const deerX = this.deerMotionRoot.position.x;
    const deerZ = this.deerMotionRoot.position.z;
    const start = { x: deerX + 5.0, z: deerZ - 6.0 };
    const approach = { x: deerX, z: deerZ - 2.7 };
    const localBounds = new THREE.Box3().setFromObject(this.tiger.group);
    const startGround = this.terrain.getTerrainHeight(start.x, start.z);
    const approachGround = this.terrain.getTerrainHeight(approach.x, approach.z);
    this.tiger.group.position.set(start.x, startGround - localBounds.min.y, start.z);
    this.renderer.scene.add(this.tiger.group);

    this._attackPhase = 'tiger-approaching';
    this.tiger.setWalk(1);
    this.audioManager.play('transition');
    await new Promise((resolve) => {
      gsap.to(this.tiger.group.position, {
        x: approach.x,
        y: approachGround - localBounds.min.y,
        z: approach.z,
        duration: 2.7,
        ease: 'power2.inOut',
        onComplete: resolve,
      });
    });

    this.tiger.setWalk(0);
    this.tiger.group.rotation.y = 0;
    this.tiger.playJump();
    this._attackPhase = 'tiger-jumping-at-deer';
    this.audioManager.play('growl');

    // The source tiger animator's jump lasts 0.8s. Keep the deer upright until
    // that motion completes and its bounds physically intersect the deer.
    await delay(0.84);
    this.tiger.setCrouch(false); // Freeze the source jump at its landing pose/position.
    this.tiger.group.updateWorldMatrix(true, true);
    this.deerMotionRoot.updateWorldMatrix(true, true);
    const tigerBox = new THREE.Box3().setFromObject(this.tiger.group);
    const deerBox = new THREE.Box3().setFromObject(this.deer.group);
    this._attackContact = tigerBox.intersectsBox(deerBox);
    if (!this._attackContact) {
      // Finish only the final small contact distance after the actual jump has
      // carried the tiger most of the way; never hide or pre-drop the deer.
      const targetCenterZ = deerBox.min.z - (tigerBox.max.z - this.tiger.group.position.z) + 0.08;
      await new Promise((resolve) => gsap.to(this.tiger.group.position, {
        z: targetCenterZ,
        duration: 0.22,
        ease: 'power1.out',
        onComplete: resolve,
      }));
      this.tiger.group.updateWorldMatrix(true, true);
      this._attackContact = new THREE.Box3().setFromObject(this.tiger.group)
        .intersectsBox(new THREE.Box3().setFromObject(this.deer.group));
    }

    this._attackPhase = this._attackContact ? 'tiger-contact' : 'tiger-landed-near-deer';
    await this._fallDeer();
    this._attackPhase = 'tiger-beside-fallen-deer';
    this.audioManager.play('step');
    await delay(900);
  }

  async _fallDeer() {
    if (!this.deer || !this.deerMotionRoot) return;
    this._attackPhase = 'deer-falling-after-contact';
    this.deer.setGrazing(false);
    this.deer.setWalk(0);
    const groundY = this.terrain.getTerrainHeight(
      this.deerMotionRoot.position.x,
      this.deerMotionRoot.position.z
    );
    await new Promise((resolve) => {
      gsap.timeline({
        onComplete: () => {
          this.deerMotionRoot.updateWorldMatrix(true, true);
          const fallenBounds = new THREE.Box3().setFromObject(this.deer.group);
          this.deerMotionRoot.position.y += groundY - fallenBounds.min.y;
          this.deerMotionRoot.updateWorldMatrix(true, true);
          this.deer.state.fallen = true;
          resolve();
        },
      })
        .to(this.deerMotionRoot.rotation, { z: 1.22, x: -0.16, duration: 0.78, ease: 'power2.in' }, 0)
        .to(this.deerMotionRoot.position, { y: groundY + 0.72, duration: 0.78, ease: 'power2.in' }, 0);
    });
    this._attackPhase = 'deer-fallen';
  }

  _buildFoliageScreen(position = new THREE.Vector3(0, 3.5, 0.5)) {
    // A soft leaf cluster briefly occludes the deer without graphic detail.
    const group = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(1.8, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x3a5a2a,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(position);
    group.add(mesh);
    return { group, mesh, material: mat };
  }

  // ── Step 4: dinosaur reveal ───────────────────────────

  async _showDinosaur() {
    this._moveCamera(CAM.dinosaur, 1.2);
    this.dinosaur = createDinosaur(this.renderer.scene);
    const tier4TopY = this.pyramidGroup.position.y + this._levelTopHeights[3];
    const pyramidZ = this.pyramidGroup.position.z;
    this.dinosaur.group.rotation.y = Math.PI * 0.25;
    this.dinosaur.group.scale.setScalar(0.92);
    const dinosaurBounds = new THREE.Box3().setFromObject(this.dinosaur.group);
    const dinosaurBaseY = tier4TopY - dinosaurBounds.min.y;
    const targetZ = pyramidZ + 0.2;
    this.dinosaur.group.position.set(5.8, dinosaurBaseY, targetZ);
    this.dinosaur.group.userData.baseY = dinosaurBaseY;
    this.renderer.scene.add(this.dinosaur.group);

    this._shakeCamera(0.35, 0.8);
    this.audioManager.play('flashImpact');
    this.dinosaur.setWalk(1);
    await new Promise((resolve) => {
      gsap.to(this.dinosaur.group.position, {
        x: 0,
        duration: 2.1,
        ease: 'power2.out',
        onComplete: resolve,
      });
    });
    this.dinosaur.setWalk(0);
    await delay(900);
    this.dinosaur.group.updateWorldMatrix(true, true);
    const settledDinosaurBounds = new THREE.Box3().setFromObject(this.dinosaur.group);
    this.dinosaur.group.position.y += tier4TopY - settledDinosaurBounds.min.y + 0.012;
    const dinoShadow = createContactShadow(2.1);
    dinoShadow.position.set(0, tier4TopY + 0.015, targetZ);
    this.renderer.scene.add(dinoShadow);
    this._dinosaurShadow = dinoShadow;

    // Keep replaying the original Gemini jaw/head roar cycle until the scene
    // exits (the next TAP advances to Geographical Regions).
    await delay(250);
    this._shakeCamera(0.7, 1.8);
    this.audioManager.play('roar');
    this.dinosaur.setRoarLoop(true);
    this._attackPhase = 'trex-repeating-roar';
    this._addScienceNote();
    await delay(1200);
  }

  // ── Step 5: energy transfer animation ─────────────────

  async _energyTransfer() {
    // Zoom out to full pyramid
    this._moveCamera(CAM.complete, 2.0);
    await delay(2000);

    // ── Highlight plant, show 1000 ───────────────────────
    const plant = this.plants[0];
    const plantWorld = this._worldPos(plant.group);
    this._highlight(plant.group);
    const label1 = this._addEnergyLabel('1000', plantWorld.clone().add(new THREE.Vector3(0, 2.2, 0)));
    this.audioManager.play('tapClick');
    await delay(900);

    // Deer eats plant — deer now returns to visible (was hidden by predation)
    // Actually we leave the deer hidden — for the energy animation we use the
    // pyramid as an abstract flow diagram. We show arrows between tiers, not
    // the actual animals eating each other again.
    // So: highlight tier 1, arrow up to tier 2, change number to 500.

    // ── Arrow tier 1 → 2, 500 ────────────────────────────
    const a1 = this._buildArrow(
      new THREE.Vector3(0, 2.5, 0),
      new THREE.Vector3(0, 4.0, 0)
    );
    this.pyramidGroup.add(a1.group);
    this.arrows.push(a1);
    await this._animateArrow(a1);

    // Fade 1000 → 500 via number swap
    await delay(400);
    label1.el.style.opacity = '0';
    const label2 = this._addEnergyLabel('500', new THREE.Vector3(0, 5.5, 0));
    this.audioManager.play('tapClick');
    await delay(900);

    // ── Arrow tier 2 → 3, 100 ────────────────────────────
    const a2 = this._buildArrow(
      new THREE.Vector3(0, 5.5, 0),
      new THREE.Vector3(0, 7.0, 0)
    );
    this.pyramidGroup.add(a2.group);
    this.arrows.push(a2);
    await this._animateArrow(a2);

    await delay(400);
    label2.el.style.opacity = '0';
    const label3 = this._addEnergyLabel('100', new THREE.Vector3(0, 8.5, 0));
    this.audioManager.play('tapClick');
    await delay(900);

    // ── Arrow tier 3 → 4, 50 ─────────────────────────────
    const a3 = this._buildArrow(
      new THREE.Vector3(0, 8.5, 0),
      new THREE.Vector3(0, 10.0, 0)
    );
    this.pyramidGroup.add(a3.group);
    this.arrows.push(a3);
    await this._animateArrow(a3);

    await delay(400);
    label3.el.style.opacity = '0';
    const label4 = this._addEnergyLabel('50', new THREE.Vector3(0, 11.5, 0));
    this.audioManager.play('tapClick');

    await delay(1500);

    // Store labels for later cleanup
    this._energyLabels.set('1000', label1);
    this._energyLabels.set('500',  label2);
    this._energyLabels.set('100',  label3);
    this._energyLabels.set('50',   label4);
  }

  _buildArrow(from, to) {
    const direction = new THREE.Vector3().subVectors(to, from);
    const length = direction.length();
    const midpoint = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);

    // Cylinder shaft + cone tip
    const shaftGeo = new THREE.CylinderGeometry(0.08, 0.08, length * 0.85, 6);
    shaftGeo.translate(0, length * 0.85 / 2, 0);
    const tipGeo = new THREE.ConeGeometry(0.22, length * 0.15, 8);
    tipGeo.translate(0, length * 0.85 + length * 0.15 / 2, 0);

    const mat = new THREE.MeshBasicMaterial({
      color: 0xc0582a,
      transparent: true,
      opacity: 0,
    });

    const group = new THREE.Group();
    group.add(new THREE.Mesh(shaftGeo, mat));
    group.add(new THREE.Mesh(tipGeo, mat));

    // Orient the arrow so it points from → to
    group.position.copy(from);
    group.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.clone().normalize()
    );

    return { group, material: mat, shaftGeo, tipGeo, from, to };
  }

  async _animateArrow(arrow) {
    return new Promise((resolve) => {
      gsap.to(arrow.material, {
        opacity: 1,
        duration: 0.5,
        ease: 'power2.out',
        onComplete: () => {
          gsap.to(arrow.material, {
            opacity: 0.75,
            duration: 0.3,
            ease: 'power2.inOut',
            onComplete: resolve,
          });
        },
      });
    });
  }

  // ── Step 6: complete pyramid ──────────────────────────

  async _completePyramid() {
    this._moveCamera(CAM.complete, 1.5);

    // Add remaining arrows for a complete chain
    const allArrows = [
      { from: new THREE.Vector3(0, 2.5, 0), to: new THREE.Vector3(0, 4.0, 0) },
      { from: new THREE.Vector3(0, 5.5, 0), to: new THREE.Vector3(0, 7.0, 0) },
      { from: new THREE.Vector3(0, 8.5, 0), to: new THREE.Vector3(0, 10.0, 0) },
    ];

    for (const cfg of allArrows) {
      const arrow = this._buildArrow(cfg.from, cfg.to);
      this.pyramidGroup.add(arrow.group);
      this.arrows.push(arrow);
      gsap.to(arrow.material, {
        opacity: 0.8,
        duration: 0.6,
        ease: 'power2.out',
      });
      await delay(400);
    }

    // Re-display the decreasing values briefly
    const positions = [
      { val: '1000', pos: new THREE.Vector3(0, 3.5, 0) },
      { val: '500',  pos: new THREE.Vector3(0, 5.5, 0) },
      { val: '100',  pos: new THREE.Vector3(0, 8.5, 0) },
      { val: '50',   pos: new THREE.Vector3(0, 11.5, 0) },
    ];
    for (const p of positions) {
      const lbl = this._addEnergyLabel(p.val, p.pos);
      this._energyLabels.set('final_' + p.val, lbl);
      await delay(250);
    }

    await delay(800);
  }

  // ── Camera helpers ────────────────────────────────────

  _moveCamera(target, duration) {
    this._cameraTarget.pos.copy(target.pos);
    this._cameraTarget.look.copy(target.look);
    gsap.to(this._cameraPos, {
      x: target.pos.x, y: target.pos.y, z: target.pos.z,
      duration, ease: 'power3.inOut', overwrite: 'auto',
    });
    gsap.to(this._cameraLook, {
      x: target.look.x, y: target.look.y, z: target.look.z,
      duration, ease: 'power3.inOut', overwrite: 'auto',
    });
  }

  _shakeCamera(amount, duration) {
    this._shakeAmp = Math.max(this._shakeAmp, amount);
    this._shakeDecay = amount / Math.max(0.05, duration);
  }

  // ── Label helpers ─────────────────────────────────────

  _worldPos(obj) {
    const p = new THREE.Vector3();
    obj.getWorldPosition(p);
    return p;
  }

  _highlight(obj) {
    const s = obj.scale.x;
    gsap.to(obj.scale, {
      x: s * 1.25, y: s * 1.25, z: s * 1.25,
      duration: 0.35,
      ease: 'power2.inOut',
      yoyo: true,
      repeat: 3,
    });
  }

  _addEnergyLabel(text, worldPos) {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.cssText = `
    position: fixed;
    left: 0; top: 0;
    transform: translate(-50%, -50%);
    font-family: 'Inter', system-ui, sans-serif;
    font-size: clamp(26px, 3vw, 44px);
    font-weight: 800;
    letter-spacing: 0.04em;
    color: #241f14;
    background: linear-gradient(180deg, rgba(255,252,242,0.92), rgba(244,236,218,0.88));
    -webkit-backdrop-filter: blur(10px);
    backdrop-filter: blur(10px);
    padding: 10px 22px;
    border-radius: 16px;
    border: 1px solid rgba(36,31,20,0.12);
    box-shadow: 0 12px 32px rgba(20,16,8,0.20), inset 0 1px 0 rgba(255,255,255,0.7);
    z-index: 65;
    pointer-events: none;
    opacity: 1;
    transition: opacity 0.4s ease;
  `;
    document.body.appendChild(el);
    const entry = { el, worldPos: worldPos.clone() };
    this._labels.set(text + '_' + Date.now() + '_' + Math.random(), entry);
    return { el, worldPos: worldPos.clone(), text };
  }

  _addScienceNote() {
    const el = document.createElement('div');
    el.textContent = 'Note: T-Rex did not live alongside modern tigers or deer. This pyramid is a stylised demonstration of energy flow.';
    el.style.cssText = `
    position: fixed;
    left: clamp(16px, 2vw, 32px);
    bottom: clamp(16px, 2vh, 28px);
    max-width: 380px;
    font-family: 'Inter', system-ui, sans-serif;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.5;
    color: #4a4030;
    background: rgba(255, 250, 235, 0.85);
    -webkit-backdrop-filter: blur(10px);
    backdrop-filter: blur(10px);
    padding: 10px 14px;
    border-radius: 10px;
    border: 1px solid rgba(36,31,20,0.10);
    border-left: 3px solid #c0582a;
    box-shadow: 0 8px 24px rgba(20,16,8,0.14);
    z-index: 65;
    pointer-events: none;
  `;
    document.body.appendChild(el);
    this._scienceNoteEl = el;
    gsap.fromTo(el, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' });
  }

  // ── Per-frame update ──────────────────────────────────

  update(dt, t) {
    this._elapsed += dt;
    const camera = this.renderer.camera;

    // Frame-rate-independent cinematic follow
    camera.position.x = damp(camera.position.x, this._cameraPos.x, 5, dt);
    camera.position.y = damp(camera.position.y, this._cameraPos.y, 5, dt);
    camera.position.z = damp(camera.position.z, this._cameraPos.z, 5, dt);

    // Decaying impact shake (never fights the camera tweens)
    if (this._shakeAmp > 0.0005) {
      const e = this._elapsed;
      camera.position.x += Math.sin(e * 47) * this._shakeAmp * 0.5;
      camera.position.y += Math.sin(e * 39 + 1.7) * this._shakeAmp * 0.5;
      this._shakeAmp = Math.max(0, this._shakeAmp - this._shakeDecay * dt);
    }
    camera.lookAt(this._cameraLook);

    this.terrain?.update(dt);
    this.deer?.update(dt);
    this.tiger?.update(dt);
    this.dinosaur?.update(dt);
    if (this.sunlightRays) this.sunlightRays.group.rotation.z = Math.sin(this._elapsed * 0.7) * 0.012;
    if (this.deerMotionRoot && this.deerContactShadow && !this.deer.state?.fallen) {
      this.deerContactShadow.position.set(
        this.deerMotionRoot.position.x,
        this.terrain.getTerrainHeight(this.deerMotionRoot.position.x, this.deerMotionRoot.position.z) + 0.015,
        this.deerMotionRoot.position.z
      );
    }

    // Energy labels — projected, clamped to viewport
    const margin = 28;
    for (const [, entry] of this._labels) {
      const projected = entry.worldPos.clone().project(camera);
      if (projected.z > 1) { entry.el.style.display = 'none'; continue; }
      entry.el.style.display = 'block';
      const x = Math.min(window.innerWidth - margin, Math.max(margin, (projected.x * 0.5 + 0.5) * window.innerWidth));
      const y = Math.min(window.innerHeight - margin, Math.max(margin, (-projected.y * 0.5 + 0.5) * window.innerHeight));
      entry.el.style.left = `${x}px`;
      entry.el.style.top = `${y}px`;
    }
  }

  async exit() {
    this.anim.killAll();
    for (const tw of this._swayTweens || []) tw.kill();
    this._swayTweens = [];
    this.audioManager.stopAllAmbience();

    // Remove DOM labels
    for (const [, entry] of this._labels) {
      entry.el.remove();
    }
    this._labels.clear();
    this._energyLabels.clear();

    if (this._scienceNoteEl) {
      this._scienceNoteEl.remove();
      this._scienceNoteEl = null;
    }

    if (this.sunlightRays) {
      this.renderer.scene.remove(this.sunlightRays.group);
      disposeObject(this.sunlightRays.group);
      this.sunlightRays = null;
    }
    if (this.feedingVegetation) {
      this.renderer.scene.remove(this.feedingVegetation);
      disposeObject(this.feedingVegetation);
      this.feedingVegetation = null;
    }
    this.terrain?.dispose();
    this.terrain = null;

    // Remove pyramid + lights
    if (this.pyramidGroup) {
      this.renderer.scene.remove(this.pyramidGroup);
      disposeObject(this.pyramidGroup);
    }
    this.pyramidGroup = null;

    for (const light of this.lights) {
      this.renderer.scene.remove(light);
      if (light.target && light.target !== light) this.renderer.scene.remove(light.target);
    }
    this.lights = [];

    this.renderer.scene.fog = null;
    this.renderer.scene.background = null;

    if (this.deerMotionRoot) {
      this.renderer.scene.remove(this.deerMotionRoot);
      this.deerMotionRoot = null;
    }
    if (this.deerContactShadow) {
      this.renderer.scene.remove(this.deerContactShadow);
      disposeObject(this.deerContactShadow);
      this.deerContactShadow = null;
    }
    if (this.tiger) this.renderer.scene.remove(this.tiger.group);
    if (this.dinosaur) {
      this.dinosaur.setRoarLoop(false);
      this.renderer.scene.remove(this.dinosaur.group);
    }
    if (this._dinosaurShadow) {
      this.renderer.scene.remove(this._dinosaurShadow);
      disposeObject(this._dinosaurShadow);
      this._dinosaurShadow = null;
    }
    this.deer?.dispose();
    this.tiger?.dispose();
    this.dinosaur?.dispose();
    this.deer = null;
    this.tiger = null;
    this.dinosaur = null;
    this._attackPhase = 'idle';

    this.plants = [];
    this.arrows = [];
  }

  dispose() {
    // Already cleaned up in exit()
  }
}