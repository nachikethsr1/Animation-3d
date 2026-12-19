/**
 * Original Gemini Ladakh, Odisha and Kerala scene construction and animation.
 * Each original environment remains a distinct Three.js Scene and camera,
 * rendered through the application's shared renderer and frame loop.
 */
import * as THREE from 'three';
import { disposeGeneratedModel } from './sourceModelUtils.js';

let ladakh = null;
let odisha = null;
let kerala = null;

      function createRng(seed) {
        var s = seed >>> 0;
        return function () {
          s = (s * 1664525 + 1013904223) >>> 0;
          return s / 4294967296;
        };
      }

      function clamp(val, min, max) {
        return Math.max(min, Math.min(max, val));
      }

      function lerp(a, b, t) {
        return a + (b - a) * t;
      }

      // ------------------------------------------------------------------
      // Shared lightweight procedural CanvasTextures (no external assets)
      // ------------------------------------------------------------------
      function createSkyTexture(stops, glowColor, glowX, glowY, glowRadius) {
        var canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 256;
        var ctx = canvas.getContext('2d');
        var grad = ctx.createLinearGradient(0, 0, 0, 256);
        for (var i = 0; i < stops.length; i++) {
          grad.addColorStop(stops[i][0], stops[i][1]);
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 16, 256);
        var tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;

        if (glowColor) {
          var c2 = document.createElement('canvas');
          c2.width = 256;
          c2.height = 256;
          var ctx2 = c2.getContext('2d');
          var g2 = ctx2.createLinearGradient(0, 0, 0, 256);
          for (var j = 0; j < stops.length; j++) {
            g2.addColorStop(stops[j][0], stops[j][1]);
          }
          ctx2.fillStyle = g2;
          ctx2.fillRect(0, 0, 256, 256);
          var rg = ctx2.createRadialGradient(glowX * 256, glowY * 256, 4, glowX * 256, glowY * 256, glowRadius * 256);
          rg.addColorStop(0, glowColor);
          rg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx2.fillStyle = rg;
          ctx2.fillRect(0, 0, 256, 256);
          tex.dispose();
          tex = new THREE.CanvasTexture(c2);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
        }
        return tex;
      }

      function createShadowBlobTexture() {
        var canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        var ctx = canvas.getContext('2d');
        var g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
        g.addColorStop(0, 'rgba(10, 14, 16, 0.42)');
        g.addColorStop(0.55, 'rgba(10, 14, 16, 0.18)');
        g.addColorStop(1, 'rgba(10, 14, 16, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        var tex = new THREE.CanvasTexture(canvas);
        return tex;
      }

      function createSnowLeopardCoatTexture() {
        var canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        var ctx = canvas.getContext('2d');
        var rng = createRng(701);
        ctx.fillStyle = '#c9ccd0';
        ctx.fillRect(0, 0, 128, 128);
        for (var i = 0; i < 42; i++) {
          var x = rng() * 128;
          var y = rng() * 128;
          var r = 3.5 + rng() * 4.5;
          ctx.strokeStyle = 'rgba(54, 58, 66, 0.72)';
          ctx.lineWidth = 1.6 + rng() * 1.1;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.stroke();
          if (rng() > 0.45) {
            ctx.fillStyle = 'rgba(118, 114, 108, 0.45)';
            ctx.beginPath();
            ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        for (var j = 0; j < 26; j++) {
          ctx.fillStyle = 'rgba(48, 52, 60, 0.58)';
          ctx.beginPath();
          ctx.arc(rng() * 128, rng() * 128, 1.5 + rng() * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        var tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
      }

      function createSpottedDeerTexture() {
        var canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        var ctx = canvas.getContext('2d');
        var rng = createRng(912);
        ctx.fillStyle = '#b4743c';
        ctx.fillRect(0, 0, 128, 128);
        for (var row = 0; row < 8; row++) {
          for (var col = 0; col < 7; col++) {
            var px = (col + (row % 2) * 0.5) * 18 + (rng() - 0.5) * 6;
            var py = row * 16 + (rng() - 0.5) * 5;
            ctx.fillStyle = 'rgba(246, 238, 222, 0.88)';
            ctx.beginPath();
            ctx.ellipse(px, py, 2.8 + rng() * 1.3, 2.1 + rng() * 0.9, 0.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        var tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
      }

      function createGodRayTexture() {
        var canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 256;
        var ctx = canvas.getContext('2d');
        var g = ctx.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0, 'rgba(255, 245, 198, 0.34)');
        g.addColorStop(0.45, 'rgba(248, 242, 188, 0.14)');
        g.addColorStop(1, 'rgba(240, 245, 185, 0.0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 256);

        var sideFade = ctx.createLinearGradient(0, 0, 64, 0);
        sideFade.addColorStop(0, 'rgba(0,0,0,1)');
        sideFade.addColorStop(0.25, 'rgba(0,0,0,0)');
        sideFade.addColorStop(0.75, 'rgba(0,0,0,0)');
        sideFade.addColorStop(1, 'rgba(0,0,0,1)');
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = sideFade;
        ctx.fillRect(0, 0, 64, 256);
        var tex = new THREE.CanvasTexture(canvas);
        return tex;
      }

      var sharedShadowTex = null;

      function addGroundShadow(parent, radiusX, radiusZ, yOffset) {
        var geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
        geo.rotateX(-Math.PI / 2);
        var mat = new THREE.MeshBasicMaterial({
          map: sharedShadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72
        });
        var mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = yOffset !== undefined ? yOffset : 0.03;
        parent.add(mesh);
        return mesh;
      }

      // Reusable sky dome helper
      function addSkyBackdrop(scene, texture) {
        var geo = new THREE.PlaneGeometry(110, 62);
        var mat = new THREE.MeshBasicMaterial({
          map: texture,
          fog: false,
          depthWrite: false
        });
        var sky = new THREE.Mesh(geo, mat);
        sky.position.set(0, 14, -46);
        scene.add(sky);
        return sky;
      }

      // Reusable vertex-colored terrain builder
      function buildTerrain(width, depth, segX, segZ, heightFn, colorFn) {
        var geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
        geo.rotateX(-Math.PI / 2);
        var pos = geo.attributes.position;
        var colors = new Float32Array(pos.count * 3);
        var color = new THREE.Color();

        for (var i = 0; i < pos.count; i++) {
          var x = pos.getX(i);
          var z = pos.getZ(i);
          var y = heightFn(x, z);
          pos.setY(i, y);
          colorFn(x, y, z, color);
          colors[i * 3] = color.r;
          colors[i * 3 + 1] = color.g;
          colors[i * 3 + 2] = color.b;
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        var mat = new THREE.MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.94,
          metalness: 0.02,
          flatShading: true
        });
        var mesh = new THREE.Mesh(geo, mat);
        return mesh;
      }

      // ------------------------------------------------------------------
      // Shared Bird Builder (simple low-poly articulated wing pair)
      // ------------------------------------------------------------------
      function createBird(colorHex, scale) {
        var group = new THREE.Group();
        var mat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide });
        var wingGeo = new THREE.BufferGeometry();
        var verts = new Float32Array([
          0, 0, 0.18,
          0.62, 0.05, -0.05,
          0, 0, -0.22
        ]);
        wingGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        wingGeo.computeVertexNormals();

        var leftWing = new THREE.Mesh(wingGeo, mat);
        leftWing.scale.x = -1;
        var rightWing = new THREE.Mesh(wingGeo, mat);
        group.add(leftWing);
        group.add(rightWing);
        group.scale.setScalar(scale || 1);

        return {
          group: group,
          leftWing: leftWing,
          rightWing: rightWing
        };
      }

      // ------------------------------------------------------------------
      // Animal Builders
      // ------------------------------------------------------------------
      function createSnowLeopard() {
        var root = new THREE.Group();
        var bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        var coatTex = createSnowLeopardCoatTexture();
        var coatMat = new THREE.MeshStandardMaterial({
          map: coatTex,
          color: 0xd8dce0,
          roughness: 0.88,
          metalness: 0.02,
          flatShading: true
        });
        var bellyMat = new THREE.MeshStandardMaterial({
          color: 0xebeff2,
          roughness: 0.9,
          flatShading: true
        });
        var darkMat = new THREE.MeshStandardMaterial({
          color: 0x2f343c,
          roughness: 0.85,
          flatShading: true
        });
        var eyeMat = new THREE.MeshBasicMaterial({ color: 0x99b3a8 });

        // Torso
        var chest = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), coatMat);
        chest.scale.set(0.82, 0.78, 1.15);
        chest.position.set(0, 0.88, 0.34);
        bodyGroup.add(chest);

        var abdomen = new THREE.Mesh(new THREE.IcosahedronGeometry(0.39, 1), coatMat);
        abdomen.scale.set(0.76, 0.72, 1.25);
        abdomen.position.set(0, 0.86, -0.35);
        bodyGroup.add(abdomen);

        var midTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.3, 0.82, 7), coatMat);
        midTorso.rotation.x = Math.PI / 2;
        midTorso.scale.set(0.95, 1.0, 0.98);
        midTorso.position.set(0, 0.86, 0.0);
        bodyGroup.add(midTorso);

        var belly = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.2, 0.84, 6), bellyMat);
        belly.rotation.x = Math.PI / 2;
        belly.position.set(0, 0.73, 0.0);
        bodyGroup.add(belly);

        // Neck & Head pivot
        var headPivot = new THREE.Group();
        headPivot.position.set(0, 1.0, 0.74);
        bodyGroup.add(headPivot);

        var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.34, 6), coatMat);
        neck.rotation.x = Math.PI / 2.7;
        neck.position.set(0, 0.05, 0.1);
        headPivot.add(neck);

        var skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), coatMat);
        skull.scale.set(0.95, 0.84, 1.05);
        skull.position.set(0, 0.12, 0.34);
        headPivot.add(skull);

        var muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), bellyMat);
        muzzle.position.set(0, 0.06, 0.56);
        headPivot.add(muzzle);

        var nose = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.05), darkMat);
        nose.position.set(0, 0.1, 0.67);
        headPivot.add(nose);

        [-0.17, 0.17].forEach(function (ex) {
          var ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.13, 5), coatMat);
          ear.position.set(ex, 0.31, 0.25);
          ear.rotation.z = ex < 0 ? 0.3 : -0.3;
          headPivot.add(ear);

          var eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), eyeMat);
          eye.position.set(ex * 0.58, 0.16, 0.54);
          headPivot.add(eye);
        });

        // Articulated 4 Legs (shoulder/hip + knee/paw)
        function makeLeg(x, z) {
          var hip = new THREE.Group();
          hip.position.set(x, 0.78, z);

          var upper = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.095, 0.42, 6), coatMat);
          upper.position.y = -0.2;
          hip.add(upper);

          var knee = new THREE.Group();
          knee.position.set(0, -0.4, 0);
          hip.add(knee);

          var lower = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.078, 0.38, 6), coatMat);
          lower.position.y = -0.18;
          knee.add(lower);

          var paw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.23), bellyMat);
          paw.position.set(0, -0.36, 0.05);
          knee.add(paw);

          bodyGroup.add(hip);
          return { hip: hip, knee: knee };
        }

        var legs = {
          fl: makeLeg(0.21, 0.5),
          fr: makeLeg(-0.21, 0.5),
          bl: makeLeg(0.2, -0.58),
          br: makeLeg(-0.2, -0.58)
        };

        // Iconic long thick fluffy snow leopard tail (3 articulated segments)
        var tailSeg1 = new THREE.Group();
        tailSeg1.position.set(0, 0.88, -0.78);
        bodyGroup.add(tailSeg1);
        var t1Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.56, 6), coatMat);
        t1Mesh.rotation.x = Math.PI / 2.25;
        t1Mesh.position.set(0, -0.05, -0.26);
        tailSeg1.add(t1Mesh);

        var tailSeg2 = new THREE.Group();
        tailSeg2.position.set(0, -0.1, -0.5);
        tailSeg1.add(tailSeg2);
        var t2Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.1, 0.54, 6), coatMat);
        t2Mesh.rotation.x = Math.PI / 2;
        t2Mesh.position.set(0, 0, -0.25);
        tailSeg2.add(t2Mesh);

        var tailSeg3 = new THREE.Group();
        tailSeg3.position.set(0, 0, -0.5);
        tailSeg2.add(tailSeg3);
        var t3Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.42, 6), darkMat);
        t3Mesh.rotation.x = Math.PI / 1.85;
        t3Mesh.position.set(0, 0.04, -0.19);
        tailSeg3.add(t3Mesh);

        var shadow = addGroundShadow(root, 0.65, 1.05, 0.04);

        return {
          root: root,
          bodyGroup: bodyGroup,
          headPivot: headPivot,
          legs: legs,
          tail: [tailSeg1, tailSeg2, tailSeg3],
          shadow: shadow,
          walkPhase: 0
        };
      }

      function createHimalayanIbex() {
        var root = new THREE.Group();
        var bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        var coatMat = new THREE.MeshStandardMaterial({
          color: 0x8d7b66,
          roughness: 0.92,
          flatShading: true
        });
        var darkMat = new THREE.MeshStandardMaterial({
          color: 0x4b4238,
          roughness: 0.9,
          flatShading: true
        });
        var hornMat = new THREE.MeshStandardMaterial({
          color: 0x3b332a,
          roughness: 0.78,
          flatShading: true
        });

        var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 1.05, 7), coatMat);
        torso.rotation.x = Math.PI / 2;
        torso.scale.set(0.88, 1.0, 1.02);
        torso.position.set(0, 0.92, 0);
        bodyGroup.add(torso);

        var headPivot = new THREE.Group();
        headPivot.position.set(0, 1.08, 0.48);
        bodyGroup.add(headPivot);

        var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.48, 6), coatMat);
        neck.rotation.x = 0.42;
        neck.position.set(0, 0.16, 0.14);
        headPivot.add(neck);

        var head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.36), coatMat);
        head.position.set(0, 0.36, 0.3);
        head.rotation.x = 0.15;
        headPivot.add(head);

        // Signature beard
        var beard = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 4), darkMat);
        beard.rotation.x = Math.PI;
        beard.position.set(0, 0.18, 0.34);
        headPivot.add(beard);

        // Signature long curved ridged horns
        [-0.08, 0.08].forEach(function (hx) {
          var horn = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.042, 5, 10, Math.PI * 0.92), hornMat);
          horn.position.set(hx, 0.42, -0.05);
          horn.rotation.y = Math.PI / 2;
          horn.rotation.z = -0.35;
          horn.rotation.x = hx < 0 ? -0.18 : 0.18;
          headPivot.add(horn);

          var ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 4), coatMat);
          ear.position.set(hx * 1.9, 0.4, 0.18);
          ear.rotation.z = hx < 0 ? 1.1 : -1.1;
          headPivot.add(ear);
        });

        function makeLeg(x, z) {
          var hip = new THREE.Group();
          hip.position.set(x, 0.78, z);
          var upper = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.058, 0.42, 5), coatMat);
          upper.position.y = -0.2;
          hip.add(upper);
          var lower = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.046, 0.38, 5), darkMat);
          lower.position.y = -0.58;
          hip.add(lower);
          bodyGroup.add(hip);
          return hip;
        }

        var legs = {
          fl: makeLeg(0.16, 0.34),
          fr: makeLeg(-0.16, 0.34),
          bl: makeLeg(0.16, -0.34),
          br: makeLeg(-0.16, -0.34)
        };

        var tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 4), darkMat);
        tail.position.set(0, 0.96, -0.56);
        tail.rotation.x = -0.6;
        bodyGroup.add(tail);

        addGroundShadow(root, 0.48, 0.72, 0.04);

        return {
          root: root,
          bodyGroup: bodyGroup,
          headPivot: headPivot,
          legs: legs,
          tail: tail,
          walkPhase: 0
        };
      }

      function createAsianElephant(options) {
        var opts = options || {};
        var skinColor = opts.skinColor || 0x62605d;
        var scale = opts.scale || 1.0;

        var root = new THREE.Group();
        var bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        var skinMat = new THREE.MeshStandardMaterial({
          color: skinColor,
          roughness: 0.94,
          metalness: 0.02,
          flatShading: true
        });
        var earInnerMat = new THREE.MeshStandardMaterial({
          color: opts.earColor || 0x524c49,
          roughness: 0.95,
          flatShading: true
        });
        var ivoryMat = new THREE.MeshStandardMaterial({
          color: 0xeae1cf,
          roughness: 0.45,
          metalness: 0.05,
          flatShading: true
        });
        var darkMat = new THREE.MeshStandardMaterial({
          color: 0x262422,
          roughness: 0.9
        });

        // Main arched barrel body (distinctly Asian convex back!)
        var torso = new THREE.Mesh(new THREE.IcosahedronGeometry(1.18, 1), skinMat);
        torso.scale.set(0.86, 0.88, 1.32);
        torso.position.set(0, 2.08, -0.05);
        bodyGroup.add(torso);

        var rump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.92, 1), skinMat);
        rump.scale.set(0.88, 0.82, 0.92);
        rump.position.set(0, 1.98, -0.96);
        bodyGroup.add(rump);

        var shoulder = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), skinMat);
        shoulder.scale.set(0.9, 0.86, 0.88);
        shoulder.position.set(0, 2.15, 0.75);
        bodyGroup.add(shoulder);

        // Head pivot with Asian twin-domed forehead
        var headPivot = new THREE.Group();
        headPivot.position.set(0, 2.48, 1.48);
        bodyGroup.add(headPivot);

        var skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.76, 1), skinMat);
        skull.scale.set(0.88, 0.98, 0.92);
        skull.position.set(0, 0.14, 0.28);
        headPivot.add(skull);

        [-0.24, 0.24].forEach(function (dx) {
          var dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 5), skinMat);
          dome.position.set(dx, 0.66, 0.14);
          headPivot.add(dome);
        });

        // Ears (smaller fan-shaped Asian elephant ears)
        var leftEar = new THREE.Group();
        leftEar.position.set(0.56, 0.26, 0.08);
        var earGeo = new THREE.BoxGeometry(0.11, 0.88, 0.62);
        var earLMesh = new THREE.Mesh(earGeo, earInnerMat);
        earLMesh.position.set(0.16, -0.05, -0.2);
        earLMesh.rotation.y = 0.28;
        leftEar.add(earLMesh);
        headPivot.add(leftEar);

        var rightEar = new THREE.Group();
        rightEar.position.set(-0.56, 0.26, 0.08);
        var earRMesh = new THREE.Mesh(earGeo, earInnerMat);
        earRMesh.position.set(-0.16, -0.05, -0.2);
        earRMesh.rotation.y = -0.28;
        rightEar.add(earRMesh);
        headPivot.add(rightEar);

        // Eyes
        [-0.45, 0.45].forEach(function (ex) {
          var eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), darkMat);
          eye.position.set(ex, 0.22, 0.72);
          headPivot.add(eye);
        });

        // Ivory tusks
        var tuskScale = opts.tuskScale !== undefined ? opts.tuskScale : 1.0;
        if (tuskScale > 0) {
          [-0.28, 0.28].forEach(function (tx) {
            var tusk = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.85 * tuskScale, 6), ivoryMat);
            tusk.position.set(tx, -0.26, 0.96);
            tusk.rotation.x = Math.PI / 2.25;
            tusk.rotation.z = tx < 0 ? 0.14 : -0.14;
            headPivot.add(tusk);
          });
        }

        // Articulated 4-segment trunk
        var trunkSegs = [];
        var parentTrunk = headPivot;
        var segLengths = [0.54, 0.48, 0.44, 0.36];
        var segRadii = [[0.24, 0.31], [0.19, 0.24], [0.145, 0.19], [0.105, 0.145]];
        for (var s = 0; s < 4; s++) {
          var segPivot = new THREE.Group();
          if (s === 0) {
            segPivot.position.set(0, -0.12, 0.84);
          } else {
            segPivot.position.set(0, -segLengths[s - 1] * 0.92, 0.02);
          }
          var segMesh = new THREE.Mesh(
            new THREE.CylinderGeometry(segRadii[s][0], segRadii[s][1], segLengths[s], 7),
            skinMat
          );
          segMesh.position.y = -segLengths[s] * 0.48;
          segPivot.add(segMesh);
          parentTrunk.add(segPivot);
          trunkSegs.push(segPivot);
          parentTrunk = segPivot;
        }

        // Pillar legs
        function makeLeg(x, z) {
          var hip = new THREE.Group();
          hip.position.set(x, 1.56, z);

          var upper = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.84, 7), skinMat);
          upper.position.y = -0.38;
          hip.add(upper);

          var knee = new THREE.Group();
          knee.position.set(0, -0.78, 0);
          hip.add(knee);

          var lower = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.29, 0.78, 7), skinMat);
          lower.position.y = -0.39;
          knee.add(lower);

          bodyGroup.add(hip);
          return { hip: hip, knee: knee };
        }

        var legs = {
          fl: makeLeg(0.56, 0.82),
          fr: makeLeg(-0.56, 0.82),
          bl: makeLeg(0.56, -0.84),
          br: makeLeg(-0.56, -0.84)
        };

        // Tufted tail
        var tailPivot = new THREE.Group();
        tailPivot.position.set(0, 1.92, -1.68);
        bodyGroup.add(tailPivot);
        var tailStem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.032, 1.02, 5), skinMat);
        tailStem.position.set(0, -0.46, -0.1);
        tailStem.rotation.x = 0.18;
        tailPivot.add(tailStem);
        var tuft = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.28, 5), darkMat);
        tuft.position.set(0, -0.98, -0.2);
        tuft.rotation.x = Math.PI;
        tailPivot.add(tuft);

        addGroundShadow(root, 1.38, 1.98, 0.04);
        root.scale.setScalar(scale);

        return {
          root: root,
          bodyGroup: bodyGroup,
          headPivot: headPivot,
          leftEar: leftEar,
          rightEar: rightEar,
          trunk: trunkSegs,
          legs: legs,
          tail: tailPivot,
          walkPhase: 0
        };
      }

      function createSpottedDeer(hasAntlers) {
        var root = new THREE.Group();
        var bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        var coatTex = createSpottedDeerTexture();
        var coatMat = new THREE.MeshStandardMaterial({
          map: coatTex,
          color: 0xd0925a,
          roughness: 0.88,
          flatShading: true
        });
        var bellyMat = new THREE.MeshStandardMaterial({
          color: 0xf1e8d6,
          roughness: 0.9,
          flatShading: true
        });
        var antlerMat = new THREE.MeshStandardMaterial({
          color: 0x6f5944,
          roughness: 0.82,
          flatShading: true
        });

        var torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.05, 7), coatMat);
        torso.rotation.x = Math.PI / 2;
        torso.position.set(0, 0.94, 0);
        bodyGroup.add(torso);

        var belly = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.72, 6), bellyMat);
        belly.rotation.x = Math.PI / 2;
        belly.position.set(0, 0.78, 0);
        bodyGroup.add(belly);

        var neckPivot = new THREE.Group();
        neckPivot.position.set(0, 1.04, 0.44);
        bodyGroup.add(neckPivot);

        var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.62, 6), coatMat);
        neck.rotation.x = 0.36;
        neck.position.set(0, 0.25, 0.14);
        neckPivot.add(neck);

        var headPivot = new THREE.Group();
        headPivot.position.set(0, 0.52, 0.26);
        neckPivot.add(headPivot);

        var head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.17, 0.32), coatMat);
        head.position.set(0, 0.04, 0.12);
        headPivot.add(head);

        var leftEar = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 4), coatMat);
        leftEar.position.set(0.12, 0.15, 0.0);
        leftEar.rotation.z = -0.85;
        headPivot.add(leftEar);

        var rightEar = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 4), coatMat);
        rightEar.position.set(-0.12, 0.15, 0.0);
        rightEar.rotation.z = 0.85;
        headPivot.add(rightEar);

        if (hasAntlers) {
          [-0.06, 0.06].forEach(function (ax) {
            var main = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.44, 4), antlerMat);
            main.position.set(ax * 1.4, 0.3, -0.04);
            main.rotation.z = ax < 0 ? 0.36 : -0.36;
            main.rotation.x = -0.25;
            headPivot.add(main);

            var tine = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.015, 0.18, 4), antlerMat);
            tine.position.set(ax * 2.1, 0.36, 0.06);
            tine.rotation.x = 0.7;
            headPivot.add(tine);
          });
        }

        function makeLeg(x, z) {
          var hip = new THREE.Group();
          hip.position.set(x, 0.82, z);
          var upper = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.042, 0.42, 5), coatMat);
          upper.position.y = -0.2;
          hip.add(upper);
          var lower = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.42, 5), bellyMat);
          lower.position.y = -0.61;
          hip.add(lower);
          bodyGroup.add(hip);
          return hip;
        }

        var legs = {
          fl: makeLeg(0.15, 0.36),
          fr: makeLeg(-0.15, 0.36),
          bl: makeLeg(0.15, -0.36),
          br: makeLeg(-0.15, -0.36)
        };

        var tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 4), bellyMat);
        tail.position.set(0, 0.94, -0.58);
        tail.rotation.x = -0.7;
        bodyGroup.add(tail);

        addGroundShadow(root, 0.42, 0.72, 0.03);

        return {
          root: root,
          bodyGroup: bodyGroup,
          neckPivot: neckPivot,
          headPivot: headPivot,
          leftEar: leftEar,
          rightEar: rightEar,
          legs: legs,
          tail: tail,
          walkPhase: 0
        };
      }

      function createMalabarGiantSquirrel() {
        var root = new THREE.Group();
        var bodyGroup = new THREE.Group();
        root.add(bodyGroup);

        var maroonMat = new THREE.MeshStandardMaterial({
          color: 0x6e241b,
          roughness: 0.88,
          flatShading: true
        });
        var creamMat = new THREE.MeshStandardMaterial({
          color: 0xe3caa1,
          roughness: 0.9,
          flatShading: true
        });
        var darkTailMat = new THREE.MeshStandardMaterial({
          color: 0x3b1713,
          roughness: 0.9,
          flatShading: true
        });

        var body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), maroonMat);
        body.scale.set(0.84, 0.82, 1.38);
        body.position.set(0, 0.22, 0);
        bodyGroup.add(body);

        var chest = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 5), creamMat);
        chest.scale.set(0.85, 0.9, 1.0);
        chest.position.set(0, 0.16, 0.16);
        bodyGroup.add(chest);

        var headPivot = new THREE.Group();
        headPivot.position.set(0, 0.34, 0.28);
        bodyGroup.add(headPivot);

        var head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 1), creamMat);
        head.position.set(0, 0.04, 0.08);
        headPivot.add(head);

        var cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), maroonMat);
        cap.position.set(0, 0.09, 0.02);
        headPivot.add(cap);

        [-0.09, 0.09].forEach(function (ex) {
          var ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 4), maroonMat);
          ear.position.set(ex, 0.17, 0.02);
          headPivot.add(ear);
        });

        // Plush giant arching tail (2 segments)
        var tailPivot = new THREE.Group();
        tailPivot.position.set(0, 0.22, -0.26);
        bodyGroup.add(tailPivot);

        var tail1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.56, 6), maroonMat);
        tail1.position.set(0, 0.2, -0.18);
        tail1.rotation.x = -0.62;
        tailPivot.add(tail1);

        var tailTipPivot = new THREE.Group();
        tailTipPivot.position.set(0, 0.42, -0.34);
        tailPivot.add(tailTipPivot);

        var tail2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.48, 6), darkTailMat);
        tail2.position.set(0, 0.18, -0.06);
        tail2.rotation.x = -0.18;
        tailTipPivot.add(tail2);

        return {
          root: root,
          bodyGroup: bodyGroup,
          headPivot: headPivot,
          tailPivot: tailPivot,
          tailTipPivot: tailTipPivot
        };
      }

      // ------------------------------------------------------------------
      // Terrain Height Functions (used for BOTH meshes AND grounding!)
      // ------------------------------------------------------------------
      function ladakhHeight(x, z) {
        var base = Math.sin(x * 0.18) * 0.45 + Math.cos(z * 0.2) * 0.42;
        // Flat foreground ridge path for the snow leopard
        var trail = Math.exp(-Math.pow((z - 2.6 - Math.sin(x * 0.28) * 1.0) / 3.0, 2));
        // Gentle midground rocky ledge for ibex
        var ledge = z < -2.0 ? Math.min(2.6, Math.max(0, (-z - 2.0) * 0.22)) : 0;
        var sideSlope = Math.min(2.4, Math.pow(Math.max(0, Math.abs(x) - 7.5) * 0.18, 1.2));
        return lerp(base + ledge + sideSlope, 0.32 + Math.sin(x * 0.24) * 0.15, trail * 0.72);
      }

      function odishaHeight(x, z) {
        var undulate = Math.sin(x * 0.18 + 0.7) * 0.32 + Math.cos(z * 0.2) * 0.28;
        // Shallow wetland channel curving through mid-background
        var streamCenter = Math.sin(x * 0.22) * 2.2 - 3.6;
        var distToStream = Math.abs(z - streamCenter);
        var depression = Math.exp(-Math.pow(distToStream / 3.1, 2)) * 1.15;
        var backBank = z < -10 ? (-z - 10) * 0.16 : 0;
        return undulate - depression + backBank + 0.2;
      }

      function keralaHeight(x, z) {
        var undulate = Math.sin(x * 0.22) * 0.36 + Math.cos(z * 0.24 + 0.5) * 0.32;
        var streamCenter = -x * 0.28 + Math.sin(z * 0.24) * 1.3 + 2.1;
        var distToStream = Math.abs(x - streamCenter);
        var bankDip = Math.exp(-Math.pow(distToStream / 1.9, 2)) * 0.72;
        var backSlope = z < -7 ? (-z - 7) * 0.28 : 0;
        return undulate - bankDip + backSlope + 0.32;
      }

      // ------------------------------------------------------------------
      // 1. LADAKH SCENE
      // ------------------------------------------------------------------
      function createLadakhScene() {
        var rng = createRng(1042);
        var scene = new THREE.Scene();
        scene.background = new THREE.Color(0x6d93b5);
        scene.fog = new THREE.Fog(0x8fb0ca, 20, 62);

        var skyTex = createSkyTexture(
          [
            [0.0, '#2c547a'],
            [0.36, '#5684ad'],
            [0.68, '#95b5cf'],
            [1.0, '#cad9e5']
          ],
          'rgba(240, 248, 255, 0.5)',
          0.7,
          0.26,
          0.24
        );
        addSkyBackdrop(scene, skyTex);

        // Cold crisp mountain lighting (no heavy shadow maps for Android speed)
        var hemi = new THREE.HemisphereLight(0xb8d4ed, 0x51493f, 0.78);
        scene.add(hemi);
        var sun = new THREE.DirectionalLight(0xf2f7ff, 1.05);
        sun.position.set(16, 22, 18);
        scene.add(sun);
        var rim = new THREE.DirectionalLight(0x6d94ba, 0.36);
        rim.position.set(-14, 10, -12);
        scene.add(rim);

        // Terrain with rocky grey, muted brown & snow patches
        var terrain = buildTerrain(58, 52, 40, 36, ladakhHeight, function (x, y, z, color) {
          var noise = Math.sin(x * 0.65) * Math.cos(z * 0.58) * 0.5 + 0.5;
          var snowThreshold = y > 3.2 ? 0.34 : y > 1.4 ? 0.58 : 0.72;
          if (noise > snowThreshold) {
            color.setHex(0xd4dfe6); // crisp cold snow patch
          } else if (noise > 0.38) {
            color.setHex(0x5c5b59); // rocky slate grey
          } else {
            color.setHex(0x62503e); // muted brown Ladakh scree
          }
          var tint = 0.88 + Math.sin(x * 0.3 + z * 0.4) * 0.12;
          color.multiplyScalar(tint);
        });
        scene.add(terrain);

        // Jagged Himalayan peaks with snow caps in background
        var rockMat = new THREE.MeshStandardMaterial({
          color: 0x454e59,
          roughness: 0.94,
          flatShading: true
        });
        var warmRockMat = new THREE.MeshStandardMaterial({
          color: 0x5e4e3f,
          roughness: 0.95,
          flatShading: true
        });
        var snowCapMat = new THREE.MeshStandardMaterial({
          color: 0xe6eef4,
          roughness: 0.86,
          flatShading: true
        });

        var peakSpecs = [
          { x: -12.5, z: -22, r: 9.2, h: 17.5, warm: false },
          { x: -4.2, z: -24, r: 10.6, h: 20.5, warm: true },
          { x: 3.8, z: -25, r: 11.0, h: 22.0, warm: false },
          { x: 11.8, z: -21, r: 9.0, h: 16.5, warm: true },
          { x: -7.6, z: -15, r: 5.8, h: 10.2, warm: true },
          { x: 7.4, z: -14, r: 6.2, h: 10.6, warm: false }
        ];
        peakSpecs.forEach(function (p) {
          var peakGroup = new THREE.Group();
          peakGroup.position.set(p.x, -0.5, p.z);
          var m = new THREE.Mesh(new THREE.ConeGeometry(p.r, p.h, 7), p.warm ? warmRockMat : rockMat);
          m.position.y = p.h * 0.5;
          m.rotation.y = rng() * Math.PI;
          peakGroup.add(m);

          var capH = p.h * 0.48;
          var cap = new THREE.Mesh(new THREE.ConeGeometry(p.r * 0.485, capH, 7), snowCapMat);
          cap.position.y = p.h - capH * 0.5 + 0.06;
          cap.rotation.y = m.rotation.y;
          peakGroup.add(cap);
          scene.add(peakGroup);
        });

        // Scattered scree rocks (InstancedMesh)
        var rockGeo = new THREE.DodecahedronGeometry(0.45, 0);
        var rockCount = 58;
        var rockInst = new THREE.InstancedMesh(rockGeo, warmRockMat, rockCount);
        var dummy = new THREE.Object3D();
        for (var i = 0; i < rockCount; i++) {
          var rx = (rng() - 0.5) * 26;
          var rz = -12 + rng() * 20;
          var ry = ladakhHeight(rx, rz);
          var sx = 0.5 + rng() * 1.6;
          var sy = 0.4 + rng() * 0.9;
          var sz = 0.5 + rng() * 1.4;
          dummy.position.set(rx, ry - sy * 0.08, rz);
          dummy.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
          dummy.scale.set(sx, sy, sz);
          dummy.updateMatrix();
          rockInst.setMatrixAt(i, dummy.matrix);
        }
        rockInst.instanceMatrix.needsUpdate = true;
        scene.add(rockInst);

        // Sparse cold alpine cushion shrubs (InstancedMesh)
        var shrubGeo = new THREE.IcosahedronGeometry(0.26, 0);
        var shrubMat = new THREE.MeshStandardMaterial({
          color: 0x7c795e,
          roughness: 0.96,
          flatShading: true
        });
        var shrubInst = new THREE.InstancedMesh(shrubGeo, shrubMat, 30);
        for (var k = 0; k < 30; k++) {
          var bx = (rng() - 0.5) * 18;
          var bz = -5 + rng() * 13;
          var by = ladakhHeight(bx, bz);
          dummy.position.set(bx, by + 0.08, bz);
          dummy.rotation.set(0, rng() * Math.PI, 0);
          dummy.scale.set(0.8 + rng() * 0.9, 0.42 + rng() * 0.3, 0.8 + rng() * 0.9);
          dummy.updateMatrix();
          shrubInst.setMatrixAt(k, dummy.matrix);
        }
        shrubInst.instanceMatrix.needsUpdate = true;
        scene.add(shrubInst);

        // Subtle drifting snow particles (low count for Android performance)
        var snowCount = 150;
        var snowPos = new Float32Array(snowCount * 3);
        var snowVel = [];
        for (var n = 0; n < snowCount; n++) {
          snowPos[n * 3] = (rng() - 0.5) * 24;
          snowPos[n * 3 + 1] = rng() * 15;
          snowPos[n * 3 + 2] = -12 + rng() * 22;
          snowVel.push({
            speed: 0.65 + rng() * 0.8,
            drift: 0.25 + rng() * 0.35,
            phase: rng() * Math.PI * 2
          });
        }
        var snowGeo = new THREE.BufferGeometry();
        snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
        var snowMat = new THREE.PointsMaterial({
          color: 0xf4f9fc,
          size: 0.14,
          transparent: true,
          opacity: 0.72,
          depthWrite: false
        });
        var snowPoints = new THREE.Points(snowGeo, snowMat);
        scene.add(snowPoints);

        // Animals
        var snowLeopard = createSnowLeopard();
        snowLeopard.root.scale.setScalar(1.08);
        scene.add(snowLeopard.root);

        var ibex1 = createHimalayanIbex();
        ibex1.root.scale.setScalar(0.95);
        scene.add(ibex1.root);

        var ibex2 = createHimalayanIbex();
        ibex2.root.scale.setScalar(0.84);
        scene.add(ibex2.root);

        // Camera — wide majestic Himalayan shot
        var camera = new THREE.PerspectiveCamera(48, 0.6, 0.1, 140);
        camera.position.set(0.3, 3.8, 15.2);
        camera.lookAt(0, 2.6, -7);

        return {
          scene: scene,
          camera: camera,
          animals: {
            snowLeopard: snowLeopard,
            ibex1: ibex1,
            ibex2: ibex2
          },
          snowPoints: snowPoints,
          snowVel: snowVel,
          snowCount: snowCount
        };
      }

      // ------------------------------------------------------------------
      // 2. ODISHA SCENE
      // ------------------------------------------------------------------
      function createOdishaScene() {
        var rng = createRng(2084);
        var scene = new THREE.Scene();
        scene.background = new THREE.Color(0x7c948f);
        scene.fog = new THREE.Fog(0x889e97, 16, 48);

        var skyTex = createSkyTexture(
          [
            [0.0, '#445860'],
            [0.36, '#657d82'],
            [0.72, '#91a6a1'],
            [1.0, '#aebfb7']
          ],
          'rgba(220, 236, 228, 0.28)',
          0.48,
          0.4,
          0.34
        );
        addSkyBackdrop(scene, skyTex);

        // Soft overcast cloudy lighting
        var hemi = new THREE.HemisphereLight(0xbed1c8, 0x2a3b20, 0.82);
        scene.add(hemi);
        var dirLight = new THREE.DirectionalLight(0xe4efe6, 0.68);
        dirLight.position.set(-10, 22, 16);
        scene.add(dirLight);

        // Moist green wetland & grassland terrain
        var terrain = buildTerrain(58, 52, 40, 36, odishaHeight, function (x, y, z, color) {
          if (y < -0.25) {
            color.setHex(0x4b4836); // wet muddy bed
          } else if (y < 0.06) {
            color.setHex(0x5d6140); // damp shoreline
          } else {
            var n = Math.sin(x * 0.48) * Math.cos(z * 0.42) * 0.5 + 0.5;
            if (n > 0.55) {
              color.setHex(0x2e5c26);
            } else {
              color.setHex(0x3f6e2d);
            }
          }
        });
        scene.add(terrain);

        // Calm wetland water body
        var waterGeo = new THREE.PlaneGeometry(58, 12, 1, 1);
        waterGeo.rotateX(-Math.PI / 2);
        var waterMat = new THREE.MeshStandardMaterial({
          color: 0x4b6e6d,
          roughness: 0.24,
          metalness: 0.16,
          transparent: true,
          opacity: 0.86
        });
        var waterMesh = new THREE.Mesh(waterGeo, waterMat);
        waterMesh.position.set(0, -0.32, -3.5);
        scene.add(waterMesh);

        // Subtle animated rain ripples on the water
        var ripples = [];
        var rippleGeo = new THREE.RingGeometry(0.14, 0.22, 14);
        rippleGeo.rotateX(-Math.PI / 2);
        for (var rp = 0; rp < 9; rp++) {
          var rMat = new THREE.MeshBasicMaterial({
            color: 0xd9e8e4,
            transparent: true,
            opacity: 0.42,
            depthWrite: false
          });
          var rMesh = new THREE.Mesh(rippleGeo, rMat);
          rMesh.position.set((rng() - 0.5) * 14, -0.3, -6 + rng() * 5.2);
          scene.add(rMesh);
          ripples.push({ mesh: rMesh, mat: rMat, phase: rng() });
        }

        // Deciduous sal-like trees (open airy layout — NOT dense jungle!)
        var trunkMat = new THREE.MeshStandardMaterial({
          color: 0x4d3a2c,
          roughness: 0.94,
          flatShading: true
        });
        var leafMat1 = new THREE.MeshStandardMaterial({
          color: 0x3b6e35,
          roughness: 0.88,
          flatShading: true
        });
        var leafMat2 = new THREE.MeshStandardMaterial({
          color: 0x528540,
          roughness: 0.86,
          flatShading: true
        });

        function addSalTree(x, z, scale) {
          var y = odishaHeight(x, z);
          var g = new THREE.Group();
          g.position.set(x, y - 0.1, z);
          var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 3.8 * scale, 6), trunkMat);
          trunk.position.y = 1.9 * scale;
          g.add(trunk);

          var crownOffsets = [
            [0, 4.1, 0, 1.85],
            [0.95, 3.6, 0.35, 1.25],
            [-0.9, 3.7, -0.3, 1.2],
            [0.2, 4.8, -0.45, 1.3]
          ];
          crownOffsets.forEach(function (co, idx) {
            var c = new THREE.Mesh(
              new THREE.IcosahedronGeometry(co[3] * scale * 0.72, 1),
              idx % 2 === 0 ? leafMat1 : leafMat2
            );
            c.scale.set(1.18, 0.76, 1.05);
            c.position.set(co[0] * scale, co[1] * scale, co[2] * scale);
            g.add(c);
          });
          scene.add(g);
        }

        var treePositions = [
          [-7.5, -9.8, 1.25],
          [-2.2, -13.5, 1.1],
          [5.6, -11.2, 1.3],
          [9.4, -7.8, 1.0],
          [-10.2, -5.0, 0.95],
          [11.8, -14.0, 1.45],
          [-13.0, -15.5, 1.4],
          [2.4, -17.5, 1.55]
        ];
        treePositions.forEach(function (tp) {
          addSalTree(tp[0], tp[1], tp[2]);
        });

        // Wetland reeds & grass clumps (InstancedMesh)
        var grassGeo = new THREE.ConeGeometry(0.08, 0.85, 4);
        grassGeo.translate(0, 0.425, 0);
        var grassMat = new THREE.MeshStandardMaterial({
          color: 0x628c45,
          roughness: 0.9,
          flatShading: true
        });
        var grassCount = 120;
        var grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
        var dummy = new THREE.Object3D();
        for (var g = 0; g < grassCount; g++) {
          var gx = (rng() - 0.5) * 20;
          var gz = -8.5 + rng() * 14.5;
          var gy = odishaHeight(gx, gz);
          var gs = 0.65 + rng() * 0.9;
          dummy.position.set(gx, gy - 0.05, gz);
          dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI, (rng() - 0.5) * 0.25);
          dummy.scale.set(0.8 + rng() * 0.8, gs, 0.8 + rng() * 0.8);
          dummy.updateMatrix();
          grassInst.setMatrixAt(g, dummy.matrix);
        }
        grassInst.instanceMatrix.needsUpdate = true;
        scene.add(grassInst);

        // Gentle falling monsoon rain (single draw call LineSegments!)
        var rainCount = 210;
        var rainPos = new Float32Array(rainCount * 6);
        var rainData = [];
        for (var r = 0; r < rainCount; r++) {
          var rx = (rng() - 0.5) * 24;
          var ry = rng() * 16;
          var rz = -12 + rng() * 24;
          rainData.push({ x: rx, y: ry, z: rz, speed: 12 + rng() * 5 });
          rainPos[r * 6] = rx;
          rainPos[r * 6 + 1] = ry;
          rainPos[r * 6 + 2] = rz;
          rainPos[r * 6 + 3] = rx - 0.08;
          rainPos[r * 6 + 4] = ry - 0.58;
          rainPos[r * 6 + 5] = rz;
        }
        var rainGeo = new THREE.BufferGeometry();
        rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
        var rainMat = new THREE.LineBasicMaterial({
          color: 0xd9e8e6,
          transparent: true,
          opacity: 0.44
        });
        var rainLines = new THREE.LineSegments(rainGeo, rainMat);
        scene.add(rainLines);

        // Animals: Asian elephant + 2 spotted deer + 5 distant birds
        var elephant = createAsianElephant({
          skinColor: 0x4e4a45,
          earColor: 0x423d39,
          scale: 0.78,
          tuskScale: 0.92
        });
        scene.add(elephant.root);

        var stag = createSpottedDeer(true);
        stag.root.scale.setScalar(0.92);
        scene.add(stag.root);

        var hind = createSpottedDeer(false);
        hind.root.scale.setScalar(0.84);
        scene.add(hind.root);

        var birds = [];
        for (var b = 0; b < 5; b++) {
          var bird = createBird(0x384245, 0.55 + rng() * 0.25);
          bird.group.position.set(-9 + b * 4.2, 6.2 + rng() * 2.2, -16 - rng() * 7);
          scene.add(bird.group);
          birds.push({
            obj: bird,
            baseY: bird.group.position.y,
            speed: 1.05 + rng() * 0.5,
            phase: rng() * Math.PI * 2
          });
        }

        // Camera — medium-wide wetland shot
        var camera = new THREE.PerspectiveCamera(48, 0.6, 0.1, 140);
        camera.position.set(-0.1, 3.6, 16.5);
        camera.lookAt(0, 1.75, -3.2);

        return {
          scene: scene,
          camera: camera,
          animals: {
            elephant: elephant,
            stag: stag,
            hind: hind,
            birds: birds
          },
          rainLines: rainLines,
          rainData: rainData,
          rainCount: rainCount,
          ripples: ripples
        };
      }

      // ------------------------------------------------------------------
      // 3. KERALA SCENE
      // ------------------------------------------------------------------
      function createKeralaScene() {
        var rng = createRng(3155);
        var scene = new THREE.Scene();
        scene.background = new THREE.Color(0x1b3426);
        scene.fog = new THREE.Fog(0x224231, 12, 42);

        var skyTex = createSkyTexture(
          [
            [0.0, '#1e3a2b'],
            [0.35, '#2f5940'],
            [0.72, '#5e8859'],
            [1.0, '#96b376']
          ],
          'rgba(255, 244, 185, 0.58)',
          0.62,
          0.26,
          0.32
        );
        addSkyBackdrop(scene, skyTex);

        // Warm filtered canopy sunlight + cool emerald forest bounce
        var hemi = new THREE.HemisphereLight(0x9bc482, 0x122112, 0.72);
        scene.add(hemi);
        var sun = new THREE.DirectionalLight(0xffeaa8, 1.12);
        sun.position.set(11, 22, 10);
        scene.add(sun);
        var fill = new THREE.DirectionalLight(0x4c7c66, 0.45);
        fill.position.set(-12, 8, 12);
        scene.add(fill);

        // Lush dark mossy rainforest terrain
        var terrain = buildTerrain(58, 52, 40, 36, keralaHeight, function (x, y, z, color) {
          if (y < 0.0) {
            color.setHex(0x2c3424); // dark wet stone/stream edge
          } else {
            var n = Math.sin(x * 0.58) * Math.cos(z * 0.54) * 0.5 + 0.5;
            if (n > 0.52) {
              color.setHex(0x244723);
            } else {
              color.setHex(0x32562a);
            }
          }
        });
        scene.add(terrain);

        // Winding clear tropical stream
        var streamGeo = new THREE.PlaneGeometry(3.4, 34, 1, 1);
        streamGeo.rotateX(-Math.PI / 2);
        var streamMat = new THREE.MeshStandardMaterial({
          color: 0x355e56,
          roughness: 0.18,
          metalness: 0.22,
          transparent: true,
          opacity: 0.88
        });
        var stream = new THREE.Mesh(streamGeo, streamMat);
        stream.position.set(2.2, -0.05, -2.5);
        stream.rotation.y = 0.28;
        scene.add(stream);

        // Tall tropical rainforest trees — denser & taller than Odisha!
        var barkMat = new THREE.MeshStandardMaterial({
          color: 0x3e2f23,
          roughness: 0.96,
          flatShading: true
        });
        var canopyDark = new THREE.MeshStandardMaterial({
          color: 0x1b4624,
          roughness: 0.88,
          flatShading: true
        });
        var canopyMid = new THREE.MeshStandardMaterial({
          color: 0x2b622c,
          roughness: 0.85,
          flatShading: true
        });
        var canopyBright = new THREE.MeshStandardMaterial({
          color: 0x458035,
          roughness: 0.82,
          flatShading: true
        });

        function addRainforestTree(x, z, height, radius, withBranchSide) {
          var y = keralaHeight(x, z);
          var g = new THREE.Group();
          g.position.set(x, y - 0.15, z);

          var trunk = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius * 1.1, height, 7), barkMat);
          trunk.position.y = height * 0.5;
          g.add(trunk);

          // Root flare buttresses
          var flare = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.9, height * 0.22, 6), barkMat);
          flare.position.y = height * 0.11;
          g.add(flare);

          // Layered lush canopy clusters
          var layers = [
            [0, height + 0.2, 0, radius * 5.2, canopyMid],
            [radius * 2.5, height - 0.8, radius * 1.1, radius * 3.8, canopyBright],
            [-radius * 2.2, height - 0.6, -radius * 0.9, radius * 4.0, canopyDark]
          ];
          layers.forEach(function (ly) {
            var leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(ly[3], 1), ly[4]);
            leaf.scale.set(1.25, 0.72, 1.15);
            leaf.position.set(ly[0], ly[1], ly[2]);
            g.add(leaf);
          });

          // Optional strong low-mid branch for Malabar giant squirrels
          if (withBranchSide !== 0) {
            var bLen = 2.6;
            var branch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, bLen, 5), barkMat);
            branch.rotation.z = Math.PI / 2 * (withBranchSide > 0 ? -1 : 1) * 0.92;
            branch.position.set(withBranchSide * bLen * 0.45, 3.25, 0.25);
            g.add(branch);
          }

          scene.add(g);
          return g;
        }

        // Foreground framing hero trunks (left & right branches hold the squirrels)
        addRainforestTree(-3.45, 2.2, 8.8, 0.36, 1);
        addRainforestTree(3.65, 1.4, 9.2, 0.38, -1);

        // Dense mid- and background tropical wall
        var deepTrees = [
          [-7.5, -2.5, 9.5, 0.46],
          [-5.4, -7.2, 10.6, 0.48],
          [-2.8, -11.5, 11.4, 0.52],
          [0.6, -13.2, 11.8, 0.54],
          [4.2, -10.8, 10.9, 0.48],
          [7.4, -5.8, 9.8, 0.46],
          [8.8, -11.6, 11.2, 0.5],
          [-9.6, -9.8, 10.4, 0.5],
          [2.4, -18.0, 12.6, 0.58],
          [-4.8, -17.5, 12.2, 0.56],
          [-11.2, -15.2, 11.6, 0.54],
          [9.8, -16.5, 12.0, 0.55]
        ];
        deepTrees.forEach(function (t) {
          addRainforestTree(t[0], t[1], t[2], t[3], 0);
        });

        // Layered ferns & broad-leaf tropical plants (InstancedMesh)
        var fernGeo = new THREE.ConeGeometry(0.45, 1.25, 5);
        fernGeo.scale(1.2, 1.0, 0.25);
        fernGeo.rotateX(Math.PI * 0.36);
        var fernMat = new THREE.MeshStandardMaterial({
          color: 0x3b7c32,
          roughness: 0.78,
          flatShading: true
        });
        var fernCount = 140;
        var fernInst = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
        var dummy = new THREE.Object3D();
        for (var f = 0; f < fernCount; f++) {
          var fx = (rng() - 0.5) * 18;
          var fz = -9.5 + rng() * 16.5;
          // Leave central walking clearing for elephant slightly open
          if (Math.abs(fx) < 2.2 && fz > -1.0 && fz < 4.8) continue;
          var fy = keralaHeight(fx, fz);
          var fs = 0.65 + rng() * 1.1;
          dummy.position.set(fx, fy + 0.16 * fs, fz);
          dummy.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
          dummy.scale.setScalar(fs);
          dummy.updateMatrix();
          fernInst.setMatrixAt(f, dummy.matrix);
        }
        fernInst.instanceMatrix.needsUpdate = true;
        scene.add(fernInst);

        // Filtered warm sunbeams through the canopy (lightweight additive planes)
        var rayTex = createGodRayTexture();
        var rayMat = new THREE.MeshBasicMaterial({
          map: rayTex,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide
        });
        var raySpecs = [
          { x: -1.4, y: 6.2, z: -2.0, w: 3.4, h: 15.0, rz: -0.28 },
          { x: 1.8, y: 6.5, z: -5.2, w: 4.0, h: 16.0, rz: -0.24 },
          { x: 3.6, y: 6.0, z: -1.2, w: 2.8, h: 14.0, rz: -0.3 }
        ];
        var godRays = [];
        raySpecs.forEach(function (rs) {
          var m = new THREE.Mesh(new THREE.PlaneGeometry(rs.w, rs.h), rayMat.clone());
          m.position.set(rs.x, rs.y, rs.z);
          m.rotation.z = rs.rz;
          scene.add(m);
          godRays.push(m);
        });

        // Subtle golden forest pollen/mist motes
        var moteCount = 65;
        var motePos = new Float32Array(moteCount * 3);
        var moteVel = [];
        for (var mp = 0; mp < moteCount; mp++) {
          motePos[mp * 3] = (rng() - 0.5) * 14;
          motePos[mp * 3 + 1] = 0.8 + rng() * 7.5;
          motePos[mp * 3 + 2] = -7 + rng() * 14;
          moteVel.push({ phase: rng() * Math.PI * 2, speed: 0.3 + rng() * 0.4 });
        }
        var moteGeo = new THREE.BufferGeometry();
        moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
        var moteMat = new THREE.PointsMaterial({
          color: 0xfff3b8,
          size: 0.11,
          transparent: true,
          opacity: 0.55,
          depthWrite: false
        });
        var motes = new THREE.Points(moteGeo, moteMat);
        scene.add(motes);

        // Animals: Asian elephant bull + 2 Malabar giant squirrels + 4 distant birds
        var elephant = createAsianElephant({
          skinColor: 0x3f3d39,
          earColor: 0x33302c,
          scale: 0.78,
          tuskScale: 1.15
        });
        scene.add(elephant.root);

        var squirrel1 = createMalabarGiantSquirrel();
        var sq1BaseY = keralaHeight(-3.45, 2.2) + 3.26;
        squirrel1.root.position.set(-1.95, sq1BaseY, 2.45);
        squirrel1.root.rotation.y = Math.PI * 0.35;
        squirrel1.root.scale.setScalar(1.18);
        scene.add(squirrel1.root);

        var squirrel2 = createMalabarGiantSquirrel();
        var sq2BaseY = keralaHeight(3.65, 1.4) + 3.26;
        squirrel2.root.position.set(2.15, sq2BaseY, 1.65);
        squirrel2.root.rotation.y = -Math.PI * 0.42;
        squirrel2.root.scale.setScalar(1.12);
        scene.add(squirrel2.root);

        var birds = [];
        for (var b = 0; b < 4; b++) {
          var bird = createBird(0xe8e09e, 0.5 + rng() * 0.2);
          bird.group.position.set(-6 + b * 4.0, 5.6 + rng() * 1.8, -11 - rng() * 5);
          scene.add(bird.group);
          birds.push({
            obj: bird,
            baseY: bird.group.position.y,
            speed: 0.85 + rng() * 0.4,
            phase: rng() * Math.PI * 2
          });
        }

        // Camera — medium-wide forest depth shot
        var camera = new THREE.PerspectiveCamera(50, 0.6, 0.1, 140);
        camera.position.set(0.2, 3.25, 16.0);
        camera.lookAt(0, 2.0, -3.2);

        return {
          scene: scene,
          camera: camera,
          animals: {
            elephant: elephant,
            squirrel1: squirrel1,
            squirrel2: squirrel2,
            birds: birds
          },
          godRays: godRays,
          motes: motes,
          moteVel: moteVel,
          moteCount: moteCount
        };
      }

      // ------------------------------------------------------------------
      // Panel Animation Functions (independent, delta-time grounded)
      // ------------------------------------------------------------------
      function animateLadakhAnimals(time, dt) {
        var ld = ladakh;
        var a = ld.animals;

        // 1. Snow leopard slow stealthy prowl along a continuous figure-oval trail
        var t = time * 0.22;
        var lx = Math.sin(t) * 3.1;
        var lz = 2.6 + Math.sin(t * 2) * 0.55;
        var dx = Math.cos(t) * 3.1 * 0.22;
        var dz = Math.cos(t * 2) * 0.55 * 0.44;
        var ly = ladakhHeight(lx, lz);
        a.snowLeopard.root.position.set(lx, ly, lz);
        a.snowLeopard.root.rotation.y = Math.atan2(dx, dz);

        var speed = Math.hypot(dx, dz);
        a.snowLeopard.walkPhase += speed * dt * 4.4;
        var wp = a.snowLeopard.walkPhase;

        // Diagonal stalking gait
        var sl = a.snowLeopard.legs;
        sl.fl.hip.rotation.x = Math.sin(wp) * 0.46;
        sl.fl.knee.rotation.x = Math.max(0, -Math.cos(wp)) * 0.42;
        sl.br.hip.rotation.x = Math.sin(wp + 0.3) * 0.46;
        sl.br.knee.rotation.x = Math.max(0, -Math.cos(wp + 0.3)) * 0.42;

        sl.fr.hip.rotation.x = Math.sin(wp + Math.PI) * 0.46;
        sl.fr.knee.rotation.x = Math.max(0, -Math.cos(wp + Math.PI)) * 0.42;
        sl.bl.hip.rotation.x = Math.sin(wp + Math.PI + 0.3) * 0.46;
        sl.bl.knee.rotation.x = Math.max(0, -Math.cos(wp + Math.PI + 0.3)) * 0.42;

        a.snowLeopard.bodyGroup.position.y = Math.abs(Math.sin(wp)) * 0.055;
        a.snowLeopard.headPivot.rotation.y = Math.sin(time * 0.72) * 0.22;
        a.snowLeopard.headPivot.rotation.x = 0.08 + Math.sin(time * 1.1) * 0.05;

        // Flowing thick snow leopard tail S-curve
        a.snowLeopard.tail[0].rotation.y = Math.sin(time * 1.25) * 0.34;
        a.snowLeopard.tail[1].rotation.y = Math.sin(time * 1.25 - 0.85) * 0.42;
        a.snowLeopard.tail[2].rotation.y = Math.sin(time * 1.25 - 1.55) * 0.46;
        a.snowLeopard.tail[2].rotation.x = Math.sin(time * 0.9) * 0.14;

        // 2. Ibex 1 walking gently across midground ledge
        var it = time * 0.16 + 0.5;
        var i1x = -2.2 + Math.sin(it) * 2.1;
        var i1z = -4.2 + Math.cos(it * 0.5) * 0.6;
        var i1dx = Math.cos(it) * 2.1 * 0.16;
        var i1dz = -Math.sin(it * 0.5) * 0.6 * 0.08;
        a.ibex1.root.position.set(i1x, ladakhHeight(i1x, i1z), i1z);
        a.ibex1.root.rotation.y = Math.atan2(i1dx, i1dz);
        a.ibex1.walkPhase += dt * 2.9;
        var iw = a.ibex1.walkPhase;
        a.ibex1.legs.fl.rotation.x = Math.sin(iw) * 0.32;
        a.ibex1.legs.br.rotation.x = Math.sin(iw) * 0.32;
        a.ibex1.legs.fr.rotation.x = Math.sin(iw + Math.PI) * 0.32;
        a.ibex1.legs.bl.rotation.x = Math.sin(iw + Math.PI) * 0.32;
        a.ibex1.headPivot.rotation.y = Math.sin(time * 0.85) * 0.25;
        a.ibex1.tail.rotation.x = -0.6 + Math.sin(time * 3.0) * 0.18;

        // 3. Ibex 2 alert sentinel on higher right ledge
        var i2x = 3.2;
        var i2z = -5.6;
        a.ibex2.root.position.set(i2x, ladakhHeight(i2x, i2z), i2z);
        a.ibex2.root.rotation.y = -0.85 + Math.sin(time * 0.4) * 0.12;
        a.ibex2.headPivot.rotation.y = Math.sin(time * 0.65 + 1.4) * 0.36;
        a.ibex2.headPivot.rotation.x = Math.sin(time * 0.5) > 0.45 ? 0.32 : 0.0;
        a.ibex2.tail.rotation.z = Math.sin(time * 2.8) * 0.14;

        // 4. Drifting cold snow particles
        var sAttr = ld.snowPoints.geometry.attributes.position;
        for (var i = 0; i < ld.snowCount; i++) {
          var v = ld.snowVel[i];
          var sy = sAttr.getY(i) - v.speed * dt;
          var sx = sAttr.getX(i) + Math.sin(time * 0.7 + v.phase) * v.drift * dt;
          if (sy < -0.2) {
            sy = 14.5;
            sx = ((i * 1.73) % 24) - 12;
          }
          sAttr.setXY(i, sx, sy);
        }
        sAttr.needsUpdate = true;

        // Gentle documentary camera breathing
        ld.camera.position.x = 0.3 + Math.sin(time * 0.12) * 0.6;
        ld.camera.lookAt(0, 2.6, -7);
      }

      function animateOdishaAnimals(time, dt) {
        var od = odisha;
        var a = od.animals;

        // 1. Asian Elephant walking slowly along the lush wetland bank
        var et = time * 0.14;
        var ex = Math.sin(et) * 2.6 - 0.5;
        var ez = 2.0 + Math.cos(et) * 0.9;
        var edx = Math.cos(et) * 2.6 * 0.14;
        var edz = -Math.sin(et) * 0.9 * 0.14;
        var ey = odishaHeight(ex, ez);
        a.elephant.root.position.set(ex, ey, ez);
        a.elephant.root.rotation.y = Math.atan2(edx, edz);

        var espeed = Math.hypot(edx, edz);
        a.elephant.walkPhase += espeed * dt * 4.5;
        var ep = a.elephant.walkPhase;
        var el = a.elephant.legs;
        el.fl.hip.rotation.x = Math.sin(ep) * 0.28;
        el.fl.knee.rotation.x = Math.max(0, -Math.cos(ep)) * 0.24;
        el.br.hip.rotation.x = Math.sin(ep + 0.2) * 0.28;
        el.br.knee.rotation.x = Math.max(0, -Math.cos(ep + 0.2)) * 0.24;

        el.fr.hip.rotation.x = Math.sin(ep + Math.PI) * 0.28;
        el.fr.knee.rotation.x = Math.max(0, -Math.cos(ep + Math.PI)) * 0.24;
        el.bl.hip.rotation.x = Math.sin(ep + Math.PI + 0.2) * 0.28;
        el.bl.knee.rotation.x = Math.max(0, -Math.cos(ep + Math.PI + 0.2)) * 0.24;

        // Heavy subtle weight shift
        a.elephant.bodyGroup.position.y = Math.abs(Math.sin(ep)) * 0.06;
        a.elephant.bodyGroup.rotation.z = Math.sin(ep) * 0.025;
        // Natural ear flapping
        var earFlap = Math.sin(time * 1.4) * 0.22;
        a.elephant.leftEar.rotation.y = 0.22 + earFlap;
        a.elephant.rightEar.rotation.y = -0.22 - earFlap;
        // Expressive trunk curl & swing
        a.elephant.trunk[0].rotation.x = -0.15 + Math.sin(time * 0.9) * 0.16;
        a.elephant.trunk[1].rotation.x = 0.12 + Math.sin(time * 0.9 - 0.5) * 0.2;
        a.elephant.trunk[2].rotation.x = 0.2 + Math.sin(time * 0.9 - 1.0) * 0.26;
        a.elephant.trunk[3].rotation.x = 0.28 + Math.sin(time * 0.9 - 1.4) * 0.28;
        a.elephant.trunk[0].rotation.z = Math.sin(time * 0.65) * 0.12;
        a.elephant.tail.rotation.z = Math.sin(time * 2.1) * 0.18;

        // 2. Spotted Deer (stag walking gracefully near water edge)
        var dt1 = time * 0.24 + 0.3;
        var sx = 1.9 + Math.sin(dt1) * 1.0;
        var sz = 0.35 + Math.cos(dt1 * 0.5) * 0.45;
        var sdx = Math.cos(dt1) * 1.0 * 0.24;
        var sdz = -Math.sin(dt1 * 0.5) * 0.45 * 0.12;
        a.stag.root.position.set(sx, odishaHeight(sx, sz), sz);
        a.stag.root.rotation.y = Math.atan2(sdx, sdz);
        a.stag.walkPhase += Math.hypot(sdx, sdz) * dt * 7.0;
        var sp = a.stag.walkPhase;
        a.stag.legs.fl.rotation.x = Math.sin(sp) * 0.36;
        a.stag.legs.br.rotation.x = Math.sin(sp) * 0.36;
        a.stag.legs.fr.rotation.x = Math.sin(sp + Math.PI) * 0.36;
        a.stag.legs.bl.rotation.x = Math.sin(sp + Math.PI) * 0.36;
        a.stag.headPivot.rotation.y = Math.sin(time * 1.1) * 0.26;
        a.stag.leftEar.rotation.z = -0.85 + Math.sin(time * 3.8) * 0.14;
        a.stag.rightEar.rotation.z = 0.85 - Math.sin(time * 3.8 + 0.4) * 0.14;

        // 3. Spotted Deer (hind grazing peacefully with natural head lifts)
        var hx = -1.95;
        var hz = 4.2;
        a.hind.root.position.set(hx, odishaHeight(hx, hz), hz);
        a.hind.root.rotation.y = 1.05;
        var grazeWave = Math.sin(time * 0.55) * 0.5 + 0.5;
        a.hind.neckPivot.rotation.x = lerp(0.05, 0.92, grazeWave);
        a.hind.headPivot.rotation.x = lerp(-0.05, -0.35, grazeWave);
        a.hind.headPivot.rotation.y = Math.sin(time * 1.3) * 0.18;
        a.hind.tail.rotation.x = -0.7 + Math.sin(time * 4.0) * 0.2;

        // 4. Distant monsoon birds
        a.birds.forEach(function (b) {
          b.obj.group.position.x += b.speed * dt;
          if (b.obj.group.position.x > 13) b.obj.group.position.x = -13;
          b.obj.group.position.y = b.baseY + Math.sin(time * 2.2 + b.phase) * 0.25;
          var flap = Math.sin(time * 6.5 + b.phase) * 0.52;
          b.obj.leftWing.rotation.z = -flap;
          b.obj.rightWing.rotation.z = flap;
        });

        // 5. Continuous gentle rainfall
        var rAttr = od.rainLines.geometry.attributes.position;
        for (var i = 0; i < od.rainCount; i++) {
          var rd = od.rainData[i];
          rd.y -= rd.speed * dt;
          rd.x -= 0.7 * dt;
          if (rd.y < -0.5) {
            rd.y = 15.5;
            rd.x = ((i * 2.31) % 24) - 12;
          }
          rAttr.setXYZ(i * 2, rd.x, rd.y, rd.z);
          rAttr.setXYZ(i * 2 + 1, rd.x - 0.08, rd.y - 0.58, rd.z);
        }
        rAttr.needsUpdate = true;

        // 6. Rain ripples expanding across water
        od.ripples.forEach(function (rp) {
          rp.phase = (rp.phase + dt * 0.65) % 1;
          var s = 0.4 + rp.phase * 2.8;
          rp.mesh.scale.setScalar(s);
          rp.mat.opacity = (1 - rp.phase) * 0.36;
        });

        // Gentle documentary camera drift
        od.camera.position.x = -0.1 + Math.sin(time * 0.1 + 1.2) * 0.55;
        od.camera.lookAt(0, 1.75, -3.2);
      }

      function animateKeralaAnimals(time, dt) {
        var ke = kerala;
        var a = ke.animals;

        // 1. Heavy, grounded Asian Elephant walking deep under the rainforest canopy
        var kt = time * 0.125 - 0.45;
        var kx = Math.sin(kt) * 1.9 - 0.1;
        var kz = 2.2 + Math.cos(kt) * 0.7;
        var kdx = Math.cos(kt) * 1.9 * 0.125;
        var kdz = -Math.sin(kt) * 0.7 * 0.125;
        var ky = keralaHeight(kx, kz);
        a.elephant.root.position.set(kx, ky, kz);
        a.elephant.root.rotation.y = Math.atan2(kdx, kdz);

        var kspeed = Math.hypot(kdx, kdz);
        a.elephant.walkPhase += kspeed * dt * 4.8;
        var kp = a.elephant.walkPhase;
        var kl = a.elephant.legs;
        kl.fl.hip.rotation.x = Math.sin(kp) * 0.27;
        kl.fl.knee.rotation.x = Math.max(0, -Math.cos(kp)) * 0.24;
        kl.br.hip.rotation.x = Math.sin(kp + 0.25) * 0.27;
        kl.br.knee.rotation.x = Math.max(0, -Math.cos(kp + 0.25)) * 0.24;

        kl.fr.hip.rotation.x = Math.sin(kp + Math.PI) * 0.27;
        kl.fr.knee.rotation.x = Math.max(0, -Math.cos(kp + Math.PI)) * 0.24;
        kl.bl.hip.rotation.x = Math.sin(kp + Math.PI + 0.25) * 0.27;
        kl.bl.knee.rotation.x = Math.max(0, -Math.cos(kp + Math.PI + 0.25)) * 0.24;

        a.elephant.bodyGroup.position.y = Math.abs(Math.sin(kp)) * 0.055;
        a.elephant.bodyGroup.rotation.z = Math.sin(kp) * 0.028;

        var flap = Math.sin(time * 1.15 + 0.5) * 0.26;
        a.elephant.leftEar.rotation.y = 0.22 + flap;
        a.elephant.rightEar.rotation.y = -0.22 - flap;

        a.elephant.trunk[0].rotation.x = -0.18 + Math.sin(time * 0.8 + 1.0) * 0.18;
        a.elephant.trunk[1].rotation.x = 0.16 + Math.sin(time * 0.8 + 0.4) * 0.22;
        a.elephant.trunk[2].rotation.x = 0.24 + Math.sin(time * 0.8 - 0.1) * 0.25;
        a.elephant.trunk[3].rotation.x = 0.3 + Math.sin(time * 0.8 - 0.6) * 0.28;
        a.elephant.trunk[0].rotation.z = Math.sin(time * 0.58) * 0.14;
        a.elephant.tail.rotation.z = Math.sin(time * 1.9 + 0.4) * 0.2;

        // 2. Malabar Giant Squirrel 1 (left branch — lively foraging & tail wave)
        a.squirrel1.headPivot.rotation.y = Math.sin(time * 1.8) * 0.42;
        a.squirrel1.headPivot.rotation.x = Math.sin(time * 1.3) * 0.15;
        a.squirrel1.tailPivot.rotation.x = Math.sin(time * 2.1) * 0.24;
        a.squirrel1.tailTipPivot.rotation.x = Math.sin(time * 2.1 - 0.7) * 0.32;
        a.squirrel1.bodyGroup.position.y = Math.abs(Math.sin(time * 2.4)) * 0.03;

        // 3. Malabar Giant Squirrel 2 (right branch — alert look-around)
        a.squirrel2.headPivot.rotation.y = Math.sin(time * 1.5 + 2.1) * 0.48;
        a.squirrel2.headPivot.rotation.x = -0.06 + Math.sin(time * 1.1) * 0.14;
        a.squirrel2.tailPivot.rotation.x = Math.sin(time * 1.9 + 1.2) * 0.26;
        a.squirrel2.tailTipPivot.rotation.x = Math.sin(time * 1.9 + 0.5) * 0.3;
        a.squirrel2.bodyGroup.position.y = Math.abs(Math.sin(time * 2.1 + 1.4)) * 0.025;

        // 4. Distant forest birds gliding through canopy light
        a.birds.forEach(function (b) {
          b.obj.group.position.x -= b.speed * dt;
          if (b.obj.group.position.x < -11) b.obj.group.position.x = 11;
          b.obj.group.position.y = b.baseY + Math.sin(time * 2.0 + b.phase) * 0.22;
          var bf = Math.sin(time * 6.0 + b.phase) * 0.48;
          b.obj.leftWing.rotation.z = -bf;
          b.obj.rightWing.rotation.z = bf;
        });

        // 5. Shimmering sunlight shafts
        ke.godRays.forEach(function (ray, idx) {
          ray.material.opacity = 0.3 + Math.sin(time * 0.45 + idx * 1.6) * 0.12;
        });

        // 6. Gentle sunlit forest motes
        var mAttr = ke.motes.geometry.attributes.position;
        for (var m = 0; m < ke.moteCount; m++) {
          var mv = ke.moteVel[m];
          mAttr.setY(m, mAttr.getY(m) + Math.sin(time * mv.speed + mv.phase) * 0.08 * dt);
          mAttr.setX(m, mAttr.getX(m) + Math.cos(time * 0.4 + mv.phase) * 0.06 * dt);
        }
        mAttr.needsUpdate = true;

        // Subtle documentary camera sway
        ke.camera.position.x = 0.2 + Math.sin(time * 0.11 + 2.4) * 0.5;
        ke.camera.lookAt(0, 2.0, -3.2);
      }

      // ------------------------------------------------------------------

export function createRegionalBiodiversity() {
  sharedShadowTex ??= createShadowBlobTexture();
  sharedShadowTex.userData.shared = true;
  ladakh = createLadakhScene();
  odisha = createOdishaScene();
  kerala = createKeralaScene();
  let elapsed = 0;
  let disposed = false;
  const views = [ladakh, odisha, kerala].map(({ scene, camera }, index) => ({
    scene, camera, id: ['ladakh', 'odisha', 'kerala'][index]
  }));
  return {
    views,
    update(dt) {
      if (disposed) return;
      const safeDt = Math.max(0, Math.min(dt, 0.1));
      elapsed += safeDt;
      animateLadakhAnimals(elapsed, safeDt);
      animateOdishaAnimals(elapsed, safeDt);
      animateKeralaAnimals(elapsed, safeDt);
    },
    reset() {
      if (disposed) return;
      elapsed = 0;
      animateLadakhAnimals(0, 0);
      animateOdishaAnimals(0, 0);
      animateKeralaAnimals(0, 0);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const view of views) {
        view.scene.background?.isTexture && view.scene.background.dispose();
        disposeGeneratedModel(view.scene);
        view.scene.clear();
      }
      ladakh = odisha = kerala = null;
    }
  };
}
