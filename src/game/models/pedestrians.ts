import * as THREE from 'three';
import { TextureLibrary } from '../textures';

export type PedestrianRole =
  | 'office_man'
  | 'elder_dhoti'
  | 'woman_saree'
  | 'student'
  | 'vendor'
  | 'newspaper_seller'
  | 'customer';

export type PedestrianMode = 'walk' | 'idle' | 'chat' | 'serve' | 'eat' | 'browse';

export interface PedestrianActor {
  group: THREE.Group;
  mode: PedestrianMode;
  role: PedestrianRole;
  variantKey: string;
  phase: number;
  speed: number;
  /** Optional local segment-tangent walking patrol bounds */
  walkMinZ?: number;
  walkMaxZ?: number;
  walkDir?: 1 | -1;
  /** Optional tangent walk anchored to curved street sidewalk */
  walkOriginX?: number;
  walkOriginZ?: number;
  walkTangentX?: number;
  walkTangentZ?: number;
  walkBaseYaw?: number;
  walkDist?: number;
  walkMaxDist?: number;
  update: (dt: number, elapsed: number, moveSpeedOverride?: number) => void;
}

const sharedPedMatCache = new Map<string, THREE.MeshStandardMaterial>();
const sharedBasicMatCache = new Map<string, THREE.MeshBasicMaterial>();
const sharedGeoCache = new Map<string, THREE.BufferGeometry>();

function sharedGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geo = sharedGeoCache.get(key);
  if (!geo) {
    geo = factory();
    geo.userData.shared = true;
    sharedGeoCache.set(key, geo);
  }
  return geo;
}

function makeMat(
  color: string | number,
  roughness = 0.78,
  metalness = 0.02,
  map?: THREE.Texture,
  doubleSide = false,
): THREE.MeshStandardMaterial {
  const cHex = typeof color === 'number' ? color.toString(16) : color.toLowerCase();
  const key = `${cHex}|${roughness.toFixed(2)}|${metalness.toFixed(2)}|${map?.uuid ?? ''}|${doubleSide ? 1 : 0}`;
  let mat = sharedPedMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      ...(map ? { map } : {}),
      ...(doubleSide ? { side: THREE.DoubleSide } : {}),
    });
    mat.userData.shared = true;
    sharedPedMatCache.set(key, mat);
  }
  return mat;
}

function makeBasicMat(
  key: string,
  factory: () => THREE.MeshBasicMaterial,
): THREE.MeshBasicMaterial {
  let mat = sharedBasicMatCache.get(key);
  if (!mat) {
    mat = factory();
    mat.userData.shared = true;
    sharedBasicMatCache.set(key, mat);
  }
  return mat;
}

// Authentic warm 1980s–90s Bengali skin tones & cotton/silk fabric palettes
const SKIN_TONES = ['#C88E66', '#B97E56', '#D49A73', '#AD734C', '#C48A62', '#BA825A', '#CF946D'];
const SHIRT_COLORS = [
  '#F2F2EE',
  '#4D7C9B',
  '#E5C675',
  '#8DA282',
  '#C96F53',
  '#6E7F94',
  '#D9A76A',
  '#A5C0C8',
  '#D48E78',
];
const TROUSER_COLORS = ['#32363E', '#4E4438', '#2B3A4E', '#3E3A32', '#524942'];
const SAREE_COLORS = [
  '#B8293D',
  '#1F6A52',
  '#D48C1C',
  '#6A2E7A',
  '#1E5A88',
  '#C4452C',
  '#8F2D56',
  '#2E7D6B',
];
const SAREE_BORDERS = ['#F4C542', '#B8232A', '#F4F2EE', '#E49B26', '#E63946', '#F0D594'];

// Bounded actor pool for zero-churn segment recycling across endless streets
const MAX_POOL_PER_KEY = 4;
const pedestrianPool = new Map<string, PedestrianActor[]>();

function makeVariantKey(role: PedestrianRole, seed: number): string {
  // 12 distinct visual variants per role keeps crowds rich while keeping pool compact & fast
  return `${role}_${seed % 12}`;
}

export function acquirePedestrian(
  role: PedestrianRole,
  seed: number,
  texLib: TextureLibrary,
  mode: PedestrianMode = 'walk',
): PedestrianActor {
  const key = makeVariantKey(role, seed);
  const bucket = pedestrianPool.get(key);
  if (bucket && bucket.length > 0) {
    const actor = bucket.pop()!;
    actor.mode = mode;
    actor.phase = (seed * 1.73) % (Math.PI * 2);
    actor.walkMinZ = undefined;
    actor.walkMaxZ = undefined;
    actor.walkDir = undefined;
    actor.walkOriginX = undefined;
    actor.walkOriginZ = undefined;
    actor.walkTangentX = undefined;
    actor.walkTangentZ = undefined;
    actor.walkBaseYaw = undefined;
    actor.walkDist = 0;
    actor.walkMaxDist = undefined;
    actor.group.visible = true;
    actor.update(0.016, 0);
    return actor;
  }
  return createPedestrian(role, seed, texLib, mode);
}

export function releasePedestrian(actor: PedestrianActor): void {
  if (actor.group.parent) {
    actor.group.parent.remove(actor.group);
  }
  actor.group.visible = true;
  let bucket = pedestrianPool.get(actor.variantKey);
  if (!bucket) {
    bucket = [];
    pedestrianPool.set(actor.variantKey, bucket);
  }
  if (bucket.length < MAX_POOL_PER_KEY) {
    bucket.push(actor);
  }
}

export function getPedestrianPoolStats(): { cachedVariants: number; pooledActors: number; sharedGeos: number; sharedMats: number } {
  let pooledActors = 0;
  pedestrianPool.forEach((b) => {
    pooledActors += b.length;
  });
  return {
    cachedVariants: pedestrianPool.size,
    pooledActors,
    sharedGeos: sharedGeoCache.size,
    sharedMats: sharedPedMatCache.size + sharedBasicMatCache.size,
  };
}

function buildNpcHead(
  head: THREE.Group,
  skinMat: THREE.MeshStandardMaterial,
  hairMat: THREE.MeshStandardMaterial,
  isFemale: boolean,
  isElder: boolean,
  seed: number,
): void {
  const skull = new THREE.Mesh(sharedGeo('npc_skull', () => new THREE.SphereGeometry(0.125, 14, 12)), skinMat);
  skull.scale.set(0.92, 1.08, 0.98);
  skull.castShadow = false;
  skull.receiveShadow = false;
  head.add(skull);

  // Soft natural jawline taper
  const chin = new THREE.Mesh(sharedGeo('npc_chin', () => new THREE.SphereGeometry(0.088, 10, 8)), skinMat);
  chin.scale.set(0.9, 0.82, 0.9);
  chin.position.set(0, -0.058, 0.018);
  chin.castShadow = false;
  chin.receiveShadow = false;
  head.add(chin);

  // Tucked ears
  const earGeo = sharedGeo('npc_ear', () => new THREE.SphereGeometry(0.024, 6, 6));
  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.45, 1.15, 0.78);
    ear.position.set(s * 0.114, 0.0, -0.008);
    head.add(ear);
  });

  // Natural rounded nose
  const nose = new THREE.Mesh(sharedGeo('npc_nose', () => new THREE.SphereGeometry(0.02, 8, 6)), skinMat);
  nose.scale.set(0.85, 1.25, 1.15);
  nose.position.set(0, -0.01, 0.12);
  head.add(nose);

  // Clean sclera, iris & slightly varied arched brows (never cast shadow onto face!)
  const scleraMat = makeBasicMat('sclera', () => new THREE.MeshBasicMaterial({ color: '#FBF7F0' }));
  const irisMat = makeBasicMat('iris', () => new THREE.MeshBasicMaterial({ color: '#2E1A0E' }));
  const scleraGeo = sharedGeo('npc_sclera', () => new THREE.SphereGeometry(0.018, 8, 6));
  const irisGeo = sharedGeo('npc_iris', () => new THREE.CircleGeometry(0.01, 8));
  const browH = isElder ? 0.009 : 0.007;
  const browGeo = sharedGeo(`npc_brow_${browH}`, () => new THREE.BoxGeometry(0.038, browH, 0.008));

  [-0.042, 0.042].forEach((ex) => {
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.05, 0.88, 0.52);
    sclera.position.set(ex, 0.02, 0.112);
    head.add(sclera);

    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(ex, 0.02, 0.123);
    head.add(iris);

    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(ex, 0.045, 0.117);
    brow.rotation.z = ex < 0 ? 0.08 : -0.08;
    head.add(brow);
  });

  // Soft cheek blush on women
  if (isFemale) {
    const blushMat = makeBasicMat('blush', () =>
      new THREE.MeshBasicMaterial({
        color: '#D97B74',
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      }),
    );
    const blushGeo = sharedGeo('npc_blush', () => new THREE.CircleGeometry(0.018, 8));
    [-0.062, 0.062].forEach((bx) => {
      const blush = new THREE.Mesh(blushGeo, blushMat);
      blush.position.set(bx, -0.016, 0.114);
      blush.rotation.y = bx < 0 ? -0.35 : 0.35;
      head.add(blush);
    });
  }

  // Vintage 1980s–90s spectacles: round wire-rim OR horn-rimmed intellectual glasses
  if (!isFemale && (isElder || seed % 5 === 2)) {
    const isHornRim = !isElder && seed % 2 === 0;
    const rimMat = makeMat(isHornRim ? '#231C16' : '#4A3F32', 0.38, isHornRim ? 0.12 : 0.72);
    const rimGeo = sharedGeo(
      isHornRim ? 'npc_spec_horn' : 'npc_spec_wire',
      () => new THREE.TorusGeometry(0.025, isHornRim ? 0.005 : 0.003, 5, 12),
    );
    [-0.042, 0.042].forEach((gx) => {
      const ring = new THREE.Mesh(rimGeo, rimMat);
      ring.position.set(gx, 0.02, 0.128);
      head.add(ring);
    });
    const bridge = new THREE.Mesh(sharedGeo('npc_spec_bridge', () => new THREE.BoxGeometry(0.034, 0.0045, 0.004)), rimMat);
    bridge.position.set(0, 0.023, 0.128);
    head.add(bridge);
  }

  // Varied mouth & moustache expressions (handlebar, trimmed, clean smile)
  if (!isFemale && (isElder || seed % 3 === 1)) {
    const musW = isElder ? 0.074 : 0.056;
    const mus = new THREE.Mesh(
      sharedGeo(isElder ? 'npc_mus_wide' : 'npc_mus_trim', () => new THREE.BoxGeometry(musW, 0.013, 0.016)),
      hairMat,
    );
    mus.position.set(0, -0.036, 0.118);
    head.add(mus);
  } else {
    const mouth = new THREE.Mesh(
      sharedGeo('npc_mouth', () => new THREE.BoxGeometry(0.042, 0.009, 0.01)),
      makeMat(isFemale ? '#A84B47' : '#8E4940', 0.65),
    );
    mouth.position.set(0, -0.048, 0.116);
    head.add(mouth);
  }

  // Hair cap cleanly seated above forehead & eyes
  const hairArc = isElder && !isFemale ? 0.45 : 0.56 * Math.PI;
  const hairTop = new THREE.Mesh(
    sharedGeo(`npc_haircap_${hairArc.toFixed(2)}`, () => new THREE.SphereGeometry(0.132, 12, 8, 0, Math.PI * 2, 0, hairArc)),
    hairMat,
  );
  hairTop.scale.set(0.95, 1.05, 1.02);
  hairTop.position.set(0, 0.028, -0.016);
  hairTop.castShadow = false;
  hairTop.receiveShadow = false;
  head.add(hairTop);

  // Back hair rounding
  const hairBack = new THREE.Mesh(sharedGeo('npc_hairback', () => new THREE.SphereGeometry(0.118, 10, 8)), hairMat);
  hairBack.scale.set(0.94, 0.96, 0.72);
  hairBack.position.set(0, -0.01, -0.068);
  hairBack.castShadow = false;
  hairBack.receiveShadow = false;
  head.add(hairBack);

  if (isFemale) {
    if (seed % 3 === 1) {
      // Long classic Bengali braid (beni) with red silk ribbon
      const braid = new THREE.Mesh(sharedGeo('npc_braid', () => new THREE.CylinderGeometry(0.032, 0.018, 0.34, 8)), hairMat);
      braid.position.set(0.04, -0.14, -0.115);
      braid.rotation.z = -0.14;
      braid.rotation.x = 0.22;
      head.add(braid);
      const ribbon = new THREE.Mesh(
        sharedGeo('npc_ribbon', () => new THREE.TorusGeometry(0.022, 0.008, 6, 10)),
        makeMat('#D62828', 0.6),
      );
      ribbon.position.set(0.062, -0.27, -0.142);
      ribbon.rotation.x = Math.PI / 2;
      head.add(ribbon);
    } else {
      // Classic Bengali hair bun (khopa)
      const bun = new THREE.Mesh(sharedGeo('npc_bun', () => new THREE.SphereGeometry(0.064, 10, 8)), hairMat);
      bun.position.set(0, -0.02, -0.145);
      head.add(bun);

      if (seed % 2 === 0) {
        const gajra = new THREE.Mesh(
          sharedGeo('npc_gajra', () => new THREE.TorusGeometry(0.056, 0.014, 6, 12)),
          makeMat('#FFF8E6', 0.72),
        );
        gajra.position.set(0, -0.02, -0.118);
        head.add(gajra);
      }
    }

    // Subtle red bindi
    const bindi = new THREE.Mesh(
      sharedGeo('npc_bindi', () => new THREE.CircleGeometry(0.008, 8)),
      makeBasicMat('bindi', () => new THREE.MeshBasicMaterial({ color: '#BD1E24' })),
    );
    bindi.position.set(0, 0.058, 0.124);
    head.add(bindi);
  } else {
    // Distinct 1980s–90s male hairstyles: side-parted wave OR thick curls
    if (!isElder && seed % 3 === 0) {
      const wave = new THREE.Mesh(sharedGeo('npc_hair_wave', () => new THREE.SphereGeometry(0.072, 10, 6)), hairMat);
      wave.scale.set(1.42, 0.52, 0.88);
      wave.position.set(-0.022, 0.118, 0.032);
      wave.rotation.z = -0.12;
      head.add(wave);
    } else if (!isElder && seed % 3 === 2) {
      const crest = new THREE.Mesh(sharedGeo('npc_hair_curl', () => new THREE.BoxGeometry(0.16, 0.048, 0.12)), hairMat);
      crest.position.set(0, 0.122, 0.016);
      crest.rotation.x = 0.12;
      head.add(crest);
    }
  }
}

/**
 * Builds an anatomically proportioned, articulated 1980s–90s Kolkata pedestrian
 * with shared geometries/materials, varied faces/hair/builds, authentic props,
 * and smooth expressive procedural animations.
 */
export function createPedestrian(
  role: PedestrianRole,
  seed: number,
  texLib: TextureLibrary,
  mode: PedestrianMode = 'walk',
): PedestrianActor {
  const variantKey = makeVariantKey(role, seed);
  const group = new THREE.Group();
  group.name = `npc_${variantKey}`;

  const skinMat = makeMat(SKIN_TONES[seed % SKIN_TONES.length], 0.64, 0.01);
  const isFemale = role === 'woman_saree' || (role === 'customer' && seed % 2 === 1);
  const isElder = role === 'elder_dhoti';
  const hairColor = isElder ? '#9E9A94' : seed % 4 === 3 ? '#2B1F18' : '#1B1410';
  const hairMat = makeMat(hairColor, 0.56, 0.04);
  const shoeMat = makeMat(isFemale ? '#6E3B2B' : '#2C2622', 0.68, 0.05);

  // Genuine height & body-shape variation (slim, average, broad)
  const heightJitter = 0.95 + (seed % 5) * 0.026;
  const scaleMod =
    role === 'student'
      ? 0.89 + (seed % 3) * 0.025
      : isFemale
      ? 0.93 + (seed % 3) * 0.022
      : heightJitter;
  const buildPreset = seed % 3;
  const widthScale = buildPreset === 0 ? 0.9 : buildPreset === 2 ? 1.12 : 1.0;

  // Foot bottom flush at y = 0 in world space
  const hipHeight = 0.799;

  // Grounded contact shadow disc
  const contactShadow = new THREE.Mesh(
    sharedGeo('npc_shadow', () => new THREE.PlaneGeometry(0.68, 0.68)),
    makeBasicMat(`shadow_${texLib.contactShadow.uuid}`, () =>
      new THREE.MeshBasicMaterial({
        map: texLib.contactShadow,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      }),
    ),
  );
  contactShadow.scale.set(widthScale, 1, 1);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.01;
  group.add(contactShadow);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = hipHeight * scaleMod;
  bodyPivot.scale.setScalar(scaleMod);
  group.add(bodyPivot);

  const torso = new THREE.Group();
  bodyPivot.add(torso);

  // Authentic Kolkata clothing palettes
  let topMat: THREE.MeshStandardMaterial;
  let bottomMat: THREE.MeshStandardMaterial;
  let accentMat: THREE.MeshStandardMaterial | null = null;

  if (isFemale) {
    const sColor = SAREE_COLORS[seed % SAREE_COLORS.length];
    const bColor = SAREE_BORDERS[seed % SAREE_BORDERS.length];
    topMat = makeMat(bColor, 0.84, 0.02);
    bottomMat = makeMat(sColor, 0.84, 0.02);
    accentMat = makeMat(bColor, 0.82, 0.02);
  } else if (role === 'elder_dhoti') {
    topMat = makeMat(seed % 2 === 0 ? '#FAF2DE' : '#EAD9B8', 0.86, 0.01);
    bottomMat = makeMat('#F7F4EC', 0.88, 0.01);
  } else if (role === 'vendor') {
    topMat = makeMat(seed % 3 === 0 ? '#F2EBDA' : seed % 3 === 1 ? '#D9A436' : '#DCE4EC', 0.86, 0.01);
    bottomMat = makeMat('#E5DFD2', 0.88, 0.01);
    accentMat = makeMat('#FFFFFF', 0.86, 0.01, texLib.gamchaCheck);
  } else if (role === 'newspaper_seller') {
    topMat = makeMat('#4A6E82', 0.86, 0.01);
    bottomMat = makeMat('#3A3B3E', 0.88, 0.01);
  } else if (role === 'student') {
    topMat = makeMat(SHIRT_COLORS[(seed + 1) % SHIRT_COLORS.length], 0.84, 0.01);
    bottomMat = makeMat('#263B59', 0.86, 0.01);
  } else {
    topMat = makeMat(SHIRT_COLORS[seed % SHIRT_COLORS.length], 0.82, 0.01);
    bottomMat = makeMat(TROUSER_COLORS[seed % TROUSER_COLORS.length], 0.86, 0.01);
  }

  // Pelvis / hips scaled organically by build preset
  const hips = new THREE.Mesh(
    sharedGeo(isFemale ? 'npc_hips_f' : 'npc_hips_m', () =>
      new THREE.CylinderGeometry(0.145, isFemale ? 0.175 : 0.15, 0.18, 12),
    ),
    bottomMat,
  );
  hips.scale.set(1.12 * widthScale, 1, 0.82);
  hips.position.y = 0.02;
  bodyPivot.add(hips);

  // Tapered upper torso
  const chest = new THREE.Mesh(
    sharedGeo(isFemale ? 'npc_chest_f' : 'npc_chest_m', () =>
      new THREE.CylinderGeometry(isFemale ? 0.145 : 0.175, 0.135, 0.44, 12),
    ),
    topMat,
  );
  chest.scale.set(1.12 * widthScale, 1, 0.78);
  chest.position.y = 0.28;
  chest.castShadow = true;
  torso.add(chest);

  // Belt, collar & shirt pocket detail for office men / male customers / students
  if (!isFemale && !isElder && role !== 'vendor') {
    const belt = new THREE.Mesh(
      sharedGeo('npc_belt', () => new THREE.CylinderGeometry(0.144, 0.146, 0.042, 12)),
      makeMat('#2B1D14', 0.55, 0.1),
    );
    belt.scale.set(1.1 * widthScale, 1, 0.8);
    belt.position.y = 0.08;
    torso.add(belt);

    const buckle = new THREE.Mesh(
      sharedGeo('npc_buckle', () => new THREE.BoxGeometry(0.04, 0.032, 0.016)),
      makeMat('#D4A640', 0.28, 0.85),
    );
    buckle.position.set(0, 0.08, 0.118);
    torso.add(buckle);

    const collar = new THREE.Mesh(
      sharedGeo('npc_collar', () => new THREE.TorusGeometry(0.064, 0.016, 6, 12)),
      topMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.5;
    torso.add(collar);

    // Classic shirt front pocket + clipped ballpoint pen on alternating office men
    if (role === 'office_man') {
      const pocket = new THREE.Mesh(
        sharedGeo('npc_pocket', () => new THREE.BoxGeometry(0.056, 0.062, 0.01)),
        makeMat('#2B3A4E', 0.88),
      );
      pocket.position.set(0.062 * widthScale, 0.34, 0.12);
      torso.add(pocket);
      if (seed % 2 === 0) {
        const pen = new THREE.Mesh(
          sharedGeo('npc_pen', () => new THREE.CylinderGeometry(0.005, 0.005, 0.052, 5)),
          makeMat('#C9382E', 0.4),
        );
        pen.position.set(0.072 * widthScale, 0.375, 0.124);
        torso.add(pen);
      }
    }
  }

  // Rounded shoulders
  const shoulderGeo = sharedGeo('npc_shoulder', () => new THREE.SphereGeometry(0.062, 8, 6));
  [-0.175 * widthScale, 0.175 * widthScale].forEach((sx) => {
    const cap = new THREE.Mesh(shoulderGeo, topMat);
    cap.position.set(sx, 0.45, 0);
    torso.add(cap);
  });

  // Neck
  const neck = new THREE.Mesh(
    sharedGeo('npc_neck', () => new THREE.CylinderGeometry(0.048, 0.056, 0.11, 10)),
    skinMat,
  );
  neck.position.y = 0.54;
  torso.add(neck);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.68, 0);
  buildNpcHead(head, skinMat, hairMat, isFemale, isElder, seed);
  torso.add(head);

  // Authentic Bengali drapes & clothing accents
  if (isFemale && accentMat) {
    const pallu = new THREE.Mesh(sharedGeo('npc_pallu', () => new THREE.BoxGeometry(0.14, 0.54, 0.24)), bottomMat);
    pallu.scale.x = widthScale;
    pallu.position.set(-0.07 * widthScale, 0.28, 0.01);
    pallu.rotation.z = -0.52;
    torso.add(pallu);

    const palluBorder = new THREE.Mesh(sharedGeo('npc_palluborder', () => new THREE.BoxGeometry(0.03, 0.54, 0.248)), accentMat);
    palluBorder.position.set(-0.02, 0.28, 0.01);
    palluBorder.rotation.z = -0.52;
    torso.add(palluBorder);

    const lowerDrape = new THREE.Mesh(
      sharedGeo('npc_saree_drape', () => new THREE.CylinderGeometry(0.17, 0.23, 0.62, 14)),
      bottomMat,
    );
    lowerDrape.scale.set(1.06 * widthScale, 1, 0.85);
    lowerDrape.position.set(0, -0.32, 0);
    lowerDrape.castShadow = true;
    bodyPivot.add(lowerDrape);

    const hem = new THREE.Mesh(
      sharedGeo('npc_saree_hem', () => new THREE.CylinderGeometry(0.228, 0.236, 0.09, 14)),
      accentMat,
    );
    hem.scale.set(1.06 * widthScale, 1, 0.85);
    hem.position.set(0, -0.62, 0);
    bodyPivot.add(hem);
  } else if (role === 'elder_dhoti') {
    const kurtaTail = new THREE.Mesh(
      sharedGeo('npc_kurta_tail', () => new THREE.CylinderGeometry(0.155, 0.19, 0.28, 12)),
      topMat,
    );
    kurtaTail.scale.set(1.08 * widthScale, 1, 0.82);
    kurtaTail.position.set(0, -0.02, 0);
    bodyPivot.add(kurtaTail);

    const dhotiWrap = new THREE.Mesh(
      sharedGeo('npc_dhoti', () => new THREE.CylinderGeometry(0.165, 0.205, 0.48, 12)),
      bottomMat,
    );
    dhotiWrap.scale.set(1.08 * widthScale, 1, 0.84);
    dhotiWrap.position.set(0, -0.28, 0);
    bodyPivot.add(dhotiWrap);

    // Classic golden kurta placket line
    const placket = new THREE.Mesh(
      sharedGeo('npc_placket', () => new THREE.BoxGeometry(0.026, 0.22, 0.01)),
      makeMat('#D8B568', 0.55),
    );
    placket.position.set(0, 0.36, 0.125);
    torso.add(placket);
  } else if (role === 'vendor' && accentMat) {
    // Draped red-white checked Bengali gamcha over shoulder
    const gamcha = new THREE.Mesh(sharedGeo('npc_gamcha', () => new THREE.BoxGeometry(0.09, 0.36, 0.22)), accentMat);
    gamcha.position.set(-0.15 * widthScale, 0.36, 0.03);
    torso.add(gamcha);
  }

  // Two full articulated arms (sleeve + upper arm + elbow + forearm + hand)
  const sleeveGeo = sharedGeo('npc_sleeve', () => new THREE.CylinderGeometry(0.05, 0.044, 0.14, 10));
  const upperArmGeo = sharedGeo('npc_upperarm', () => new THREE.CylinderGeometry(0.038, 0.033, 0.16, 8));
  const elbowGeo = sharedGeo('npc_elbow', () => new THREE.SphereGeometry(0.033, 8, 6));
  const foreGeo = sharedGeo('npc_fore', () => new THREE.CylinderGeometry(0.032, 0.026, 0.22, 8));
  const handGeo = sharedGeo('npc_hand', () => new THREE.SphereGeometry(0.032, 8, 6));
  const bangleGeo = sharedGeo('npc_bangle', () => new THREE.TorusGeometry(0.029, 0.006, 6, 10));

  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.21 * widthScale, 0.44, 0);

    const sleeve = new THREE.Mesh(sleeveGeo, topMat);
    sleeve.position.y = -0.06;
    arm.add(sleeve);

    const upper = new THREE.Mesh(upperArmGeo, skinMat);
    upper.position.y = -0.17;
    arm.add(upper);

    const forearm = new THREE.Group();
    forearm.position.y = -0.26;
    forearm.add(new THREE.Mesh(elbowGeo, skinMat));

    const fore = new THREE.Mesh(foreGeo, skinMat);
    fore.position.y = -0.11;
    forearm.add(fore);

    // Traditional glass/gold bangles on women's wrists
    if (isFemale) {
      const bangle = new THREE.Mesh(bangleGeo, makeMat('#E5B238', 0.25, 0.8));
      bangle.rotation.x = Math.PI / 2;
      bangle.position.y = -0.19;
      forearm.add(bangle);
    }

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.scale.set(0.82, 1.15, 0.72);
    hand.position.y = -0.23;
    forearm.add(hand);

    arm.add(forearm);
    torso.add(arm);
    return { arm, forearm };
  };

  const aL = buildArm(-1);
  const aR = buildArm(1);

  // Authentic Kolkata hand props
  if (role === 'office_man' && seed % 2 === 0) {
    const bag = new THREE.Mesh(sharedGeo('npc_briefcase', () => new THREE.BoxGeometry(0.08, 0.26, 0.34)), makeMat('#6A3E24', 0.65));
    bag.position.set(0, -0.36, 0);
    aR.forearm.add(bag);
  } else if (role === 'office_man' && seed % 3 === 1) {
    // Classic Kolkata black gentleman's umbrella (now shared material!)
    const shaft = new THREE.Mesh(
      sharedGeo('npc_umb_shaft', () => new THREE.CylinderGeometry(0.009, 0.009, 0.76, 6)),
      makeMat('#1D1D1E', 0.5, 0.5),
    );
    shaft.position.set(0, 0.16, 0.08);
    aR.forearm.add(shaft);
    const canopy = new THREE.Mesh(
      sharedGeo('npc_umb_canopy', () => new THREE.ConeGeometry(0.46, 0.16, 10, 1, true)),
      makeMat('#1B1D20', 0.78, 0.02, undefined, true),
    );
    canopy.position.set(0, 0.5, 0.08);
    aR.forearm.add(canopy);
  } else if (role === 'woman_saree' && seed % 2 === 0) {
    // Small woven market bag / cloth purse
    const purse = new THREE.Mesh(
      sharedGeo('npc_purse', () => new THREE.BoxGeometry(0.085, 0.21, 0.24)),
      makeMat(seed % 4 === 0 ? '#7D3B2A' : '#2E5A48', 0.78),
    );
    purse.position.set(0, -0.32, 0.02);
    aR.forearm.add(purse);
  } else if (role === 'student') {
    const strap = new THREE.Mesh(sharedGeo('npc_strap', () => new THREE.TorusGeometry(0.24, 0.014, 6, 16)), makeMat('#3B3026', 0.85));
    strap.rotation.set(0.1, Math.PI / 2, 0.56);
    strap.position.set(0.01, 0.26, 0);
    torso.add(strap);
    const bag = new THREE.Mesh(sharedGeo('npc_jhola', () => new THREE.BoxGeometry(0.09, 0.24, 0.26)), makeMat('#8C6A42', 0.86));
    bag.position.set(-0.2 * widthScale, 0.04, -0.02);
    torso.add(bag);
    if (seed % 2 === 0) {
      // College books held across chest
      const book = new THREE.Mesh(
        sharedGeo('npc_book', () => new THREE.BoxGeometry(0.16, 0.22, 0.055)),
        makeMat(seed % 4 === 0 ? '#1E5A88' : '#A82E34', 0.72),
      );
      book.position.set(0.04, -0.18, 0.06);
      aL.forearm.add(book);
    }
  } else if (role === 'newspaper_seller') {
    const stack = new THREE.Mesh(
      sharedGeo('npc_news', () => new THREE.BoxGeometry(0.16, 0.24, 0.26)),
      makeMat('#FFFFFF', 0.9, 0.01, texLib.newspaperCone),
    );
    stack.position.set(-0.08, -0.14, 0.08);
    aL.forearm.add(stack);
  } else if (role === 'vendor') {
    if (seed % 2 === 0) {
      // Serving brass tray / spoon for phuchka & jhalmuri
      const tray = new THREE.Mesh(
        sharedGeo('npc_tray', () => new THREE.CylinderGeometry(0.18, 0.16, 0.03, 12)),
        makeMat('#D4A942', 0.32, 0.82),
      );
      tray.position.set(-0.12, -0.22, 0.12);
      aR.forearm.add(tray);
    } else {
      // Classic aluminum tea-stall kettle for pouring garom cha!
      const kettle = new THREE.Mesh(
        sharedGeo('npc_kettle', () => new THREE.CylinderGeometry(0.075, 0.095, 0.16, 10)),
        makeMat('#CFD5D9', 0.28, 0.85),
      );
      kettle.position.set(0, -0.25, 0.09);
      aR.forearm.add(kettle);
      const spout = new THREE.Mesh(
        sharedGeo('npc_spout', () => new THREE.CylinderGeometry(0.014, 0.02, 0.1, 6)),
        makeMat('#CFD5D9', 0.28, 0.85),
      );
      spout.rotation.x = 0.72;
      spout.position.set(0, -0.23, 0.19);
      aR.forearm.add(spout);
    }
  } else if (role === 'elder_dhoti') {
    if (seed % 2 === 0) {
      const cane = new THREE.Mesh(sharedGeo('npc_cane', () => new THREE.CylinderGeometry(0.012, 0.01, 0.72, 6)), makeMat('#5A3820', 0.7));
      cane.position.set(0, -0.45, 0.08);
      cane.rotation.x = 0.2;
      aR.forearm.add(cane);
    } else {
      // Traditional cotton bazaar jhola bag
      const jhola = new THREE.Mesh(sharedGeo('npc_elder_jhola', () => new THREE.BoxGeometry(0.09, 0.28, 0.22)), makeMat('#D9C6A0', 0.88));
      jhola.position.set(0, -0.35, 0);
      aL.forearm.add(jhola);
    }
  } else if (role === 'customer') {
    // Leaf plate of phuchka OR clay bhar tea cup OR paper thonga of jhalmuri!
    const leafPlate = new THREE.Mesh(
      sharedGeo('npc_leafplate', () => new THREE.CylinderGeometry(0.1, 0.07, 0.025, 10)),
      makeMat('#528B3A', 0.82),
    );
    leafPlate.position.set(0.02, -0.22, 0.08);
    aL.forearm.add(leafPlate);

    if (seed % 3 === 0) {
      const bhar = new THREE.Mesh(
        sharedGeo('npc_bhar', () => new THREE.CylinderGeometry(0.032, 0.022, 0.068, 8)),
        makeMat('#B96B42', 0.88),
      );
      bhar.position.set(-0.02, -0.22, 0.06);
      aR.forearm.add(bhar);
    } else if (seed % 3 === 1) {
      const phuchka = new THREE.Mesh(
        sharedGeo('npc_phuchka', () => new THREE.SphereGeometry(0.028, 7, 6)),
        makeMat('#D99E42', 0.78),
      );
      phuchka.position.set(0.02, -0.19, 0.08);
      aL.forearm.add(phuchka);
    } else {
      const thonga = new THREE.Mesh(
        sharedGeo('npc_thonga', () => new THREE.ConeGeometry(0.048, 0.14, 7)),
        makeMat('#FFFFFF', 0.9, 0.01, texLib.newspaperCone),
      );
      thonga.rotation.x = Math.PI;
      thonga.position.set(-0.02, -0.2, 0.07);
      aR.forearm.add(thonga);
    }
  }

  // Two full articulated legs grounded flush at y = 0
  const thighGeo = sharedGeo('npc_thigh', () => new THREE.CylinderGeometry(0.068, 0.056, 0.36, 10));
  const kneeGeo = sharedGeo('npc_knee', () => new THREE.SphereGeometry(0.05, 8, 6));
  const calfGeo = sharedGeo('npc_calf', () => new THREE.CylinderGeometry(0.052, 0.04, 0.35, 10));
  const shoeGeo = sharedGeo('npc_shoe', () => new THREE.BoxGeometry(0.092, 0.068, 0.21));
  const legMat = isFemale || isElder ? skinMat : bottomMat;

  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.088 * widthScale, -0.04, 0);

    const thigh = new THREE.Mesh(thighGeo, legMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    leg.add(thigh);

    const shin = new THREE.Group();
    shin.position.y = -0.36;
    shin.add(new THREE.Mesh(kneeGeo, legMat));

    const calf = new THREE.Mesh(calfGeo, legMat);
    calf.position.y = -0.175;
    shin.add(calf);

    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.365, 0.045);
    shin.add(shoe);

    leg.add(shin);
    bodyPivot.add(leg);
    return { leg, shin };
  };

  const lL = buildLeg(-1);
  const lR = buildLeg(1);

  const actor: PedestrianActor = {
    group,
    mode,
    role,
    variantKey,
    phase: (seed * 1.73) % (Math.PI * 2),
    speed: 1.05 + (seed % 4) * 0.22,
    update(dt, elapsed, moveSpeedOverride) {
      const mSpeed = moveSpeedOverride ?? actor.speed;

      if (actor.mode === 'walk') {
        actor.phase += dt * (4.1 + mSpeed * 1.2);
        const s = Math.sin(actor.phase);
        const c = Math.cos(actor.phase);
        const stride = isFemale ? 0.34 : isElder ? 0.38 : 0.52;

        bodyPivot.position.y = hipHeight * scaleMod + Math.abs(c) * 0.03 - 0.014;
        torso.rotation.y = s * 0.09;
        torso.rotation.x = isElder ? 0.09 : 0.05;
        torso.rotation.z = s * 0.025; // natural hip-shoulder counterbalance sway
        head.rotation.y = -s * 0.06 + Math.sin(elapsed * 0.55 + actor.phase * 0.1) * 0.08;
        head.rotation.x = Math.sin(elapsed * 0.9 + actor.phase * 0.1) * 0.03;

        lL.leg.rotation.x = -s * stride;
        lR.leg.rotation.x = s * stride;
        lL.shin.rotation.x = Math.max(0.04, (c * 0.5 + 0.42) * (isFemale ? 0.45 : 0.65));
        lR.shin.rotation.x = Math.max(0.04, (-c * 0.5 + 0.42) * (isFemale ? 0.45 : 0.65));

        if (role === 'newspaper_seller') {
          aL.arm.rotation.set(-0.65, 0, 0.14);
          aL.forearm.rotation.x = -0.9;
          aR.arm.rotation.set(-0.32 - s * 0.36, 0, -0.14);
          aR.forearm.rotation.x = -0.58 + Math.sin(elapsed * 3.1) * 0.12;
        } else {
          aL.arm.rotation.set(s * stride * 0.88, 0, 0.1);
          aR.arm.rotation.set(-s * stride * 0.88, 0, -0.1);
          aL.forearm.rotation.x = -0.34 - Math.max(0, -s) * 0.24;
          aR.forearm.rotation.x = -0.34 - Math.max(0, s) * 0.24;
        }

        // Tangent-aligned sidewalk stroll (so citizens genuinely walk down Kolkata footpaths!)
        if (
          actor.walkOriginX !== undefined &&
          actor.walkOriginZ !== undefined &&
          actor.walkTangentX !== undefined &&
          actor.walkTangentZ !== undefined &&
          actor.walkMaxDist !== undefined &&
          actor.walkDir !== undefined
        ) {
          const curDist = (actor.walkDist ?? 0) + actor.walkDir * mSpeed * dt;
          if (curDist > actor.walkMaxDist) {
            actor.walkDist = actor.walkMaxDist;
            actor.walkDir = -1;
          } else if (curDist < -actor.walkMaxDist) {
            actor.walkDist = -actor.walkMaxDist;
            actor.walkDir = 1;
          } else {
            actor.walkDist = curDist;
          }
          group.position.x = actor.walkOriginX + actor.walkTangentX * actor.walkDist;
          group.position.z = actor.walkOriginZ + actor.walkTangentZ * actor.walkDist;
          group.rotation.y = (actor.walkBaseYaw ?? 0) + (actor.walkDir === 1 ? Math.PI : 0);
        } else if (actor.walkMinZ !== undefined && actor.walkMaxZ !== undefined && actor.walkDir) {
          group.position.z += actor.walkDir * mSpeed * dt;
          if (group.position.z > actor.walkMaxZ) {
            group.position.z = actor.walkMaxZ;
            actor.walkDir = -1;
            group.rotation.y = Math.PI;
          } else if (group.position.z < actor.walkMinZ) {
            group.position.z = actor.walkMinZ;
            actor.walkDir = 1;
            group.rotation.y = 0;
          }
        }
      } else if (actor.mode === 'eat') {
        const t = elapsed * 2.1 + actor.phase;
        const sip = Math.max(0, Math.sin(t));
        bodyPivot.position.y = hipHeight * scaleMod + Math.sin(t * 0.7) * 0.009;
        torso.rotation.set(0.04, Math.sin(t * 0.35) * 0.06, 0);
        head.rotation.set(sip * 0.14, Math.sin(t * 0.48) * 0.16, 0);
        lL.leg.rotation.x = 0.025;
        lR.leg.rotation.x = -0.025;
        lL.shin.rotation.x = 0.035;
        lR.shin.rotation.x = 0.035;
        aL.arm.rotation.set(-0.52, 0, 0.18);
        aL.forearm.rotation.x = -0.82;
        aR.arm.rotation.set(-0.55 - sip * 0.45, 0, -0.18);
        aR.forearm.rotation.x = -0.85 - sip * 0.55;
      } else if (actor.mode === 'chat') {
        const t = elapsed * 1.9 + actor.phase;
        const nod = Math.sin(t * 1.35) * 0.09;
        bodyPivot.position.y = hipHeight * scaleMod + Math.sin(t * 0.85) * 0.01;
        torso.rotation.set(0.03, Math.sin(t * 0.6) * 0.14, Math.sin(t * 0.45) * 0.03);
        head.rotation.set(nod, Math.sin(t * 0.75) * 0.22, Math.sin(t * 0.55) * 0.04);
        lL.leg.rotation.x = 0.03;
        lR.leg.rotation.x = -0.03;
        lL.shin.rotation.x = 0.04;
        lR.shin.rotation.x = 0.04;
        aL.arm.rotation.set(-0.24 + Math.sin(t * 1.1) * 0.18, 0, 0.14);
        aL.forearm.rotation.x = -0.62 + Math.cos(t * 1.4) * 0.14;
        aR.arm.rotation.set(-0.52 + Math.cos(t * 1.35) * 0.28, 0, -0.16);
        aR.forearm.rotation.x = -0.86 + Math.sin(t * 1.65) * 0.24;
      } else if (actor.mode === 'serve') {
        const t = elapsed * 1.85 + actor.phase;
        const scoop = Math.sin(t * 1.35);
        bodyPivot.position.y = hipHeight * scaleMod + Math.sin(t * 0.9) * 0.009;
        torso.rotation.set(0.08 + Math.max(0, scoop) * 0.05, Math.sin(t * 0.6) * 0.12, 0);
        head.rotation.set(0.08, Math.sin(t * 0.65) * 0.24, 0);
        lL.leg.rotation.x = 0;
        lR.leg.rotation.x = 0;
        lL.shin.rotation.x = 0.03;
        lR.shin.rotation.x = 0.03;
        aL.arm.rotation.set(-0.42 + scoop * 0.08, 0, 0.14);
        aL.forearm.rotation.x = -0.72;
        aR.arm.rotation.set(-0.74 + scoop * 0.24, 0, -0.14);
        aR.forearm.rotation.x = -0.8 + Math.cos(t * 1.35) * 0.22;
      } else if (actor.mode === 'browse') {
        const t = elapsed * 1.4 + actor.phase;
        bodyPivot.position.y = hipHeight * scaleMod + Math.sin(t * 0.7) * 0.007;
        torso.rotation.set(0.09, Math.sin(t * 0.55) * 0.16, 0);
        head.rotation.set(0.14, Math.sin(t * 0.95) * 0.26, 0);
        lL.leg.rotation.x = 0.03;
        lR.leg.rotation.x = -0.02;
        lL.shin.rotation.x = 0.04;
        lR.shin.rotation.x = 0.03;
        aL.arm.rotation.set(-0.22, 0, 0.12);
        aL.forearm.rotation.x = -0.46;
        aR.arm.rotation.set(-0.48 + Math.max(0, Math.sin(t)) * 0.22, 0, -0.12);
        aR.forearm.rotation.x = -0.72 - Math.sin(t * 0.9) * 0.16;
      } else {
        const b = Math.sin(elapsed * 1.8 + actor.phase);
        const shift = Math.sin(elapsed * 0.7 + actor.phase);
        bodyPivot.position.y = hipHeight * scaleMod + b * 0.009;
        torso.rotation.set(b * 0.018, shift * 0.06, shift * 0.02);
        head.rotation.set(Math.sin(elapsed * 0.45 + actor.phase) * 0.05, Math.sin(elapsed * 0.55 + actor.phase) * 0.2, 0);
        lL.leg.rotation.x = 0.015;
        lR.leg.rotation.x = -0.015;
        aL.arm.rotation.set(0.05 + b * 0.02, 0, 0.1);
        aR.arm.rotation.set(-0.05 - b * 0.02, 0, -0.1);
        aL.forearm.rotation.x = -0.22;
        aR.forearm.rotation.x = -0.22;
      }
    },
  };

  actor.update(0.016, 0);
  return actor;
}
