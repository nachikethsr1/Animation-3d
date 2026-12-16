/**
 * THE LIVING PLANET — forestModel.js
 * The aerial forest: varied terrain, multiple tree species (instanced),
 * rocks, bushes, grass, ferns, flowers.
 *
 * Species (all built procedurally, all instanced for perf):
 *   - Conifer (layered cones + trunk)        — tall, dark
 *   - Broadleaf (blobs + trunk)              — medium, bright
 *   - Birch (thin trunk + small blobs)       — slender, lighter
 *   - Bush (from plantModels.js)
 *   - Grass / fern / flower / pebble clusters
 *
 * Wind: vertex shader injection via onBeforeCompile so foliage sways
 * per-instance based on instance world position (out-of-phase).
 *
 * Terrain is flattened within `mountainFlattenRadius` of the mountain
 * so the mountain base always meets ground cleanly.
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { getQuality } from './qualityManager.js';
import {
  createBushGeometry,
  createGrassTuftGeometry,
  createFernGeometry,
  createFlowerGeometry,
  createPebbleGeometry,
} from './plantModels.js';

// ── Colour helpers ──────────────────────────────────────────

function paintGeo(geo, color) {
  const c = new THREE.Color(color);
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function mergeParts(parts) {
  const normalizedParts = [];
  const mixedIndices = parts.some((part) => Boolean(part.index) !== Boolean(parts[0]?.index));
  try {
    for (const part of parts) {
      normalizedParts.push(mixedIndices && part.index ? part.toNonIndexed() : part);
    }

    const merged = BufferGeometryUtils.mergeGeometries(normalizedParts, false);
    if (!merged) {
      throw new Error('Could not merge forest geometries with incompatible attributes.');
    }

    merged.computeVertexNormals();
    merged.computeBoundingBox();
    return merged;
  } finally {
    for (let i = 0; i < normalizedParts.length; i++) {
      if (normalizedParts[i] !== parts[i]) normalizedParts[i].dispose();
    }
  }
}

// ── Tree species builders (return merged geometry w/ vertex colours) ──

function createConiferGeometry() {
  const parts = [];

  // Trunk
  const trunk = new THREE.CylinderGeometry(0.18, 0.32, 2.2, 6);
  trunk.translate(0, 1.1, 0);
  paintGeo(trunk, 0x4b3320);
  parts.push(trunk);

  // 4 stacked cones
  const layers = 4;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const radius = 2.4 * (1 - t * 0.65);
    const height = 3.0 - t * 0.6;
    const y = 2.2 + i * 1.9 + height / 2;
    const cone = new THREE.ConeGeometry(radius, height, 7, 1);
    cone.translate(0, y, 0);
    const hue = 0.28 + t * 0.04;
    paintGeo(cone, new THREE.Color().setHSL(hue, 0.45, 0.22 + t * 0.06).getHex());
    parts.push(cone);
  }

  return mergeParts(parts);
}

function createBroadleafGeometry(rng = Math.random) {
  const parts = [];

  // Trunk
  const trunk = new THREE.CylinderGeometry(0.22, 0.35, 2.6, 6);
  trunk.translate(0, 1.3, 0);
  paintGeo(trunk, 0x5a3a1e);
  parts.push(trunk);

  // 2–3 foliage blobs
  const blobCount = 2 + Math.floor(rng() * 2);
  const blobs = [
    { pos: [0, 4.2, 0], r: 2.1 },
    { pos: [1.3, 4.8, 0.6], r: 1.6 },
    { pos: [-1.2, 5.0, -0.7], r: 1.5 },
  ];
  for (let i = 0; i < blobCount; i++) {
    const b = blobs[i];
    const geo = new THREE.IcosahedronGeometry(b.r, 1);
    geo.translate(b.pos[0], b.pos[1], b.pos[2]);
    const hue = 0.29 + rng() * 0.04;
    paintGeo(geo, new THREE.Color().setHSL(hue, 0.5, 0.28 + rng() * 0.06).getHex());
    parts.push(geo);
  }

  return mergeParts(parts);
}

function createBirchGeometry(rng = Math.random) {
  const parts = [];

  // Thin pale trunk
  const trunk = new THREE.CylinderGeometry(0.12, 0.18, 3.4, 5);
  trunk.translate(0, 1.7, 0);
  paintGeo(trunk, 0xd8d2c0);
  parts.push(trunk);

  // Small clusters at top
  const clusters = [
    [0, 4.6, 0, 1.4],
    [0.7, 5.2, 0.4, 1.0],
    [-0.5, 5.0, -0.5, 0.9],
  ];
  for (const [x, y, z, r] of clusters) {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.translate(x, y, z);
    const hue = 0.27 + rng() * 0.05;
    paintGeo(g, new THREE.Color().setHSL(hue, 0.45, 0.32).getHex());
    parts.push(g);
  }

  return mergeParts(parts);
}

// ── Terrain height field ────────────────────────────────────

function makeHeightFunction(seed, mountainPos, flattenRadius) {
  const s = seed * 1.7;
  return function heightAt(x, z) {
    let h = 0;
    h += Math.sin(x * 0.04 + s * 1.1) * Math.cos(z * 0.04 + s * 2.3) * 7;
    h += Math.sin(x * 0.09 + s * 2.1) * Math.cos(z * 0.09 + s * 3.7) * 3;
    h += Math.sin(x * 0.18 + s * 0.5) * Math.cos(z * 0.18 + s * 1.9) * 1.2;

    if (mountainPos) {
      const dx = x - mountainPos.x;
      const dz = z - mountainPos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const flatStart = flattenRadius * 0.55;
      const flatEnd = flattenRadius;
      if (dist < flatEnd) {
        const t = Math.max(0, Math.min(1, (dist - flatStart) / (flatEnd - flatStart)));
        // smoothstep
        const k = t * t * (3 - 2 * t);
        h *= k;
      }
    }
    return h;
  };
}

function buildTerrain(heightAt, size, segments) {
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
  }
  geo.computeVertexNormals();

  // Vertex colour: subtle grass/soil variation
  const colors = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(0x4a6a2a);
  const dirt = new THREE.Color(0x5a4a2a);
  const dark = new THREE.Color(0x2e4a1c);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const variation = (Math.sin(x * 0.12) + Math.cos(z * 0.11)) * 0.5;
    const heightMod = Math.min(1, Math.max(0, (y + 4) / 12));

    tmp.copy(dirt).lerp(grass, 0.4 + variation * 0.3).lerp(dark, heightMod * 0.35);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// ── Wind shader injection ────────────────────────────────────

function applyWindShader(material, windUniform) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;

    shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec3 instPos = instanceMatrix[3].xyz;
       #else
         vec3 instPos = vec3(0.0);
       #endif
       float phase = instPos.x * 0.35 + instPos.z * 0.4;
       float heightFactor = smoothstep(0.5, 5.0, position.y);
       float swayX = sin(uWindTime * 1.4 + phase) * 0.12 * heightFactor;
       float swayZ = cos(uWindTime * 1.15 + phase * 1.2) * 0.09 * heightFactor;
       transformed.x += swayX;
       transformed.z += swayZ;
      `
    );
  };
}

// ── Main factory ────────────────────────────────────────────

export function createForest({
  size = 200,
  segments = 90,
  seed = 1,
  mountainPosition = new THREE.Vector3(),
  mountainFlattenRadius = 40,
  treeCount = 240,
} = {}) {
  const q = getQuality();
  treeCount = Math.round(treeCount * q.foliageScale);
  const group = new THREE.Group();
  const rng = (() => {
    let s = seed;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  })();

  // ── Height field ──────────────────────────────────────
  const heightAt = makeHeightFunction(seed, mountainPosition, mountainFlattenRadius);

  // ── Terrain ───────────────────────────────────────────
  const terrainGeo = buildTerrain(heightAt, size, segments);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    metalness: 0,
    flatShading: false,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  group.add(terrainMesh);

  // ── Shared wind + material config ─────────────────────
  const windUniform = { value: 0 };
  const foliageMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.85,
    metalness: 0.02,
  });
  applyWindShader(foliageMat, windUniform);

  // ── Tree species geometries ───────────────────────────
  const species = [
    { name: 'conifer',   geo: createConiferGeometry(),                 weight: 0.38 },
    { name: 'broadleaf', geo: createBroadleafGeometry(rng),            weight: 0.34 },
    { name: 'birch',     geo: createBirchGeometry(rng),                weight: 0.28 },
  ];

  // Distribute trees by weight
  const treeInstances = { conifer: [], broadleaf: [], birch: [] };
  const placed = [];

  // Simple grid-jitter placement to reduce clumping
  const half = size / 2 - 4;
  const gridN = Math.ceil(Math.sqrt(treeCount));
  const cellSize = (half * 2) / gridN;

  for (let gi = 0; gi < gridN; gi++) {
    for (let gj = 0; gj < gridN; gj++) {
      if (placed.length >= treeCount) break;

      const cx = -half + gi * cellSize + cellSize * (0.3 + rng() * 0.4);
      const cz = -half + gj * cellSize + cellSize * (0.3 + rng() * 0.4);

      // Skip near mountain
      if (mountainPosition) {
        const d = Math.hypot(cx - mountainPosition.x, cz - mountainPosition.z);
        if (d < 24) continue;
      }

      // Pick species by weight
      const r = rng();
      let acc = 0;
      let chosen = species[0];
      for (const sp of species) {
        acc += sp.weight;
        if (r <= acc) { chosen = sp; break; }
      }

      const y = heightAt(cx, cz);
      const scale = 0.75 + rng() * 0.65;
      const rotation = rng() * Math.PI * 2;
      const tiltX = (rng() - 0.5) * 0.06;
      const tiltZ = (rng() - 0.5) * 0.06;

      treeInstances[chosen.name].push({
        position: new THREE.Vector3(cx, y - 0.15, cz),
        scale,
        rotation,
        tiltX,
        tiltZ,
      });
      placed.push(chosen.name);
    }
  }

  // Build instanced meshes
  const treeMeshes = [];
  for (const sp of species) {
    const list = treeInstances[sp.name];
    if (list.length === 0) continue;

    const inst = new THREE.InstancedMesh(sp.geo, foliageMat, list.length);
    inst.frustumCulled = false;
    inst.castShadow = true;
    inst.receiveShadow = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      dummy.position.copy(t.position);
      dummy.rotation.set(t.tiltX, t.rotation, t.tiltZ);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;

    group.add(inst);
    treeMeshes.push(inst);
  }

  // ── Bushes (instanced) ────────────────────────────────
  const bushGeo = createBushGeometry(rng);
  const BUSH_COUNT = Math.round(180 * q.foliageScale);
  const bushInst = new THREE.InstancedMesh(bushGeo, foliageMat, BUSH_COUNT);
  bushInst.frustumCulled = false;
  bushInst.castShadow = true;
  {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < BUSH_COUNT; i++) {
      const bx = (rng() - 0.5) * (size - 8);
      const bz = (rng() - 0.5) * (size - 8);
      if (mountainPosition &&
          Math.hypot(bx - mountainPosition.x, bz - mountainPosition.z) < 22) {
        dummy.position.set(0, -1000, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        bushInst.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const by = heightAt(bx, bz) - 0.05;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      const s = 0.7 + rng() * 0.9;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      bushInst.setMatrixAt(i, dummy.matrix);
    }
    bushInst.instanceMatrix.needsUpdate = true;
    group.add(bushInst);
  }

  // ── Grass tufts ───────────────────────────────────────
  const grassGeo = createGrassTuftGeometry(rng);
  const grassMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.9,
  });
  applyWindShader(grassMat, windUniform);
  const GRASS_COUNT = Math.round(900 * q.foliageScale);
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, GRASS_COUNT);
  grassInst.frustumCulled = false;
  grassInst.castShadow = false;
  grassInst.receiveShadow = true;
  {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < GRASS_COUNT; i++) {
      // Cluster near the visible center-ish area for perf
      const gx = (rng() - 0.5) * (size - 10);
      const gz = (rng() - 0.5) * (size - 10);
      if (mountainPosition &&
          Math.hypot(gx - mountainPosition.x, gz - mountainPosition.z) < 18) {
        dummy.position.set(0, -1000, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        grassInst.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const gy = heightAt(gx, gz);
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      const s = 0.6 + rng() * 0.8;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;
    group.add(grassInst);
  }

  // ── Ferns ─────────────────────────────────────────────
  const fernGeo = createFernGeometry(rng);
  const FERN_COUNT = Math.round(140 * q.foliageScale);
  const fernInst = new THREE.InstancedMesh(fernGeo, foliageMat, FERN_COUNT);
  fernInst.frustumCulled = false;
  fernInst.castShadow = false;
  {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < FERN_COUNT; i++) {
      const fx = (rng() - 0.5) * (size - 10);
      const fz = (rng() - 0.5) * (size - 10);
      if (mountainPosition &&
          Math.hypot(fx - mountainPosition.x, fz - mountainPosition.z) < 20) {
        dummy.position.set(0, -1000, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        fernInst.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const fy = heightAt(fx, fz);
      dummy.position.set(fx, fy, fz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      const s = 0.7 + rng() * 0.7;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      fernInst.setMatrixAt(i, dummy.matrix);
    }
    fernInst.instanceMatrix.needsUpdate = true;
    group.add(fernInst);
  }

  // ── Flowers (two colour variants) ─────────────────────
  const flowerColors = [0xffd54a, 0xff8fb0, 0xa8c8ff];
  const flowerInsts = [];
  for (const colorHex of flowerColors) {
    const fGeo = createFlowerGeometry(colorHex, rng);
    const COUNT = Math.round(60 * q.foliageScale);
    const inst = new THREE.InstancedMesh(fGeo, foliageMat, COUNT);
    inst.frustumCulled = false;
    inst.castShadow = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < COUNT; i++) {
      const fx = (rng() - 0.5) * (size - 12);
      const fz = (rng() - 0.5) * (size - 12);
      if (mountainPosition &&
          Math.hypot(fx - mountainPosition.x, fz - mountainPosition.z) < 22) {
        dummy.position.set(0, -1000, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const fy = heightAt(fx, fz);
      dummy.position.set(fx, fy, fz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      const s = 0.9 + rng() * 0.5;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
    flowerInsts.push(inst);
  }

  // ── Pebbles / small rocks ─────────────────────────────
  const pebbleGeo = createPebbleGeometry(rng);
  const PEBBLE_COUNT = Math.round(120 * q.foliageScale);
  const pebbleMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.9,
  });
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, PEBBLE_COUNT);
  pebbleInst.frustumCulled = false;
  pebbleInst.castShadow = true;
  {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < PEBBLE_COUNT; i++) {
      const px = (rng() - 0.5) * (size - 10);
      const pz = (rng() - 0.5) * (size - 10);
      const py = heightAt(px, pz);
      dummy.position.set(px, py, pz);
      dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
      const s = 0.5 + rng() * 1.2;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      pebbleInst.setMatrixAt(i, dummy.matrix);
    }
    pebbleInst.instanceMatrix.needsUpdate = true;
    group.add(pebbleInst);
  }

  // Correct manual bounds → real frustum culling for every instanced mesh.
  // (Hidden skip-instances sit at y=-1000 with scale 0, so auto-bounds
  // would be useless — the forest never exceeds this sphere.)
  const forestBounds = new THREE.Sphere(new THREE.Vector3(0, 8, 0), size * 0.72 + 16);
  group.traverse((o) => {
    if (o.isInstancedMesh) {
      o.boundingSphere = forestBounds.clone();
      o.frustumCulled = true;
    }
  });

  // ── Public API ────────────────────────────────────────
  return {
    group,
    heightAt,

    update(dt, elapsed) {
      windUniform.value = elapsed;
    },

    dispose() {
      group.traverse((o) => { if (o.isInstancedMesh && o.dispose) o.dispose(); });
      terrainGeo.dispose();
      terrainMat.dispose();
      foliageMat.dispose();
      grassMat.dispose();
      pebbleMat.dispose();
      species.forEach(s => s.geo.dispose());
      bushGeo.dispose();
      grassGeo.dispose();
      fernGeo.dispose();
      pebbleGeo.dispose();
      flowerInsts.forEach(inst => inst.geometry.dispose());
    },
  };
}