/** Original Gemini stepped-pyramid geometry and producer planting. */
import * as THREE from 'three';

        export const PYRAMID_SPECS = [
            {
                id: 0,
                levelName: 'LEVEL 1',
                label: 'PRODUCERS',
                width: 22.0,
                depth: 22.0,
                height: 1.25,
                bevelSize: 0.10,
                topColor: 0x3f623c,
                sideColor: 0x29352b,
                trimColor: 0x7aa36e,
                caption: 'Producers (plants and grass) capture solar energy and form the wide trophic base.',
                labelAnchorOffset: new THREE.Vector3(10.2, 0.35, -1.8),
                camPos: new THREE.Vector3(16.8, 6.8, 18.2),
                camTarget: new THREE.Vector3(0, 0.75, 0)
            },
            {
                id: 1,
                levelName: 'LEVEL 2',
                label: 'PRIMARY CONSUMERS',
                width: 16.5,
                depth: 16.5,
                height: 1.25,
                bevelSize: 0.095,
                topColor: 0x565246,
                sideColor: 0x33322c,
                trimColor: 0xa89b82,
                caption: 'Primary consumers (deer grazing on grass) obtain energy from producers.',
                labelAnchorOffset: new THREE.Vector3(8.4, 0.35, -1.4),
                camPos: new THREE.Vector3(10.8, 5.5, 16.2),
                camTarget: new THREE.Vector3(-2.6, 2.25, 5.4)
            },
            {
                id: 2,
                levelName: 'LEVEL 3',
                label: 'SECONDARY CONSUMERS',
                width: 12.5,
                depth: 12.5,
                height: 1.25,
                bevelSize: 0.09,
                topColor: 0x474a50,
                sideColor: 0x292c32,
                trimColor: 0xc28a52,
                caption: 'Secondary consumers (Bengal tiger feeding) occupy the third trophic level.',
                labelAnchorOffset: new THREE.Vector3(6.8, 0.35, -1.0),
                camPos: new THREE.Vector3(9.4, 6.2, 14.2),
                camTarget: new THREE.Vector3(1.15, 3.65, 4.15)
            },
            {
                id: 3,
                levelName: 'LEVEL 4',
                label: 'TOP PREDATOR',
                width: 7.4,
                depth: 7.4,
                height: 1.25,
                bevelSize: 0.085,
                topColor: 0x2c3038,
                sideColor: 0x1a1d22,
                trimColor: 0x9aa5b4,
                caption: 'Illustrative top predator level (large Tyrannosaurus rex roaring) at the apex.',
                labelAnchorOffset: new THREE.Vector3(5.4, 0.45, -0.8),
                camPos: new THREE.Vector3(9.4, 7.6, 11.2),
                camTarget: new THREE.Vector3(0, 5.55, 0.5)
            }
        ];

        function placeModelOnPlatform(object3D, surfaceY, centerX = 0, centerZ = 0, desiredScale = 1.0) {
            object3D.scale.setScalar(desiredScale);
            object3D.position.set(centerX, 0, centerZ);
            object3D.updateMatrixWorld(true);

            const box = new THREE.Box3().setFromObject(object3D);
            const yOffset = surfaceY - box.min.y;
            object3D.position.y += yOffset;
            object3D.updateMatrixWorld(true);

            return new THREE.Box3().setFromObject(object3D);
        }

        function createSteppedTierGeometry(width, depth, height, bevelSize = 0.07) {
            const innerW = Math.max(0.5, width - bevelSize * 2);
            const innerD = Math.max(0.5, depth - bevelSize * 2);
            const hw = innerW * 0.5;
            const hd = innerD * 0.5;

            const shape = new THREE.Shape();
            shape.moveTo(-hw, -hd);
            shape.lineTo(hw, -hd);
            shape.lineTo(hw, hd);
            shape.lineTo(-hw, hd);
            shape.closePath();

            const extrudeDepth = Math.max(0.1, height - bevelSize * 2);
            const geom = new THREE.ExtrudeGeometry(shape, {
                depth: extrudeDepth,
                bevelEnabled: true,
                bevelSegments: 1,
                steps: 1,
                bevelSize: bevelSize,
                bevelThickness: bevelSize
            });

            // Rotate so extrusion runs upward along +Y and bottom sits at y = 0
            geom.rotateX(-Math.PI / 2);
            geom.computeBoundingBox();
            const minY = geom.boundingBox.min.y;
            geom.translate(0, -minY, 0);
            geom.computeVertexNormals();
            return geom;
        }

        function buildEnergyPyramid(scene) {
            const pyramidGroup = new THREE.Group();
            pyramidGroup.name = 'EnergyPyramidStructure';

            const levelMeshes = [];
            const levelTopHeights = [];
            let currentBottomY = 0;

            PYRAMID_SPECS.forEach((spec, idx) => {
                const tierGroup = new THREE.Group();
                tierGroup.name = `PyramidLevel_${idx + 1}_${spec.label.replace(/\s+/g, '_')}`;
                tierGroup.position.set(0, currentBottomY, 0);

                const tierGeom = createSteppedTierGeometry(
                    spec.width,
                    spec.depth,
                    spec.height,
                    spec.bevelSize
                );

                // Subtle vertical color shading between horizontal top and side faces
                const topMat = new THREE.MeshStandardMaterial({
                    color: spec.topColor,
                    roughness: 0.88,
                    metalness: 0.04,
                    flatShading: true
                });
                const sideMat = new THREE.MeshStandardMaterial({
                    color: spec.sideColor,
                    roughness: 0.84,
                    metalness: 0.08,
                    flatShading: true
                });

                const tierMesh = new THREE.Mesh(tierGeom, [topMat, sideMat]);
                tierMesh.castShadow = true;
                tierMesh.receiveShadow = true;
                tierGroup.add(tierMesh);

                // Subtle rim highlight border along top edge of each platform
                const edgeGeom = new THREE.EdgesGeometry(tierGeom, 28);
                const edgeMat = new THREE.LineBasicMaterial({
                    color: spec.trimColor,
                    transparent: true,
                    opacity: 0.34
                });
                const edgeLines = new THREE.LineSegments(edgeGeom, edgeMat);
                tierGroup.add(edgeLines);

                pyramidGroup.add(tierGroup);
                levelMeshes.push({ tierGroup, tierMesh, edgeMat });

                const topSurfaceY = currentBottomY + spec.height;
                levelTopHeights.push(topSurfaceY);
                currentBottomY = topSurfaceY;
            });

            scene.add(pyramidGroup);
            return { pyramidGroup, levelMeshes, levelTopHeights };
        }

        function buildProducersLevel(surfaceY, platformWidth, platformDepth) {
            const producersGroup = new THREE.Group();
            producersGroup.name = 'Level1_Producers_Group';

            const grassBladeMatA = new THREE.MeshStandardMaterial({
                color: 0x4f8a43,
                roughness: 0.86,
                metalness: 0.0,
                flatShading: true
            });
            const grassBladeMatB = new THREE.MeshStandardMaterial({
                color: 0x6ba34d,
                roughness: 0.84,
                metalness: 0.0,
                flatShading: true
            });
            const leafyPlantMat = new THREE.MeshStandardMaterial({
                color: 0x3b7338,
                roughness: 0.82,
                metalness: 0.0,
                flatShading: true
            });
            const sproutMat = new THREE.MeshStandardMaterial({
                color: 0x86b85c,
                roughness: 0.8,
                metalness: 0.0,
                flatShading: true
            });
            const stemMat = new THREE.MeshStandardMaterial({
                color: 0x4a5e32,
                roughness: 0.9,
                metalness: 0.0,
                flatShading: true
            });

            // Shared low-poly geometries for mobile-friendly performance
            const bladeGeom = new THREE.ConeGeometry(0.065, 0.42, 3);
            bladeGeom.translate(0, 0.21, 0);

            const leafGeom = new THREE.ConeGeometry(0.16, 0.56, 4);
            leafGeom.translate(0, 0.28, 0);

            const shrubGeom = new THREE.DodecahedronGeometry(0.34, 0);
            shrubGeom.scale(1.2, 0.78, 1.15);

            // Keep outer margin clear from Level 2 platform above & platform edges
            const halfLimitX = platformWidth * 0.43;
            const halfLimitZ = platformDepth * 0.43;
            const innerShadowX = 7.05;
            const innerShadowZ = 7.05;

            const swayPivots = [];
            let seed = 701;
            const rand = () => {
                seed = (seed * 16807) % 2147483647;
                return (seed - 1) / 2147483646;
            };

            // Distribute grass clumps and broad-leaved producer plants across the wide bottom tier
            const clusterCount = 46;
            for (let i = 0; i < clusterCount; i++) {
                let px = (rand() - 0.5) * 2 * halfLimitX;
                let pz = (rand() - 0.5) * 2 * halfLimitZ;

                // Push some clusters out into the visible outer terrace around Level 2
                if (Math.abs(px) < innerShadowX && Math.abs(pz) < innerShadowZ) {
                    if (rand() > 0.5) {
                        px = (px >= 0 ? 1 : -1) * (innerShadowX + rand() * (halfLimitX - innerShadowX));
                    } else {
                        pz = (pz >= 0 ? 1 : -1) * (innerShadowZ + rand() * (halfLimitZ - innerShadowZ));
                    }
                }

                const clusterPivot = new THREE.Group();
                clusterPivot.position.set(px, 0, pz);

                const isBroadPlant = i % 4 === 0;
                const isShrub = i % 7 === 3;

                if (isShrub) {
                    const stem = new THREE.Mesh(
                        new THREE.CylinderGeometry(0.03, 0.05, 0.18, 5),
                        stemMat
                    );
                    stem.position.y = 0.09;
                    stem.castShadow = true;
                    clusterPivot.add(stem);

                    const crown = new THREE.Mesh(shrubGeom, i % 2 === 0 ? leafyPlantMat : sproutMat);
                    const s = 0.75 + rand() * 0.45;
                    crown.scale.setScalar(s);
                    crown.position.y = 0.16 + 0.18 * s;
                    crown.castShadow = true;
                    crown.receiveShadow = true;
                    clusterPivot.add(crown);
                } else if (isBroadPlant) {
                    // Rosette plant with broad low-poly leaves
                    const leafCount = 5;
                    for (let l = 0; l < leafCount; l++) {
                        const angle = (l / leafCount) * Math.PI * 2 + rand() * 0.3;
                        const leaf = new THREE.Mesh(leafGeom, l % 2 === 0 ? leafyPlantMat : sproutMat);
                        const sc = 0.7 + rand() * 0.4;
                        leaf.scale.set(sc, sc * (0.75 + rand() * 0.3), sc * 0.45);
                        leaf.rotation.y = angle;
                        leaf.rotation.x = 0.42 + rand() * 0.25;
                        leaf.castShadow = true;
                        leaf.receiveShadow = true;
                        clusterPivot.add(leaf);
                    }
                } else {
                    // Grass tuft with 5 tapered blades
                    for (let b = 0; b < 5; b++) {
                        const angle = (b / 5) * Math.PI * 2 + rand() * 0.4;
                        const blade = new THREE.Mesh(bladeGeom, b % 2 === 0 ? grassBladeMatA : grassBladeMatB);
                        const hScale = 0.75 + rand() * 0.55;
                        blade.scale.set(0.85, hScale, 0.85);
                        blade.position.set(Math.cos(angle) * 0.06, 0, Math.sin(angle) * 0.06);
                        blade.rotation.y = angle;
                        blade.rotation.z = -0.22 - rand() * 0.22;
                        blade.castShadow = true;
                        blade.receiveShadow = true;
                        clusterPivot.add(blade);
                    }
                }

                producersGroup.add(clusterPivot);
                swayPivots.push({
                    pivot: clusterPivot,
                    phase: rand() * Math.PI * 2,
                    amp: isShrub ? 0.015 : 0.032
                });
            }

            // Place producers cleanly on Level 1 top surface using bounding box alignment
            placeModelOnPlatform(producersGroup, surfaceY, 0, 0, 1.0);
            return { group: producersGroup, swayPivots };
        }

export { placeModelOnPlatform, createSteppedTierGeometry, buildEnergyPyramid, buildProducersLevel };
