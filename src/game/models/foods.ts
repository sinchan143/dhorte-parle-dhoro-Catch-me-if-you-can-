import * as THREE from 'three';
import { TextureLibrary } from '../textures';
import { FoodId, PowerUpId } from '../types';
import { CollectibleTextureSet, getCollectibleTextures } from './collectibleTextures';

const sharedFoodMatCache = new Map<string, THREE.Material>();
const foodProtoCache = new Map<string, THREE.Group>();
let coinProtoCache: THREE.Group | null = null;
const powerUpProtoCache = new Map<PowerUpId, THREE.Group>();

/** Subtle ~16% brightness & slight saturation lift while leaving dark outline colors untouched */
function liftCollectibleColor(color: string | number): {
  color: THREE.Color;
  isDarkOutline: boolean;
} {
  const c = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  const isDarkOutline = hsl.l < 0.22;
  if (!isDarkOutline) {
    // Controlled lift (~16-18% brighter, gently richer saturation, never overexposed)
    hsl.l = Math.min(0.97, hsl.l * 1.16 + 0.02);
    hsl.s = Math.min(1.0, hsl.s > 0.08 ? hsl.s * 1.07 : hsl.s);
    c.setHSL(hsl.h, hsl.s, hsl.l);
  }
  return { color: c, isDarkOutline };
}

function stdMat(
  color: string | number,
  roughness = 0.55,
  metalness = 0.05,
  envMapIntensity = 0.72,
  opts?: {
    bumpMap?: THREE.Texture;
    bumpScale?: number;
    map?: THREE.Texture;
    emissive?: string | number;
    emissiveIntensity?: number;
    polygonOffset?: boolean;
  },
): THREE.MeshStandardMaterial {
  const cHex = typeof color === 'number' ? color.toString(16) : color.toLowerCase();
  const key = [
    'std',
    cHex,
    roughness.toFixed(2),
    metalness.toFixed(2),
    envMapIntensity.toFixed(2),
    opts?.map?.uuid ?? '',
    opts?.bumpMap?.uuid ?? '',
    (opts?.bumpScale ?? 0).toFixed(3),
    opts?.emissive ?? '',
    (opts?.emissiveIntensity ?? 0).toFixed(2),
    opts?.polygonOffset ? 'po' : '',
  ].join('|');
  let mat = sharedFoodMatCache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!mat) {
    const hasMap = Boolean(opts?.map);
    const { color: lifted, isDarkOutline } = hasMap
      ? { color: new THREE.Color(color), isDarkOutline: false }
      : liftCollectibleColor(color);
    const liftedEnv = Math.min(1.38, envMapIntensity * 1.18);
    const autoEmissive =
      opts?.emissive !== undefined
        ? opts.emissive
        : isDarkOutline
          ? undefined
          : hasMap
            ? '#3A3226'
            : lifted;
    const autoEmissiveIntensity =
      opts?.emissive !== undefined
        ? Math.min(0.42, (opts.emissiveIntensity ?? 0.15) * 1.2)
        : isDarkOutline
          ? 0
          : hasMap
            ? 0.16
            : 0.12;

    mat = new THREE.MeshStandardMaterial({
      color: lifted,
      roughness: isDarkOutline ? roughness : Math.max(0.12, roughness * 0.94),
      metalness,
      envMapIntensity: liftedEnv,
      ...(opts?.map ? { map: opts.map } : {}),
      ...(opts?.bumpMap ? { bumpMap: opts.bumpMap, bumpScale: opts.bumpScale ?? 0.015 } : {}),
      ...(autoEmissive !== undefined
        ? { emissive: autoEmissive, emissiveIntensity: autoEmissiveIntensity }
        : {}),
      ...(opts?.polygonOffset
        ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }
        : {}),
    });
    mat.userData.shared = true;
    sharedFoodMatCache.set(key, mat);
  }
  return mat;
}

function physMat(
  color: string | number,
  roughness = 0.22,
  metalness = 0.1,
  clearcoat = 0.85,
  clearcoatRoughness = 0.12,
  envMapIntensity = 0.95,
  opts?: {
    bumpMap?: THREE.Texture;
    bumpScale?: number;
    map?: THREE.Texture;
    emissive?: string | number;
    emissiveIntensity?: number;
  },
): THREE.MeshPhysicalMaterial {
  const cHex = typeof color === 'number' ? color.toString(16) : color.toLowerCase();
  const key = [
    'phys',
    cHex,
    roughness.toFixed(2),
    metalness.toFixed(2),
    clearcoat.toFixed(2),
    clearcoatRoughness.toFixed(2),
    envMapIntensity.toFixed(2),
    opts?.map?.uuid ?? '',
    opts?.bumpMap?.uuid ?? '',
    (opts?.bumpScale ?? 0).toFixed(3),
    opts?.emissive ?? '',
    (opts?.emissiveIntensity ?? 0).toFixed(2),
  ].join('|');
  let mat = sharedFoodMatCache.get(key) as THREE.MeshPhysicalMaterial | undefined;
  if (!mat) {
    const hasMap = Boolean(opts?.map);
    const { color: lifted, isDarkOutline } = hasMap
      ? { color: new THREE.Color(color), isDarkOutline: false }
      : liftCollectibleColor(color);
    const liftedEnv = Math.min(1.42, envMapIntensity * 1.18);
    const autoEmissive =
      opts?.emissive !== undefined
        ? opts.emissive
        : isDarkOutline
          ? undefined
          : hasMap
            ? '#3D3428'
            : lifted;
    const autoEmissiveIntensity =
      opts?.emissive !== undefined
        ? Math.min(0.45, (opts.emissiveIntensity ?? 0.14) * 1.25)
        : isDarkOutline
          ? 0
          : hasMap
            ? 0.18
            : 0.14;

    mat = new THREE.MeshPhysicalMaterial({
      color: lifted,
      roughness: Math.max(0.06, roughness * 0.92),
      metalness,
      clearcoat: Math.min(1.0, clearcoat * 1.06),
      clearcoatRoughness: Math.max(0.04, clearcoatRoughness * 0.9),
      envMapIntensity: liftedEnv,
      ...(opts?.map ? { map: opts.map } : {}),
      ...(opts?.bumpMap ? { bumpMap: opts.bumpMap, bumpScale: opts.bumpScale ?? 0.012 } : {}),
      ...(autoEmissive !== undefined
        ? { emissive: autoEmissive, emissiveIntensity: autoEmissiveIntensity }
        : {}),
    });
    mat.userData.shared = true;
    sharedFoodMatCache.set(key, mat);
  }
  return mat;
}

function basicMat(
  color: string | number,
  opacity = 1,
  map?: THREE.Texture,
  depthWrite = true,
): THREE.MeshBasicMaterial {
  const cHex = typeof color === 'number' ? color.toString(16) : color.toLowerCase();
  const key = `basic|${cHex}|${opacity.toFixed(2)}|${map?.uuid ?? ''}|${depthWrite ? 1 : 0}`;
  let mat = sharedFoodMatCache.get(key) as THREE.MeshBasicMaterial | undefined;
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      color,
      transparent: opacity < 0.99 || Boolean(map),
      opacity,
      ...(map ? { map } : {}),
      depthWrite,
      side: map ? THREE.DoubleSide : THREE.FrontSide,
    });
    mat.userData.shared = true;
    sharedFoodMatCache.set(key, mat);
  }
  return mat;
}

function markSharedSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      if (m.geometry) m.geometry.userData.shared = true;
      if (Array.isArray(m.material)) {
        m.material.forEach((mat) => {
          if (mat) mat.userData.shared = true;
        });
      } else if (m.material) {
        m.material.userData.shared = true;
      }
    }
  });
}

function cloneWithSharedData(proto: THREE.Group): THREE.Group {
  const clone = proto.clone(true);
  // Restore direct references to animated sub-groups (clone doesn't remap Object3D pointers inside userData)
  const orbit = clone.getObjectByName('orbit_group');
  if (orbit) clone.userData.orbitGroup = orbit;
  const glint = clone.getObjectByName('coin_glint');
  if (glint) clone.userData.coinGlint = glint;
  return clone;
}

/** Dark-backed crisp accent ground ring so food & power-ups stand out clearly on bright road/taxis */
function createContrastHalo(
  accentColor: string,
  radius: number,
  ctex: CollectibleTextureSet,
): THREE.Group {
  const g = new THREE.Group();

  // Subtle dark contact backing + tinted crisp rim from procedural alpha disc
  const disc = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2.35, radius * 2.35),
    basicMat(accentColor, 0.8, ctex.contrastHaloMap, false),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.015;
  g.add(disc);

  // Clean high-contrast crisp accent torus ring
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.02, 8, 32),
    basicMat(accentColor, 0.9, undefined, false),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);

  // Thin dark outer outline ring for clean separation against sunlit concrete & yellow vehicles
  const outer = new THREE.Mesh(
    new THREE.TorusGeometry(radius + 0.026, 0.012, 6, 32),
    basicMat('#1E130B', 0.72, undefined, false),
  );
  outer.rotation.x = Math.PI / 2;
  outer.position.y = 0.026;
  g.add(outer);

  return g;
}

function createLeafPlate(ctex: CollectibleTextureSet): THREE.Group {
  const leaf = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.31, 0.036, 28),
    stdMat('#FFFFFF', 0.48, 0.04, 0.7, { map: ctex.bananaLeafMap }),
  );
  base.position.y = 0.02;
  leaf.add(base);

  // Raised dark-green banana-leaf rim for crisp outer edge contrast
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.395, 0.018, 8, 28),
    stdMat('#1E4D19', 0.6, 0.02),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.038;
  leaf.add(rim);

  const midrib = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.012, 0.74),
    stdMat('#76B84F', 0.46, 0.02),
  );
  midrib.position.y = 0.04;
  leaf.add(midrib);

  return leaf;
}

function createBrassPlate(): THREE.Group {
  const plate = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.29, 0.0),
    new THREE.Vector2(0.37, 0.032),
    new THREE.Vector2(0.42, 0.075),
    new THREE.Vector2(0.4, 0.082),
    new THREE.Vector2(0.34, 0.04),
    new THREE.Vector2(0.0, 0.036),
  ];
  const mesh = new THREE.Mesh(
    new THREE.LatheGeometry(pts, 32),
    physMat('#EAB534', 0.2, 0.9, 0.45, 0.16, 1.05),
  );
  plate.add(mesh);

  // Dark bronze outer lip outline so bright brass separates cleanly from warm road tones
  const lip = new THREE.Mesh(
    new THREE.TorusGeometry(0.415, 0.012, 8, 32),
    stdMat('#6E4309', 0.34, 0.78),
  );
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.076;
  plate.add(lip);

  return plate;
}

function createTurnedBowl(
  topR: number,
  botR: number,
  height: number,
  mat: THREE.Material,
  darkRimColor?: string,
): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(botR, 0.0),
    new THREE.Vector2(botR * 1.15, height * 0.25),
    new THREE.Vector2(topR * 0.96, height * 0.78),
    new THREE.Vector2(topR * 1.06, height),
    new THREE.Vector2(topR * 0.92, height),
    new THREE.Vector2(topR * 0.84, height * 0.72),
    new THREE.Vector2(botR * 0.8, 0.032),
    new THREE.Vector2(0.0, 0.032),
  ];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), mat));
  if (darkRimColor) {
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(topR * 1.03, 0.012, 6, 32),
      stdMat(darkRimColor, 0.42, 0.55),
    );
    lip.rotation.x = Math.PI / 2;
    lip.position.y = height;
    g.add(lip);
  }
  return g;
}

function createLemonWedge(pos: THREE.Vector3, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = rotY;
  const rind = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.082, 0.04, 16, 1, false, 0, Math.PI),
    stdMat('#DFCE24', 0.42, 0.02),
  );
  rind.rotation.z = Math.PI / 2;
  g.add(rind);
  const pulp = new THREE.Mesh(
    new THREE.CircleGeometry(0.074, 16, 0, Math.PI),
    physMat('#F8F29C', 0.16, 0.02, 0.75, 0.1),
  );
  pulp.rotation.y = Math.PI / 2;
  pulp.position.x = 0.021;
  g.add(pulp);
  return g;
}

function createOnionRing(x: number, y: number, z: number, r = 0.06): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(r, 0.014, 8, 20),
    stdMat('#E6B2D8', 0.36, 0.02),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, y, z);
  return ring;
}

function createCorianderLeaf(x: number, y: number, z: number, rotY = 0): THREE.Mesh {
  const leaf = new THREE.Mesh(
    new THREE.CircleGeometry(0.032, 7),
    stdMat('#228B2E', 0.45, 0.02),
  );
  leaf.rotation.x = -Math.PI / 2;
  leaf.rotation.z = rotY;
  leaf.position.set(x, y, z);
  return leaf;
}

export function createFoodModel(
  id: FoodId,
  texLib?: TextureLibrary,
  anisotropy = 4,
): THREE.Group {
  const cacheKey = `${id}_${texLib?.newspaperCone?.uuid ?? ''}`;
  let proto = foodProtoCache.get(cacheKey);
  if (proto) return cloneWithSharedData(proto);

  const ctex = getCollectibleTextures(anisotropy);
  proto = buildFoodModelProto(id, texLib, ctex);
  markSharedSubtree(proto);
  foodProtoCache.set(cacheKey, proto);
  return cloneWithSharedData(proto);
}

function buildFoodModelProto(
  id: FoodId,
  texLib: TextureLibrary | undefined,
  ctex: CollectibleTextureSet,
): THREE.Group {
  const g = new THREE.Group();
  g.name = `food_${id}`;

  switch (id) {
    case 'rosogolla': {
      // Turned dark-rimmed brass bowl of spongy chhena rosogollas floating in glossy cardamom syrup
      g.add(createContrastHalo('#38B2AC', 0.47, ctex));
      g.add(
        createTurnedBowl(
          0.36,
          0.22,
          0.2,
          physMat('#E0AA2D', 0.22, 0.88, 0.42, 0.16, 1.0),
          '#663C08',
        ),
      );

      const syrup = new THREE.Mesh(
        new THREE.CircleGeometry(0.325, 28),
        physMat('#FFF3CE', 0.06, 0.08, 1.0, 0.04, 1.05),
      );
      syrup.rotation.x = -Math.PI / 2;
      syrup.position.y = 0.172;
      g.add(syrup);

      const ballMat = physMat('#FFFDF9', 0.24, 0.02, 0.8, 0.12, 0.9, {
        bumpMap: ctex.chhenaBumpMap,
        bumpScale: 0.012,
        emissive: '#383024',
        emissiveIntensity: 0.12,
      });
      const saffronMat = stdMat('#D93C14', 0.48);
      const pistaMat = stdMat('#499E2C', 0.56);
      const coords = [
        [0, 0.255, 0],
        [0.155, 0.205, 0.09],
        [-0.155, 0.205, 0.08],
        [0, 0.205, -0.165],
      ];
      coords.forEach(([x, y, z], idx) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.124, 24, 18), ballMat);
        b.scale.set(1.05, 0.94, 1.03);
        b.position.set(x, y, z);
        g.add(b);
        if (idx === 0 || idx === 1) {
          const strand = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.009, 0.011), saffronMat);
          strand.position.set(x, y + 0.115, z);
          strand.rotation.y = idx * 0.9 + 0.3;
          g.add(strand);
        }
        if (idx === 0 || idx === 2) {
          const flake = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), pistaMat);
          flake.scale.set(1.3, 0.5, 0.9);
          flake.position.set(x + 0.025, y + 0.112, z - 0.022);
          g.add(flake);
        }
      });
      break;
    }

    case 'sandesh': {
      // Sculpted fluted shell-moulded nolen gur sandesh on veined emerald banana leaf
      g.add(createContrastHalo('#52C98A', 0.47, ctex));
      g.add(createLeafPlate(ctex));
      const sweetMat = physMat('#FCE5A6', 0.42, 0.02, 0.28, 0.26, 0.78, {
        bumpMap: ctex.chhenaBumpMap,
        bumpScale: 0.009,
        emissive: '#3B2C0A',
        emissiveIntensity: 0.08,
      });
      const ridgeMat = stdMat('#D9AA4E', 0.52, 0.02);
      const gurMat = physMat('#9E4A14', 0.16, 0.04, 0.85, 0.1);
      const pistaMat = stdMat('#3F9426', 0.58);
      const saffronMat = stdMat('#D63E16', 0.46);
      const flutedPts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.132, 0),
        new THREE.Vector2(0.142, 0.03),
        new THREE.Vector2(0.125, 0.075),
        new THREE.Vector2(0.088, 0.098),
        new THREE.Vector2(0.032, 0.082),
        new THREE.Vector2(0, 0.086),
      ];
      const positions = [
        [-0.15, 0.04, 0.07],
        [0.15, 0.04, 0.06],
        [0, 0.098, -0.1],
      ];
      positions.forEach(([x, y, z], idx) => {
        const piece = new THREE.Mesh(new THREE.LatheGeometry(flutedPts, 14), sweetMat);
        piece.position.set(x, y, z);
        piece.rotation.y = idx * 0.55;
        g.add(piece);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.015, 6, 14), ridgeMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(x, y + 0.086, z);
        g.add(rim);
        // Caramel nolen gur dollop in center dimple
        const gur = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), gurMat);
        gur.scale.set(1.1, 0.5, 1.1);
        gur.position.set(x, y + 0.089, z);
        g.add(gur);
        const pista = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), pistaMat);
        pista.scale.set(1.3, 0.55, 0.85);
        pista.position.set(x + 0.032, y + 0.098, z - 0.014);
        g.add(pista);
        const speck = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.009, 0.009), saffronMat);
        speck.position.set(x - 0.025, y + 0.1, z + 0.018);
        speck.rotation.y = idx * 1.1;
        g.add(speck);
      });
      break;
    }

    case 'mishti_doi': {
      // Twine-rimmed authentic terracotta bhaanr with glossy caramelized sweet curd & brass spoon
      g.add(createContrastHalo('#E87D48', 0.45, ctex));
      const potMat = stdMat('#FFFFFF', 0.82, 0.02, 0.6, { map: ctex.terracottaMap });
      const pts = [
        new THREE.Vector2(0.0, 0),
        new THREE.Vector2(0.21, 0),
        new THREE.Vector2(0.32, 0.19),
        new THREE.Vector2(0.265, 0.36),
        new THREE.Vector2(0.31, 0.43),
        new THREE.Vector2(0.255, 0.45),
      ];
      g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), potMat));

      // Woven jute twine collar around pot neck
      const twine = new THREE.Mesh(
        new THREE.TorusGeometry(0.272, 0.017, 8, 28),
        stdMat('#E0C088', 0.9, 0.01),
      );
      twine.rotation.x = Math.PI / 2;
      twine.position.y = 0.37;
      g.add(twine);

      // Glossy caramelized domed sweet curd
      const curd = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.42),
        physMat('#EEBB7D', 0.14, 0.04, 0.9, 0.08, 0.92),
      );
      curd.scale.set(1, 0.3, 1);
      curd.position.y = 0.415;
      g.add(curd);

      const toastRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.228, 0.022, 8, 26),
        stdMat('#9E5A28', 0.4),
      );
      toastRim.rotation.x = Math.PI / 2;
      toastRim.position.y = 0.44;
      g.add(toastRim);

      // Slivered almond & saffron garnish on top
      const almond = new THREE.Mesh(
        new THREE.SphereGeometry(0.036, 10, 8),
        stdMat('#F5E4BE', 0.42),
      );
      almond.scale.set(1.4, 0.38, 0.85);
      almond.position.set(-0.04, 0.488, 0.02);
      g.add(almond);
      const saffron = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.01, 0.01), stdMat('#D93B14', 0.48));
      saffron.position.set(0.04, 0.49, -0.02);
      saffron.rotation.y = 0.7;
      g.add(saffron);

      // Gleaming brass spoon tucked in side
      const spoonMat = physMat('#ECC044', 0.18, 0.92, 0.5, 0.12);
      const spoonHandle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.25, 0.014), spoonMat);
      spoonHandle.position.set(0.18, 0.52, 0.04);
      spoonHandle.rotation.z = -0.58;
      g.add(spoonHandle);
      const spoonHead = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), spoonMat);
      spoonHead.scale.set(1.2, 0.35, 0.8);
      spoonHead.position.set(0.1, 0.47, 0.04);
      g.add(spoonHead);
      break;
    }

    case 'kachuri': {
      // Puffed golden Club Kachuri pair with crisp fried texture + terracotta alur dom bowl
      g.add(createContrastHalo('#E88F2A', 0.48, ctex));
      g.add(createLeafPlate(ctex));
      const kachMat = physMat('#E29124', 0.48, 0.03, 0.25, 0.32, 0.72, {
        bumpMap: ctex.friedCrustBumpMap,
        bumpScale: 0.022,
      });
      const puffRimMat = stdMat('#B86714', 0.65, 0.02);

      const k1 = new THREE.Mesh(new THREE.SphereGeometry(0.195, 22, 16), kachMat);
      k1.scale.set(1.12, 0.58, 1.05);
      k1.position.set(-0.135, 0.132, 0.035);
      g.add(k1);
      const k1Rim = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.016, 8, 24), puffRimMat);
      k1Rim.rotation.x = Math.PI / 2;
      k1Rim.position.set(-0.135, 0.13, 0.035);
      g.add(k1Rim);

      const k2 = k1.clone();
      k2.position.set(0.145, 0.182, -0.068);
      k2.rotation.z = -0.26;
      g.add(k2);

      const cup = createTurnedBowl(
        0.132,
        0.09,
        0.125,
        stdMat('#FFFFFF', 0.82, 0.02, 0.6, { map: ctex.terracottaMap }),
        '#6E2E14',
      );
      cup.position.set(0.12, 0.038, 0.18);
      g.add(cup);
      const curry = new THREE.Mesh(
        new THREE.CircleGeometry(0.114, 20),
        physMat('#C43A10', 0.14, 0.05, 0.88, 0.08, 0.88),
      );
      curry.rotation.x = -Math.PI / 2;
      curry.position.set(0.12, 0.156, 0.18);
      g.add(curry);
      // Tiny baby potato chunk + coriander leaf
      const aloo = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), stdMat('#E8A64A', 0.45));
      aloo.scale.set(1.1, 0.72, 0.9);
      aloo.position.set(0.14, 0.168, 0.17);
      g.add(aloo);
      g.add(createCorianderLeaf(0.095, 0.166, 0.195, 0.6));
      break;
    }

    case 'phuchka': {
      // Crisp blistered hollow puris stuffed with masala + terracotta cup of emerald tok jol
      g.add(createContrastHalo('#6BBF3B', 0.49, ctex));
      g.add(createLeafPlate(ctex));
      const puriMat = stdMat('#DF932E', 0.62, 0.02, 0.68, {
        bumpMap: ctex.friedCrustBumpMap,
        bumpScale: 0.026,
      });
      const fillMat = stdMat('#5E3719', 0.58);
      const sevMat = stdMat('#F5CF42', 0.55);

      const coords = [
        [-0.17, 0.132, 0.09],
        [-0.02, 0.132, -0.175],
        [-0.165, 0.132, -0.115],
        [-0.088, 0.255, -0.025],
      ];
      coords.forEach(([x, y, z], idx) => {
        const puri = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 14), puriMat);
        puri.scale.set(1.04, 0.88, 1.04);
        puri.position.set(x, y, z);
        g.add(puri);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(0.056, 14), fillMat);
        hole.rotation.x = -Math.PI / 2;
        hole.position.set(x, y + 0.095, z);
        g.add(hole);
        if (idx === 3 || idx === 0) {
          const sev = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.012, 0.015), sevMat);
          sev.position.set(x, y + 0.104, z);
          sev.rotation.y = 0.6 + idx;
          g.add(sev);
        }
      });

      // Authentic terracotta cup filled with bright emerald tok jol (tamarind-mint water)
      const tokCup = createTurnedBowl(
        0.135,
        0.092,
        0.162,
        stdMat('#FFFFFF', 0.82, 0.02, 0.6, { map: ctex.terracottaMap }),
        '#753118',
      );
      tokCup.position.set(0.175, 0.038, 0.115);
      g.add(tokCup);
      const tokLiquid = new THREE.Mesh(
        new THREE.CircleGeometry(0.118, 22),
        physMat('#62A62E', 0.08, 0.06, 1.0, 0.05, 0.96),
      );
      tokLiquid.rotation.x = -Math.PI / 2;
      tokLiquid.position.set(0.175, 0.186, 0.115);
      g.add(tokLiquid);
      g.add(createCorianderLeaf(0.17, 0.194, 0.11, 1.1));
      break;
    }

    case 'jhalmuri': {
      // Folded Bengali newspaper thonga cone overflowing with puffed rice, peanuts, onion, chanachur & chili
      g.add(createContrastHalo('#E0583A', 0.46, ctex));
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.275, 0.62, 26, 1, false),
        stdMat('#FFFFFF', 0.86, 0.02, 0.55, { map: texLib?.newspaperCone }),
      );
      cone.rotation.x = Math.PI;
      cone.position.y = 0.34;
      g.add(cone);

      const collar = new THREE.Mesh(
        new THREE.TorusGeometry(0.272, 0.014, 8, 26),
        stdMat('#D8CCA8', 0.84),
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.645;
      g.add(collar);

      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(0.185, 0.15, 0.072, 24),
        stdMat('#B4241E', 0.78),
      );
      band.position.y = 0.39;
      g.add(band);

      const muriMat = stdMat('#FAF0C6', 0.68, 0.02, 0.65, {
        bumpMap: ctex.chhenaBumpMap,
        bumpScale: 0.01,
      });
      const peanutMat = stdMat('#8F4C1E', 0.52);
      const onionMat = stdMat('#DF98C8', 0.44);
      const sevMat = stdMat('#E8A622', 0.58);
      for (let i = 0; i < 12; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.076, 10, 8), muriMat);
        const angle = (i / 12) * Math.PI * 2;
        const r = i === 0 ? 0 : i < 4 ? 0.08 : 0.145;
        puff.position.set(
          Math.cos(angle) * r,
          0.655 + (i === 0 ? 0.085 : i < 4 ? 0.04 : 0),
          Math.sin(angle) * r,
        );
        g.add(puff);
      }
      // Roasted peanuts, onion cubes & chanachur sev sticks
      [
        [0.075, 0.72, -0.05],
        [-0.09, 0.705, 0.045],
        [0.01, 0.75, 0.04],
      ].forEach(([px, py, pz]) => {
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), peanutMat);
        nut.scale.set(1.32, 0.78, 0.86);
        nut.position.set(px, py, pz);
        g.add(nut);
      });
      const onion = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.026, 0.044), onionMat);
      onion.position.set(-0.025, 0.73, 0.105);
      onion.rotation.y = 0.5;
      g.add(onion);
      const sev = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.014, 0.016), sevMat);
      sev.position.set(-0.04, 0.745, -0.06);
      sev.rotation.y = 0.9;
      g.add(sev);

      const chili = new THREE.Mesh(
        new THREE.ConeGeometry(0.034, 0.185, 10),
        physMat('#1F962E', 0.24, 0.04, 0.72, 0.14),
      );
      chili.position.set(0.115, 0.735, 0.055);
      chili.rotation.z = -0.62;
      g.add(chili);
      break;
    }

    case 'telebhaja': {
      // Crispy golden beguni slices + round aloo chop + crispy piyaji on puffed-rice leaf plate
      g.add(createContrastHalo('#D96A22', 0.48, ctex));
      g.add(createLeafPlate(ctex));
      const fryMat = physMat('#D1701E', 0.52, 0.03, 0.28, 0.3, 0.72, {
        bumpMap: ctex.friedCrustBumpMap,
        bumpScale: 0.028,
      });
      const chopMat = stdMat('#B85614', 0.66, 0.02, 0.65, {
        bumpMap: ctex.friedCrustBumpMap,
        bumpScale: 0.024,
      });
      const muriMat = stdMat('#FAF0C6', 0.7);

      // Puffed rice bed
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), muriMat);
        m.position.set(Math.cos(a) * 0.24, 0.065, Math.sin(a) * 0.24);
        g.add(m);
      }

      // Elongated golden beguni fritters
      for (let i = 0; i < 2; i++) {
        const fritter = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.26, 8, 14), fryMat);
        fritter.rotation.z = Math.PI / 2;
        fritter.rotation.y = i === 0 ? -0.35 : 0.42;
        fritter.scale.set(0.54, 1, 1);
        fritter.position.set(i === 0 ? -0.07 : 0.045, 0.11 + i * 0.062, -0.025);
        g.add(fritter);
      }
      // Classic round aloo chop
      const chop = new THREE.Mesh(new THREE.SphereGeometry(0.122, 18, 12), chopMat);
      chop.scale.set(1, 0.56, 1);
      chop.position.set(0.095, 0.108, 0.145);
      g.add(chop);

      // Spiky onion piyaji nugget
      const piyaji = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), chopMat);
      piyaji.scale.set(1.1, 0.65, 1.0);
      piyaji.position.set(-0.14, 0.095, 0.12);
      g.add(piyaji);

      const chili = new THREE.Mesh(
        new THREE.ConeGeometry(0.026, 0.155, 10),
        physMat('#229632', 0.24, 0.04, 0.72, 0.14),
      );
      chili.position.set(-0.2, 0.095, 0.16);
      chili.rotation.x = Math.PI * 0.45;
      chili.rotation.z = 0.5;
      g.add(chili);
      break;
    }

    case 'ghugni': {
      // Stitched shalpata leaf bowl with glossy yellow peas, red masala swirl, lime wedge & spoon
      g.add(createContrastHalo('#E09B1E', 0.47, ctex));
      g.add(
        createTurnedBowl(
          0.35,
          0.21,
          0.195,
          stdMat('#5A7B30', 0.8, 0.02, 0.6, { map: ctex.bananaLeafMap }),
          '#2D4416',
        ),
      );

      const peas = new THREE.Mesh(
        new THREE.CircleGeometry(0.305, 28),
        physMat('#E0AC20', 0.22, 0.04, 0.65, 0.18, 0.82, {
          bumpMap: ctex.friedCrustBumpMap,
          bumpScale: 0.014,
        }),
      );
      peas.rotation.x = -Math.PI / 2;
      peas.position.y = 0.175;
      g.add(peas);

      const masala = new THREE.Mesh(
        new THREE.TorusGeometry(0.145, 0.019, 8, 22, Math.PI * 1.4),
        physMat('#B82610', 0.2, 0.04, 0.75, 0.12),
      );
      masala.rotation.x = Math.PI / 2;
      masala.position.y = 0.184;
      g.add(masala);

      const onionMat = stdMat('#F0BCE0', 0.42);
      for (let i = 0; i < 7; i++) {
        const bit = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.03, 0.052), onionMat);
        bit.position.set(Math.cos(i * 0.95) * 0.145, 0.196, Math.sin(i * 0.95) * 0.145);
        bit.rotation.y = i;
        g.add(bit);
      }
      g.add(createLemonWedge(new THREE.Vector3(-0.12, 0.208, 0.06), 0.8));
      g.add(createCorianderLeaf(0.06, 0.198, -0.05, 0.3));

      const spoon = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, 0.26, 0.014),
        stdMat('#B88446', 0.72),
      );
      spoon.position.set(0.22, 0.245, 0.02);
      spoon.rotation.z = -0.68;
      g.add(spoon);
      break;
    }

    case 'kathi_roll': {
      // Thick flaky egg-coated paratha wrapped in crisp Kolkata red-striped wax paper sleeve
      g.add(createContrastHalo('#D63A2E', 0.48, ctex));
      const roll = new THREE.Group();
      roll.position.y = 0.36;
      roll.rotation.z = 0.44;

      const paratha = new THREE.Mesh(
        new THREE.CylinderGeometry(0.132, 0.126, 0.62, 26),
        stdMat('#E2B86A', 0.62, 0.02, 0.68, {
          bumpMap: ctex.friedCrustBumpMap,
          bumpScale: 0.018,
        }),
      );
      roll.add(paratha);

      // Spiral golden flaky edge layers
      const lip = new THREE.Mesh(
        new THREE.TorusGeometry(0.128, 0.02, 8, 24),
        stdMat('#C48832', 0.58),
      );
      lip.rotation.x = Math.PI / 2;
      lip.position.y = 0.304;
      roll.add(lip);

      // Crisp white tissue wrap sleeve + bold twin crimson-gold Kolkata roll stripes
      const wrap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.142, 0.136, 0.36, 26),
        stdMat('#FAF6EE', 0.84),
      );
      wrap.position.y = -0.13;
      roll.add(wrap);
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.146, 0.144, 0.052, 26),
        stdMat('#B9221E', 0.72),
      );
      stripe.position.y = 0.015;
      roll.add(stripe);
      const stripeGold = new THREE.Mesh(
        new THREE.CylinderGeometry(0.145, 0.145, 0.02, 26),
        stdMat('#F2C236', 0.28, 0.82),
      );
      stripeGold.position.y = -0.028;
      roll.add(stripeGold);

      // Charred spiced kebab chunks, onion ring & mint chutney peeking out top
      const fillingMat = stdMat('#823314', 0.55);
      for (let i = 0; i < 3; i++) {
        const chunk = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), fillingMat);
        chunk.position.set(Math.cos(i * 2.1) * 0.042, 0.315, Math.sin(i * 2.1) * 0.042);
        roll.add(chunk);
      }
      roll.add(createOnionRing(0.022, 0.362, 0.03, 0.048));
      roll.add(createCorianderLeaf(-0.032, 0.37, -0.025, 0.6));

      g.add(roll);
      break;
    }

    case 'fish_fry': {
      // Iconic diamond Bhetki Fish Fry with crisp breaded crust on brass plate + kasundi & lemon
      g.add(createContrastHalo('#E08A22', 0.5, ctex));
      g.add(createBrassPlate());
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.32);
      shape.lineTo(0.205, 0);
      shape.lineTo(0, -0.32);
      shape.lineTo(-0.205, 0);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.088,
        bevelEnabled: true,
        bevelThickness: 0.028,
        bevelSize: 0.026,
        bevelSegments: 4,
      });
      const fillet = new THREE.Mesh(
        geo,
        stdMat('#CF7A1E', 0.72, 0.02, 0.68, {
          bumpMap: ctex.friedCrustBumpMap,
          bumpScale: 0.03,
        }),
      );
      fillet.rotation.x = -Math.PI / 2;
      fillet.position.y = 0.056;
      g.add(fillet);

      // Bright yellow kasundi mustard dollop + green coriander accent
      const kasundi = new THREE.Mesh(
        new THREE.SphereGeometry(0.064, 14, 10),
        physMat('#E0B21E', 0.18, 0.04, 0.85, 0.1),
      );
      kasundi.scale.set(1.08, 0.56, 1.0);
      kasundi.position.set(0.22, 0.066, 0.15);
      g.add(kasundi);

      g.add(createLemonWedge(new THREE.Vector3(-0.22, 0.082, 0.13), 0.7));
      g.add(createOnionRing(-0.17, 0.054, -0.16, 0.058));
      g.add(createOnionRing(-0.085, 0.058, -0.195, 0.048));
      g.add(createCorianderLeaf(0.05, 0.175, 0.02, 0.4));
      break;
    }

    case 'kabiraji_cutlet': {
      // Golden cutlet wrapped in intricate lacy fried egg-net filaments on dark-rimmed brass plate
      g.add(createContrastHalo('#E04B32', 0.5, ctex));
      g.add(createBrassPlate());
      const base = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 22, 16),
        stdMat('#C2721E', 0.68, 0.02, 0.66, {
          bumpMap: ctex.friedCrustBumpMap,
          bumpScale: 0.024,
        }),
      );
      base.scale.set(1.24, 0.44, 0.92);
      base.position.y = 0.115;
      g.add(base);

      const netMat = stdMat('#F7D66E', 0.52, 0.04, 0.75);
      for (let i = 0; i < 14; i++) {
        const strand = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.012, 6, 26), netMat);
        strand.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.1 : -0.1);
        strand.rotation.z = (i / 14) * Math.PI;
        strand.scale.set(1.24, 0.72, 1);
        strand.position.y = 0.172 + (i % 3) * 0.017;
        g.add(strand);
      }
      // Vibrant red sauce dollop for color pop
      const sauce = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 12, 8),
        physMat('#C8241C', 0.14, 0.04, 0.9, 0.08),
      );
      sauce.scale.set(1.05, 0.52, 1.0);
      sauce.position.set(-0.22, 0.064, -0.14);
      g.add(sauce);

      g.add(createLemonWedge(new THREE.Vector3(0.225, 0.082, 0.145), -0.6));
      g.add(createOnionRing(-0.205, 0.055, 0.15, 0.052));
      break;
    }

    case 'sweets_box': {
      // Rare jackpot collectible: ornate crimson & hammered-gold mishtir baksho with sculpted bow!
      g.add(createContrastHalo('#FFD24C', 0.58, ctex));
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.3, 0.46),
        physMat('#B41E26', 0.32, 0.14, 0.65, 0.18, 0.9),
      );
      box.position.y = 0.19;
      g.add(box);

      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.1, 0.5),
        physMat('#FFFFFF', 0.28, 0.2, 0.72, 0.16, 0.95, { map: ctex.sweetsBoxLidMap }),
      );
      lid.position.y = 0.36;
      g.add(lid);

      const goldMat = physMat('#FAD45C', 0.2, 0.92, 0.5, 0.12, 1.1);
      const ribbon1 = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.42, 0.52), goldMat);
      ribbon1.position.y = 0.22;
      g.add(ribbon1);
      const ribbon2 = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.088), goldMat);
      ribbon2.position.y = 0.22;
      g.add(ribbon2);

      // Ornate double-loop bow
      [-1, 1].forEach((side) => {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.022, 10, 20), goldMat);
        loop.position.set(side * 0.092, 0.46, 0);
        loop.rotation.y = Math.PI * 0.14 * side;
        loop.rotation.z = side * 0.38;
        g.add(loop);
        const loop2 = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.016, 8, 16), goldMat);
        loop2.position.set(side * 0.068, 0.455, 0.042);
        loop2.rotation.y = Math.PI * 0.28 * side;
        g.add(loop2);
      });
      const knot = new THREE.Mesh(
        new THREE.SphereGeometry(0.054, 14, 10),
        physMat('#FFE88A', 0.14, 0.95, 0.6, 0.08, 1.15),
      );
      knot.position.y = 0.458;
      g.add(knot);
      break;
    }
  }

  // Balanced arcade readability scale — sharp & appetizing without blocking obstacles
  g.scale.setScalar(1.24);
  g.position.y = 0.45;
  return g;
}

/** High-definition bevelled gold coin with minted ₹ star emblem and dark-bronze contrast rim */
export function createCoinModel(anisotropy = 4): THREE.Group {
  if (coinProtoCache) return cloneWithSharedData(coinProtoCache);
  const ctex = getCollectibleTextures(anisotropy);
  const g = new THREE.Group();
  g.name = 'coin_gold';

  // Bevelled machined gold body (smooth chamfered lathe profile)
  const bodyPts = [
    new THREE.Vector2(0.0, -0.036),
    new THREE.Vector2(0.245, -0.036),
    new THREE.Vector2(0.275, -0.02),
    new THREE.Vector2(0.275, 0.02),
    new THREE.Vector2(0.245, 0.036),
    new THREE.Vector2(0.0, 0.036),
  ];
  const bodyGeo = new THREE.LatheGeometry(bodyPts, 32);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = physMat('#FFD13B', 0.18, 0.94, 0.65, 0.12, 1.24, {
    emissive: '#6A4200',
    emissiveIntensity: 0.24,
  });
  g.add(new THREE.Mesh(bodyGeo, bodyMat));

  // Crisp 512px minted front & back faces with bump relief (polygonOffset avoids Z-fighting)
  const faceGeo = new THREE.CircleGeometry(0.258, 32);
  const faceMat = physMat('#FFFFFF', 0.2, 0.9, 0.5, 0.15, 1.18, {
    map: ctex.coinFaceMap,
    bumpMap: ctex.coinBumpMap,
    bumpScale: 0.018,
    emissive: '#5C3800',
    emissiveIntensity: 0.22,
  });
  faceMat.polygonOffset = true;
  faceMat.polygonOffsetFactor = -1;
  faceMat.polygonOffsetUnits = -1;

  const front = new THREE.Mesh(faceGeo, faceMat);
  front.position.z = 0.037;
  g.add(front);

  const back = new THREE.Mesh(faceGeo, faceMat);
  back.rotation.y = Math.PI;
  back.position.z = -0.037;
  g.add(back);

  // Dark burnished-bronze outer outline collar — crucial contrast against yellow taxis & sunlit road!
  const outlineRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.278, 0.024, 10, 32),
    stdMat('#5A3206', 0.34, 0.72, 0.85),
  );
  g.add(outlineRim);

  // Subtle controlled outer sparkle halo (no bloom washout)
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.335, 0.011, 6, 32),
    basicMat('#FFF3B0', 0.62, undefined, false),
  );
  g.add(halo);

  // Orbiting specular glint diamond for lively crisp visibility while spinning
  const glint = new THREE.Group();
  glint.name = 'coin_glint';
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.048, 0),
    basicMat('#FFFCE0', 0.92),
  );
  diamond.position.set(0.32, 0.19, 0.02);
  glint.add(diamond);
  g.add(glint);
  g.userData.coinGlint = glint;

  markSharedSubtree(g);
  coinProtoCache = g;
  return cloneWithSharedData(g);
}

/** Distinctive iconic silhouette & color-coded HD power-up models */
export function createPowerUpModel(id: PowerUpId, anisotropy = 4): THREE.Group {
  const cached = powerUpProtoCache.get(id);
  if (cached) return cloneWithSharedData(cached);
  const ctex = getCollectibleTextures(anisotropy);
  const g = new THREE.Group();
  g.name = `powerup_${id}`;

  const orbitGroup = new THREE.Group();
  orbitGroup.name = 'orbit_group';
  orbitGroup.position.y = 0.5;
  g.add(orbitGroup);
  g.userData.orbitGroup = orbitGroup;

  const glowColor =
    id === 'magnet'
      ? '#E83A3A'
      : id === 'shield'
        ? '#3B8DF2'
        : id === 'speed'
          ? '#F27D16'
          : id === 'protect'
            ? '#22C583'
            : '#D92E28';
  g.add(createContrastHalo(glowColor, 0.56, ctex));

  if (id === 'magnet') {
    // Classic smooth horseshoe magnet with brushed chrome tips & magnetic field arcs
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.27, 0.58, 0),
      new THREE.Vector3(-0.27, 0.34, 0),
      new THREE.Vector3(-0.18, 0.18, 0),
      new THREE.Vector3(0, 0.13, 0),
      new THREE.Vector3(0.18, 0.18, 0),
      new THREE.Vector3(0.27, 0.34, 0),
      new THREE.Vector3(0.27, 0.58, 0),
    ]);
    const redMat = physMat('#EC2C2C', 0.2, 0.36, 0.88, 0.08, 1.05, {
      emissive: '#540B0B',
      emissiveIntensity: 0.2,
    });
    const chromeMat = physMat('#F2F6FC', 0.14, 0.94, 0.55, 0.08, 1.24);
    const bandMat = stdMat('#FFFFFF', 0.34, 0.08);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(archCurve, 32, 0.092, 14, false), redMat));

    [-0.27, 0.27].forEach((px) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.18, 18), chromeMat);
      cap.position.set(px, 0.67, 0);
      g.add(cap);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.04, 18), bandMat);
      band.position.set(px, 0.565, 0);
      g.add(band);
    });

    // Subtle floating cyan-white magnetic wave arcs between the poles
    const waveMat = basicMat('#9AE8FF', 0.88, undefined, false);
    const arc1 = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.016, 8, 22, Math.PI), waveMat);
    arc1.position.set(0, 0.24, 0);
    orbitGroup.add(arc1);
    const arc2 = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.013, 8, 22, Math.PI), waveMat);
    arc2.position.set(0, 0.24, 0);
    orbitGroup.add(arc2);
  } else if (id === 'shield') {
    // True sculpted heraldic kite shield in metallic cobalt enamel + gold frame & emblem
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.38);
    shape.quadraticCurveTo(0.26, 0.36, 0.34, 0.26);
    shape.lineTo(0.3, -0.06);
    shape.quadraticCurveTo(0.22, -0.28, 0, -0.4);
    shape.quadraticCurveTo(-0.22, -0.28, -0.3, -0.06);
    shape.lineTo(-0.34, 0.26);
    shape.quadraticCurveTo(-0.26, 0.36, 0, 0.38);

    const innerGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.024,
      bevelSegments: 3,
    });
    innerGeo.center();
    const blueMat = physMat('#267AF2', 0.18, 0.65, 0.94, 0.08, 1.12, {
      emissive: '#0F3C88',
      emissiveIntensity: 0.24,
    });
    const goldMat = physMat('#FFD34A', 0.16, 0.92, 0.6, 0.1, 1.2);

    const body = new THREE.Mesh(innerGeo, blueMat);
    body.position.y = 0.52;
    g.add(body);

    const border = new THREE.Mesh(innerGeo, goldMat);
    border.scale.set(1.12, 1.11, 0.62);
    border.position.y = 0.52;
    g.add(border);

    // Raised gold central diamond star crest on both sides
    [-0.08, 0.08].forEach((z) => {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 0), goldMat);
      gem.scale.set(0.85, 1.28, 0.42);
      gem.position.set(0, 0.54, z);
      g.add(gem);
    });

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.49, 0.022, 8, 32),
      basicMat('#7EC4FF', 0.82, undefined, false),
    );
    ring.rotation.x = Math.PI / 2 - 0.35;
    orbitGroup.add(ring);
  } else if (id === 'speed') {
    // Sleek retro arcade rocket angled dynamically forward with crimson swept fins & flame plume
    const rocket = new THREE.Group();
    rocket.position.y = 0.5;
    rocket.rotation.z = -0.28;
    rocket.rotation.x = 0.18;

    const fusePts = [
      new THREE.Vector2(0.0, -0.34),
      new THREE.Vector2(0.145, -0.32),
      new THREE.Vector2(0.185, -0.1),
      new THREE.Vector2(0.165, 0.16),
      new THREE.Vector2(0.085, 0.34),
      new THREE.Vector2(0.0, 0.44),
    ];
    const bodyMat = physMat('#FF8B1C', 0.2, 0.42, 0.88, 0.1, 1.08, {
      emissive: '#5E2804',
      emissiveIntensity: 0.22,
    });
    rocket.add(new THREE.Mesh(new THREE.LatheGeometry(fusePts, 24), bodyMat));

    const noseMat = physMat('#D92B22', 0.2, 0.36, 0.88, 0.08, 1.05, {
      emissive: '#4A0C08',
      emissiveIntensity: 0.18,
    });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.142, 0.22, 24), noseMat);
    nose.position.y = 0.36;
    rocket.add(nose);

    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 16, 12),
      physMat('#A8EEFF', 0.08, 0.1, 1.0, 0.04, 1.15, {
        emissive: '#38B8E0',
        emissiveIntensity: 0.35,
      }),
    );
    glass.position.set(0, 0.1, 0.155);
    rocket.add(glass);

    // 3 crisp crimson tail fins
    const finGeo = new THREE.BoxGeometry(0.032, 0.24, 0.18);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(finGeo, noseMat);
      fin.position.set(Math.sin(a) * 0.19, -0.24, Math.cos(a) * 0.19);
      fin.rotation.y = a;
      fin.rotation.x = 0.24;
      rocket.add(fin);
    }

    // Layered controlled exhaust flame plume
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.135, 0.28, 12),
      basicMat('#FF9E1F', 0.9),
    );
    outerFlame.rotation.x = Math.PI;
    outerFlame.position.y = -0.45;
    rocket.add(outerFlame);
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.2, 10),
      basicMat('#FFF6A8', 0.95),
    );
    innerFlame.rotation.x = Math.PI;
    innerFlame.position.y = -0.42;
    rocket.add(innerFlame);

    g.add(rocket);

    // Dual crisp speed ring chevrons
    const r1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.02, 8, 28),
      basicMat('#FFD666', 0.78, undefined, false),
    );
    r1.rotation.x = Math.PI / 2;
    r1.position.y = -0.18;
    orbitGroup.add(r1);
  } else if (id === 'protect') {
    // Radiant faceted emerald Safe Guard crystal inside golden gyro rings
    const gemMat = physMat('#26D68E', 0.08, 0.42, 1.0, 0.05, 1.2, {
      emissive: '#0C6E46',
      emissiveIntensity: 0.34,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), gemMat);
    gem.scale.set(0.95, 1.28, 0.95);
    gem.position.y = 0.52;
    g.add(gem);

    const goldMat = physMat('#FFD34A', 0.16, 0.92, 0.56, 0.1, 1.2);
    const orbit1 = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.03, 10, 32), goldMat);
    orbit1.rotation.x = 0.78;
    orbitGroup.add(orbit1);
    const orbit2 = orbit1.clone();
    orbit2.rotation.x = -0.78;
    orbit2.rotation.y = Math.PI / 2;
    orbitGroup.add(orbit2);
  } else {
    // Double Score: thick bevelled gold & crimson enamel "2×" medallion with orbiting star pips
    const rimPts = [
      new THREE.Vector2(0, -0.055),
      new THREE.Vector2(0.34, -0.055),
      new THREE.Vector2(0.39, -0.032),
      new THREE.Vector2(0.39, 0.032),
      new THREE.Vector2(0.34, 0.055),
      new THREE.Vector2(0, 0.055),
    ];
    const rimGeo = new THREE.LatheGeometry(rimPts, 32);
    rimGeo.rotateX(Math.PI / 2);
    const medal = new THREE.Mesh(
      rimGeo,
      physMat('#FFD038', 0.16, 0.94, 0.6, 0.12, 1.22, {
        emissive: '#5C3900',
        emissiveIntensity: 0.22,
      }),
    );
    medal.position.y = 0.5;
    g.add(medal);

    const faceGeo = new THREE.CircleGeometry(0.355, 32);
    const faceMat = physMat('#FFFFFF', 0.16, 0.22, 0.92, 0.08, 1.08, {
      map: ctex.doubleBadgeMap,
      emissive: '#540E12',
      emissiveIntensity: 0.24,
    });
    faceMat.polygonOffset = true;
    faceMat.polygonOffsetFactor = -1;
    faceMat.polygonOffsetUnits = -1;
    const front = new THREE.Mesh(faceGeo, faceMat);
    front.position.set(0, 0.5, 0.056);
    g.add(front);
    const back = new THREE.Mesh(faceGeo, faceMat);
    back.rotation.y = Math.PI;
    back.position.set(0, 0.5, -0.056);
    g.add(back);

    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.032, 10, 32),
      stdMat('#781014', 0.36, 0.25),
    );
    outer.position.y = 0.5;
    g.add(outer);

    // 4 crisp orbiting gold pips
    const pipGeo = new THREE.OctahedronGeometry(0.056, 0);
    const pipMat = physMat('#FFE478', 0.15, 0.92, 0.6, 0.1, 1.1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const pip = new THREE.Mesh(pipGeo, pipMat);
      pip.position.set(Math.cos(a) * 0.49, 0, Math.sin(a) * 0.49);
      orbitGroup.add(pip);
    }
  }

  markSharedSubtree(g);
  powerUpProtoCache.set(id, g);
  return cloneWithSharedData(g);
}
