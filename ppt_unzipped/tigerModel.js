/**
 * Original Gemini model/animation implementation extracted from the preserved
 * standalone showcase. Application wrapper uses the shared SceneManager loop.
 */
import * as THREE from 'three';
import { disposeGeneratedModel } from './sourceModelUtils.js';

function seededRandom(seed) {
            let s = seed % 2147483647;
            if (s <= 0) s += 2147483646;
            return () => {
                s = (s * 16807) % 2147483647;
                return (s - 1) / 2147483646;
            };
        }

        function drawIrregularStripe(ctx, x, yStart, yEnd, widthBase, rand, curveAmt = 14) {
            ctx.beginPath();
            const steps = 12;
            const leftPts = [];
            const rightPts = [];
            const midPhase = rand() * Math.PI * 2;
            const drift = (rand() - 0.5) * curveAmt;

            for (let i = 0; i <= steps; i++) {
                const t = i / steps;
                const y = yStart + (yEnd - yStart) * t;
                // Taper naturally at top and bottom, bulge slightly in middle
                const profile = Math.sin(t * Math.PI);
                const w = widthBase * (0.2 + 0.8 * profile) * (0.75 + rand() * 0.45);
                const cx = x + Math.sin(t * Math.PI * 1.4 + midPhase) * drift;
                leftPts.push([cx - w * 0.5, y]);
                rightPts.push([cx + w * 0.5, y]);
            }

            ctx.moveTo(leftPts[0][0], leftPts[0][1]);
            for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
            for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i][0], rightPts[i][1]);
            ctx.closePath();
            ctx.fill();
        }

        function createTorsoStripeTexture() {
            const w = 1024;
            const h = 512;
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            const rand = seededRandom(42);

            // Base rich warm Bengal orange gradient (slightly darker along spine)
            const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
            bgGrad.addColorStop(0.0, '#c85a14');   // Spine top (U/V wrap)
            bgGrad.addColorStop(0.22, '#d96b1f');  // Upper flank
            bgGrad.addColorStop(0.45, '#f2eadc');  // Cream belly underside
            bgGrad.addColorStop(0.55, '#f2eadc');  // Cream belly underside
            bgGrad.addColorStop(0.78, '#d96b1f');  // Lower flank
            bgGrad.addColorStop(1.0, '#c85a14');   // Spine top wrap
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, w, h);

            // Irregular vertical-ish stripes around torso circumference
            ctx.fillStyle = '#141210';
            const numBands = 24;
            for (let i = 0; i < numBands; i++) {
                const bx = ((i + 0.5) / numBands) * w + (rand() - 0.5) * 18;
                const thick = 10 + rand() * 14;

                // Left side stripe (from spine down to flank)
                const lenTop = 120 + rand() * 95;
                drawIrregularStripe(ctx, bx, 0, lenTop, thick, rand, 24);

                // Right side stripe (mirrored feel with organic offset)
                const lenBot = 120 + rand() * 95;
                drawIrregularStripe(ctx, bx + (rand() - 0.5) * 12, h - lenBot, h, thick, rand, 24);

                // Occasional forked secondary stripe
                if (rand() > 0.45) {
                    const fOff = (rand() > 0.5 ? 1 : -1) * (10 + rand() * 12);
                    drawIrregularStripe(ctx, bx + fOff, 18 + rand() * 35, 95 + rand() * 80, thick * 0.55, rand, 18);
                    drawIrregularStripe(ctx, bx + fOff, h - (95 + rand() * 80), h - (18 + rand() * 35), thick * 0.55, rand, 18);
                }
            }

            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            return tex;
        }

        function createLegStripeTexture() {
            const w = 512;
            const h = 512;
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            const rand = seededRandom(108);

            const bg = ctx.createLinearGradient(0, 0, w, 0);
            bg.addColorStop(0.0, '#d96b1f');
            bg.addColorStop(0.42, '#d96b1f');
            bg.addColorStop(0.55, '#eadecb'); // Subtle cream inner leg
            bg.addColorStop(0.7, '#d96b1f');
            bg.addColorStop(1.0, '#d96b1f');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, w, h);

            ctx.fillStyle = '#141210';
            for (let i = 0; i < 9; i++) {
                const y = (i / 9) * h + (rand() - 0.5) * 18;
                const bandH = 14 + rand() * 18;
                ctx.beginPath();
                const segs = 10;
                for (let s = 0; s <= segs; s++) {
                    const x = (s / segs) * w;
                    const wave = Math.sin(s * 1.1 + i) * 10;
                    if (s === 0) ctx.moveTo(x, y + wave);
                    else ctx.lineTo(x, y + wave);
                }
                for (let s = segs; s >= 0; s--) {
                    const x = (s / segs) * w;
                    const wave = Math.sin(s * 1.1 + i) * 10;
                    const taper = 0.55 + 0.45 * Math.sin((s / segs) * Math.PI);
                    ctx.lineTo(x, y + wave + bandH * taper);
                }
                ctx.closePath();
                ctx.fill();
            }

            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            return tex;
        }

        function createTailStripeTexture() {
            const w = 256;
            const h = 512;
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');

            // Base orange
            ctx.fillStyle = '#d96b1f';
            ctx.fillRect(0, 0, w, h);

            // Alternating crisp dark bands along tail length
            ctx.fillStyle = '#141210';
            const bands = [
                [0.06, 0.045], [0.16, 0.055], [0.27, 0.055], [0.39, 0.06],
                [0.51, 0.065], [0.63, 0.07], [0.76, 0.075]
            ];
            for (const [start, size] of bands) {
                ctx.fillRect(0, start * h, w, size * h);
            }
            // Solid charcoal-black tail tip
            ctx.fillRect(0, 0.87 * h, w, 0.14 * h);

            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            return tex;
        }

        function createMaterials() {
            const base = { flatShading: true, side: THREE.DoubleSide };
            const torsoTex = createTorsoStripeTexture();
            const legTex = createLegStripeTexture();
            const tailTex = createTailStripeTexture();

            return {
                torso: new THREE.MeshStandardMaterial({
                    ...base,
                    map: torsoTex,
                    roughness: 0.86,
                    metalness: 0.02
                }),
                leg: new THREE.MeshStandardMaterial({
                    ...base,
                    map: legTex,
                    roughness: 0.86,
                    metalness: 0.02
                }),
                tail: new THREE.MeshStandardMaterial({
                    ...base,
                    map: tailTex,
                    roughness: 0.85,
                    metalness: 0.02
                }),
                orange: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0xd96b1f,
                    roughness: 0.85,
                    metalness: 0.02
                }),
                darkStripe: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0x141210,
                    roughness: 0.9,
                    metalness: 0.02
                }),
                cream: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0xf2eadc,
                    roughness: 0.9,
                    metalness: 0.0
                }),
                nose: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0x7a3b36, // Dark pinkish-brown feline nose
                    roughness: 0.52,
                    metalness: 0.05
                }),
                eyeAmber: new THREE.MeshStandardMaterial({
                    flatShading: false,
                    color: 0xe8a317, // Golden-amber iris
                    roughness: 0.18,
                    metalness: 0.12
                }),
                pupil: new THREE.MeshStandardMaterial({
                    flatShading: false,
                    color: 0x0b0a09,
                    roughness: 0.08,
                    metalness: 0.15
                }),
                claw: new THREE.MeshStandardMaterial({
                    ...base,
                    color: 0x26211c,
                    roughness: 0.6,
                    metalness: 0.08
                })
            };
        }

        // =========================================================================
        // 2. GEOMETRY HELPERS (Lofted Hulls & Connected Tapered Segments)
        // =========================================================================
        function createLoftedGeometry(rings, radialSegments = 10, closeCaps = true) {
            const positions = [];
            const uvs = [];
            const indices = [];

            for (let i = 0; i < rings.length; i++) {
                const r = rings[i];
                const [cx, cy, cz] = r.center;
                const u = i / Math.max(1, rings.length - 1);

                for (let j = 0; j <= radialSegments; j++) {
                    const v = j / radialSegments;
                    const theta = v * Math.PI * 2;
                    let x = Math.sin(theta) * r.rx;
                    let y = Math.cos(theta) * r.ry; // 0 rad = top (+Y), PI = bottom (-Y)

                    if (r.flatTop && y > 0) y *= r.flatTop;
                    if (r.flatBottom && y < 0) y *= r.flatBottom;

                    let yRot = y;
                    let zRot = 0;
                    if (r.rotX) {
                        yRot = y * Math.cos(r.rotX);
                        zRot = y * Math.sin(r.rotX);
                    }

                    positions.push(cx + x, cy + yRot, cz + zRot);
                    uvs.push(u, v);
                }
            }

            const stride = radialSegments + 1;
            for (let i = 0; i < rings.length - 1; i++) {
                for (let j = 0; j < radialSegments; j++) {
                    const a = i * stride + j;
                    const b = a + 1;
                    const c = (i + 1) * stride + j;
                    const d = c + 1;
                    // Outward-facing counter-clockwise winding order
                    indices.push(a, c, b);
                    indices.push(b, c, d);
                }
            }

            if (closeCaps) {
                const first = rings[0];
                const sIdx = positions.length / 3;
                positions.push(first.center[0], first.center[1], first.center[2]);
                uvs.push(0, 0.5);
                for (let j = 0; j < radialSegments; j++) {
                    indices.push(sIdx, j, j + 1);
                }

                const last = rings[rings.length - 1];
                const eIdx = positions.length / 3;
                positions.push(last.center[0], last.center[1], last.center[2]);
                uvs.push(1, 0.5);
                const lastBase = (rings.length - 1) * stride;
                for (let j = 0; j < radialSegments; j++) {
                    indices.push(eIdx, lastBase + j + 1, lastBase + j);
                }
            }

            const geom = new THREE.BufferGeometry();
            geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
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

        // =========================================================================
        // 3. HIGH-PRIORITY TIGER HEAD, FACE, EARS, MUZZLE & STRIPES
        // =========================================================================
        function createTigerEar(side, mats) {
            const ear = new THREE.Group();

            // Rounded triangular tiger ear (NOT pointed like a deer/wolf)
            const outerGeom = new THREE.CylinderGeometry(0.052, 0.088, 0.14, 6);
            outerGeom.scale(1.0, 1.0, 0.48);
            const outer = new THREE.Mesh(outerGeom, mats.orange);
            outer.position.set(0, 0.05, 0);
            outer.castShadow = true;
            ear.add(outer);

            // Dark back edge & rounded rim
            const backGeom = new THREE.CylinderGeometry(0.048, 0.080, 0.132, 6);
            backGeom.scale(1.02, 1.02, 0.25);
            const back = new THREE.Mesh(backGeom, mats.darkStripe);
            back.position.set(0, 0.052, -0.024);
            ear.add(back);

            // Classic white ocelli spot on the back of tiger ears
            const spot = new THREE.Mesh(
                new THREE.IcosahedronGeometry(0.026, 0),
                mats.cream
            );
            spot.scale.set(1.0, 1.0, 0.35);
            spot.position.set(0, 0.058, -0.041);
            ear.add(spot);

            // Dark inner ear cavity
            const innerGeom = new THREE.CylinderGeometry(0.036, 0.062, 0.105, 5);
            innerGeom.scale(0.95, 1.0, 0.22);
            const inner = new THREE.Mesh(innerGeom, mats.darkStripe);
            inner.position.set(0, 0.045, 0.022);
            ear.add(inner);

            ear.position.set(side * 0.175, 0.155, -0.045);
            ear.rotation.z = -side * 0.48;
            ear.rotation.x = 0.22;
            ear.rotation.y = side * 0.25;
            return ear;
        }

        function createTigerHead(mats) {
            const head = new THREE.Group();

            // Broad, powerful feline cranium
            const craniumGeom = new THREE.IcosahedronGeometry(0.245, 1);
            craniumGeom.scale(1.12, 0.94, 1.08);
            const cranium = new THREE.Mesh(craniumGeom, mats.orange);
            cranium.position.set(0, 0.03, -0.01);
            cranium.castShadow = true;
            cranium.receiveShadow = true;
            head.add(cranium);

            // Broad cheek ruffs (cream/white iconic tiger cheek tufts)
            for (const s of [-1, 1]) {
                const ruffGeom = new THREE.ConeGeometry(0.115, 0.19, 5);
                ruffGeom.scale(0.75, 1.0, 0.55);
                const ruff = new THREE.Mesh(ruffGeom, mats.cream);
                ruff.position.set(s * 0.215, -0.045, 0.025);
                ruff.rotation.z = -s * 1.38;
                ruff.rotation.y = -s * 0.35;
                ruff.castShadow = true;
                head.add(ruff);

                // Cheekbone muscle pad
                const cheek = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), mats.orange);
                cheek.scale.set(0.9, 0.8, 0.95);
                cheek.position.set(s * 0.155, -0.02, 0.075);
                head.add(cheek);
            }

            // Nose bridge (distinct broad feline slope)
            const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.19), mats.orange);
            bridge.position.set(0, 0.03, 0.185);
            bridge.rotation.x = 0.28;
            bridge.castShadow = true;
            head.add(bridge);

            // Two prominent pale cream muzzle pads
            for (const s of [-1, 1]) {
                const pad = new THREE.Mesh(new THREE.IcosahedronGeometry(0.068, 0), mats.cream);
                pad.scale.set(1.05, 0.92, 1.15);
                pad.position.set(s * 0.056, -0.048, 0.235);
                pad.castShadow = true;
                head.add(pad);

                // Subtle dark whisker spots
                for (let row = 0; row < 2; row++) {
                    for (let col = 0; col < 3; col++) {
                        const dot = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.009, 0.009), mats.darkStripe);
                        dot.position.set(
                            s * (0.046 + col * 0.022),
                            -0.038 - row * 0.020,
                            0.295 - col * 0.014
                        );
                        head.add(dot);
                    }
                }

                // Subtle thin whiskers
                for (let w = 0; w < 3; w++) {
                    const whiskerGeom = new THREE.CylinderGeometry(0.0018, 0.0012, 0.14, 3);
                    const whisker = new THREE.Mesh(whiskerGeom, mats.cream);
                    whisker.position.set(s * 0.135, -0.045 - w * 0.014, 0.255);
                    whisker.rotation.z = s * (1.42 + w * 0.08);
                    whisker.rotation.y = -s * 0.25;
                    head.add(whisker);
                }
            }

            // Broad dark pinkish-brown triangular feline nose
            const nose = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.048, 4), mats.nose);
            nose.scale.set(1.18, 1.0, 0.78);
            nose.position.set(0, -0.004, 0.288);
            nose.rotation.x = Math.PI * 0.56;
            nose.rotation.y = Math.PI * 0.25;
            nose.castShadow = true;
            head.add(nose);

            // Articulated lower jaw pivot & dark mouth line for chewing animation
            const jawPivot = new THREE.Group();
            jawPivot.position.set(0, -0.075, 0.11);

            const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.068, 0.165), mats.cream);
            jaw.position.set(0, -0.030, 0.075);
            jaw.rotation.x = 0.12;
            jaw.castShadow = true;
            jawPivot.add(jaw);

            const mouthLine = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.014, 0.04), mats.darkStripe);
            mouthLine.position.set(0, -0.009, 0.158);
            jawPivot.add(mouthLine);
            head.add(jawPivot);

            // Eyes: Golden-amber iris, vertical dark pupil, dark feline eyeliner, brow ridge, eyelids
            const eyelids = [];
            for (const s of [-1, 1]) {
                // Dark surround (eyeliner frame)
                const frame = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.048, 0.036), mats.darkStripe);
                frame.position.set(s * 0.102, 0.072, 0.195);
                frame.rotation.y = s * 0.32;
                frame.rotation.z = -s * 0.14;
                head.add(frame);

                // Golden-amber eye
                const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), mats.eyeAmber);
                eye.scale.set(1.05, 0.88, 0.7);
                eye.position.set(s * 0.102, 0.072, 0.208);
                head.add(eye);

                // Dark pupil
                const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), mats.pupil);
                pupil.scale.set(0.75, 1.15, 0.6);
                pupil.position.set(s * 0.104, 0.072, 0.222);
                head.add(pupil);

                // Subtle eyelid mesh for blinking (scaled Y near 0 when open)
                const eyelid = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.042, 0.028), mats.orange);
                eyelid.position.set(s * 0.102, 0.088, 0.214);
                eyelid.rotation.y = s * 0.32;
                eyelid.rotation.z = -s * 0.14;
                eyelid.scale.y = 0.01;
                head.add(eyelid);
                eyelids.push(eyelid);

                // Subtle cream patch under eye
                const eyeSpot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 0.03), mats.cream);
                eyeSpot.position.set(s * 0.102, 0.038, 0.205);
                eyeSpot.rotation.y = s * 0.32;
                head.add(eyeSpot);

                // Brow ridge
                const brow = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.028, 0.085), mats.orange);
                brow.position.set(s * 0.105, 0.112, 0.165);
                brow.rotation.z = -s * 0.18;
                brow.rotation.y = s * 0.28;
                head.add(brow);
            }

            // Distinctive facial stripes (forehead "M"/Wang mark, cheeks, above eyes)
            // Rounded Tiger Ears (exposed for subtle independent twitches)
            const leftEarPivot = createTigerEar(-1, mats);
            const rightEarPivot = createTigerEar(1, mats);
            head.add(leftEarPivot);
            head.add(rightEarPivot);

            return {
                head,
                jawPivot,
                leftEarPivot,
                rightEarPivot,
                restLeftEarRot: leftEarPivot.rotation.clone(),
                restRightEarRot: rightEarPivot.rotation.clone(),
                eyelids
            };
        }

        // =========================================================================
        // 4. MUSCULAR TORSO, NECK & LONG BANDED TAIL
        // =========================================================================
        function createTorso(mats) {
            const torsoGroup = new THREE.Group();

            // Powerful elongated feline torso (broad chest, strong back, natural abdominal tuck)
            const torsoRings = [
                { center: [0, 0.92, -0.92], rx: 0.14, ry: 0.16 }, // Rump
                { center: [0, 0.96, -0.68], rx: 0.26, ry: 0.27, flatTop: 0.92 }, // Haunches
                { center: [0, 0.94, -0.32], rx: 0.22, ry: 0.24, flatTop: 0.92 }, // Abdominal tuck
                { center: [0, 0.96, 0.08],  rx: 0.26, ry: 0.29, flatTop: 0.92 }, // Ribcage
                { center: [0, 1.00, 0.48],  rx: 0.30, ry: 0.33, flatTop: 0.94 }, // Broad chest & shoulders
                { center: [0, 1.00, 0.78],  rx: 0.22, ry: 0.25 }  // Chest front
            ];
            const torsoMesh = new THREE.Mesh(createLoftedGeometry(torsoRings, 12, true), mats.torso);
            torsoMesh.castShadow = true;
            torsoMesh.receiveShadow = true;
            torsoGroup.add(torsoMesh);

            return { torsoGroup, torsoMesh };
        }

        function createNeck(mats) {
            const neckPivot = new THREE.Group();
            const base = new THREE.Vector3(0, 1.02, 0.62);
            neckPivot.position.copy(base);

            const local = new THREE.Group();
            local.position.copy(base).negate();

            // Muscular neck connecting torso naturally to broad tiger head
            const neckRings = [
                { center: [0, 1.02, 0.62], rx: 0.23, ry: 0.24, rotX: 0.35 },
                { center: [0, 1.12, 0.80], rx: 0.20, ry: 0.21, rotX: 0.28 },
                { center: [0, 1.21, 0.98], rx: 0.18, ry: 0.19, rotX: 0.22 }
            ];
            const neckMesh = new THREE.Mesh(createLoftedGeometry(neckRings, 10, true), mats.torso);
            neckMesh.castShadow = true;
            neckMesh.receiveShadow = true;
            local.add(neckMesh);

            // Cream throat/chest bib
            const bib = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), mats.cream);
            bib.scale.set(0.95, 1.35, 0.55);
            bib.position.set(0, 0.93, 0.79);
            bib.rotation.x = 0.32;
            local.add(bib);

            neckPivot.add(local);
            return neckPivot;
        }

        function createTail(mats) {
            // Hierarchical tail pivot anchored at rump so it sways organically
            const tailPivot = new THREE.Group();
            const base = new THREE.Vector3(0.0, 0.99, -0.88);
            tailPivot.position.copy(base);

            const local = new THREE.Group();
            local.position.copy(base).negate();

            // Long, flexible curved tail with alternating dark/orange bands and dark tip
            const curve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(0.0, 0.99, -0.88),
                new THREE.Vector3(0.02, 0.82, -1.18),
                new THREE.Vector3(0.08, 0.56, -1.38),
                new THREE.Vector3(0.16, 0.42, -1.56),
                new THREE.Vector3(0.24, 0.46, -1.72)
            ]);
            const tailGeom = new THREE.TubeGeometry(curve, 18, 0.048, 7, false);
            const tailMesh = new THREE.Mesh(tailGeom, mats.tail);
            tailMesh.castShadow = true;
            tailMesh.receiveShadow = true;

            // Swap tube UVs so stripes band cleanly along length instead of spiraling
            const uvAttr = tailGeom.attributes.uv;
            for (let i = 0; i < uvAttr.count; i++) {
                const u = uvAttr.getX(i);
                const v = uvAttr.getY(i);
                uvAttr.setXY(i, v, u);
            }
            uvAttr.needsUpdate = true;

            // Rounded solid dark tail tip cap
            const tipCap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.046, 0), mats.darkStripe);
            tipCap.position.set(0.24, 0.46, -1.72);
            tipCap.castShadow = true;

            local.add(tailMesh);
            local.add(tipCap);
            tailPivot.add(local);
            return tailPivot;
        }

        // =========================================================================
        // 5. FOUR STRONG FELINE LEGS & BROAD SEPARATED-TOE PAWS (Grounded at y = 0)
        // =========================================================================
        function createFelinePaw(x, z, mats) {
            const paw = new THREE.Group();
            paw.position.set(x, 0, z);

            // Broad rounded main pad block sitting flat on y = 0
            const pad = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.068, 0.14), mats.orange);
            pad.position.set(0, 0.034, 0.01);
            pad.castShadow = true;
            pad.receiveShadow = true;
            paw.add(pad);

            // Four clearly separated rounded toes + subtle dark claws
            const toeOffsets = [-0.048, -0.016, 0.016, 0.048];
            const toeZOffsets = [0.065, 0.082, 0.082, 0.065];
            for (let i = 0; i < 4; i++) {
                const toe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.028, 0), mats.cream);
                toe.scale.set(0.82, 0.78, 1.15);
                toe.position.set(toeOffsets[i], 0.024, toeZOffsets[i]);
                toe.castShadow = true;
                paw.add(toe);

                const claw = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.026, 4), mats.claw);
                claw.position.set(toeOffsets[i], 0.014, toeZOffsets[i] + 0.03);
                claw.rotation.x = Math.PI * 0.62;
                paw.add(claw);
            }
            return paw;
        }

        function createFrontLeg(side, mats) {
            const x = side * 0.21;

            const shoulder = new THREE.Vector3(x, 0.96, 0.48);
            const elbow    = new THREE.Vector3(x, 0.62, 0.40);
            const wrist    = new THREE.Vector3(x, 0.18, 0.46);
            const pawTop   = new THREE.Vector3(x, 0.068, 0.49);

            const shoulderPivot = new THREE.Group();
            shoulderPivot.position.copy(shoulder);

            const upperLocal = new THREE.Group();
            upperLocal.position.copy(shoulder).negate();

            const shCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.145, 0), mats.leg);
            shCap.scale.set(0.85, 1.18, 1.05);
            shCap.position.set(x, 0.92, 0.48);
            shCap.castShadow = true;
            upperLocal.add(shCap);

            upperLocal.add(createSegmentBetween(shoulder, elbow, 0.125, 0.095, 8, mats.leg));
            upperLocal.add(createSegmentBetween(elbow, wrist, 0.092, 0.068, 8, mats.leg));
            shoulderPivot.add(upperLocal);

            const kneePivot = new THREE.Group();
            kneePivot.position.copy(wrist).sub(shoulder);

            const lowerLocal = new THREE.Group();
            lowerLocal.position.copy(wrist).negate();
            lowerLocal.add(createSegmentBetween(wrist, pawTop, 0.066, 0.062, 7, mats.orange));
            kneePivot.add(lowerLocal);

            const pawPivot = new THREE.Group();
            pawPivot.position.copy(pawTop).sub(wrist);
            const pawLocal = new THREE.Group();
            pawLocal.position.copy(pawTop).negate();
            pawLocal.add(createFelinePaw(x, 0.49, mats));
            pawPivot.add(pawLocal);

            kneePivot.add(pawPivot);
            shoulderPivot.add(kneePivot);

            return { upperPivot: shoulderPivot, kneePivot, pawPivot, isFront: true };
        }

        function createHindLeg(side, mats) {
            const x = side * 0.215;

            const hip    = new THREE.Vector3(x, 0.95, -0.58);
            const stifle = new THREE.Vector3(x, 0.66, -0.48);
            const hock   = new THREE.Vector3(x, 0.36, -0.70);
            const pawTop = new THREE.Vector3(x, 0.068, -0.60);

            const hipPivot = new THREE.Group();
            hipPivot.position.copy(hip);

            const upperLocal = new THREE.Group();
            upperLocal.position.copy(hip).negate();

            const thigh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.165, 0), mats.leg);
            thigh.scale.set(0.82, 1.24, 1.12);
            thigh.position.set(x, 0.89, -0.58);
            thigh.castShadow = true;
            upperLocal.add(thigh);

            upperLocal.add(createSegmentBetween(hip, stifle, 0.135, 0.098, 8, mats.leg));
            upperLocal.add(createSegmentBetween(stifle, hock, 0.092, 0.068, 8, mats.leg));
            hipPivot.add(upperLocal);

            const hockPivot = new THREE.Group();
            hockPivot.position.copy(hock).sub(hip);

            const lowerLocal = new THREE.Group();
            lowerLocal.position.copy(hock).negate();
            lowerLocal.add(createSegmentBetween(hock, pawTop, 0.066, 0.062, 7, mats.orange));
            hockPivot.add(lowerLocal);

            const pawPivot = new THREE.Group();
            pawPivot.position.copy(pawTop).sub(hock);
            const pawLocal = new THREE.Group();
            pawLocal.position.copy(pawTop).negate();
            pawLocal.add(createFelinePaw(x, -0.60, mats));
            pawPivot.add(pawLocal);

            hockPivot.add(pawPivot);
            hipPivot.add(hockPivot);

            return { upperPivot: hipPivot, kneePivot: hockPivot, pawPivot, isFront: false };
        }

        // =========================================================================
        // 6. ASSEMBLE COMPLETE BENGAL TIGER RIG
        // =========================================================================
        function createTigerModel() {
            const mats = createMaterials();
            const rootGroup = new THREE.Group();
            const bodyPivot = new THREE.Group();
            rootGroup.add(bodyPivot);

            const { torsoGroup, torsoMesh } = createTorso(mats);
            bodyPivot.add(torsoGroup);

            const tailPivot = createTail(mats);
            bodyPivot.add(tailPivot);

            const neckPivot = createNeck(mats);
            bodyPivot.add(neckPivot);

            // Head pivot attached to top of neck (offset relative to neckPivot at [0, 1.02, 0.62])
            const headPivot = new THREE.Group();
            headPivot.position.set(0, 1.23 - 1.02, 1.07 - 0.62);
            const restHeadRotX = THREE.MathUtils.degToRad(4);
            const restHeadRotY = THREE.MathUtils.degToRad(14);
            headPivot.rotation.set(restHeadRotX, restHeadRotY, 0);

            const headParts = createTigerHead(mats);
            headPivot.add(headParts.head);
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
                tiger: rootGroup,
                materials: mats,
                rig: {
                    rootGroup,
                    bodyPivot,
                    torsoMesh,
                    neckPivot,
                    headPivot,
                    jawPivot: headParts.jawPivot,
                    leftEarPivot: headParts.leftEarPivot,
                    rightEarPivot: headParts.rightEarPivot,
                    restLeftEarRot: headParts.restLeftEarRot,
                    restRightEarRot: headParts.restRightEarRot,
                    eyelids: headParts.eyelids,
                    restHeadRotX,
                    restHeadRotY,
                    tailPivot,
                    legs: { frontLeft, frontRight, hindLeft, hindRight }
                }
            };
        }

        // =========================================================================
        // 7. PROCEDURAL ANIMATION CONTROLLER
        // Idle, 4-Beat Walk, and Full Hunting Sequence (Prep -> Jump -> Land -> Feed -> Idle)
        // =========================================================================
        function createTigerAnimator(rig, onStateChange) {
            let mode = 'idle'; // 'idle' | 'walk' | 'hunt' | 'feed'
            let currentLabel = 'Idle';

            let elapsed = 0;
            let walkPhase = 0;
            let walkWeight = 0;
            let walkInPlace = true;

            // Hunting sequence timeline (seconds)
            let huntTimer = 0;
            let huntStartZ = 0;
            let huntJumpDistance = 2.0;
            let feedTimer = 0;

            // Subtle micro-motion timers
            let earTwitchTimer = 2.4;
            let earTwitchActive = 0;
            let earTwitchSide = 1;
            let blinkTimer = 3.2;
            let blinkActive = 0;

            const WALK_FREQ = 0.72;
            const STRIDE_SPEED = 1.05;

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

            function evaluateLegGait(p, isFront) {
                const stanceEnd = 0.62;
                let upperRot = 0;
                let kneeRot = 0;
                let pawRot = 0;

                if (p < stanceEnd) {
                    const t = p / stanceEnd;
                    const s = Math.cos(t * Math.PI);
                    upperRot = s * (isFront ? 0.24 : 0.22);
                    kneeRot = isFront ? 0.04 * (1 - Math.sin(t * Math.PI)) : -0.04 * Math.sin(t * Math.PI);
                    pawRot = -upperRot * 0.25;
                } else {
                    const t = (p - stanceEnd) / (1 - stanceEnd);
                    const s = -Math.cos(t * Math.PI);
                    upperRot = s * (isFront ? 0.24 : 0.22);
                    const lift = Math.sin(t * Math.PI);
                    if (isFront) {
                        kneeRot = -0.45 * lift;
                        pawRot = 0.22 * lift;
                    } else {
                        kneeRot = 0.38 * lift;
                        pawRot = -0.22 * lift;
                    }
                }
                return { upperRot, kneeRot, pawRot };
            }

            function update(dt) {
                elapsed += dt;

                // --- Micro-motions (ear twitch & blinking) ---
                earTwitchTimer -= dt;
                if (earTwitchTimer <= 0) {
                    earTwitchActive = 0.32;
                    earTwitchSide = Math.random() > 0.5 ? 1 : -1;
                    earTwitchTimer = 2.5 + Math.random() * 4.0;
                }
                if (earTwitchActive > 0) earTwitchActive = Math.max(0, earTwitchActive - dt);
                const earTwitch = earTwitchActive > 0 ? Math.sin((earTwitchActive / 0.32) * Math.PI) * 0.14 : 0;

                blinkTimer -= dt;
                if (blinkTimer <= 0) {
                    blinkActive = 0.18;
                    blinkTimer = 3.0 + Math.random() * 3.8;
                }
                if (blinkActive > 0) blinkActive = Math.max(0, blinkActive - dt);
                const blinkAmt = blinkActive > 0 ? Math.sin((blinkActive / 0.18) * Math.PI) : 0;
                for (let i = 0; i < rig.eyelids.length; i++) {
                    rig.eyelids[i].scale.y = Math.max(0.01, blinkAmt);
                }

                // Target pose accumulators
                let targetBodyY = Math.sin(elapsed * 1.45) * 0.008;
                let targetBodyX = 0;
                let targetBodyPitch = 0;
                let targetBodyRoll = 0;
                let targetTorsoScaleY = 1 + Math.sin(elapsed * 1.45) * 0.018;
                let targetTorsoScaleX = 1 + Math.sin(elapsed * 1.45) * 0.012;

                let targetNeckX = 0;
                let targetNeckY = Math.sin(elapsed * 0.38) * 0.06;
                let targetHeadX = rig.restHeadRotX + Math.sin(elapsed * 0.9) * 0.02;
                let targetHeadY = rig.restHeadRotY + Math.sin(elapsed * 0.45) * 0.09;
                let targetJawX = 0;

                let targetTailY = Math.sin(elapsed * 1.15) * 0.14;
                let targetTailX = 0;

                let legFL = { u: 0, k: 0, p: 0 };
                let legFR = { u: 0, k: 0, p: 0 };
                let legHL = { u: 0, k: 0, p: 0 };
                let legHR = { u: 0, k: 0, p: 0 };

                // Smoothly blend walkWeight
                const desiredWalk = mode === 'walk' ? 1 : 0;
                walkWeight = damp(walkWeight, desiredWalk, 4.0, dt);

                if (mode === 'walk' || walkWeight > 0.01) {
                    walkPhase = (walkPhase + dt * WALK_FREQ * (0.4 + 0.6 * walkWeight)) % 1;
                    if (!walkInPlace && mode === 'walk') {
                        rig.rootGroup.position.z += dt * STRIDE_SPEED * walkWeight;
                        if (rig.rootGroup.position.z > 2.8) rig.rootGroup.position.z = -2.8;
                    }

                    const gHL = evaluateLegGait((walkPhase + 0.0) % 1, false);
                    const gFL = evaluateLegGait((walkPhase + 0.25) % 1, true);
                    const gHR = evaluateLegGait((walkPhase + 0.50) % 1, false);
                    const gFR = evaluateLegGait((walkPhase + 0.75) % 1, true);

                    legHL = { u: gHL.upperRot * walkWeight, k: gHL.kneeRot * walkWeight, p: gHL.pawRot * walkWeight };
                    legFL = { u: gFL.upperRot * walkWeight, k: gFL.kneeRot * walkWeight, p: gFL.pawRot * walkWeight };
                    legHR = { u: gHR.upperRot * walkWeight, k: gHR.kneeRot * walkWeight, p: gHR.pawRot * walkWeight };
                    legFR = { u: gFR.upperRot * walkWeight, k: gFR.kneeRot * walkWeight, p: gFR.pawRot * walkWeight };

                    targetBodyY += Math.sin(walkPhase * Math.PI * 4) * 0.022 * walkWeight;
                    targetBodyX += Math.sin(walkPhase * Math.PI * 2) * 0.02 * walkWeight;
                    targetBodyPitch += Math.cos(walkPhase * Math.PI * 4) * 0.018 * walkWeight;
                    targetBodyRoll += Math.sin(walkPhase * Math.PI * 2) * 0.025 * walkWeight;
                    targetNeckX -= Math.sin(walkPhase * Math.PI * 4) * 0.03 * walkWeight;
                    targetTailY = Math.sin(walkPhase * Math.PI * 2) * 0.22 * walkWeight;

                    if (mode === 'walk') setLabel(walkWeight > 0.85 ? 'Walking' : 'Transitioning');
                }

                if (mode === 'idle' && walkWeight <= 0.01) {
                    setLabel('Idle');
                }

                // --- Standalone Feed Mode ---
                if (mode === 'feed') {
                    feedTimer += dt;
                    const fBlend = smoothstep(0, 0.9, feedTimer);
                    targetBodyY = -0.10 * fBlend;
                    targetBodyPitch = 0.08 * fBlend;
                    targetNeckX = 0.78 * fBlend;
                    targetHeadX = 0.18 * fBlend + Math.sin(elapsed * 2.2) * 0.03 * fBlend;
                    targetHeadY = Math.sin(elapsed * 1.1) * 0.08 * fBlend;
                    targetJawX = (0.5 + 0.5 * Math.sin(elapsed * 9.0)) * 0.16 * fBlend;
                    legFL.u = 0.14 * fBlend; legFR.u = 0.14 * fBlend;
                    setLabel('Feeding');
                }

                // --- Full Multi-Phase Hunting Sequence ---
                if (mode === 'hunt') {
                    huntTimer += dt;

                    if (huntTimer < 1.35) {
                        // PHASE 1: Preparation / Coiled Crouch
                        const t = smoothstep(0, 1.1, huntTimer);
                        setLabel('Hunting — Preparation');
                        targetBodyY = -0.22 * t;
                        targetBodyPitch = 0.08 * t;
                        targetNeckX = 0.22 * t;
                        targetHeadX = -0.16 * t;
                        targetHeadY = 0; // Lock forward toward prey
                        targetTailY = Math.sin(elapsed * 6.5) * 0.24 * t;
                        legFL = { u: -0.32 * t, k: 0.42 * t, p: -0.1 * t };
                        legFR = { u: -0.32 * t, k: 0.42 * t, p: -0.1 * t };
                        legHL = { u: 0.36 * t, k: -0.45 * t, p: 0.1 * t };
                        legHR = { u: 0.36 * t, k: -0.45 * t, p: 0.1 * t };
                    } else if (huntTimer < 2.15) {
                        // PHASE 2: Powerful Forward Leap (Parabolic Arc)
                        const p = (huntTimer - 1.35) / 0.80; // 0..1
                        setLabel('Hunting — Jump');
                        rig.rootGroup.position.z = huntStartZ + huntJumpDistance * p;
                        const arcY = 4 * p * (1 - p) * 0.92;
                        targetBodyY = arcY - 0.06;
                        targetBodyPitch = (0.5 - p) * -0.52;
                        targetNeckX = -0.12;
                        targetHeadX = 0.08;
                        targetHeadY = 0;
                        targetTailX = -0.18;
                        targetTailY = Math.sin(elapsed * 8.0) * 0.12;

                        // Front legs reach forward, hind legs extend powerfully backward
                        legFL = { u: -0.78, k: 0.18, p: 0.1 };
                        legFR = { u: -0.74, k: 0.16, p: 0.1 };
                        legHL = { u: 0.72, k: 0.25, p: 0.15 };
                        legHR = { u: 0.68, k: 0.22, p: 0.15 };
                    } else if (huntTimer < 2.95) {
                        // PHASE 3: Landing & Weight Absorption
                        const p = (huntTimer - 2.15) / 0.80;
                        setLabel('Hunting — Landing');
                        rig.rootGroup.position.z = huntStartZ + huntJumpDistance;
                        const dip = Math.sin(p * Math.PI);
                        targetBodyY = -0.18 * dip;
                        targetBodyPitch = 0.12 * dip;
                        targetNeckX = 0.18 * dip;
                        targetHeadY = 0;
                        legFL = { u: -0.22 * dip, k: 0.34 * dip, p: -0.1 * dip };
                        legFR = { u: -0.22 * dip, k: 0.34 * dip, p: -0.1 * dip };
                        legHL = { u: 0.24 * dip, k: -0.28 * dip, p: 0.08 * dip };
                        legHR = { u: 0.24 * dip, k: -0.28 * dip, p: 0.08 * dip };
                    } else if (huntTimer < 5.15) {
                        // PHASE 4: Brief Non-Graphic Feeding
                        const p = huntTimer - 2.95;
                        const fBlend = smoothstep(0, 0.5, p) * (1 - smoothstep(1.75, 2.2, p));
                        setLabel('Hunting — Feeding');
                        targetBodyY = -0.10 * fBlend;
                        targetBodyPitch = 0.09 * fBlend;
                        targetNeckX = 0.80 * fBlend;
                        targetHeadX = 0.18 * fBlend + Math.sin(elapsed * 2.4) * 0.03 * fBlend;
                        targetHeadY = Math.sin(elapsed * 1.2) * 0.08 * fBlend;
                        targetJawX = (0.5 + 0.5 * Math.sin(elapsed * 9.5)) * 0.16 * fBlend;
                        legFL.u = 0.12 * fBlend;
                        legFR.u = 0.12 * fBlend;
                    } else {
                        // PHASE 5: Smooth Return to Idle
                        mode = 'idle';
                        setLabel('Idle');
                    }
                }

                // --- Apply Smoothly Damped Transforms ---
                rig.bodyPivot.position.y = damp(rig.bodyPivot.position.y, targetBodyY, 10, dt);
                rig.bodyPivot.position.x = damp(rig.bodyPivot.position.x, targetBodyX, 10, dt);
                rig.bodyPivot.rotation.x = damp(rig.bodyPivot.rotation.x, targetBodyPitch, 10, dt);
                rig.bodyPivot.rotation.z = damp(rig.bodyPivot.rotation.z, targetBodyRoll, 10, dt);
                rig.torsoMesh.scale.y = damp(rig.torsoMesh.scale.y, targetTorsoScaleY, 8, dt);
                rig.torsoMesh.scale.x = damp(rig.torsoMesh.scale.x, targetTorsoScaleX, 8, dt);

                rig.neckPivot.rotation.x = damp(rig.neckPivot.rotation.x, targetNeckX, 8, dt);
                rig.neckPivot.rotation.y = damp(rig.neckPivot.rotation.y, targetNeckY, 7, dt);
                rig.headPivot.rotation.x = damp(rig.headPivot.rotation.x, targetHeadX, 9, dt);
                rig.headPivot.rotation.y = damp(rig.headPivot.rotation.y, targetHeadY, 7, dt);
                rig.jawPivot.rotation.x = damp(rig.jawPivot.rotation.x, targetJawX, 14, dt);

                rig.tailPivot.rotation.y = damp(rig.tailPivot.rotation.y, targetTailY, 9, dt);
                rig.tailPivot.rotation.x = damp(rig.tailPivot.rotation.x, targetTailX, 9, dt);

                rig.leftEarPivot.rotation.x = rig.restLeftEarRot.x + (earTwitchSide < 0 ? earTwitch : 0);
                rig.rightEarPivot.rotation.x = rig.restRightEarRot.x + (earTwitchSide > 0 ? earTwitch : 0);

                const applyLeg = (leg, tgt) => {
                    leg.upperPivot.rotation.x = damp(leg.upperPivot.rotation.x, tgt.u, 13, dt);
                    leg.kneePivot.rotation.x = damp(leg.kneePivot.rotation.x, tgt.k, 13, dt);
                    leg.pawPivot.rotation.x = damp(leg.pawPivot.rotation.x, tgt.p, 13, dt);
                };
                applyLeg(rig.legs.frontLeft, legFL);
                applyLeg(rig.legs.frontRight, legFR);
                applyLeg(rig.legs.hindLeft, legHL);
                applyLeg(rig.legs.hindRight, legHR);
            }

            return {
                update,
                playIdle()  { mode = 'idle'; },
                playWalk()  { mode = 'walk'; },
                stopWalk()  { if (mode === 'walk') mode = 'idle'; },
                playHunt()  {
                    mode = 'hunt';
                    huntTimer = 0;
                    huntStartZ = rig.rootGroup.position.z;
                },
                playJump()  {
                    mode = 'hunt';
                    huntTimer = 1.35;
                    huntStartZ = rig.rootGroup.position.z;
                },
                playFeed()  { mode = 'feed'; feedTimer = 0; },
                returnToIdle() { mode = 'idle'; },
                setWalkInPlace(flag) { walkInPlace = Boolean(flag); },
                resetTigerPosition() { rig.rootGroup.position.set(0, 0, 0); }
            };
        }

        // =========================================================================
        // 8. SCENE, STUDIO LIGHTING, CAMERA PRESETS & CONTROLS
        // =========================================================================

export function createTiger() {
  const built = createTigerModel();
  const animator = createTigerAnimator(built.rig);
  let disposed = false;
  const state = { walking: false, crouching: false, hunting: false, feeding: false, label: 'Idle' };
  function mode(name, fn) {
    if (disposed) return;
    state.crouching = name === 'hunt'; state.hunting = name === 'hunt'; state.feeding = name === 'feed';
    fn();
  }
  return {
    group: built.tiger, rig: built.rig, materials: built.materials, state,
    setWalk(value) {
      if (disposed) return;
      state.walking = Number(value) > 0;
      state.walking ? animator.playWalk() : animator.stopWalk();
    },
    setWalkInPlace(value) { if (!disposed) animator.setWalkInPlace(value); },
    setCrouch(value) {
      if (value) mode('hunt', () => animator.playHunt());
      else if (!disposed) { state.crouching = false; state.hunting = false; animator.returnToIdle(); }
    },
    playHunt() { mode('hunt', () => animator.playHunt()); },
    playJump() { mode('hunt', () => animator.playJump()); },
    playFeed() { mode('feed', () => animator.playFeed()); },
    returnToIdle() { if (!disposed) { state.walking = false; state.crouching = false; state.hunting = false; state.feeding = false; animator.returnToIdle(); } },
    update(dt) { if (!disposed) animator.update(Math.max(0, Math.min(dt, 0.1))); },
    reset() {
      if (disposed) return;
      animator.returnToIdle(); animator.resetTigerPosition();
      built.tiger.rotation.set(0, 0, 0);
      Object.assign(state, { walking: false, crouching: false, hunting: false, feeding: false, label: 'Idle' });
    },
    dispose() { if (!disposed) { disposed = true; disposeGeneratedModel(built.tiger); } }
  };
}

export { createTigerModel, createTigerAnimator };
