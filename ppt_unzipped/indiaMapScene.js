/**
 * India map geometry and location marker coordinates extracted from the
 * original Gemini Three.js map. No second renderer, controls, or RAF loop.
 */
import * as THREE from 'three';
import { getLabelTexture } from './labelFactory.js';
import { disposeGeneratedModel } from './sourceModelUtils.js';

        const CENTER_LON = 82.5;
        const CENTER_LAT = 21.5;
        const MAP_BOUNDS = { scale: 0.42 };

        export const MAINLAND_INDIA_COORDS = [
            [77.4, 35.5], [79.8, 34.8], [80.9, 30.8], [83.5, 29.8], [86.8, 28.1],
            [88.1, 27.9], [89.4, 27.3], [91.8, 27.8], [94.2, 28.6], [96.6, 28.2],
            [97.1, 27.2], [95.4, 25.4], [94.6, 23.6], [93.2, 22.1], [91.9, 23.2],
            [91.4, 24.4], [89.9, 25.3], [88.9, 26.2], [88.2, 25.4], [88.5, 23.5],
            [88.9, 22.0], [87.6, 21.6], [86.8, 20.7], [85.3, 19.3], [83.4, 17.7],
            [81.3, 16.3], [80.2, 13.1], [79.8, 10.3], [77.6, 8.1],  [76.4, 8.8],
            [75.3, 12.6], [74.3, 15.1], [73.0, 18.8], [72.6, 20.9], [70.4, 20.9],
            [69.0, 22.4], [68.4, 23.6], [70.8, 24.4], [71.5, 26.8], [73.8, 28.6],
            [75.8, 30.9], [74.6, 32.5], [75.8, 34.2]
        ];

        export const ANDAMAN_NICOBAR_ISLANDS = [
            [[92.7, 13.2], [93.0, 12.6], [92.7, 11.7], [92.4, 12.4]],
            [[92.9, 11.5], [93.1, 10.6], [92.7, 10.5], [92.6, 11.2]],
            [[93.8, 9.2],  [94.0, 8.0],  [93.6, 7.0],  [93.4, 8.2]]
        ];

        export const LAKSHADWEEP_ISLANDS = [
            [[72.6, 11.6], [72.8, 11.4], [72.6, 11.2], [72.4, 11.4]],
            [[72.2, 10.8], [72.4, 10.6], [72.2, 10.4], [72.0, 10.6]],
            [[73.0, 10.1], [73.2, 9.9],  [73.0, 9.7],  [72.8, 9.9]]
        ];

        // Key states, mountain ranges, biodiversity hotspots & reserves (North to South)
        export const LOCATION_MARKERS = [
            {
                id: 'ladakh',
                label: 'LADAKH',
                lon: 77.58,
                lat: 34.15,
                color: 0x7dd3fc,
                calloutId: 'callout-ladakh',
                calloutOffset: { x: 26, y: -14 }
            },
            {
                id: 'himalaya',
                label: 'HIMALAYA',
                lon: 88.20,
                lat: 28.10,
                color: 0xa5b4fc,
                calloutId: 'callout-himalaya',
                calloutOffset: { x: 26, y: -14 }
            },
            {
                id: 'sundarbans',
                label: 'SUNDARBANS',
                lon: 89.00,
                lat: 21.95,
                color: 0x67e8f9,
                calloutId: 'callout-sundarbans',
                calloutOffset: { x: 26, y: -4 }
            },
            {
                id: 'chhattisgarh',
                label: 'CHHATTISGARH',
                lon: 81.86,
                lat: 21.27,
                color: 0xbef264,
                calloutId: 'callout-chhattisgarh',
                calloutOffset: { x: -168, y: -6 }
            },
            {
                id: 'odisha',
                label: 'ODISHA',
                lon: 85.09,
                lat: 20.29,
                color: 0x5eead4,
                calloutId: 'callout-odisha',
                calloutOffset: { x: 28, y: 4 }
            },
            {
                id: 'western-ghats',
                label: 'WESTERN GHATS',
                lon: 74.60,
                lat: 15.20,
                color: 0xfcd34d,
                calloutId: 'callout-western-ghats',
                calloutOffset: { x: -172, y: 0 }
            },
            {
                id: 'kerala',
                label: 'KERALA',
                lon: 76.27,
                lat: 10.15,
                color: 0x34d399,
                calloutId: 'callout-kerala',
                calloutOffset: { x: -158, y: 12 }
            }
        ];



function geoToScene(lon, lat) {
  const cosLat = Math.cos(THREE.MathUtils.degToRad(CENTER_LAT));
  return { x: (lon - CENTER_LON) * MAP_BOUNDS.scale * cosLat, z: -(lat - CENTER_LAT) * MAP_BOUNDS.scale };
}

function buildShapeFromGeoCoords(coords) {
  const shape = new THREE.Shape();
  coords.forEach(([lon, lat], index) => {
    const { x, z } = geoToScene(lon, lat);
    if (index === 0) shape.moveTo(x, -z); else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

function buildBorderLineFromGeoCoords(coords, y, color, opacity = 0.85) {
  const points = coords.map(([lon, lat]) => { const p = geoToScene(lon, lat); return new THREE.Vector3(p.x, y, p.z); });
  points.push(points[0].clone());
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
}

export function createIndiaMapExperience() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070d16);
  scene.add(new THREE.HemisphereLight(0x9ec5b8, 0x0b1320, 0.95));
  const key = new THREE.DirectionalLight(0xe6f2ff, 0.75); key.position.set(4, 16, 6); scene.add(key);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
  const cameraHome = new THREE.Vector3(0, 18.2, 1.4);
  const targetHome = new THREE.Vector3(0, 0, 0);
  camera.position.copy(cameraHome); camera.lookAt(targetHome);
  const cameraTarget = { position: cameraHome.clone(), look: targetHome.clone() };
  const mapGroup = new THREE.Group(); mapGroup.name = 'GeminiIndiaMap'; scene.add(mapGroup);
  const graticule = new THREE.Group();
  const gridMat = new THREE.LineBasicMaterial({ color: 0x1e334d, transparent: true, opacity: 0.28 });
  for (let lon = 68; lon <= 98; lon += 4) { const a=geoToScene(lon,6),b=geoToScene(lon,37); graticule.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x,-0.04,a.z),new THREE.Vector3(b.x,-0.04,b.z)]),gridMat)); }
  for (let lat = 8; lat <= 36; lat += 4) { const a=geoToScene(67,lat),b=geoToScene(98,lat); graticule.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x,-0.04,a.z),new THREE.Vector3(b.x,-0.04,b.z)]),gridMat)); }
  scene.add(graticule);
  const landMat = new THREE.MeshStandardMaterial({ color: 0x2c5e42, roughness: 0.85, metalness: 0.05, flatShading: true, transparent: true, opacity: 0 });
  const islandMat = new THREE.MeshStandardMaterial({ color: 0x356c4c, roughness: 0.85, metalness: 0.05, flatShading: true, transparent: true, opacity: 0 });
  const borderMats = [];
  const options = { depth: 0.14, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.03, bevelThickness: 0.03 };
  const mainland = new THREE.Mesh(new THREE.ExtrudeGeometry(buildShapeFromGeoCoords(MAINLAND_INDIA_COORDS), options), landMat); mainland.geometry.rotateX(-Math.PI/2); mapGroup.add(mainland);
  const outline = buildBorderLineFromGeoCoords(MAINLAND_INDIA_COORDS, 0.18, 0x86efac, 0); borderMats.push(outline.material); mapGroup.add(outline);
  const glow = buildBorderLineFromGeoCoords(MAINLAND_INDIA_COORDS, 0.15, 0x38bdf8, 0); glow.scale.set(1.006,1,1.006); borderMats.push(glow.material); mapGroup.add(glow);
  for (const coords of [...ANDAMAN_NICOBAR_ISLANDS, ...LAKSHADWEEP_ISLANDS]) {
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(buildShapeFromGeoCoords(coords), { depth: 0.11, bevelEnabled: false }), islandMat); mesh.geometry.rotateX(-Math.PI/2); mapGroup.add(mesh);
    const line = buildBorderLineFromGeoCoords(coords, 0.13, 0x86efac, 0); borderMats.push(line.material); mapGroup.add(line);
  }
  const markers = LOCATION_MARKERS.map((spec, index) => {
    const p=geoToScene(spec.lon,spec.lat), group=new THREE.Group(); group.name=`IndiaMarker_${spec.id}`; group.position.set(p.x,0.18,p.z);
    const dotMat=new THREE.MeshBasicMaterial({color:spec.color,transparent:true,opacity:0});
    const dot=new THREE.Mesh(new THREE.SphereGeometry(0.14,12,10),dotMat); dot.position.y=0.08; group.add(dot);
    const ringMat=new THREE.MeshBasicMaterial({color:spec.color,transparent:true,opacity:0,side:THREE.DoubleSide});
    const ring=new THREE.Mesh(new THREE.RingGeometry(0.18,0.28,24),ringMat); ring.rotation.x=-Math.PI/2; ring.position.y=0.02; group.add(ring);
    const stemMat=new THREE.LineBasicMaterial({color:spec.color,transparent:true,opacity:0});
    const stem=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,0.08,0),new THREE.Vector3(0,0.55,0)]),stemMat); group.add(stem);
    const labelMap=getLabelTexture(spec.label,{width:360,height:84,font:'700 34px Inter, system-ui, sans-serif',color:'#f4f7f1',letterSpacing:'3px'});
    const label=new THREE.Sprite(new THREE.SpriteMaterial({map:labelMap,transparent:true,opacity:0,depthWrite:false}));
    label.position.set(index===3?-1.2:0,0.84,index===3?0.2:0); label.scale.set(2.5,0.58,1); group.add(label);
    mapGroup.add(group);
    return {spec,group,dotMat,ringMat,ring,stemMat,label,anchor:new THREE.Vector3(p.x,0.62,p.z),reveal:0,target:0};
  });
  let elapsed=0, fill=0, border=0, focused=null, disposed=false;
  return {
    scene,camera,markers,
    update(dt) {
      if(disposed)return; const safe=Math.max(0,Math.min(dt,0.1)); elapsed+=safe;
      const landTarget=elapsed>0.25?0.92:0; const borderTarget=elapsed>1.0?0.88:0;
      fill=THREE.MathUtils.damp(fill,landTarget,3.2,safe); border=THREE.MathUtils.damp(border,borderTarget,3.8,safe);
      landMat.opacity=fill; islandMat.opacity=fill;
      borderMats.forEach((mat,i)=>mat.opacity=i===1?border*0.35:border);
      for(let i=0;i<markers.length;i++){ const m=markers[i]; if(elapsed>1.8+i*0.18)m.target=1; m.reveal=THREE.MathUtils.damp(m.reveal,m.target,5,safe); m.dotMat.opacity=m.reveal*0.95; m.stemMat.opacity=m.reveal*0.65; m.label.material.opacity=m.reveal; m.ring.scale.setScalar(1+0.18*Math.sin(elapsed*2.4+i*1.1)); m.ringMat.opacity=m.reveal*(0.36+0.14*Math.sin(elapsed*2.4+i*1.1)); }
      camera.position.x=THREE.MathUtils.damp(camera.position.x,cameraTarget.position.x,2.6,safe); camera.position.y=THREE.MathUtils.damp(camera.position.y,cameraTarget.position.y,2.6,safe); camera.position.z=THREE.MathUtils.damp(camera.position.z,cameraTarget.position.z,2.6,safe);
      const look=cameraTarget.look; camera.lookAt(look);
    },
    focusRegion(id) {
      focused=id; const marker=markers.find(m=>m.spec.id===id); if(!marker)return false;
      for(const m of markers)m.target=m===marker?1:0.32;
      const p=marker.anchor; cameraTarget.look.set(p.x,0,p.z); cameraTarget.position.set(p.x,10.8,p.z+1.2); return true;
    },
    reset() {
      focused=null; elapsed=0; fill=0; border=0; cameraTarget.position.copy(cameraHome); cameraTarget.look.copy(targetHome);
      for(const m of markers){m.target=0;m.reveal=0;}
    },
    get focusedRegion(){return focused;},
    dispose() { if(disposed)return; disposed=true; disposeGeneratedModel(scene); scene.clear(); }
  };
}
