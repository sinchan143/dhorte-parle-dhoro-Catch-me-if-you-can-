import * as THREE from 'three';
import { TextureLibrary } from '../textures';

function stdMat(
  color: string | number,
  roughness = 0.55,
  metalness = 0.1,
  map?: THREE.Texture,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...(map ? { map } : {}),
  });
}

function makePlateTexture(text: string, bg = '#F4C542', fg = '#141414'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = fg;
  ctx.font = 'bold 34px "Plus Jakarta Sans", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeTaxiBeaconTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FFE45E';
  ctx.fillRect(0, 0, 192, 64);
  ctx.strokeStyle = '#1B1815';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 186, 58);
  ctx.fillStyle = '#161412';
  ctx.font = 'bold 38px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAXI', 96, 35);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeTramRouteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#13222E';
  ctx.fillRect(0, 0, 192, 64);
  ctx.strokeStyle = '#E8B84B';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 184, 56);
  ctx.fillStyle = '#FFE99A';
  ctx.font = 'bold 30px "Tiro Bangla", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('৫ · ধর্মতলা', 96, 35);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedTaxiPlate: THREE.CanvasTexture | null = null;
let cachedBusPlate: THREE.CanvasTexture | null = null;
let cachedTaxiBeacon: THREE.CanvasTexture | null = null;
let cachedTramRoute: THREE.CanvasTexture | null = null;

function getTaxiPlate(): THREE.CanvasTexture {
  if (!cachedTaxiPlate) cachedTaxiPlate = makePlateTexture('WMT 4821', '#FFD028', '#141414');
  return cachedTaxiPlate;
}
function getBusPlate(): THREE.CanvasTexture {
  if (!cachedBusPlate) cachedBusPlate = makePlateTexture('WBS 1987', '#FFF2D0', '#181818');
  return cachedBusPlate;
}
function getTaxiBeacon(): THREE.CanvasTexture {
  if (!cachedTaxiBeacon) cachedTaxiBeacon = makeTaxiBeaconTexture();
  return cachedTaxiBeacon;
}
function getTramRoute(): THREE.CanvasTexture {
  if (!cachedTramRoute) cachedTramRoute = makeTramRouteTexture();
  return cachedTramRoute;
}

function addWheel(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  width: number,
  spoke = false,
  woodenRim = false,
): THREE.Object3D {
  const wg = new THREE.Group();
  wg.position.set(x, y, z);

  // Sculpted rubber tire torus + inner barrel for believable rounded tread shoulder
  const tireMat = stdMat('#1D1C1A', 0.88, 0.04);
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 24),
    tireMat,
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wg.add(tire);

  const treadRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.96, width * 0.24, 8, 24),
    tireMat,
  );
  treadRing.rotation.y = Math.PI / 2;
  wg.add(treadRing);

  const sideSign = x >= 0 ? 1 : -1;

  if (spoke) {
    // Authentic slender spoked bicycle / tana rickshaw / wooden handcart wheel
    const rimMat = stdMat(woodenRim ? '#7D4322' : '#D0D4D8', woodenRim ? 0.65 : 0.26, woodenRim ? 0.08 : 0.86);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.88, woodenRim ? 0.024 : 0.016, 8, 24),
      rimMat,
    );
    rim.rotation.y = Math.PI / 2;
    wg.add(rim);

    const spokeMat = stdMat(woodenRim ? '#9C5C34' : '#E2E6EA', woodenRim ? 0.62 : 0.25, woodenRim ? 0.06 : 0.88);
    const count = woodenRim ? 8 : 6;
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Mesh(
        new THREE.CylinderGeometry(woodenRim ? 0.014 : 0.008, woodenRim ? 0.014 : 0.008, radius * 1.72, 6),
        spokeMat,
      );
      sp.rotation.x = (i / count) * Math.PI;
      wg.add(sp);
    }

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, width + 0.05, 12),
      stdMat('#3A3834', 0.42, 0.78),
    );
    hub.rotation.z = Math.PI / 2;
    wg.add(hub);
  } else {
    // Vintage whitewall accent ring + steel dish rim + glossy domed chrome hubcap + lug nuts
    const wall = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.72, radius * 0.045, 6, 20),
      stdMat('#F4EFE2', 0.68, 0.04),
    );
    wall.rotation.y = Math.PI / 2;
    wall.position.x = sideSign * (width * 0.5 + 0.002);
    wg.add(wall);

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, width + 0.016, 18),
      stdMat('#C8CDD2', 0.3, 0.85),
    );
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.34, 14, 10),
      stdMat('#EEF2F5', 0.12, 0.96),
    );
    cap.scale.set(0.38, 1, 1);
    cap.position.x = sideSign * (width * 0.52);
    wg.add(cap);
  }

  parent.add(wg);
  return wg;
}

function addContactShadowPlane(parent: THREE.Group, width: number, depth: number): void {
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({
      color: '#140C06',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  parent.add(shadow);
}

/**
 * Clean sculpted head with facial features for rickshaw pullers, riders & drivers
 * (replaces blank sphere heads with recognizable warm human faces — zero dark patches!).
 */
function buildDriverHead(
  parent: THREE.Group,
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts?: { headbandColor?: string; moustache?: boolean },
): void {
  const h = new THREE.Group();
  h.position.set(x, y, z);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10), skinMat);
  skull.scale.set(0.92, 1.06, 0.98);
  h.add(skull);

  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 6), skinMat);
  chin.scale.set(0.88, 0.8, 0.88);
  chin.position.set(0, -0.054, 0.016);
  h.add(chin);

  [-1, 1].forEach((s) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), skinMat);
    ear.scale.set(0.45, 1.12, 0.78);
    ear.position.set(s * 0.106, 0.0, -0.008);
    h.add(ear);
  });

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), skinMat);
  nose.scale.set(0.85, 1.2, 1.12);
  nose.position.set(0, -0.01, 0.112);
  h.add(nose);

  const scleraMat = new THREE.MeshBasicMaterial({ color: '#FBF7F0' });
  const irisMat = new THREE.MeshBasicMaterial({ color: '#24140B' });
  [-0.038, 0.038].forEach((ex) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), scleraMat);
    sclera.scale.set(1.05, 0.85, 0.5);
    sclera.position.set(ex, 0.018, 0.106);
    h.add(sclera);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.009, 8), irisMat);
    iris.position.set(ex, 0.018, 0.116);
    h.add(iris);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.007, 0.008), hairMat);
    brow.position.set(ex, 0.042, 0.106);
    h.add(brow);
  });

  if (opts?.moustache) {
    const mus = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.012, 0.014), hairMat);
    mus.position.set(0, -0.034, 0.112);
    h.add(mus);
  }

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hair.scale.set(0.95, 1.04, 1.02);
  hair.position.set(0, 0.022, -0.012);
  h.add(hair);

  if (opts?.headbandColor) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.112, 0.014, 6, 16),
      stdMat(opts.headbandColor, 0.82, 0.02),
    );
    band.rotation.x = Math.PI / 2 - 0.18;
    band.position.set(0, 0.056, 0.0);
    h.add(band);
  }

  parent.add(h);
}

/**
 * Classic 1980s–90s Hindustan Ambassador Yellow Taxi (Mark 3/4)
 * Vivid glossy taxi yellow clearcoat, black painted lower waist skirt,
 * iconic bulbous bonnet, fastback boot, round chrome headlight cowls with lenses,
 * slatted grille, chrome bumpers, wipers, door handles, license plate, driver & TAXI sign!
 */
export function createAmbassadorTaxi(): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  g.name = 'ambassador_taxi';
  addContactShadowPlane(g, 2.25, 4.75);

  const yellowPaint = new THREE.MeshPhysicalMaterial({
    color: '#FFC008',
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.09,
  });
  const blackSkirt = new THREE.MeshPhysicalMaterial({
    color: '#18181A',
    roughness: 0.38,
    metalness: 0.18,
    clearcoat: 0.5,
  });
  const chrome = stdMat('#EEF2F6', 0.12, 0.96);
  const darkMetal = stdMat('#26282B', 0.52, 0.65);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#203F52',
    roughness: 0.06,
    metalness: 0.45,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.84,
  });
  const interior = stdMat('#3A2B22', 0.88, 0.02);

  // Sculpted Hindustan Ambassador lower body hull
  const lowerProfile = new THREE.Shape();
  lowerProfile.moveTo(-2.12, 0.38);
  lowerProfile.lineTo(2.14, 0.38);
  lowerProfile.quadraticCurveTo(2.2, 0.72, 2.02, 0.99);
  lowerProfile.quadraticCurveTo(1.56, 1.12, 0.96, 1.06);
  lowerProfile.lineTo(-1.08, 1.06);
  lowerProfile.quadraticCurveTo(-1.82, 1.06, -2.14, 0.78);
  lowerProfile.closePath();

  const lowerGeo = new THREE.ExtrudeGeometry(lowerProfile, {
    depth: 1.56,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.07,
    bevelSegments: 4,
    curveSegments: 16,
  });
  lowerGeo.rotateY(-Math.PI / 2);
  lowerGeo.translate(0.78, 0, 0);
  const lowerHull = new THREE.Mesh(lowerGeo, yellowPaint);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  g.add(lowerHull);

  // Sculpted domed greenhouse cabin (slightly narrower than lower shoulders!)
  const cabinProfile = new THREE.Shape();
  cabinProfile.moveTo(-1.14, 1.02);
  cabinProfile.lineTo(0.92, 1.02);
  cabinProfile.lineTo(0.6, 1.62);
  cabinProfile.quadraticCurveTo(0.02, 1.76, -0.78, 1.64);
  cabinProfile.closePath();

  const cabinGeo = new THREE.ExtrudeGeometry(cabinProfile, {
    depth: 1.38,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 4,
    curveSegments: 14,
  });
  cabinGeo.rotateY(-Math.PI / 2);
  cabinGeo.translate(0.69, 0, 0);
  const cabin = new THREE.Mesh(cabinGeo, yellowPaint);
  cabin.castShadow = true;
  g.add(cabin);

  // Lower black painted heritage Kolkata taxi skirt band + chrome belt molding
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.25, 4.24), blackSkirt);
  skirt.position.set(0, 0.51, 0.01);
  g.add(skirt);
  const chromeBelt = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.032, 3.85), chrome);
  chromeBelt.position.set(0, 0.96, 0.0);
  g.add(chromeBelt);

  // Raised bonnet center crease chrome spear (iconic Ambassador detail!)
  const bonnetSpear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.95), chrome);
  bonnetSpear.position.set(0, 1.11, 1.44);
  bonnetSpear.rotation.x = 0.09;
  g.add(bonnetSpear);

  // Raked front windshield & rear glass with chrome surround trims + wipers
  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.54, 0.07), glass);
  ws.position.set(0, 1.36, 0.78);
  ws.rotation.x = -0.52;
  g.add(ws);
  [-0.28, 0.22].forEach((wx) => {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.02, 0.03), darkMetal);
    wiper.position.set(wx, 1.18, 0.94);
    wiper.rotation.z = 0.35;
    g.add(wiper);
  });

  const rWin = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.48, 0.07), glass);
  rWin.position.set(0, 1.37, -0.98);
  rWin.rotation.x = 0.56;
  g.add(rWin);

  // Recessed side windows, chrome B-pillars & chrome door handles
  [-0.78, 0.78].forEach((sx) => {
    const sideSign = sx > 0 ? 1 : -1;
    const sGlass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 1.42), glass);
    sGlass.position.set(sx, 1.36, -0.1);
    g.add(sGlass);
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.07), chrome);
    bPillar.position.set(sx + sideSign * 0.01, 1.36, -0.1);
    g.add(bPillar);
    // Front & rear chrome door handles
    [-0.45, 0.32].forEach((hz) => {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.036, 0.14), chrome);
      handle.position.set(sideSign * 0.91, 0.89, hz);
      g.add(handle);
    });
    // Round chrome wing mirror on front door
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.02), chrome);
    stalk.position.set(sideSign * 0.89, 1.16, 0.68);
    g.add(stalk);
    const mirror = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12), chrome);
    mirror.rotation.x = Math.PI / 2;
    mirror.position.set(sideSign * 0.96, 1.19, 0.68);
    g.add(mirror);
  });

  // Interior bench seat, dashboard, steering wheel, driver & subtle rear passenger silhouette
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.16, 0.28), darkMetal);
  dash.position.set(0, 1.09, 0.58);
  g.add(dash);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 0.22), interior);
  seat.position.set(0, 1.14, -0.38);
  g.add(seat);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 14), darkMetal);
  wheel.position.set(0.32, 1.18, 0.44);
  wheel.rotation.x = 0.5;
  g.add(wheel);
  buildDriverHead(g, stdMat('#B87B54', 0.65), stdMat('#1B1410', 0.56), 0.32, 1.38, 0.14, { moustache: true });
  const passenger = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 6), stdMat('#8F5C3F', 0.7));
  passenger.position.set(-0.28, 1.34, -0.32);
  g.add(passenger);

  // Chrome roof rain-gutter drip rail & iconic red "FOR HIRE" meter flag
  [-0.74, 0.74].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 1.62), chrome);
    rail.position.set(rx, 1.6, -0.08);
    g.add(rail);
  });
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), chrome);
  flagPole.position.set(0.58, 1.18, 0.92);
  g.add(flagPole);
  const hireFlag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.012), stdMat('#D92424', 0.45));
  hireFlag.position.set(0.58, 1.24, 0.92);
  g.add(hireFlag);

  // Rounded wheel-arch fender flares with dark inner backing wells
  const flareGeo = new THREE.TorusGeometry(0.4, 0.072, 8, 20, Math.PI);
  const wellGeo = new THREE.CircleGeometry(0.38, 16, 0, Math.PI);
  const wellMat = stdMat('#101112', 0.95, 0.0);
  [
    [-0.87, 1.3],
    [0.87, 1.3],
    [-0.87, -1.28],
    [0.87, -1.28],
  ].forEach(([fx, fz]) => {
    const flare = new THREE.Mesh(flareGeo, blackSkirt);
    flare.rotation.y = Math.PI / 2;
    flare.position.set(fx, 0.36, fz);
    g.add(flare);

    const well = new THREE.Mesh(wellGeo, wellMat);
    well.rotation.y = fx > 0 ? Math.PI / 2 : -Math.PI / 2;
    well.position.set(fx * 0.93, 0.36, fz);
    g.add(well);
  });

  // Iconic horizontal slatted chrome Ambassador grille & emblem
  const grilleBezel = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.32, 0.12), chrome);
  grilleBezel.position.set(0, 0.74, 2.13);
  g.add(grilleBezel);
  const grilleBg = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.24, 0.13), stdMat('#1B1D20', 0.5));
  grilleBg.position.set(0, 0.74, 2.135);
  g.add(grilleBg);
  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.022, 0.145), chrome);
    slat.position.set(0, 0.74 + i * 0.048, 2.14);
    g.add(slat);
  }

  // Front & rear license plates (authentic WB yellow taxi plate!)
  const plateMat = stdMat('#FFFFFF', 0.4, 0.06, getTaxiPlate());
  const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.15), plateMat);
  fPlate.position.set(0, 0.48, 2.29);
  g.add(fPlate);
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.15), plateMat);
  rPlate.rotation.y = Math.PI;
  rPlate.position.set(0, 0.52, -2.26);
  g.add(rPlate);

  // Curved chrome bumpers + rubber overriders + tailpipe
  [-2.2, 2.22].forEach((bz) => {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 0.14), chrome);
    bumper.position.set(0, 0.4, bz);
    g.add(bumper);
    [-0.46, 0.46].forEach((ox) => {
      const over = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.23, 0.18), blackSkirt);
      over.position.set(ox, 0.42, bz + (bz > 0 ? 0.02 : -0.02));
      g.add(over);
    });
  });
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 8), darkMetal);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(-0.56, 0.28, -2.18);
  g.add(exhaust);

  // Proud round Ambassador headlight cowls, parking indicators & split taillights
  [-0.68, 0.68].forEach((hx) => {
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.175, 0.3, 18), yellowPaint);
    cowl.rotation.x = Math.PI / 2;
    cowl.position.set(hx, 0.86, 1.98);
    g.add(cowl);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.024, 8, 20), chrome);
    rim.position.set(hx, 0.86, 2.13);
    g.add(rim);
    const bulb = new THREE.Mesh(
      new THREE.CircleGeometry(0.135, 16),
      new THREE.MeshBasicMaterial({ color: '#F5F7F9' }),
    );
    bulb.position.set(hx, 0.86, 2.135);
    g.add(bulb);
    const blinker = new THREE.Mesh(
      new THREE.CircleGeometry(0.045, 12),
      new THREE.MeshBasicMaterial({ color: '#FF9820' }),
    );
    blinker.position.set(hx * 0.88, 0.63, 2.19);
    g.add(blinker);

    // Rear red brake + amber turn tail lamp pod
    const tailRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.18, 0.09),
      new THREE.MeshBasicMaterial({ color: '#D92424' }),
    );
    tailRed.position.set(hx, 0.82, -2.14);
    g.add(tailRed);
    const tailAmber = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.08, 0.09),
      new THREE.MeshBasicMaterial({ color: '#F59A20' }),
    );
    tailAmber.position.set(hx, 0.69, -2.14);
    g.add(tailAmber);
  });

  // Roof TAXI glowing beacon box with legible lettering
  const bBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.24), blackSkirt);
  bBase.position.set(0, 1.76, 0.08);
  g.add(bBase);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: '#F2DC78',
    emissive: '#DFB638',
    emissiveIntensity: 0.18,
    map: getTaxiBeacon(),
    roughness: 0.24,
  });
  const beaconBox = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.19, 0.2), beaconMat);
  beaconBox.position.set(0, 1.89, 0.08);
  g.add(beaconBox);

  const wheels = [
    addWheel(g, -0.84, 0.34, 1.3, 0.34, 0.22),
    addWheel(g, 0.84, 0.34, 1.3, 0.34, 0.22),
    addWheel(g, -0.84, 0.34, -1.28, 0.34, 0.22),
    addWheel(g, 0.84, 0.34, -1.28, 0.34, 0.22),
  ];

  return { group: g, wheels };
}

/**
 * Vintage Blue & Cream Kolkata Tram (Calcutta Tramways Co.)
 * Sculpted rounded ends, raised cream window pillars, recessed blue/glass bays,
 * sliding entry doors with brass grab rails, glowing route box, steel bogies,
 * diamond pantograph aligned to catenary wire (y = 4.86) & cowcatcher!
 */
export function createKolkataTram(): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  g.name = 'kolkata_tram';
  addContactShadowPlane(g, 2.38, 8.6);

  const bluePaint = new THREE.MeshPhysicalMaterial({
    color: '#1264A8',
    roughness: 0.24,
    metalness: 0.2,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
  });
  const creamPaint = new THREE.MeshPhysicalMaterial({
    color: '#FBF0D2',
    roughness: 0.34,
    metalness: 0.08,
    clearcoat: 0.45,
  });
  const roofMat = stdMat('#5E666E', 0.65, 0.28);
  const brass = stdMat('#EBB838', 0.2, 0.94);
  const steel = stdMat('#2B3035', 0.54, 0.68);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#1F4258',
    roughness: 0.08,
    metalness: 0.5,
    clearcoat: 0.95,
  });

  // Heavy articulated steel bogies
  [-2.25, 2.25].forEach((bz) => {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.42, 1.95), steel);
    bogie.position.set(0, 0.48, bz);
    bogie.castShadow = true;
    g.add(bogie);
    // Suspension spring cylinders
    [-0.78, 0.78].forEach((sx) => {
      const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 8), stdMat('#4A5056', 0.5, 0.7));
      spring.position.set(sx, 0.58, bz);
      g.add(spring);
    });
  });

  const plan = new THREE.Shape();
  const hw = 1.04;
  const hl = 4.05;
  plan.moveTo(-hw + 0.3, -hl);
  plan.lineTo(hw - 0.3, -hl);
  plan.quadraticCurveTo(hw, -hl, hw, -hl + 0.52);
  plan.lineTo(hw, hl - 0.52);
  plan.quadraticCurveTo(hw, hl, hw - 0.3, hl);
  plan.lineTo(-hw + 0.3, hl);
  plan.quadraticCurveTo(-hw, hl, -hw, hl - 0.52);
  plan.lineTo(-hw, -hl + 0.52);
  plan.quadraticCurveTo(-hw, -hl, -hw + 0.3, -hl);

  // Lower sapphire-blue steel skirt panel
  const lowerGeo = new THREE.ExtrudeGeometry(plan, {
    depth: 1.04,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  lowerGeo.rotateX(-Math.PI / 2);
  const lower = new THREE.Mesh(lowerGeo, bluePaint);
  lower.position.y = 0.72;
  lower.castShadow = true;
  lower.receiveShadow = true;
  g.add(lower);

  // Side accent white stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.09, 7.6), creamPaint);
  stripe.position.y = 1.02;
  g.add(stripe);

  // Upper recessed dark interior core (visible behind framed window glass & cream pillars!)
  const innerCore = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.98, 7.65), stdMat('#2B3640', 0.85));
  innerCore.position.y = 2.28;
  g.add(innerCore);

  // Framed cream vertical window pillars, glass bays & folding entry doors
  for (let z = -3.1; z <= 3.1; z += 1.03) {
    [-1.02, 1.02].forEach((sx) => {
      const sideSign = sx > 0 ? 1 : -1;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 0.76), glass);
      win.position.set(sx, 2.3, z);
      g.add(win);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.04, 0.24), creamPaint);
      pillar.position.set(sx + sideSign * 0.01, 2.28, z + 0.5);
      g.add(pillar);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.88), brass);
      sill.position.set(sx + sideSign * 0.02, 1.88, z);
      g.add(sill);
    });
  }
  // Authentic recessed double folding entry door + brass grab bars at rear end
  [-1.04, 1.04].forEach((dx) => {
    const sideSign = dx > 0 ? 1 : -1;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.82, 0.92), stdMat('#0F4C80', 0.4));
    door.position.set(dx, 1.66, -2.55);
    g.add(door);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), brass);
    bar.position.set(dx + sideSign * 0.07, 1.66, -2.18);
    g.add(bar);
  });

  // Upper header frieze & front/rear curved cream end caps
  const frieze = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.2, 7.65), creamPaint);
  frieze.position.y = 2.82;
  g.add(frieze);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.09, 7.72), brass);
  belt.position.y = 1.76;
  g.add(belt);

  // Warm interior ceiling strip subtly glowing through glass bays
  const innerLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.08, 7.1),
    new THREE.MeshBasicMaterial({ color: '#ECEEEA' }),
  );
  innerLight.position.y = 2.66;
  g.add(innerLight);

  // Rounded front & rear sculpted bow nose aprons + windshields + vertical brass dividers + wipers
  [-4.02, 4.02].forEach((fz) => {
    const sign = fz > 0 ? 1 : -1;
    const bowApron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 0.96, 1.04, 16, 1, false, 0, Math.PI),
      bluePaint,
    );
    bowApron.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
    bowApron.scale.set(0.28, 1, 1);
    bowApron.position.set(0, 1.24, fz - sign * 0.06);
    g.add(bowApron);

    const endCap = new THREE.Mesh(new THREE.BoxGeometry(1.74, 1.02, 0.14), creamPaint);
    endCap.position.set(0, 2.28, fz);
    g.add(endCap);
    const endWin = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.68, 0.18), glass);
    endWin.position.set(0, 2.32, fz);
    g.add(endWin);
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.2), brass);
    divider.position.set(0, 2.32, fz);
    g.add(divider);
    if (sign > 0) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.03), steel);
      wiper.position.set(0.32, 2.15, fz + 0.11);
      wiper.rotation.z = 0.28;
      g.add(wiper);
    }
  });

  // Arched clerestory roof + ventilators + porcelain insulators
  const roofGeo = new THREE.ExtrudeGeometry(plan, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  roofGeo.rotateX(-Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 2.88;
  roof.castShadow = true;
  g.add(roof);
  const clerestory = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.24, 6.8), creamPaint);
  clerestory.position.y = 3.24;
  g.add(clerestory);
  // Roof brass air-vent domes
  [-2.2, 0, 2.2].forEach((vz) => {
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.12, 10), steel);
    vent.position.set(0, 3.4, vz);
    g.add(vent);
  });

  // Articulated TRUE diamond overhead pantograph touching catenary wire (y = 4.86)
  const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.14, 0.98), steel);
  pBase.position.y = 3.38;
  g.add(pBase);
  [-0.4, 0.4].forEach((px) => {
    const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.16, 8), creamPaint);
    ins.position.set(px, 3.46, 0);
    g.add(ins);
    // Lower diamond arms (base -> elbow)
    const lowerF = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.88, 6), steel);
    lowerF.position.set(px, 3.84, 0.34);
    lowerF.rotation.x = 0.68;
    g.add(lowerF);
    const lowerB = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.88, 6), steel);
    lowerB.position.set(px, 3.84, -0.34);
    lowerB.rotation.x = -0.68;
    g.add(lowerB);
    // Upper diamond arms (elbow -> bow collector)
    const upperF = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.88, 6), steel);
    upperF.position.set(px, 4.48, 0.34);
    upperF.rotation.x = -0.68;
    g.add(upperF);
    const upperB = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.88, 6), steel);
    upperB.position.set(px, 4.48, -0.34);
    upperB.rotation.x = 0.68;
    g.add(upperB);
  });
  const bow = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.055, 0.16), brass);
  bow.position.y = 4.82;
  g.add(bow);

  // Iconic central glowing brass headlamp + illuminated Bengali route board
  const hlRim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.18, 20), brass);
  hlRim.rotation.x = Math.PI / 2;
  hlRim.position.set(0, 1.24, 4.09);
  g.add(hlRim);
  const hlBulb = new THREE.Mesh(
    new THREE.CircleGeometry(0.2, 18),
    new THREE.MeshBasicMaterial({ color: '#F5F7F9' }),
  );
  hlBulb.position.set(0, 1.24, 4.19);
  g.add(hlBulb);

  const routeBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 0.34),
    stdMat('#FFFFFF', 0.35, 0.08, getTramRoute()),
  );
  routeBoard.position.set(0, 2.98, 4.13);
  g.add(routeBoard);

  // Front slatted iron cowcatcher fender + rear red marker lights
  for (let i = -3; i <= 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.42), steel);
    bar.position.set(i * 0.24, 0.26, 4.18);
    g.add(bar);
  }
  const fBar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.12, 0.12), brass);
  fBar.position.set(0, 0.34, 4.34);
  g.add(fBar);
  [-0.72, 0.72].forEach((tx) => {
    const marker = new THREE.Mesh(
      new THREE.CircleGeometry(0.08, 12),
      new THREE.MeshBasicMaterial({ color: '#D92424' }),
    );
    marker.rotation.y = Math.PI;
    marker.position.set(tx, 1.25, -4.11);
    g.add(marker);
  });

  const wheels = [
    addWheel(g, -0.78, 0.31, 2.65, 0.31, 0.16),
    addWheel(g, 0.78, 0.31, 2.65, 0.31, 0.16),
    addWheel(g, -0.78, 0.31, -2.65, 0.31, 0.16),
    addWheel(g, 0.78, 0.31, -2.65, 0.31, 0.16),
  ];

  return { group: g, wheels };
}

/**
 * Period 1980s Calcutta Public Bus (CSTC crimson-red & cream with proper recessed windows,
 * wheel arches, folding entry door, roof luggage rack, plate & Bengali destination board!)
 */
export function createVintageBus(texLib?: TextureLibrary): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  g.name = 'vintage_bus';
  addContactShadowPlane(g, 2.48, 6.75);

  const redPaint = new THREE.MeshPhysicalMaterial({
    color: '#C62428',
    roughness: 0.28,
    metalness: 0.14,
    clearcoat: 0.76,
  });
  const creamPaint = stdMat('#FAF0D2', 0.38, 0.05);
  const emeraldStripe = stdMat('#197A50', 0.42, 0.06);
  const chrome = stdMat('#E4E8EC', 0.16, 0.94);
  const darkMetal = stdMat('#25282C', 0.56, 0.58);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#1E3C4F',
    roughness: 0.08,
    metalness: 0.48,
    clearcoat: 0.92,
  });

  // Lower crimson body shell (exact width 2.12m)
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.12, 6.26), redPaint);
  lowerHull.position.set(0, 1.02, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  g.add(lowerHull);

  // Dark recessed window interior core
  const winCore = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.92, 6.08), stdMat('#2A343E', 0.85));
  winCore.position.set(0, 2.02, 0);
  g.add(winCore);

  // Cream window frieze & rounded roof cap (flush with body!)
  const waistStripe = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.12, 6.3), emeraldStripe);
  waistStripe.position.set(0, 1.56, 0);
  g.add(waistStripe);
  const header = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.28, 6.28), creamPaint);
  header.position.set(0, 2.6, 0);
  g.add(header);
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(1.07, 1.07, 6.26, 16, 1, false, 0, Math.PI),
    creamPaint,
  );
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.scale.set(1, 0.28, 1);
  roof.position.set(0, 2.74, 0);
  roof.castShadow = true;
  g.add(roof);

  // Recessed side window mullions + folding passenger entry door
  for (let z = -2.4; z <= 2.4; z += 1.2) {
    [-1.06, 1.06].forEach((sx) => {
      const sideSign = sx > 0 ? 1 : -1;
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.94), glass);
      win.position.set(sx, 2.04, z);
      g.add(win);
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.96, 0.22), creamPaint);
      pillar.position.set(sx + sideSign * 0.01, 2.04, z + 0.58);
      g.add(pillar);
    });
  }
  const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.88, 0.88), stdMat('#8F1B1F', 0.45));
  entryDoor.position.set(-1.07, 1.48, 2.05);
  g.add(entryDoor);

  // Rounded front windshields + wipers + Bengali destination board
  [-0.5, 0.5].forEach((wx) => {
    const ws = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.78, 0.08), glass);
    ws.position.set(wx, 2.06, 3.13);
    g.add(ws);
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.024, 0.03), darkMetal);
    wiper.position.set(wx, 1.76, 3.18);
    wiper.rotation.z = 0.25;
    g.add(wiper);
  });
  if (texLib) {
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.34),
      stdMat('#FFFFFF', 0.4, 0.05, texLib.busDestination),
    );
    board.position.set(0, 2.62, 3.16);
    g.add(board);
  }

  // Front slatted radiator grille, chrome bumpers, twin headlights & registration plate
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.52, 0.1), darkMetal);
  grille.position.set(0, 0.96, 3.15);
  g.add(grille);
  for (let y = -2; y <= 2; y++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 0.12), chrome);
    slat.position.set(0, 0.96 + y * 0.09, 3.16);
    g.add(slat);
  }
  const fBump = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.16, 0.16), chrome);
  fBump.position.set(0, 0.5, 3.2);
  g.add(fBump);
  const bPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.16),
    stdMat('#FFFFFF', 0.4, 0.05, getBusPlate()),
  );
  bPlate.position.set(0, 0.64, 3.19);
  g.add(bPlate);
  // Amber front turn indicator lights + wheel-arch flares + inner dark wheel-wells
  [-0.78, 0.78].forEach((hx) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 8, 16), chrome);
    rim.position.set(hx, 0.92, 3.16);
    g.add(rim);
    const hl = new THREE.Mesh(
      new THREE.CircleGeometry(0.13, 14),
      new THREE.MeshBasicMaterial({ color: '#FFF4C2' }),
    );
    hl.position.set(hx, 0.92, 3.165);
    g.add(hl);
    const ind = new THREE.Mesh(
      new THREE.CircleGeometry(0.055, 10),
      new THREE.MeshBasicMaterial({ color: '#FF9820' }),
    );
    ind.position.set(hx, 0.68, 3.165);
    g.add(ind);
    [-1.84, 1.92].forEach((wz) => {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.075, 8, 18, Math.PI), darkMetal);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(hx > 0 ? 1.07 : -1.07, 0.44, wz);
      g.add(arch);
      const well = new THREE.Mesh(new THREE.CircleGeometry(0.46, 14, 0, Math.PI), stdMat('#101112', 0.96, 0));
      well.rotation.y = hx > 0 ? Math.PI / 2 : -Math.PI / 2;
      well.position.set(hx > 0 ? 1.02 : -1.02, 0.44, wz);
      g.add(well);
    });
  });

  // Entry door bright yellow passenger handrail
  const grabRail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 6), stdMat('#F4C542', 0.3, 0.6));
  grabRail.position.set(-1.12, 1.38, 1.62);
  g.add(grabRail);

  // Open tubular steel rooftop luggage rack rails (replaces solid box brick!)
  const rackY = 3.04;
  [-0.82, 0.82].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 4.1, 6), darkMetal);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(rx, rackY + 0.14, -0.35);
    g.add(rail);
    [-2.1, -1.0, 0.1, 1.2].forEach((rz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6), darkMetal);
      post.position.set(rx, rackY + 0.05, rz);
      g.add(post);
    });
  });
  for (let rz = -2.3; rz <= 1.6; rz += 0.65) {
    const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.66, 6), darkMetal);
    slat.rotation.z = Math.PI / 2;
    slat.position.set(0, rackY + 0.06, rz);
    g.add(slat);
  }

  // Rear chrome bumper, license plate, mudflaps & red taillights
  const rBump = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 0.14), chrome);
  rBump.position.set(0, 0.5, -3.18);
  g.add(rBump);
  const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.16), stdMat('#FFFFFF', 0.4, 0.05, getBusPlate()));
  rPlate.rotation.y = Math.PI;
  rPlate.position.set(0, 0.72, -3.15);
  g.add(rPlate);
  [-0.76, 0.76].forEach((tx) => {
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.24, 0.08),
      new THREE.MeshBasicMaterial({ color: '#D92424' }),
    );
    tail.position.set(tx, 0.88, -3.14);
    g.add(tail);
    const mudflap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.04), stdMat('#18181A', 0.92));
    mudflap.position.set(tx > 0 ? 0.96 : -0.96, 0.26, -2.38);
    g.add(mudflap);
  });

  const wheels = [
    addWheel(g, -0.96, 0.44, 1.92, 0.44, 0.28),
    addWheel(g, 0.96, 0.44, 1.92, 0.44, 0.28),
    addWheel(g, -0.96, 0.44, -1.84, 0.44, 0.28),
    addWheel(g, 0.96, 0.44, -1.84, 0.44, 0.28),
  ];
  return { group: g, wheels };
}

/**
 * Vintage 1980s Rounded-Nose Kolkata Delivery Van (Vivid Turquoise & Warm Cream)
 */
export function createVintageVan(): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  g.name = 'vintage_van';
  addContactShadowPlane(g, 2.15, 4.65);

  const tealPaint = new THREE.MeshPhysicalMaterial({
    color: '#148D9A',
    roughness: 0.24,
    metalness: 0.18,
    clearcoat: 0.88,
  });
  const creamPaint = stdMat('#FAF0D2', 0.4, 0.05);
  const chrome = stdMat('#E4E8EC', 0.16, 0.94);
  const darkMetal = stdMat('#262A2E', 0.54, 0.62);
  const glass = new THREE.MeshPhysicalMaterial({ color: '#1F3F54', roughness: 0.08, metalness: 0.5 });

  const profile = new THREE.Shape();
  profile.moveTo(-2.1, 0.42);
  profile.lineTo(2.05, 0.42);
  profile.quadraticCurveTo(2.16, 0.95, 1.94, 1.24);
  profile.lineTo(1.52, 1.98);
  profile.quadraticCurveTo(1.25, 2.2, 0.65, 2.2);
  profile.lineTo(-1.82, 2.2);
  profile.quadraticCurveTo(-2.14, 2.15, -2.14, 1.72);
  profile.closePath();

  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.83, 0, 0);
  const shell = new THREE.Mesh(geo, tealPaint);
  shell.castShadow = true;
  g.add(shell);

  const band = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.58, 4.18), creamPaint);
  band.position.set(0, 1.68, -0.06);
  g.add(band);

  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 0.08), glass);
  ws.position.set(0, 1.64, 1.76);
  ws.rotation.x = -0.35;
  g.add(ws);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.28, 0.08), darkMetal);
  grille.position.set(0, 0.78, 2.1);
  g.add(grille);
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.14), chrome);
  bumper.position.set(0, 0.46, 2.16);
  g.add(bumper);
  [-0.64, 0.64].forEach((hx) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.02, 8, 16), chrome);
    rim.position.set(hx, 0.88, 2.1);
    g.add(rim);
    const hl = new THREE.Mesh(
      new THREE.CircleGeometry(0.125, 14),
      new THREE.MeshBasicMaterial({ color: '#FFF5CC' }),
    );
    hl.position.set(hx, 0.88, 2.105);
    g.add(hl);
  });

  const wheels = [
    addWheel(g, -0.84, 0.36, 1.28, 0.36, 0.22),
    addWheel(g, 0.84, 0.36, 1.28, 0.36, 0.22),
    addWheel(g, -0.84, 0.36, -1.25, 0.36, 0.22),
    addWheel(g, 0.84, 0.36, -1.25, 0.36, 0.22),
  ];
  return { group: g, wheels };
}

/**
 * Colorful Kolkata Cycle Rickshaw with tubular frame, mudguards, spoked wheels,
 * closed arched canopy hood with gold fringe, bell & full-body rider
 */
export function createCycleRickshaw(): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  g.name = 'cycle_rickshaw';
  addContactShadowPlane(g, 1.55, 2.45);

  const frameMat = stdMat('#156B8A', 0.36, 0.48);
  const canopyMat = stdMat('#D4262E', 0.64, 0.05);
  const trimMat = stdMat('#F8C83C', 0.26, 0.82);
  const seatMat = stdMat('#167A50', 0.58, 0.04);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 1.38), frameMat);
  deck.position.set(0, 0.56, -0.2);
  deck.castShadow = true;
  g.add(deck);

  // Decorative brass rear fender panels & mudguards
  [-0.58, 0.58].forEach((sx) => {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.92), stdMat('#B82228', 0.52));
    side.position.set(sx, 0.78, -0.34);
    g.add(side);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.036, 6, 16, Math.PI), frameMat);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(sx * 1.1, 0.42, -0.3);
    g.add(guard);
  });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.6), seatMat);
  seat.position.set(0, 0.74, -0.44);
  g.add(seat);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.58, 0.16), seatMat);
  backrest.position.set(0, 1.04, -0.74);
  g.add(backrest);

  // Closed arched folding hood canopy with decorative rear back-panel
  const hood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 1.18, 16, 1, false, 0, Math.PI),
    canopyMat,
  );
  hood.rotation.z = Math.PI / 2;
  hood.position.set(0, 1.24, -0.34);
  hood.castShadow = true;
  g.add(hood);
  const hoodBack = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 16, 0, Math.PI),
    canopyMat,
  );
  hoodBack.rotation.y = Math.PI;
  hoodBack.position.set(0, 1.24, -0.92);
  g.add(hoodBack);
  const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.026, 8, 18, Math.PI), trimMat);
  hoodRim.rotation.y = Math.PI / 2;
  hoodRim.position.set(0, 1.24, 0.25);
  g.add(hoodRim);

  // Diagonal tubular bicycle frame linking carriage to front fork & handlebars
  const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.85, 8), frameMat);
  topTube.rotation.x = Math.PI / 2 - 0.18;
  topTube.position.set(0, 0.72, 0.42);
  g.add(topTube);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.88, 8), frameMat);
  stem.position.set(0, 0.82, 0.85);
  stem.rotation.x = -0.2;
  g.add(stem);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.64, 8), trimMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.22, 0.78);
  g.add(bar);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), trimMat);
  bell.position.set(0.18, 1.25, 0.78);
  g.add(bell);

  // Front wheel fork blades, curved mudguard & vintage chrome dynamo headlamp
  [-0.06, 0.06].forEach((fx) => {
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.56, 6), frameMat);
    fork.position.set(fx, 0.62, 0.9);
    fork.rotation.x = -0.2;
    g.add(fork);
  });
  const fGuard = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.025, 6, 14, Math.PI), trimMat);
  fGuard.rotation.y = Math.PI / 2;
  fGuard.position.set(0, 0.36, 0.96);
  g.add(fGuard);
  const lampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.09, 10), stdMat('#DDE3E8', 0.2, 0.92));
  lampBody.rotation.x = Math.PI / 2;
  lampBody.position.set(0, 0.92, 0.94);
  g.add(lampBody);
  const lampLens = new THREE.Mesh(new THREE.CircleGeometry(0.048, 10), new THREE.MeshBasicMaterial({ color: '#F4F6F8' }));
  lampLens.position.set(0, 0.92, 0.99);
  g.add(lampLens);

  // Sculpted rider in shirt, gamcha & shorts with real face, hands, calves & chappals
  const skin = stdMat('#B87F56', 0.62);
  const shirt = stdMat('#FAF0DA', 0.84);
  const gamcha = stdMat('#C82828', 0.84);
  const shortMat = stdMat('#2B4E3C', 0.86);
  const hair = stdMat('#1B1410', 0.56);
  const chappal = stdMat('#4E2F1A', 0.72);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.46, 12), shirt);
  torso.scale.set(1.06, 1, 0.84);
  torso.position.set(0, 1.08, 0.46);
  torso.rotation.x = 0.22;
  g.add(torso);
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.18), gamcha);
  towel.position.set(-0.13, 1.2, 0.44);
  g.add(towel);
  buildDriverHead(g, skin, hair, 0, 1.44, 0.54, { headbandColor: '#C82828', moustache: true });

  [-0.18, 0.18].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.42, 8), skin);
    arm.position.set(ax, 1.18, 0.64);
    arm.rotation.x = -1.1;
    arm.rotation.z = ax > 0 ? 0.14 : -0.14;
    g.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), skin);
    hand.position.set(ax * 1.38, 1.22, 0.78);
    g.add(hand);
  });
  [-0.09, 0.09].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.044, 0.36, 8), shortMat);
    leg.position.set(lx, 0.74, 0.46 + (lx > 0 ? 0.06 : -0.06));
    leg.rotation.x = lx > 0 ? -0.32 : 0.24;
    g.add(leg);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.028, 0.28, 8), skin);
    calf.position.set(lx, 0.48, 0.48 + (lx > 0 ? 0.12 : -0.08));
    g.add(calf);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.035, 0.14), chappal);
    foot.position.set(lx, 0.33, 0.52 + (lx > 0 ? 0.12 : -0.08));
    g.add(foot);
  });

  const wheels = [
    addWheel(g, -0.64, 0.42, -0.3, 0.42, 0.075, true),
    addWheel(g, 0.64, 0.42, -0.3, 0.42, 0.075, true),
    addWheel(g, 0, 0.34, 0.96, 0.34, 0.07, true),
  ];

  return { group: g, wheels };
}

/**
 * Traditional Wooden Handcart (Thelagari) loaded with burlap sacks, slatted crate & mango baskets
 */
export function createHandcart(): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  g.name = 'handcart';
  addContactShadowPlane(g, 1.9, 2.75);

  const woodMat = stdMat('#9A6234', 0.84, 0.02);
  const darkWood = stdMat('#5A361C', 0.88, 0.02);
  const sackMat = stdMat('#CFA96E', 0.94, 0.01);

  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 2.38), woodMat);
  bed.position.y = 0.62;
  bed.castShadow = true;
  g.add(bed);
  // Wooden axle beam & slatted side cage
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.72, 8), darkWood);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0, 0.48, 0);
  g.add(axle);

  [-0.74, 0.74].forEach((x) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 2.34), darkWood);
    rail.position.set(x, 0.88, 0);
    g.add(rail);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 2.34), darkWood);
    midRail.position.set(x, 0.72, 0);
    g.add(midRail);
    [-0.95, -0.32, 0.32, 0.95].forEach((sz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.32, 0.065), darkWood);
      post.position.set(x, 0.76, sz);
      g.add(post);
    });
  });
  [-0.58, 0.58].forEach((x) => {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.18), darkWood);
    shaft.position.set(x, 0.6, 1.66);
    g.add(shaft);
  });
  const handleCross = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.24, 8), darkWood);
  handleCross.rotation.z = Math.PI / 2;
  handleCross.position.set(0, 0.62, 2.22);
  g.add(handleCross);

  // Stacked burlap sacks, green wooden produce crate & vibrant woven mango basket
  const sackGeo = new THREE.CapsuleGeometry(0.3, 0.44, 6, 10);
  const s1 = new THREE.Mesh(sackGeo, sackMat);
  s1.rotation.z = Math.PI / 2;
  s1.position.set(-0.14, 0.94, -0.45);
  s1.castShadow = true;
  g.add(s1);
  const s2 = s1.clone();
  s2.position.set(0.16, 0.94, 0.35);
  g.add(s2);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.36, 0.72), stdMat('#8E6234', 0.86));
  crate.position.set(0.28, 0.88, -0.78);
  g.add(crate);
  const cabbageMat = stdMat('#3B8E38', 0.68);
  [-0.16, 0.14].forEach((cx) => {
    const cab = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), cabbageMat);
    cab.position.set(0.28 + cx, 1.08, -0.78);
    g.add(cab);
  });
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.26, 0.28, 12), stdMat('#C69448', 0.9));
  basket.position.set(-0.18, 1.32, -0.1);
  g.add(basket);
  for (let i = 0; i < 6; i++) {
    const mango = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), stdMat(i % 2 === 0 ? '#F2B824' : '#E68A1E', 0.48));
    const a = (i / 6) * Math.PI * 2;
    mango.position.set(-0.18 + Math.cos(a) * 0.14, 1.46, -0.1 + Math.sin(a) * 0.14);
    g.add(mango);
  }

  const wheels = [
    addWheel(g, -0.84, 0.48, 0, 0.48, 0.1, true, true),
    addWheel(g, 0.84, 0.48, 0, 0.48, 0.1, true, true),
  ];
  return { group: g, wheels };
}

/**
 * Iconic 1980s–90s Kolkata Hand-Pulled Rickshaw (Tana Rickshaw)
 * Tall slender wooden spoked wheels, deep varnished carriage, closed canvas hood,
 * curved wooden pull-shafts, brass bell & full human puller in vest & lungi!
 */
export function createHandPulledRickshaw(): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const g = new THREE.Group();
  g.name = 'hand_pulled_rickshaw';
  addContactShadowPlane(g, 1.35, 2.7);

  const woodMat = stdMat('#8B4A24', 0.56, 0.08);
  const darkWood = stdMat('#4E2814', 0.68, 0.06);
  const canopyMat = stdMat('#1B6D8E', 0.68, 0.04);
  const cushionMat = stdMat('#D42832', 0.74, 0.02);
  const brass = stdMat('#F0BE3C', 0.2, 0.92);

  const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.82), woodMat);
  carriage.position.set(0, 0.66, -0.25);
  carriage.castShadow = true;
  g.add(carriage);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.56), cushionMat);
  cushion.position.set(0, 0.84, -0.34);
  g.add(cushion);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.58, 0.1), woodMat);
  back.position.set(0, 1.08, -0.62);
  back.rotation.x = -0.14;
  g.add(back);

  const hood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.96, 14, 1, false, 0, Math.PI),
    canopyMat,
  );
  hood.rotation.z = Math.PI / 2;
  hood.position.set(0, 1.24, -0.3);
  hood.castShadow = true;
  g.add(hood);
  const hoodBack = new THREE.Mesh(new THREE.CircleGeometry(0.56, 14, 0, Math.PI), canopyMat);
  hoodBack.rotation.y = Math.PI;
  hoodBack.position.set(0, 1.24, -0.78);
  g.add(hoodBack);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.022, 6, 16, Math.PI), brass);
  trim.rotation.y = Math.PI / 2;
  trim.position.set(0, 1.24, 0.18);
  g.add(trim);

  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 0.42), darkWood);
  foot.position.set(0, 0.44, 0.25);
  g.add(foot);

  [-0.36, 0.36].forEach((sx) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.66, -0.2),
      new THREE.Vector3(sx, 0.72, 0.55),
      new THREE.Vector3(sx, 0.96, 1.32),
    ]);
    const shaft = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.028, 6, false), darkWood);
    shaft.castShadow = true;
    g.add(shaft);
  });
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), brass);
  bell.position.set(0.36, 1.0, 1.15);
  g.add(bell);

  const skinMat = stdMat('#B87F56', 0.62);
  const vestMat = stdMat('#F7EFE0', 0.85);
  const lungiMat = stdMat('#1E6B62', 0.86);
  const hairMat = stdMat('#1B1410', 0.56);
  const gamchaMat = stdMat('#C82828', 0.84);
  const chappalMat = stdMat('#4E2F1A', 0.72);

  const pTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.46, 12), vestMat);
  pTorso.scale.set(1.06, 1, 0.84);
  pTorso.position.set(0, 1.06, 1.04);
  pTorso.rotation.x = 0.22;
  g.add(pTorso);
  const pGamcha = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.28, 0.16), gamchaMat);
  pGamcha.position.set(0.12, 1.18, 1.03);
  g.add(pGamcha);
  const pLower = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.165, 0.38, 12), lungiMat);
  pLower.position.set(0, 0.72, 0.98);
  g.add(pLower);
  buildDriverHead(g, skinMat, hairMat, 0, 1.42, 1.12, { headbandColor: '#B82828', moustache: true });

  [-0.24, 0.24].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.38, 8), skinMat);
    arm.position.set(ax, 1.04, 1.18);
    arm.rotation.x = -0.85;
    arm.rotation.z = ax > 0 ? 0.38 : -0.38;
    g.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), skinMat);
    hand.position.set(ax * 1.48, 0.94, 1.28);
    g.add(hand);
  });
  [-0.08, 0.08].forEach((lx, i) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.48, 8), skinMat);
    leg.position.set(lx, 0.34, 0.98 + (i === 0 ? 0.08 : -0.08));
    leg.rotation.x = i === 0 ? -0.32 : 0.28;
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.038, 0.15), chappalMat);
    foot.position.set(lx, 0.06, 1.0 + (i === 0 ? 0.15 : -0.14));
    g.add(foot);
  });

  const wheels = [
    addWheel(g, -0.56, 0.58, -0.22, 0.58, 0.06, true, true),
    addWheel(g, 0.56, 0.58, -0.22, 0.58, 0.06, true, true),
  ];

  return { group: g, wheels };
}

/**
 * Historically Authentic 1984 Blue & Cream Kolkata Metro Train Coach
 * Appears strictly inside the underground Esplanade Metro station entrance portal!
 */
export function createMetroCoach1984(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'kolkata_metro_1984';

  const bluePaint = new THREE.MeshPhysicalMaterial({
    color: '#195E98',
    roughness: 0.24,
    metalness: 0.25,
    clearcoat: 0.85,
  });
  const creamPaint = stdMat('#F7ECD0', 0.36, 0.08);
  const glass = stdMat('#FFE8AA', 0.2, 0.3);

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.55, 6.2), creamPaint);
  body.position.y = 1.65;
  g.add(body);
  const band = new THREE.Mesh(new THREE.BoxGeometry(2.66, 0.72, 6.26), bluePaint);
  band.position.y = 1.25;
  g.add(band);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 6.2, 16, 1, false, 0, Math.PI), stdMat('#9BA2A8', 0.42, 0.55));
  roof.rotation.z = Math.PI / 2;
  roof.rotation.y = Math.PI / 2;
  roof.scale.set(1, 0.35, 1);
  roof.position.y = 2.92;
  g.add(roof);

  const cabWin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.68, 0.08), glass);
  cabWin.position.set(0, 2.15, 3.12);
  g.add(cabWin);
  [-0.78, 0.78].forEach((hx) => {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.14, 12), new THREE.MeshBasicMaterial({ color: '#FFF6D0' }));
    hl.position.set(hx, 1.15, 3.14);
    g.add(hl);
  });

  return g;
}
