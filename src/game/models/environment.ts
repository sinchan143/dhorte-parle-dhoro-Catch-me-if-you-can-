import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createFacadeTexture,
  createShopSignTexture,
  createStreetPlateTexture,
  TextureLibrary,
} from '../textures';
import { LocationConfig } from '../types';
import { sampleRoad, SEGMENT_LEN } from '../world/roadSpline';
import { acquirePedestrian, PedestrianActor, PedestrianRole, releasePedestrian } from './pedestrians';
import { createAmbassadorTaxi, createCycleRickshaw, createMetroCoach1984 } from './vehicles';

export const CHUNK_LENGTH = SEGMENT_LEN;
export const CHUNK_COUNT = 15;

export interface StreetSegmentHandle {
  segIndex: number;
  sStart: number;
  sEnd: number;
  group: THREE.Group;
  pedestrians: PedestrianActor[];
  swayDecor: THREE.Object3D[];
  steamPuffs: THREE.Object3D[];
}

const sharedStdMatCache = new Map<string, THREE.MeshStandardMaterial>();
const sharedSurfaceMatCache = new Map<string, THREE.MeshStandardMaterial>();

function stdMat(
  color: string | number,
  roughness = 0.78,
  metalness = 0.04,
  envMapIntensity = 0.35,
): THREE.MeshStandardMaterial {
  const cHex = typeof color === 'number' ? color.toString(16) : color.toLowerCase();
  const key = `${cHex}|${roughness.toFixed(2)}|${metalness.toFixed(2)}|${envMapIntensity.toFixed(2)}`;
  let mat = sharedStdMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity });
    mat.userData.shared = true;
    sharedStdMatCache.set(key, mat);
  }
  return mat;
}

function getSharedSurfaceMat(
  key: string,
  factory: () => THREE.MeshStandardMaterial,
): THREE.MeshStandardMaterial {
  let mat = sharedSurfaceMatCache.get(key);
  if (!mat) {
    mat = factory();
    mat.userData.shared = true;
    sharedSurfaceMatCache.set(key, mat);
  }
  return mat;
}

const sharedEnvBasicMatCache = new Map<string, THREE.MeshBasicMaterial>();
function basicMat(
  color: string | number,
  opacity = 1,
  transparent = false,
  depthWrite = true,
): THREE.MeshBasicMaterial {
  const cHex = typeof color === 'number' ? color.toString(16) : color.toLowerCase();
  const key = `${cHex}|${opacity.toFixed(2)}|${transparent ? 1 : 0}|${depthWrite ? 1 : 0}`;
  let mat = sharedEnvBasicMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({ color, opacity, transparent, depthWrite });
    mat.userData.shared = true;
    sharedEnvBasicMatCache.set(key, mat);
  }
  return mat;
}

/**
 * Batches static non-animated meshes inside a street segment by (material, shadow flags).
 * Dramatically cuts draw calls (~400 -> ~45 per segment) with zero visual change.
 */
function batchStaticSegmentMeshes(
  segmentGroup: THREE.Group,
  dynamicObjects: Set<THREE.Object3D>,
): void {
  segmentGroup.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(segmentGroup.matrixWorld).invert();

  const buckets = new Map<
    string,
    {
      mat: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      geos: THREE.BufferGeometry[];
      meshes: THREE.Mesh[];
    }
  >();

  const toVisit: THREE.Object3D[] = [...segmentGroup.children];
  while (toVisit.length > 0) {
    const obj = toVisit.pop()!;
    if (dynamicObjects.has(obj)) continue;
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material) && mesh.geometry) {
      const geo = mesh.geometry;
      // Only merge standard triangle geometries with valid position & normal
      if (geo.attributes.position && geo.attributes.normal) {
        const key = `${mesh.material.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            mat: mesh.material,
            castShadow: mesh.castShadow,
            receiveShadow: mesh.receiveShadow,
            geos: [],
            meshes: [],
          };
          buckets.set(key, bucket);
        }
        const clone = geo.index ? geo.toNonIndexed() : geo.clone();
        // Normalize attribute set so mergeGeometries succeeds cleanly
        const keep = new Set(['position', 'normal', 'uv']);
        for (const attrName of Object.keys(clone.attributes)) {
          if (!keep.has(attrName)) clone.deleteAttribute(attrName);
        }
        if (!clone.attributes.uv) {
          const count = clone.attributes.position.count;
          clone.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        }
        const rel = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
        clone.applyMatrix4(rel);
        bucket.geos.push(clone);
        bucket.meshes.push(mesh);
      }
      continue;
    }
    for (let i = 0; i < obj.children.length; i++) {
      toVisit.push(obj.children[i]);
    }
  }

  buckets.forEach((bucket) => {
    if (bucket.geos.length < 2) {
      // Nothing to gain from merging a single mesh; just freeze its matrix & clean temp clone
      if (bucket.geos[0]) bucket.geos[0].dispose();
      if (bucket.meshes[0]) {
        bucket.meshes[0].updateMatrix();
        bucket.meshes[0].matrixAutoUpdate = false;
      }
      return;
    }
    const merged = mergeGeometries(bucket.geos, false);
    for (let i = 0; i < bucket.geos.length; i++) {
      bucket.geos[i].dispose();
    }
    if (!merged) return;

    const mergedMesh = new THREE.Mesh(merged, bucket.mat);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.matrixAutoUpdate = false;
    mergedMesh.updateMatrix();
    segmentGroup.add(mergedMesh);

    for (let i = 0; i < bucket.meshes.length; i++) {
      const m = bucket.meshes[i];
      m.parent?.remove(m);
      m.geometry.dispose();
    }
  });
}

/**
 * Builds a seamless curved horizontal ribbon strip between street distances s0 and s1.
 * Follows centerX(s) and halfWidth(s) with zero gaps between consecutive segments!
 */
function buildCurvedRibbonGeometry(
  s0: number,
  s1: number,
  loc: LocationConfig,
  leftOffsetFn: (halfW: number) => number,
  rightOffsetFn: (halfW: number) => number,
  yHeight: number,
  subdivisions = 4,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= subdivisions; i++) {
    const t = i / subdivisions;
    const s = s0 + (s1 - s0) * t;
    const sp = sampleRoad(s, loc);
    const z = -s;
    const xL = sp.x + leftOffsetFn(sp.halfWidth);
    const xR = sp.x + rightOffsetFn(sp.halfWidth);

    positions.push(xL, yHeight, z);
    positions.push(xR, yHeight, z);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, t, 1, t);
  }

  for (let i = 0; i < subdivisions; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // CCW upward facing triangles (+Y normal)
    indices.push(a, b, c, b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Builds a vertical curb edge wall smoothly stitching sidewalk height to road height */
function buildCurbWallGeometry(
  s0: number,
  s1: number,
  loc: LocationConfig,
  side: -1 | 1,
  topY: number,
  subdivisions = 4,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= subdivisions; i++) {
    const t = i / subdivisions;
    const s = s0 + (s1 - s0) * t;
    const sp = sampleRoad(s, loc);
    const x = sp.x + side * sp.halfWidth;
    const z = -s;

    positions.push(x, 0, z);
    positions.push(x, topY, z);
    uvs.push(t * 2, 0, t * 2, 1);
  }

  for (let i = 0; i < subdivisions; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    if (side === -1) {
      indices.push(a, c, b, b, c, d);
    } else {
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Overhead curved steel tram rails strictly on tram corridors */
function buildCurvedRailMesh(
  s0: number,
  s1: number,
  loc: LocationConfig,
  railOffsetX: number,
  mat: THREE.Material,
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 4; i++) {
    const s = s0 + (s1 - s0) * (i / 4);
    const sp = sampleRoad(s, loc);
    pts.push(new THREE.Vector3(sp.x + railOffsetX, 0.025, -s));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 6, 0.036, 4, false);
  return new THREE.Mesh(geo, mat);
}

/** Authentic Kolkata sagging longitudinal electric/utility cables spanning the full curved segment */
function addLongitudinalCables(
  parent: THREE.Group,
  sStart: number,
  sEnd: number,
  loc: LocationConfig,
): void {
  const wireMat = basicMat('#1D1917');
  const sides: (-1 | 1)[] = [-1, 1];
  sides.forEach((side) => {
    [5.8, 6.22].forEach((wy, idx) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        const s = sStart + (sEnd - sStart) * t;
        const sp = sampleRoad(s, loc);
        const sag = Math.sin(t * Math.PI) * (0.24 + idx * 0.08);
        pts.push(new THREE.Vector3(sp.x + side * (sp.halfWidth + 0.35 + idx * 0.14), wy - sag, -s));
      }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.015, 4, false);
      parent.add(new THREE.Mesh(geo, wireMat));
    });
  });

  // Overhead center tram trolley wire on tram streets
  if (loc.hasTrams) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const s = sStart + (sEnd - sStart) * t;
      const sp = sampleRoad(s, loc);
      pts.push(new THREE.Vector3(sp.x, 4.86, -s));
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.017, 4, false);
    parent.add(new THREE.Mesh(geo, wireMat));
  }
}

/** Colorful festive Bengali street bunting / warm lanterns hanging overhead across the street */
function addOverheadDecor(
  parent: THREE.Group,
  sMid: number,
  loc: LocationConfig,
  swayDecor: THREE.Object3D[],
): void {
  const sp = sampleRoad(sMid, loc);
  const span = sp.halfWidth * 2 + 2.8;
  const group = new THREE.Group();
  group.position.set(sp.x, 0, -sMid);
  group.rotation.y = sp.yaw;

  const wireMat = basicMat('#1F1B18');

  // Tangled overhead Kolkata electric cross-cables
  [5.85, 6.45].forEach((wy, idx) => {
    const pts = [
      new THREE.Vector3(-span * 0.5, wy, -1.2 + idx * 1.4),
      new THREE.Vector3(0, wy - 0.36, idx * 0.8),
      new THREE.Vector3(span * 0.5, wy + 0.1, 1.0 - idx),
    ];
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.018, 4, false);
    group.add(new THREE.Mesh(tube, wireMat));
  });

  // Side vintage cast-iron streetlamp poles with insulator cross-arms
  const ironMat = stdMat('#26292B', 0.45, 0.78);
  const porcMat = stdMat('#EFEAE0', 0.32, 0.05);
  [-sp.halfWidth - 0.35, sp.halfWidth + 0.35].forEach((px) => {
    const poleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.14, 0.65, 8), ironMat);
    poleBase.position.set(px, 0.325, 0);
    group.add(poleBase);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 5.4, 8), ironMat);
    pole.position.set(px, 2.7, 0);
    group.add(pole);

    // Porcelain utility insulators on cross-bar
    const xArm = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.06), ironMat);
    xArm.position.set(px, 5.62, 0);
    group.add(xArm);
    [-0.18, 0.18].forEach((ix) => {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.09, 6), porcMat);
      ins.position.set(px + ix, 5.7, 0);
      group.add(ins);
    });

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.05, 6), ironMat);
    arm.rotation.z = px < 0 ? -Math.PI / 2 + 0.25 : Math.PI / 2 - 0.25;
    arm.position.set(px + (px < 0 ? 0.48 : -0.48), 5.15, 0);
    group.add(arm);

    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 10, 8),
      basicMat(loc.isEvening ? '#F2EEE4' : '#F4F6F8'),
    );
    const gx = px + (px < 0 ? 0.96 : -0.96);
    globe.position.set(gx, 5.26, 0);
    group.add(globe);

    if (loc.isEvening) {
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 8, 6),
        basicMat('#EAE6DE', 0.08, true, false),
      );
      halo.position.set(gx, 5.26, 0);
      group.add(halo);
    }
  });

  // Festive district-specific overhead accents
  if (loc.archStyle === 'zakaria_arch' || loc.archStyle === 'park_promenade') {
    const count = 5;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count - 0.5;
      const lx = t * (span * 0.78);
      const sag = Math.cos(t * Math.PI) * 0.42;
      const ly = 5.0 - sag;
      const lamp = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        basicMat(i % 2 === 0 ? '#E8D9BC' : '#D9B996'),
      );
      lamp.position.set(lx, ly, 0);
      group.add(lamp);
      swayDecor.push(lamp);
    }
  } else {
    const flags = ['#E63946', '#F4B400', '#1B998B', '#F77F00', '#FFF1D0'];
    const count = 7;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count - 0.5;
      const fx = t * (span * 0.8);
      const sag = Math.cos(t * Math.PI) * 0.48;
      const flag = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.3, 3),
        stdMat(flags[i % flags.length], 0.75),
      );
      flag.rotation.x = Math.PI;
      flag.position.set(fx, 4.95 - sag, 0);
      group.add(flag);
      swayDecor.push(flag);
    }
  }

  // Tram catenary cross-span support cable on tram streets only
  if (loc.hasTrams) {
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, span, 6), wireMat);
    cross.rotation.z = Math.PI / 2;
    cross.position.set(0, 4.86, 0);
    group.add(cross);
  }

  parent.add(group);
}

type FoodStallKind = 'phuchka' | 'kachuri' | 'telebhaja' | 'jhalmuri' | 'sweets' | 'tea';

function addSteamPuff(g: THREE.Group, x: number, y: number, z: number, steamPuffs: THREE.Object3D[]): void {
  const puff = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 7, 6),
    basicMat('#FFF7EB', 0.24, true, false),
  );
  puff.position.set(x, y, z);
  puff.userData.baseY = y;
  g.add(puff);
  steamPuffs.push(puff);
}

function buildDetailedFoodStall(
  g: THREE.Group,
  side: -1 | 1,
  kind: FoodStallKind,
  texLib: TextureLibrary,
  maxAniso: number,
  variant: number,
  steamPuffs: THREE.Object3D[],
): void {
  const woodMat = stdMat('#7D4A26', 0.86);
  const darkWoodMat = stdMat('#4D2D16', 0.9);
  const brassMat = stdMat('#DDA832', 0.28, 0.88);
  const steelMat = stdMat('#C6CDD2', 0.28, 0.82);
  const terraMat = stdMat('#BE5E38', 0.86);
  const leafMat = stdMat('#4E8E3A', 0.8);

  // Wooden base stall counter + slatted corner legs
  const topSlab = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.08, 2.08), woodMat);
  topSlab.position.y = 0.84;
  topSlab.castShadow = true;
  g.add(topSlab);

  const skirtColor =
    kind === 'phuchka'
      ? '#BA242C'
      : kind === 'sweets'
      ? '#F4E4C4'
      : kind === 'kachuri'
      ? '#1E6F54'
      : kind === 'telebhaja'
      ? '#D97B1E'
      : kind === 'tea'
      ? '#6E3B26'
      : '#235A88';
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.72, 1.94), stdMat(skirtColor, 0.88));
  skirt.position.y = 0.44;
  skirt.castShadow = true;
  g.add(skirt);

  // Bamboo canopy corner poles + angled striped cloth roof
  const polesZ = [-0.94, 0.94];
  polesZ.forEach((pz) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 2.15, 6), darkWoodMat);
    p.position.set(-side * 0.36, 1.07, pz);
    g.add(p);
  });

  const awningMap =
    kind === 'phuchka'
      ? texLib.awningRed
      : kind === 'sweets'
      ? texLib.awningMarigold
      : kind === 'kachuri'
      ? texLib.awningGreen
      : kind === 'telebhaja'
      ? texLib.awningRed
      : kind === 'tea'
      ? texLib.awningMarigold
      : texLib.awningBlue;
  const canopy = new THREE.Mesh(
    new THREE.PlaneGeometry(1.42, 2.34),
    getSharedSurfaceMat(`stall_awn_${awningMap.uuid}`, () =>
      new THREE.MeshStandardMaterial({ map: awningMap, side: THREE.DoubleSide, roughness: 0.82 }),
    ),
  );
  canopy.position.set(-side * 0.06, 2.12, 0);
  canopy.rotation.order = 'YXZ';
  canopy.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
  canopy.rotation.x = -1.24;
  g.add(canopy);

  // Small painted Bengali food sign mounted above stall
  const signDefs: Record<FoodStallKind, [string, string, string]> = {
    phuchka: ['ফুচকা', 'TOK JOL · PHUCHKA', '#9E1B22'],
    kachuri: ['কচুরি ও ডাল', 'HOT KACHURI', '#185C42'],
    telebhaja: ['তেলেভাজা', 'BEGUNI · ALOO CHOP', '#8C3F0E'],
    jhalmuri: ['ঝালমুড়ি', 'SPICY JHALMURI', '#17486B'],
    sweets: ['মিষ্টান্ন', 'ROSOGOLLA · SANDESH', '#7A2A1A'],
    tea: ['গরম চা', 'CLAY BHAR · TEA STALL', '#5C2C16'],
  };
  const [bn, sub, bg] = signDefs[kind];
  const signTex = createShopSignTexture(texLib, bn, sub, bg, '#FFF6DA', '#F4C542', maxAniso);
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.42, 1.52),
    getSharedSurfaceMat(`stall_sign_${kind}`, () =>
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }),
    ),
  );
  plaque.position.set(-side * 0.36, 1.98, 0);
  g.add(plaque);

  // Food-specific recognizable Kolkata utensils & glowing displays!
  if (kind === 'phuchka') {
    // Gleaming brass gama bowl heaped with golden hollow phuchka spheres
    const gama = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.16, 12), brassMat);
    gama.position.set(-side * 0.04, 0.96, -0.45);
    g.add(gama);
    const phMat = stdMat('#D99B3E', 0.72);
    for (let i = 0; i < 10; i++) {
      const a = (i / 7) * Math.PI * 2;
      const r = i < 7 ? 0.14 : 0.05;
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), phMat);
      sphere.position.set(-side * 0.04 + Math.cos(a) * r, i < 7 ? 1.07 : 1.15, -0.45 + Math.sin(a) * r);
      g.add(sphere);
    }
    // Two terracotta tok-jol pots + leaf-plate stack
    [0.24, 0.62].forEach((pz) => {
      const pot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), terraMat);
      pot.scale.y = 0.85;
      pot.position.set(0.02, 1.02, pz);
      g.add(pot);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.06, 10), terraMat);
      neck.position.set(0.02, 1.15, pz);
      g.add(neck);
    });
    const leafStack = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.09, 10), leafMat);
    leafStack.position.set(-side * 0.2, 0.925, 0.02);
    g.add(leafStack);
    // Hanging lemon & chili string accent on front pole
    const lemon = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), stdMat('#E8D32E', 0.65));
    lemon.position.set(-side * 0.36, 1.56, 0.94);
    g.add(lemon);
    const chili = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.09, 5), stdMat('#2D9A3A', 0.68));
    chili.rotation.x = Math.PI;
    chili.position.set(-side * 0.36, 1.46, 0.94);
    g.add(chili);
  } else if (kind === 'kachuri') {
    // Two brass dekchi pots + golden puffed kachuri tray
    const dekchi = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.26, 12), brassMat);
    dekchi.position.set(0, 1.01, -0.52);
    g.add(dekchi);
    const sabzi = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.18, 12), steelMat);
    sabzi.position.set(0, 0.97, 0.56);
    g.add(sabzi);
    const dalFill = new THREE.Mesh(new THREE.CircleGeometry(0.19, 12), stdMat('#D99B24', 0.38));
    dalFill.rotation.x = -Math.PI / 2;
    dalFill.position.set(0, 1.062, 0.56);
    g.add(dalFill);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.58), steelMat);
    tray.position.set(-side * 0.05, 0.895, 0.0);
    g.add(tray);
    const kMat = stdMat('#D69232', 0.72);
    for (let i = 0; i < 6; i++) {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), kMat);
      k.scale.set(1.0, 0.62, 1.0);
      k.position.set(-side * 0.05 + ((i % 2) - 0.5) * 0.18, 0.95 + Math.floor(i / 4) * 0.06, -0.16 + (i % 3) * 0.16);
      g.add(k);
    }
    // Soft steam puffs rising from hot dal/kachuri dekchi
    addSteamPuff(g, 0, 1.24, -0.52, steamPuffs);
  } else if (kind === 'telebhaja') {
    // Charcoal stove ring + dark iron kadai wok + golden beguni/chop mound + newspaper stack
    const stove = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.14, 10), stdMat('#26282A', 0.75, 0.5));
    stove.position.set(0, 0.95, -0.45);
    g.add(stove);
    const kadai = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), stdMat('#222224', 0.42, 0.78));
    kadai.position.set(0, 1.15, -0.45);
    g.add(kadai);
    const oil = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), stdMat('#C97B18', 0.14, 0.2));
    oil.rotation.x = -Math.PI / 2;
    oil.position.set(0, 1.06, -0.45);
    g.add(oil);
    addSteamPuff(g, 0, 1.28, -0.45, steamPuffs);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.58), steelMat);
    rack.position.set(-side * 0.04, 0.9, 0.12);
    g.add(rack);
    const chopMat = stdMat('#C9741E', 0.76);
    for (let i = 0; i < 6; i++) {
      const chop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.095), chopMat);
      chop.rotation.y = (i % 3) * 0.35;
      chop.position.set(-side * 0.04 + ((i % 2) - 0.5) * 0.18, 0.945 + (i >= 4 ? 0.045 : 0), -0.04 + (i % 3) * 0.14);
      g.add(chop);
    }
    const papers = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 0.4),
      getSharedSurfaceMat(`news_${texLib.newspaperCone.uuid}`, () =>
        new THREE.MeshStandardMaterial({ map: texLib.newspaperCone, roughness: 0.9 }),
      ),
    );
    papers.position.set(0.05, 0.92, 0.68);
    g.add(papers);
  } else if (kind === 'jhalmuri') {
    // Colorful spice jars, bowls of onion/coriander, brass hand scale & newspaper thonga cones
    const jarColors = ['#C42828', '#E8A81E', '#3D8838', '#8F4D26'];
    for (let j = 0; j < 4; j++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.16, 10), stdMat(jarColors[j], 0.48));
      jar.position.set(-side * 0.14, 0.96, -0.68 + j * 0.24);
      g.add(jar);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.025, 10), steelMat);
      lid.position.set(-side * 0.14, 1.05, -0.68 + j * 0.24);
      g.add(lid);
    }
    // Puffed rice tin drum
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12), stdMat('#267698', 0.4, 0.65));
    drum.position.set(0.06, 1.02, 0.36);
    g.add(drum);
    // Newspaper thonga cones
    const coneMat = getSharedSurfaceMat(`news_${texLib.newspaperCone.uuid}`, () =>
      new THREE.MeshStandardMaterial({ map: texLib.newspaperCone, roughness: 0.9 }),
    );
    for (let c = 0; c < 3; c++) {
      const thonga = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 8), coneMat);
      thonga.rotation.x = Math.PI;
      thonga.position.set(-side * 0.2, 0.97, 0.62 + c * 0.13);
      g.add(thonga);
    }
  } else if (kind === 'tea') {
    // Authentic Kolkata Cha Dokaan: stove ring, gleaming aluminum kettle, clay bhar cups & biscuit jar!
    const stove = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.12, 10), stdMat('#26282A', 0.72, 0.55));
    stove.position.set(0, 0.94, -0.42);
    g.add(stove);
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.24, 12), steelMat);
    kettle.position.set(0, 1.12, -0.42);
    g.add(kettle);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.16, 6), steelMat);
    spout.rotation.x = 0.72;
    spout.position.set(0, 1.14, -0.24);
    g.add(spout);
    addSteamPuff(g, 0, 1.32, -0.42, steamPuffs);

    // Tray of stacked terracotta clay bhar cups
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.54), steelMat);
    tray.position.set(-side * 0.06, 0.895, 0.16);
    g.add(tray);
    for (let bi = 0; bi < 6; bi++) {
      const bhar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.026, 0.075, 8), terraMat);
      bhar.position.set(-side * 0.06 + ((bi % 2) - 0.5) * 0.12, 0.94, 0.0 + Math.floor(bi / 2) * 0.14);
      g.add(bhar);
    }
    // Tall glass biscuit jar with red lid
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.26, 10),
      getSharedSurfaceMat('biscuit_glass', () =>
        new THREE.MeshStandardMaterial({ color: '#E8F3F5', transparent: true, opacity: 0.55, roughness: 0.12 }),
      ),
    );
    jar.position.set(0.04, 1.01, 0.68);
    g.add(jar);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.035, 10), stdMat('#B82328', 0.45));
    lid.position.set(0.04, 1.15, 0.68);
    g.add(lid);
  } else {
    // Authentic Kolkata Mishti (Sweets) glass showcase with rosogolla, gulab jamun & sandesh!
    const showcase = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.56, 1.68),
      new THREE.MeshStandardMaterial({
        color: '#DDF2FA',
        transparent: true,
        opacity: 0.38,
        roughness: 0.08,
        metalness: 0.28,
      }),
    );
    showcase.position.set(0, 1.16, 0);
    g.add(showcase);
    const frameBar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 1.72), brassMat);
    frameBar.position.set(0, 1.44, 0);
    g.add(frameBar);

    const sweetsColors = ['#FFF8EB', '#5A2A14', '#F0B838']; // rosogolla, gulab jamun, saffron sandesh
    [-0.5, 0, 0.5].forEach((tz, idx) => {
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.18, 0.035, 12), brassMat);
      tray.position.set(0, 0.91, tz);
      g.add(tray);
      const swMat = stdMat(sweetsColors[idx], idx === 1 ? 0.36 : 0.62);
      for (let s = 0; s < 5; s++) {
        const a = (s / 4) * Math.PI * 2;
        const r = s < 4 ? 0.085 : 0;
        const sweet = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), swMat);
        sweet.scale.y = idx === 2 ? 0.6 : 1.0;
        sweet.position.set(Math.cos(a) * r, s < 4 ? 0.96 : 1.01, tz + Math.sin(a) * r);
        g.add(sweet);
      }
    });
  }

  // Eating bench alongside alternating stalls
  if (variant % 2 === 0) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 1.35), woodMat);
    bench.position.set(-side * 0.72, 0.42, 0.0);
    g.add(bench);
    [-0.48, 0.48].forEach((bz) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.09), darkWoodMat);
      leg.position.set(-side * 0.72, 0.21, bz);
      g.add(leg);
    });
  }
}

/** Parked classic Kolkata bicycle leaning near storefront railings */
function buildSidewalkBicycle(g: THREE.Group, side: -1 | 1): void {
  const frameMat = stdMat('#1D2226', 0.46, 0.72);
  const chromeMat = stdMat('#CFD6DA', 0.24, 0.88);
  const bike = new THREE.Group();
  bike.position.set(side * 0.42, 0, 0);
  bike.rotation.y = side * 0.12;
  [-0.52, 0.52].forEach((wz) => {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 6, 14), frameMat);
    tire.rotation.y = Math.PI / 2;
    tire.position.set(0, 0.34, wz);
    bike.add(tire);
  });
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.88, 6), frameMat);
  topBar.rotation.x = Math.PI / 2;
  topBar.position.set(0, 0.66, 0);
  bike.add(topBar);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.52, 6), chromeMat);
  stem.position.set(0, 0.68, 0.42);
  bike.add(stem);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.46, 6), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.92, 0.42);
  bike.add(bar);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.22), stdMat('#4A2C18', 0.8));
  seat.position.set(0, 0.78, -0.22);
  bike.add(seat);
  g.add(bike);
}

/** Distinctive district-specific street-level sidewalk props & Kolkata street furniture */
function addDistrictSidewalkProps(
  parent: THREE.Group,
  side: -1 | 1,
  sPos: number,
  loc: LocationConfig,
  texLib: TextureLibrary,
  maxAniso: number,
  variant: number,
  steamPuffs: THREE.Object3D[],
): 'food_stall' | 'book_stall' | 'saree_stall' | 'furniture' {
  const sp = sampleRoad(sPos, loc);
  const g = new THREE.Group();
  g.position.set(sp.x + side * (sp.halfWidth + 0.95), 0.18, -sPos);
  g.rotation.y = sp.yaw;

  const foodKinds: FoodStallKind[] = ['phuchka', 'tea', 'kachuri', 'telebhaja', 'jhalmuri', 'sweets'];
  let propType: 'food_stall' | 'book_stall' | 'saree_stall' | 'furniture' = 'furniture';

  if (loc.archStyle === 'book_arcade' && variant % 3 !== 2) {
    propType = 'book_stall';
    // College Street Boi Para wooden book stall piled with colourful books
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 2.2), stdMat('#7A4B26', 0.88));
    table.position.y = 0.34;
    g.add(table);
    const bookColors = ['#D62828', '#266FA8', '#F4B426', '#1E824C', '#F2E8D5', '#9C2B6E'];
    for (let i = 0; i < 9; i++) {
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.14 + (i % 3) * 0.08, 0.36),
        stdMat(bookColors[(i + variant) % bookColors.length], 0.72),
      );
      stack.position.set(((i % 3) - 1) * 0.25, 0.78 + (i % 3) * 0.04, -0.75 + Math.floor(i / 3) * 0.72);
      g.add(stack);
    }
    const tarp = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 2.5),
      getSharedSurfaceMat(`tarp_${texLib.awningBlue.uuid}`, () =>
        new THREE.MeshStandardMaterial({ map: texLib.awningBlue, side: THREE.DoubleSide, roughness: 0.82 }),
      ),
    );
    tarp.position.set(-side * 0.1, 2.05, 0);
    tarp.rotation.x = -Math.PI / 2;
    tarp.rotation.y = side * 0.25;
    g.add(tarp);
  } else if (loc.archStyle === 'saree_bazaar' && variant % 3 !== 2) {
    propType = 'saree_stall';
    // Gariahat colourful roadside umbrella & silk saree displays
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.2, 6), stdMat('#383430', 0.6));
    pole.position.y = 1.1;
    g.add(pole);
    const umbColors = ['#E8384F', '#F2B426', '#16857E', '#C94B9E'];
    const umb = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 0.42, 8),
      stdMat(umbColors[variant % umbColors.length], 0.78),
    );
    umb.position.y = 2.25;
    g.add(umb);
    const sareePalette = ['#E63946', '#F4C542', '#1B998B', '#9D4EDD'];
    for (let i = 0; i < 4; i++) {
      const bolt = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.18, 0.42),
        stdMat(sareePalette[(i + variant) % sareePalette.length], 0.68),
      );
      bolt.position.set(0, 0.2 + i * 0.16, (i % 2) * 0.12 - 0.06);
      g.add(bolt);
    }
  } else if (
    loc.archStyle === 'colonial_alley' ||
    loc.archStyle === 'zakaria_arch' ||
    variant % 3 === 1
  ) {
    propType = 'food_stall';
    // Authentic rotating Kolkata street food & tea stalls (phuchka, tea, kachuri, telebhaja, jhalmuri, sweets!)
    buildDetailedFoodStall(
      g,
      side,
      foodKinds[variant % foodKinds.length],
      texLib,
      maxAniso,
      variant,
      steamPuffs,
    );
  } else if (variant % 6 === 4) {
    buildSidewalkBicycle(g, side);
  } else if (variant % 5 === 0) {
    // Classic vintage red Kolkata cylindrical pillar postbox (India Post)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.18, 12), stdMat('#1D1E20', 0.65, 0.25));
    base.position.y = 0.09;
    g.add(base);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 1.02, 14), stdMat('#B82328', 0.42, 0.18));
    body.position.y = 0.68;
    body.castShadow = true;
    g.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.214, 0.214, 0.08, 14), stdMat('#1E1E1E', 0.52, 0.2));
    band.position.y = 0.92;
    g.add(band);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.08), stdMat('#111214', 0.5, 0.5));
    slot.position.set(-side * 0.19, 0.92, 0);
    g.add(slot);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.225, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), stdMat('#A01C20', 0.38, 0.2));
    dome.position.y = 1.18;
    g.add(dome);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.08, 10), stdMat('#D99B26', 0.32, 0.72));
    cap.position.y = 1.4;
    g.add(cap);
  } else if (variant % 5 === 2) {
    // Classic Kolkata wrought-iron street bench (deep municipal green + timber slats)
    const ironMat = stdMat('#1E4A36', 0.52, 0.55);
    const slatMat = stdMat('#7D4F2A', 0.84);
    for (let s = 0; s < 3; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 1.5), slatMat);
      slat.position.set(-0.14 + s * 0.14, 0.44, 0);
      g.add(slat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 1.5), slatMat);
      back.position.set(side * 0.2, 0.62 + s * 0.13, 0);
      g.add(back);
    }
    [-0.64, 0.64].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.06), ironMat);
      leg.position.set(0, 0.22, lz);
      g.add(leg);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), ironMat);
      post.position.set(side * 0.22, 0.66, lz);
      g.add(post);
    });
  } else if (variant % 5 === 3) {
    // Vintage KMC / CESC sidewalk cast-iron electrical feeder pillar box
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.72), stdMat('#5E5A54', 0.9));
    plinth.position.y = 0.09;
    g.add(plinth);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.15, 0.64), stdMat('#3B5146', 0.62, 0.35));
    box.position.y = 0.75;
    box.castShadow = true;
    g.add(box);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.1, 0.72), stdMat('#2D3E36', 0.55, 0.45));
    roof.position.y = 1.36;
    g.add(roof);
  } else {
    // Layered terracotta potted tropical palm & bougainvillea cluster
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.18, 0.42, 12), stdMat('#C25A38', 0.84));
    pot.position.y = 0.21;
    pot.castShadow = true;
    g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 8, 14), stdMat('#D46E4A', 0.8));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.41;
    g.add(rim);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.72, 7), stdMat('#6D4B2E', 0.92));
    trunk.position.y = 0.68;
    g.add(trunk);

    const leafColors = ['#2A8446', '#389B54', '#1F6D39', '#4BB060'];
    const clusterOffsets = [
      [0, 1.05, 0, 0.32],
      [0.24, 0.94, 0.16, 0.22],
      [-0.22, 0.96, -0.14, 0.24],
      [0.14, 1.16, -0.16, 0.2],
      [-0.14, 1.1, 0.2, 0.21],
    ];
    clusterOffsets.forEach(([ox, oy, oz, rad], idx) => {
      const puff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(rad, 1),
        stdMat(leafColors[idx % leafColors.length], 0.74),
      );
      puff.position.set(ox, oy, oz);
      puff.scale.y = 0.82;
      g.add(puff);
    });
    if (variant % 2 === 1) {
      const flowerMat = stdMat('#E84855', 0.68);
      for (let f = 0; f < 3; f++) {
        const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), flowerMat);
        bloom.position.set(Math.cos(f * 2.1) * 0.25, 1.05 + (f % 2) * 0.14, Math.sin(f * 2.1) * 0.25);
        g.add(bloom);
      }
    }
  }

  parent.add(g);
  return propType;
}

/** Recessed cast-iron municipal curb storm-drain grate along gutter edge */
function addCurbDrainGrate(
  parent: THREE.Group,
  side: -1 | 1,
  sPos: number,
  loc: LocationConfig,
): void {
  const sp = sampleRoad(sPos, loc);
  const g = new THREE.Group();
  g.position.set(sp.x + side * (sp.halfWidth - 0.32), 0.012, -sPos);
  g.rotation.y = sp.yaw;

  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.014, 0.94), stdMat('#1D1E20', 0.72, 0.45));
  g.add(rim);
  const slotMat = stdMat('#0C0C0D', 0.95);
  for (let i = -3; i <= 3; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.052), slotMat);
    slot.position.set(0, 0.002, i * 0.11);
    g.add(slot);
  }
  parent.add(g);
}

/**
 * Distinct multi-story Kolkata building aligned flush to the curved road segment!
 */
function addDistrictBuilding(
  parent: THREE.Group,
  side: -1 | 1,
  sCenter: number,
  width: number,
  loc: LocationConfig,
  texLib: TextureLibrary,
  maxAniso: number,
  variantIndex: number,
): void {
  const sp = sampleRoad(sCenter, loc);
  const depth = 5.4;
  const height =
    loc.archStyle === 'colonial_alley' || loc.archStyle === 'zakaria_arch'
      ? 9.4 + ((variantIndex * 1.9) % 3.6)
      : loc.archStyle === 'gothic_market'
      ? 10.6 + ((variantIndex * 1.5) % 2.4)
      : 10.2 + ((variantIndex * 2.1) % 3.8);

  const b = new THREE.Group();
  const sidewalkOuter = sp.halfWidth + 2.35;
  b.position.set(sp.x + side * (sidewalkOuter + depth * 0.5), 0, -sCenter);
  b.rotation.y = sp.yaw;

  const baseColor = loc.buildingPalette[variantIndex % loc.buildingPalette.length];
  const facadeTex = createFacadeTexture(texLib, baseColor, maxAniso);
  const wallMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    bumpMap: texLib.plasterBump,
    bumpScale: 0.028,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.15,
  });
  const corniceMat = stdMat('#F0EEEA', 0.84, 0.02);
  const ironMat = stdMat('#24262A', 0.45, 0.76);
  const shutterTex = variantIndex % 2 === 0 ? texLib.shutterGreen : texLib.shutterTeal;
  const shutterMat = new THREE.MeshStandardMaterial({
    map: shutterTex,
    roughness: 0.72,
    metalness: 0.05,
  });
  const warmGlowMat = new THREE.MeshStandardMaterial({
    color: '#5C5852',
    emissive: '#EDE7DC',
    emissiveIntensity: loc.isEvening ? 0.26 : 0.12,
    roughness: 0.8,
  });

  const main = new THREE.Mesh(new THREE.BoxGeometry(depth, height, width), wallMat);
  main.position.y = height / 2;
  main.receiveShadow = true;
  main.castShadow = true;
  b.add(main);

  const faceX = -side * (depth * 0.5 + 0.03);

  // Ground-floor warmly lit shop recess + sweet display counter
  const shopW = width * 0.78;
  const shop = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.9, shopW), warmGlowMat);
  shop.position.set(faceX + side * 0.05, 1.55, 0);
  b.add(shop);

  // Glass display counter inside sweet/food shops
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, shopW * 0.68), stdMat('#8B4F2A', 0.76));
  counterBase.position.set(faceX - side * 0.32, 0.45, 0);
  b.add(counterBase);
  const glassCase = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.54, shopW * 0.66),
    new THREE.MeshStandardMaterial({
      color: '#D8F0FA',
      transparent: true,
      opacity: 0.46,
      roughness: 0.12,
      metalness: 0.25,
    }),
  );
  glassCase.position.set(faceX - side * 0.32, 1.12, 0);
  b.add(glassCase);

  // Brass trays glowing inside display case
  for (let t = -1; t <= 1; t++) {
    const tray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.2, 0.06, 10),
      stdMat(t === 0 ? '#F2BE38' : '#FFF2D6', 0.28, 0.75),
    );
    tray.position.set(faceX - side * 0.32, 0.96, t * 0.82);
    b.add(tray);
  }

  // Architecture-specific distinct storefront features!
  if (loc.archStyle === 'gothic_market') {
    // Cream sandstone Gothic arch trim over New Market bays
    const archTrim = new THREE.Mesh(new THREE.TorusGeometry(shopW * 0.32, 0.14, 8, 16, Math.PI), corniceMat);
    archTrim.rotation.y = Math.PI / 2;
    archTrim.position.set(faceX - side * 0.14, 2.35, 0);
    b.add(archTrim);
    // Rooftop decorative triangular gable pinnacle
    const gable = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.9, 4), corniceMat);
    gable.rotation.y = Math.PI / 4;
    gable.position.set(faceX - side * 0.2, height + 0.85, 0);
    b.add(gable);
  } else if (loc.archStyle === 'north_heritage') {
    // Classic North Kolkata pillared ground verandah columns
    [-shopW * 0.42, 0, shopW * 0.42].forEach((cz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.6, 10), corniceMat);
      col.position.set(faceX - side * 0.72, 1.8, cz);
      b.add(col);
    });
  } else if (loc.archStyle === 'zakaria_arch') {
    // Scalloped decorative arch crest in warm ivory + emerald band
    const archBand = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.45, width + 0.1), stdMat('#F4C542', 0.55));
    archBand.position.set(faceX - side * 0.12, 3.15, 0);
    b.add(archBand);
  }

  // Vibrant striped awnings overhanging the footpath
  const awnings = [texLib.awningRed, texLib.awningGreen, texLib.awningBlue, texLib.awningMarigold];
  const awningMat = new THREE.MeshStandardMaterial({
    map: awnings[variantIndex % awnings.length],
    roughness: 0.84,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const awningDepth = loc.archStyle === 'colonial_alley' ? 1.55 : 1.95;
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.88, awningDepth), awningMat);
  awning.position.set(faceX - side * (awningDepth * 0.42), 3.05, 0);
  awning.rotation.order = 'YXZ';
  awning.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
  awning.rotation.x = -1.12;
  b.add(awning);

  // Roll-up steel shutter housing box right above shop opening
  const shutterBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.28, shopW + 0.18),
    stdMat('#4A5056', 0.55, 0.55),
  );
  shutterBox.position.set(faceX - side * 0.09, 3.02, 0);
  b.add(shutterBox);

  // Comfortable soft-white festoon bulbs strung beneath the awning lip
  const bulbMat = basicMat(loc.isEvening ? '#F0EAE0' : '#F4F6F8');
  const bulbCount = 5;
  for (let bl = 0; bl < bulbCount; bl++) {
    const bz = -shopW * 0.42 + (bl / (bulbCount - 1)) * (shopW * 0.84);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), bulbMat);
    bulb.position.set(faceX - side * (awningDepth * 0.72), 2.54, bz);
    b.add(bulb);
  }

  // Festive marigold garlands adorning alternating Bengali storefronts
  if (variantIndex % 3 === 0) {
    const marigoldA = stdMat('#F48C06', 0.76);
    const marigoldB = stdMat('#FAA307', 0.74);
    for (let m = 0; m < 7; m++) {
      const mz = -shopW * 0.4 + (m / 6) * (shopW * 0.8);
      const droop = Math.sin((m / 6) * Math.PI) * 0.16;
      const gBall = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 6, 6),
        m % 2 === 0 ? marigoldA : marigoldB,
      );
      gBall.position.set(faceX - side * 0.14, 2.86 - droop, mz);
      b.add(gBall);
    }
  }

  // Authentic hand-painted Bengali shop signboard
  if (loc.shopSigns.length > 0) {
    const signDef = loc.shopSigns[variantIndex % loc.shopSigns.length];
    const signTex = createShopSignTexture(
      texLib,
      signDef.title,
      signDef.subtitle,
      signDef.bg,
      signDef.fg,
      signDef.border,
      maxAniso,
    );
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.56, metalness: 0.05 });

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, Math.min(width * 0.86, 5.4)), signMat);
    fascia.position.set(faceX - side * 0.16, 4.15, 0);
    b.add(fascia);

    // Street-readable projecting vintage sign on alternating shops
    if (variantIndex % 2 === 0) {
      const proj = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.82, 0.12), signMat);
      proj.position.set(faceX - side * 1.1, 4.72, width * 0.28);
      b.add(proj);
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.06), ironMat);
      bracket.position.set(faceX - side * 0.6, 5.16, width * 0.28);
      b.add(bracket);
    }
  }

  // Horizontal cornice moldings
  [4.9, 8.2, height].forEach((cy) => {
    if (cy > height + 0.1) return;
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, width + 0.16), corniceMat);
    ledge.position.set(faceX - side * 0.14, cy, 0);
    b.add(ledge);
  });

  // Vertical heritage pilasters framing both edges of each facade
  [-width * 0.46, width * 0.46].forEach((pz) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.18, height, 0.26), corniceMat);
    pil.position.set(faceX - side * 0.04, height * 0.5, pz);
    b.add(pil);
  });

  // Upper-floor colonial louvered shutters, chajja hoods, fanlight transoms & cast-iron balcony
  const windowCols = Math.max(2, Math.floor(width / 2.7));
  for (let row = 0; row < (height > 10.2 ? 2 : 1); row++) {
    const wy = 6.45 + row * 3.2;
    if (wy > height - 1.2) continue;

    if (row === 0 && variantIndex % 3 !== 2) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.16, width * 0.86), corniceMat);
      slab.position.set(faceX - side * 0.46, wy - 1.1, 0);
      b.add(slab);

      // Decorative heritage balcony corbel support brackets
      [-width * 0.34, 0, width * 0.34].forEach((kz) => {
        const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.18), corniceMat);
        corbel.position.set(faceX - side * 0.32, wy - 1.28, kz);
        b.add(corbel);
      });

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, width * 0.86), ironMat);
      topRail.position.set(faceX - side * 0.9, wy - 0.18, 0);
      b.add(topRail);
      const balCount = Math.max(4, Math.floor(width * 1.3));
      for (let k = 0; k < balCount; k++) {
        const bz = -width * 0.4 + (k / (balCount - 1)) * (width * 0.8);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5), ironMat);
        bar.position.set(faceX - side * 0.9, wy - 0.62, bz);
        b.add(bar);
      }
      // Balcony potted plant + cascading bougainvillea OR drying colourful saree/cloth!
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.24, 8), stdMat('#B85B38', 0.86));
      pot.position.set(faceX - side * 0.68, wy - 0.95, width * 0.22);
      b.add(pot);
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), stdMat('#2D8547', 0.72));
      leaves.position.set(faceX - side * 0.68, wy - 0.66, width * 0.22);
      b.add(leaves);
      if (variantIndex % 2 === 0) {
        const drapeColors = ['#E63946', '#F4B426', '#2196A6', '#D44D8E'];
        const drape = new THREE.Mesh(
          new THREE.BoxGeometry(0.06, 0.72, 0.92),
          stdMat(drapeColors[variantIndex % drapeColors.length], 0.85),
        );
        drape.position.set(faceX - side * 0.95, wy - 0.48, -width * 0.18);
        b.add(drape);
      } else {
        const flowerMat = stdMat('#D93B6B', 0.72);
        for (let bf = 0; bf < 3; bf++) {
          const bvg = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), flowerMat);
          bvg.position.set(faceX - side * 0.92, wy - 0.4 - bf * 0.14, width * 0.2 + (bf - 1) * 0.12);
          b.add(bvg);
        }
      }
    }

    for (let c = 0; c < windowCols; c++) {
      const wz = -width * 0.3 + (c / Math.max(1, windowCols - 1)) * (width * 0.6);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 1.05), shutterMat);
      win.position.set(faceX - side * 0.04, wy, wz);
      b.add(win);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 1.24), corniceMat);
      sill.position.set(faceX - side * 0.08, wy - 0.96, wz);
      b.add(sill);
      // Sloped colonial window chajja sunshade hood + semi-circular fanlight accent
      const chajja = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 1.28), corniceMat);
      chajja.position.set(faceX - side * 0.14, wy + 0.98, wz);
      chajja.rotation.z = side * 0.22;
      b.add(chajja);
      const transom = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.06, 6, 12, Math.PI),
        corniceMat,
      );
      transom.rotation.y = Math.PI / 2;
      transom.position.set(faceX - side * 0.05, wy + 0.9, wz);
      b.add(transom);
    }
  }

  // Vintage cinema & cultural poster near ground corner + upper retro Kolkata wall billboard
  if (texLib.posterTextures.length > 0) {
    const pTex = texLib.posterTextures[variantIndex % texLib.posterTextures.length];
    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 1.35),
      getSharedSurfaceMat(`poster_${pTex.uuid}`, () =>
        new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.84 }),
      ),
    );
    poster.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    poster.position.set(faceX - side * 0.08, 1.75, width * 0.42);
    b.add(poster);

    if (variantIndex % 4 === 1) {
      const adTex = texLib.posterTextures[(variantIndex + 1) % texLib.posterTextures.length];
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 2.6), corniceMat);
      frame.position.set(faceX - side * 0.14, 7.6, 0);
      b.add(frame);
      const billboard = new THREE.Mesh(
        new THREE.PlaneGeometry(2.35, 1.65),
        getSharedSurfaceMat(`billboard_${adTex.uuid}`, () =>
          new THREE.MeshStandardMaterial({ map: adTex, roughness: 0.65 }),
        ),
      );
      billboard.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      billboard.position.set(faceX - side * 0.22, 7.6, 0);
      b.add(billboard);
    }
  }

  // Vertical rainwater iron drainpipe framing the building seam
  const pipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, height + 0.15, 7),
    ironMat,
  );
  pipe.position.set(faceX - side * 0.09, height * 0.5, -width * 0.47);
  b.add(pipe);

  // Rooftop heritage parapet lip + classic 1980s Kolkata skyline storytelling props
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, width), corniceMat);
  parapet.position.set(faceX - side * 0.1, height + 0.31, 0);
  b.add(parapet);

  if (variantIndex % 3 === 0) {
    // Classic cylindrical overhead rooftop water tank on short concrete legs
    const tankColor = variantIndex % 6 === 0 ? '#2D5E8C' : '#6A7178';
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1.05, 12), stdMat(tankColor, 0.62, 0.18));
    tank.position.set(-side * 0.4, height + 1.02, -width * 0.22);
    b.add(tank);
    const tankStand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.55, 0.92), stdMat('#9E9A90', 0.88));
    tankStand.position.set(-side * 0.4, height + 0.28, -width * 0.22);
    b.add(tankStand);
  } else if (variantIndex % 3 === 1) {
    // Classic Kolkata rooftop chilekotha (stairwell shed) for unmistakable skyline silhouette
    const shed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.95, 2.3), wallMat);
    shed.position.set(-side * 0.5, height + 0.975, -width * 0.18);
    b.add(shed);
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.18, 2.55), corniceMat);
    shedRoof.position.set(-side * 0.5, height + 1.98, -width * 0.18);
    b.add(shedRoof);
  }

  if (variantIndex % 2 === 1) {
    // Nostalgic 1980s aluminum rooftop TV antenna (Doordarshan silhouette!)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 2.2, 5), stdMat('#C6CCD0', 0.35, 0.82));
    mast.position.set(-side * 0.9, height + 1.1, width * 0.25);
    b.add(mast);
    for (let bar = 0; bar < 3; bar++) {
      const elem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.95 - bar * 0.18, 4),
        stdMat('#D4D9DC', 0.35, 0.85),
      );
      elem.rotation.x = Math.PI / 2;
      elem.position.set(-side * 0.9, height + 1.9 + bar * 0.18, width * 0.25);
      b.add(elem);
    }
  }

  parent.add(b);
}

/**
 * Adds real perpendicular cross-street alley branches framing a wide Kolkata junction!
 * Includes distant vista buildings so side streets look deep and genuinely urban.
 */
function addCrossStreetJunction(
  parent: THREE.Group,
  sMid: number,
  loc: LocationConfig,
  texLib: TextureLibrary,
  maxAniso: number,
  segIndex: number,
): void {
  const sp = sampleRoad(sMid, loc);
  const junc = new THREE.Group();
  junc.position.set(sp.x, 0, -sMid);
  junc.rotation.y = sp.yaw;

  const sideRoadMat = new THREE.MeshStandardMaterial({
    map: texLib.roadCobbleLane,
    bumpMap: texLib.roadCobbleBump,
    bumpScale: 0.036,
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.12,
  });

  // Left and right branching streets extending 22m out from main road!
  [-1, 1].forEach((side) => {
    const branch = new THREE.Mesh(new THREE.PlaneGeometry(22, 10.5), sideRoadMat);
    branch.rotation.x = -Math.PI / 2;
    branch.position.set(side * (sp.halfWidth + 11), 0.008, 0);
    branch.receiveShadow = true;
    junc.add(branch);

    // Distant colourful colonial vista building closing off each side street horizon
    const vistaColor = loc.buildingPalette[(segIndex + (side > 0 ? 2 : 5)) % loc.buildingPalette.length];
    const vistaMat = new THREE.MeshStandardMaterial({
      map: createFacadeTexture(texLib, vistaColor, maxAniso),
      roughness: 0.88,
    });
    const vista = new THREE.Mesh(new THREE.BoxGeometry(3.8, 11.5, 13.5), vistaMat);
    vista.position.set(side * (sp.halfWidth + 22.5), 5.75, 0);
    junc.add(vista);

    // Corner striped awning flanking the opening
    const awning = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.8),
      getSharedSurfaceMat(`junc_awn_${side}`, () =>
        new THREE.MeshStandardMaterial({
          map: side < 0 ? texLib.awningMarigold : texLib.awningRed,
          side: THREE.DoubleSide,
        }),
      ),
    );
    awning.position.set(side * (sp.halfWidth + 4.4), 3.1, -5.6);
    awning.rotation.x = -1.1;
    junc.add(awning);

    // Background parked Ambassador taxi or cycle rickshaw tucked safely inside the cross-street (zero collision!)
    const showBgVehicle = (segIndex + (side > 0 ? 1 : 0)) % 2 === 0;
    if (showBgVehicle) {
      const bgVeh =
        side < 0 ? createAmbassadorTaxi().group : createCycleRickshaw().group;
      bgVeh.position.set(side * (sp.halfWidth + 6.4), 0, side < 0 ? -1.8 : 2.2);
      bgVeh.rotation.y = side < 0 ? -Math.PI / 2 : Math.PI / 2;
      junc.add(bgVeh);
    }
  });

  // On Dacres Lane's Esplanade Row East crossing: authentic perpendicular steel tram rails!
  if (sp.isCrossingTrams) {
    const railMat = new THREE.MeshStandardMaterial({ color: '#BAC2C8', roughness: 0.25, metalness: 0.88 });
    [-0.95, 0.95].forEach((rz) => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(sp.halfWidth * 2 + 24, 0.04, 0.08), railMat);
      r.position.set(0, 0.025, rz);
      junc.add(r);
    });
  }

  // Weathered crosswalk zebra stripes across the main road approaching the junction
  const zebraMat = new THREE.MeshStandardMaterial({
    map: texLib.zebraStripe,
    transparent: true,
    roughness: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const zebra = new THREE.Mesh(new THREE.PlaneGeometry(sp.halfWidth * 1.92, 2.35), zebraMat);
  zebra.rotation.x = -Math.PI / 2;
  zebra.position.set(0, 0.014, 4.4);
  junc.add(zebra);

  // Heritage cast-iron corner bollards & iconic blue-and-white Kolkata enamel street signpost
  const bollardMat = stdMat('#25282B', 0.45, 0.72);
  [-1, 1].forEach((side) => {
    [-4.8, 4.8].forEach((bz) => {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.78, 8), bollardMat);
      bollard.position.set(side * (sp.halfWidth + 0.42), 0.39, bz);
      junc.add(bollard);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), stdMat('#E4B429', 0.42, 0.55));
      cap.position.set(side * (sp.halfWidth + 0.42), 0.78, bz);
      junc.add(cap);
    });
  });

  const signMap: Record<string, [string, string]> = {
    dacres_lane:
      Math.floor(sMid / 72) % 2 === 0
        ? ['এসপ্ল্যানেড রো', 'Esplanade Row East']
        : ['ওয়াটারলু স্ট্রিট', 'Waterloo Street'],
    college_street: ['কলেজ স্কোয়ার', 'College Square'],
    new_market: ['লিন্ডসে স্ট্রিট', 'Lindsay Street'],
    zakaria_street: ['রবীন্দ্র সরণি', 'Rabindra Sarani'],
    gariahat: ['গড়িয়াহাট মোড়', 'Gariahat More'],
    park_street: ['চৌরঙ্গী রোড', 'Chowringhee Rd'],
    bidhan_sarani: ['হাতিবাগান', 'Hatibagan'],
  };
  const [bnName, enName] = signMap[loc.id] ?? ['কলকাতা', 'Kolkata'];
  const plateTex = createStreetPlateTexture(texLib, bnName, enName, maxAniso);
  const postGroup = new THREE.Group();
  postGroup.position.set(-(sp.halfWidth + 0.85), 0, 4.95);
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 3.1, 8), bollardMat);
  signPost.position.y = 1.55;
  postGroup.add(signPost);
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(1.72, 0.48, 0.08),
    new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.38, metalness: 0.12 }),
  );
  plate.position.set(0.55, 2.86, 0);
  postGroup.add(plate);
  junc.add(postGroup);

  // On Dacres Lane junction segIndex === 3: iconic 1984 Esplanade Metro underground entrance plaza!
  if (loc.id === 'dacres_lane' && segIndex === 3) {
    const plaza = new THREE.Group();
    plaza.name = 'esplanade_metro_1984';
    plaza.position.set(sp.halfWidth + 7.2, 0, -2.5);

    const blueMat = stdMat('#154B7A', 0.48, 0.14);
    const stoneMat = stdMat('#F0E4CA', 0.84, 0.02);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.58, 7.2), blueMat);
    canopy.position.set(0, 3.85, 0);
    plaza.add(canopy);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 1.75),
      new THREE.MeshStandardMaterial({ map: texLib.metroSign, roughness: 0.4, metalness: 0.08 }),
    );
    sign.rotation.y = -Math.PI / 2;
    sign.position.set(-2.62, 3.9, 0);
    plaza.add(sign);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.85, 7.2), stdMat('#1B222C', 0.9));
    backWall.position.set(2.4, 1.925, 0);
    plaza.add(backWall);

    // Heritage stone entrance pillars supporting the Metro canopy
    [-3.15, 3.15].forEach((pz) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 3.6, 0.48), stoneMat);
      pillar.position.set(-2.25, 1.8, pz);
      plaza.add(pillar);
    });

    // Subtle underground coach silhouette strictly inside the Metro stairwell portal!
    const coach = createMetroCoach1984();
    coach.scale.setScalar(0.6);
    coach.position.set(0.95, 0.05, 0);
    plaza.add(coach);

    junc.add(plaza);
  }

  parent.add(junc);
}

export function createStreetSegment(
  segIndex: number,
  loc: LocationConfig,
  texLib: TextureLibrary,
  maxAniso: number,
): StreetSegmentHandle {
  const sStart = segIndex * SEGMENT_LEN;
  const sEnd = sStart + SEGMENT_LEN;
  const sMid = (sStart + sEnd) * 0.5;
  const isJunction = segIndex > 0 && segIndex % 6 === 3;

  const group = new THREE.Group();
  group.name = `kolkata_seg_${loc.id}_${segIndex}`;
  const pedestrians: PedestrianActor[] = [];

  // Select authentic high-resolution road texture + matching micro-relief bump map
  const roadTex =
    loc.surfaceStyle === 'cobble_lane'
      ? texLib.roadCobbleLane
      : loc.surfaceStyle === 'tram_avenue'
      ? texLib.roadTramAvenue
      : texLib.roadMarketPaved;
  const roadBump =
    loc.surfaceStyle === 'cobble_lane'
      ? texLib.roadCobbleBump
      : loc.surfaceStyle === 'tram_avenue'
      ? texLib.roadTramBump
      : texLib.roadMarketBump;

  const roadMat = getSharedSurfaceMat(`road_${loc.surfaceStyle}`, () =>
    new THREE.MeshStandardMaterial({
      map: roadTex,
      bumpMap: roadBump,
      bumpScale: loc.surfaceStyle === 'cobble_lane' ? 0.048 : 0.034,
      roughness: 0.91,
      metalness: 0.02,
      envMapIntensity: 0.1, // Prevents milky studio reflection washout at grazing camera angles!
    }),
  );

  // Seamless curved roadbed ribbon
  const roadGeo = buildCurvedRibbonGeometry(
    sStart,
    sEnd,
    loc,
    (hw) => -hw,
    (hw) => hw,
    0,
    6,
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Gleaming curved steel tram rails STRICTLY on tram streets (College St, Gariahat, Bidhan Sarani)
  if (loc.hasTrams) {
    const grooveMat = stdMat('#121214', 0.95, 0.05, 0.1);
    const railMat = stdMat('#DCE3E8', 0.22, 0.92, 0.95);
    [-0.82, 0.82].forEach((rx) => {
      const grooveGeo = buildCurvedRibbonGeometry(
        sStart,
        sEnd,
        loc,
        () => rx - 0.095,
        () => rx + 0.095,
        0.006,
        6,
      );
      group.add(new THREE.Mesh(grooveGeo, grooveMat));
      const rail = buildCurvedRailMesh(sStart, sEnd, loc, rx, railMat);
      rail.position.y = 0.01;
      group.add(rail);
    });
  }

  // Raised terracotta brick sidewalks & curb walls flanking the curved street
  const walkMat = getSharedSurfaceMat('sidewalk_shared', () =>
    new THREE.MeshStandardMaterial({
      map: texLib.sidewalk,
      bumpMap: texLib.sidewalkBump,
      bumpScale: 0.032,
      roughness: 0.9,
      metalness: 0.01,
      envMapIntensity: 0.14,
    }),
  );
  const curbMat = getSharedSurfaceMat('curb_shared', () =>
    new THREE.MeshStandardMaterial({
      map: texLib.curbStripe,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.14,
    }),
  );

  const steamPuffs: THREE.Object3D[] = [];
  let leftProp: 'food_stall' | 'book_stall' | 'saree_stall' | 'furniture' = 'furniture';
  let rightProp: 'food_stall' | 'book_stall' | 'saree_stall' | 'furniture' = 'furniture';

  if (!isJunction) {
    [-1, 1].forEach((side) => {
      const sGeo = buildCurvedRibbonGeometry(
        sStart,
        sEnd,
        loc,
        (hw) => (side === -1 ? -(hw + 2.6) : hw),
        (hw) => (side === -1 ? -hw : hw + 2.6),
        0.18,
        4,
      );
      const sMesh = new THREE.Mesh(sGeo, walkMat);
      sMesh.receiveShadow = true;
      group.add(sMesh);

      const cGeo = buildCurbWallGeometry(sStart, sEnd, loc, side as -1 | 1, 0.18, 4);
      const cMesh = new THREE.Mesh(cGeo, curbMat);
      cMesh.receiveShadow = true;
      group.add(cMesh);
    });

    // Recessed cast-iron municipal storm-drain grates flanking road gutters
    if (segIndex % 2 === 0) {
      addCurbDrainGrate(group, -1, sStart + 3.2, loc);
      addCurbDrainGrate(group, 1, sStart + 9.2, loc);
    }

    // Closely spaced authentic buildings on both sides (2 x 6m shopfronts per 12m segment!)
    const bWidth = SEGMENT_LEN / 2 - 0.14;
    for (let i = 0; i < 2; i++) {
      const bS = sStart + 3 + i * 6;
      const seed = Math.abs(segIndex * 7 + i * 3);
      addDistrictBuilding(group, -1, bS, bWidth, loc, texLib, maxAniso, seed);
      addDistrictBuilding(group, 1, bS, bWidth, loc, texLib, maxAniso, seed + 4);
    }

    // District-specific sidewalk food/tea stalls, book tables, saree umbrellas, bicycles & street furniture
    leftProp = addDistrictSidewalkProps(group, -1, sStart + 4.0, loc, texLib, maxAniso, Math.abs(segIndex), steamPuffs);
    rightProp = addDistrictSidewalkProps(group, 1, sStart + 8.0, loc, texLib, maxAniso, Math.abs(segIndex + 3), steamPuffs);
  } else {
    // Open cross-street intersection with zebra crossings, bollards & street-name signpost!
    addCrossStreetJunction(group, sMid, loc, texLib, maxAniso, segIndex);
  }

  // Continuous sagging longitudinal cables connecting every segment
  addLongitudinalCables(group, sStart, sEnd, loc);

  // Overhead poles, electric cross-cables, glowing lamps & festive bunting / lanterns
  const swayDecor: THREE.Object3D[] = [];
  if (segIndex % 2 === 0 || isJunction) {
    addOverheadDecor(group, sMid, loc, swayDecor);
  }

  // Living Kolkata street activity vignettes (pooled pedestrians for zero GC churn!)
  const rolePool: PedestrianRole[] = [
    'office_man',
    'woman_saree',
    'elder_dhoti',
    'student',
    'vendor',
    'newspaper_seller',
    'customer',
  ];
  const seedBase = Math.abs(segIndex * 5 + 1);

  if (!isJunction) {
    const leftS = sStart + 4.0;
    const leftSp = sampleRoad(leftS, loc);
    const rightS = sStart + 8.0;
    const rightSp = sampleRoad(rightS, loc);

    // 1. Left-side interactive stall vignette (vendor serving + customer eating/browsing!)
    if (leftProp === 'food_stall' || leftProp === 'book_stall' || leftProp === 'saree_stall') {
      const lv = acquirePedestrian(
        leftProp === 'book_stall' ? 'newspaper_seller' : 'vendor',
        seedBase,
        texLib,
        'serve',
      );
      lv.group.position.set(leftSp.x - (leftSp.halfWidth + 1.56), 0.18, -leftS);
      lv.group.rotation.y = Math.PI / 2 + leftSp.yaw;
      group.add(lv.group);
      pedestrians.push(lv);

      const cust = acquirePedestrian(
        leftProp === 'food_stall' ? 'customer' : rolePool[(seedBase + 1) % 4],
        seedBase + 5,
        texLib,
        leftProp === 'food_stall' ? 'eat' : 'browse',
      );
      cust.group.position.set(leftSp.x - (leftSp.halfWidth + 0.56), 0.18, -(leftS + 0.68));
      cust.group.rotation.y = -Math.PI * 0.58 + leftSp.yaw;
      group.add(cust.group);
      pedestrians.push(cust);
    } else {
      // Paired evening Kolkata adda conversation facing each other!
      const cA = acquirePedestrian(rolePool[seedBase % 4], seedBase + 1, texLib, 'chat');
      cA.group.position.set(leftSp.x - (leftSp.halfWidth + 1.15), 0.18, -(leftS + 0.58));
      cA.group.rotation.y = leftSp.yaw;
      group.add(cA.group);
      pedestrians.push(cA);

      const cB = acquirePedestrian(rolePool[(seedBase + 2) % 4], seedBase + 6, texLib, 'chat');
      cB.group.position.set(leftSp.x - (leftSp.halfWidth + 1.15), 0.18, -(leftS - 0.58));
      cB.group.rotation.y = Math.PI + leftSp.yaw;
      group.add(cB.group);
      pedestrians.push(cB);
    }

    // 2. Right-side either browsing/stall customer OR tangent-aligned walking citizen!
    if (rightProp === 'food_stall' || rightProp === 'book_stall' || rightProp === 'saree_stall') {
      const rv = acquirePedestrian(
        rightProp === 'saree_stall' ? 'woman_saree' : 'vendor',
        seedBase + 3,
        texLib,
        'serve',
      );
      rv.group.position.set(rightSp.x + (rightSp.halfWidth + 1.56), 0.18, -rightS);
      rv.group.rotation.y = -Math.PI / 2 + rightSp.yaw;
      group.add(rv.group);
      pedestrians.push(rv);
    } else {
      const rw = acquirePedestrian(rolePool[(seedBase + 1) % 6], seedBase + 2, texLib, 'walk');
      const rwS = sStart + 5.6;
      const rwSp = sampleRoad(rwS, loc);
      const originX = rwSp.x + (rwSp.halfWidth + 1.18);
      const originZ = -rwS;
      rw.walkOriginX = originX;
      rw.walkOriginZ = originZ;
      rw.walkTangentX = -Math.sin(rwSp.yaw);
      rw.walkTangentZ = -Math.cos(rwSp.yaw);
      rw.walkBaseYaw = rwSp.yaw;
      rw.walkDist = 0;
      rw.walkMaxDist = 3.2;
      rw.walkDir = segIndex % 2 === 0 ? 1 : -1;
      rw.group.position.set(originX, 0.18, originZ);
      rw.group.rotation.y = rwSp.yaw + (rw.walkDir === 1 ? Math.PI : 0);
      group.add(rw.group);
      pedestrians.push(rw);
    }

    // 3. Extra alternating browsing shopper or left-side walker for rich street depth
    if (segIndex % 2 === 0 && leftProp === 'food_stall') {
      const bNpc = acquirePedestrian(rolePool[(seedBase + 4) % 4], seedBase + 9, texLib, 'browse');
      const bs = sStart + 9.2;
      const bsp = sampleRoad(bs, loc);
      bNpc.group.position.set(bsp.x - (bsp.halfWidth + 1.48), 0.18, -bs);
      bNpc.group.rotation.y = -Math.PI / 2 + bsp.yaw;
      group.add(bNpc.group);
      pedestrians.push(bNpc);
    }
  }

  // Batch all static geometry by material so draw calls stay dramatically low
  const dynamicObjs = new Set<THREE.Object3D>();
  for (let i = 0; i < pedestrians.length; i++) dynamicObjs.add(pedestrians[i].group);
  for (let i = 0; i < swayDecor.length; i++) dynamicObjs.add(swayDecor[i]);
  for (let i = 0; i < steamPuffs.length; i++) dynamicObjs.add(steamPuffs[i]);
  batchStaticSegmentMeshes(group, dynamicObjs);

  return {
    segIndex,
    sStart,
    sEnd,
    group,
    pedestrians,
    swayDecor,
    steamPuffs,
  };
}

export function disposeStreetSegment(handle: StreetSegmentHandle): void {
  // Recycle pooled pedestrians safely BEFORE disposing static segment meshes!
  for (let i = 0; i < handle.pedestrians.length; i++) {
    releasePedestrian(handle.pedestrians[i]);
  }
  handle.pedestrians.length = 0;

  handle.group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (m.geometry && !m.geometry.userData?.shared) {
        m.geometry.dispose();
      }
      // Keep shared cached materials & textures hot across segments
      if (Array.isArray(m.material)) {
        for (let i = 0; i < m.material.length; i++) {
          const mat = m.material[i];
          if (mat && !mat.userData?.shared) mat.dispose();
        }
      } else if (m.material && !m.material.userData?.shared) {
        m.material.dispose();
      }
    }
  });
}
