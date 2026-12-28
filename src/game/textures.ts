import * as THREE from 'three';

export interface TextureLibrary {
  road: THREE.CanvasTexture;
  roadCobbleLane: THREE.CanvasTexture;
  roadCobbleBump: THREE.CanvasTexture;
  roadTramAvenue: THREE.CanvasTexture;
  roadTramBump: THREE.CanvasTexture;
  roadMarketPaved: THREE.CanvasTexture;
  roadMarketBump: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  awningRed: THREE.CanvasTexture;
  awningGreen: THREE.CanvasTexture;
  awningBlue: THREE.CanvasTexture;
  awningMarigold: THREE.CanvasTexture;
  shutterGreen: THREE.CanvasTexture;
  shutterTeal: THREE.CanvasTexture;
  puddle: THREE.CanvasTexture;
  skyBackdrop: THREE.CanvasTexture;
  // Character & food textures
  eyeIrisBrown: THREE.CanvasTexture;
  hairStrand: THREE.CanvasTexture;
  hairStrandBump: THREE.CanvasTexture;
  fabricWeaveBump: THREE.CanvasTexture;
  fabricBappaShirt: THREE.CanvasTexture;
  fabricMiliKurta: THREE.CanvasTexture;
  fabricShortsTwill: THREE.CanvasTexture;
  newspaperCone: THREE.CanvasTexture;
  gamchaCheck: THREE.CanvasTexture;
  metroSign: THREE.CanvasTexture;
  busDestination: THREE.CanvasTexture;
  curbStripe: THREE.CanvasTexture;
  zebraStripe: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  facadeCache: Map<string, THREE.CanvasTexture>;
  signCache: Map<string, THREE.CanvasTexture>;
  streetSignCache: Map<string, THREE.CanvasTexture>;
  posterTextures: THREE.CanvasTexture[];
  dispose: () => void;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  wrap = false,
  isLinearData = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isLinearData ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Deterministic pseudo-random helper so surface cracks/manholes/patches tile cleanly */
function hash2(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Draws a detailed cast-iron Kolkata circular manhole cover onto both albedo and bump canvases */
function drawManhole(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
): void {
  // Outer recessed dark collar
  ctx.fillStyle = '#18191B';
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
  ctx.fill();

  bCtx.fillStyle = '#383838';
  bCtx.beginPath();
  bCtx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
  bCtx.fill();

  // Cast iron lid
  ctx.fillStyle = '#363230';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1D1A18';
  ctx.lineWidth = 3;
  ctx.stroke();

  bCtx.fillStyle = '#9C9C9C';
  bCtx.beginPath();
  bCtx.arc(cx, cy, radius - 2, 0, Math.PI * 2);
  bCtx.fill();

  // Concentric ribbed rings
  ctx.strokeStyle = '#4C4642';
  ctx.lineWidth = 2;
  bCtx.strokeStyle = '#E0E0E0';
  bCtx.lineWidth = 2.5;
  [0.72, 0.44].forEach((frac) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
    ctx.stroke();
    bCtx.beginPath();
    bCtx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
    bCtx.stroke();
  });

  // Waffle cross-hatch grip pattern
  ctx.strokeStyle = '#24201E';
  ctx.lineWidth = 2;
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (radius * 0.2), cy + Math.sin(ang) * (radius * 0.2));
    ctx.lineTo(cx + Math.cos(ang) * (radius * 0.88), cy + Math.sin(ang) * (radius * 0.88));
    ctx.stroke();
  }
}

/** Draws rectangular roadside cast-iron drainage grates along curbs */
function drawDrainGrate(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = '#121214';
  ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
  ctx.fillStyle = '#333030';
  ctx.fillRect(x, y, w, h);

  bCtx.fillStyle = '#262626';
  bCtx.fillRect(x - 3, y - 3, w + 6, h + 6);

  // Dark slatted openings
  const slats = 7;
  const gap = h / (slats + 1);
  for (let i = 1; i <= slats; i++) {
    ctx.fillStyle = '#0D0D0F';
    ctx.fillRect(x + 5, y + i * gap - 3, w - 10, 6);
    bCtx.fillStyle = '#A8A8A8';
    bCtx.fillRect(x + 2, y + i * gap - gap * 0.52, w - 4, 4);
  }
}

/** Adds subtle fine asphalt aggregate grain + occasional tar repair patches + hairline cracks */
function drawAsphaltMicroDetail(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  size: number,
  seedOffset: number,
  baseLuminance: number,
  count: number,
): void {
  // Subtle natural tire-track wear bands (darkened, slightly smoother paths — no lane dashes!)
  [size * 0.28, size * 0.72].forEach((tx) => {
    const grad = ctx.createLinearGradient(tx - 64, 0, tx + 64, 0);
    grad.addColorStop(0, 'rgba(12, 12, 14, 0)');
    grad.addColorStop(0.5, 'rgba(10, 10, 12, 0.24)');
    grad.addColorStop(1, 'rgba(12, 12, 14, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(tx - 64, 0, 128, size);
  });

  // Occasional authentic dark bitumen repair patches
  const patchDefs = [
    [size * 0.19, size * 0.22, 118, 76],
    [size * 0.64, size * 0.68, 134, 92],
  ];
  patchDefs.forEach(([px, py, pw, ph]) => {
    ctx.fillStyle = 'rgba(20, 20, 24, 0.42)';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = 'rgba(12, 12, 14, 0.65)';
    ctx.lineWidth = 3;
    ctx.strokeRect(px, py, pw, ph);
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(px, py, pw, ph);
  });

  // Crisp multi-scale mineral aggregate grain
  for (let i = 0; i < count; i++) {
    const r1 = hash2(i + seedOffset);
    const r2 = hash2(i * 1.73 + seedOffset + 91);
    const r3 = hash2(i * 2.17 + seedOffset + 19);
    const x = r1 * size;
    const y = r2 * size;
    const speck = Math.floor(baseLuminance - 20 + r3 * 44);
    const sz = r3 > 0.78 ? 3 : r3 > 0.35 ? 2 : 1.5;
    ctx.fillStyle = `rgba(${speck + 3}, ${speck + 1}, ${speck + 3}, ${0.38 + r3 * 0.28})`;
    ctx.fillRect(x, y, sz, sz);

    const bVal = Math.floor(110 + (r3 - 0.5) * 95);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(x, y, sz, sz);
  }

  // Subtle weathered hairline asphalt cracks (natural imperfection breaks repetition!)
  ctx.strokeStyle = 'rgba(12, 11, 13, 0.58)';
  ctx.lineWidth = 1.6;
  bCtx.strokeStyle = '#303030';
  bCtx.lineWidth = 2;
  for (let c = 0; c < 4; c++) {
    let cx = hash2(c * 13 + seedOffset) * size * 0.7 + size * 0.15;
    let cy = hash2(c * 29 + seedOffset) * size * 0.7;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    for (let s = 0; s < 7; s++) {
      cx += (hash2(c * 31 + s * 7 + seedOffset) - 0.5) * 32;
      cy += 18 + hash2(c * 17 + s * 11 + seedOffset) * 18;
      ctx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
    }
    ctx.stroke();
    bCtx.stroke();
  }
}

/** Crisp dark gutter shadow & warm stone shoulder separating road cleanly from sidewalks */
function drawCurbBoundaries(
  ctx: CanvasRenderingContext2D,
  bCtx: CanvasRenderingContext2D,
  size: number,
): void {
  const gutterW = 46;
  const lg = ctx.createLinearGradient(0, 0, gutterW, 0);
  lg.addColorStop(0, 'rgba(14, 10, 8, 0.78)');
  lg.addColorStop(0.55, 'rgba(64, 40, 26, 0.34)');
  lg.addColorStop(1, 'rgba(64, 40, 26, 0)');
  ctx.fillStyle = lg;
  ctx.fillRect(0, 0, gutterW, size);

  const rg = ctx.createLinearGradient(size, 0, size - gutterW, 0);
  rg.addColorStop(0, 'rgba(14, 10, 8, 0.78)');
  rg.addColorStop(0.55, 'rgba(64, 40, 26, 0.34)');
  rg.addColorStop(1, 'rgba(64, 40, 26, 0)');
  ctx.fillStyle = rg;
  ctx.fillRect(size - gutterW, 0, gutterW, size);

  // Clean stone curb edge guide strip (crisp road-to-pavement boundary without yellow tint)
  ctx.fillStyle = '#C8C5BE';
  ctx.fillRect(0, 0, 12, size);
  ctx.fillRect(size - 12, 0, 12, size);
  ctx.fillStyle = 'rgba(28, 26, 24, 0.62)';
  ctx.fillRect(12, 0, 4, size);
  ctx.fillRect(size - 16, 0, 4, size);

  bCtx.fillStyle = '#DCDCDC';
  bCtx.fillRect(0, 0, 12, size);
  bCtx.fillRect(size - 12, 0, 12, size);
}

/**
 * High-resolution 1024x1024 Kolkata road surface textures + matching bump maps:
 * - 'cobble_lane': dark worn granite flagstones & rich mortar joints for Dacres Lane & Zakaria St
 * - 'tram_avenue': crisp deep charcoal tarmac + granite sett bed between steel tram rails
 * - 'market_paved': crisp urban asphalt with brick shoulders, manholes & drainage covers
 */
function createCobbleLaneTexture(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = S;
  bc.height = S;
  const bCtx = bc.getContext('2d')!;

  // Deep dark recessed mortar bed for high flagstone relief
  ctx.fillStyle = '#1B1614';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#242424';
  bCtx.fillRect(0, 0, S, S);

  const rowH = 32;
  const colW = 64;
  for (let row = 0; row < S / rowH; row++) {
    const y = row * rowH;
    const shift = (row % 2) * (colW * 0.5);
    for (let x = -colW; x < S + colW; x += colW) {
      const seed = row * 37 + x * 0.13;
      const h = hash2(seed);
      const warm = h > 0.36;
      // Rich dark charcoal-granite tones so bright Bengali foods & vehicles POP!
      const v = 52 + Math.floor(h * 34);
      ctx.fillStyle = warm
        ? `rgb(${v + 16}, ${v + 8}, ${v})`
        : `rgb(${v + 2}, ${v + 4}, ${v + 9})`;
      ctx.fillRect(x + shift + 3, y + 3, colW - 6, rowH - 6);

      // Highlighted stone top bevel
      ctx.fillStyle = 'rgba(255, 240, 215, 0.08)';
      ctx.fillRect(x + shift + 3, y + 3, colW - 6, 4);

      const bv = Math.floor(155 + h * 70);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x + shift + 3, y + 3, colW - 6, rowH - 6);
    }
  }

  drawAsphaltMicroDetail(ctx, bCtx, S, 11, 56, 9000);
  drawManhole(ctx, bCtx, S * 0.5, S * 0.34, 42);
  drawDrainGrate(ctx, bCtx, 28, S * 0.62, 52, 132);
  drawDrainGrate(ctx, bCtx, S - 80, S * 0.16, 52, 132);
  drawCurbBoundaries(ctx, bCtx, S);

  const map = finalizeTexture(c, maxAniso, true, false);
  map.repeat.set(1, 2);
  const bump = finalizeTexture(bc, maxAniso, true, true);
  bump.repeat.set(1, 2);
  return { map, bump };
}

function createMarketPavedTexture(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = S;
  bc.height = S;
  const bCtx = bc.getContext('2d')!;

  // Rich crisp dark urban charcoal asphalt (strong separation against warm sidewalks & sweets!)
  ctx.fillStyle = '#252428';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#828282';
  bCtx.fillRect(0, 0, S, S);

  drawAsphaltMicroDetail(ctx, bCtx, S, 43, 46, 15000);

  // Subtle decorative brick shoulders flanking sidewalk gutters
  ctx.fillStyle = '#6D3B2A';
  ctx.fillRect(14, 0, 34, S);
  ctx.fillRect(S - 48, 0, 34, S);
  ctx.fillStyle = 'rgba(20, 14, 10, 0.55)';
  for (let y = 0; y < S; y += 32) {
    ctx.fillRect(14, y, 34, 3);
    ctx.fillRect(S - 48, y, 34, 3);
  }

  // Crisp subtle center dashed street marking (clean road readability for wider boulevards!)
  ctx.fillStyle = 'rgba(232, 210, 160, 0.5)';
  for (let y = 32; y < S; y += 160) {
    ctx.fillRect(S * 0.5 - 5, y, 10, 74);
  }

  drawManhole(ctx, bCtx, S * 0.32, S * 0.44, 42);
  drawDrainGrate(ctx, bCtx, 28, S * 0.2, 48, 128);
  drawDrainGrate(ctx, bCtx, S - 76, S * 0.72, 48, 128);
  drawCurbBoundaries(ctx, bCtx, S);

  const map = finalizeTexture(c, maxAniso, true, false);
  map.repeat.set(1, 2);
  const bump = finalizeTexture(bc, maxAniso, true, true);
  bump.repeat.set(1, 2);
  return { map, bump };
}

function createRoadTexture(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = S;
  bc.height = S;
  const bCtx = bc.getContext('2d')!;

  // Rich crisp dark tarmac for authentic Kolkata tram avenues
  ctx.fillStyle = '#232226';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, S, S);

  drawAsphaltMicroDetail(ctx, bCtx, S, 77, 44, 15000);

  // Sharp warm granite stone setts strictly between the steel tram tracks
  const settTop = 372;
  const settBot = 652;
  ctx.fillStyle = '#191614';
  ctx.fillRect(settTop, 0, settBot - settTop, S);
  bCtx.fillStyle = '#2C2C2C';
  bCtx.fillRect(settTop, 0, settBot - settTop, S);

  for (let row = 0; row < S / 24; row++) {
    const y = row * 24;
    const shift = (row % 2) * 18;
    for (let x = settTop + 4; x < settBot - 6; x += 36) {
      const h = hash2(row * 53 + x);
      const v = 70 + Math.floor(h * 30);
      ctx.fillStyle = `rgb(${v + 12}, ${v + 5}, ${v - 4})`;
      const w = Math.min(32, settBot - 4 - (x + shift * 0.4));
      if (w > 4) {
        ctx.fillRect(x + shift * 0.4, y + 2, w, 20);
        const bv = Math.floor(148 + h * 72);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(x + shift * 0.4, y + 2, w, 20);
      }
    }
  }

  // Crisp recessed tram rail channels aligned seamlessly beneath 3D steel rails!
  [416, 608].forEach((rx) => {
    ctx.fillStyle = '#0E0D0F';
    ctx.fillRect(rx - 14, 0, 28, S);
    ctx.fillStyle = '#6D737A';
    ctx.fillRect(rx - 6, 0, 12, S);
    ctx.fillStyle = '#E8EEF4';
    ctx.fillRect(rx - 2, 0, 4, S);
    bCtx.fillStyle = '#1A1A1A';
    bCtx.fillRect(rx - 14, 0, 28, S);
  });

  drawManhole(ctx, bCtx, S * 0.19, S * 0.62, 38);
  drawManhole(ctx, bCtx, S * 0.81, S * 0.25, 38);
  drawDrainGrate(ctx, bCtx, 28, S * 0.36, 48, 128);
  drawDrainGrate(ctx, bCtx, S - 76, S * 0.78, 48, 128);
  drawCurbBoundaries(ctx, bCtx, S);

  const map = finalizeTexture(c, maxAniso, true, false);
  map.repeat.set(1, 2);
  const bump = finalizeTexture(bc, maxAniso, true, true);
  bump.repeat.set(1, 2);
  return { map, bump };
}

function createSidewalkTexture(maxAniso: number): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = S;
  bc.height = S;
  const bCtx = bc.getContext('2d')!;

  // Distinct warm terracotta-sandstone Kolkata pavement contrasting cleanly against dark asphalt
  ctx.fillStyle = '#4B2B1B';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, S, S);

  const tile = 64;
  for (let y = 0; y < S; y += tile) {
    for (let x = 0; x < S; x += tile) {
      const h = hash2(y * 19 + x * 7 + 5);
      const tint = (h - 0.5) * 28;
      ctx.fillStyle = `rgb(${182 + tint}, ${142 + tint * 0.72}, ${116 + tint * 0.58})`;
      ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
      ctx.fillStyle = 'rgba(248, 246, 242, 0.14)';
      ctx.fillRect(x + 3, y + 3, tile - 6, 5);
      const bv = Math.floor(175 + h * 50);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
    }
  }

  for (let i = 0; i < 3600; i++) {
    const rx = hash2(i * 3.1 + 17) * S;
    const ry = hash2(i * 4.7 + 91) * S;
    ctx.fillStyle = `rgba(60, 32, 18, ${0.08 + hash2(i) * 0.12})`;
    ctx.fillRect(rx, ry, 2, 2);
  }

  const map = finalizeTexture(c, maxAniso, true, false);
  map.repeat.set(1, 4);
  const bump = finalizeTexture(bc, maxAniso, true, true);
  bump.repeat.set(1, 4);
  return { map, bump };
}

function createContactShadowTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(20, 12, 8, 0.72)');
  grad.addColorStop(0.55, 'rgba(20, 12, 8, 0.34)');
  grad.addColorStop(1, 'rgba(20, 12, 8, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTexture(c, maxAniso, false);
}

function createAwningTexture(base: string, stripe: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const stripes = 8;
  const w = c.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? base : stripe;
    ctx.fillRect(i * w, 0, w, c.height);
  }
  // Scalloped hem accent
  ctx.fillStyle = base;
  ctx.fillRect(0, 114, 256, 14);
  ctx.fillStyle = 'rgba(255, 240, 200, 0.14)';
  ctx.fillRect(0, 0, 256, 48);
  const fade = ctx.createLinearGradient(0, 48, 0, 128);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(28,14,8,0.28)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 48, 256, 80);
  return finalizeTexture(c, maxAniso, false);
}

function createShutterTexture(primary: string, dark: string, light: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 128, 256);

  // Outer carved wooden frame
  ctx.strokeStyle = dark;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 246);
  // Center vertical mullion
  ctx.fillStyle = dark;
  ctx.fillRect(60, 0, 8, 256);

  // Louvered khorkhori slats
  for (let y = 18; y < 238; y += 11) {
    ctx.fillStyle = light;
    ctx.fillRect(14, y, 42, 5);
    ctx.fillRect(72, y, 42, 5);
    ctx.fillStyle = dark;
    ctx.fillRect(14, y + 5, 42, 4);
    ctx.fillRect(72, y + 5, 42, 4);
  }
  return finalizeTexture(c, maxAniso, false);
}

function createPuddleTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  const grad = ctx.createRadialGradient(128, 64, 12, 128, 64, 108);
  grad.addColorStop(0, 'rgba(92, 152, 190, 0.85)');
  grad.addColorStop(0.55, 'rgba(54, 98, 130, 0.68)');
  grad.addColorStop(0.85, 'rgba(38, 42, 48, 0.25)');
  grad.addColorStop(1, 'rgba(38, 42, 48, 0)');
  ctx.save();
  ctx.scale(1, 0.56);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 114, 112, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 240, 200, 0.48)';
  ctx.beginPath();
  ctx.ellipse(106, 52, 34, 9, -0.15, 0, Math.PI * 2);
  ctx.fill();
  return finalizeTexture(c, maxAniso, false);
}

export function createSkyBackdropForColors(
  skyTop: string,
  skyHorizon: string,
  maxAniso: number,
  isEvening = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, skyTop);
  grad.addColorStop(0.45, isEvening ? '#6B7898' : '#7EB1DC');
  grad.addColorStop(0.76, skyHorizon);
  grad.addColorStop(1, isEvening ? '#B8B2BC' : '#E7EDF2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Soft daylight-balanced sun disc (no harsh orange/yellow glare halo)
  const sun = ctx.createRadialGradient(690, isEvening ? 288 : 246, 12, 690, isEvening ? 288 : 246, 210);
  sun.addColorStop(0, isEvening ? 'rgba(252, 244, 234, 0.85)' : 'rgba(255, 254, 250, 0.92)');
  sun.addColorStop(0.24, isEvening ? 'rgba(232, 218, 206, 0.42)' : 'rgba(242, 245, 248, 0.46)');
  sun.addColorStop(0.6, 'rgba(235, 240, 246, 0.14)');
  sun.addColorStop(1, 'rgba(235, 240, 246, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 1024, 512);

  // Crisp neutral-white monsoon clouds
  for (let i = 0; i < 9; i++) {
    const cx = 80 + i * 115;
    const cy = 122 + (i % 3) * 34;
    ctx.fillStyle = isEvening ? 'rgba(226, 224, 232, 0.34)' : 'rgba(250, 251, 252, 0.56)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 85 + (i % 2) * 25, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isEvening ? 'rgba(176, 178, 194, 0.24)' : 'rgba(210, 222, 234, 0.26)';
    ctx.beginPath();
    ctx.ellipse(cx + 12, cy + 10, 72, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, maxAniso, false);
}

function createSkyBackdrop(maxAniso: number): THREE.CanvasTexture {
  return createSkyBackdropForColors('#4A89C4', '#DCE7F0', maxAniso, false);
}

/** Realistic human brown eye iris texture with dark limbal ring, radial fibers & glossy catchlights */
function createEyeIrisTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Soft warm sclera background
  ctx.fillStyle = '#F7F1EB';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle top eyelid ambient shadow
  const topShadow = ctx.createLinearGradient(0, 0, 0, 95);
  topShadow.addColorStop(0, 'rgba(130, 108, 95, 0.35)');
  topShadow.addColorStop(1, 'rgba(130, 108, 95, 0)');
  ctx.fillStyle = topShadow;
  ctx.fillRect(0, 0, 256, 95);

  // Warm dark brown iris with limbal ring
  const irisGrad = ctx.createRadialGradient(128, 128, 12, 128, 128, 62);
  irisGrad.addColorStop(0, '#140B07');
  irisGrad.addColorStop(0.45, '#3E2112');
  irisGrad.addColorStop(0.76, '#6E3F22');
  irisGrad.addColorStop(0.92, '#2B160C');
  irisGrad.addColorStop(1, '#1A0D07');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(128, 128, 62, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris striations for expressive life
  ctx.strokeStyle = 'rgba(148, 95, 52, 0.32)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 24, 128 + Math.sin(a) * 24);
    ctx.lineTo(128 + Math.cos(a) * 54, 128 + Math.sin(a) * 54);
    ctx.stroke();
  }

  // Deep pupil
  ctx.fillStyle = '#0B0604';
  ctx.beginPath();
  ctx.arc(128, 128, 28, 0, Math.PI * 2);
  ctx.fill();

  // Dual animated-film style specular catchlights
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(108, 108, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 248, 232, 0.78)';
  ctx.beginPath();
  ctx.arc(148, 146, 5.5, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, maxAniso, false);
}

/** Anisotropic espresso hair-strand albedo texture with soft warm sheen band */
function createHairStrandTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Rich natural dark-espresso base with gentle root-to-crown warmth
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
  baseGrad.addColorStop(0, '#302018');
  baseGrad.addColorStop(0.32, '#2B1C14');
  baseGrad.addColorStop(0.58, '#231610');
  baseGrad.addColorStop(1, '#1D120D');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle horizontal animated-film specular sheen band across mid-crown
  const sheen = ctx.createLinearGradient(0, 48, 0, 148);
  sheen.addColorStop(0, 'rgba(130, 86, 58, 0)');
  sheen.addColorStop(0.45, 'rgba(148, 98, 66, 0.24)');
  sheen.addColorStop(0.55, 'rgba(182, 128, 90, 0.3)');
  sheen.addColorStop(1, 'rgba(130, 86, 58, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 48, 512, 100);

  // Dense individual vertical hair strands flowing hairline -> crown
  for (let i = 0; i < 420; i++) {
    const x = (i / 420) * 512 + (hash2(i * 1.37) - 0.5) * 2.2;
    const tone = hash2(i * 3.17);
    if (tone > 0.72) {
      ctx.strokeStyle = `rgba(98, 64, 44, ${0.22 + (tone - 0.72) * 0.65})`;
    } else if (tone < 0.28) {
      ctx.strokeStyle = `rgba(18, 10, 7, ${0.32 + (0.28 - tone) * 0.6})`;
    } else {
      ctx.strokeStyle = 'rgba(48, 31, 22, 0.24)';
    }
    ctx.lineWidth = 0.8 + hash2(i * 5.1) * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const wave = (hash2(i * 2.3) - 0.5) * 8;
    ctx.bezierCurveTo(x + wave, 85, x - wave * 0.6, 175, x, 256);
    ctx.stroke();
  }

  // Soft root-edge depth near bottom border without creating hard black bands
  const rimGrad = ctx.createLinearGradient(0, 218, 0, 256);
  rimGrad.addColorStop(0, 'rgba(20, 12, 9, 0)');
  rimGrad.addColorStop(1, 'rgba(20, 12, 9, 0.28)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 218, 512, 38);

  return finalizeTexture(c, maxAniso, true, false);
}

/** Linear bump map pairing fine vertical hair strand ridges with the hair albedo */
function createHairStrandBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 240; i++) {
    const x = (i / 240) * 256;
    const v = Math.round(92 + hash2(i * 4.71) * 130);
    ctx.strokeStyle = `rgb(${v},${v},${v})`;
    ctx.lineWidth = 0.9 + hash2(i * 2.13) * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const wave = (hash2(i * 3.11) - 0.5) * 4;
    ctx.quadraticCurveTo(x + wave, 128, x, 256);
    ctx.stroke();
  }
  return finalizeTexture(c, maxAniso, true, true);
}

/** Linear fine cotton handloom weave bump map shared across 1990s clothing */
function createFabricWeaveBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7C7C7C';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 256; i += 4) {
    const warp = Math.round(138 + (hash2(i * 1.9) - 0.5) * 28);
    ctx.fillStyle = `rgb(${warp},${warp},${warp})`;
    ctx.fillRect(i, 0, 2, 256);

    const weft = Math.round(112 + (hash2(i * 2.7) - 0.5) * 26);
    ctx.fillStyle = `rgb(${weft},${weft},${weft})`;
    ctx.fillRect(0, i, 256, 1.5);
  }
  // Subtle micro-slub weave variation for authentic handloom cotton feel
  for (let n = 0; n < 320; n++) {
    const x = hash2(n * 7.3) * 256;
    const y = hash2(n * 11.1) * 256;
    ctx.fillStyle = n % 2 === 0 ? 'rgba(215,215,215,0.18)' : 'rgba(60,60,60,0.18)';
    ctx.fillRect(x, y, 8 + hash2(n * 3.2) * 10, 1.5);
  }
  return finalizeTexture(c, maxAniso, true, true);
}

/** Bappa's authentic 1990s Bengali handloom cotton plaid check shirt texture (512×512) */
function createBappaShirtTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Rich vintage peacock teal-blue base
  ctx.fillStyle = '#1B7B8F';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical handloom drape shading
  for (let x = 0; x < 512; x += 64) {
    const drape = ctx.createLinearGradient(x, 0, x + 64, 0);
    drape.addColorStop(0, 'rgba(0, 0, 0, 0.08)');
    drape.addColorStop(0.5, 'rgba(255, 255, 255, 0.05)');
    drape.addColorStop(1, 'rgba(0, 0, 0, 0.08)');
    ctx.fillStyle = drape;
    ctx.fillRect(x, 0, 64, 512);
  }

  // Fine cotton warp/weft crosshatch
  for (let i = 0; i < 512; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? 'rgba(255, 255, 255, 0.06)' : 'rgba(10, 42, 52, 0.06)';
    ctx.fillRect(i, 0, 1, 512);
    ctx.fillRect(0, i, 512, 1);
  }

  // Classic 90s Kolkata plaid: cream, warm mustard, and crisp thin crimson accent stripes
  for (let p = 0; p < 512; p += 128) {
    // Broad cream band
    ctx.fillStyle = 'rgba(248, 232, 192, 0.42)';
    ctx.fillRect(p, 0, 12, 512);
    ctx.fillRect(0, p, 512, 12);
    ctx.fillStyle = 'rgba(248, 232, 192, 0.22)';
    ctx.fillRect(p + 18, 0, 4, 512);
    ctx.fillRect(0, p + 18, 512, 4);

    // Warm mustard stripe
    ctx.fillStyle = 'rgba(236, 168, 40, 0.56)';
    ctx.fillRect(p + 58, 0, 8, 512);
    ctx.fillRect(0, p + 58, 512, 8);

    // Delicate deep terracotta-crimson pinstripe
    ctx.fillStyle = 'rgba(182, 52, 42, 0.45)';
    ctx.fillRect(p + 96, 0, 3, 512);
    ctx.fillRect(0, p + 96, 512, 3);
  }

  return finalizeTexture(c, maxAniso, true);
}

/** Mili's vibrant marigold-saffron & Bengali crimson handloom cotton kurta texture (512×512) */
function createMiliKurtaTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Joyful warm marigold-saffron base
  ctx.fillStyle = '#EE9E1C';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical pleated fold highlights & shadows
  for (let x = 0; x < 512; x += 64) {
    const fold = ctx.createLinearGradient(x, 0, x + 64, 0);
    fold.addColorStop(0, 'rgba(128, 46, 12, 0.1)');
    fold.addColorStop(0.5, 'rgba(255, 244, 200, 0.08)');
    fold.addColorStop(1, 'rgba(128, 46, 12, 0.1)');
    ctx.fillStyle = fold;
    ctx.fillRect(x, 0, 64, 512);
  }

  // Fine handloom cotton weave grain
  for (let i = 0; i < 512; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? 'rgba(130, 50, 15, 0.06)' : 'rgba(255, 245, 210, 0.045)';
    ctx.fillRect(i, 0, 1, 512);
    ctx.fillRect(0, i, 512, 1);
  }

  // Traditional Bengali floral-diamond *buti* block print motif
  for (let y = 40; y < 408; y += 64) {
    for (let x = 32; x < 496; x += 64) {
      const ox = ((Math.floor(y / 64)) % 2) * 32;
      const cx = (x + ox) % 512;
      // Outer delicate gold halo petal
      ctx.fillStyle = 'rgba(255, 232, 164, 0.42)';
      ctx.beginPath();
      ctx.arc(cx, y, 13, 0, Math.PI * 2);
      ctx.fill();

      // Crimson lotus-diamond petals
      ctx.fillStyle = '#B82028';
      ctx.beginPath();
      ctx.moveTo(cx, y - 14);
      ctx.lineTo(cx + 12, y);
      ctx.lineTo(cx, y + 14);
      ctx.lineTo(cx - 12, y);
      ctx.closePath();
      ctx.fill();

      // Cream center bead
      ctx.fillStyle = '#FFF2CF';
      ctx.beginPath();
      ctx.arc(cx, y, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Tiny diagonal side accent dots
      ctx.fillStyle = '#9E1B24';
      [[-10, -10], [10, -10], [-10, 10], [10, 10]].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.arc(cx + dx, y + dy, 1.8, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  // Ornate woven deep crimson & gold *par* hem border with stitched zig-zag embroidery
  ctx.fillStyle = '#981822';
  ctx.fillRect(0, 424, 512, 88);

  // Upper & lower gold zari border stripes
  ctx.fillStyle = '#F7DF9C';
  ctx.fillRect(0, 430, 512, 7);
  ctx.fillRect(0, 492, 512, 7);

  // Delicate stitched gold zig-zag triangle embroidery across center of hem band
  ctx.strokeStyle = '#F6D16C';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let x = 0; x <= 512; x += 32) {
    ctx.moveTo(x, 476);
    ctx.lineTo(x + 16, 448);
    ctx.lineTo(x + 32, 476);
  }
  ctx.stroke();

  // Cream dot accents inside embroidered peaks
  ctx.fillStyle = '#FFF2CF';
  for (let x = 16; x < 512; x += 32) {
    ctx.beginPath();
    ctx.arc(x, 470, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, maxAniso, false);
}

/** Authentic woven olive-khaki cotton twill texture for Bappa's 90s shorts (256×256) */
function createShortsTwillTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2F4A39';
  ctx.fillRect(0, 0, 256, 256);

  // Soft woven cotton twill diagonal ridges
  for (let i = -256; i < 512; i += 6) {
    ctx.strokeStyle = i % 12 === 0 ? 'rgba(255, 250, 232, 0.065)' : 'rgba(12, 24, 18, 0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }
  // Subtle fabric crease shadow variation
  const shade = ctx.createLinearGradient(0, 0, 256, 0);
  shade.addColorStop(0, 'rgba(0,0,0,0.08)');
  shade.addColorStop(0.5, 'rgba(255,255,255,0.04)');
  shade.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 256);

  // Faint contrast khaki double-stitch seam line along horizontal edge
  ctx.strokeStyle = 'rgba(218, 198, 148, 0.25)';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 236);
  ctx.lineTo(256, 236);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 244);
  ctx.lineTo(256, 244);
  ctx.stroke();
  ctx.setLineDash([]);

  return finalizeTexture(c, maxAniso, true);
}

/** Vintage red-and-white checkered Bengali gamcha towel texture */
function createGamchaTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#C42B27';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 16) {
    ctx.fillStyle = 'rgba(248, 238, 214, 0.72)';
    ctx.fillRect(i, 0, 4, 128);
    ctx.fillRect(0, i, 128, 4);
  }
  return finalizeTexture(c, maxAniso, true);
}

/** Vintage Bengali newspaper cone texture for Jhalmuri thonga */
function createNewspaperConeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#E8DCC0';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#2E2924';
  ctx.font = 'bold 20px "Tiro Bangla", Georgia, serif';
  ctx.fillText('কলকাতা বার্তা', 24, 34);
  ctx.fillStyle = 'rgba(46, 41, 36, 0.55)';
  for (let y = 50; y < 240; y += 12) {
    ctx.fillRect(18, y, 96, 4);
    ctx.fillRect(132, y, 102, 4);
  }
  return finalizeTexture(c, maxAniso, false);
}

/** Authentic 1984 Kolkata Metro Railway enamel sign */
function createMetroSignTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#154B7A';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#F7E7C4';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);
  // Classic vintage metro double-arrow emblem
  ctx.fillStyle = '#F4C542';
  ctx.beginPath();
  ctx.arc(76, 80, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#154B7A';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', 76, 82);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFF3D4';
  ctx.font = 'bold 48px "Tiro Bangla", Georgia, serif';
  ctx.fillText('মেট্রো রেল · এসপ্ল্যানেড', 132, 62);
  ctx.fillStyle = '#F4C542';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('KOLKATA METRO · EST. 1984', 134, 114);
  return finalizeTexture(c, maxAniso, false);
}

/** Vintage 1980s Calcutta public bus Bengali destination board */
function createBusDestinationTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1A1E22';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#E8B84B';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 250, 58);
  ctx.fillStyle = '#FFF0B8';
  ctx.font = 'bold 26px "Tiro Bangla", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('এসপ্ল্যানেড · হাওড়া', 128, 34);
  return finalizeTexture(c, maxAniso, false);
}

function createCurbStripeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const blocks = 8;
  const bw = 512 / blocks;
  for (let i = 0; i < blocks; i++) {
    const isLight = i % 2 === 0;
    ctx.fillStyle = isLight ? '#E6DAC0' : '#262423';
    ctx.fillRect(i * bw, 0, bw, 64);
    // Subtle weathering & mortar vertical joint
    ctx.fillStyle = 'rgba(20, 14, 10, 0.35)';
    ctx.fillRect(i * bw, 0, 3, 64);
    // Bottom curb splash darkening near road gutter
    const g = ctx.createLinearGradient(0, 36, 0, 64);
    g.addColorStop(0, 'rgba(18, 12, 8, 0)');
    g.addColorStop(1, 'rgba(18, 12, 8, 0.48)');
    ctx.fillStyle = g;
    ctx.fillRect(i * bw, 36, bw, 28);
    // Crisp top bevel edge highlight
    ctx.fillStyle = isLight ? 'rgba(255, 250, 232, 0.35)' : 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(i * bw + 3, 0, bw - 3, 6);
  }
  const tex = finalizeTexture(c, maxAniso, true, false);
  tex.repeat.set(1.5, 1);
  return tex;
}

function createZebraStripeTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 256);
  const bars = 7;
  const step = 512 / bars;
  for (let i = 0; i < bars; i++) {
    ctx.fillStyle = 'rgba(238, 228, 200, 0.82)';
    ctx.fillRect(i * step + 10, 18, step - 20, 220);
    // Subtle tire wear scuffs across paint
    for (let s = 0; s < 12; s++) {
      ctx.fillStyle = 'rgba(38, 34, 30, 0.24)';
      ctx.fillRect(i * step + 10 + hash2(i * 19 + s) * (step - 28), 20 + hash2(i * 7 + s * 3) * 190, 8, 24);
    }
  }
  return finalizeTexture(c, maxAniso, false, false);
}

function createPlasterBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = hash2(i * 2.13) * 256;
    const y = hash2(i * 3.71) * 256;
    const sz = 4 + hash2(i * 5.1) * 18;
    const v = Math.round(92 + hash2(i * 7.3) * 76);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, sz, sz * 0.7);
  }
  return finalizeTexture(c, maxAniso, true, true);
}

export function createStreetPlateTexture(
  lib: TextureLibrary,
  bnTitle: string,
  enSub: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const key = `${bnTitle}|${enSub}`;
  const existing = lib.streetSignCache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 144;
  const ctx = c.getContext('2d')!;
  // Iconic Kolkata blue-and-white enamel heritage street plaque
  ctx.fillStyle = '#124678';
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = '#F7F1E2';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 128);
  ctx.fillStyle = '#FFF8E8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px "Tiro Bangla", Georgia, serif';
  ctx.fillText(bnTitle, 256, 56);
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFE6A0';
  ctx.fillText(enSub.toUpperCase(), 256, 108);

  const tex = finalizeTexture(c, maxAniso, false);
  lib.streetSignCache.set(key, tex);
  return tex;
}

function createPosterTextures(maxAniso: number): THREE.CanvasTexture[] {
  const defs = [
    { bg: '#B82C22', fg: '#FFE9A8', title: 'উত্তম কুমার', sub: 'নায়ক · স্টার থিয়েটার', motif: 'reel' },
    { bg: '#16586B', fg: '#FFD96E', title: 'সত্যজিৎ রায়', sub: 'পথের পাঁচালী · ম্যাটিনি', motif: 'eye' },
    { bg: '#C46818', fg: '#FFF4C8', title: 'দার্জিলিং চা', sub: 'গরম মাটির ভাঁড়ে', motif: 'cup' },
    { bg: '#1E663E', fg: '#FCE39A', title: 'ফুটবল লিগ', sub: 'ইস্টবেঙ্গল বনাম মোহনবাগান', motif: 'ball' },
    { bg: '#7D2246', fg: '#FFE3B0', title: 'দুর্গোৎসব', sub: 'বাগবাজার সার্বজনীন', motif: 'lotus' },
  ] as const;
  return defs.map((d) => {
    const c = document.createElement('canvas');
    c.width = 192;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = d.bg;
    ctx.fillRect(0, 0, 192, 256);
    ctx.strokeStyle = d.fg;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 172, 236);
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 156, 220);

    // Distinct vintage hand-painted graphic emblem per poster
    ctx.fillStyle = d.fg;
    if (d.motif === 'reel') {
      ctx.beginPath();
      ctx.arc(96, 126, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = d.bg;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(96 + Math.cos(a) * 24, 126 + Math.sin(a) * 24, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(96, 126, 7, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.motif === 'eye') {
      ctx.beginPath();
      ctx.ellipse(96, 126, 52, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = d.bg;
      ctx.beginPath();
      ctx.arc(96, 126, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = d.fg;
      ctx.beginPath();
      ctx.arc(90, 120, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (d.motif === 'cup') {
      ctx.fillRect(64, 108, 64, 52);
      ctx.beginPath();
      ctx.arc(96, 160, 32, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = d.fg;
      ctx.lineWidth = 4;
      [82, 96, 110].forEach((sx) => {
        ctx.beginPath();
        ctx.moveTo(sx, 96);
        ctx.quadraticCurveTo(sx - 6, 82, sx + 4, 70);
        ctx.stroke();
      });
    } else if (d.motif === 'ball') {
      ctx.beginPath();
      ctx.arc(96, 126, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = d.bg;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(96, 126, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = d.bg;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const px = 96 + Math.cos(a) * 16;
        const py = 126 + Math.sin(a) * 16;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(96 + i * 16, 130 + Math.abs(i) * 8, 12, 34, i * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = d.fg;
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px "Tiro Bangla", Georgia, serif';
    ctx.fillText(d.title, 96, 48);
    ctx.font = '16px "Tiro Bangla", Georgia, serif';
    ctx.fillText(d.sub, 96, 214);
    return finalizeTexture(c, maxAniso, false);
  });
}

export function createFacadeTexture(
  lib: TextureLibrary,
  baseHex: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const existing = lib.facadeCache.get(baseHex);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle heritage lime-plaster aging with neutral daylight variation
  for (let i = 0; i < 72; i++) {
    const x = hash2(i * 4.1 + baseHex.charCodeAt(1)) * 512;
    const y = hash2(i * 7.3 + baseHex.charCodeAt(2)) * 512;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(32, 28, 26, 0.055)' : 'rgba(248, 247, 244, 0.08)';
    ctx.fillRect(x, y, 22 + hash2(i * 2.7) * 72, 16 + hash2(i * 3.9) * 48);
  }

  // Faint old Bengal brick peeking softly in tiny weathered patches near lower wall
  for (let p = 0; p < 3; p++) {
    const bx = 48 + hash2(p * 11 + baseHex.charCodeAt(3)) * 340;
    const by = 320 + hash2(p * 17 + baseHex.charCodeAt(1)) * 90;
    ctx.fillStyle = 'rgba(138, 62, 38, 0.24)';
    ctx.fillRect(bx, by, 44, 24);
    ctx.fillStyle = 'rgba(62, 28, 16, 0.18)';
    ctx.fillRect(bx, by + 8, 44, 2);
    ctx.fillRect(bx, by + 16, 44, 2);
  }

  // Gentle cornice shading bands & vertical pilaster edge framing
  [12, 178, 342].forEach((ly) => {
    const g = ctx.createLinearGradient(0, ly, 0, ly + 44);
    g.addColorStop(0, 'rgba(32, 26, 22, 0.24)');
    g.addColorStop(1, 'rgba(32, 26, 22, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, ly, 512, 44);
  });
  ctx.fillStyle = 'rgba(248, 246, 242, 0.14)';
  ctx.fillRect(0, 0, 18, 512);
  ctx.fillRect(494, 0, 18, 512);

  // Lower warm terracotta plinth dado with dark moisture base trim
  ctx.fillStyle = 'rgba(110, 38, 24, 0.34)';
  ctx.fillRect(0, 424, 512, 88);
  ctx.fillStyle = 'rgba(34, 18, 12, 0.38)';
  ctx.fillRect(0, 494, 512, 18);

  const tex = finalizeTexture(c, maxAniso, false);
  lib.facadeCache.set(baseHex, tex);
  return tex;
}

export function createShopSignTexture(
  lib: TextureLibrary,
  title: string,
  subtitle: string,
  bg: string,
  fg: string,
  border: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const key = `${title}|${bg}`;
  const existing = lib.signCache.get(key);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 476, 124);

  [[22, 22], [490, 22], [22, 138], [490, 138]].forEach(([cx, cy]) => {
    ctx.fillStyle = border;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 54px "Tiro Bangla", Georgia, serif';
  ctx.fillText(title, 256, 66);

  ctx.font = '600 24px "Tiro Bangla", Georgia, serif';
  ctx.fillStyle = border;
  ctx.fillText(subtitle, 256, 118);

  const tex = finalizeTexture(c, maxAniso, false);
  lib.signCache.set(key, tex);
  return tex;
}

export function createTextureLibrary(maxAniso: number): TextureLibrary {
  const tramSet = createRoadTexture(maxAniso);
  const cobbleSet = createCobbleLaneTexture(maxAniso);
  const marketSet = createMarketPavedTexture(maxAniso);
  const sidewalkSet = createSidewalkTexture(maxAniso);
  const roadTramAvenue = tramSet.map;
  const roadTramBump = tramSet.bump;
  const roadCobbleLane = cobbleSet.map;
  const roadCobbleBump = cobbleSet.bump;
  const roadMarketPaved = marketSet.map;
  const roadMarketBump = marketSet.bump;
  const road = roadTramAvenue;
  const sidewalk = sidewalkSet.map;
  const sidewalkBump = sidewalkSet.bump;
  const contactShadow = createContactShadowTexture(maxAniso);
  const awningRed = createAwningTexture('#C62B2B', '#FFF2CF', maxAniso);
  const awningGreen = createAwningTexture('#1C7850', '#F8E8C0', maxAniso);
  const awningBlue = createAwningTexture('#1E6B94', '#F7E7C4', maxAniso);
  const awningMarigold = createAwningTexture('#EB961C', '#FFF5D6', maxAniso);
  const shutterGreen = createShutterTexture('#1E7850', '#12462F', '#2E9868', maxAniso);
  const shutterTeal = createShutterTexture('#1D7884', '#10444C', '#2F9AA8', maxAniso);
  const puddle = createPuddleTexture(maxAniso);
  const skyBackdrop = createSkyBackdrop(maxAniso);
  const eyeIrisBrown = createEyeIrisTexture(maxAniso);
  const hairStrand = createHairStrandTexture(maxAniso);
  const hairStrandBump = createHairStrandBumpTexture(maxAniso);
  const fabricWeaveBump = createFabricWeaveBumpTexture(maxAniso);
  const fabricBappaShirt = createBappaShirtTexture(maxAniso);
  const fabricMiliKurta = createMiliKurtaTexture(maxAniso);
  const fabricShortsTwill = createShortsTwillTexture(maxAniso);
  const newspaperCone = createNewspaperConeTexture(maxAniso);
  const gamchaCheck = createGamchaTexture(maxAniso);
  const metroSign = createMetroSignTexture(maxAniso);
  const busDestination = createBusDestinationTexture(maxAniso);
  const curbStripe = createCurbStripeTexture(maxAniso);
  const zebraStripe = createZebraStripeTexture(maxAniso);
  const plasterBump = createPlasterBumpTexture(maxAniso);
  const posterTextures = createPosterTextures(maxAniso);
  const facadeCache = new Map<string, THREE.CanvasTexture>();
  const signCache = new Map<string, THREE.CanvasTexture>();
  const streetSignCache = new Map<string, THREE.CanvasTexture>();

  return {
    road,
    roadCobbleLane,
    roadCobbleBump,
    roadTramAvenue,
    roadTramBump,
    roadMarketPaved,
    roadMarketBump,
    sidewalk,
    sidewalkBump,
    contactShadow,
    awningRed,
    awningGreen,
    awningBlue,
    awningMarigold,
    shutterGreen,
    shutterTeal,
    puddle,
    skyBackdrop,
    eyeIrisBrown,
    hairStrand,
    hairStrandBump,
    fabricWeaveBump,
    fabricBappaShirt,
    fabricMiliKurta,
    fabricShortsTwill,
    newspaperCone,
    gamchaCheck,
    metroSign,
    busDestination,
    curbStripe,
    zebraStripe,
    plasterBump,
    facadeCache,
    signCache,
    streetSignCache,
    posterTextures,
    dispose: () => {
      [
        roadTramAvenue, roadTramBump, roadCobbleLane, roadCobbleBump,
        roadMarketPaved, roadMarketBump, sidewalk, sidewalkBump, contactShadow,
        awningRed, awningGreen, awningBlue, awningMarigold, shutterGreen, shutterTeal,
        puddle, skyBackdrop, eyeIrisBrown, hairStrand, hairStrandBump, fabricWeaveBump,
        fabricBappaShirt, fabricMiliKurta, fabricShortsTwill, newspaperCone, gamchaCheck,
        metroSign, busDestination, curbStripe, zebraStripe, plasterBump,
      ].forEach((t) => t.dispose());
      posterTextures.forEach((t) => t.dispose());
      facadeCache.forEach((t) => t.dispose());
      signCache.forEach((t) => t.dispose());
      streetSignCache.forEach((t) => t.dispose());
    },
  };
}
