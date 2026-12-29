import { BossChaseState } from './types';

export const BOSS_CHASE_TARGET_DISTANCE = 1000;

export const BOSS_PROFILE = {
  name: 'Boro Kaku',
  bengaliName: 'বড় কাকু',
  title: 'Grand Kachuri Boss',
  catchLine: 'Bolo! Who ordered ten kachuris and ran off without paying?!',
  victoryLine: 'Ouff! My knees! Take the kachuri today — I surrender!',
} as const;

export interface BossWaveConfig {
  index: number;
  minDistance: number;
  label: string;
  speedScale: number;
  gapScale: number;
  chaseDrift: number; // base passive pressure per second
  clearBonus: number;
  bossLine: string;
}

export const BOSS_WAVES: readonly BossWaveConfig[] = [
  {
    index: 1,
    minDistance: 0,
    label: 'Spice Alley Sprint',
    speedScale: 1.0,
    gapScale: 1.02,
    chaseDrift: -2.0,
    clearBonus: 0,
    bossLine: 'Ei! Stop right there with my hot kachuris!',
  },
  {
    index: 2,
    minDistance: 240,
    label: 'Taxi & Barrier Rush',
    speedScale: 1.08,
    gapScale: 0.94,
    chaseDrift: -2.7,
    clearBonus: 250,
    bossLine: 'Calling all yellow taxis — block that lane!',
  },
  {
    index: 3,
    minDistance: 520,
    label: 'Bazaar Blockade',
    speedScale: 1.15,
    gapScale: 0.88,
    chaseDrift: -3.3,
    clearBonus: 350,
    bossLine: 'Uff, so fast! Wait till my khunti catches you!',
  },
  {
    index: 4,
    minDistance: 780,
    label: 'Final Escape Dash',
    speedScale: 1.21,
    gapScale: 0.84,
    chaseDrift: -3.9,
    clearBonus: 500,
    bossLine: 'Last turn! Nobody outruns Boro Kaku!',
  },
];

export const BOSS_NARROW_ESCAPE_LINES: readonly string[] = [
  'Hey! Watch the cart, you rascal!',
  'Whoa! Too slick for my ladle!',
  'Almost had your collar!',
  'Oye! Come back and pay!',
];

export const BOSS_STUMBLE_LINES: readonly string[] = [
  'Aha! Got closer now!',
  'Mind those slippers — I am coming!',
  'One more trip and you wash dishes!',
];

/** Returns the active escalating chase wave for the current Boss Chase distance */
export function getBossWaveForDistance(distance: number): BossWaveConfig {
  let active = BOSS_WAVES[0];
  for (let i = 1; i < BOSS_WAVES.length; i++) {
    if (distance >= BOSS_WAVES[i].minDistance) active = BOSS_WAVES[i];
  }
  return active;
}

/** Computes humorous escape achievements earned in a Boss Chase run */
export function evaluateBossEscapeAchievements(params: {
  distance: number;
  victory: boolean;
  narrowEscapes: number;
  waveReached: number;
  stumbles: number;
}): string[] {
  const out: string[] = [];
  if (params.victory) out.push('Boro Kaku Outrun!');
  if (params.victory && params.stumbles === 0) out.push('Untouchable Sprinter');
  if (params.narrowEscapes >= 5) out.push('Slippery Legend (5+ Escapes)');
  else if (params.narrowEscapes >= 3) out.push('Quick Reflexes (3+ Escapes)');
  if (params.waveReached >= 3 && !params.victory) out.push('Bazaar Survivor');
  if (params.distance >= 500 && !params.victory) out.push('Halfway Escapee');
  return out;
}

/** Builds a lightweight immutable HUD snapshot for Boss Chase mode */
export function buildBossChaseHudState(params: {
  distance: number;
  chaseDistance: number;
  wave: BossWaveConfig;
  escapesCount: number;
  narrowEscapes: number;
  victory: boolean;
  line: string;
  achievements: string[];
}): BossChaseState {
  const progressPct = Math.max(
    0,
    Math.min(100, (params.distance / BOSS_CHASE_TARGET_DISTANCE) * 100),
  );
  // Pursuit intensity blends proximity (how close boss is) with escalating wave pressure
  const proximity = Math.max(0, Math.min(1, 1 - (params.chaseDistance - 14) / 76));
  const waveHeat = (params.wave.index - 1) * 0.14;
  const intensityPct = Math.round(Math.max(15, Math.min(100, (proximity * 0.8 + waveHeat) * 100)));

  return {
    bossName: BOSS_PROFILE.name,
    bossBengaliName: BOSS_PROFILE.bengaliName,
    bossTitle: BOSS_PROFILE.title,
    targetDistance: BOSS_CHASE_TARGET_DISTANCE,
    progressPct,
    intensityPct,
    waveIndex: params.wave.index,
    waveLabel: params.wave.label,
    escapesCount: params.escapesCount,
    narrowEscapes: params.narrowEscapes,
    victory: params.victory,
    line: params.line,
    achievements: params.achievements,
  };
}
