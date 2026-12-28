import * as THREE from 'three';
import { TextureLibrary } from '../textures';
import { createPedestrian, PedestrianActor, PedestrianRole } from './pedestrians';
import {
  createAmbassadorTaxi,
  createCycleRickshaw,
  createHandcart,
  createHandPulledRickshaw,
  createKolkataTram,
  createVintageBus,
  createVintageVan,
} from './vehicles';

export type ObstacleKind =
  | 'crate'
  | 'basket'
  | 'barricade'
  | 'low_barrier'
  | 'overhead_awning'
  | 'puddle'
  | 'taxi'
  | 'taxi_parked'
  | 'tram'
  | 'bus'
  | 'van'
  | 'rickshaw'
  | 'hand_rickshaw'
  | 'handcart'
  | 'food_cart'
  | 'construction'
  | 'vendor_stall'
  | 'pedestrian'
  | 'street_dog';

export interface ObstacleEntity {
  kind: ObstacleKind;
  group: THREE.Group;
  lane: number; // 0, 1, 2
  active: boolean;
  /** Bounds relative to group position */
  halfWidth: number;
  halfDepth: number;
  minY: number; // > 0 for overhead awnings (slide under!)
  maxY: number; // <= 1.2 for jumpable obstacles
  moveSpeed: number; // +Z toward player (for oncoming vehicles)
  baseMoveSpeed: number; // Original cruise speed restored when recycled from pool
  crossSpeed: number; // +/- X crossing speed (pedestrians / dog)
  wheels: THREE.Object3D[];
  pedestrian?: PedestrianActor;
  dogRig?: { legs: THREE.Object3D[]; tail: THREE.Object3D };
  isHazard: boolean; // false for decorative / puddle splash
  isHeavy: boolean; // true for trams/buses/taxis (harder stumble / instant catch if close)
  hornPlayed: boolean;
}

const obsStdMatCache = new Map<string, THREE.MeshStandardMaterial>();
const obsTexMatCache = new WeakMap<THREE.Texture, Map<string, THREE.MeshStandardMaterial>>();
let obsBeaconMatCache: THREE.MeshBasicMaterial | null = null;

function stdMat(color: string | number, roughness = 0.72, metalness = 0.05): THREE.MeshStandardMaterial {
  const key = `${String(color)}_${roughness.toFixed(2)}_${metalness.toFixed(2)}`;
  let mat = obsStdMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    mat.userData.shared = true;
    obsStdMatCache.set(key, mat);
  }
  return mat;
}

function texStdMat(
  map: THREE.Texture,
  roughness = 0.8,
  metalness = 0.05,
  transparent = false,
  envMapIntensity = 1,
  depthWrite = true,
): THREE.MeshStandardMaterial {
  let byOpts = obsTexMatCache.get(map);
  if (!byOpts) {
    byOpts = new Map();
    obsTexMatCache.set(map, byOpts);
  }
  const key = `${roughness.toFixed(2)}_${metalness.toFixed(2)}_${transparent ? 1 : 0}_${envMapIntensity.toFixed(2)}_${depthWrite ? 1 : 0}`;
  let mat = byOpts.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map,
      roughness,
      metalness,
      transparent,
      envMapIntensity,
      depthWrite,
    });
    mat.userData.shared = true;
    byOpts.set(key, mat);
  }
  return mat;
}

function createWoodenCrate(): THREE.Group {
  const g = new THREE.Group();
  const wood = stdMat('#9E6E3E', 0.88);
  const trim = stdMat('#6B4523', 0.9);
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.05, 1.15), wood);
  box.position.y = 0.525;
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);
  // Slats
  [-0.36, 0.36].forEach((y) => {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.14, 1.21), trim);
    slat.position.y = 0.525 + y;
    g.add(slat);
  });
  const topBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.42, 0.78), stdMat('#B8854F', 0.86));
  topBox.position.set(0.1, 1.26, -0.05);
  topBox.rotation.y = 0.18;
  topBox.castShadow = true;
  g.add(topBox);
  return g;
}

function createMarketBasket(): THREE.Group {
  const g = new THREE.Group();
  const bambooMat = stdMat('#C69E5A', 0.92);
  const clothMat = stdMat('#B8322E', 0.82);

  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.48, 0.68, 14), bambooMat);
  basket.position.y = 0.34;
  basket.castShadow = true;
  g.add(basket);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 8, 18), stdMat('#8E6A32', 0.9));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.68;
  g.add(rim);
  // Colorful produce / veggies mound
  const vegColors = ['#3B8236', '#D96D26', '#A62D2A', '#E6B830'];
  for (let i = 0; i < 8; i++) {
    const item = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      stdMat(vegColors[i % vegColors.length], 0.62),
    );
    const a = (i / 8) * Math.PI * 2;
    item.position.set(Math.cos(a) * 0.28, 0.72 + (i % 2) * 0.08, Math.sin(a) * 0.28);
    g.add(item);
  }
  const sideCloth = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.12), clothMat);
  sideCloth.position.set(-0.55, 0.22, 0.45);
  g.add(sideCloth);
  return g;
}

function createBarricade(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = stdMat('#F0ECE2', 0.72);
  const redMat = stdMat('#C62C2C', 0.68);
  const ironMat = stdMat('#3B3A38', 0.55, 0.68);

  // Two A-frame iron legs
  [-0.78, 0.78].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.08, 0.12), ironMat);
    leg.position.set(x, 0.54, 0);
    leg.castShadow = true;
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.58), ironMat);
    foot.position.set(x, 0.04, 0);
    g.add(foot);
  });

  // Striped red-white Kolkata municipal barrier plank
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.28, 0.09),
      i % 2 === 0 ? redMat : whiteMat,
    );
    seg.position.set(-0.76 + i * 0.38, 0.88, 0);
    seg.castShadow = true;
    g.add(seg);
  }
  const lowerBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 0.07), whiteMat);
  lowerBar.position.y = 0.48;
  g.add(lowerBar);
  return g;
}

function createLowBarrier(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = stdMat('#7D532E', 0.88);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.22, 0.32), woodMat);
  top.position.y = 0.72;
  top.castShadow = true;
  g.add(top);
  [-0.72, 0.72].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.24), stdMat('#5A3A1E', 0.9));
    post.position.set(x, 0.36, 0);
    post.castShadow = true;
    g.add(post);
  });
  return g;
}

function createOverheadAwning(texLib: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const poleMat = stdMat('#6B5030', 0.85, 0.1);
  // Two bamboo support poles on lane flanks
  [-1.12, 1.12].forEach((x) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 2.75, 8), poleMat);
    pole.position.set(x, 1.375, 0);
    pole.castShadow = true;
    g.add(pole);
  });
  // Striped market cloth banner / wooden signboard suspended at chest-head height (player slides UNDER!)
  const cloth = new THREE.Mesh(
    new THREE.BoxGeometry(2.38, 1.18, 0.22),
    texStdMat(texLib.awningRed, 0.82),
  );
  cloth.position.set(0, 1.96, 0);
  cloth.castShadow = true;
  g.add(cloth);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.12, 0.26), poleMat);
  beam.position.set(0, 1.34, 0);
  g.add(beam);
  return g;
}

function createStreetDog(): { group: THREE.Group; legs: THREE.Object3D[]; tail: THREE.Object3D } {
  const g = new THREE.Group();
  const furMat = stdMat('#C28D54', 0.86);
  const snoutMat = stdMat('#4A3222', 0.72);

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.42, 6, 10), furMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 0.36, 0);
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), furMat);
  head.position.set(0.32, 0.48, 0);
  g.add(head);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.08), snoutMat);
  snout.position.set(0.43, 0.46, 0);
  g.add(snout);
  [-0.07, 0.07].forEach((z) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 6), furMat);
    ear.position.set(0.28, 0.6, z);
    g.add(ear);
  });
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.015, 0.28, 6), furMat);
  tail.position.set(-0.34, 0.5, 0);
  tail.rotation.z = 0.75;
  g.add(tail);

  const legs: THREE.Object3D[] = [];
  [
    [-0.18, 0.09],
    [-0.18, -0.09],
    [0.18, 0.09],
    [0.18, -0.09],
  ].forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.28, lz);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.28, 6), furMat);
    leg.position.y = -0.14;
    pivot.add(leg);
    g.add(pivot);
    legs.push(pivot);
  });

  return { group: g, legs, tail };
}

function createRoadsideFoodCart(texLib: TextureLibrary): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const woodMat = stdMat('#8B5028', 0.86);
  const darkWood = stdMat('#4B2B14', 0.9);
  const brassMat = stdMat('#DDA630', 0.28, 0.88);
  const ironMat = stdMat('#282A2C', 0.45, 0.72);

  // Two spoked side cart wheels
  [-0.86, 0.86].forEach((wx) => {
    const wheel = new THREE.Group();
    wheel.position.set(wx, 0.36, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 16), ironMat);
    rim.rotation.y = Math.PI / 2;
    wheel.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), woodMat);
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);
    for (let s = 0; s < 4; s++) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.66, 5), darkWood);
      sp.rotation.x = (s * Math.PI) / 4;
      wheel.add(sp);
    }
    g.add(wheel);
    wheels.push(wheel);
  });

  // Cart base box + counter top
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.68, 1.95), stdMat('#B82E2C', 0.76));
  body.position.y = 0.68;
  body.castShadow = true;
  g.add(body);

  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.08, 2.08), woodMat);
  counter.position.y = 1.04;
  counter.castShadow = true;
  g.add(counter);

  // Brass dekchi pot + golden snacks tray
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.24, 12), brassMat);
  pot.position.set(-0.32, 1.2, -0.35);
  g.add(pot);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.66), stdMat('#D99838', 0.65));
  tray.position.set(0.34, 1.14, 0.35);
  g.add(tray);

  // Corner bamboo canopy poles + festive striped awning roof
  [
    [-0.72, -0.9],
    [0.72, -0.9],
    [-0.72, 0.9],
    [0.72, 0.9],
  ].forEach(([px, pz]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 1.18, 6), darkWood);
    pole.position.set(px, 1.62, pz);
    g.add(pole);
  });

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(1.88, 0.1, 2.28),
    texStdMat(texLib.awningMarigold, 0.8),
  );
  canopy.position.y = 2.22;
  canopy.castShadow = true;
  g.add(canopy);

  return { group: g, wheels };
}

function createConstructionObstacle(): THREE.Group {
  const g = new THREE.Group();
  const yellowMat = stdMat('#E8B224', 0.56);
  const blackMat = stdMat('#1D1E20', 0.72);
  const orangeMat = stdMat('#E05624', 0.58);
  const sandMat = stdMat('#B89A68', 0.94);

  // Yellow-black hazard sawhorse
  [-0.75, 0.75].forEach((x) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.96, 0.12), blackMat);
    leg.position.set(x, 0.48, 0);
    leg.castShadow = true;
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.56), blackMat);
    foot.position.set(x, 0.04, 0);
    g.add(foot);
  });
  for (let i = 0; i < 5; i++) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.24, 0.1),
      i % 2 === 0 ? yellowMat : blackMat,
    );
    bar.position.set(-0.72 + i * 0.36, 0.78, 0);
    bar.castShadow = true;
    g.add(bar);
  }

  // Flashing amber warning beacon on top center (cloned mat so instances pulse independently safely)
  if (!obsBeaconMatCache) {
    obsBeaconMatCache = new THREE.MeshBasicMaterial({ color: '#FF9E2C' });
    obsBeaconMatCache.userData.shared = true;
  }
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    obsBeaconMatCache.clone(),
  );
  lamp.name = 'beacon';
  lamp.position.set(0, 1.02, 0);
  g.add(lamp);

  // Two orange safety cones flanking front corners
  [-0.88, 0.88].forEach((cx) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.32), blackMat);
    base.position.set(cx, 0.025, 0.48);
    g.add(base);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.46, 10), orangeMat);
    cone.position.set(cx, 0.28, 0.48);
    cone.castShadow = true;
    g.add(cone);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.088, 0.08, 10), stdMat('#F7F5EE', 0.65));
    stripe.position.set(cx, 0.28, 0.48);
    g.add(stripe);
  });

  // Low gravel/sand mound behind barrier
  const mound = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 0.44, 10),
    sandMat,
  );
  mound.scale.set(1.25, 1, 0.78);
  mound.position.set(0, 0.22, -0.34);
  g.add(mound);

  return g;
}

function createVendorStall(): THREE.Group {
  const g = new THREE.Group();
  const bambooMat = stdMat('#B88E4A', 0.88);
  const clothMat = stdMat('#1D7862', 0.84);

  // Stacked produce baskets + vibrant marigolds/vegetables
  [
    [-0.45, 0.26, '#E87A24'],
    [0.42, 0.26, '#3B8A3A'],
    [0.0, 0.34, '#E8B824'],
  ].forEach(([x, y, col], idx) => {
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.26, 0.38, 10), bambooMat);
    basket.position.set(Number(x), Number(y), idx === 2 ? -0.2 : 0.16);
    basket.castShadow = true;
    g.add(basket);
    const fill = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), stdMat(String(col), 0.68));
    fill.scale.y = 0.6;
    fill.position.set(Number(x), Number(y) + 0.18, idx === 2 ? -0.2 : 0.16);
    g.add(fill);
  });

  // Angled roadside vendor shade umbrella
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 1.9, 6), stdMat('#3B342C', 0.6));
  pole.position.set(0.05, 0.95, -0.25);
  g.add(pole);
  const umb = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.36, 8), clothMat);
  umb.position.set(0.05, 1.92, -0.25);
  umb.rotation.z = 0.14;
  umb.castShadow = true;
  g.add(umb);

  return g;
}

export function buildObstacleEntity(
  kind: ObstacleKind,
  texLib: TextureLibrary,
  seed = 0,
): ObstacleEntity {
  let group: THREE.Group;
  let wheels: THREE.Object3D[] = [];
  let pedestrian: PedestrianActor | undefined;
  let dogRig: { legs: THREE.Object3D[]; tail: THREE.Object3D } | undefined;
  let halfWidth = 0.72;
  let halfDepth = 0.58;
  let minY = 0;
  let maxY = 1.05;
  let moveSpeed = 0;
  let crossSpeed = 0;
  let isHazard = true;
  let isHeavy = false;

  switch (kind) {
    case 'crate':
      group = createWoodenCrate();
      halfWidth = 0.66;
      halfDepth = 0.54;
      maxY = 1.32;
      break;
    case 'basket':
      group = createMarketBasket();
      halfWidth = 0.6;
      halfDepth = 0.56;
      maxY = 0.88;
      break;
    case 'barricade':
      group = createBarricade();
      halfWidth = 0.84;
      halfDepth = 0.28;
      maxY = 0.98;
      break;
    case 'low_barrier':
      group = createLowBarrier();
      halfWidth = 0.84;
      halfDepth = 0.24;
      maxY = 0.82;
      break;
    case 'overhead_awning':
      group = createOverheadAwning(texLib);
      halfWidth = 0.86;
      halfDepth = 0.28;
      minY = 1.28; // Matches beam bottom; sliding hero maxY (0.72) passes cleanly with 0.56m clearance!
      maxY = 2.55;
      break;
    case 'puddle': {
      group = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.15, 1.45),
        texStdMat(texLib.puddle, 0.08, 0.35, true, 0.9, false),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.025;
      group.add(mesh);
      halfWidth = 0.92;
      halfDepth = 0.62;
      maxY = 0.08;
      isHazard = false;
      break;
    }
    case 'taxi': {
      const built = createAmbassadorTaxi();
      group = built.group;
      wheels = built.wheels;
      halfWidth = 0.82;
      halfDepth = 1.92;
      maxY = 1.85;
      moveSpeed = 9.0;
      isHeavy = true;
      break;
    }
    case 'taxi_parked': {
      const built = createAmbassadorTaxi();
      group = built.group;
      wheels = built.wheels;
      halfWidth = 0.82;
      halfDepth = 1.92;
      maxY = 1.85;
      moveSpeed = 0; // Stationary parked yellow Ambassador taxi!
      isHeavy = true;
      break;
    }
    case 'tram': {
      const built = createKolkataTram();
      group = built.group;
      wheels = built.wheels;
      halfWidth = 0.94;
      halfDepth = 3.78;
      maxY = 3.15;
      moveSpeed = 10.6;
      isHeavy = true;
      break;
    }
    case 'bus': {
      const built = createVintageBus(texLib);
      group = built.group;
      wheels = built.wheels;
      halfWidth = 0.96;
      halfDepth = 3.04;
      maxY = 2.95;
      moveSpeed = 8.2;
      isHeavy = true;
      break;
    }
    case 'van': {
      const built = createVintageVan();
      group = built.group;
      wheels = built.wheels;
      halfWidth = 0.84;
      halfDepth = 1.98;
      maxY = 2.2;
      moveSpeed = 8.6;
      isHeavy = true;
      break;
    }
    case 'rickshaw': {
      const built = createCycleRickshaw();
      group = built.group;
      wheels = built.wheels;
      halfWidth = 0.56;
      halfDepth = 1.0;
      maxY = 1.7;
      moveSpeed = 4.4;
      break;
    }
    case 'hand_rickshaw': {
      const built = createHandPulledRickshaw();
      group = built.group;
      wheels = built.wheels;
      halfWidth = 0.5;
      halfDepth = 1.15;
      maxY = 1.72;
      moveSpeed = 3.0;
      break;
    }
    case 'handcart': {
      const built = createHandcart();
      group = built.group;
      wheels = built.wheels;
      halfWidth = 0.72;
      halfDepth = 1.12;
      maxY = 1.42;
      moveSpeed = 2.8;
      break;
    }
    case 'food_cart': {
      const built = createRoadsideFoodCart(texLib);
      group = built.group;
      wheels = built.wheels;
      halfWidth = 0.78;
      halfDepth = 0.98;
      maxY = 2.22;
      moveSpeed = 0;
      break;
    }
    case 'construction': {
      group = createConstructionObstacle();
      halfWidth = 0.84;
      halfDepth = 0.46;
      maxY = 0.98; // Cleanly jumpable hazard!
      moveSpeed = 0;
      break;
    }
    case 'vendor_stall': {
      group = createVendorStall();
      halfWidth = 0.76;
      halfDepth = 0.54;
      maxY = 1.92;
      moveSpeed = 0;
      break;
    }
    case 'pedestrian': {
      const roles: PedestrianRole[] = ['office_man', 'woman_saree', 'elder_dhoti', 'student'];
      pedestrian = createPedestrian(roles[seed % roles.length], seed, texLib, 'walk');
      group = pedestrian.group;
      halfWidth = 0.32;
      halfDepth = 0.3;
      maxY = 1.62;
      crossSpeed = seed % 2 === 0 ? 1.65 : -1.65;
      group.rotation.y = crossSpeed > 0 ? Math.PI / 2 : -Math.PI / 2;
      break;
    }
    case 'street_dog': {
      const builtDog = createStreetDog();
      group = builtDog.group;
      dogRig = { legs: builtDog.legs, tail: builtDog.tail };
      halfWidth = 0.38;
      halfDepth = 0.26;
      maxY = 0.58;
      crossSpeed = seed % 2 === 0 ? 2.4 : -2.4;
      group.rotation.y = crossSpeed > 0 ? 0 : Math.PI;
      break;
    }
  }

  return {
    kind,
    group,
    lane: 1,
    active: true,
    halfWidth,
    halfDepth,
    minY,
    maxY,
    moveSpeed,
    baseMoveSpeed: moveSpeed,
    crossSpeed,
    wheels,
    pedestrian,
    dogRig,
    isHazard,
    isHeavy,
    hornPlayed: false,
  };
}
