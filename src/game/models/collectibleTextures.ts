import * as THREE from 'three';

export interface CollectibleTextureSet {
  coinFaceMap: THREE.CanvasTexture;
  coinBumpMap: THREE.CanvasTexture;
  doubleBadgeMap: THREE.CanvasTexture;
  chhenaBumpMap: THREE.CanvasTexture;
  friedCrustBumpMap: THREE.CanvasTexture;
  bananaLeafMap: THREE.CanvasTexture;
  terracottaMap: THREE.CanvasTexture;
  sweetsBoxLidMap: THREE.CanvasTexture;
  contrastHaloMap: THREE.CanvasTexture;
  dispose: () => void;
}

let cachedSet: CollectibleTextureSet | null = null;

function finalizeTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isLinear = false,
  wrap = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isLinear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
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

function hash2(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Crisp 512x512 minted Kolkata gold coin albedo + raised relief bump map */
function buildCoinTextures(anisotropy: number): {
  coinFaceMap: THREE.CanvasTexture;
  coinBumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  // Base satin gold radial gradient with darker rim contrast for yellow-taxi separation
  const bg = ctx.createRadialGradient(cx - 55, cy - 60, 20, cx, cy, size * 0.5);
  bg.addColorStop(0, '#FFF1A6');
  bg.addColorStop(0.32, '#F5C438');
  bg.addColorStop(0.74, '#D99616');
  bg.addColorStop(0.92, '#995E08');
  bg.addColorStop(1, '#5A3405');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle concentric lathe brushing lines
  for (let r = 36; r < 245; r += 3) {
    const shade = (hash2(r * 1.7) - 0.5) * 0.08;
    ctx.strokeStyle = shade > 0 ? `rgba(255,248,210,${shade})` : `rgba(80,46,4,${-shade})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Deep engraved outer groove + raised milled rim
  ctx.strokeStyle = '#6E3F07';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  bctx.strokeStyle = '#383838';
  bctx.lineWidth = 22;
  bctx.beginPath();
  bctx.arc(cx, cy, 232, 0, Math.PI * 2);
  bctx.stroke();

  ctx.strokeStyle = '#FFE894';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 214, 0, Math.PI * 2);
  ctx.stroke();

  bctx.strokeStyle = '#EAEAEA';
  bctx.lineWidth = 14;
  bctx.beginPath();
  bctx.arc(cx, cy, 214, 0, Math.PI * 2);
  bctx.stroke();

  // Beaded heritage coin border
  const beads = 28;
  for (let i = 0; i < beads; i++) {
    const a = (i / beads) * Math.PI * 2;
    const bx = cx + Math.cos(a) * 190;
    const by = cy + Math.sin(a) * 190;
    ctx.fillStyle = '#FFE58A';
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7A4908';
    ctx.lineWidth = 2;
    ctx.stroke();

    bctx.fillStyle = '#F2F2F2';
    bctx.beginPath();
    bctx.arc(bx, by, 7.5, 0, Math.PI * 2);
    bctx.fill();
  }

  // Inner recessed dark-bronze medallion ring for razor-sharp center emblem readability
  const innerGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 162);
  innerGrad.addColorStop(0, '#C98512');
  innerGrad.addColorStop(0.75, '#B06E0C');
  innerGrad.addColorStop(1, '#7D4706');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 158, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FFE896';
  ctx.lineWidth = 6;
  ctx.stroke();

  bctx.fillStyle = '#626262';
  bctx.beginPath();
  bctx.arc(cx, cy, 158, 0, Math.PI * 2);
  bctx.fill();
  bctx.strokeStyle = '#ECECEC';
  bctx.lineWidth = 8;
  bctx.stroke();

  // Ornate 8-point starburst / lotus crest in bright polished gold
  const rays = 8;
  ctx.save();
  ctx.translate(cx, cy);
  bctx.save();
  bctx.translate(cx, cy);

  ctx.beginPath();
  bctx.beginPath();
  for (let i = 0; i < rays * 2; i++) {
    const a = (i / (rays * 2)) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? 126 : 56;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad;
    if (i === 0) {
      ctx.moveTo(x, y);
      bctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
      bctx.lineTo(x, y);
    }
  }
  ctx.closePath();
  bctx.closePath();

  const starGrad = ctx.createLinearGradient(-90, -100, 90, 100);
  starGrad.addColorStop(0, '#FFF8CC');
  starGrad.addColorStop(0.45, '#FFD34D');
  starGrad.addColorStop(1, '#D48C14');
  ctx.fillStyle = starGrad;
  ctx.fill();
  ctx.strokeStyle = '#6E3E05';
  ctx.lineWidth = 5;
  ctx.stroke();

  bctx.fillStyle = '#FFFFFF';
  bctx.fill();

  // Central coin boss
  ctx.fillStyle = '#FFF4B8';
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7A4606';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#804A08';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('₹', 0, 2);

  bctx.fillStyle = '#202020';
  bctx.font = 'bold 42px Georgia, serif';
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.fillText('₹', 0, 2);

  ctx.restore();
  bctx.restore();

  return {
    coinFaceMap: finalizeTex(c, anisotropy, false, false),
    coinBumpMap: finalizeTex(bc, anisotropy, true, false),
  };
}

/** Crisp 512x512 crimson-and-gold 2× Score Multiplier medallion face */
function buildDoubleBadgeTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Deep royal crimson enamel base for instant pop against yellow taxis & sunlit road
  const bg = ctx.createRadialGradient(cx, cy - 40, 20, cx, cy, size * 0.5);
  bg.addColorStop(0, '#E3362F');
  bg.addColorStop(0.68, '#A6171C');
  bg.addColorStop(1, '#5E0C10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle gold starburst rays behind "2×"
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 16; i++) {
    ctx.rotate(Math.PI / 8);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 112, 0.14)' : 'rgba(0,0,0,0)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-22, -220);
    ctx.lineTo(22, -220);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Concentric crisp gold & cream border rings
  ctx.strokeStyle = '#FFD75E';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(cx, cy, 222, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#FFF6D6';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, 196, 0, Math.PI * 2);
  ctx.stroke();

  // High-contrast bold "2×" badge
  ctx.font = '900 228px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#3B080A';
  ctx.strokeText('2×', cx, cy + 12);
  const txtGrad = ctx.createLinearGradient(0, cy - 110, 0, cy + 110);
  txtGrad.addColorStop(0, '#FFFBE0');
  txtGrad.addColorStop(0.5, '#FFD95A');
  txtGrad.addColorStop(1, '#E69F1A');
  ctx.fillStyle = txtGrad;
  ctx.fillText('2×', cx, cy + 12);

  return finalizeTex(c, anisotropy, false, false);
}

/** Soft spongy chhena cottage cheese texture for Rosogolla & Sandesh */
function buildChhenaBumpTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9C9C9C';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = hash2(i * 1.13) * size;
    const y = hash2(i * 2.71 + 19) * size;
    const r = 1.6 + hash2(i * 3.17) * 4.4;
    const v = Math.floor(82 + hash2(i * 4.31) * 110);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, anisotropy, true, true);
}

/** Crispy golden blistered crust bump map for Kachuri, Phuchka, Telebhaja, Fish Fry & Cutlet */
function buildFriedCrustBumpTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 820; i++) {
    const x = hash2(i * 1.91 + 7) * size;
    const y = hash2(i * 2.39 + 41) * size;
    const r = 1.4 + hash2(i * 5.03) * 6.5;
    const bright = hash2(i * 3.77) > 0.35;
    const v = bright ? Math.floor(155 + hash2(i) * 90) : Math.floor(35 + hash2(i * 6.1) * 55);
    ctx.fillStyle = `rgba(${v},${v},${v},0.65)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTex(c, anisotropy, true, true);
}

/** Rich veined emerald Kolkata banana leaf plate texture */
function buildBananaLeafTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.56);
  g.addColorStop(0, '#4F9E3C');
  g.addColorStop(0.65, '#347A29');
  g.addColorStop(1, '#1E4C17');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Parallel diagonal lateral leaf veins
  ctx.strokeStyle = 'rgba(130, 204, 96, 0.38)';
  ctx.lineWidth = 2;
  for (let y = -40; y < size + 40; y += 12) {
    ctx.beginPath();
    ctx.moveTo(0, y + 18);
    ctx.lineTo(size / 2, y);
    ctx.lineTo(size, y + 18);
    ctx.stroke();
  }

  // Lighter central midrib
  ctx.strokeStyle = '#7DC456';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.stroke();

  return finalizeTex(c, anisotropy, false, false);
}

/** Porous lathe-turned terracotta bhaanr clay texture */
function buildTerracottaTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, '#D46E42');
  g.addColorStop(0.55, '#BD522A');
  g.addColorStop(1, '#8C3518');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal wheel-thrown rings
  for (let y = 0; y < size; y += 6) {
    const alpha = 0.08 + hash2(y * 1.3) * 0.1;
    ctx.fillStyle = hash2(y * 2.1) > 0.5 ? `rgba(255,210,180,${alpha})` : `rgba(55,18,6,${alpha})`;
    ctx.fillRect(0, y, size, 2.5);
  }
  // Fine mineral specks
  for (let i = 0; i < 420; i++) {
    const x = hash2(i * 1.5) * size;
    const y = hash2(i * 2.9 + 5) * size;
    ctx.fillStyle = hash2(i * 3.7) > 0.5 ? 'rgba(60,20,10,0.28)' : 'rgba(245,190,150,0.22)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeTex(c, anisotropy, false, true);
}

/** Festive crimson & gold Kolkata mishtir baksho lid pattern */
function buildSweetsBoxLidTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const g = ctx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, size * 0.65);
  g.addColorStop(0, '#D42E34');
  g.addColorStop(1, '#8A161C');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#FAD25E';
  ctx.lineWidth = 14;
  ctx.strokeRect(22, 22, size - 44, size - 44);
  ctx.lineWidth = 5;
  ctx.strokeRect(42, 42, size - 84, size - 84);

  // Subtle gold lotus corner accents
  const corners = [
    [64, 64],
    [size - 64, 64],
    [64, size - 64],
    [size - 64, size - 64],
  ];
  ctx.fillStyle = '#FAD25E';
  corners.forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6B0F14';
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  // Subtle inner gold filigree diamonds
  ctx.strokeStyle = 'rgba(250, 210, 94, 0.25)';
  ctx.lineWidth = 2;
  for (let x = 90; x < size - 80; x += 48) {
    for (let y = 90; y < size - 80; y += 48) {
      ctx.beginPath();
      ctx.moveTo(x, y - 10);
      ctx.lineTo(x + 10, y);
      ctx.lineTo(x, y + 10);
      ctx.lineTo(x - 10, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  return finalizeTex(c, anisotropy, false, false);
}

/** Crisp dark-backed radial disc texture so collectibles pop cleanly without harsh bloom */
function buildContrastHaloTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);
  // Subtle dark rim halo underneath bright ring for crisp figure-ground contrast on bright asphalt/taxis
  const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 62);
  g.addColorStop(0, 'rgba(18, 12, 8, 0.44)');
  g.addColorStop(0.62, 'rgba(18, 12, 8, 0.34)');
  g.addColorStop(0.74, 'rgba(255, 255, 255, 0.85)');
  g.addColorStop(0.84, 'rgba(255, 255, 255, 0.32)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  return finalizeTex(c, anisotropy, false, false);
}

export function getCollectibleTextures(anisotropy = 4): CollectibleTextureSet {
  if (cachedSet) return cachedSet;
  const { coinFaceMap, coinBumpMap } = buildCoinTextures(anisotropy);
  const doubleBadgeMap = buildDoubleBadgeTexture(anisotropy);
  const chhenaBumpMap = buildChhenaBumpTexture(anisotropy);
  const friedCrustBumpMap = buildFriedCrustBumpTexture(anisotropy);
  const bananaLeafMap = buildBananaLeafTexture(anisotropy);
  const terracottaMap = buildTerracottaTexture(anisotropy);
  const sweetsBoxLidMap = buildSweetsBoxLidTexture(anisotropy);
  const contrastHaloMap = buildContrastHaloTexture(anisotropy);

  const set: CollectibleTextureSet = {
    coinFaceMap,
    coinBumpMap,
    doubleBadgeMap,
    chhenaBumpMap,
    friedCrustBumpMap,
    bananaLeafMap,
    terracottaMap,
    sweetsBoxLidMap,
    contrastHaloMap,
    dispose: () => {
      coinFaceMap.dispose();
      coinBumpMap.dispose();
      doubleBadgeMap.dispose();
      chhenaBumpMap.dispose();
      friedCrustBumpMap.dispose();
      bananaLeafMap.dispose();
      terracottaMap.dispose();
      sweetsBoxLidMap.dispose();
      contrastHaloMap.dispose();
      cachedSet = null;
    },
  };
  cachedSet = set;
  return set;
}
