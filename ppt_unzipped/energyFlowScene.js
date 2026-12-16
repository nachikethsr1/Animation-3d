/**
 * THE LIVING PLANET — energyFlowScene.js
 * Scene 1: ENERGY FLOW
 *
 * Warm off-white backdrop. A large 3D four-tier ecological pyramid:
 *   Tier 1 (bottom) — plants
 *   Tier 2          — deer enters (TAP 2)
 *   Tier 3          — tiger enters (TAP 3)
 *   Tier 4 (top)    — T-Rex enters dramatically (TAP 4)
 *   TAP 5           — continuous energy-transfer animation with 1000/500/100/50
 *   TAP 6           — full illumination + connecting arrows
 *
 * Non-graphic predation is implied by occlusion (foliage / framing) — no
 * blood, no injury. Science note text is displayed unobtrusively as a small
 * HTML overlay when the dinosaur is revealed.
 */

import * as THREE from 'three';
import gsap from 'gsap';
import { createDeer } from './deerModel.js';
import { createTiger } from './tigerModel.js';
import { createDinosaur } from './dinosaurModel.js';
import { AnimationDirector } from './animationDirector.js';
import { delay, damp } from './animationHelpers.js';
import { disposeObject } from './disposeUtils.js';
import { createContactShadow } from './contactShadow.js';

// ── Colour palette ────────────────────────────────────────────
const BG_COLOR       = 0xefeae0;      // warm off-white
const TIER_TOPS      = [0x4a6a2a, 0x6b8a3a, 0x8a9a4a, 0x9aaa5a];
const TIER_SIDES     = [0xd8cfb8, 0xc8bfa8, 0xb8af98, 0xa8a088];
const TITLE_COLOR    = '#2a241a';

// ── Pyramid constants ─────────────────────────────────────────
const PYRAMID = {
  tiers: [
    { size: 22, height: 1.5, y: 0.0,  label: 'PRODUCERS' },
    { size: 15, height: 1.5, y: 1.5,  label: 'PRIMARY CONSUMERS' },
    { size: 10, height: 1.5, y: 3.0,  label: 'SECONDARY CONSUMERS' },
    { size: 6,  height: 1.5, y: 4.5,  label: 'TERTIARY CONSUMERS' },
  ],
};

// ── Camera waypoints ──────────────────────────────────────────
const CAM = {
  overview:    { pos: new THREE.Vector3(0, 14, 28),  look: new THREE.Vector3(0, 3, 0) },
  plants:      { pos: new THREE.Vector3(0, 6, 14),   look: new THREE.Vector3(0, 2, 0) },
  deer:        { pos: new THREE.Vector3(0, 8, 16),   look: new THREE.Vector3(0, 4, 0) },
  tiger:       { pos: new THREE.Vector3(4, 10, 14),  look: new THREE.Vector3(0, 5.2, 0) },
  dinosaur:    { pos: new THREE.Vector3(-4, 15, 22), look: new THREE.Vector3(0, 6.5, 0) },
  complete:    { pos: new THREE.Vector3(0, 14, 28),  look: new THREE.Vector3(0, 3, 0) },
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

    this.pyramidGroup = null;
    this.plants = [];
    this.deer = null;
    this.tiger = null;
    this.dinosaur = null;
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

    // Warm off-white backdrop
    scene.background = new THREE.Color(BG_COLOR);
    scene.fog = new THREE.Fog(BG_COLOR, 40, 90);

    // ── Lights ────────────────────────────────────────
    const sun = new THREE.DirectionalLight(0xfff4dd, 1.25);
    sun.position.set(18, 30, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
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
    this.pyramidGroup = new THREE.Group();
    this.renderer.scene.add(this.pyramidGroup);

    PYRAMID.tiers.forEach((tier, i) => {
      // Top surface (grass-coloured)
      const topGeo = new THREE.PlaneGeometry(tier.size, tier.size);
      topGeo.rotateX(-Math.PI / 2);
      topGeo.translate(0, tier.y + tier.height, 0);
      const topMat = new THREE.MeshStandardMaterial({
        color: TIER_TOPS[i],
        roughness: 0.95,
        metalness: 0,
        flatShading: false,
      });
      const top = new THREE.Mesh(topGeo, topMat);
      top.receiveShadow = true;
      this.pyramidGroup.add(top);

      // Sides (four faces of a box — but only visible faces, i.e. inward)
      // Easiest: full box, y-positioned so top is at y + height
      const sideGeo = new THREE.BoxGeometry(tier.size, tier.height, tier.size);
      sideGeo.translate(0, tier.y + tier.height / 2, 0);
      const sideMat = new THREE.MeshPhysicalMaterial({
        color: TIER_SIDES[i],
        roughness: 0.7,
        metalness: 0,
        clearcoat: 0.12,
        clearcoatRoughness: 0.6,
        flatShading: false,
      });
      const box = new THREE.Mesh(sideGeo, sideMat);
      box.castShadow = true;
      box.receiveShadow = true;
      this.pyramidGroup.add(box);

      // Tier label — canvas-textured plane on the +Z face
      const labelTex = this._makeLabelTexture(tier.label);
      const labelMat = new THREE.MeshBasicMaterial({
        map: labelTex,
        transparent: true,
      });
      const labelGeo = new THREE.PlaneGeometry(Math.min(tier.size * 0.6, 4.5), 0.6);
      const label = new THREE.Mesh(labelGeo, labelMat);
      label.position.set(0, tier.y + tier.height * 0.55, tier.size / 2 + 0.02);
      this.pyramidGroup.add(label);

      this._pedestals[`tier${i}`] = tier;
    });
  }

  _makeLabelTexture(text) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(0,0,0,0)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#3a3226';
    ctx.font = '600 40px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.letterSpacing = '6px';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  // ── Plants on the bottom tier ─────────────────────────

  _buildPlants() {
    // Small shrubs / leafy plants / flowers placed on tier 1 top surface
    // Position centre of tier 1: y = 1.5, x/z within ±9 (leaving edge margin)
    const rng = (() => {
      let s = 42;
      return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
      };
    })();

    const plantPositions = [
      { x: -3.5, z: 1.5 },
      { x: -1.5, z: 2.2 },
      { x: 1.0,  z: 1.2 },
      { x: 3.2,  z: 2.8 },
      { x: -2.5, z: -2.0 },
      { x: 2.0,  z: -1.5 },
      { x: 0.5,  z: -3.2 },
      { x: -4.5, z: -1.0 },
      { x: 4.0,  z: -0.5 },
      { x: -1.0, z: 4.0 },
      { x: 2.2,  z: 4.2 },
      { x: -3.0, z: 4.3 },
    ];

    const baseY = 1.5; // tier 1 top surface

    for (const p of plantPositions) {
      const plant = this._buildPlantVariant(rng);
      plant.group.position.set(p.x, baseY, p.z);
      plant.group.scale.setScalar(1.0 + rng() * 0.4);
      plant.group.rotation.y = rng() * Math.PI * 2;
      this.pyramidGroup.add(plant.group);
      this.plants.push(plant);
    }
  }

  _buildPlantVariant(rng) {
    // Use the shared instanced-plant style geometry builder (leafy bush + stem)
    // Two variants: leafy cluster, or stem + flower

    const group = new THREE.Group();

    if (rng() > 0.4) {
      // Leafy cluster
      const geo = new THREE.IcosahedronGeometry(0.55, 0);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        pos.setX(i, pos.getX(i) * (0.8 + rng() * 0.4));
        pos.setY(i, pos.getY(i) * (0.6 + rng() * 0.3));
        pos.setZ(i, pos.getZ(i) * (0.8 + rng() * 0.4));
      }
      geo.computeVertexNormals();
      geo.translate(0, 0.55, 0);
      const c = new THREE.Color().setHSL(0.28 + rng() * 0.05, 0.55, 0.30 + rng() * 0.08);
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.85,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    } else {
      // Stem + flower
      const stem = new THREE.CylinderGeometry(0.04, 0.05, 1.1, 5);
      stem.translate(0, 0.55, 0);
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x3a6a2a, roughness: 0.9 });
      const stemMesh = new THREE.Mesh(stem, stemMat);
      stemMesh.castShadow = true;
      group.add(stemMesh);

      // Petals
      const petalColor = new THREE.Color().setHSL(rng() * 0.15 + 0.05, 0.7, 0.65);
      const petalCount = 5;
      for (let i = 0; i < petalCount; i++) {
        const angle = (i / petalCount) * Math.PI * 2;
        const petal = new THREE.CircleGeometry(0.16, 5);
        petal.rotateX(-Math.PI / 2 + 0.4);
        petal.translate(Math.cos(angle) * 0.14, 1.12, Math.sin(angle) * 0.14);
        const petalMat = new THREE.MeshStandardMaterial({
          color: petalColor.getHex(),
          roughness: 0.7,
          side: THREE.DoubleSide,
        });
        const petalMesh = new THREE.Mesh(petal, petalMat);
        group.add(petalMesh);
      }

      const center = new THREE.SphereGeometry(0.07, 6, 4);
      center.translate(0, 1.15, 0);
      const centerMat = new THREE.MeshStandardMaterial({ color: 0xffd54a, roughness: 0.6 });
      group.add(new THREE.Mesh(center, centerMat));
    }

    return { group, x: 0, z: 0 };
  }

  // ── TAP steps ─────────────────────────────────────────

  async playStep(stepId) {
    switch (stepId) {
      case 'ZOOM_TO_PLANTS': return this._zoomToPlants();
      case 'SHOW_DEER':      return this._showDeer();
      case 'SHOW_TIGER':     return this._showTiger();
      case 'SHOW_DINOSAUR':  return this._showDinosaur();
      case 'ENERGY_TRANSFER':return this._energyTransfer();
      case 'SHOW_COMPLETE_PYRAMID': return this._completePyramid();
    }
  }

  // ── Step 1: zoom to plants + sunlight ─────────────────

  async _zoomToPlants() {
    this._moveCamera(CAM.plants, 2.0);

    // Sunlight rays — a translucent cone from above the tier 1 area
    this.sunlightRays = this._buildSunlightRays();
    this.pyramidGroup.add(this.sunlightRays.group);

    gsap.fromTo(
      this.sunlightRays.material,
      { opacity: 0 },
      { opacity: 0.35, duration: 1.2, ease: 'power2.out' }
    );

    this.audioManager.play('transition');

    // Slight sway on all plants
    for (const p of this.plants) {
      gsap.to(p.group.rotation, {
        z: 0.05,
        duration: 1.5,
        ease: 'sine.inOut',
        yoyo: true,
        repeat: -1,
      });
    }

    await delay(2000);
  }

  _buildSunlightRays() {
    // A cone of light from high above, translucent, warm yellow
    const geo = new THREE.ConeGeometry(8, 22, 16, 1, true);
    geo.translate(0, 12, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfff2b0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 1.5, 0);

    const group = new THREE.Group();
    group.add(mesh);
    return { group, mesh, material: mat };
  }

  // ── Step 2: deer enters and grazes ────────────────────

  async _showDeer() {
    this._moveCamera(CAM.deer, 1.5);

    this.deer = createDeer();
    // Start off to the left of tier 2 (top surface at y=3.0, x=±4.5, z=±4.5)
    const startX = -5.5;
    const targetX = -1.5;
    const tier2TopY = 3.0;

    this.deer.group.position.set(startX, tier2TopY, 1.5);
    this.deer.group.rotation.y = Math.PI / 2; // face +X (toward target)
    this.pyramidGroup.add(this.deer.group);
    this.deer.group.add(createContactShadow(1.1));

    // Walk in
    this.deer.setWalk(1.0);
    this.audioManager.play('transition');

    await new Promise((resolve) => {
      gsap.to(this.deer.group.position, {
        x: targetX,
        duration: 2.5,
        ease: 'power2.inOut',
        onComplete: resolve,
      });
    });

    this.deer.setWalk(0);

    // Turn to face the plants below (face +Z toward tier 1 → down the front)
    // Actually — the deer is on tier 2, above the plants. It should face
    // toward the plants on tier 1. Tier 1 top is at y=1.5, deer is at y=3.0.
    // The deer bends down and the neck/head rotate down to "reach" the plants.
    // We keep the deer in place and rely on the graze animation to lower its head.

    // Small stride adjustment — face forward (plants are below in +Z)
    gsap.to(this.deer.group.rotation, {
      y: 0, // face +Z (front of the pyramid)
      duration: 0.6,
      ease: 'power2.inOut',
    });

    await delay(600);

    // Graze
    this.deer.setGrazing(true);

    // Footstep ambience
    this.audioManager.play('step');

    await delay(1500);
  }

  // ── Step 3: tiger enters (non-graphic predation) ──────

  async _showTiger() {
    // Camera frames tiger + deer together
    this._moveCamera(CAM.tiger, 1.5);

    this.tiger = createTiger();
    const tier3TopY = 4.5;
    this.tiger.group.position.set(6.5, tier3TopY, -1.0);
    this.tiger.group.userData.baseY = tier3TopY;
    this.tiger.group.rotation.y = -Math.PI / 2; // face -X (toward deer level)
    this.pyramidGroup.add(this.tiger.group);

    this.tiger.setWalk(1.0);
    this.audioManager.play('transition');

    await new Promise((resolve) => {
      gsap.to(this.tiger.group.position, {
        x: 1.5,
        z: 1.0,
        duration: 2.8,
        ease: 'power2.inOut',
        onComplete: resolve,
      });
    });

    this.tiger.setWalk(0);
    const tigerShadow = createContactShadow(1.25);
    tigerShadow.position.set(1.5, tier3TopY + 0.015, 1.0);
    this.pyramidGroup.add(tigerShadow);

    // Crouch + face the deer (which is on the tier below — this is a
    // stylised pyramid, not a real food chain geometry; we imply the
    // approach by camera framing and the tiger leaning over the tier)
    await delay(400);
    this.tiger.setCrouch(true);
    this.tiger.group.rotation.y = Math.PI; // face -Z

    // Low synthesized growl as the tiger crouches
    this.audioManager.play('growl');

    await delay(800);

    // Non-graphic predation: use a foliage screen
    const screen = this._buildFoliageScreen();
    this.pyramidGroup.add(screen.group);
    await new Promise((resolve) => {
      gsap.to(screen.material, {
        opacity: 0.9,
        duration: 0.6,
        ease: 'power2.out',
        onComplete: resolve,
      });
    });

    // During occlusion, hide the deer (its "outcome" is implied)
    this.deer.setGrazing(false);
    this.deer.group.visible = false;

    await delay(800);

    // Remove the foliage screen
    await new Promise((resolve) => {
      gsap.to(screen.material, {
        opacity: 0,
        duration: 0.6,
        ease: 'power2.in',
        onComplete: () => {
          this.pyramidGroup.remove(screen.group);
          resolve();
        },
      });
    });

    this.tiger.setCrouch(false);
    await delay(400);
  }

  _buildFoliageScreen() {
    // A soft cluster of leaves that briefly occludes the deer/tiger area
    const group = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(1.8, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x3a5a2a,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 3.5, 0.5);
    group.add(mesh);
    return { group, mesh, material: mat };
  }

  // ── Step 4: dinosaur reveal ───────────────────────────

  async _showDinosaur() {
    this._moveCamera(CAM.dinosaur, 1.2);

    this.dinosaur = createDinosaur();
    const tier4TopY = 6.0;
    this.dinosaur.group.position.set(-2.5, tier4TopY, 0.5);
    this.dinosaur.group.userData.baseY = tier4TopY;
    this.dinosaur.group.rotation.y = Math.PI * 0.25; // angled toward camera-ish
    this.dinosaur.group.scale.setScalar(0.42); // scaled to fit the top tier
    this.pyramidGroup.add(this.dinosaur.group);

    // Dramatic camera shake
    this._shakeCamera(0.35, 0.8);

    // Deep cinematic sound
    this.audioManager.play('flashImpact');

    // Enters with a slow walk
    this.dinosaur.setWalk(1.0);
    await new Promise((resolve) => {
      gsap.to(this.dinosaur.group.position, {
        x: 0,
        z: 0.8,
        duration: 1.6,
        ease: 'power2.out',
        onComplete: resolve,
      });
    });
    this.dinosaur.setWalk(0);
    const dinoShadow = createContactShadow(2.1);
    dinoShadow.position.set(0, tier4TopY + 0.015, 0.8);
    this.pyramidGroup.add(dinoShadow);

    // Bigger camera shake, roar
    await delay(300);
    this._shakeCamera(0.7, 1.8);
    this.audioManager.play('roar');
    await this.dinosaur.roar();

    // Science note (unobtrusive HTML overlay)
    this._addScienceNote();

    await delay(500);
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

    this.deer?.update(dt);
    this.tiger?.update(dt);
    this.dinosaur?.update(dt);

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

    this.deer?.dispose();
    this.tiger?.dispose();
    this.dinosaur?.dispose();
    this.deer = null;
    this.tiger = null;
    this.dinosaur = null;

    this.plants = [];
    this.arrows = [];
  }

  dispose() {
    // Already cleaned up in exit()
  }
}