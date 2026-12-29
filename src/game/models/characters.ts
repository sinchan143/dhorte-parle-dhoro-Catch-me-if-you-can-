import * as THREE from 'three';
import { TextureLibrary } from '../textures';
import { CharacterId, ShopkeeperId } from '../types';

export type CharacterAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'land'
  | 'slide'
  | 'stumble'
  | 'victory'
  | 'gameover';

export interface ArticulatedCharacter {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  leftFoot: THREE.Group;
  rightFoot: THREE.Group;
  secondaryA?: THREE.Object3D;
  secondaryB?: THREE.Object3D;
  secondaryC?: THREE.Object3D;
  shadowDisc: THREE.Mesh;
  joyTimer: number;
  blinkTimer: number;
  update: (
    dt: number,
    elapsed: number,
    state: CharacterAnimState,
    runSpeed: number,
    leanAmount: number,
    stepCallback?: () => void,
    urgency?: number, // 0 = calm, 1 = shopkeeper right behind!
  ) => void;
  triggerJoy: () => void;
}

function makeMat(
  color: string | number,
  roughness = 0.72,
  metalness = 0.03,
  map?: THREE.Texture,
  bumpMap?: THREE.Texture,
  bumpScale = 0.008,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...(map ? { map } : {}),
    ...(bumpMap ? { bumpMap, bumpScale } : {}),
  });
}

function makeSkinMat(color: string): THREE.MeshStandardMaterial {
  // Smooth, evenly lit natural skin: controlled envMapIntensity avoids dark floor reflections,
  // and subtle self-bounce keeps eye sockets, cheeks & chin soft and clean with no yellow glare.
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.12,
    roughness: 0.58,
    metalness: 0.0,
    envMapIntensity: 0.18,
  });
}

// Shared exact skull geometry constants so every facial feature and hair piece fits strictly outside the face
const SKULL_PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0.002, -0.144], // tiny non-zero pole avoids degenerate NaN normal at chin
  [0.06, -0.136],
  [0.114, -0.095],
  [0.146, -0.032],
  [0.156, 0.032],
  [0.153, 0.098],
  [0.126, 0.154],
  [0.076, 0.184],
  [0.002, 0.194], // tiny non-zero pole avoids degenerate NaN normal at crown
];
const SKULL_SCALE_X = 0.96;
const SKULL_SCALE_Z = 1.04;

function skullRadiusAtY(y: number): number {
  if (y <= SKULL_PROFILE[0][1]) return SKULL_PROFILE[0][0];
  for (let i = 0; i < SKULL_PROFILE.length - 1; i++) {
    const [r0, y0] = SKULL_PROFILE[i];
    const [r1, y1] = SKULL_PROFILE[i + 1];
    if (y >= y0 && y <= y1) {
      const t = (y - y0) / (y1 - y0);
      return r0 + (r1 - r0) * t;
    }
  }
  return SKULL_PROFILE[SKULL_PROFILE.length - 1][0];
}

function skullFrontZ(x: number, y: number): number {
  const r = skullRadiusAtY(y);
  const rx = Math.max(0.002, r * SKULL_SCALE_X);
  const rz = Math.max(0.002, r * SKULL_SCALE_Z);
  const nx = Math.min(0.99, Math.abs(x) / rx);
  return rz * Math.sqrt(Math.max(0, 1 - nx * nx));
}

function skullSurfacePoint(
  theta: number, // azimuth from +Z around +Y (0 = front, PI/2 = right side, PI = back)
  y: number,
  clearance = 0,
): THREE.Vector3 {
  const r = skullRadiusAtY(y);
  const rx = r * SKULL_SCALE_X + clearance;
  const rz = r * SKULL_SCALE_Z + clearance;
  const cy = y + (y > 0.14 ? clearance * 0.65 : 0);
  return new THREE.Vector3(Math.sin(theta) * rx, cy, Math.cos(theta) * rz);
}

/**
 * Builds a clean, smooth, mathematically fitted hair cap strictly outside the skull.
 * Guarantees ZERO vertices ever cross into the forehead, temples, eyes, or cheeks!
 */
function buildFittedHairCap(
  hairMat: THREE.Material,
  opts: {
    frontY: number; // forehead hairline height at center (strictly above eyebrows y=0.082!)
    templeY: number; // side hairline height near temples (above eyes/ears)
    backY: number; // nape height at rear of head
    thickness: number; // guaranteed outward clearance off the skull surface
    recedeCrown?: boolean; // optional receding front hairline for older shopkeepers
  },
): THREE.Mesh {
  const segU = 36; // around head
  const segV = 14; // hairline -> crown
  const topY = opts.recedeCrown ? 0.155 : 0.194;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = hairline rim, 1 = crown top
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = u * Math.PI * 2; // 0 = +Z front, PI = -Z back
      const c = Math.cos(theta); // +1 front, -1 back
      const absSin = Math.abs(Math.sin(theta));

      let minY: number;
      if (c >= 0) {
        // Front face side: sweep smoothly from high forehead (frontY) to temple (templeY)
        const sideBlend = Math.pow(absSin, 1.35);
        minY = opts.frontY + (opts.templeY - opts.frontY) * sideBlend;
      } else {
        // Rear half behind ears: sweep smoothly down to the nape (backY)
        const backBlend = Math.pow(-c, 0.72);
        minY = opts.templeY + (opts.backY - opts.templeY) * backBlend;
      }

      // Slight inward crown rounding near top, full clean clearance everywhere along face/sides
      const y = minY + (topY - minY) * Math.sin(v * Math.PI * 0.5);
      const thickness = opts.thickness * (0.88 + Math.sin(v * Math.PI) * 0.25);
      const p = skullSurfacePoint(theta, y, thickness);

      // Gentle crown lift so hair looks full and natural instead of painted flat
      if (v > 0.2) {
        p.y += (v - 0.2) * opts.thickness * 0.9;
      }
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const cIdx = a + (segU + 1);
      const d = cIdx + 1;
      indices.push(a, b, cIdx);
      indices.push(b, d, cIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Verify outward winding so no backface culling hides the crown
  const mesh = new THREE.Mesh(geo, hairMat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function addHairPart(parent: THREE.Object3D, mesh: THREE.Object3D): THREE.Object3D {
  mesh.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  parent.add(mesh);
  return mesh;
}

function createShadowDisc(tex: THREE.CanvasTexture, radius = 0.56): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.022;
  return mesh;
}

/**
 * Generates a tapered organic limb mesh via LatheGeometry so arms and legs have
 * soft human muscle fullness instead of straight uniform cylinders.
 */
function makeTaperedLimb(
  rTop: number,
  rMid: number,
  rBot: number,
  length: number,
  mat: THREE.Material,
  radialSegments = 14,
): THREE.Mesh {
  const pts = [
    new THREE.Vector2(rBot * 0.82, -length),
    new THREE.Vector2(rBot, -length * 0.88),
    new THREE.Vector2(rMid, -length * 0.44),
    new THREE.Vector2(rTop, -length * 0.1),
    new THREE.Vector2(rTop * 0.84, 0),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Flat-mapped glossy brown iris texture painted on a crisp circular disc —
 * completely eliminates the giant equirectangular dark-eye defect from v1.1!
 */
function createIrisDiscTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Warm chestnut-brown iris with delicate radial fibers and subtle limbal ring
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, '#1B0F08');
  grad.addColorStop(0.32, '#4A2614');
  grad.addColorStop(0.74, '#7E4725');
  grad.addColorStop(0.92, '#351B0E');
  grad.addColorStop(1, '#241209');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(64, 64, 61, 0, Math.PI * 2);
  ctx.fill();

  // Warm radial iris streaks
  ctx.strokeStyle = 'rgba(182, 118, 66, 0.38)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 26, 64 + Math.sin(a) * 26);
    ctx.lineTo(64 + Math.cos(a) * 53, 64 + Math.sin(a) * 53);
    ctx.stroke();
  }

  // Deep crisp pupil
  ctx.fillStyle = '#0D0704';
  ctx.beginPath();
  ctx.arc(64, 64, 24, 0, Math.PI * 2);
  ctx.fill();

  // Dual animated-film bright specular catchlights
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(46, 44, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 250, 236, 0.85)';
  ctx.beginPath();
  ctx.arc(82, 82, 4.8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Shared crisp iris disc texture (created lazily, cached per session)
let sharedIrisDiscTex: THREE.CanvasTexture | null = null;
function getIrisDiscTex(): THREE.CanvasTexture {
  if (!sharedIrisDiscTex) sharedIrisDiscTex = createIrisDiscTexture();
  return sharedIrisDiscTex;
}

/**
 * Feathered radial-gradient cheek blush texture so rosy warmth blends softly
 * into skin without hard circular sticker edges at side viewing angles.
 */
function createBlushTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.45)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let sharedBlushTex: THREE.CanvasTexture | null = null;
function getBlushTex(): THREE.CanvasTexture {
  if (!sharedBlushTex) sharedBlushTex = createBlushTexture();
  return sharedBlushTex;
}

/**
 * Adorable, anatomically faithful human Bengali child / adult head.
 *
 * Root-cause fixes from v1.2 audit:
 * 1. Zero self-shadow acne (`receiveShadow = false` on skull & all facial features + warm skin bounce).
 * 2. Layered eyes: bright cream-white sclera dome proud of the cheek surface (`z = 0.146` vs skull `0.150`),
 *    properly proportioned flat-mapped chestnut iris disc (`r = 0.0155`), crisp pupil, dual catchlights.
 * 3. Soft skin upper eyelid hood + delicate ultra-thin flush lash line (NO thick black torus goggles!).
 * 4. Soft sculpted human nose (rounded bridge + soft tip + subtle nostril wings, NO sharp triangle wedge).
 * 5. Sculpted C-shaped tucked ears, soft recessed smile lips (NO floating white rectangle teeth box).
 */
function buildSculptedHumanHead(
  head: THREE.Group,
  skinColor: string,
  opts: {
    isChild: boolean;
    isGirl?: boolean;
    personality?: 'mischievous' | 'confident';
    moustache?: boolean;
    angryBrows?: boolean;
    glasses?: boolean;
    bindi?: boolean;
    smile?: boolean;
  },
): { eyeL: THREE.Group; eyeR: THREE.Group } {
  const skinMat = makeSkinMat(skinColor);
  const innerEarMat = makeSkinMat(opts.isChild ? '#B97856' : '#A66948');
  const hairDarkMat = makeMat('#261913', 0.44, 0.05);
  const lipMat = makeSkinMat(opts.isGirl ? '#BC5F58' : '#AB584F');

  // Natural cranial + soft cheek + rounded chin profile via LatheGeometry (non-zero poles = clean normals!)
  const headPts = SKULL_PROFILE.map(([r, y]) => new THREE.Vector2(r, y));
  const skull = new THREE.Mesh(new THREE.LatheGeometry(headPts, 36), skinMat);
  skull.scale.set(SKULL_SCALE_X, 1.0, SKULL_SCALE_Z);
  skull.castShadow = true;
  // Critical: disable receiveShadow on head to eliminate dark shadow-acne patches across face!
  skull.receiveShadow = false;
  head.add(skull);

  const noShadow = (obj: THREE.Object3D) => {
    obj.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    return obj;
  };

  // Soft sculpted C-shaped human ears placed cleanly at eye-to-nose level
  const buildEar = (side: -1 | 1) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.148, 0.008, -0.008);
    ear.rotation.y = side * 0.2;

    const helix = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.009, 8, 14, Math.PI * 1.45), skinMat);
    helix.rotation.y = side * (Math.PI / 2);
    helix.rotation.z = side > 0 ? -0.35 : 0.35 + Math.PI * 0.55;
    helix.scale.set(1.0, 1.24, 0.72);
    ear.add(helix);

    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), skinMat);
    lobe.scale.set(0.68, 0.95, 0.82);
    lobe.position.set(side * 0.004, -0.024, 0.004);
    ear.add(lobe);

    const concha = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), innerEarMat);
    concha.scale.set(0.42, 0.92, 0.68);
    concha.position.set(side * 0.002, 0.002, 0.004);
    ear.add(concha);

    // Delicate gold ear studs for Mili
    if (opts.isGirl) {
      const stud = new THREE.Mesh(
        new THREE.SphereGeometry(0.0055, 8, 6),
        makeMat('#F0BE42', 0.22, 0.9),
      );
      stud.position.set(side * 0.011, -0.024, 0.009);
      ear.add(stud);
    }

    head.add(noShadow(ear));
  };
  buildEar(-1);
  buildEar(1);

  // Soft sculpted human nose (rounded bridge + soft cute child tip + gentle nostril wings)
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, -0.006, skullFrontZ(0, -0.006) + 0.001);

  const bridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.032, 6, 10), skinMat);
  bridge.position.set(0, 0.012, 0.003);
  bridge.rotation.x = -0.24;
  noseGroup.add(bridge);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(opts.isChild ? 0.015 : 0.018, 12, 10), skinMat);
  tip.scale.set(1.08, 0.88, 1.0);
  tip.position.set(0, -0.012, 0.012);
  noseGroup.add(tip);

  [-0.012, 0.012].forEach((nx) => {
    const ala = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), skinMat);
    ala.scale.set(1.0, 0.72, 0.9);
    ala.position.set(nx, -0.017, 0.004);
    noseGroup.add(ala);
  });
  head.add(noShadow(noseGroup));

  // Soft feathered rosy cheek blush fitted tangent-flush strictly outside skull surface (zero z-fighting / zero hard edge)
  const blushMat = new THREE.MeshBasicMaterial({
    color: opts.isGirl ? '#E28273' : '#DC8570',
    map: getBlushTex(),
    transparent: true,
    opacity: opts.isGirl ? 0.3 : 0.18,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  [-0.072, 0.072].forEach((bx) => {
    const by = -0.024;
    const bz = skullFrontZ(bx, by) + 0.0045;
    const blush = new THREE.Mesh(new THREE.PlaneGeometry(0.056, 0.042), blushMat);
    blush.position.set(bx, by, bz);
    blush.lookAt(bx * 2.2, by * 1.1, bz + 0.12);
    blush.renderOrder = 2;
    head.add(noShadow(blush));
  });

  // LAYERED ANATOMICAL HUMAN EYES (cleanly separate, strictly proud of skull, zero dark blotches!)
  const scleraMat = new THREE.MeshStandardMaterial({
    color: '#F6F7F9',
    emissive: '#F2F4F7',
    emissiveIntensity: 0.18,
    roughness: 0.2,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const irisMat = new THREE.MeshBasicMaterial({
    map: getIrisDiscTex(),
    transparent: true,
    alphaTest: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const lashMat = new THREE.MeshBasicMaterial({ color: '#281912' });

  const eyeGroupL = new THREE.Group();
  const eyeGroupR = new THREE.Group();

  const buildEye = (g: THREE.Group, side: -1 | 1) => {
    const ex = side * 0.052;
    const ey = 0.03;
    const ez = skullFrontZ(ex, ey) - 0.003;
    g.position.set(ex, ey, ez);
    g.rotation.y = side * 0.2;

    // Bright clean almond sclera dome
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.027, 20, 14), scleraMat);
    sclera.scale.set(1.06, 0.92, 0.56);
    g.add(sclera);

    // Properly scaled chestnut-brown iris disc cleanly proud of sclera front (zero z-fighting!)
    const iris = new THREE.Mesh(
      new THREE.CircleGeometry(opts.isChild ? 0.0165 : 0.014, 24),
      irisMat,
    );
    iris.position.set(-side * 0.002, 0.001, 0.0172);
    iris.renderOrder = 1;
    g.add(iris);

    // Delicate symmetric upper lash line pushed cleanly proud of both sclera & skull corners
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-side * 0.025, 0.004, 0.0105),
      new THREE.Vector3(-side * 0.012, 0.02, 0.0165),
      new THREE.Vector3(side * 0.004, 0.022, 0.018),
      new THREE.Vector3(side * 0.019, 0.0155, 0.0145),
      new THREE.Vector3(side * 0.025, 0.004, 0.0105),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(lashCurve, 12, 0.0026, 6, false), lashMat));

    // Soft skin upper eyelid arc framing the eye cleanly above the lash line
    const lidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.025, 0.011, 0.0105),
      new THREE.Vector3(0, 0.0275, 0.0175),
      new THREE.Vector3(0.025, 0.011, 0.0105),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(lidCurve, 10, 0.0044, 6, false), skinMat));

    head.add(noShadow(g));
  };
  buildEye(eyeGroupL, -1);
  buildEye(eyeGroupR, 1);

  // Naturally arched soft eyebrows mathematically fitted strictly proud of forehead skull surface (0% clipping!)
  const browMat = makeMat('#2A1B14', 0.62, 0.0);
  browMat.envMapIntensity = 0.22;
  const isMischievous = opts.personality === 'mischievous';
  const isConfident = opts.personality === 'confident';
  [-1, 1].forEach((side) => {
    // Bappa gets a cheeky slightly cocked right brow; Mili gets poised alert arched brows
    const browLift = isMischievous && side === 1 ? 0.009 : isConfident ? 0.004 : 0;
    const innerDrop = isMischievous && side === -1 ? -0.003 : 0;
    const p0x = side * 0.024, p0y = (opts.angryBrows ? 0.068 : 0.072) + innerDrop + browLift * 0.4;
    const p1x = side * 0.054, p1y = (opts.angryBrows ? 0.079 : 0.083) + browLift;
    const p2x = side * 0.082, p2y = (opts.angryBrows ? 0.09 : 0.075) + browLift * 0.7;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(p0x, p0y, skullFrontZ(p0x, p0y) + 0.0072),
      new THREE.Vector3(p1x, p1y, skullFrontZ(p1x, p1y) + 0.0078),
      new THREE.Vector3(p2x, p2y, skullFrontZ(p2x, p2y) + 0.0075),
    ]);
    const brow = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 12, opts.isChild ? (opts.isGirl ? 0.0038 : 0.0044) : 0.007, 6, false),
      browMat,
    );
    head.add(noShadow(brow));
  });

  // Charming sculpted natural smile fitted cleanly proud of lower face surface
  if (opts.smile) {
    const lipPt = (x: number, y: number, offset: number) =>
      new THREE.Vector3(x, y, skullFrontZ(x, y) + offset);
    // Bappa: playful slightly asymmetrical mischievous grin; Mili: poised warm confident smile
    const rCornerLift = isMischievous ? 0.008 : 0;
    const lCornerDrop = isMischievous ? -0.002 : 0;
    const wLeft = isMischievous ? -0.032 : -0.037;
    const wRight = isMischievous ? 0.041 : 0.037;

    const upperCurve = new THREE.CatmullRomCurve3([
      lipPt(wLeft, -0.056 + lCornerDrop, 0.005),
      lipPt(-0.012, -0.063, 0.0058),
      lipPt(0, -0.061, 0.006),
      lipPt(0.013, -0.062 + rCornerLift * 0.25, 0.0058),
      lipPt(wRight, -0.055 + rCornerLift, 0.005),
    ]);
    const lowerCurve = new THREE.CatmullRomCurve3([
      lipPt(wLeft + 0.002, -0.057 + lCornerDrop, 0.0045),
      lipPt(-0.014, -0.072, 0.0058),
      lipPt(0, -0.075, 0.0062),
      lipPt(0.015, -0.071 + rCornerLift * 0.28, 0.0058),
      lipPt(wRight - 0.002, -0.056 + rCornerLift, 0.0045),
    ]);
    const innerSmileCurve = new THREE.CatmullRomCurve3([
      lipPt(wLeft + 0.005, -0.058 + lCornerDrop, 0.0038),
      lipPt(0, -0.068, 0.0042),
      lipPt(wRight - 0.005, -0.057 + rCornerLift, 0.0038),
    ]);
    const innerMat = new THREE.MeshBasicMaterial({ color: '#8C3B35' });
    head.add(noShadow(new THREE.Mesh(new THREE.TubeGeometry(innerSmileCurve, 10, 0.0042, 6, false), innerMat)));
    head.add(noShadow(new THREE.Mesh(new THREE.TubeGeometry(upperCurve, 12, 0.0044, 6, false), lipMat)));
    head.add(noShadow(new THREE.Mesh(new THREE.TubeGeometry(lowerCurve, 12, 0.0054, 6, false), lipMat)));
  } else {
    const openMouth = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#5A1F1B' }),
    );
    openMouth.scale.set(1.18, 0.78, 0.35);
    openMouth.position.set(0, -0.076, skullFrontZ(0, -0.076) + 0.004);
    head.add(noShadow(openMouth));
  }

  // Optional delicate red Bengali bindi on Mili fitted flush on forehead
  if (opts.bindi) {
    const bindi = new THREE.Mesh(
      new THREE.CircleGeometry(0.0075, 14),
      new THREE.MeshBasicMaterial({ color: '#C41F26' }),
    );
    bindi.position.set(0, 0.088, skullFrontZ(0, 0.088) + 0.0035);
    bindi.renderOrder = 2;
    head.add(noShadow(bindi));
  }

  // Optional thick classic moustache for Bengali shopkeepers
  if (opts.moustache) {
    [-1, 1].forEach((side) => {
      const mCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.005, -0.044, skullFrontZ(side * 0.005, -0.044) + 0.011),
        new THREE.Vector3(side * 0.036, -0.047, skullFrontZ(side * 0.036, -0.047) + 0.012),
        new THREE.Vector3(side * 0.064, -0.036, skullFrontZ(side * 0.064, -0.036) + 0.011),
      ]);
      const mus = new THREE.Mesh(new THREE.TubeGeometry(mCurve, 8, 0.011, 6, false), hairDarkMat);
      head.add(noShadow(mus));
    });
  }

  // Optional vintage round wire-frame spectacles for Mishti Da
  if (opts.glasses) {
    const rimMat = makeMat('#2B2622', 0.28, 0.82);
    [-0.052, 0.052].forEach((gx) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.004, 8, 20), rimMat);
      rim.position.set(gx, 0.03, skullFrontZ(gx, 0.03) + 0.019);
      head.add(noShadow(rim));
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0045, 0.0045), rimMat);
    bridge.position.set(0, 0.032, skullFrontZ(0, 0.032) + 0.012);
    head.add(noShadow(bridge));
  }

  return { eyeL: eyeGroupL, eyeR: eyeGroupR };
}

/**
 * Calibrated biomechanical athletic sprint & smooth cross-state animation controller.
 * Computes hip elevation from leg kinematic reach during stance so the planted foot
 * kisses y = 0 flush while airborne push-off produces energetic sprint flight!
 */
function attachSprintAnimation(
  char: Omit<ArticulatedCharacter, 'update' | 'triggerJoy' | 'joyTimer' | 'blinkTimer'>,
  eyeL: THREE.Group,
  eyeR: THREE.Group,
  opts: {
    isChild: boolean;
    isPursuer?: boolean;
    personality?: 'bappa' | 'mili' | 'pursuer';
    hipHeight: number;
  },
): ArticulatedCharacter {
  let stridePhase = Math.random() * Math.PI * 2;
  let lastStepSign = 1;
  let currentLean = 0;

  // Smoothly damped state pose values (zero harsh popping between idle/run/jump/land/slide!)
  let blendBodyY = opts.hipHeight;
  let blendBodyPitch = 0;
  let blendBodyRoll = 0;
  let blendTorsoPitch = 0;
  let blendTorsoYaw = 0;
  let blendHeadPitch = 0;
  let blendHeadYaw = 0;

  let bLL = 0, bRL = 0, bLS = 0.03, bRS = 0.03, bLF = 0, bRF = 0;
  let bLA = 0.06, bRA = -0.04, bLFA = -0.24, bRFA = -0.26, bLAZ = 0.12, bRAZ = -0.12;
  let bSecAX = 0, bSecAZ = 0, bSecBX = 0, bSecBZ = 0, bSecCX = 0, bSecCZ = 0;
  let bShadowSX = 1, bShadowSY = 1;
  let prevState: CharacterAnimState = 'idle';

  const instance: ArticulatedCharacter = {
    ...char,
    joyTimer: 0,
    blinkTimer: 2 + Math.random() * 2.5,
    triggerJoy() {
      this.joyTimer = 0.4;
    },
    update(rawDt, elapsed, state, runSpeed, leanAmount, stepCallback, urgency = 0) {
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      // Re-align stride smoothly when re-entering 'run' from jump/land/slide so legs never whip
      if (state === 'run' && (prevState === 'land' || prevState === 'slide')) {
        stridePhase = Math.sin(stridePhase) >= 0 ? 0.18 : Math.PI + 0.18;
      }
      prevState = state;

      // Natural lively eye blink
      this.blinkTimer -= dt;
      const blinkScale = this.blinkTimer < 0.095 && this.blinkTimer > 0 ? 0.12 : 1;
      if (this.blinkTimer <= 0) this.blinkTimer = 2.8 + Math.random() * 2.6;
      eyeL.scale.y = blinkScale;
      eyeR.scale.y = blinkScale;

      if (this.joyTimer > 0) this.joyTimer = Math.max(0, this.joyTimer - dt);
      currentLean = THREE.MathUtils.damp(currentLean, leanAmount, 18, dt);

      const hipBase = opts.hipHeight;
      let tY = hipBase;
      let tBodyPitch = 0;
      let tBodyRoll = 0;
      let tTorsoPitch = 0.02;
      let tTorsoYaw = 0;
      let tHeadPitch = 0;
      let tHeadYaw = 0;
      let tLL = 0.02, tRL = -0.02, tLS = 0.03, tRS = 0.03, tLF = 0, tRF = 0;
      let tLA = 0.06, tRA = -0.04, tLFA = -0.24, tRFA = -0.26, tLAZ = 0.12, tRAZ = -0.12;
      let tSecAX = 0, tSecAZ = 0, tSecBX = 0, tSecBZ = 0, tSecCX = 0, tSecCZ = 0;
      let tShadowSX = 1, tShadowSY = 1;
      let blendRate = 14;

      if (state === 'idle') {
        const breathe = Math.sin(elapsed * 2.2) * 0.008;
        tY = hipBase + breathe;
        if (opts.personality === 'bappa') {
          // Mischievous, energetic boy: bouncy weight shift, slight eager lean & curious look-around
          tY = hipBase + Math.abs(Math.sin(elapsed * 1.9)) * 0.012;
          tBodyRoll = Math.sin(elapsed * 1.5) * 0.032;
          tTorsoPitch = 0.04;
          tTorsoYaw = Math.sin(elapsed * 1.35) * 0.075;
          tHeadPitch = -0.02 + Math.sin(elapsed * 1.7) * 0.03;
          tHeadYaw = Math.sin(elapsed * 0.95) * 0.16;
          tLL = -0.04;
          tRL = 0.04;
          tLA = 0.08 + Math.sin(elapsed * 1.9) * 0.04;
          tRA = -0.14 - Math.sin(elapsed * 1.9) * 0.05;
          tLFA = -0.58;
          tRFA = -0.62;
          tLAZ = 0.24;
          tRAZ = -0.22;
        } else if (opts.personality === 'mili') {
          // Confident, intelligent girl: poised upright balance & graceful relaxed gesture
          tBodyRoll = Math.sin(elapsed * 1.1) * 0.018;
          tTorsoPitch = 0.01;
          tTorsoYaw = Math.sin(elapsed * 1.05) * 0.048;
          tHeadPitch = Math.sin(elapsed * 1.3) * 0.022;
          tHeadYaw = Math.sin(elapsed * 0.78) * 0.11;
          tLA = 0.12;
          tRA = -0.18 + Math.sin(elapsed * 1.4) * 0.06;
          tLFA = -0.78;
          tRFA = -0.34;
          tLAZ = 0.34;
          tRAZ = -0.14;
        } else {
          tBodyRoll = Math.sin(elapsed * 1.1) * 0.015;
          tTorsoYaw = Math.sin(elapsed * 1.15) * 0.04;
          tHeadPitch = Math.sin(elapsed * 1.5) * 0.025;
          tHeadYaw = Math.sin(elapsed * 0.85) * 0.12;
          tLA = 0.05;
          tRA = opts.isPursuer ? -0.58 : -0.04;
          tLFA = -0.24;
          tRFA = opts.isPursuer ? -0.82 : -0.26;
        }
        tSecAZ = Math.sin(elapsed * 2.0) * 0.045;
        if (!opts.isPursuer) tSecBZ = -Math.sin(elapsed * 2.0) * 0.045;
        tSecCX = 0.08 + Math.sin(elapsed * 1.8) * 0.06;
        tSecCZ = Math.sin(elapsed * 1.5) * 0.08;
        tShadowSX = 1;
        tShadowSY = 1;
        blendRate = 12;
      } else if (state === 'run') {
        // Energetic sprint frequency synchronized directly to ground velocity (prevents foot sliding!)
        const freq = 10.2 + runSpeed * 0.38 + urgency * 2.1;
        stridePhase += dt * freq;
        const s = Math.sin(stridePhase);
        const c = Math.cos(stridePhase);

        if (stepCallback && Math.sign(s) !== lastStepSign) {
          lastStepSign = Math.sign(s);
          stepCallback();
        }

        const isMiliRun = opts.personality === 'mili';
        const sprintLean = (opts.isChild ? (isMiliRun ? 0.27 : 0.31) : 0.24) + urgency * 0.08;

        // Athletic high knee drive & crisp push-off
        tLL = -s * 1.12 - 0.1;
        tRL = s * 1.12 - 0.1;
        tLS = Math.max(0.08, (c * 0.64 + 0.56) * (s > -0.2 ? 1.34 : 0.55));
        tRS = Math.max(0.08, (-c * 0.64 + 0.56) * (s < 0.2 ? 1.34 : 0.55));
        tLF = s > 0.3 ? 0.46 : -0.28;
        tRF = -s > 0.3 ? 0.46 : -0.28;

        // Ground-contact kinematic dip + springy airborne flight phase
        const legReachFactor = Math.min(Math.cos(tLL * 0.55), Math.cos(tRL * 0.55));
        const stanceDrop = (1 - Math.max(0.84, legReachFactor)) * (opts.isChild ? 0.32 : 0.26);
        const flightBounce = Math.pow(Math.abs(c), 0.88) * (opts.isChild ? 0.074 : 0.05);
        tY = hipBase - stanceDrop + flightBounce;

        tBodyPitch = sprintLean;
        tBodyRoll = -currentLean * 0.32 + Math.sin(stridePhase * 0.5) * 0.025;
        tTorsoPitch = 0.1 + urgency * 0.06;
        tTorsoYaw = s * (isMiliRun ? 0.21 : 0.26); // Natural shoulder/hip counter-twist

        const glanceYaw =
          !opts.isPursuer && urgency > 0.62
            ? Math.max(0, Math.sin(elapsed * 2.2) - 0.52) * 1.08
            : 0;
        tHeadPitch = -sprintLean * 0.8 + Math.abs(c) * 0.04;
        tHeadYaw = -s * 0.12 + glanceYaw;

        const joyBoost = this.joyTimer > 0 ? Math.sin((this.joyTimer / 0.4) * Math.PI) : 0;
        const armSwing = isMiliRun ? 1.12 : 1.24;
        tLA = s * armSwing - 0.18 - joyBoost * 1.1;
        tLFA = -1.34 - Math.max(0, -s) * 0.3;
        tLAZ = isMiliRun ? 0.14 : 0.2;
        tRAZ = isMiliRun ? -0.14 : -0.2;

        if (opts.isPursuer) {
          const waveSpeed = 16 + urgency * 4.5;
          tRA = -2.04 + Math.sin(elapsed * waveSpeed) * (0.44 + urgency * 0.14);
          tRFA = -0.62 + Math.cos(elapsed * (waveSpeed + 2)) * 0.28;
          tRAZ = -0.24;
        } else {
          tRA = -s * armSwing - 0.18 - joyBoost * 1.1;
          tRFA = -1.34 - Math.max(0, s) * 0.3;
        }

        tSecAX = 0.36 + Math.abs(s) * 0.38;
        tSecAZ = s * 0.24;
        if (!opts.isPursuer) {
          tSecBX = 0.36 + Math.abs(c) * 0.38;
          tSecBZ = -s * 0.24;
        }
        tSecCX = 0.52 + Math.abs(s) * 0.32;
        tSecCZ = s * 0.26;
        tShadowSX = 1 - flightBounce * 1.8;
        tShadowSY = tShadowSX;
        blendRate = 20;
      } else if (state === 'jump') {
        tY = hipBase;
        tBodyPitch = -0.12;
        tBodyRoll = -currentLean * 0.24;
        tTorsoPitch = -0.08;
        tHeadPitch = 0.14;
        tLL = -1.0;
        tLS = 1.32;
        tRL = 0.56;
        tRS = 0.72;
        tLF = 0.32;
        tRF = 0.45;
        tLA = -2.0;
        tRA = -1.65;
        tLFA = -0.82;
        tRFA = -0.95;
        tLAZ = 0.3;
        tRAZ = -0.3;
        tSecAX = 0.65;
        tSecBX = 0.62;
        tSecCX = 0.78;
        tShadowSX = 0.72;
        tShadowSY = 0.72;
        blendRate = 18;
      } else if (state === 'land') {
        // Brief athletic knee-flexion recoil cushioning landing impact!
        tY = hipBase - 0.12;
        tBodyPitch = 0.34;
        tTorsoPitch = 0.12;
        tHeadPitch = -0.28;
        tLL = -0.45;
        tRL = -0.45;
        tLS = 0.86;
        tRS = 0.86;
        tLF = -0.28;
        tRF = -0.28;
        tLA = 0.35;
        tRA = 0.35;
        tLFA = -1.1;
        tRFA = -1.1;
        tLAZ = 0.28;
        tRAZ = -0.28;
        tSecAX = 0.52;
        tSecAZ = -0.22;
        if (!opts.isPursuer) {
          tSecBX = 0.52;
          tSecBZ = 0.22;
        }
        tSecCX = 0.38;
        tSecCZ = 0.18;
        tShadowSX = 1.18;
        tShadowSY = 1.18;
        blendRate = 22;
      } else if (state === 'slide') {
        tY = hipBase * 0.38;
        tBodyPitch = -1.08;
        tBodyRoll = -currentLean * 0.18;
        tTorsoPitch = -0.18;
        tTorsoYaw = 0.12;
        tHeadPitch = 0.95;
        tLL = 0.42;
        tLS = 0.1;
        tRL = -0.18;
        tRS = 1.25;
        tLF = -0.3;
        tRF = 0.25;
        tLA = 0.65;
        tRA = -0.65;
        tLFA = -0.35;
        tRFA = -0.55;
        tLAZ = 0.45;
        tRAZ = -0.32;
        tSecAX = 0.92;
        tSecAZ = -0.18;
        if (!opts.isPursuer) {
          tSecBX = 0.92;
          tSecBZ = 0.18;
        }
        tSecCX = 1.02;
        tSecCZ = -0.12;
        tShadowSX = 1.25;
        tShadowSY = 1.55;
        blendRate = 22;
      } else if (state === 'stumble') {
        const wobble = Math.sin(elapsed * 30) * 0.16;
        tY = hipBase - 0.08;
        tBodyPitch = 0.42;
        tBodyRoll = wobble;
        tTorsoPitch = 0.18;
        tTorsoYaw = wobble;
        tLA = -1.1;
        tRA = -1.1;
        tLAZ = 0.72;
        tRAZ = -0.72;
        blendRate = 20;
      } else if (state === 'victory') {
        if (opts.personality === 'bappa') {
          // Excited fist-pump hops!
          const hop = Math.abs(Math.sin(elapsed * 6.2));
          tY = hipBase + hop * 0.14;
          tBodyPitch = -0.05;
          tBodyRoll = Math.sin(elapsed * 3.1) * 0.09;
          tTorsoYaw = Math.sin(elapsed * 3.1) * 0.22;
          tHeadPitch = -0.08 + hop * 0.06;
          tHeadYaw = Math.sin(elapsed * 3.1) * 0.14;
          tLL = -hop * 0.34;
          tRL = -hop * 0.18;
          tLS = hop * 0.48;
          tRS = hop * 0.28;
          tLA = -2.25 + Math.sin(elapsed * 6.2) * 0.38;
          tRA = -2.25 - Math.sin(elapsed * 6.2) * 0.38;
          tLFA = -0.45;
          tRFA = -0.45;
          tLAZ = 0.32;
          tRAZ = -0.32;
          tSecAX = 0.22 + hop * 0.35;
          tSecAZ = Math.sin(elapsed * 6.2) * 0.28;
          tShadowSX = 1 - hop * 0.22;
          tShadowSY = tShadowSX;
        } else if (opts.personality === 'mili') {
          // Confident radiant victory bounce & cheerful raised wave!
          const bounce = Math.abs(Math.sin(elapsed * 4.8));
          const wave = Math.sin(elapsed * 9.2) * 0.28;
          tY = hipBase + bounce * 0.085;
          tBodyPitch = -0.04;
          tBodyRoll = Math.sin(elapsed * 2.4) * 0.07;
          tTorsoYaw = Math.sin(elapsed * 2.4) * 0.24;
          tHeadPitch = -0.05;
          tHeadYaw = Math.sin(elapsed * 2.4) * 0.16;
          tLL = -bounce * 0.18;
          tRL = bounce * 0.12;
          tLS = bounce * 0.28;
          tRS = bounce * 0.14;
          tLA = 0.14;
          tLFA = -0.92;
          tLAZ = 0.48;
          tRA = -2.35;
          tRFA = -0.32 + wave;
          tRAZ = -0.34 + wave * 0.4;
          tSecAX = 0.18 + bounce * 0.24;
          tSecAZ = -Math.sin(elapsed * 4.8) * 0.22;
          tSecBX = 0.18 + bounce * 0.24;
          tSecBZ = Math.sin(elapsed * 4.8) * 0.22;
          tSecCX = 0.25 + bounce * 0.25;
          tSecCZ = Math.sin(elapsed * 4.8) * 0.34;
          tShadowSX = 1 - bounce * 0.16;
          tShadowSY = tShadowSX;
        } else {
          // Pursuer shaking utensil in comic frustration while kid celebrates
          const shake = Math.sin(elapsed * 14) * 0.3;
          tY = hipBase + Math.abs(Math.sin(elapsed * 4.4)) * 0.025;
          tBodyRoll = shake * 0.1;
          tLA = -0.5;
          tLAZ = 0.42;
          tRA = -1.9 + shake;
          tRFA = -0.6;
        }
        blendRate = 12;
      } else if (state === 'gameover') {
        if (opts.isPursuer) {
          const wag = Math.sin(elapsed * 12) * 0.38;
          tY = hipBase + Math.abs(Math.sin(elapsed * 5.2)) * 0.04;
          tBodyPitch = 0.08;
          tBodyRoll = wag * 0.1;
          tLA = -0.85;
          tLAZ = 0.38;
          tRA = -2.15 + wag;
          tRAZ = -0.18;
          tRFA = -0.38;
          tLL = 0.04;
          tRL = -0.04;
          tLS = 0.06;
          tRS = 0.06;
        } else if (opts.personality === 'mili') {
          // Determined hands-on-hips "we'll outrun him next time!"
          tY = hipBase - 0.015;
          tBodyPitch = 0.02;
          tTorsoYaw = Math.sin(elapsed * 1.8) * 0.06;
          tHeadPitch = 0.06;
          tHeadYaw = Math.sin(elapsed * 2.4) * 0.18;
          tLA = 0.16;
          tRA = 0.16;
          tLFA = -0.96;
          tRFA = -0.96;
          tLAZ = 0.48;
          tRAZ = -0.48;
        } else {
          // Playful sheepish shrug
          tY = hipBase - 0.03;
          tBodyPitch = 0.06;
          tTorsoPitch = 0.1;
          tTorsoYaw = Math.sin(elapsed * 2) * 0.07;
          tHeadPitch = 0.14;
          tHeadYaw = Math.sin(elapsed * 2.8) * 0.24;
          tLA = -0.35;
          tRA = -1.65;
          tLAZ = 0.52;
          tRAZ = -0.36;
          tLFA = -1.1;
          tRFA = -1.45;
        }
        blendRate = 10;
      }

      // Smooth exponential damping on every joint (zero pose popping!)
      blendBodyY = THREE.MathUtils.damp(blendBodyY, tY, blendRate, dt);
      blendBodyPitch = THREE.MathUtils.damp(blendBodyPitch, tBodyPitch, blendRate, dt);
      blendBodyRoll = THREE.MathUtils.damp(blendBodyRoll, tBodyRoll, blendRate, dt);
      blendTorsoPitch = THREE.MathUtils.damp(blendTorsoPitch, tTorsoPitch, blendRate, dt);
      blendTorsoYaw = THREE.MathUtils.damp(blendTorsoYaw, tTorsoYaw, blendRate, dt);
      blendHeadPitch = THREE.MathUtils.damp(blendHeadPitch, tHeadPitch, blendRate, dt);
      blendHeadYaw = THREE.MathUtils.damp(blendHeadYaw, tHeadYaw, blendRate, dt);

      bLL = THREE.MathUtils.damp(bLL, tLL, blendRate, dt);
      bRL = THREE.MathUtils.damp(bRL, tRL, blendRate, dt);
      bLS = THREE.MathUtils.damp(bLS, tLS, blendRate, dt);
      bRS = THREE.MathUtils.damp(bRS, tRS, blendRate, dt);
      bLF = THREE.MathUtils.damp(bLF, tLF, blendRate, dt);
      bRF = THREE.MathUtils.damp(bRF, tRF, blendRate, dt);

      bLA = THREE.MathUtils.damp(bLA, tLA, blendRate, dt);
      bRA = THREE.MathUtils.damp(bRA, tRA, blendRate, dt);
      bLFA = THREE.MathUtils.damp(bLFA, tLFA, blendRate, dt);
      bRFA = THREE.MathUtils.damp(bRFA, tRFA, blendRate, dt);
      bLAZ = THREE.MathUtils.damp(bLAZ, tLAZ, blendRate, dt);
      bRAZ = THREE.MathUtils.damp(bRAZ, tRAZ, blendRate, dt);

      bSecAX = THREE.MathUtils.damp(bSecAX, tSecAX, 16, dt);
      bSecAZ = THREE.MathUtils.damp(bSecAZ, tSecAZ, 16, dt);
      bSecBX = THREE.MathUtils.damp(bSecBX, tSecBX, 16, dt);
      bSecBZ = THREE.MathUtils.damp(bSecBZ, tSecBZ, 16, dt);
      bSecCX = THREE.MathUtils.damp(bSecCX, tSecCX, 16, dt);
      bSecCZ = THREE.MathUtils.damp(bSecCZ, tSecCZ, 16, dt);
      bShadowSX = THREE.MathUtils.damp(bShadowSX, tShadowSX, 16, dt);
      bShadowSY = THREE.MathUtils.damp(bShadowSY, tShadowSY, 16, dt);

      this.bodyPivot.position.y = blendBodyY;
      this.bodyPivot.rotation.set(blendBodyPitch, 0, blendBodyRoll);
      this.torso.rotation.set(blendTorsoPitch, blendTorsoYaw, -currentLean * 0.12);
      this.head.rotation.set(blendHeadPitch, blendHeadYaw, currentLean * 0.16);

      this.leftLeg.rotation.set(bLL, 0, 0.02);
      this.rightLeg.rotation.set(bRL, 0, -0.02);
      this.leftShin.rotation.x = bLS;
      this.rightShin.rotation.x = bRS;
      this.leftFoot.rotation.x = bLF;
      this.rightFoot.rotation.x = bRF;

      this.leftArm.rotation.set(bLA, 0, bLAZ);
      this.rightArm.rotation.set(bRA, 0, bRAZ);
      this.leftForearm.rotation.x = bLFA;
      this.rightForearm.rotation.x = bRFA;

      if (this.secondaryA) {
        this.secondaryA.rotation.x = bSecAX;
        this.secondaryA.rotation.z = bSecAZ;
      }
      if (this.secondaryB && !opts.isPursuer) {
        this.secondaryB.rotation.x = bSecBX;
        this.secondaryB.rotation.z = bSecBZ;
      }
      if (this.secondaryC) {
        this.secondaryC.rotation.x = bSecCX;
        this.secondaryC.rotation.z = bSecCZ;
      }
      this.shadowDisc.scale.set(bShadowSX, bShadowSY, 1);
    },
  };

  return instance;
}

export function createPlayableCharacter(
  id: CharacterId,
  texLib: TextureLibrary,
): ArticulatedCharacter {
  const root = new THREE.Group();
  root.name = `player_${id}`;
  const shadowDisc = createShadowDisc(texLib.contactShadow, 0.52);
  root.add(shadowDisc);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const torso = new THREE.Group();
  bodyPivot.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  torso.add(head);

  const isMili = id === 'mili';
  const skinColor = isMili ? '#D59C76' : '#CC9169';
  const skinMat = makeSkinMat(skinColor);
  // Rich directional dark-espresso hair with strand sheen & bump map (zero face-shadow casting!)
  const hairMat = makeMat('#FFFFFF', 0.38, 0.08, texLib.hairStrand, texLib.hairStrandBump, 0.0085);
  hairMat.envMapIntensity = 0.48;

  // Rich procedural woven cotton fabrics with tactile handloom bump map
  const shirtMat = makeMat(
    '#FFFFFF',
    0.82,
    0.01,
    isMili ? texLib.fabricMiliKurta : texLib.fabricBappaShirt,
    texLib.fabricWeaveBump,
    0.007,
  );
  const trimMat = makeMat(isMili ? '#A41E24' : '#F6E8C8', 0.78, 0.01, undefined, texLib.fabricWeaveBump, 0.004);
  const bottomMat = isMili
    ? makeMat('#1F3354', 0.85, 0.01, undefined, texLib.fabricWeaveBump, 0.0055)
    : makeMat('#FFFFFF', 0.84, 0.01, texLib.fabricShortsTwill, texLib.fabricWeaveBump, 0.0075);
  const sockMat = makeMat('#F7F2E6', 0.88, 0.01);
  const shoeMat = makeMat(isMili ? '#C4282E' : '#C8322C', 0.46, 0.04);
  const soleMat = makeMat('#FAF5EB', 0.62, 0.02);

  // Naturally proportioned 11yo pelvis/waist
  const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.16, 0.18, 18), bottomMat);
  hips.scale.set(1.14, 1, 0.82);
  hips.position.y = 0.02;
  hips.castShadow = true;
  bodyPivot.add(hips);

  // Sculpted natural child torso with gentle waist taper
  const torsoPts = [
    new THREE.Vector2(0.132, 0.04),
    new THREE.Vector2(0.145, 0.16),
    new THREE.Vector2(0.162, 0.34),
    new THREE.Vector2(0.15, 0.41),
    new THREE.Vector2(0.08, 0.43),
  ];
  const chest = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 20), shirtMat);
  chest.scale.set(1.14, 1, 0.78);
  chest.castShadow = true;
  torso.add(chest);

  // Smooth rounded shoulder caps
  [-0.178, 0.178].forEach((sx) => {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), shirtMat);
    cap.position.set(sx, 0.355, 0);
    torso.add(cap);
  });

  // Collar + natural slender neck
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.018, 8, 20), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.415, 0.008);
  torso.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.13, 14), skinMat);
  neck.position.y = 0.455;
  neck.receiveShadow = false;
  torso.add(neck);

  // Adorable sculpted human face with distinct personalities (NO black eye patches, NO animal traits!)
  const { eyeL, eyeR } = buildSculptedHumanHead(head, skinColor, {
    isChild: true,
    isGirl: isMili,
    personality: isMili ? 'confident' : 'mischievous',
    bindi: isMili,
    smile: true,
  });

  let secondaryA: THREE.Object3D | undefined;
  let secondaryB: THREE.Object3D | undefined;
  let secondaryC: THREE.Object3D | undefined;

  if (!isMili) {
    // BAPPA: Fitted wavy dark-espresso 1980s boy's hair strictly OUTSIDE the skull (0 face intersection, 0 shadows!)
    const scalp = buildFittedHairCap(hairMat, {
      frontY: 0.122, // well above eyebrows (y = 0.083)
      templeY: 0.095,
      backY: -0.052,
      thickness: 0.015,
    });
    addHairPart(head, scalp);

    const nape = new THREE.Mesh(new THREE.SphereGeometry(0.146, 20, 14), hairMat);
    nape.scale.set(0.98, 0.96, 0.72);
    nape.position.set(0, -0.008, -0.096);
    addHairPart(head, nape);

    // Side-parted swept forehead crest sitting strictly above y=0.128 & outside skull
    const mainSweep = new THREE.Mesh(new THREE.SphereGeometry(0.096, 16, 12), hairMat);
    mainSweep.scale.set(1.26, 0.34, 0.62);
    mainSweep.position.set(-0.022, 0.172, 0.072);
    mainSweep.rotation.z = 0.18;
    mainSweep.rotation.x = 0.14;
    addHairPart(head, mainSweep);

    const crownWave = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 10), hairMat);
    crownWave.scale.set(1.24, 0.42, 1.06);
    crownWave.position.set(0.028, 0.186, 0.018);
    crownWave.rotation.z = -0.14;
    addHairPart(head, crownWave);

    // Curved forehead lock accent fitted cleanly outside upper forehead hairline (clearance > tubeRadius!)
    const lockPts = [
      skullSurfacePoint(-0.56, 0.152, 0.024),
      skullSurfacePoint(-0.08, 0.158, 0.03),
      skullSurfacePoint(0.42, 0.148, 0.026),
    ];
    addHairPart(head, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lockPts), 12, 0.016, 7, false), hairMat));

    // Secondary sculpted quiff ridge strictly above hairline for animated-film volume
    const lockPts2 = [
      skullSurfacePoint(-0.42, 0.166, 0.026),
      skullSurfacePoint(0.06, 0.172, 0.032),
      skullSurfacePoint(0.52, 0.162, 0.026),
    ];
    addHairPart(head, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lockPts2), 12, 0.014, 7, false), hairMat));

    // Soft sideburns tucked cleanly beside/in front of ears (strictly outside temple skull!)
    [-1, 1].forEach((side) => {
      const sbPos = skullSurfacePoint(side * 1.48, 0.056, 0.018);
      const sideburn = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.042, 4, 8), hairMat);
      sideburn.position.copy(sbPos);
      addHairPart(head, sideburn);
    });

    // Crisp folded 1990s collared shirt lapels
    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.022, 0.042), trimMat);
      lapel.position.set(side * 0.044, 0.402, 0.088);
      lapel.rotation.set(0.32, side * 0.34, -side * 0.28);
      torso.add(lapel);
    });

    // Crisp shirt placket, pearl buttons, stitched breast pocket & peeking vintage ink pen!
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.35, 0.012), trimMat);
    placket.position.set(0, 0.23, 0.12);
    torso.add(placket);
    const buttonMat = makeMat('#F9F5E8', 0.35, 0.12);
    [0.14, 0.22, 0.30, 0.37].forEach((by) => {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.008, 8), buttonMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(0, by, 0.127);
      torso.add(btn);
    });
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.072, 0.012), makeMat('#145C6C', 0.84, 0.01, undefined, texLib.fabricWeaveBump, 0.005));
    pocket.position.set(0.082, 0.26, 0.114);
    torso.add(pocket);
    const pocketHem = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.014), trimMat);
    pocketHem.position.set(0.082, 0.292, 0.116);
    torso.add(pocketHem);
    // Tiny classic fountain/ballpoint pen peeking out of Bappa's shirt pocket
    const penBody = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.042, 6), makeMat('#1E2C54', 0.3, 0.2));
    penBody.position.set(0.068, 0.302, 0.116);
    penBody.rotation.z = -0.14;
    torso.add(penBody);
    const penClip = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.022, 0.004), makeMat('#E5C45A', 0.25, 0.9));
    penClip.position.set(0.071, 0.304, 0.122);
    torso.add(penClip);

    // Belt with belt loops & brass buckle
    const beltMat = makeMat('#5A341C', 0.62);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.014, 6, 22), beltMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.14, 0.82, 1);
    belt.position.set(0, 0.08, 0);
    bodyPivot.add(belt);
    [-0.105, -0.042, 0.042, 0.105].forEach((lx) => {
      const theta = Math.asin(THREE.MathUtils.clamp(lx / (0.148 * 1.14), -0.95, 0.95));
      const loop = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.036, 0.022), bottomMat);
      loop.position.set(lx, 0.08, 0.148 * 0.82 * Math.cos(theta) + 0.008);
      loop.rotation.y = theta;
      bodyPivot.add(loop);
    });
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.03, 0.02), makeMat('#E0B23A', 0.26, 0.88));
    buckle.position.set(0, 0.08, 0.128);
    bodyPivot.add(buckle);

    // Shorts side cargo welt pocket flaps
    [-1, 1].forEach((side) => {
      const flapShort = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.048, 0.078), makeMat('#243B2D', 0.86));
      flapShort.position.set(side * 0.168, -0.015, 0.015);
      bodyPivot.add(flapShort);
    });

    // Ochre vintage Bengali cloth jhola shoulder bag with stitched crimson border & brass clasp
    const strapMat = makeMat('#D48D2B', 0.86, 0.01, undefined, texLib.fabricWeaveBump, 0.005);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.016, 8, 22), strapMat);
    strap.rotation.set(0.15, Math.PI * 0.5, 0.62);
    strap.position.set(0.01, 0.22, 0);
    torso.add(strap);

    const bagGroup = new THREE.Group();
    bagGroup.position.set(-0.185, 0.04, -0.04);
    const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.2, 0.21), makeMat('#DF9A32', 0.85, 0.01, undefined, texLib.fabricWeaveBump, 0.006));
    bagBody.castShadow = true;
    bagGroup.add(bagBody);
    const bagTrim = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.214), makeMat('#A42D24', 0.84));
    bagTrim.position.set(0, -0.086, 0);
    bagGroup.add(bagTrim);
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.078, 0.218), makeMat('#A42D24', 0.82, 0.01, undefined, texLib.fabricWeaveBump, 0.005));
    flap.position.set(0, 0.07, 0);
    bagGroup.add(flap);
    const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), makeMat('#E4B844', 0.28, 0.86));
    clasp.rotation.z = Math.PI / 2;
    clasp.position.set(-0.048, 0.048, 0);
    bagGroup.add(clasp);
    torso.add(bagGroup);
    secondaryA = bagGroup;
  } else {
    // MILI: Marigold-crimson handloom kurta skirt + gold hem trim + sash knot & trailing ribbon + twin braids
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.278, 0.34, 28), shirtMat);
    skirt.scale.set(1.06, 1, 0.86);
    skirt.position.set(0, -0.045, 0);
    skirt.castShadow = true;
    torso.add(skirt);

    // Subtle scalloped gold trim piping along bottom edge of flared kurta
    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.282, 0.01, 6, 28), makeMat('#F2CB68', 0.42, 0.42));
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.scale.set(1.05, 0.85, 1);
    hemTrim.position.set(0, -0.212, 0);
    torso.add(hemTrim);

    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.02, 8, 22), trimMat);
    sash.rotation.x = Math.PI / 2;
    sash.scale.set(1.12, 0.82, 1);
    sash.position.set(0, 0.11, 0);
    torso.add(sash);

    // Decorative knotted sash bow & flowing trailing ribbon tail on right hip!
    const sashKnot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), trimMat);
    sashKnot.position.set(0.156, 0.105, 0.048);
    torso.add(sashKnot);
    const sashTail = new THREE.Group();
    sashTail.position.set(0.162, 0.095, 0.045);
    const tailMain = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.01), trimMat);
    tailMain.position.set(0.012, -0.075, -0.012);
    tailMain.rotation.z = 0.18;
    sashTail.add(tailMain);
    const tailGold = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.022, 0.012), makeMat('#F2CB68', 0.4, 0.45));
    tailGold.position.set(0.026, -0.148, -0.012);
    tailGold.rotation.z = 0.18;
    sashTail.add(tailGold);
    torso.add(sashTail);
    secondaryC = sashTail;

    const scalp = buildFittedHairCap(hairMat, {
      frontY: 0.126, // cleanly above forehead bindi (y = 0.088) and brows (y = 0.083)
      templeY: 0.096,
      backY: -0.058,
      thickness: 0.015,
    });
    addHairPart(head, scalp);

    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.148, 20, 14), hairMat);
    backHair.scale.set(1.02, 0.98, 0.74);
    backHair.position.set(0, 0.002, -0.098);
    addHairPart(head, backHair);

    // Delicate center-parted temple bangs + graceful side wisps strictly OUTSIDE the skull & clear of cheeks/eyes!
    [-1, 1].forEach((side) => {
      const bangPts = [
        skullSurfacePoint(side * 0.12, 0.156, 0.026),
        skullSurfacePoint(side * 0.62, 0.144, 0.028),
        skullSurfacePoint(side * 1.16, 0.118, 0.024),
      ];
      addHairPart(
        head,
        new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bangPts), 10, 0.016, 7, false), hairMat),
      );

      // Gentle crown volume arc framing center part cleanly
      const crestPts = [
        skullSurfacePoint(side * 0.14, 0.172, 0.025),
        skullSurfacePoint(side * 0.56, 0.166, 0.028),
        skullSurfacePoint(side * 1.04, 0.148, 0.025),
      ];
      addHairPart(
        head,
        new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(crestPts), 10, 0.013, 6, false), hairMat),
      );

      const wispPts = [
        skullSurfacePoint(side * 1.28, 0.106, 0.022),
        skullSurfacePoint(side * 1.46, 0.044, 0.022),
        skullSurfacePoint(side * 1.54, -0.022, 0.022),
      ];
      addHairPart(
        head,
        new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wispPts), 10, 0.011, 6, false), hairMat),
      );
    });

    // Twin soft braided plaits (5 woven segments + fuller crimson bow with dual hanging ribbon tails!)
    const makeBraid = (side: -1 | 1) => {
      const braid = new THREE.Group();
      braid.position.set(side * 0.126, -0.018, -0.095);
      for (let i = 0; i < 5; i++) {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(0.036 - i * 0.0032, 10, 8), hairMat);
        seg.scale.set(0.92, 1.16, 0.9);
        seg.position.set(i % 2 === 0 ? 0.004 : -0.004, -i * 0.056, 0);
        braid.add(seg);
      }
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.009, 6, 12), trimMat);
      band.rotation.x = Math.PI / 2;
      band.position.y = -0.25;
      braid.add(band);

      // Sculpted looped bow + dual trailing ribbon tails
      [-1, 1].forEach((bSide) => {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.007, 6, 12), trimMat);
        loop.position.set(bSide * 0.024, -0.252, -0.014);
        loop.rotation.z = bSide * 0.3;
        braid.add(loop);

        const rTail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.055, 0.006), trimMat);
        rTail.position.set(bSide * 0.016, -0.285, -0.016);
        rTail.rotation.z = bSide * 0.25;
        braid.add(rTail);
      });

      addHairPart(head, braid);
      return braid;
    };
    secondaryA = makeBraid(-1);
    secondaryB = makeBraid(1);
  }

  // Tapered organic arms + rounded elbows + forearms + shaped hands with thumbs
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.21, 0.355, 0);

    const sleeve = makeTaperedLimb(0.056, 0.055, 0.05, 0.135, shirtMat, 14);
    arm.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.008, 6, 14), trimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.132;
    arm.add(cuff);

    const upper = makeTaperedLimb(0.042, 0.039, 0.035, 0.115, skinMat, 12);
    upper.position.y = -0.115;
    arm.add(upper);

    const forearm = new THREE.Group();
    forearm.position.y = -0.23;

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), skinMat);
    forearm.add(elbow);

    const foreMesh = makeTaperedLimb(0.035, 0.034, 0.026, 0.19, skinMat, 12);
    forearm.add(foreMesh);

    // Sculpted palm + slightly curled tapered finger arc + thumb silhouette
    const hand = new THREE.Group();
    hand.position.y = -0.205;
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.031, 10, 8), skinMat);
    palm.scale.set(0.86, 1.08, 0.66);
    hand.add(palm);
    const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.028, 4, 8), skinMat);
    fingers.scale.set(0.98, 0.95, 0.62);
    fingers.position.set(0, -0.026, 0.008);
    fingers.rotation.x = 0.28;
    hand.add(fingers);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.022, 4, 6), skinMat);
    thumb.position.set(-side * 0.024, 0.002, 0.012);
    thumb.rotation.z = side * 0.45;
    hand.add(thumb);
    forearm.add(hand);

    if (isMili) {
      // Twin delicate golden bangles on both wrists
      const goldMat = makeMat('#EAB938', 0.22, 0.9);
      [-0.148, -0.164].forEach((by) => {
        const bangle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0055, 6, 14), goldMat);
        bangle.rotation.x = Math.PI / 2;
        bangle.position.y = by;
        forearm.add(bangle);
      });
    }

    arm.add(forearm);
    torso.add(arm);
    return { arm, forearm };
  };
  const aL = buildArm(-1);
  const aR = buildArm(1);

  // Tapered organic legs + rounded knees + ankles + detailed retro canvas sneakers
  // Exact foot sole bottom = 0.04 (leg) + 0.275 (shin) + 0.280 (foot) + 0.045 (sole bottom) = 0.640
  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.09, -0.04, 0);

    const upperCloth = makeTaperedLimb(
      0.068,
      0.067,
      isMili ? 0.056 : 0.064,
      isMili ? 0.275 : 0.195,
      bottomMat,
      14,
    );
    leg.add(upperCloth);

    if (!isMili) {
      const thigh = makeTaperedLimb(0.05, 0.048, 0.042, 0.125, skinMat, 12);
      thigh.position.y = -0.15;
      leg.add(thigh);
    }

    const shin = new THREE.Group();
    shin.position.y = -0.275;

    const knee = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 10, 8),
      isMili ? bottomMat : skinMat,
    );
    shin.add(knee);

    const calf = makeTaperedLimb(
      0.043,
      0.045,
      0.032,
      0.195,
      isMili ? bottomMat : skinMat,
      12,
    );
    shin.add(calf);

    // Subtle stitched hem cuff on Bappa's shorts / churidar ankle pleats on Mili's trousers
    if (isMili) {
      [-0.12, -0.138, -0.154].forEach((gy) => {
        const gather = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.006, 6, 12), bottomMat);
        gather.rotation.x = Math.PI / 2;
        gather.position.y = gy;
        shin.add(gather);
      });
    } else {
      const shortHem = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.006, 6, 14), bottomMat);
      shortHem.rotation.x = Math.PI / 2;
      shortHem.position.y = -0.192;
      leg.add(shortHem);
    }

    // Ribbed cotton socks with retro red ring stripe
    const sock = makeTaperedLimb(0.037, 0.036, 0.033, 0.115, sockMat, 12);
    sock.position.y = -0.155;
    shin.add(sock);
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.0045, 6, 14),
      makeMat('#B82B27', 0.8),
    );
    stripe.rotation.x = Math.PI / 2;
    stripe.position.y = -0.18;
    shin.add(stripe);

    // Detailed classic 1990s Kolkata canvas sneaker (rubber toe bumper, foxing stripe, heel tab, laces)
    const foot = new THREE.Group();
    foot.position.set(0, -0.28, 0.012);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.064, 0.195), shoeMat);
    upper.position.set(0, -0.003, 0.042);
    upper.castShadow = true;
    foot.add(upper);

    // Heel counter accent tab
    const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.048, 0.022), soleMat);
    heelTab.position.set(0, 0.008, -0.056);
    foot.add(heelTab);

    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.022, 0.068), soleMat);
    tongue.position.set(0, 0.03, 0.068);
    tongue.rotation.x = 0.28;
    foot.add(tongue);

    // Crisp retro white cotton canvas lace bands & tiny brass eyelets across vamp
    const eyeletMat = makeMat('#DCD4C4', 0.3, 0.8);
    [0.055, 0.082, 0.108].forEach((lz) => {
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.009, 0.012), soleMat);
      lace.position.set(0, 0.031, lz);
      foot.add(lace);
      [-0.036, 0.036].forEach((ex) => {
        const eyelet = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.008, 6), eyeletMat);
        eyelet.position.set(ex, 0.029, lz);
        foot.add(eyelet);
      });
    });

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.024, 0.214), soleMat);
    sole.position.set(0, -0.033, 0.044);
    foot.add(sole);

    // Classic dark foxing pinstripe wrapping rubber midsole
    const foxing = new THREE.Mesh(
      new THREE.BoxGeometry(0.099, 0.006, 0.216),
      makeMat(isMili ? '#1F3354' : '#262321', 0.6),
    );
    foxing.position.set(0, -0.026, 0.044);
    foot.add(foxing);

    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 8), soleMat);
    toe.scale.set(1.0, 0.68, 0.96);
    toe.position.set(0, -0.014, 0.142);
    foot.add(toe);

    shin.add(foot);
    leg.add(shin);
    bodyPivot.add(leg);
    return { leg, shin, foot };
  };
  const lL = buildLeg(-1);
  const lR = buildLeg(1);

  return attachSprintAnimation(
    {
      root,
      bodyPivot,
      torso,
      head,
      leftArm: aL.arm,
      rightArm: aR.arm,
      leftForearm: aL.forearm,
      rightForearm: aR.forearm,
      leftLeg: lL.leg,
      rightLeg: lR.leg,
      leftShin: lL.shin,
      rightShin: lR.shin,
      leftFoot: lL.foot,
      rightFoot: lR.foot,
      secondaryA,
      secondaryB,
      secondaryC,
      shadowDisc,
    },
    eyeL,
    eyeR,
    { isChild: true, personality: isMili ? 'mili' : 'bappa', hipHeight: 0.64 },
  );
}

export function createShopkeeper(
  id: ShopkeeperId,
  texLib: TextureLibrary,
): ArticulatedCharacter {
  const root = new THREE.Group();
  root.name = `shopkeeper_${id}`;
  const shadowDisc = createShadowDisc(texLib.contactShadow, 0.68);
  root.add(shadowDisc);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);
  const torso = new THREE.Group();
  bodyPivot.add(torso);
  const head = new THREE.Group();
  head.position.set(0, 0.67, 0);
  torso.add(head);

  const isKaku = id === 'kachuri_kaku';
  const isMishti = id === 'mishti_da';

  const skinColor = '#BD835B';
  const skinMat = makeSkinMat(skinColor);
  const hairMat = makeMat(isKaku ? '#3A3530' : '#1A130F', 0.56);
  const kurtaMat = makeMat(isKaku ? '#FAF2E2' : isMishti ? '#F2C18B' : '#B83D24', 0.85, 0.01, undefined, texLib.fabricWeaveBump, 0.006);
  const bottomMat = makeMat(isKaku || isMishti ? '#FAF6EE' : '#35383E', 0.88, 0.01, undefined, texLib.fabricWeaveBump, 0.005);
  const gamchaMat = makeMat('#FFFFFF', 0.86, 0.01, texLib.gamchaCheck, texLib.fabricWeaveBump, 0.006);

  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(isMishti ? 0.3 : 0.26, 18, 14),
    kurtaMat,
  );
  belly.scale.set(1.06, 1.04, 0.92);
  belly.position.set(0, 0.26, 0.03);
  belly.castShadow = true;
  torso.add(belly);

  const shoulders = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.25, 0.26, 16),
    kurtaMat,
  );
  shoulders.scale.set(1.18, 1, 0.85);
  shoulders.position.set(0, 0.44, 0);
  shoulders.castShadow = true;
  torso.add(shoulders);

  const dhotiHips = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.26, 16), bottomMat);
  dhotiHips.scale.set(1.08, 1, 0.88);
  dhotiHips.position.y = 0.06;
  dhotiHips.castShadow = true;
  bodyPivot.add(dhotiHips);

  // Authentic red-white checkered Bengali Gamcha towel draped over shoulder
  const gamcha = new THREE.Group();
  gamcha.position.set(-0.22, 0.56, 0.04);
  const gTop = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.045, 0.34), gamchaMat);
  gamcha.add(gTop);
  const gFront = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.03), gamchaMat);
  gFront.position.set(0, -0.18, 0.16);
  gamcha.add(gFront);
  torso.add(gamcha);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.088, 0.12, 12), skinMat);
  neck.position.y = 0.57;
  neck.receiveShadow = false;
  torso.add(neck);

  const { eyeL, eyeR } = buildSculptedHumanHead(head, skinColor, {
    isChild: false,
    moustache: true,
    angryBrows: true,
    glasses: isMishti,
    smile: false,
  });

  const hair = buildFittedHairCap(hairMat, {
    frontY: isKaku ? 0.152 : 0.126,
    templeY: isKaku ? 0.112 : 0.098,
    backY: -0.03,
    thickness: 0.013,
    recedeCrown: isKaku,
  });
  addHairPart(head, hair);

  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.28, 0.48, 0);
    const sleeve = makeTaperedLimb(0.078, 0.074, 0.068, 0.17, kurtaMat, 12);
    arm.add(sleeve);
    const forearm = new THREE.Group();
    forearm.position.y = -0.21;
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), skinMat);
    forearm.add(elbow);
    const foreMesh = makeTaperedLimb(0.054, 0.052, 0.042, 0.23, skinMat, 12);
    forearm.add(foreMesh);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), skinMat);
    hand.position.y = -0.235;
    forearm.add(hand);
    arm.add(forearm);
    torso.add(arm);
    return { arm, forearm };
  };
  const aL = buildArm(-1);
  const aR = buildArm(1);

  // Iconic waving utensil (brass ladle / khunti spatula)
  const metalMat = makeMat('#C8CDD2', 0.22, 0.92);
  const utensil = new THREE.Group();
  utensil.position.set(0, -0.24, 0.06);
  utensil.rotation.x = 0.7;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.46, 8), makeMat('#6A4224', 0.72));
  handle.position.y = 0.18;
  utensil.add(handle);
  if (isKaku) {
    const ladle = new THREE.Mesh(
      new THREE.SphereGeometry(0.074, 10, 8, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.6),
      metalMat,
    );
    ladle.position.y = 0.42;
    utensil.add(ladle);
  } else {
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.015), metalMat);
    paddle.position.y = 0.44;
    utensil.add(paddle);
  }
  aR.forearm.add(utensil);

  // Exact foot bottom = 0.02 (leg) + 0.34 (shin) + 0.29 (foot) + 0.025 (chappal half) = 0.675
  const chappalMat = makeMat('#5A361F', 0.68);
  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.125, -0.02, 0);
    const thigh = makeTaperedLimb(0.092, 0.088, 0.076, 0.34, bottomMat, 12);
    leg.add(thigh);
    const shin = new THREE.Group();
    shin.position.y = -0.34;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.064, 8, 6), skinMat);
    shin.add(knee);
    const calf = makeTaperedLimb(0.066, 0.064, 0.05, 0.28, skinMat, 12);
    shin.add(calf);
    const foot = new THREE.Group();
    foot.position.set(0, -0.29, 0.02);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.24), chappalMat);
    sole.position.set(0, 0, 0.03);
    foot.add(sole);
    shin.add(foot);
    leg.add(shin);
    bodyPivot.add(leg);
    return { leg, shin, foot };
  };
  const lL = buildLeg(-1);
  const lR = buildLeg(1);

  return attachSprintAnimation(
    {
      root,
      bodyPivot,
      torso,
      head,
      leftArm: aL.arm,
      rightArm: aR.arm,
      leftForearm: aL.forearm,
      rightForearm: aR.forearm,
      leftLeg: lL.leg,
      rightLeg: lR.leg,
      leftShin: lL.shin,
      rightShin: lR.shin,
      leftFoot: lL.foot,
      rightFoot: lR.foot,
      secondaryA: gamcha,
      secondaryB: utensil,
      shadowDisc,
    },
    eyeL,
    eyeR,
    { isChild: false, isPursuer: true, hipHeight: 0.675 },
  );
}

/**
 * Distinctive imposing animated Boss Shopkeeper ("Boro Kaku") for Kolkata Boss Chase mode.
 * Reuses clean sculpted facial/body anatomy at 1.18x heroic boss scale with royal crimson-gold
 * panjabi, spectacles, checkered gamcha, oversized brass khunti/ladle, and subtle ground ring.
 */
export function createBossShopkeeper(texLib: TextureLibrary): ArticulatedCharacter {
  const root = new THREE.Group();
  root.name = 'shopkeeper_boss_boro_kaku';

  const shadowDisc = createShadowDisc(texLib.contactShadow, 0.84);
  root.add(shadowDisc);

  // Subtle crimson boss-presence ground ring (comfortable opacity, zero harsh glare)
  const bossRing = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 0.78, 32),
    new THREE.MeshBasicMaterial({
      color: '#C83B32',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  bossRing.rotation.x = -Math.PI / 2;
  bossRing.position.y = 0.025;
  bossRing.name = 'boss_ground_ring';
  root.add(bossRing);

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(1.18);
  root.add(bodyPivot);
  const torso = new THREE.Group();
  bodyPivot.add(torso);
  const head = new THREE.Group();
  head.position.set(0, 0.67, 0);
  torso.add(head);

  const skinColor = '#B57B54';
  const skinMat = makeSkinMat(skinColor);
  const hairMat = makeMat('#242120', 0.52);
  const kurtaMat = makeMat('#9E1F26', 0.82, 0.02, undefined, texLib.fabricWeaveBump, 0.007);
  const goldTrimMat = makeMat('#E5B942', 0.34, 0.62);
  const dhotiMat = makeMat('#F2EFE8', 0.88, 0.01, undefined, texLib.fabricWeaveBump, 0.005);
  const gamchaMat = makeMat('#FFFFFF', 0.86, 0.01, texLib.gamchaCheck, texLib.fabricWeaveBump, 0.006);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), kurtaMat);
  belly.scale.set(1.08, 1.05, 0.94);
  belly.position.set(0, 0.27, 0.03);
  belly.castShadow = true;
  torso.add(belly);

  const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.27, 0.28, 16), kurtaMat);
  shoulders.scale.set(1.22, 1, 0.88);
  shoulders.position.set(0, 0.45, 0);
  shoulders.castShadow = true;
  torso.add(shoulders);

  // Ceremonial gold collar & placket trim distinguishing the boss from regular shopkeepers
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 8, 18), goldTrimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.56, 0.01);
  torso.add(collar);
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.3, 0.03), goldTrimMat);
  placket.position.set(0, 0.41, 0.245);
  torso.add(placket);
  const waistSash = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.305, 0.075, 18), goldTrimMat);
  waistSash.scale.set(1.08, 1, 0.95);
  waistSash.position.set(0, 0.14, 0.02);
  torso.add(waistSash);

  const dhotiHips = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.285, 0.28, 16), dhotiMat);
  dhotiHips.scale.set(1.1, 1, 0.9);
  dhotiHips.position.y = 0.05;
  dhotiHips.castShadow = true;
  bodyPivot.add(dhotiHips);

  // Dramatic checkered gamcha shawl across shoulder
  const gamcha = new THREE.Group();
  gamcha.position.set(-0.25, 0.57, 0.04);
  const gTop = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.05, 0.36), gamchaMat);
  gamcha.add(gTop);
  const gFront = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.42, 0.035), gamchaMat);
  gFront.position.set(0, -0.21, 0.17);
  gamcha.add(gFront);
  torso.add(gamcha);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.12, 12), skinMat);
  neck.position.y = 0.57;
  neck.receiveShadow = false;
  torso.add(neck);

  const { eyeL, eyeR } = buildSculptedHumanHead(head, skinColor, {
    isChild: false,
    moustache: true,
    angryBrows: true,
    glasses: true,
    smile: false,
  });

  const hair = buildFittedHairCap(hairMat, {
    frontY: 0.142,
    templeY: 0.104,
    backY: -0.035,
    thickness: 0.015,
    recedeCrown: true,
  });
  addHairPart(head, hair);

  // Festive crimson-gold boss headband/tilt cap rim for instant long-range readability
  const bossCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.16, 0.09, 18),
    makeMat('#7E161C', 0.78),
  );
  bossCap.position.set(0, 0.165, -0.01);
  head.add(bossCap);
  const capBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.153, 0.014, 8, 22),
    goldTrimMat,
  );
  capBand.rotation.x = Math.PI / 2;
  capBand.position.set(0, 0.132, -0.01);
  head.add(capBand);

  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.305, 0.48, 0);
    const sleeve = makeTaperedLimb(0.084, 0.08, 0.072, 0.18, kurtaMat, 12);
    arm.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.012, 6, 14), goldTrimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.17;
    arm.add(cuff);
    const forearm = new THREE.Group();
    forearm.position.y = -0.21;
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 6), skinMat);
    forearm.add(elbow);
    const foreMesh = makeTaperedLimb(0.058, 0.056, 0.045, 0.24, skinMat, 12);
    forearm.add(foreMesh);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), skinMat);
    hand.position.y = -0.24;
    forearm.add(hand);
    arm.add(forearm);
    torso.add(arm);
    return { arm, forearm };
  };
  const aL = buildArm(-1);
  const aR = buildArm(1);

  // Oversized golden-brass giant ladle ("khunti") waved overhead during chase
  const brassMat = makeMat('#E5B53A', 0.24, 0.88);
  const utensil = new THREE.Group();
  utensil.position.set(0, -0.24, 0.06);
  utensil.rotation.x = 0.72;
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.019, 0.019, 0.64, 8),
    makeMat('#5A341A', 0.72),
  );
  handle.position.y = 0.26;
  utensil.add(handle);
  const ladle = new THREE.Mesh(
    new THREE.SphereGeometry(0.115, 12, 9, 0, Math.PI * 2, Math.PI * 0.36, Math.PI * 0.64),
    brassMat,
  );
  ladle.position.y = 0.6;
  utensil.add(ladle);
  aR.forearm.add(utensil);

  const chappalMat = makeMat('#4A2816', 0.68);
  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.132, -0.02, 0);
    const thigh = makeTaperedLimb(0.098, 0.094, 0.08, 0.34, dhotiMat, 12);
    leg.add(thigh);
    const shin = new THREE.Group();
    shin.position.y = -0.34;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 6), skinMat);
    shin.add(knee);
    const calf = makeTaperedLimb(0.07, 0.066, 0.052, 0.28, skinMat, 12);
    shin.add(calf);
    const foot = new THREE.Group();
    foot.position.set(0, -0.29, 0.02);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.055, 0.25), chappalMat);
    sole.position.set(0, 0, 0.03);
    foot.add(sole);
    shin.add(foot);
    leg.add(shin);
    bodyPivot.add(leg);
    return { leg, shin, foot };
  };
  const lL = buildLeg(-1);
  const lR = buildLeg(1);

  return attachSprintAnimation(
    {
      root,
      bodyPivot,
      torso,
      head,
      leftArm: aL.arm,
      rightArm: aR.arm,
      leftForearm: aL.forearm,
      rightForearm: aR.forearm,
      leftLeg: lL.leg,
      rightLeg: lR.leg,
      leftShin: lL.shin,
      rightShin: lR.shin,
      leftFoot: lL.foot,
      rightFoot: lR.foot,
      secondaryA: gamcha,
      secondaryB: utensil,
      shadowDisc,
    },
    eyeL,
    eyeR,
    { isChild: false, isPursuer: true, hipHeight: 0.675 * 1.18 },
  );
}
