/**
 * Original Gemini model/animation implementation extracted from the preserved
 * standalone showcase. Application wrapper uses the shared SceneManager loop.
 */
import * as THREE from 'three';
import { disposeGeneratedModel } from './sourceModelUtils.js';

function createMaterials() {
            const baseParams = { flatShading: true, side: THREE.DoubleSide };

            return {
                body: new THREE.MeshStandardMaterial({
                    ...baseParams,
                    color: 0x9e6b43, // Warm tawny brown
                    roughness: 0.85,
                    metalness: 0.02
                }),
                darkBrown: new THREE.MeshStandardMaterial({
                    ...baseParams,
                    color: 0x7c4f2c, // Darker chestnut neck, upper legs, dorsal ridge
                    roughness: 0.88,
                    metalness: 0.02
                }),
                cream: new THREE.MeshStandardMaterial({
                    ...baseParams,
                    color: 0xdfd1b8, // Lighter cream-tan belly, chest, inner ear, tail underside
                    roughness: 0.9,
                    metalness: 0.0
                }),
                nose: new THREE.MeshStandardMaterial({
                    ...baseParams,
                    color: 0x2b1e16, // Dark brown nose
                    roughness: 0.55,
                    metalness: 0.05
                }),
                eye: new THREE.MeshStandardMaterial({
                    flatShading: false,
                    color: 0x121212, // Glossy dark eye
                    roughness: 0.12,
                    metalness: 0.1
                }),
                antlerBase: new THREE.MeshStandardMaterial({
                    ...baseParams,
                    color: 0x8f7458, // Warm antler brown
                    roughness: 0.82,
                    metalness: 0.02
                }),
                antlerTip: new THREE.MeshStandardMaterial({
                    ...baseParams,
                    color: 0xcbbba0, // Bone/ivory antler tips
                    roughness: 0.75,
                    metalness: 0.02
                }),
                hoof: new THREE.MeshStandardMaterial({
                    ...baseParams,
                    color: 0x24201c, // Dark charcoal hooves
                    roughness: 0.65,
                    metalness: 0.08
                })
            };
        }

        // Helper: create a tapered low-poly segment connecting two 3D points
        function createSegmentBetween(p1, p2, rBottom, rTop, radialSegments, material) {
            const direction = new THREE.Vector3().subVectors(p2, p1);
            const length = direction.length();
            const geom = new THREE.CylinderGeometry(rTop, rBottom, length, radialSegments, 1);
            const mesh = new THREE.Mesh(geom, material);

            // Position halfway between p1 and p2
            const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
            mesh.position.copy(mid);

            // Align cylinder Y axis with direction vector
            mesh.quaternion.setFromUnitVectors(
                new THREE.Vector3(0, 1, 0),
                direction.clone().normalize()
            );
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            return mesh;
        }

        // Helper: create a pointed tip cone from p1 to p2
        function createTipBetween(p1, p2, radius, radialSegments, material) {
            const direction = new THREE.Vector3().subVectors(p2, p1);
            const length = direction.length();
            const geom = new THREE.ConeGeometry(radius, length, radialSegments);
            const mesh = new THREE.Mesh(geom, material);
            const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
            mesh.position.copy(mid);
            mesh.quaternion.setFromUnitVectors(
                new THREE.Vector3(0, 1, 0),
                direction.clone().normalize()
            );
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            return mesh;
        }

        // Helper: create a chain of tapered segments along an array of Vector3 points
        function createTaperedChain(points, radii, radialSegments, baseMat, tipMat = null) {
            const group = new THREE.Group();
            for (let i = 0; i < points.length - 1; i++) {
                const isLast = i === points.length - 2;
                const mat = (tipMat && isLast) ? tipMat : baseMat;
                if (isLast && radii[i + 1] <= 0.004) {
                    group.add(createTipBetween(points[i], points[i + 1], radii[i], radialSegments, mat));
                } else {
                    group.add(createSegmentBetween(points[i], points[i + 1], radii[i], radii[i + 1], radialSegments, mat));
                }
            }
            return group;
        }

        // Helper: build a lofted low-poly tube/hull from cross-section rings
        function createLoftedGeometry(rings, radialSegments = 8, closeCaps = true) {
            // rings: array of { center: [x,y,z], rx, ry, rotX, flatTop, flatBottom }
            const positions = [];
            const indices = [];

            for (let i = 0; i < rings.length; i++) {
                const r = rings[i];
                const [cx, cy, cz] = r.center;
                for (let j = 0; j < radialSegments; j++) {
                    const theta = (j / radialSegments) * Math.PI * 2;
                    let x = Math.cos(theta) * r.rx;
                    let y = Math.sin(theta) * r.ry;

                    // Optional anatomical shaping
                    if (r.pinchBottom && y < 0) {
                        x *= 0.85;
                    }
                    if (r.flatTop && y > 0) {
                        y *= r.flatTop;
                    }
                    if (r.flatBottom && y < 0) {
                        y *= r.flatBottom;
                    }

                    // Slight pitch rotation per ring if specified
                    let yRot = y;
                    let zRot = 0;
                    if (r.rotX) {
                        yRot = y * Math.cos(r.rotX);
                        zRot = y * Math.sin(r.rotX);
                    }

                    positions.push(cx + x, cy + yRot, cz + zRot);
                }
            }

            // Connect rings
            for (let i = 0; i < rings.length - 1; i++) {
                const baseA = i * radialSegments;
                const baseB = (i + 1) * radialSegments;
                for (let j = 0; j < radialSegments; j++) {
                    const nextJ = (j + 1) % radialSegments;
                    const a = baseA + j;
                    const b = baseA + nextJ;
                    const c = baseB + j;
                    const d = baseB + nextJ;
                    indices.push(a, c, b);
                    indices.push(b, c, d);
                }
            }

            // Close front and back caps
            if (closeCaps) {
                const firstRing = rings[0];
                const startCenterIdx = positions.length / 3;
                positions.push(firstRing.center[0], firstRing.center[1], firstRing.center[2]);
                for (let j = 0; j < radialSegments; j++) {
                    const nextJ = (j + 1) % radialSegments;
                    indices.push(startCenterIdx, j, nextJ);
                }

                const lastRing = rings[rings.length - 1];
                const endCenterIdx = positions.length / 3;
                positions.push(lastRing.center[0], lastRing.center[1], lastRing.center[2]);
                const lastBase = (rings.length - 1) * radialSegments;
                for (let j = 0; j < radialSegments; j++) {
                    const nextJ = (j + 1) % radialSegments;
                    indices.push(endCenterIdx, lastBase + nextJ, lastBase + j);
                }
            }

            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geometry.setIndex(indices);
            geometry.computeVertexNormals();
            return geometry;
        }

        // =========================================================================
        // 2. ANTLERS (Symmetrical, Branching, Low-Poly Geometric Chains)
        // =========================================================================
        function createAntler(side, mats) {
            // side: +1 for right (+X), -1 for left (-X)
            const group = new THREE.Group();
            const s = side;
            const segs = 6; // Crisp hexagonal cross-section for angular low-poly style

            // Pedicle base on top of the skull
            const pedicle = createSegmentBetween(
                new THREE.Vector3(s * 0.068, 0.095, -0.02),
                new THREE.Vector3(s * 0.095, 0.145, -0.035),
                0.026, 0.021, segs, mats.antlerBase
            );
            group.add(pedicle);

            // Burr ring accent
            const burr = new THREE.Mesh(
                new THREE.CylinderGeometry(0.027, 0.028, 0.016, segs),
                mats.darkBrown
            );
            burr.position.set(s * 0.092, 0.14, -0.033);
            burr.rotation.z = -s * 0.42;
            burr.rotation.x = -0.25;
            burr.castShadow = true;
            group.add(burr);

            // Main Beam sweeping outward, backward, and upward
            const beamPts = [
                new THREE.Vector3(s * 0.095, 0.145, -0.035), // 0: burr
                new THREE.Vector3(s * 0.155, 0.245, -0.085), // 1: brow tine split
                new THREE.Vector3(s * 0.245, 0.365, -0.145), // 2: sweep outward & back
                new THREE.Vector3(s * 0.315, 0.505, -0.165), // 3: bez/trez tine split
                new THREE.Vector3(s * 0.335, 0.655, -0.115), // 4: curve slightly forward
                new THREE.Vector3(s * 0.305, 0.785, -0.045), // 5: upper crown fork
            ];
            const beamRadii = [0.021, 0.019, 0.017, 0.015, 0.012, 0.009];
            group.add(createTaperedChain(beamPts, beamRadii, segs, mats.antlerBase));

            // Brow Tine (sweeps forward and up near base)
            const browPts = [
                beamPts[1],
                new THREE.Vector3(s * 0.175, 0.305, 0.015),
                new THREE.Vector3(s * 0.165, 0.375, 0.095)
            ];
            group.add(createTaperedChain(browPts, [0.014, 0.010, 0.001], segs, mats.antlerBase, mats.antlerTip));

            // Bez / Trez Tine (mid-beam sweeping forward and upward)
            const trezPts = [
                beamPts[3],
                new THREE.Vector3(s * 0.325, 0.575, -0.035),
                new THREE.Vector3(s * 0.295, 0.665, 0.075)
            ];
            group.add(createTaperedChain(trezPts, [0.013, 0.009, 0.001], segs, mats.antlerBase, mats.antlerTip));

            // Rear/Side G2/G3 Fork Tine (outward & backward)
            const sideTinePts = [
                beamPts[4],
                new THREE.Vector3(s * 0.395, 0.735, -0.155),
                new THREE.Vector3(s * 0.435, 0.825, -0.165)
            ];
            group.add(createTaperedChain(sideTinePts, [0.011, 0.008, 0.001], segs, mats.antlerBase, mats.antlerTip));

            // Crown Front Tip
            const crownFrontPts = [
                beamPts[5],
                new THREE.Vector3(s * 0.275, 0.875, 0.035),
                new THREE.Vector3(s * 0.255, 0.945, 0.075)
            ];
            group.add(createTaperedChain(crownFrontPts, [0.010, 0.007, 0.001], segs, mats.antlerBase, mats.antlerTip));

            // Crown Inner/Back Tip
            const crownBackPts = [
                beamPts[5],
                new THREE.Vector3(s * 0.345, 0.885, -0.045),
                new THREE.Vector3(s * 0.365, 0.955, -0.025)
            ];
            group.add(createTaperedChain(crownBackPts, [0.009, 0.006, 0.001], segs, mats.antlerBase, mats.antlerTip));

            return group;
        }

        // =========================================================================
        // 3. HEAD, FACE & EARS (Highest Priority — Elongated Deer Skull)
        // =========================================================================
        function createEar(side, mats) {
            const s = side;
            const earGroup = new THREE.Group();

            // Outer cupped ear shell (tapered flattened cone)
            const outerGeom = new THREE.ConeGeometry(0.056, 0.23, 5);
            outerGeom.scale(0.85, 1.0, 0.38);
            const outer = new THREE.Mesh(outerGeom, mats.body);
            outer.position.set(0, 0.115, 0);
            outer.castShadow = true;
            outer.receiveShadow = true;
            earGroup.add(outer);

            // Inner cream facet
            const innerGeom = new THREE.ConeGeometry(0.038, 0.17, 4);
            innerGeom.scale(0.85, 1.0, 0.25);
            const inner = new THREE.Mesh(innerGeom, mats.cream);
            inner.position.set(0, 0.095, 0.014);
            earGroup.add(inner);

            // Position on upper side of skull, angling outward and slightly forward
            earGroup.position.set(s * 0.088, 0.082, -0.075);
            earGroup.rotation.z = -s * 0.92;
            earGroup.rotation.x = 0.28;
            earGroup.rotation.y = s * 0.35;

            return earGroup;
        }

        function createHead(mats) {
            const headGroup = new THREE.Group();

            // Carefully sculpted lofted skull + muzzle (Z points forward toward nose)
            const skullRings = [
                // Back of cranium / occipital
                { center: [0, 0.02, -0.145], rx: 0.078, ry: 0.078, flatTop: 0.9 },
                // Widest cranium / brow area
                { center: [0, 0.035, -0.055], rx: 0.102, ry: 0.096, flatTop: 0.88, pinchBottom: true },
                // Forehead & eye socket region
                { center: [0, 0.022, 0.035], rx: 0.088, ry: 0.082, flatTop: 0.85, pinchBottom: true },
                // Upper nasal bridge (distinct deer slope)
                { center: [0, -0.012, 0.125], rx: 0.062, ry: 0.064, pinchBottom: true },
                // Mid muzzle
                { center: [0, -0.036, 0.215], rx: 0.048, ry: 0.050, pinchBottom: true },
                // Tapered tip before nose
                { center: [0, -0.052, 0.275], rx: 0.036, ry: 0.036 }
            ];
            const skullGeom = createLoftedGeometry(skullRings, 8, true);
            const skullMesh = new THREE.Mesh(skullGeom, mats.body);
            skullMesh.castShadow = true;
            skullMesh.receiveShadow = true;
            headGroup.add(skullMesh);

            // Subtle darker forehead/blaze accent facet
            const blazeGeom = new THREE.CylinderGeometry(0.028, 0.058, 0.19, 4);
            blazeGeom.scale(1.0, 1.0, 0.28);
            const blaze = new THREE.Mesh(blazeGeom, mats.darkBrown);
            blaze.position.set(0, 0.055, 0.05);
            blaze.rotation.x = 1.24;
            headGroup.add(blaze);

            // Articulated jaw / chin pivot for natural grazing chewing
            const jawPivot = new THREE.Group();
            jawPivot.position.set(0, -0.042, 0.02);

            const jawGeom = new THREE.BoxGeometry(0.115, 0.055, 0.16);
            const jaw = new THREE.Mesh(jawGeom, mats.cream);
            jaw.position.set(0, -0.016, 0.02);
            jaw.rotation.x = 0.22;
            jawPivot.add(jaw);

            const chinGeom = new THREE.BoxGeometry(0.046, 0.025, 0.048);
            const chin = new THREE.Mesh(chinGeom, mats.cream);
            chin.position.set(0, -0.033, 0.242);
            jawPivot.add(chin);
            headGroup.add(jawPivot);

            // Distinct dark brown faceted nose
            const noseGeom = new THREE.IcosahedronGeometry(0.037, 0);
            noseGeom.scale(1.05, 0.82, 0.92);
            const nose = new THREE.Mesh(noseGeom, mats.nose);
            nose.position.set(0, -0.048, 0.288);
            nose.castShadow = true;
            headGroup.add(nose);

            // Eyes & subtle brow ridges on both sides
            for (const side of [-1, 1]) {
                // Natural dark glossy eye
                const eyeGeom = new THREE.SphereGeometry(0.021, 10, 8);
                const eye = new THREE.Mesh(eyeGeom, mats.eye);
                eye.position.set(side * 0.082, 0.022, 0.032);
                headGroup.add(eye);

                // Subtle darker brow ridge
                const browGeom = new THREE.BoxGeometry(0.028, 0.016, 0.068);
                const brow = new THREE.Mesh(browGeom, mats.darkBrown);
                brow.position.set(side * 0.080, 0.048, 0.030);
                brow.rotation.z = -side * 0.28;
                brow.rotation.y = side * 0.18;
                headGroup.add(brow);
            }

            // Ears (exposed for independent subtle twitches)
            const leftEarPivot = createEar(-1, mats);
            const rightEarPivot = createEar(1, mats);
            headGroup.add(leftEarPivot);
            headGroup.add(rightEarPivot);

            // Symmetrical Antlers (rigidly parented to headGroup so they never wobble independently)
            headGroup.add(createAntler(-1, mats));
            headGroup.add(createAntler(1, mats));

            return {
                headGroup,
                jawPivot,
                leftEarPivot,
                rightEarPivot,
                restLeftEarRot: leftEarPivot.rotation.clone(),
                restRightEarRot: rightEarPivot.rotation.clone()
            };
        }

        // =========================================================================
        // 4. TORSO, NECK & TAIL (Hierarchical Pivots)
        // =========================================================================
        function createTorso(mats) {
            const torsoGroup = new THREE.Group();

            // Sleek elongated torso using anatomical cross-section rings
            const torsoRings = [
                // Rump / rear end
                { center: [0, 1.07, -0.74], rx: 0.11, ry: 0.12 },
                // Haunches / hips
                { center: [0, 1.13, -0.52], rx: 0.22, ry: 0.24, flatTop: 0.92 },
                // Tapered abdomen / waist
                { center: [0, 1.12, -0.18], rx: 0.20, ry: 0.23, flatTop: 0.90 },
                // Mid ribcage (slight spine dip)
                { center: [0, 1.14, 0.14], rx: 0.225, ry: 0.26, flatTop: 0.92 },
                // Deep chest / shoulders (withers)
                { center: [0, 1.19, 0.44], rx: 0.245, ry: 0.295, flatTop: 0.94 },
                // Front brisket
                { center: [0, 1.16, 0.68], rx: 0.15, ry: 0.20 }
            ];
            const torsoGeom = createLoftedGeometry(torsoRings, 8, true);
            const torso = new THREE.Mesh(torsoGeom, mats.body);
            torso.castShadow = true;
            torso.receiveShadow = true;
            torsoGroup.add(torso);

            // Lighter cream-tan belly & chest keel
            const bellyRings = [
                { center: [0, 0.96, -0.35], rx: 0.11, ry: 0.05 },
                { center: [0, 0.91, 0.05], rx: 0.15, ry: 0.065 },
                { center: [0, 0.93, 0.42], rx: 0.16, ry: 0.075 },
                { center: [0, 1.01, 0.63], rx: 0.10, ry: 0.06 }
            ];
            const bellyGeom = createLoftedGeometry(bellyRings, 6, true);
            const belly = new THREE.Mesh(bellyGeom, mats.cream);
            belly.castShadow = true;
            belly.receiveShadow = true;
            torsoGroup.add(belly);

            // Subtle darker dorsal ridge along the spine
            const spineRings = [
                { center: [0, 1.32, -0.45], rx: 0.045, ry: 0.025 },
                { center: [0, 1.33, 0.0], rx: 0.055, ry: 0.028 },
                { center: [0, 1.43, 0.42], rx: 0.06, ry: 0.032 }
            ];
            const spineGeom = createLoftedGeometry(spineRings, 4, true);
            const spine = new THREE.Mesh(spineGeom, mats.darkBrown);
            torsoGroup.add(spine);

            // Short tapered deer tail (warm brown top, cream underside)
            const tailPivot = new THREE.Group();
            tailPivot.position.set(0, 1.15, -0.71);
            tailPivot.rotation.x = -0.58;

            const tailTopGeom = new THREE.ConeGeometry(0.052, 0.22, 5);
            tailTopGeom.scale(1.15, 1.0, 0.45);
            const tailTop = new THREE.Mesh(tailTopGeom, mats.body);
            tailTop.position.set(0, -0.09, -0.01);
            tailTop.rotation.x = Math.PI;
            tailTop.castShadow = true;
            tailPivot.add(tailTop);

            const tailUnderGeom = new THREE.ConeGeometry(0.044, 0.19, 4);
            tailUnderGeom.scale(1.1, 1.0, 0.35);
            const tailUnder = new THREE.Mesh(tailUnderGeom, mats.cream);
            tailUnder.position.set(0, -0.085, 0.008);
            tailUnder.rotation.x = Math.PI;
            tailPivot.add(tailUnder);

            torsoGroup.add(tailPivot);

            return { torsoGroup, tailPivot };
        }

        function createNeck(mats) {
            // Pivot at base of neck (chest/withers) so grazing bends smoothly forward and down
            const neckPivot = new THREE.Group();
            const baseOffset = new THREE.Vector3(0, 1.24, 0.49);
            neckPivot.position.copy(baseOffset);

            const localContainer = new THREE.Group();
            localContainer.position.copy(baseOffset).negate();

            const neckRings = [
                { center: [0, 1.24, 0.49], rx: 0.175, ry: 0.215, rotX: 0.5 },
                { center: [0, 1.43, 0.60], rx: 0.125, ry: 0.150, rotX: 0.45 },
                { center: [0, 1.62, 0.69], rx: 0.098, ry: 0.115, rotX: 0.35 },
                { center: [0, 1.78, 0.77], rx: 0.082, ry: 0.095, rotX: 0.22 }
            ];
            const neckGeom = createLoftedGeometry(neckRings, 8, true);
            const neck = new THREE.Mesh(neckGeom, mats.darkBrown);
            neck.castShadow = true;
            neck.receiveShadow = true;
            localContainer.add(neck);

            // Cream throat patch on front of neck
            const throatGeom = new THREE.CylinderGeometry(0.055, 0.115, 0.46, 5);
            throatGeom.scale(1.0, 1.0, 0.45);
            const throat = new THREE.Mesh(throatGeom, mats.cream);
            throat.position.set(0, 1.44, 0.72);
            throat.rotation.x = 0.44;
            localContainer.add(throat);

            neckPivot.add(localContainer);
            return neckPivot;
        }

        // =========================================================================
        // 5. FOUR SEPARATE LEGS (Articulated Shoulder/Hip -> Knee/Hock -> Fetlock/Hoof)
        // =========================================================================
        function createHoof(x, z, mats) {
            // Split dark hoof sitting squarely on y = 0
            const hoofGroup = new THREE.Group();
            hoofGroup.position.set(x, 0, z);

            for (const toeSide of [-1, 1]) {
                const toeGeom = new THREE.CylinderGeometry(0.014, 0.021, 0.068, 5);
                const toe = new THREE.Mesh(toeGeom, mats.hoof);
                toe.position.set(toeSide * 0.016, 0.034, 0.008);
                toe.rotation.x = 0.08;
                toe.castShadow = true;
                toe.receiveShadow = true;
                hoofGroup.add(toe);
            }
            return hoofGroup;
        }

        function createFrontLeg(side, mats) {
            const x = side * 0.155;

            // Anatomical waypoints from shoulder down to ground (y = 0)
            const shoulder = new THREE.Vector3(x, 1.13, 0.44);
            const elbow    = new THREE.Vector3(x, 0.86, 0.39);
            const knee     = new THREE.Vector3(x, 0.50, 0.43);
            const fetlock  = new THREE.Vector3(x, 0.13, 0.41);
            const pastern  = new THREE.Vector3(x, 0.068, 0.43);

            // Hierarchy: shoulderPivot -> kneePivot -> fetlockPivot
            const shoulderPivot = new THREE.Group();
            shoulderPivot.position.copy(shoulder);

            const upperLocal = new THREE.Group();
            upperLocal.position.copy(shoulder).negate();

            const shoulderMesh = new THREE.Mesh(
                new THREE.DodecahedronGeometry(0.115, 0),
                mats.body
            );
            shoulderMesh.scale.set(0.85, 1.25, 1.05);
            shoulderMesh.position.set(side * 0.165, 1.08, 0.44);
            shoulderMesh.castShadow = true;
            shoulderMesh.receiveShadow = true;
            upperLocal.add(shoulderMesh);

            upperLocal.add(createSegmentBetween(shoulder, elbow, 0.082, 0.056, 7, mats.body));
            upperLocal.add(createSegmentBetween(elbow, knee, 0.054, 0.036, 7, mats.darkBrown));
            shoulderPivot.add(upperLocal);

            // Knee pivot
            const kneePivot = new THREE.Group();
            kneePivot.position.copy(knee).sub(shoulder);

            const lowerLocal = new THREE.Group();
            lowerLocal.position.copy(knee).negate();

            const kneeJoint = new THREE.Mesh(new THREE.IcosahedronGeometry(0.038, 0), mats.darkBrown);
            kneeJoint.position.copy(knee);
            kneeJoint.castShadow = true;
            lowerLocal.add(kneeJoint);
            lowerLocal.add(createSegmentBetween(knee, fetlock, 0.034, 0.025, 6, mats.darkBrown));
            kneePivot.add(lowerLocal);

            // Fetlock / Hoof pivot
            const fetlockPivot = new THREE.Group();
            fetlockPivot.position.copy(fetlock).sub(knee);

            const hoofLocal = new THREE.Group();
            hoofLocal.position.copy(fetlock).negate();

            const fetlockJoint = new THREE.Mesh(new THREE.IcosahedronGeometry(0.028, 0), mats.darkBrown);
            fetlockJoint.position.copy(fetlock);
            hoofLocal.add(fetlockJoint);
            hoofLocal.add(createSegmentBetween(fetlock, pastern, 0.025, 0.022, 6, mats.darkBrown));
            hoofLocal.add(createHoof(x, 0.43, mats));
            fetlockPivot.add(hoofLocal);

            kneePivot.add(fetlockPivot);
            shoulderPivot.add(kneePivot);

            return { upperPivot: shoulderPivot, kneePivot, fetlockPivot, isFront: true };
        }

        function createHindLeg(side, mats) {
            const x = side * 0.162;

            // Anatomical waypoints with classic backward-facing hock joint
            const hip      = new THREE.Vector3(x, 1.13, -0.46);
            const stifle   = new THREE.Vector3(x, 0.86, -0.39);
            const hock     = new THREE.Vector3(x, 0.54, -0.60);
            const fetlock  = new THREE.Vector3(x, 0.13, -0.56);
            const pastern  = new THREE.Vector3(x, 0.068, -0.54);

            // Hierarchy: hipPivot -> hockPivot -> fetlockPivot
            const hipPivot = new THREE.Group();
            hipPivot.position.copy(hip);

            const upperLocal = new THREE.Group();
            upperLocal.position.copy(hip).negate();

            const thighMesh = new THREE.Mesh(
                new THREE.DodecahedronGeometry(0.145, 0),
                mats.body
            );
            thighMesh.scale.set(0.85, 1.32, 1.15);
            thighMesh.position.set(side * 0.165, 1.05, -0.49);
            thighMesh.castShadow = true;
            thighMesh.receiveShadow = true;
            upperLocal.add(thighMesh);

            upperLocal.add(createSegmentBetween(hip, stifle, 0.105, 0.068, 7, mats.body));
            upperLocal.add(createSegmentBetween(stifle, hock, 0.064, 0.039, 7, mats.darkBrown));
            hipPivot.add(upperLocal);

            // Hock pivot
            const hockPivot = new THREE.Group();
            hockPivot.position.copy(hock).sub(hip);

            const lowerLocal = new THREE.Group();
            lowerLocal.position.copy(hock).negate();

            const hockJoint = new THREE.Mesh(new THREE.IcosahedronGeometry(0.041, 0), mats.darkBrown);
            hockJoint.position.copy(hock);
            hockJoint.castShadow = true;
            lowerLocal.add(hockJoint);
            lowerLocal.add(createSegmentBetween(hock, fetlock, 0.035, 0.025, 6, mats.darkBrown));
            hockPivot.add(lowerLocal);

            // Fetlock / Hoof pivot
            const fetlockPivot = new THREE.Group();
            fetlockPivot.position.copy(fetlock).sub(hock);

            const hoofLocal = new THREE.Group();
            hoofLocal.position.copy(fetlock).negate();

            const fetlockJoint = new THREE.Mesh(new THREE.IcosahedronGeometry(0.028, 0), mats.darkBrown);
            fetlockJoint.position.copy(fetlock);
            hoofLocal.add(fetlockJoint);
            hoofLocal.add(createSegmentBetween(fetlock, pastern, 0.025, 0.022, 6, mats.darkBrown));
            hoofLocal.add(createHoof(x, -0.54, mats));
            fetlockPivot.add(hoofLocal);

            hockPivot.add(fetlockPivot);
            hipPivot.add(hockPivot);

            return { upperPivot: hipPivot, kneePivot: hockPivot, fetlockPivot, isFront: false };
        }

        // =========================================================================
        // 6. ASSEMBLE COMPLETE DEER RIG
        // =========================================================================
        function createDeerModel() {
            const mats = createMaterials();

            // Root positioned at ground level y=0 (supports optional forward locomotion)
            const rootGroup = new THREE.Group();

            // Body pivot handles subtle bob, sway, pitch, and weight shifts
            const bodyPivot = new THREE.Group();
            rootGroup.add(bodyPivot);

            const { torsoGroup, tailPivot } = createTorso(mats);
            bodyPivot.add(torsoGroup);

            // Neck pivot attached to front of chest
            const neckPivot = createNeck(mats);
            bodyPivot.add(neckPivot);

            // Head pivot attached to top of neck (offset relative to neckPivot at [0, 1.24, 0.49])
            const headPivot = new THREE.Group();
            headPivot.position.set(0, 1.79 - 1.24, 0.78 - 0.49);
            const restHeadRotX = THREE.MathUtils.degToRad(-4);
            const restHeadRotY = THREE.MathUtils.degToRad(12);
            headPivot.rotation.set(restHeadRotX, restHeadRotY, 0);

            const headParts = createHead(mats);
            headPivot.add(headParts.headGroup);
            neckPivot.add(headPivot);

            // Four articulated legs attached to bodyPivot
            const frontLeft  = createFrontLeg(-1, mats);
            const frontRight = createFrontLeg(1, mats);
            const hindLeft   = createHindLeg(-1, mats);
            const hindRight  = createHindLeg(1, mats);

            bodyPivot.add(frontLeft.upperPivot);
            bodyPivot.add(frontRight.upperPivot);
            bodyPivot.add(hindLeft.upperPivot);
            bodyPivot.add(hindRight.upperPivot);

            return {
                deer: rootGroup,
                materials: mats,
                rig: {
                    rootGroup,
                    bodyPivot,
                    neckPivot,
                    headPivot,
                    jawPivot: headParts.jawPivot,
                    leftEarPivot: headParts.leftEarPivot,
                    rightEarPivot: headParts.rightEarPivot,
                    restLeftEarRot: headParts.restLeftEarRot,
                    restRightEarRot: headParts.restRightEarRot,
                    restHeadRotX,
                    restHeadRotY,
                    tailPivot,
                    legs: { frontLeft, frontRight, hindLeft, hindRight }
                }
            };
        }

        // Subtle low-poly grass tufts positioned where the deer's muzzle lowers during grazing
        function createGrassTufts() {
            const group = new THREE.Group();
            const grassMat = new THREE.MeshStandardMaterial({
                color: 0x6f8554,
                roughness: 0.92,
                metalness: 0.0,
                flatShading: true
            });
            const grassMatDark = new THREE.MeshStandardMaterial({
                color: 0x586b42,
                roughness: 0.94,
                metalness: 0.0,
                flatShading: true
            });

            const tufts = [
                { x: 0.02, z: 1.50, s: 1.0 },
                { x: -0.14, z: 1.44, s: 0.78 },
                { x: 0.16, z: 1.56, s: 0.85 },
                { x: -0.26, z: 1.60, s: 0.65 },
                { x: 0.24, z: 1.38, s: 0.7 }
            ];

            tufts.forEach((t) => {
                const tuft = new THREE.Group();
                tuft.position.set(t.x, 0, t.z);
                for (let i = 0; i < 5; i++) {
                    const h = (0.09 + (i % 3) * 0.03) * t.s;
                    const blade = new THREE.Mesh(
                        new THREE.ConeGeometry(0.018 * t.s, h, 3),
                        i % 2 === 0 ? grassMat : grassMatDark
                    );
                    const angle = (i / 5) * Math.PI * 2;
                    blade.position.set(Math.cos(angle) * 0.03, h * 0.45, Math.sin(angle) * 0.03);
                    blade.rotation.z = Math.cos(angle) * 0.35;
                    blade.rotation.x = Math.sin(angle) * 0.35;
                    blade.castShadow = true;
                    tuft.add(blade);
                }
                group.add(tuft);
            });
            return group;
        }

        // =========================================================================
        // 7. PROCEDURAL ANIMATION CONTROLLER (Idle, 4-Beat Walk, 3-Phase Graze)
        // =========================================================================
        function createDeerAnimator(rig, onStateChange) {
            let targetState = 'idle'; // 'idle' | 'walk' | 'graze'
            let currentLabel = 'Idle';

            // Blend weights (smoothly damped 0..1)
            let walkWeight = 0;
            let grazeWeight = 0;

            // Clocks & phases
            let elapsed = 0;
            let walkPhase = 0;
            let walkInPlace = true;

            // Occasional twitch timers
            let earTwitchTimer = 2.8;
            let earTwitchActive = 0;
            let earTwitchSide = 1;
            let tailFlickTimer = 4.2;
            let tailFlickActive = 0;

            const WALK_FREQ = 0.78; // Cycles per second (calm natural walk)
            const STRIDE_SPEED = 0.88; // Forward units/sec matched to stride length

            function damp(current, target, lambda, dt) {
                return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
            }

            function smoothstep(edge0, edge1, x) {
                const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
                return t * t * (3 - 2 * t);
            }

            function setLabel(label) {
                if (label !== currentLabel) {
                    currentLabel = label;
                    if (onStateChange) onStateChange(label);
                }
            }

            // Compute a single leg's natural swing vs stance angles from cycle phase p in [0,1)
            function evaluateLegGait(p, isFront) {
                // 0.0 -> 0.62: Stance phase (hoof stays planted, sweeps smoothly backward)
                // 0.62 -> 1.0: Swing phase (hoof lifts, knee/hock bends, swings forward)
                const stanceEnd = 0.62;
                let upperRot = 0;
                let kneeRot = 0;
                let fetlockRot = 0;

                if (p < stanceEnd) {
                    const t = p / stanceEnd; // 0..1
                    // Smooth forward-to-backward sweep
                    const s = Math.cos(t * Math.PI); // +1 -> -1
                    upperRot = s * (isFront ? 0.24 : 0.22);
                    // Minimal knee flexion during stance so hoof stays planted
                    kneeRot = isFront ? 0.04 * (1 - Math.sin(t * Math.PI)) : -0.05 * Math.sin(t * Math.PI);
                    fetlockRot = -upperRot * 0.25;
                } else {
                    const t = (p - stanceEnd) / (1 - stanceEnd); // 0..1
                    // Forward swing
                    const s = -Math.cos(t * Math.PI); // -1 -> +1
                    upperRot = s * (isFront ? 0.24 : 0.22);

                    // Natural bell-shaped lift bend
                    const lift = Math.sin(t * Math.PI);
                    if (isFront) {
                        kneeRot = -0.58 * lift; // Front knee folds backward during lift
                        fetlockRot = 0.28 * lift;
                    } else {
                        kneeRot = 0.42 * lift; // Hind hock bends forward during lift
                        fetlockRot = -0.25 * lift;
                    }
                }
                return { upperRot, kneeRot, fetlockRot };
            }

            function update(dt) {
                elapsed += dt;

                // --- Coordinated State Crossfading ---
                // Prevent overlapping walk and graze: settle legs before lowering neck, raise head before walking
                if (targetState === 'walk') {
                    if (grazeWeight > 0.06) {
                        grazeWeight = damp(grazeWeight, 0, 4.2, dt);
                        walkWeight = damp(walkWeight, 0, 6.0, dt);
                        setLabel('Transitioning');
                    } else {
                        grazeWeight = damp(grazeWeight, 0, 6.0, dt);
                        walkWeight = damp(walkWeight, 1, 3.2, dt);
                        setLabel(walkWeight > 0.85 ? 'Walking' : 'Transitioning');
                    }
                } else if (targetState === 'graze') {
                    if (walkWeight > 0.06) {
                        walkWeight = damp(walkWeight, 0, 4.5, dt);
                        grazeWeight = damp(grazeWeight, 0, 6.0, dt);
                        setLabel('Transitioning');
                    } else {
                        walkWeight = damp(walkWeight, 0, 6.0, dt);
                        grazeWeight = damp(grazeWeight, 1, 2.2, dt);
                        setLabel(grazeWeight > 0.85 ? 'Grazing' : 'Transitioning');
                    }
                } else {
                    // Idle / Stop
                    walkWeight = damp(walkWeight, 0, 3.8, dt);
                    grazeWeight = damp(grazeWeight, 0, 2.8, dt);
                    if (walkWeight < 0.04 && grazeWeight < 0.04) {
                        setLabel('Idle');
                    } else {
                        setLabel('Transitioning');
                    }
                }

                // Advance walking cycle phase proportionally to walkWeight
                if (walkWeight > 0.002) {
                    walkPhase = (walkPhase + dt * WALK_FREQ * (0.4 + 0.6 * walkWeight)) % 1;
                }

                // Optional forward locomotion matched to stride speed
                if (walkWeight > 0.02 && !walkInPlace) {
                    rig.rootGroup.position.z += dt * STRIDE_SPEED * walkWeight;
                    if (rig.rootGroup.position.z > 2.6) {
                        rig.rootGroup.position.z = -2.6;
                    }
                }

                // --- Occasional subtle ear twitch & tail flick ---
                earTwitchTimer -= dt;
                if (earTwitchTimer <= 0) {
                    earTwitchActive = 0.35;
                    earTwitchSide = Math.random() > 0.5 ? 1 : -1;
                    earTwitchTimer = 2.6 + Math.random() * 3.8;
                }
                if (earTwitchActive > 0) earTwitchActive = Math.max(0, earTwitchActive - dt);
                const earTwitchAmt = earTwitchActive > 0 ? Math.sin((earTwitchActive / 0.35) * Math.PI) * 0.16 : 0;

                tailFlickTimer -= dt;
                if (tailFlickTimer <= 0) {
                    tailFlickActive = 0.45;
                    tailFlickTimer = 3.5 + Math.random() * 5.0;
                }
                if (tailFlickActive > 0) tailFlickActive = Math.max(0, tailFlickActive - dt);
                const tailFlickAmt = tailFlickActive > 0 ? Math.sin((tailFlickActive / 0.45) * Math.PI * 2) * 0.14 : 0;

                // --- 1. BODY MOTION (Idle Breathing + Walk Bob/Sway + Graze Lean) ---
                const idleBreath = Math.sin(elapsed * 1.45) * 0.007;
                const walkBob = Math.sin(walkPhase * Math.PI * 4) * 0.022 * walkWeight;
                const walkSway = Math.sin(walkPhase * Math.PI * 2) * 0.018 * walkWeight;
                const walkPitch = Math.cos(walkPhase * Math.PI * 4) * 0.016 * walkWeight;
                const grazeBodyPitch = grazeWeight * 0.055; // Slight forward weight shift
                const grazeBodyDrop = grazeWeight * -0.02;

                rig.bodyPivot.position.y = damp(rig.bodyPivot.position.y, idleBreath + walkBob + grazeBodyDrop, 12, dt);
                rig.bodyPivot.position.x = damp(rig.bodyPivot.position.x, walkSway, 10, dt);
                rig.bodyPivot.rotation.x = damp(rig.bodyPivot.rotation.x, walkPitch + grazeBodyPitch, 10, dt);
                rig.bodyPivot.rotation.z = damp(rig.bodyPivot.rotation.z, walkSway * 1.1, 10, dt);

                // --- 2. FOUR-BEAT QUADRUPEDAL WALKING LEGS ---
                // Lateral-sequence phase offsets: Rear-Left (0.0), Front-Left (0.25), Rear-Right (0.5), Front-Right (0.75)
                const legSpecs = [
                    { leg: rig.legs.hindLeft,   offset: 0.0 },
                    { leg: rig.legs.frontLeft,  offset: 0.25 },
                    { leg: rig.legs.hindRight,  offset: 0.50 },
                    { leg: rig.legs.frontRight, offset: 0.75 }
                ];

                for (const spec of legSpecs) {
                    const p = (walkPhase + spec.offset) % 1;
                    const g = evaluateLegGait(p, spec.leg.isFront);
                    // Blend smoothly with rest pose (0,0,0) via walkWeight
                    spec.leg.upperPivot.rotation.x = damp(spec.leg.upperPivot.rotation.x, g.upperRot * walkWeight, 14, dt);
                    spec.leg.kneePivot.rotation.x = damp(spec.leg.kneePivot.rotation.x, g.kneeRot * walkWeight, 14, dt);
                    spec.leg.fetlockPivot.rotation.x = damp(spec.leg.fetlockPivot.rotation.x, g.fetlockRot * walkWeight, 14, dt);
                }

                // --- 3. NECK, HEAD & JAW (Idle + Walk Stabilize + 3-Phase Graze) ---
                const gCurve = smoothstep(0, 1, grazeWeight);
                const isEating = grazeWeight > 0.8;

                // Idle gentle look
                const idleHeadNod = Math.sin(elapsed * 0.9) * 0.025;
                const idleHeadTurn = Math.sin(elapsed * 0.42) * 0.08;

                // Walk stabilizing bob
                const walkNeckPitch = -Math.sin(walkPhase * Math.PI * 4) * 0.042 * walkWeight;
                const walkHeadPitch = Math.sin(walkPhase * Math.PI * 4 + 0.5) * 0.032 * walkWeight;

                // Grazing eating micro-motions (chewing, muzzle sweep)
                const chewCycle = isEating ? (0.5 + 0.5 * Math.sin(elapsed * 9.5)) : 0;
                const grazeHeadSweep = isEating ? Math.sin(elapsed * 1.1) * 0.09 : 0;
                const grazeHeadNod = isEating ? Math.sin(elapsed * 2.4) * 0.035 : 0;

                // Neck bends forward & down cleanly so muzzle hovers right above grass (y=0)
                const targetNeckX = walkNeckPitch + gCurve * 1.18;
                const targetNeckY = gCurve * 0.0 + idleHeadTurn * 0.18 * (1 - gCurve);
                rig.neckPivot.rotation.x = damp(rig.neckPivot.rotation.x, targetNeckX, 8, dt);
                rig.neckPivot.rotation.y = damp(rig.neckPivot.rotation.y, targetNeckY, 6, dt);

                // Head adjusts pitch so muzzle aims at grass without penetrating y=0
                const targetHeadX = rig.restHeadRotX * (1 - gCurve) + idleHeadNod * (1 - gCurve) + walkHeadPitch + gCurve * 0.14 + grazeHeadNod;
                const targetHeadY = rig.restHeadRotY * (1 - gCurve) + idleHeadTurn * (1 - gCurve) + grazeHeadSweep;
                rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, targetHeadX, 9, dt);
                rig.headPivot.rotation.y = damp(rig.headPivot.rotation.y, targetHeadY, 7, dt);

                // Subtle jaw opening/closing while chewing
                const targetJawX = isEating ? chewCycle * 0.14 : 0;
                rig.jawPivot.rotation.x = damp(rig.jawPivot.rotation.x, targetJawX, 16, dt);

                // --- 4. EARS & TAIL ---
                rig.leftEarPivot.rotation.x = rig.restLeftEarRot.x + (earTwitchSide < 0 ? earTwitchAmt : 0) + grazeWeight * 0.12;
                rig.rightEarPivot.rotation.x = rig.restRightEarRot.x + (earTwitchSide > 0 ? earTwitchAmt : 0) + grazeWeight * 0.12;

                const walkTailSway = Math.sin(walkPhase * Math.PI * 2) * 0.08 * walkWeight;
                rig.tailPivot.rotation.z = damp(rig.tailPivot.rotation.z, walkTailSway + tailFlickAmt, 12, dt);
            }

            return {
                update,
                playWalk()  { targetState = 'walk'; },
                stopWalk()  { if (targetState === 'walk') targetState = 'idle'; },
                playGraze() { targetState = 'graze'; },
                stopGraze() { if (targetState === 'graze') targetState = 'idle'; },
                returnToIdle() {
                    targetState = 'idle';
                    rig.rootGroup.position.z = 0;
                },
                setWalkInPlace(flag) {
                    walkInPlace = Boolean(flag);
                    if (walkInPlace) rig.rootGroup.position.z = 0;
                },
                getState: () => targetState
            };
        }

        // =========================================================================
        // 8. SCENE, LIGHTING, CAMERA PRESETS & CONTROLS
        // =========================================================================

export function createDeer() {
  const built = createDeerModel();
  const animator = createDeerAnimator(built.rig);
  let disposed = false;
  const state = { walking: false, grazing: false, label: 'Idle' };
  return {
    group: built.deer, rig: built.rig, materials: built.materials, state,
    setWalk(value) {
      if (disposed) return;
      state.walking = Number(value) > 0;
      state.walking ? animator.playWalk() : animator.stopWalk();
    },
    setWalkInPlace(value) { if (!disposed) animator.setWalkInPlace(value); },
    setGrazing(value) {
      if (disposed) return;
      state.grazing = Boolean(value);
      state.grazing ? animator.playGraze() : animator.stopGraze();
    },
    update(dt) { if (!disposed) animator.update(Math.max(0, Math.min(dt, 0.1))); },
    reset() {
      if (disposed) return;
      animator.returnToIdle(); state.walking = false; state.grazing = false;
      built.deer.position.set(0, 0, 0); built.deer.rotation.set(0, 0, 0);
    },
    dispose() { if (!disposed) { disposed = true; disposeGeneratedModel(built.deer); } }
  };
}

export { createDeerModel, createDeerAnimator };
