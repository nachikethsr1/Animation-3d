/**
 * Original Gemini model/animation implementation extracted from the preserved
 * standalone showcase. Application wrapper uses the shared SceneManager loop.
 */
import * as THREE from 'three';
import { disposeGeneratedModel } from './sourceModelUtils.js';

function createMaterials() {
            const base = { flatShading: true, side: THREE.DoubleSide };

            return {
                main: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0x525d47, // Muted olive-green theropod hide
                    roughness: 0.86,
                    metalness: 0.02
                }),
                dark: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0x3b4233, // Darker brow ridges, dorsal ridge, cheek accents
                    roughness: 0.88,
                    metalness: 0.02
                }),
                underside: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0xb9aa8c, // Lighter sandy-tan belly, throat, inner jaw
                    roughness: 0.9,
                    metalness: 0.0
                }),
                mouthInner: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0x6e4a44, // Muted deep dusky inside mouth
                    roughness: 0.85,
                    metalness: 0.0
                }),
                nostril: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0x26211c,
                    roughness: 0.92,
                    metalness: 0.0
                }),
                tooth: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0xe8e0cc, // Natural bone/ivory teeth
                    roughness: 0.42,
                    metalness: 0.04
                }),
                eyeAmber: new THREE.MeshStandardMaterial({
                    flatShading: false,
                    color: 0xd89b2b, // Focused amber-gold eye
                    roughness: 0.2,
                    metalness: 0.1
                }),
                pupil: new THREE.MeshStandardMaterial({
                    flatShading: false,
                    color: 0x101010,
                    roughness: 0.08,
                    metalness: 0.15
                }),
                claw: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0x2e2924, // Dark horn claws
                    roughness: 0.55,
                    metalness: 0.08
                })
            };
        }

        // Helper: create a lofted low-poly hull from cross-section rings
        function createLoftedGeometry(rings, radialSegments = 8, closeCaps = true) {
            const positions = [];
            const indices = [];

            for (let i = 0; i < rings.length; i++) {
                const r = rings[i];
                const [cx, cy, cz] = r.center;
                for (let j = 0; j < radialSegments; j++) {
                    const theta = (j / radialSegments) * Math.PI * 2;
                    let x = Math.sin(theta) * r.rx;
                    let y = Math.cos(theta) * r.ry;

                    if (r.flatTop && y > 0) y *= r.flatTop;
                    if (r.flatBottom && y < 0) y *= r.flatBottom;
                    if (r.pinchTop && y > 0) x *= r.pinchTop;
                    if (r.pinchBottom && y < 0) x *= r.pinchBottom;

                    let yRot = y;
                    let zRot = 0;
                    if (r.rotX) {
                        yRot = y * Math.cos(r.rotX);
                        zRot = y * Math.sin(r.rotX);
                    }
                    positions.push(cx + x, cy + yRot, cz + zRot);
                }
            }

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

            if (closeCaps) {
                const first = rings[0];
                const sIdx = positions.length / 3;
                positions.push(first.center[0], first.center[1], first.center[2]);
                for (let j = 0; j < radialSegments; j++) {
                    const nextJ = (j + 1) % radialSegments;
                    indices.push(sIdx, j, nextJ);
                }

                const last = rings[rings.length - 1];
                const eIdx = positions.length / 3;
                positions.push(last.center[0], last.center[1], last.center[2]);
                const lastBase = (rings.length - 1) * radialSegments;
                for (let j = 0; j < radialSegments; j++) {
                    const nextJ = (j + 1) % radialSegments;
                    indices.push(eIdx, lastBase + nextJ, lastBase + j);
                }
            }

            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geom.setIndex(indices);
            geom.computeVertexNormals();
            return geom;
        }

        function createSegmentBetween(p1, p2, rBottom, rTop, radialSegments, material) {
            const dir = new THREE.Vector3().subVectors(p2, p1);
            const len = dir.length();
            const geom = new THREE.CylinderGeometry(rTop, rBottom, len, radialSegments, 1);
            const mesh = new THREE.Mesh(geom, material);
            mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
            mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            return mesh;
        }

        // Helper: slightly curved conical tooth embedded cleanly in its jaw
        function createTooth(height, radius, curveBack, isUpper, mats) {
            const toothGeom = new THREE.ConeGeometry(radius, height, 5);
            // Shift cone so origin is near its root base
            toothGeom.translate(0, height * 0.36, 0);
            const tooth = new THREE.Mesh(toothGeom, mats.tooth);
            tooth.scale.set(0.82, 1.0, 1.12); // Slightly laterally compressed T-Rex blade shape
            tooth.castShadow = true;

            if (isUpper) {
                // Point downward and slightly backward into the mouth
                tooth.rotation.x = Math.PI - curveBack;
            } else {
                // Point upward and slightly backward
                tooth.rotation.x = curveBack;
            }
            return tooth;
        }

        // =========================================================================
        // 2. HIGH-PRIORITY T-REX SKULL, TRIANGULAR EYE SOCKET & ARTICULATED JAW
        // =========================================================================
        function createTRexHead(mats) {
            const headGroup = new THREE.Group();

            // -----------------------------------------------------------------
            // A. UPPER SKULL (Broad rear, deep box-like snout, flat underside)
            // -----------------------------------------------------------------
            const upperSkullRings = [
                // Broad muscular rear cranium / jaw hinge region
                { center: [0, 0.14, -0.34], rx: 0.31, ry: 0.25, flatBottom: 0.52, flatTop: 0.90 },
                // Orbit / eye socket region (wide zygomatic arches)
                { center: [0, 0.16, -0.06], rx: 0.27, ry: 0.24, flatBottom: 0.42, pinchTop: 0.72 },
                // Antorbital ridge tapering into deep snout
                { center: [0, 0.13, 0.22],  rx: 0.20, ry: 0.20, flatBottom: 0.36, pinchTop: 0.78 },
                // Mid snout (tall, narrow, powerful)
                { center: [0, 0.10, 0.52],  rx: 0.16, ry: 0.17, flatBottom: 0.32, pinchTop: 0.80 },
                // Front nasal / premaxilla (blunt rounded T-Rex snout tip)
                { center: [0, 0.08, 0.76],  rx: 0.13, ry: 0.14, flatBottom: 0.35, pinchTop: 0.82 },
                // Front tip cap
                { center: [0, 0.07, 0.86],  rx: 0.085, ry: 0.095, flatBottom: 0.4 }
            ];
            const upperSkull = new THREE.Mesh(createLoftedGeometry(upperSkullRings, 8, true), mats.main);
            upperSkull.castShadow = true;
            upperSkull.receiveShadow = true;
            headGroup.add(upperSkull);

            // Clean flat upper palate plane (dark muted roof of mouth)
            const palate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.92), mats.mouthInner);
            palate.position.set(0, 0.025, 0.34);
            headGroup.add(palate);

            // Thick raised nasal ridge along top of snout (distinctive T-Rex fused nasals)
            const nasalRidge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.62), mats.dark);
            nasalRidge.position.set(0, 0.265, 0.38);
            nasalRidge.rotation.x = 0.08;
            nasalRidge.castShadow = true;
            headGroup.add(nasalRidge);

            // Nostrils positioned naturally near front top-sides of snout
            for (const s of [-1, 1]) {
                const nostril = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.036, 0.072), mats.nostril);
                nostril.position.set(s * 0.118, 0.185, 0.675);
                nostril.rotation.y = s * 0.18;
                nostril.rotation.x = 0.12;
                headGroup.add(nostril);
            }

            // -----------------------------------------------------------------
            // B. DISTINCTIVE TRIANGULAR EYE SOCKET, BROW RIDGE & CHEEKBONES
            // -----------------------------------------------------------------
            for (const s of [-1, 1]) {
                // Heavy angular supraorbital brow ridge (top edge of triangle)
                const brow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.34), mats.dark);
                brow.position.set(s * 0.225, 0.315, -0.04);
                brow.rotation.x = 0.16;
                brow.rotation.z = -s * 0.26;
                brow.rotation.y = s * 0.18;
                brow.castShadow = true;
                headGroup.add(brow);

                // Vertical/angled postorbital bar (rear edge of triangular eye socket)
                const postOrbital = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.085), mats.dark);
                postOrbital.position.set(s * 0.245, 0.19, -0.17);
                postOrbital.rotation.x = -0.18;
                postOrbital.rotation.z = s * 0.12;
                postOrbital.castShadow = true;
                headGroup.add(postOrbital);

                // Lacrimal horn / front triangular ridge (front edge of eye socket)
                const lacrimal = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.15, 4), mats.dark);
                lacrimal.position.set(s * 0.195, 0.285, 0.13);
                lacrimal.rotation.x = -0.35;
                lacrimal.rotation.z = -s * 0.32;
                lacrimal.castShadow = true;
                headGroup.add(lacrimal);

                // Recessed dark orbit cavity (makes eye socket read sharply)
                const orbitCavity = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.115, 0.125), mats.nostril);
                orbitCavity.position.set(s * 0.21, 0.21, -0.02);
                orbitCavity.rotation.y = s * 0.18;
                headGroup.add(orbitCavity);

                // Small, focused amber eye positioned forward-facing inside socket
                const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), mats.eyeAmber);
                eye.position.set(s * 0.232, 0.215, 0.015);
                headGroup.add(eye);

                const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), mats.pupil);
                pupil.scale.set(0.65, 1.15, 0.7);
                pupil.position.set(s * 0.258, 0.215, 0.025);
                headGroup.add(pupil);

                // Pronounced cheekbone / jugal flange below eye
                const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.095, 0.36), mats.main);
                cheek.position.set(s * 0.24, 0.105, -0.08);
                cheek.rotation.y = s * 0.22;
                cheek.castShadow = true;
                headGroup.add(cheek);

                // Jaw hinge / quadrate boss at rear corner of skull
                const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.14), mats.dark);
                hinge.position.set(s * 0.26, 0.04, -0.26);
                hinge.castShadow = true;
                headGroup.add(hinge);
            }

            // -----------------------------------------------------------------
            // C. UPPER TEETH (No lips! Cleanly embedded, spaced, inward-angled)
            // -----------------------------------------------------------------
            const upperToothSpecs = [
                { z: 0.79, x: 0.055, h: 0.075, r: 0.017 },
                { z: 0.72, x: 0.092, h: 0.095, r: 0.020 },
                { z: 0.61, x: 0.118, h: 0.115, r: 0.023 },
                { z: 0.49, x: 0.132, h: 0.125, r: 0.025 }, // Largest maxillary teeth
                { z: 0.36, x: 0.142, h: 0.118, r: 0.024 },
                { z: 0.24, x: 0.152, h: 0.100, r: 0.022 },
                { z: 0.12, x: 0.162, h: 0.082, r: 0.019 }
            ];
            for (const s of [-1, 1]) {
                for (const t of upperToothSpecs) {
                    const tooth = createTooth(t.h, t.r, 0.18, true, mats);
                    tooth.position.set(s * t.x, 0.022, t.z);
                    tooth.rotation.z = -s * 0.06; // Slight inward angle toward mouth centerline
                    headGroup.add(tooth);
                }
            }

            // -----------------------------------------------------------------
            // D. LOWER JAW (Separate articulated pivot at rear skull hinge)
            // -----------------------------------------------------------------
            const jawPivot = new THREE.Group();
            jawPivot.position.set(0, 0.0, -0.25); // Natural rear jaw hinge

            // Lower jaw lofted bone (deep rear ramus tapering to strong curved chin)
            const lowerJawRings = [
                // Rear articulation at hinge
                { center: [0, -0.02, -0.02], rx: 0.25, ry: 0.105, flatTop: 0.65 },
                // Deep muscular middle-rear mandible
                { center: [0, -0.055, 0.24], rx: 0.21, ry: 0.115, flatTop: 0.52 },
                // Tapered mid mandible
                { center: [0, -0.058, 0.54], rx: 0.155, ry: 0.095, flatTop: 0.46 },
                // Front mandible curving slightly upward
                { center: [0, -0.042, 0.80], rx: 0.115, ry: 0.080, flatTop: 0.45 },
                // Strong blunt chin tip
                { center: [0, -0.025, 0.96], rx: 0.078, ry: 0.062, flatTop: 0.50 }
            ];
            const lowerJawMesh = new THREE.Mesh(createLoftedGeometry(lowerJawRings, 8, true), mats.underside);
            lowerJawMesh.castShadow = true;
            lowerJawMesh.receiveShadow = true;
            jawPivot.add(lowerJawMesh);

            // Darker outer lower jaw armor ridge for readability
            for (const s of [-1, 1]) {
                const sidePlate = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.095, 0.56), mats.main);
                sidePlate.position.set(s * 0.158, -0.045, 0.44);
                sidePlate.rotation.y = s * 0.16;
                sidePlate.castShadow = true;
                jawPivot.add(sidePlate);
            }

            // Inner mouth floor (muted dusky tongue/floor)
            const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.56), mats.mouthInner);
            tongue.position.set(0, 0.005, 0.46);
            jawPivot.add(tongue);

            // Lower Teeth (positioned slightly inboard of upper teeth so they NEVER collide when closed!)
            const lowerToothSpecs = [
                { z: 0.90, x: 0.042, h: 0.058, r: 0.014 },
                { z: 0.81, x: 0.072, h: 0.072, r: 0.016 },
                { z: 0.69, x: 0.092, h: 0.085, r: 0.018 },
                { z: 0.56, x: 0.105, h: 0.088, r: 0.019 },
                { z: 0.43, x: 0.115, h: 0.078, r: 0.017 },
                { z: 0.31, x: 0.125, h: 0.064, r: 0.015 }
            ];
            for (const s of [-1, 1]) {
                for (const t of lowerToothSpecs) {
                    const tooth = createTooth(t.h, t.r, 0.15, false, mats);
                    tooth.position.set(s * t.x, -0.005, t.z);
                    tooth.rotation.z = s * 0.05;
                    jawPivot.add(tooth);
                }
            }

            // Default pose: slightly open (14°) so jaw & teeth are clearly showcased
            jawPivot.rotation.x = THREE.MathUtils.degToRad(14);
            headGroup.add(jawPivot);

            return { headGroup, jawPivot };
        }

        // =========================================================================
        // 3. POWERFUL TORSO, S-CURVED NECK & HEAVY TAIL
        // =========================================================================
        function createTorsoAndNeck(mats) {
            const group = new THREE.Group();

            // Muscular horizontal theropod torso
            const torsoRings = [
                // Tail base
                { center: [0, 1.82, -1.05], rx: 0.32, ry: 0.34, flatTop: 0.92 },
                // Powerful hips/pelvis
                { center: [0, 1.86, -0.55], rx: 0.52, ry: 0.58, flatTop: 0.90 },
                // Deep abdomen/ribcage
                { center: [0, 1.80, 0.0],   rx: 0.54, ry: 0.62, flatTop: 0.88 },
                // Muscular chest
                { center: [0, 1.82, 0.55],  rx: 0.48, ry: 0.56, flatTop: 0.90 },
                // Shoulder junction
                { center: [0, 1.90, 0.95],  rx: 0.38, ry: 0.42, flatTop: 0.92 }
            ];
            const torso = new THREE.Mesh(createLoftedGeometry(torsoRings, 10, true), mats.main);
            torso.castShadow = true;
            torso.receiveShadow = true;
            group.add(torso);

            // Lighter sandy-tan belly keel
            const bellyRings = [
                { center: [0, 1.38, -0.45], rx: 0.32, ry: 0.14 },
                { center: [0, 1.24, 0.05],  rx: 0.36, ry: 0.16 },
                { center: [0, 1.34, 0.55],  rx: 0.30, ry: 0.14 },
                { center: [0, 1.56, 0.90],  rx: 0.22, ry: 0.11 }
            ];
            const belly = new THREE.Mesh(createLoftedGeometry(bellyRings, 8, true), mats.underside);
            belly.castShadow = true;
            group.add(belly);

            // Articulated neck pivot anchored at chest junction
            const neckPivot = new THREE.Group();
            const neckBase = new THREE.Vector3(0, 1.90, 0.92);
            neckPivot.position.copy(neckBase);

            const neckLocal = new THREE.Group();
            neckLocal.position.copy(neckBase).negate();

            // S-curved thick muscular neck leading to skull
            const neckRings = [
                { center: [0, 1.90, 0.92], rx: 0.34, ry: 0.38, rotX: 0.25 },
                { center: [0, 2.08, 1.22], rx: 0.28, ry: 0.32, rotX: 0.20 },
                { center: [0, 2.22, 1.52], rx: 0.25, ry: 0.28, rotX: 0.10 },
                { center: [0, 2.28, 1.78], rx: 0.24, ry: 0.25, rotX: 0.05 }
            ];
            const neck = new THREE.Mesh(createLoftedGeometry(neckRings, 8, true), mats.main);
            neck.castShadow = true;
            neck.receiveShadow = true;
            neckLocal.add(neck);
            neckPivot.add(neckLocal);
            group.add(neckPivot);

            // Articulated tail pivot anchored at rump/hip junction
            const tailPivot = new THREE.Group();
            const tailBase = new THREE.Vector3(0, 1.82, -1.00);
            tailPivot.position.copy(tailBase);

            const tailLocal = new THREE.Group();
            tailLocal.position.copy(tailBase).negate();

            // Heavy counterbalancing tail extending behind hips
            const tailRings = [
                { center: [0, 1.82, -1.00], rx: 0.32, ry: 0.34 },
                { center: [0, 1.78, -1.65], rx: 0.25, ry: 0.27 },
                { center: [0, 1.74, -2.35], rx: 0.18, ry: 0.20 },
                { center: [0, 1.72, -3.05], rx: 0.12, ry: 0.13 },
                { center: [0, 1.74, -3.65], rx: 0.065, ry: 0.075 },
                { center: [0, 1.77, -4.15], rx: 0.02, ry: 0.025 }
            ];
            const tail = new THREE.Mesh(createLoftedGeometry(tailRings, 8, true), mats.main);
            tail.castShadow = true;
            tail.receiveShadow = true;
            tailLocal.add(tail);
            tailPivot.add(tailLocal);
            group.add(tailPivot);

            return { group, torso, belly, neckPivot, tailPivot };
        }

        // =========================================================================
        // 4. POWERFUL HIND LEGS (3-Toed Clawed Feet) & TINY 2-FINGERED FOREARMS
        // =========================================================================
        function createFoot(x, z, mats) {
            const foot = new THREE.Group();
            // Centered directly under the lower leg column at (x, 0, z)
            foot.position.set(x, 0, z);

            // Solid ankle/heel base resting cleanly on y = 0 directly beneath the shin
            const pad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.20), mats.main);
            pad.position.set(0, 0.055, 0.02);
            pad.castShadow = true;
            pad.receiveShadow = true;
            foot.add(pad);

            // Three forward-pointing toes starting at the front face of the foot pad (z = +0.09)
            // so they never pass backward through the lower leg
            const toeConfigs = [
                { x: -0.088, z: 0.09, yaw: -0.18, len: 0.20 },
                { x: 0.0,    z: 0.10, yaw: 0.0,   len: 0.24 },
                { x: 0.088,  z: 0.09, yaw: 0.18,  len: 0.20 }
            ];
            for (const tc of toeConfigs) {
                const toeGroup = new THREE.Group();
                toeGroup.position.set(tc.x, 0.038, tc.z);
                toeGroup.rotation.y = tc.yaw;

                const toe = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.076, tc.len), mats.main);
                toe.position.set(0, 0, tc.len * 0.5);
                toe.castShadow = true;
                toe.receiveShadow = true;
                toeGroup.add(toe);

                const claw = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.095, 4), mats.claw);
                claw.position.set(0, -0.006, tc.len + 0.03);
                claw.rotation.x = Math.PI * 0.58;
                claw.castShadow = true;
                toeGroup.add(claw);

                foot.add(toeGroup);
            }

            // Small rear spur/dewclaw on back of heel
            const dew = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.065, 4), mats.claw);
            dew.position.set(0, 0.11, -0.10);
            dew.rotation.x = -Math.PI * 0.65;
            foot.add(dew);

            return foot;
        }

        function createHindLeg(side, mats) {
            const x = side * 0.50;
            const footAnchorZ = -0.22;

            const hip     = new THREE.Vector3(x, 1.82, -0.45);
            const knee    = new THREE.Vector3(x, 1.18, -0.12);
            const ankle   = new THREE.Vector3(x, 0.62, -0.52);
            const footTop = new THREE.Vector3(x, 0.11, footAnchorZ);

            const hipPivot = new THREE.Group();
            hipPivot.position.copy(hip);

            const upperLocal = new THREE.Group();
            upperLocal.position.copy(hip).negate();

            // Massive muscular thigh cap
            const thigh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), mats.main);
            thigh.scale.set(0.75, 1.28, 1.18);
            thigh.position.set(x, 1.58, -0.35);
            thigh.castShadow = true;
            thigh.receiveShadow = true;
            upperLocal.add(thigh);

            upperLocal.add(createSegmentBetween(hip, knee, 0.28, 0.20, 8, mats.main));
            upperLocal.add(createSegmentBetween(knee, ankle, 0.19, 0.12, 8, mats.main));
            hipPivot.add(upperLocal);

            const anklePivot = new THREE.Group();
            anklePivot.position.copy(ankle).sub(hip);

            const lowerLocal = new THREE.Group();
            lowerLocal.position.copy(ankle).negate();
            lowerLocal.add(createSegmentBetween(ankle, footTop, 0.11, 0.10, 7, mats.dark));
            anklePivot.add(lowerLocal);

            const footPivot = new THREE.Group();
            footPivot.position.copy(footTop).sub(ankle);

            const footLocal = new THREE.Group();
            footLocal.position.copy(footTop).negate();
            footLocal.add(createFoot(x, footAnchorZ, mats));
            footPivot.add(footLocal);

            anklePivot.add(footPivot);
            hipPivot.add(anklePivot);

            return { upperPivot: hipPivot, anklePivot, footPivot, footX: x, footZ: footAnchorZ };
        }

        function createForearm(side, mats) {
            const x = side * 0.42;

            const shoulder = new THREE.Vector3(x, 1.66, 0.72);
            const elbow    = new THREE.Vector3(x + side * 0.04, 1.40, 0.68);
            const wrist    = new THREE.Vector3(x + side * 0.02, 1.28, 0.90);

            const armPivot = new THREE.Group();
            armPivot.position.copy(shoulder);

            const armLocal = new THREE.Group();
            armLocal.position.copy(shoulder).negate();

            armLocal.add(createSegmentBetween(shoulder, elbow, 0.085, 0.062, 6, mats.main));
            armLocal.add(createSegmentBetween(elbow, wrist, 0.055, 0.042, 6, mats.main));

            // Two recognizable small claws/fingers facing inward
            for (const f of [-1, 1]) {
                const finger = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 4), mats.claw);
                finger.position.set(wrist.x + f * 0.022, wrist.y - 0.02, wrist.z + 0.045);
                finger.rotation.x = Math.PI * 0.58;
                finger.rotation.z = -side * 0.22;
                finger.castShadow = true;
                armLocal.add(finger);
            }
            armPivot.add(armLocal);
            return armPivot;
        }

        // =========================================================================
        // 5. ASSEMBLE COMPLETE T-REX MODEL & HIERARCHICAL PIVOT RIG
        // =========================================================================
        function createTRexModel() {
            const mats = createMaterials();
            const rootGroup = new THREE.Group();
            const bodyPivot = new THREE.Group();
            rootGroup.add(bodyPivot);

            const { group: bodyGroup, torso, belly, neckPivot, tailPivot } = createTorsoAndNeck(mats);
            bodyPivot.add(bodyGroup);

            const { headGroup, jawPivot } = createTRexHead(mats);
            const headPivot = new THREE.Group();
            headPivot.position.set(0, 2.24 - 1.90, 1.98 - 0.92);
            const restHeadYaw = THREE.MathUtils.degToRad(6);
            headPivot.rotation.y = restHeadYaw;
            headPivot.add(headGroup);
            neckPivot.add(headPivot);

            const leftLeg = createHindLeg(-1, mats);
            const rightLeg = createHindLeg(1, mats);
            const leftArm = createForearm(-1, mats);
            const rightArm = createForearm(1, mats);

            bodyPivot.add(leftLeg.upperPivot);
            bodyPivot.add(rightLeg.upperPivot);
            bodyPivot.add(leftArm);
            bodyPivot.add(rightArm);

            return {
                trex: rootGroup,
                materials: mats,
                jawPivot,
                rig: {
                    rootGroup,
                    bodyPivot,
                    torso,
                    belly,
                    neckPivot,
                    headPivot,
                    jawPivot,
                    tailPivot,
                    leftLeg,
                    rightLeg,
                    leftArm,
                    rightArm,
                    restHeadYaw,
                    defaultJawRad: THREE.MathUtils.degToRad(14)
                }
            };
        }

        // =========================================================================
        // 6. REUSABLE WIND STREAM, DUST & ATMOSPHERIC PARTICLE SYSTEM
        // =========================================================================
        function createRoarWindAndDustSystem(scene) {
            const dustMat = new THREE.MeshStandardMaterial({
                color: 0xd8d1c2,
                roughness: 0.95,
                metalness: 0.0,
                transparent: true,
                opacity: 0.65,
                flatShading: true,
                depthWrite: false
            });

            const airStreamMat = new THREE.MeshBasicMaterial({
                color: 0xf4f7fa,
                transparent: true,
                opacity: 0.24,
                side: THREE.DoubleSide,
                depthWrite: false
            });

            const dustGeom = new THREE.IcosahedronGeometry(0.055, 0);

            // Pooled dust particles (reused across footsteps & roar gust)
            const poolSize = 72;
            const dustPool = [];
            for (let i = 0; i < poolSize; i++) {
                const mesh = new THREE.Mesh(dustGeom, dustMat.clone());
                mesh.visible = false;
                scene.add(mesh);
                dustPool.push({
                    mesh,
                    active: false,
                    age: 0,
                    maxAge: 0.6,
                    vel: new THREE.Vector3(),
                    rotSpeed: new THREE.Vector3(),
                    baseScale: 1
                });
            }

            // Curved swirling air streams emerging from mouth during roar
            const streamCount = 6;
            const airStreams = [];
            for (let s = 0; s < streamCount; s++) {
                const curve = new THREE.CatmullRomCurve3([
                    new THREE.Vector3(0, 0, 0),
                    new THREE.Vector3(0.12, 0.04, 0.55),
                    new THREE.Vector3(-0.08, -0.03, 1.25),
                    new THREE.Vector3(0.06, 0.02, 2.05)
                ]);
                const tubeGeom = new THREE.TubeGeometry(curve, 14, 0.042 + s * 0.008, 6, false);
                const mat = airStreamMat.clone();
                mat.opacity = 0.0;
                const mesh = new THREE.Mesh(tubeGeom, mat);
                mesh.visible = false;
                scene.add(mesh);
                airStreams.push({
                    mesh,
                    mat,
                    phaseOffset: (s / streamCount) * Math.PI * 2,
                    radiusSpread: 0.14 + (s % 3) * 0.09,
                    yOffset: ((s % 3) - 1) * 0.09
                });
            }

            // Subtle ambient floating dust motes around scene
            const ambientCount = 34;
            const ambientMotes = [];
            for (let i = 0; i < ambientCount; i++) {
                const m = new THREE.Mesh(dustGeom, dustMat.clone());
                m.material.opacity = 0.22;
                const s = 0.35 + (i % 4) * 0.12;
                m.scale.setScalar(s);
                const basePos = new THREE.Vector3(
                    ((i * 1.73) % 6) - 3,
                    0.4 + ((i * 0.91) % 2.8),
                    ((i * 2.17) % 6) - 3
                );
                m.position.copy(basePos);
                scene.add(m);
                ambientMotes.push({ mesh: m, basePos, phase: i * 0.7 });
            }

            function spawnDustBurst(origin, count, speedScale = 1.0, spreadY = 0.65) {
                let spawned = 0;
                for (let i = 0; i < dustPool.length && spawned < count; i++) {
                    const p = dustPool[i];
                    if (p.active) continue;
                    p.active = true;
                    p.age = 0;
                    p.maxAge = 0.45 + ((i * 7) % 5) * 0.09;
                    p.baseScale = 0.55 + ((i * 3) % 4) * 0.28;
                    p.mesh.position.set(
                        origin.x + (((i % 5) - 2) * 0.05),
                        Math.max(0.03, origin.y + 0.04),
                        origin.z + ((((i + 2) % 5) - 2) * 0.05)
                    );
                    const angle = (spawned / Math.max(1, count)) * Math.PI * 2 + i * 0.4;
                    const radial = (0.45 + ((i * 11) % 7) * 0.14) * speedScale;
                    p.vel.set(
                        Math.cos(angle) * radial,
                        (0.35 + ((i * 5) % 6) * 0.14) * spreadY * speedScale,
                        Math.sin(angle) * radial
                    );
                    p.rotSpeed.set(1.8 + (i % 3), 2.2 - (i % 4), 1.4);
                    p.mesh.scale.setScalar(p.baseScale * 0.5);
                    p.mesh.material.opacity = 0.62;
                    p.mesh.visible = true;
                    spawned++;
                }
            }

            function clearAllBursts() {
                for (let i = 0; i < dustPool.length; i++) {
                    dustPool[i].active = false;
                    dustPool[i].mesh.visible = false;
                }
                for (let s = 0; s < airStreams.length; s++) {
                    airStreams[s].mesh.visible = false;
                    airStreams[s].mat.opacity = 0;
                }
            }

            const tmpMouthWorld = new THREE.Vector3();
            const tmpMouthDir = new THREE.Vector3();
            const tmpQuat = new THREE.Quaternion();
            const forwardZ = new THREE.Vector3(0, 0, 1);

            function update(dt, elapsed, roarWindIntensity, mouthObject) {
                // Update pooled dust puffs
                for (let i = 0; i < dustPool.length; i++) {
                    const p = dustPool[i];
                    if (!p.active) continue;
                    p.age += dt;
                    if (p.age >= p.maxAge) {
                        p.active = false;
                        p.mesh.visible = false;
                        continue;
                    }
                    const life = p.age / p.maxAge;
                    p.mesh.position.addScaledVector(p.vel, dt);
                    p.vel.y -= 1.45 * dt; // Gravity settle
                    p.vel.multiplyScalar(Math.max(0, 1 - 1.6 * dt));
                    p.mesh.rotation.x += p.rotSpeed.x * dt;
                    p.mesh.rotation.y += p.rotSpeed.y * dt;
                    p.mesh.rotation.z += p.rotSpeed.z * dt;
                    const scale = p.baseScale * (0.5 + life * 1.45);
                    p.mesh.scale.setScalar(scale);
                    p.mesh.material.opacity = (1 - life) * 0.62;
                }

                // Update curved mouth wind streams during roar
                if (roarWindIntensity > 0.01 && mouthObject) {
                    mouthObject.getWorldPosition(tmpMouthWorld);
                    mouthObject.getWorldQuaternion(tmpQuat);
                    tmpMouthDir.copy(forwardZ).applyQuaternion(tmpQuat).normalize();

                    for (let s = 0; s < airStreams.length; s++) {
                        const st = airStreams[s];
                        const wave = (elapsed * 4.2 + st.phaseOffset) % 1;
                        const envelope = Math.sin(wave * Math.PI) * roarWindIntensity;
                        st.mesh.visible = envelope > 0.02;
                        st.mesh.position.copy(tmpMouthWorld).addScaledVector(tmpMouthDir, 0.25 + wave * 1.35);
                        st.mesh.position.x += Math.cos(elapsed * 5.0 + st.phaseOffset) * st.radiusSpread * wave;
                        st.mesh.position.y += st.yOffset + Math.sin(elapsed * 4.5 + st.phaseOffset) * 0.08 * wave;
                        st.mesh.quaternion.copy(tmpQuat);
                        st.mesh.rotateZ(elapsed * 2.5 + st.phaseOffset);
                        const stretch = 0.65 + wave * 1.35;
                        st.mesh.scale.set(stretch, stretch, 0.75 + wave * 1.1);
                        st.mat.opacity = Math.min(0.32, envelope * 0.26);
                    }

                    // Carry subtle wind dust particles outward from mouth
                    if (Math.random() < roarWindIntensity * 0.55) {
                        const burstPos = tmpMouthWorld.clone().addScaledVector(tmpMouthDir, 0.35);
                        spawnDustBurst(burstPos, 1, 1.35 * roarWindIntensity, 0.45);
                    }
                } else {
                    for (let s = 0; s < airStreams.length; s++) {
                        airStreams[s].mesh.visible = false;
                        airStreams[s].mat.opacity = 0;
                    }
                }

                // Update subtle ambient dust motes (reacting gently to roar wind)
                for (let i = 0; i < ambientMotes.length; i++) {
                    const m = ambientMotes[i];
                    const windPushZ = roarWindIntensity * 0.65 * Math.sin(elapsed * 3 + m.phase);
                    const windPushX = roarWindIntensity * 0.45 * Math.cos(elapsed * 2.5 + m.phase);
                    m.mesh.position.x = m.basePos.x + Math.sin(elapsed * 0.5 + m.phase) * 0.18 + windPushX;
                    m.mesh.position.y = m.basePos.y + Math.cos(elapsed * 0.7 + m.phase) * 0.12;
                    m.mesh.position.z = m.basePos.z + Math.sin(elapsed * 0.4 + m.phase) * 0.18 + windPushZ;
                }
            }

            return { spawnDustBurst, clearAllBursts, update };
        }

        // =========================================================================
        // 7. ANIMATION CONTROLLER (Heavy Walk + Cinematic Roar + Transitions)
        // =========================================================================
        function createTRexAnimator(rig, effects, lighting, cameraSystem, jawSlider, jawValue, onStateChange) {
            let mode = 'idle'; // 'idle' | 'walk' | 'roar'
            let currentLabel = 'Idle';
            let elapsed = 0;

            // Walk state
            let walkPhase = 0;
            let walkWeight = 0;
            let prevLeftInStance = true;
            let prevRightInStance = false;

            // Roar sequence timer (seconds):
            // 0.0 - 1.2s : Preparation (raise head, deep breath chest expansion, slight jaw part)
            // 1.2 - 3.8s : Powerful Roar + Wind Gust (wide jaw open, throat/neck thrust, wind streams)
            // 3.8 - 4.7s : Jaw Closing & Return to Idle
            let roarTimer = 0;
            let roarWindIntensity = 0;
            let roarLoopEnabled = false;

            const WALK_FREQ = 0.54; // Deliberate heavy theropod stride cadence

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

            function evaluateHeavyLeg(p) {
                // 0.0 -> 0.58: Firm planted stance sweeping backward
                // 0.58 -> 1.0: Heavy lift, knee/ankle bend, and forward step
                const stanceEnd = 0.58;
                let hipX = 0;
                let ankleX = 0;
                let footX = 0;
                let footY = 0;
                let inStance = true;

                if (p < stanceEnd) {
                    const t = p / stanceEnd;
                    const s = Math.cos(t * Math.PI); // +1 -> -1
                    hipX = s * 0.30;
                    ankleX = -s * 0.14;
                    footX = -hipX * 0.45;
                    footY = 0;
                    inStance = true;
                } else {
                    const t = (p - stanceEnd) / (1 - stanceEnd);
                    const s = -Math.cos(t * Math.PI); // -1 -> +1
                    const lift = Math.sin(t * Math.PI);
                    hipX = s * 0.30;
                    ankleX = -s * 0.14 + 0.36 * lift;
                    footX = -hipX * 0.45 - 0.18 * lift;
                    footY = 0.16 * lift;
                    inStance = false;
                }
                return { hipX, ankleX, footX, footY, inStance };
            }

            function triggerFootImpact(legInfo) {
                const worldFootPos = new THREE.Vector3(legInfo.footX, 0.02, legInfo.footZ);
                rig.rootGroup.localToWorld(worldFootPos);
                effects.spawnDustBurst(worldFootPos, 9, 0.95, 0.7);
                cameraSystem.addShake(0.055, 0.22);
            }

            function update(dt) {
                elapsed += dt;

                // Subtle idle breathing & alert sway
                const breathWave = Math.sin(elapsed * 1.35);
                let targetBodyY = breathWave * 0.012;
                let targetBodyX = 0;
                let targetBodyPitch = 0;
                let targetBodyRoll = 0;

                let targetTorsoScaleX = 1 + breathWave * 0.012;
                let targetTorsoScaleY = 1 + breathWave * 0.022;
                let targetTorsoScaleZ = 1 + breathWave * 0.010;

                let targetNeckX = breathWave * 0.018;
                let targetNeckY = Math.sin(elapsed * 0.35) * 0.04;
                let targetHeadX = -breathWave * 0.015;
                let targetHeadY = rig.restHeadYaw + Math.sin(elapsed * 0.42) * 0.06;
                let targetJawRad = rig.defaultJawRad + Math.max(0, breathWave) * 0.015;

                let targetTailY = Math.sin(elapsed * 0.95) * 0.08;
                let targetTailX = 0;

                let leftPose = { hipX: 0, ankleX: 0, footX: 0, footY: 0 };
                let rightPose = { hipX: 0, ankleX: 0, footX: 0, footY: 0 };
                let armSwing = breathWave * 0.03;

                // Smoothly blend walking weight (stops smoothly when switching to roar or idle)
                const desiredWalk = mode === 'walk' ? 1 : 0;
                walkWeight = damp(walkWeight, desiredWalk, 4.2, dt);

                if (walkWeight > 0.004) {
                    walkPhase = (walkPhase + dt * WALK_FREQ * (0.35 + 0.65 * walkWeight)) % 1;

                    const gL = evaluateHeavyLeg(walkPhase);
                    const gR = evaluateHeavyLeg((walkPhase + 0.5) % 1);

                    // Detect exact moment a foot transitions from swing -> firm planted stance
                    if (mode === 'walk' && walkWeight > 0.55) {
                        if (gL.inStance && !prevLeftInStance) {
                            triggerFootImpact(rig.leftLeg);
                        }
                        if (gR.inStance && !prevRightInStance) {
                            triggerFootImpact(rig.rightLeg);
                        }
                    }
                    prevLeftInStance = gL.inStance;
                    prevRightInStance = gR.inStance;

                    leftPose = {
                        hipX: gL.hipX * walkWeight,
                        ankleX: gL.ankleX * walkWeight,
                        footX: gL.footX * walkWeight,
                        footY: gL.footY * walkWeight
                    };
                    rightPose = {
                        hipX: gR.hipX * walkWeight,
                        ankleX: gR.ankleX * walkWeight,
                        footX: gR.footX * walkWeight,
                        footY: gR.footY * walkWeight
                    };

                    // Heavy body bob, lateral weight shift & counter-balancing tail swing
                    const stepWave = Math.sin(walkPhase * Math.PI * 2);
                    const doubleBob = Math.abs(Math.sin(walkPhase * Math.PI));
                    targetBodyY += doubleBob * 0.038 * walkWeight;
                    targetBodyX += stepWave * 0.045 * walkWeight;
                    targetBodyRoll += -stepWave * 0.036 * walkWeight;
                    targetBodyPitch += Math.cos(walkPhase * Math.PI * 2) * 0.022 * walkWeight;

                    targetNeckX += -doubleBob * 0.035 * walkWeight;
                    targetHeadX += doubleBob * 0.025 * walkWeight;
                    targetTailY = -stepWave * 0.16 * walkWeight;
                    armSwing = -stepWave * 0.08 * walkWeight;

                    if (mode === 'walk') {
                        setLabel(walkWeight > 0.8 ? 'Walking' : 'Transitioning');
                    }
                }

                // Cinematic Roar Sequence
                roarWindIntensity = damp(roarWindIntensity, 0, 7.0, dt);
                let targetRoarLightBoost = 0;
                let roarFocusActive = false;

                if (mode === 'roar') {
                    roarTimer += dt;
                    roarFocusActive = true;

                    if (roarTimer < 1.2) {
                        // Phase 1: Preparation — raise head, deep breath chest expansion, body tension
                        const t = smoothstep(0, 1.2, roarTimer);
                        setLabel('Roar — Preparation');
                        targetBodyY = -0.03 * t;
                        targetBodyPitch = -0.05 * t;
                        targetTorsoScaleX = 1 + 0.045 * t;
                        targetTorsoScaleY = 1 + 0.055 * t;
                        targetNeckX = -0.22 * t;
                        targetHeadX = -0.26 * t;
                        targetHeadY = THREE.MathUtils.lerp(rig.restHeadYaw, 0, t);
                        targetJawRad = THREE.MathUtils.degToRad(14 + 5 * t);
                        targetTailX = -0.06 * t;
                        targetTailY = Math.sin(elapsed * 2.5) * 0.06 * t;
                    } else if (roarTimer < 3.85) {
                        // Phase 2 & 3: Powerful Roar + Wind Gust from mouth
                        const roarProgress = (roarTimer - 1.2) / 2.65;
                        const gustEnvelope = smoothstep(0, 0.14, roarProgress) * (1 - smoothstep(0.76, 1.0, roarProgress));
                        const initialSurge = 1 + 0.28 * Math.exp(-Math.pow((roarProgress - 0.18) / 0.12, 2));
                        const roarPulse = 1 + 0.05 * Math.sin(elapsed * 16.0);

                        setLabel('Roaring');
                        roarWindIntensity = Math.min(1.25, gustEnvelope * initialSurge);
                        targetRoarLightBoost = gustEnvelope * 0.55;

                        targetBodyY = -0.02 * gustEnvelope;
                        targetBodyPitch = -0.09 * gustEnvelope;
                        targetTorsoScaleX = 1 + 0.03 * (1 - gustEnvelope * 0.5);
                        targetTorsoScaleY = 1 + 0.04 * (1 - gustEnvelope * 0.5);

                        targetNeckX = -0.32 * gustEnvelope + Math.sin(elapsed * 11.0) * 0.015 * gustEnvelope;
                        targetHeadX = -0.34 * gustEnvelope + Math.cos(elapsed * 12.0) * 0.018 * gustEnvelope;
                        targetHeadY = Math.sin(elapsed * 1.6) * 0.04 * gustEnvelope;

                        // Wide jaw opening around existing hinge (up to ~31 deg)
                        targetJawRad = THREE.MathUtils.degToRad(14 + 17.5 * gustEnvelope * roarPulse);
                        targetTailX = -0.10 * gustEnvelope;
                        targetTailY = Math.sin(elapsed * 3.8) * 0.10 * gustEnvelope;

                        // Brief cinematic roar camera shake
                        cameraSystem.addShake(0.024 * gustEnvelope * initialSurge, 0.12);
                    } else if (roarTimer < 4.75) {
                        // Jaw closing & smooth return
                        const closeT = smoothstep(3.85, 4.75, roarTimer);
                        setLabel('Roar — Closing');
                        roarWindIntensity = 0;
                        targetNeckX = -0.32 * (1 - closeT);
                        targetHeadX = -0.34 * (1 - closeT);
                        targetHeadY = THREE.MathUtils.lerp(0, rig.restHeadYaw, closeT);
                        targetJawRad = THREE.MathUtils.degToRad(31.5 * (1 - closeT) + 14 * closeT);
                    } else if (roarLoopEnabled) {
                        roarTimer = 0;
                        setLabel('Roar — Preparation');
                    } else {
                        mode = 'idle';
                        roarFocusActive = false;
                        setLabel('Idle');
                    }
                } else if (mode === 'idle' && walkWeight <= 0.005) {
                    setLabel('Idle');
                }

                // Apply damped transforms to hierarchical rig
                rig.bodyPivot.position.y = damp(rig.bodyPivot.position.y, targetBodyY, 9, dt);
                rig.bodyPivot.position.x = damp(rig.bodyPivot.position.x, targetBodyX, 9, dt);
                rig.bodyPivot.rotation.x = damp(rig.bodyPivot.rotation.x, targetBodyPitch, 9, dt);
                rig.bodyPivot.rotation.z = damp(rig.bodyPivot.rotation.z, targetBodyRoll, 9, dt);

                rig.torso.scale.x = damp(rig.torso.scale.x, targetTorsoScaleX, 7, dt);
                rig.torso.scale.y = damp(rig.torso.scale.y, targetTorsoScaleY, 7, dt);
                rig.torso.scale.z = damp(rig.torso.scale.z, targetTorsoScaleZ, 7, dt);
                rig.belly.scale.x = damp(rig.belly.scale.x, targetTorsoScaleX, 7, dt);
                rig.belly.scale.y = damp(rig.belly.scale.y, targetTorsoScaleY, 7, dt);

                rig.neckPivot.rotation.x = damp(rig.neckPivot.rotation.x, targetNeckX, 8, dt);
                rig.neckPivot.rotation.y = damp(rig.neckPivot.rotation.y, targetNeckY, 7, dt);
                rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, targetHeadX, 9, dt);
                rig.headPivot.rotation.y = damp(rig.headPivot.rotation.y, targetHeadY, 8, dt);

                rig.jawPivot.rotation.x = damp(rig.jawPivot.rotation.x, targetJawRad, 12, dt);
                if (jawSlider && jawValue && document.activeElement !== jawSlider) {
                    const deg = Math.round(THREE.MathUtils.radToDeg(rig.jawPivot.rotation.x));
                    jawSlider.value = String(deg);
                    jawValue.textContent = `${deg}°`;
                }

                rig.tailPivot.rotation.x = damp(rig.tailPivot.rotation.x, targetTailX, 8, dt);
                rig.tailPivot.rotation.y = damp(rig.tailPivot.rotation.y, targetTailY, 8, dt);

                rig.leftLeg.upperPivot.rotation.x = damp(rig.leftLeg.upperPivot.rotation.x, leftPose.hipX, 12, dt);
                rig.leftLeg.anklePivot.rotation.x = damp(rig.leftLeg.anklePivot.rotation.x, leftPose.ankleX, 12, dt);
                rig.leftLeg.footPivot.rotation.x = damp(rig.leftLeg.footPivot.rotation.x, leftPose.footX, 12, dt);
                rig.leftLeg.footPivot.position.y = damp(rig.leftLeg.footPivot.position.y, leftPose.footY, 14, dt);

                rig.rightLeg.upperPivot.rotation.x = damp(rig.rightLeg.upperPivot.rotation.x, rightPose.hipX, 12, dt);
                rig.rightLeg.anklePivot.rotation.x = damp(rig.rightLeg.anklePivot.rotation.x, rightPose.ankleX, 12, dt);
                rig.rightLeg.footPivot.rotation.x = damp(rig.rightLeg.footPivot.rotation.x, rightPose.footX, 12, dt);
                rig.rightLeg.footPivot.position.y = damp(rig.rightLeg.footPivot.position.y, rightPose.footY, 14, dt);

                rig.leftArm.rotation.x = damp(rig.leftArm.rotation.x, armSwing, 9, dt);
                rig.rightArm.rotation.x = damp(rig.rightArm.rotation.x, -armSwing * 0.8, 9, dt);

                // Dynamic roar lighting & subtle camera framing toward face
                lighting.updateRoarBoost(targetRoarLightBoost, dt);
                cameraSystem.updateRoarFraming(roarFocusActive, dt);
                effects.update(dt, elapsed, roarWindIntensity, rig.jawPivot);
            }

            return {
                update,
                playIdle() {
                    mode = 'idle';
                },
                playWalk() {
                    mode = 'walk';
                },
                stopWalk() {
                    if (mode === 'walk') mode = 'idle';
                },
                playRoar() {
                    mode = 'roar';
                    roarTimer = 0;
                },
                setRoarLoop(value) {
                    roarLoopEnabled = Boolean(value);
                    if (roarLoopEnabled) {
                        mode = 'roar';
                        roarTimer = 0;
                    } else if (mode === 'roar') {
                        mode = 'idle';
                        roarWindIntensity = 0;
                        effects.clearAllBursts();
                    }
                },
                stopRoar() {
                    roarLoopEnabled = false;
                    if (mode === 'roar') {
                        mode = 'idle';
                        roarWindIntensity = 0;
                        effects.clearAllBursts();
                    }
                },
                returnToIdle() {
                    roarLoopEnabled = false;
                    mode = 'idle';
                    roarWindIntensity = 0;
                    effects.clearAllBursts();
                }
            };
        }

        // =========================================================================
        // 8. SCENE, STUDIO LIGHTING, CAMERA PRESETS & CONTROLS
        // =========================================================================

export function createDinosaur(effectParent = null) {
  const built = createTRexModel();
  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'TRexRoarWindAndDust';
  const effects = createRoarWindAndDustSystem(effectsGroup);
  if (effectParent) effectParent.add(effectsGroup);
  const lighting = { updateRoarBoost() {} };
  const cameraSystem = { updateRoarFraming() {}, addShake() {} };
  const animator = createTRexAnimator(built.rig, effects, lighting, cameraSystem, null, null);
  let disposed = false;
  let roarElapsed = 0;
  let finishRoar = null;
  const state = { walking: false, roaring: false, roarLoop: false, jawTarget: built.rig.defaultJawRad, label: 'Idle' };
  return {
    group: built.trex, rig: built.rig, materials: built.materials, effectsGroup, state,
    setWalk(value) {
      if (disposed) return;
      state.walking = Number(value) > 0;
      state.walking ? animator.playWalk() : animator.stopWalk();
    },
    roar() {
      if (disposed) return Promise.resolve();
      if (finishRoar) finishRoar();
      state.roarLoop = false;
      state.roaring = true; roarElapsed = 0; animator.playRoar();
      return new Promise((resolve) => { finishRoar = resolve; });
    },
    setRoarLoop(value) {
      if (disposed) return;
      state.roarLoop = Boolean(value);
      state.roaring = state.roarLoop;
      roarElapsed = 0;
      if (finishRoar) { finishRoar(); finishRoar = null; }
      animator.setRoarLoop(state.roarLoop);
    },
    update(dt) {
      if (disposed) return;
      const safeDt = Math.max(0, Math.min(dt, 0.1));
      animator.update(safeDt);
      state.jawTarget = built.rig.jawPivot.rotation.x;
      if (state.roaring && !state.roarLoop) {
        roarElapsed += safeDt;
        if (roarElapsed >= 5.05) {
          state.roaring = false; finishRoar?.(); finishRoar = null;
        }
      }
    },
    reset() {
      if (disposed) return;
      animator.returnToIdle(); effects.clearAllBursts();
      built.trex.position.set(0, 0, 0); built.trex.rotation.set(0, 0, 0);
      Object.assign(state, { walking: false, roaring: false, roarLoop: false, jawTarget: built.rig.defaultJawRad, label: 'Idle' });
    },
    dispose() {
      if (disposed) return;
      disposed = true; finishRoar?.(); finishRoar = null;
      effects.clearAllBursts();
      effectsGroup.parent?.remove(effectsGroup); disposeGeneratedModel(effectsGroup);
      disposeGeneratedModel(built.trex);
    }
  };
}

export { createTRexModel, createTRexAnimator, createRoarWindAndDustSystem };
