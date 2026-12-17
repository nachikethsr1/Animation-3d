/** Original Gemini prehistoric terrain/vegetation extracted as a managed scene module. */
import * as THREE from 'three';
import { disposeGeneratedModel } from './sourceModelUtils.js';

        export const GROUND_HEIGHT = 0.0;

        const ENVIRONMENT_CONFIG = {
            groundHeight: GROUND_HEIGHT,
            terrainSize: 96,               // Visible & fog-faded terrain span
            terrainSegments: 112,          // Balanced low-poly / smooth vertex resolution for mobile
            shortGrassMaxCount: 16000,     // Instanced short grass blades
            tallGrassMaxCount: 2800,       // Instanced tall grazing grass blades in separated clusters
            treeCount: 10,                 // Sparse perimeter & background trees leaving center open
            bushCount: 14,                 // Low-poly perimeter shrubs/bushes
            fogColor: 0xc8d5c2,            // Soft prehistoric atmospheric haze
            fogDensity: 0.022,             // FogExp2 density for seamless horizon blending
            centralClearRadius: 8.5,       // Guaranteed open area for standing, walking, jumping & interactions
            tallPatchCenters: [
                { x: -6.8, z: 5.4, radius: 1.75 },
                { x:  7.2, z: 4.8, radius: 1.65 },
                { x: -5.6, z: -6.6, radius: 1.6 },
                { x:  6.4, z: -7.2, radius: 1.8 },
                { x:  0.8, z:  9.4, radius: 1.5 },
                { x: -9.6, z: -0.6, radius: 1.7 }
            ]
        };

        // Configurable grass exclusion zones (circles or rectangles)
        // Grass is omitted inside these zones so animated animals never clip through blades
        const grassExclusionZones = [];

        /**
         * Registers a zone where grass blades and bushes must not spawn.
         * Supports circular zones { type: 'circle', x, z, radius } or
         * axis-aligned boxes { type: 'box', minX, maxX, minZ, maxZ }.
         */
        export function addGrassExclusionZone(zone) {
            if (!zone || typeof zone !== 'object') return;
            if (zone.radius !== undefined) {
                grassExclusionZones.push({
                    type: 'circle',
                    x: Number(zone.x) || 0,
                    z: Number(zone.z) || 0,
                    radius: Math.max(0, Number(zone.radius) || 0)
                });
            } else if (
                zone.minX !== undefined && zone.maxX !== undefined &&
                zone.minZ !== undefined && zone.maxZ !== undefined
            ) {
                grassExclusionZones.push({
                    type: 'box',
                    minX: Number(zone.minX),
                    maxX: Number(zone.maxX),
                    minZ: Number(zone.minZ),
                    maxZ: Number(zone.maxZ)
                });
            }
        }

        function clearGrassExclusionZones() {
            grassExclusionZones.length = 0;
        }

        function isPointExcludedFromGrass(x, z, padding = 0) {
            // Keep central open arena clear for placement, walking, jumping, and interactions
            const distCenterSq = x * x + z * z;
            const clearR = ENVIRONMENT_CONFIG.centralClearRadius + padding;
            if (distCenterSq < clearR * clearR) return true;

            for (let i = 0; i < grassExclusionZones.length; i++) {
                const zone = grassExclusionZones[i];
                if (zone.type === 'circle') {
                    const dx = x - zone.x;
                    const dz = z - zone.z;
                    const r = zone.radius + padding;
                    if (dx * dx + dz * dz < r * r) return true;
                } else if (zone.type === 'box') {
                    if (
                        x >= zone.minX - padding && x <= zone.maxX + padding &&
                        z >= zone.minZ - padding && z <= zone.maxZ + padding
                    ) {
                        return true;
                    }
                }
            }
            return false;
        }

        // Deterministic PRNG so terrain & vegetation layout remain repeatable and clean
        function createSeededRandom(seed = 202607) {
            let s = seed % 2147483647;
            if (s <= 0) s += 2147483646;
            return () => {
                s = (s * 16807) % 2147483647;
                return (s - 1) / 2147483646;
            };
        }

        // =====================================================================
        // 2. TERRAIN HEIGHT FUNCTION & PROCEDURAL GROUND MESH
        // Keeps the central plain gently level around GROUND_HEIGHT while adding
        // subtle natural undulation and soft rolling hills in the distance.
        // =====================================================================
        export function getTerrainHeight(x, z) {
            const distFromCenter = Math.hypot(x, z);

            // Smooth mask: 0 in the central model area, rising smoothly to 1 beyond r = 9m
            const outerMask = THREE.MathUtils.smoothstep(distFromCenter, 7.5, 24.0);
            // Very subtle micro-undulation across the plain (kept gentle near center)
            const subtlePlain =
                (Math.sin(x * 0.14 + 0.4) * Math.cos(z * 0.12 - 0.3) * 0.08 +
                 Math.sin((x + z) * 0.07) * 0.06) *
                THREE.MathUtils.smoothstep(distFromCenter, 4.5, 16.0);

            // Soft rolling prehistoric hills in the mid/far distance
            const rollingHills =
                (Math.sin(x * 0.065 + 1.1) * Math.cos(z * 0.058 + 0.6) * 2.4 +
                 Math.sin(x * 0.11 - z * 0.085) * 1.15 +
                 Math.max(0, distFromCenter - 18) * 0.045) * outerMask;

            return ENVIRONMENT_CONFIG.groundHeight + subtlePlain + rollingHills;
        }

        function createTerrain(config) {
            const geom = new THREE.PlaneGeometry(
                config.terrainSize,
                config.terrainSize,
                config.terrainSegments,
                config.terrainSegments
            );
            geom.rotateX(-Math.PI / 2);

            const posAttr = geom.attributes.position;
            const count = posAttr.count;
            const colors = new Float32Array(count * 3);

            const colorFlat = new THREE.Color(0x6b8a4e);    // Natural meadow green
            const colorLow = new THREE.Color(0x5b7a42);     // Slightly deeper valley/hollow green
            const colorHill = new THREE.Color(0x7c985a);    // Sunlit ridge/hill green
            const tmpColor = new THREE.Color();

            for (let i = 0; i < count; i++) {
                const x = posAttr.getX(i);
                const z = posAttr.getZ(i);
                const y = getTerrainHeight(x, z);
                posAttr.setY(i, y);

                // Blend vertex colors smoothly based on elevation & subtle variation
                const elevNorm = THREE.MathUtils.clamp((y - config.groundHeight + 0.3) / 3.2, 0, 1);
                if (elevNorm < 0.45) {
                    tmpColor.lerpColors(colorLow, colorFlat, elevNorm / 0.45);
                } else {
                    tmpColor.lerpColors(colorFlat, colorHill, (elevNorm - 0.45) / 0.55);
                }
                const grain = Math.sin(x * 0.37) * Math.cos(z * 0.31) * 0.035;
                tmpColor.offsetHSL(0, 0, grain);

                colors[i * 3] = tmpColor.r;
                colors[i * 3 + 1] = tmpColor.g;
                colors[i * 3 + 2] = tmpColor.b;
            }

            geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            geom.computeVertexNormals();

            const mat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.94,
                metalness: 0.0,
                flatShading: true
            });

            const mesh = new THREE.Mesh(geom, mat);
            mesh.receiveShadow = true;
            mesh.name = 'PrehistoricGround';
            return mesh;
        }

        // =====================================================================
        // 3. CUSTOM TAPERED GRASS BLADE GEOMETRY & WIND SHADER INJECTION
        // Lightweight instanced blades with subtle vertex-based wind animation
        // =====================================================================
        function createGrassBladeGeometry(width = 0.045, height = 0.28, segments = 3) {
            const positions = [];
            const indices = [];
            const heightFactors = []; // 0 at root, 1 at tip (used for wind bend)

            for (let i = 0; i <= segments; i++) {
                const t = i / segments;
                const y = t * height;
                // Taper blade width toward a sharp tip
                const halfW = (width * 0.5) * (1 - Math.pow(t, 1.35) * 0.88);
                // Gentle natural curve along blade length
                const zCurve = Math.pow(t, 1.7) * height * 0.14;

                positions.push(-halfW, y, zCurve);
                positions.push( halfW, y, zCurve);
                heightFactors.push(t, t);
            }

            for (let i = 0; i < segments; i++) {
                const rowA = i * 2;
                const rowB = (i + 1) * 2;
                indices.push(rowA, rowB, rowA + 1);
                indices.push(rowA + 1, rowB, rowB + 1);
            }

            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geom.setAttribute('aHeightFactor', new THREE.Float32BufferAttribute(heightFactors, 1));
            geom.setIndex(indices);
            geom.computeVertexNormals();
            return geom;
        }

        function createWindGrassMaterial(uniforms, baseRoughness = 0.88) {
            const mat = new THREE.MeshStandardMaterial({
                roughness: baseRoughness,
                metalness: 0.0,
                side: THREE.DoubleSide
            });

            mat.onBeforeCompile = (shader) => {
                shader.uniforms.uTime = uniforms.uTime;
                shader.uniforms.uWindStrength = uniforms.uWindStrength;

                shader.vertexShader = shader.vertexShader
                    .replace(
                        '#include <common>',
                        `#include <common>
                        attribute float aHeightFactor;
                        uniform float uTime;
                        uniform float uWindStrength;`
                    )
                    .replace(
                        '#include <begin_vertex>',
                        `#include <begin_vertex>
                        vec4 instWorldPos = vec4(transformed, 1.0);
                        #ifdef USE_INSTANCING
                            instWorldPos = instanceMatrix * instWorldPos;
                        #endif
                        float gust = sin(instWorldPos.x * 0.28 + instWorldPos.z * 0.22 + uTime * 1.55) * 0.65
                                   + cos(instWorldPos.x * 0.65 - uTime * 2.1) * 0.35;
                        float bend = pow(aHeightFactor, 1.65) * uWindStrength * (0.045 + 0.04 * gust);
                        transformed.x += bend;
                        transformed.z += bend * 0.45;`
                    );
            };
            mat.customProgramCacheKey = () => 'prehistoric-wind-grass-v1';
            return mat;
        }

        /**
         * Creates the main short grass field covering the terrain while respecting
         * the central open area and any registered grass exclusion zones.
         */
        function createShortGrass(config, windUniforms) {
            const bladeGeom = createGrassBladeGeometry(0.042, 0.24, 3);
            const bladeMat = createWindGrassMaterial(windUniforms, 0.9);
            const instanced = new THREE.InstancedMesh(bladeGeom, bladeMat, config.shortGrassMaxCount);
            instanced.receiveShadow = false; // Keep mobile GPU fast while ground receives shadows
            instanced.castShadow = false;
            instanced.name = 'ShortGrassField';

            const rand = createSeededRandom(1101);
            const dummy = new THREE.Object3D();
            const palette = [
                new THREE.Color(0x6c8e4b),
                new THREE.Color(0x5f8141),
                new THREE.Color(0x7c9c56),
                new THREE.Color(0x648546)
            ];
            const tmpColor = new THREE.Color();

            const placements = [];
            const halfSpan = config.terrainSize * 0.42;
            let attempts = 0;
            const maxAttempts = config.shortGrassMaxCount * 5;

            while (placements.length < config.shortGrassMaxCount && attempts < maxAttempts) {
                attempts++;
                // Bias slightly toward foreground/midground where detail matters most
                const rx = (rand() - 0.5) * 2 * halfSpan;
                const rz = (rand() - 0.5) * 2 * halfSpan;

                if (isPointExcludedFromGrass(rx, rz, 0.35)) continue;

                const y = getTerrainHeight(rx, rz);
                const scaleY = 0.65 + rand() * 0.65;
                const scaleXZ = 0.75 + rand() * 0.55;
                const rotY = rand() * Math.PI * 2;
                const leanX = (rand() - 0.5) * 0.18;
                const colorIdx = Math.floor(rand() * palette.length);

                placements.push({ x: rx, y, z: rz, scaleXZ, scaleY, rotY, leanX, colorIdx });
            }

            function applyDensity(ratio) {
                const activeCount = Math.min(
                    placements.length,
                    Math.max(100, Math.floor(placements.length * ratio))
                );
                for (let i = 0; i < placements.length; i++) {
                    const p = placements[i];
                    if (i < activeCount) {
                        dummy.position.set(p.x, p.y - 0.01, p.z);
                        dummy.rotation.set(p.leanX, p.rotY, 0);
                        dummy.scale.set(p.scaleXZ, p.scaleY, p.scaleXZ);
                    } else {
                        dummy.position.set(0, -100, 0);
                        dummy.scale.set(0.0001, 0.0001, 0.0001);
                    }
                    dummy.updateMatrix();
                    instanced.setMatrixAt(i, dummy.matrix);

                    tmpColor.copy(palette[p.colorIdx]);
                    instanced.setColorAt(i, tmpColor);
                }
                instanced.count = activeCount;
                instanced.instanceMatrix.needsUpdate = true;
                if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
            }

            applyDensity(1.0);
            return { mesh: instanced, setDensity: applyDensity };
        }

        /**
         * Creates small, separated clusters of taller grass around the outer perimeter
         * of the open plain (suitable for natural grazing scenes without blocking center).
         */
        function createTallGrassPatches(config, windUniforms) {
            const bladeGeom = createGrassBladeGeometry(0.058, 0.68, 4);
            const bladeMat = createWindGrassMaterial(windUniforms, 0.86);
            const instanced = new THREE.InstancedMesh(bladeGeom, bladeMat, config.tallGrassMaxCount);
            instanced.castShadow = false;
            instanced.receiveShadow = false;
            instanced.name = 'TallGrassPatches';

            const rand = createSeededRandom(2209);
            const dummy = new THREE.Object3D();
            const palette = [
                new THREE.Color(0x658844),
                new THREE.Color(0x769850),
                new THREE.Color(0x57773b),
                new THREE.Color(0x83a259)
            ];
            const tmpColor = new THREE.Color();

            const placements = [];
            const patches = config.tallPatchCenters;
            const bladesPerPatch = Math.floor(config.tallGrassMaxCount / patches.length);

            for (let c = 0; c < patches.length; c++) {
                const center = patches[c];
                let added = 0;
                let tries = 0;
                while (added < bladesPerPatch && tries < bladesPerPatch * 6) {
                    tries++;
                    // Cluster naturally within patch radius using sqrt for even radial spread
                    const angle = rand() * Math.PI * 2;
                    const dist = Math.sqrt(rand()) * center.radius;
                    const bx = center.x + Math.cos(angle) * dist;
                    const bz = center.z + Math.sin(angle) * dist;

                    if (isPointExcludedFromGrass(bx, bz, 0.25)) continue;

                    const by = getTerrainHeight(bx, bz);
                    const falloff = 1 - (dist / (center.radius * 1.15));
                    const scaleY = (0.68 + rand() * 0.52) * THREE.MathUtils.clamp(falloff + 0.35, 0.55, 1.2);
                    const scaleXZ = 0.8 + rand() * 0.45;
                    const rotY = rand() * Math.PI * 2;
                    const leanX = (rand() - 0.5) * 0.22;
                    const colorIdx = Math.floor(rand() * palette.length);

                    placements.push({ x: bx, y: by, z: bz, scaleXZ, scaleY, rotY, leanX, colorIdx });
                    added++;
                }
            }

            function applyDensity(ratio) {
                const activeCount = Math.min(
                    placements.length,
                    Math.max(40, Math.floor(placements.length * ratio))
                );
                for (let i = 0; i < placements.length; i++) {
                    const p = placements[i];
                    if (i < activeCount) {
                        dummy.position.set(p.x, p.y - 0.015, p.z);
                        dummy.rotation.set(p.leanX, p.rotY, 0);
                        dummy.scale.set(p.scaleXZ, p.scaleY, p.scaleXZ);
                    } else {
                        dummy.position.set(0, -100, 0);
                        dummy.scale.set(0.0001, 0.0001, 0.0001);
                    }
                    dummy.updateMatrix();
                    instanced.setMatrixAt(i, dummy.matrix);
                    tmpColor.copy(palette[p.colorIdx]);
                    instanced.setColorAt(i, tmpColor);
                }
                instanced.count = activeCount;
                instanced.instanceMatrix.needsUpdate = true;
                if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
            }

            applyDensity(1.0);
            return { mesh: instanced, setDensity: applyDensity };
        }

        // =====================================================================
        // 4. PREHISTORIC TREES & BUSHES (Perimeter & Midground Depth)
        // Low-poly trunks, branches, and layered foliage crowns without clutter
        // =====================================================================
        function buildSingleLowPolyTree(rand, barkMat, foliageMatA, foliageMatB) {
            const tree = new THREE.Group();
            const trunkH = 2.6 + rand() * 1.4;
            const trunkRBottom = 0.26 + rand() * 0.10;
            const trunkRTop = trunkRBottom * 0.56;

            // Main trunk
            const trunkGeom = new THREE.CylinderGeometry(trunkRTop, trunkRBottom, trunkH, 6);
            trunkGeom.translate(0, trunkH * 0.5, 0);
            const trunk = new THREE.Mesh(trunkGeom, barkMat);
            trunk.castShadow = true;
            trunk.receiveShadow = true;
            tree.add(trunk);

            // Two angled primary branches
            for (let b = 0; b < 2; b++) {
                const dir = b === 0 ? 1 : -1;
                const branchLen = 1.25 + rand() * 0.45;
                const branchGeom = new THREE.CylinderGeometry(0.055, 0.11, branchLen, 5);
                branchGeom.translate(0, branchLen * 0.5, 0);
                const branch = new THREE.Mesh(branchGeom, barkMat);
                branch.position.set(0, trunkH * (0.68 + b * 0.12), 0);
                branch.rotation.z = dir * (0.48 + rand() * 0.18);
                branch.rotation.y = rand() * Math.PI * 2;
                branch.castShadow = true;
                tree.add(branch);

                // Branch tip foliage cluster
                const tipLeaf = new THREE.Mesh(
                    new THREE.DodecahedronGeometry(1.05 + rand() * 0.35, 0),
                    b === 0 ? foliageMatA : foliageMatB
                );
                tipLeaf.scale.set(1.2, 0.72, 1.1);
                tipLeaf.position.set(
                    Math.sin(branch.rotation.z) * branchLen * 0.85,
                    trunkH * (0.68 + b * 0.12) + Math.cos(branch.rotation.z) * branchLen * 0.85,
                    0
                );
                tipLeaf.castShadow = true;
                tipLeaf.receiveShadow = true;
                tree.add(tipLeaf);
            }

            // Main upper canopy clusters (broad prehistoric conifer/cycads-inspired crown)
            const crownMain = new THREE.Mesh(
                new THREE.DodecahedronGeometry(1.55 + rand() * 0.4, 0),
                foliageMatA
            );
            crownMain.scale.set(1.32, 0.78, 1.25);
            crownMain.position.set(0, trunkH + 0.65, 0);
            crownMain.castShadow = true;
            crownMain.receiveShadow = true;
            tree.add(crownMain);

            const crownUpper = new THREE.Mesh(
                new THREE.DodecahedronGeometry(1.05 + rand() * 0.25, 0),
                foliageMatB
            );
            crownUpper.scale.set(1.18, 0.72, 1.15);
            crownUpper.position.set(0.22, trunkH + 1.32, -0.14);
            crownUpper.castShadow = true;
            tree.add(crownUpper);

            return tree;
        }

        function createTrees(config) {
            const group = new THREE.Group();
            group.name = 'PrehistoricTreesAndBushes';

            const barkMat = new THREE.MeshStandardMaterial({
                color: 0x5c4738,
                roughness: 0.92,
                metalness: 0.0,
                flatShading: true
            });
            const foliageMatA = new THREE.MeshStandardMaterial({
                color: 0x4b6e3c,
                roughness: 0.88,
                metalness: 0.0,
                flatShading: true
            });
            const foliageMatB = new THREE.MeshStandardMaterial({
                color: 0x5c8046,
                roughness: 0.86,
                metalness: 0.0,
                flatShading: true
            });

            const rand = createSeededRandom(3307);
            const treePositions = [];

            // Distribute trees in a natural ring around the open central plain & background
            for (let i = 0; i < config.treeCount; i++) {
                const sectorAngle = (i / config.treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
                // Keep a wider visual opening toward the front-right camera corridor
                const radius = 14.5 + rand() * 14.0;
                const tx = Math.cos(sectorAngle) * radius;
                const tz = Math.sin(sectorAngle) * radius;
                const ty = getTerrainHeight(tx, tz);

                const tree = buildSingleLowPolyTree(rand, barkMat, foliageMatA, foliageMatB);
                const scale = 0.85 + rand() * 0.45;
                tree.position.set(tx, ty - 0.05, tz);
                tree.rotation.y = rand() * Math.PI * 2;
                tree.scale.setScalar(scale);

                // Register exclusion zone around each tree trunk/canopy base
                addGrassExclusionZone({ type: 'circle', x: tx, z: tz, radius: 1.55 * scale });
                treePositions.push({ x: tx, z: tz, r: 2.2 * scale });
                group.add(tree);
            }

            // Add a small number of low-poly bushes near edges & near trees
            const bushGeom = new THREE.DodecahedronGeometry(0.62, 0);
            bushGeom.scale(1.3, 0.72, 1.15);

            for (let b = 0; b < config.bushCount; b++) {
                const angle = (b / config.bushCount) * Math.PI * 2 + rand() * 0.4;
                const rad = 11.2 + rand() * 12.5;
                const bx = Math.cos(angle) * rad;
                const bz = Math.sin(angle) * rad;

                if (isPointExcludedFromGrass(bx, bz, 0.9)) continue;

                const by = getTerrainHeight(bx, bz);
                const bush = new THREE.Mesh(bushGeom, b % 2 === 0 ? foliageMatA : foliageMatB);
                const bScale = 0.65 + rand() * 0.55;
                bush.position.set(bx, by + 0.18 * bScale, bz);
                bush.rotation.y = rand() * Math.PI * 2;
                bush.scale.setScalar(bScale);
                bush.castShadow = true;
                bush.receiveShadow = true;
                group.add(bush);
            }

            return group;
        }

        // =====================================================================
        // 5. ATMOSPHERIC FOG & OUTDOOR LIGHTING
        // Soft sunlight, natural shadows, gentle sky gradient & smooth horizon blend
        // =====================================================================
        function createEnvironmentFog(scene, config) {
            const fog = new THREE.FogExp2(config.fogColor, config.fogDensity);
            scene.fog = fog;
            scene.background = new THREE.Color(config.fogColor);
            return fog;
        }

        function createLighting(scene) {
            // Soft sky/ground hemisphere bounce light
            const hemiLight = new THREE.HemisphereLight(0xeef6ea, 0x6f7d5b, 0.85);
            hemiLight.position.set(0, 25, 0);
            scene.add(hemiLight);

            // Angled prehistoric sunlight casting soft shadows over the grassland
            const sunLight = new THREE.DirectionalLight(0xfff4dc, 1.85);
            sunLight.position.set(16, 22, 14);
            sunLight.castShadow = true;
            sunLight.shadow.mapSize.width = 1024;
            sunLight.shadow.mapSize.height = 1024;
            sunLight.shadow.camera.near = 2;
            sunLight.shadow.camera.far = 58;

            const bounds = 16;
            sunLight.shadow.camera.left = -bounds;
            sunLight.shadow.camera.right = bounds;
            sunLight.shadow.camera.top = bounds;
            sunLight.shadow.camera.bottom = -bounds;
            sunLight.shadow.bias = -0.0005;
            sunLight.shadow.normalBias = 0.02;
            scene.add(sunLight);

            // Subtle cool fill light from opposite horizon for depth
            const fillLight = new THREE.DirectionalLight(0xc9dce6, 0.45);
            fillLight.position.set(-14, 9, -12);
            scene.add(fillLight);

            return { hemiLight, sunLight, fillLight };
        }

        // =====================================================================
        // 6. OPTIONAL VISUALIZATION FOR GRASS EXCLUSION ZONES (FOR DEBUGGING)
        // =====================================================================
        function createExclusionZoneDebugGroup() {
            const group = new THREE.Group();
            group.visible = false;
            group.name = 'ExclusionZoneDebugOverlay';

            const ringMat = new THREE.MeshBasicMaterial({
                color: 0xe07a38,
                wireframe: true,
                transparent: true,
                opacity: 0.45
            });

            // Central open area ring
            const centerRing = new THREE.Mesh(
                new THREE.RingGeometry(ENVIRONMENT_CONFIG.centralClearRadius - 0.12, ENVIRONMENT_CONFIG.centralClearRadius, 36),
                ringMat
            );
            centerRing.rotation.x = -Math.PI / 2;
            centerRing.position.y = GROUND_HEIGHT + 0.05;
            group.add(centerRing);

            // Registered custom exclusion zones
            for (const zone of grassExclusionZones) {
                if (zone.type === 'circle') {
                    const rMesh = new THREE.Mesh(
                        new THREE.RingGeometry(Math.max(0.1, zone.radius - 0.1), zone.radius, 24),
                        ringMat
                    );
                    rMesh.rotation.x = -Math.PI / 2;
                    rMesh.position.set(zone.x, getTerrainHeight(zone.x, zone.z) + 0.05, zone.z);
                    group.add(rMesh);
                }
            }

            return group;
        }

        // =====================================================================
        // 7. SCENE INITIALIZATION, CAMERA PRESETS & RENDER LOOP
        // =====================================================================

export function createPrehistoricTerrain({ scene = null, qualityScale = 1, exclusionZones = [] } = {}) {
  clearGrassExclusionZones();
  for (const zone of exclusionZones) addGrassExclusionZone(zone);
  const scale = Math.max(0.25, Math.min(1, qualityScale));
  const config = {
    ...ENVIRONMENT_CONFIG,
    shortGrassMaxCount: Math.max(1200, Math.floor(ENVIRONMENT_CONFIG.shortGrassMaxCount * scale)),
    tallGrassMaxCount: Math.max(300, Math.floor(ENVIRONMENT_CONFIG.tallGrassMaxCount * scale)),
    terrainSegments: scale < 0.5 ? 80 : ENVIRONMENT_CONFIG.terrainSegments,
  };
  const group = new THREE.Group();
  group.name = 'OriginalGeminiPrehistoricGrassland';
  const windUniforms = { uTime: { value: 0 }, uWindStrength: { value: 1.0 } };
  const terrain = createTerrain(config);
  const trees = createTrees(config);
  const shortGrass = createShortGrass(config, windUniforms);
  const tallGrass = createTallGrassPatches(config, windUniforms);
  group.add(terrain, trees, shortGrass.mesh, tallGrass.mesh);
  const lights = scene ? createLighting(scene) : null;
  if (scene) {
    createEnvironmentFog(scene, config);
    scene.add(group);
  }
  let disposed = false;
  return {
    group, config, windUniforms, terrain, trees, shortGrass, tallGrass, lights,
    getTerrainHeight,
    addGrassExclusionZone,
    update(dt) { if (!disposed) windUniforms.uTime.value += Math.max(0, Math.min(dt, 0.1)); },
    dispose() {
      if (disposed) return; disposed = true;
      group.parent?.remove(group); disposeGeneratedModel(group);
      if (lights && scene) {
        for (const light of Object.values(lights)) {
          scene.remove(light); if (light.target) scene.remove(light.target);
        }
      }
      clearGrassExclusionZones();
      if (scene) { scene.fog = null; scene.background = null; }
    }
  };
}
