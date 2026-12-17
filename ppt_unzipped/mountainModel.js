/**
 * THE LIVING PLANET — mountainModel.js
 * One clearly distinguishable snow-capped mountain for the opening scene.
 *
 * Highlights:
 *  - Multi-peak silhouette merged into a single BufferGeometry
 *  - Vertex-coloured rock → snow gradient
 *  - Cinematic dissolve:
 *      · shader-based fragment discard (fract(sin(...)) noise)
 *      · 250 low-poly rock particles bursting outward + falling
 *  - Returns { group, dissolve(), reset(), update(), dispose() }
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { gsap } from 'gsap';
import { getQuality } from './qualityManager.js';

// ── Geometry builders ──────────────────────────────────────

function displaceCone(geo, rng, strength = 1.0) {
  const pos = geo.attributes.position;
  const heightRange = geo.parameters.height;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const radial = Math.sqrt(x * x + z * z);
    if (radial < 0.01) continue;
    const angle = Math.atan2(z, x);
    const bump =
      Math.sin(angle * 3 + y * 0.15) * 0.6 +
      Math.cos(angle * 5 - y * 0.1) * 0.4 +
      (rng() - 0.5) * 0.4;
    const factor = 1 + (bump * strength) / Math.max(1, radial);
    pos.setX(i, x * factor);
    pos.setZ(i, z * factor);
  }
  geo.computeVertexNormals();
  return geo;
}

function paintMountain(geo, snowLine = 28) {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const rock = new THREE.Color(0x5c5147);
  const rockDark = new THREE.Color(0x3a332c);
  const snow = new THREE.Color(0xf2f4f8);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    const z = pos.getZ(i);

    // Subtle noise-based rock darkening
    const noise = (Math.sin(x * 0.4 + z * 0.3) + Math.cos(z * 0.5 - x * 0.2)) * 0.15;
    tmp.copy(rock).lerp(rockDark, 0.5 + noise);

    // Snow blend — soft transition above 70% of snowLine
    const snowStart = snowLine * 0.7;
    const snowBlend = Math.max(0, Math.min(1, (y - snowStart) / (snowLine - snowStart)));
    tmp.lerp(snow, snowBlend * snowBlend);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function createMountainGeometry(seed) {
  // Deterministic-ish RNG per seed (not perfect but fine for one mountain)
  let s = seed || 1;
  const rng = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const parts = [];

  // Main peak
  const main = new THREE.ConeGeometry(22, 46, 18, 10);
  main.translate(0, 23, 0);
  displaceCone(main, rng, 1.1);
  parts.push(main);

  // Secondary peaks (adds a "range" feel)
  const sec1 = new THREE.ConeGeometry(14, 28, 12, 8);
  sec1.translate(-14, 14, 6);
  displaceCone(sec1, rng, 1.0);
  parts.push(sec1);

  const sec2 = new THREE.ConeGeometry(11, 22, 10, 6);
  sec2.translate(16, 11, -8);
  displaceCone(sec2, rng, 0.9);
  parts.push(sec2);

  const sec3 = new THREE.ConeGeometry(8, 16, 10, 5);
  sec3.translate(3, 8, 18);
  displaceCone(sec3, rng, 0.8);
  parts.push(sec3);

  const merged = BufferGeometryUtils.mergeGeometries(parts);
  paintMountain(merged, 28);
  merged.computeBoundingBox();
  return merged;
}

// ── Factory ────────────────────────────────────────────────

export function createMountain({ seed = 1, position = new THREE.Vector3() } = {}) {
  const group = new THREE.Group();
  group.position.copy(position);
  group.userData.isMountain = true;

  // ── Main mesh ─────────────────────────────────────────
  const geo = createMountainGeometry(seed);

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.95,
    metalness: 0.02,
    transparent: true, // needed for shader dissolve fade
    opacity: 1,
  });

  // Dissolve shader injected via onBeforeCompile
  const dissolveUniform = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDissolve = dissolveUniform;

    shader.vertexShader =
      'varying vec3 vWorldPos;\n' + shader.vertexShader;
    shader.fragmentShader =
      'uniform float uDissolve;\nvarying vec3 vWorldPos;\n' + shader.fragmentShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
       float h = fract(sin(dot(floor(vWorldPos * 0.35), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
       if (h < uDissolve) discard;
      `
    );
  };

  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // ── State ─────────────────────────────────────────────
  let dissolved = false;
  let particleMesh = null;
  let particles = null;
  let particleElapsed = 0;
  const tmpPos = new THREE.Vector3();

  // ── Dissolve ──────────────────────────────────────────

  function dissolve({ duration = 2.5 } = {}) {
    return new Promise((resolve) => {
      if (dissolved) { resolve(); return; }
      dissolved = true;

      // Spawn particle burst before hiding main mesh
      spawnParticles();

      // Shader dissolve + fade-out combined
      gsap.timeline({
        onComplete: () => {
          mesh.visible = false;
          resolve();
        },
      })
        .to(dissolveUniform, {
          value: 1,
          duration: duration * 0.9,
          ease: 'power2.in',
        }, 0)
        .to(material, {
          opacity: 0,
          duration: duration,
          ease: 'power2.in',
        }, 0);
    });
  }

  // ── Particle burst ────────────────────────────────────

  function spawnParticles() {
    const COUNT = Math.round(250 * getQuality().particleScale);
    const pGeo = new THREE.IcosahedronGeometry(0.42, 0);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0x5a5048,
      roughness: 0.88,
      metalness: 0.05,
      flatShading: true,
    });

    particleMesh = new THREE.InstancedMesh(pGeo, pMat, COUNT);
    particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The burst expands roughly 70 units from the peak and falls back down.
    particleMesh.boundingSphere = new THREE.Sphere(
      group.position.clone().add(new THREE.Vector3(0, 18, 0)),
      100
    );
    particleMesh.frustumCulled = true;
    particleMesh.castShadow = false;
    particleMesh.receiveShadow = false;

    particles = [];
    particleElapsed = 0;

    const posAttr = geo.attributes.position;
    const count = posAttr.count;

    for (let i = 0; i < COUNT; i++) {
      const idx = Math.floor(Math.random() * count);
      const start = new THREE.Vector3(
        posAttr.getX(idx) + group.position.x,
        posAttr.getY(idx) + group.position.y,
        posAttr.getZ(idx) + group.position.z
      );

      const outward = new THREE.Vector3(
        start.x - group.position.x,
        0,
        start.z - group.position.z
      );
      if (outward.lengthSq() < 0.01) outward.set(0, 0, 1);
      outward.normalize();

      const speed = 4 + Math.random() * 6;
      const velocity = new THREE.Vector3(
        outward.x * speed + (Math.random() - 0.5) * 3,
        speed * 0.9 + Math.random() * 3,
        outward.z * speed + (Math.random() - 0.5) * 3
      );

      particles.push({
        start,
        velocity,
        rotation: new THREE.Euler(0, 0, 0),
        rotationSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4,
          (Math.random() - 0.5) * 4
        ),
        delay: Math.random() * 1.6,
        lifespan: 2.0 + Math.random() * 1.5,
        baseScale: 0.6 + Math.random() * 1.4,
        age: 0,
      });
    }

    // Add to whichever scene holds the mountain group
    group.parent?.add(particleMesh) || group.add(particleMesh);

    // Initialise all instances hidden
    const dummy = new THREE.Object3D();
    dummy.scale.set(0, 0, 0);
    dummy.position.set(0, -1000, 0);
    dummy.updateMatrix();
    for (let i = 0; i < COUNT; i++) particleMesh.setMatrixAt(i, dummy.matrix);
    particleMesh.instanceMatrix.needsUpdate = true;
  }

  // ── Per-frame update ─────────────────────────────────

  function update(dt) {
    if (!particleMesh || !particles) return;

    particleElapsed += dt;
    const dummy = new THREE.Object3D();
    let anyAlive = false;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      if (particleElapsed < p.delay) {
        dummy.scale.set(0, 0, 0);
        dummy.position.set(0, -1000, 0);
        dummy.updateMatrix();
        particleMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      p.age += dt;
      if (p.age >= p.lifespan) {
        dummy.scale.set(0, 0, 0);
        dummy.position.set(0, -1000, 0);
        dummy.updateMatrix();
        particleMesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      anyAlive = true;
      const t = p.age;

      tmpPos.copy(p.start).addScaledVector(p.velocity, t);
      tmpPos.y -= 2.5 * t * t; // gravity

      p.rotation.x += p.rotationSpeed.x * dt;
      p.rotation.y += p.rotationSpeed.y * dt;
      p.rotation.z += p.rotationSpeed.z * dt;

      const lifeFrac = p.age / p.lifespan;
      let scale;
      if (lifeFrac < 0.12) scale = p.baseScale * (lifeFrac / 0.12);
      else if (lifeFrac < 0.6) scale = p.baseScale;
      else scale = p.baseScale * (1 - (lifeFrac - 0.6) / 0.4);
      scale = Math.max(0, scale);

      dummy.position.copy(tmpPos);
      dummy.rotation.copy(p.rotation);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      particleMesh.setMatrixAt(i, dummy.matrix);
    }

    particleMesh.instanceMatrix.needsUpdate = true;

    if (!anyAlive && particleElapsed > 4.5) {
      // All particles finished — clean up
      particleMesh.parent?.remove(particleMesh);
      particleMesh.dispose?.();
      particleMesh.geometry.dispose();
      particleMesh.material.dispose();
      particleMesh = null;
      particles = null;
    }
  }

  function reset() {
    dissolved = false;
    dissolveUniform.value = 0;
    material.opacity = 1;
    mesh.visible = true;
  }

  function dispose() {
    if (particleMesh) {
      particleMesh.parent?.remove(particleMesh);
      particleMesh.dispose?.();
      particleMesh.geometry.dispose();
      particleMesh.material.dispose();
      particleMesh = null;
    }
    geo.dispose();
    material.dispose();
  }

  return {
    group,
    dissolve,
    reset,
    update,
    dispose,
    get position() { return group.position; },
  };
}