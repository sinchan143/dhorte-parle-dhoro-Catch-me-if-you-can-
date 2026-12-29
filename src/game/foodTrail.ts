import {
  FOOD_LIST,
  FoodId,
  FoodTrailChallenge,
  FoodTrailProgressState,
  POWERUPS,
  PowerUpId,
} from './types';

const FOOD_BY_ID = Object.fromEntries(FOOD_LIST.map((f) => [f.id, f])) as Record<
  FoodId,
  (typeof FOOD_LIST)[number]
>;

/**
 * Curated progressively harder Kolkata Food Trail challenges.
 * Each challenge asks players to gather 3 distinct iconic dishes on the street.
 */
export const FOOD_TRAIL_CHALLENGES: readonly FoodTrailChallenge[] = [
  {
    index: 1,
    title: 'Sweet Lane Classic',
    bengaliTitle: 'মিষ্টি পাড়ার ট্রেইল',
    targetFoods: ['phuchka', 'rosogolla', 'sandesh'],
    bonusPoints: 400,
    rewardPowerUp: 'shield',
    speedScale: 0.94,
    gapScale: 1.12,
  },
  {
    index: 2,
    title: 'Office Hour Tiffin',
    bengaliTitle: 'অফিস পাড়ার টিফিন',
    targetFoods: ['kachuri', 'jhalmuri', 'ghugni'],
    bonusPoints: 550,
    rewardPowerUp: 'magnet',
    speedScale: 0.98,
    gapScale: 1.06,
  },
  {
    index: 3,
    title: 'Dacres Evening Bite',
    bengaliTitle: 'সন্ধ্যার আড্ডা প্লেট',
    targetFoods: ['telebhaja', 'kathi_roll', 'mishti_doi'],
    bonusPoints: 700,
    rewardPowerUp: 'double',
    speedScale: 1.02,
    gapScale: 1.0,
  },
  {
    index: 4,
    title: 'Babu Bazaar Feast',
    bengaliTitle: 'বাবু বাজারের ভোজ',
    targetFoods: ['fish_fry', 'phuchka', 'kabiraji_cutlet'],
    bonusPoints: 850,
    rewardPowerUp: 'speed',
    speedScale: 1.06,
    gapScale: 0.96,
  },
  {
    index: 5,
    title: 'Heritage Mishti Box',
    bengaliTitle: 'ঐতিহ্যবাহী মিষ্টির হাঁড়ি',
    targetFoods: ['rosogolla', 'mishti_doi', 'sweets_box'],
    bonusPoints: 1000,
    rewardPowerUp: 'protect',
    speedScale: 1.1,
    gapScale: 0.93,
  },
  {
    index: 6,
    title: 'Grand Kolkata Platter',
    bengaliTitle: 'গ্র্যান্ড কলকাতা থালি',
    targetFoods: ['kabiraji_cutlet', 'kathi_roll', 'sweets_box'],
    bonusPoints: 1200,
    rewardPowerUp: 'double',
    speedScale: 1.14,
    gapScale: 0.9,
  },
];

const EXTRA_POWERUPS: readonly PowerUpId[] = ['shield', 'magnet', 'double', 'speed', 'protect'];

const EXTRA_TITLES: readonly { title: string; bengaliTitle: string }[] = [
  { title: 'Tram Route Feast', bengaliTitle: 'ট্রাম লাইনের ভোজ' },
  { title: 'Shyambazar Special', bengaliTitle: 'শ্যামবাজার স্পেশাল' },
  { title: 'Chowringhee Rush', bengaliTitle: 'চৌরঙ্গী রাশ' },
  { title: 'Para Master Trail', bengaliTitle: 'পাড়ার সেরা ট্রেইল' },
];

/** Returns the curated or endlessly escalating Food Trail challenge for any 1-based stage */
export function getFoodTrailChallenge(stageIndex: number): FoodTrailChallenge {
  const safeStage = Math.max(1, Math.floor(stageIndex));
  if (safeStage <= FOOD_TRAIL_CHALLENGES.length) {
    return FOOD_TRAIL_CHALLENGES[safeStage - 1];
  }

  // Deterministic endless escalation past Stage 6 with 3 distinct Kolkata foods
  const offset = safeStage - FOOD_TRAIL_CHALLENGES.length - 1;
  const allIds = FOOD_LIST.map((f) => f.id);
  const aIdx = (offset * 5 + 1) % allIds.length;
  const bIdx = (aIdx + 3 + (offset % 3)) % allIds.length;
  let cIdx = (bIdx + 4) % allIds.length;
  if (cIdx === aIdx || cIdx === bIdx) cIdx = (cIdx + 1) % allIds.length;

  const meta = EXTRA_TITLES[offset % EXTRA_TITLES.length];
  return {
    index: safeStage,
    title: `${meta.title} ${safeStage}`,
    bengaliTitle: meta.bengaliTitle,
    targetFoods: [allIds[aIdx], allIds[bIdx], allIds[cIdx]],
    bonusPoints: 1200 + (offset + 1) * 200,
    rewardPowerUp: EXTRA_POWERUPS[offset % EXTRA_POWERUPS.length],
    speedScale: Math.min(1.26, 1.14 + (offset + 1) * 0.025),
    gapScale: Math.max(0.84, 0.9 - (offset + 1) * 0.015),
  };
}

/** Builds a lightweight immutable HUD snapshot for the active Food Trail challenge */
export function buildFoodTrailHudState(
  challenge: FoodTrailChallenge,
  collected: ReadonlySet<FoodId>,
  completedThisRun: number,
): FoodTrailProgressState {
  const pu = POWERUPS[challenge.rewardPowerUp];
  return {
    stageIndex: challenge.index,
    title: challenge.title,
    bengaliTitle: challenge.bengaliTitle,
    targets: challenge.targetFoods.map((foodId) => ({
      foodId,
      name: FOOD_BY_ID[foodId].name,
      color: FOOD_BY_ID[foodId].color,
      collected: collected.has(foodId),
    })),
    bonusPoints: challenge.bonusPoints,
    rewardPowerUp: challenge.rewardPowerUp,
    rewardPowerUpName: pu.name,
    completedThisRun,
  };
}
