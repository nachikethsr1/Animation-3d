/**
 * Follow-on chapters not present in the seven recovered Gemini demos.
 * They reuse the single application scene/camera/loop and the recovered
 * terrain and animal modules rather than booting separate presentations.
 */
import * as THREE from 'three';
import { createIndiaMapExperience } from './indiaMapScene.js';
import { createDeer } from './deerModel.js';
import { createTiger } from './tigerModel.js';
import { createBird } from './birdModel.js';
import { delay, damp } from './animationHelpers.js';
import { disposeGeneratedModel } from './sourceModelUtils.js';

function addStoryOverlay(renderer, title, body, footer = '') {
  const element = document.createElement('section');
  element.className = 'story-scene-overlay';
  element.setAttribute('aria-live', 'polite');
  const heading = document.createElement('h2');
  heading.textContent = title;
  const paragraph = document.createElement('p');
  paragraph.textContent = body;
  element.append(heading, paragraph);
  if (footer) {
    const small = document.createElement('small');
    small.textContent = footer;
    element.appendChild(small);
  }
  const stage = renderer.canvas?.parentElement || document.body;
  stage.appendChild(element);
  return element;
}

export class BiodiversityScene {
  constructor({ renderer }) {
    this.renderer = renderer;
    this.map = null;
    this.overlay = null;
    this._disposed = false;
  }

  async enter() {
    this._disposed = false;
    this.map = createIndiaMapExperience();
    this.renderer.setViewportViews([{ scene: this.map.scene, camera: this.map.camera }]);
    this.overlay = addStoryOverlay(
      this.renderer,
      'BIODIVERSITY HOTSPOTS',
      'Biodiversity is the variety of living organisms and the habitats they depend on.',
      'The recovered map includes Himalayan and Western Ghats reference points, not hotspot boundary polygons.'
    );
  }

  async playStep(stepId) {
    if (stepId !== 'INTRODUCE_BIODIVERSITY' || this._disposed) return;
    this.map.focusRegion('himalaya');
    await delay(1700);
    this.map.focusRegion('western-ghats');
    await delay(1700);
    this.map.reset();
    await delay(900);
  }

  update(dt) { if (!this._disposed) this.map?.update(dt); }

  async exit() {
    if (this._disposed) return;
    this._disposed = true;
    this.renderer.setViewportViews(null);
    this.overlay?.remove();
    this.overlay = null;
    this.map?.dispose();
    this.map = null;
  }

  dispose() {}
}

class LivingLandscapeScene {
  constructor({ renderer, audioManager }) {
    this.renderer = renderer;
    this.audioManager = audioManager;
    this.animals = [];
    this.birds = [];
    this.saplings = [];
    this.overlay = null;
    this.elapsed = 0;
    this._cameraTarget = { position: new THREE.Vector3(), look: new THREE.Vector3() };
    this._disposed = false;
  }

  _buildLandscape({ restoration = false } = {}) {
    const scene = this.renderer.scene;
    scene.background = new THREE.Color(0xc8d5c2);
    const sun = new THREE.DirectionalLight(0xfff3d6, 1.15);
    sun.position.set(12, 20, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun, sun.target);
    this._lights = [sun, sun.target];

    const deer = createDeer();
    deer.group.position.set(-4.4, 0, 0.3);
    deer.group.rotation.y = 0.3;
    scene.add(deer.group);
    this.animals.push(deer);

    const tiger = createTiger();
    tiger.group.position.set(4.3, 0, -0.5);
    tiger.group.rotation.y = -0.4;
    scene.add(tiger.group);
    this.animals.push(tiger);

    this._cameraTarget.position.set(0, 11.5, 24);
    this._cameraTarget.look.set(0, 1.3, 0);
    this.renderer.camera.position.copy(this._cameraTarget.position);
    this.renderer.camera.lookAt(this._cameraTarget.look);
    this.renderer.camera.fov = 48;
    this.renderer.camera.updateProjectionMatrix();

    if (restoration) this._buildRestorationDetails();
  }

  _buildRestorationDetails() {
    const scene = this.renderer.scene;
    const points = [
      [-7.5, -2.4], [-2.5, -2.4], [2.5, -2.4], [7.5, -2.4],
    ];
    for (const [x, z] of points) {
      const sapling = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.09, 0.85, 5),
        new THREE.MeshStandardMaterial({ color: 0x76543b, roughness: 0.9 })
      );
      trunk.position.y = 0.425;
      sapling.add(trunk);
      for (let i = 0; i < 3; i++) {
        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.42 - i * 0.06, 0),
          new THREE.MeshStandardMaterial({ color: i % 2 ? 0x5f8141 : 0x769653, roughness: 0.88, flatShading: true })
        );
        crown.position.set((i - 1) * 0.14, 0.88 + i * 0.19, 0);
        sapling.add(crown);
      }
      sapling.position.set(x, 0, z);
      sapling.scale.set(0.12, 0.12, 0.12);
      scene.add(sapling);
      this.saplings.push(sapling);
    }

    const streamCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-12, 0.12, 4), new THREE.Vector3(-5, 0.08, 5),
      new THREE.Vector3(2, 0.1, 4), new THREE.Vector3(12, 0.12, 5),
    ]);
    const stream = new THREE.Mesh(
      new THREE.TubeGeometry(streamCurve, 48, 0.22, 8, false),
      new THREE.MeshStandardMaterial({ color: 0x4c9eb2, transparent: true, opacity: 0.55, roughness: 0.28, metalness: 0.05 })
    );
    scene.add(stream);
    this._stream = stream;
  }

  update(dt) {
    if (this._disposed) return;
    const step = Math.max(0, Math.min(dt, 0.1));
    this.elapsed += step;
    const camera = this.renderer.camera;
    camera.position.x = damp(camera.position.x, this._cameraTarget.position.x, 2.2, step);
    camera.position.y = damp(camera.position.y, this._cameraTarget.position.y, 2.2, step);
    camera.position.z = damp(camera.position.z, this._cameraTarget.position.z, 2.2, step);
    camera.lookAt(this._cameraTarget.look);
    for (const animal of this.animals) animal.update(step);
    if (this._restoration && this.terrain) {
      const recovery = Math.max(0, Math.min(1, (this.elapsed - 0.6) / 6.0));
      const targetShort = 0.12 + recovery * 0.88;
      const targetTall = 0.08 + recovery * 0.92;
      if (Math.abs(targetShort - (this._lastShortDensity ?? 0.12)) > 0.025) {
        this.terrain.shortGrass.setDensity(targetShort);
        this._lastShortDensity = targetShort;
      }
      if (Math.abs(targetTall - (this._lastTallDensity ?? 0.08)) > 0.025) {
        this.terrain.tallGrass.setDensity(targetTall);
        this._lastTallDensity = targetTall;
      }
    }
    if (this.saplings.length) {
      const growth = Math.max(0, Math.min(1, (this.elapsed - 0.8) / 6.0));
      for (let i = 0; i < this.saplings.length; i++) {
        const localGrowth = Math.max(0, Math.min(1, (growth - i * 0.12) / 0.55));
        const eased = localGrowth * localGrowth * (3 - 2 * localGrowth);
        this.saplings[i].scale.set(0.12 + eased * 0.88, 0.12 + eased * 0.88, 0.12 + eased * 0.88);
      }
      if (this._stream?.material) this._stream.material.opacity = 0.18 + growth * 0.42;
    }
  }

  async exit() {
    if (this._disposed) return;
    this._disposed = true;
    this.audioManager?.stopAllAmbience();
    this.overlay?.remove();
    this.overlay = null;
    for (const animal of this.animals) {
      this.renderer.scene.remove(animal.group);
      animal.dispose();
    }
    this.animals = [];
    for (const light of this._lights || []) {
      this.renderer.scene.remove(light);
      if (light.target && light.target !== light) this.renderer.scene.remove(light.target);
    }
    this._lights = [];
    if (this._stream) {
      this.renderer.scene.remove(this._stream);
      disposeGeneratedModel(this._stream);
      this._stream = null;
    }
    for (const sapling of this.saplings) {
      this.renderer.scene.remove(sapling);
      disposeGeneratedModel(sapling);
    }
    this.saplings = [];
    this.renderer.scene.fog = null;
    this.renderer.scene.background = null;
  }

  dispose() {}
}

export class ConservationScene extends LivingLandscapeScene {
  constructor(ctx) { super(ctx); }

  async enter() {
    this._disposed = false;
    this.elapsed = 0;
    this.animals = [];
    this.saplings = [];
    this._restoration = true;
    this._lastShortDensity = 0.12;
    this._lastTallDensity = 0.08;
    this._buildLandscape({ restoration: true });
    this.overlay = addStoryOverlay(
      this.renderer,
      'CONSERVATION IN ACTION',
      'Protected forests, wildlife corridors, clean water and restored habitat support species over time.',
      'Habitat recovery takes planning and care; this is an illustrative restoration sequence.'
    );
  }

  async playStep(stepId) {
    if (stepId !== 'RESTORE_HABITAT' || this._disposed) return;
    this._cameraTarget.position.set(0, 8.5, 18);
    this._cameraTarget.look.set(0, 1.5, 0);
    await delay(6500);
  }
}

export class FinaleScene extends LivingLandscapeScene {
  constructor(ctx) { super(ctx); }

  async enter() {
    this._disposed = false;
    this.elapsed = 0;
    this.animals = [];
    this.saplings = [];
    this._restoration = false;
    this._buildLandscape();
    const bird = createBird({ bodyColor: 0x6a4a2a, wingColor: 0x3a2a1a, breastColor: 0xd8a060, size: 0.78 });
    bird.group.position.set(0, 7.2, -3);
    bird.setFlying(true);
    this.renderer.scene.add(bird.group);
    this.birds.push(bird);
    this.overlay = addStoryOverlay(
      this.renderer,
      'EVERYTHING IS CONNECTED',
      'Every organism plays a role. Every ecosystem matters. Protecting nature means protecting our future.',
      'THE LIVING PLANET · ONE PLANET. MANY LIVES. ONE SHARED FUTURE.'
    );
    this.audioManager?.startAmbience('forest');
  }

  async playStep(stepId) {
    if (stepId !== 'REVEAL_LIVING_PLANET' || this._disposed) return;
    this._cameraTarget.position.set(0, 13, 27);
    this._cameraTarget.look.set(0, 1.4, 0);
    await delay(1800);
  }

  update(dt) {
    super.update(dt);
    for (const bird of this.birds) bird.update(Math.max(0, Math.min(dt, 0.1)));
  }

  async exit() {
    for (const bird of this.birds) {
      this.renderer.scene.remove(bird.group);
      bird.dispose();
    }
    this.birds = [];
    await super.exit();
  }
}
