import { evaluateUnlocks, getTodayKey } from './missions';
import { CostumeId, FoodId, RunRecord, RunSummaryPayload, SavedData } from './types';

const STORAGE_KEY = 'dhorte_parle_dhoro_v1';

const VALID_COSTUMES: CostumeId[] = ['classic', 'festive', 'evening'];

function normalizeCostume(v: unknown): CostumeId {
  return VALID_COSTUMES.includes(v as CostumeId) ? (v as CostumeId) : 'classic';
}

const DEFAULT_DATA: SavedData = {
  highScore: 0,
  bestDistance: 0,
  totalDistance: 0,
  totalFoods: 0,
  totalCoins: 0,
  totalNearMisses: 0,
  totalRuns: 0,
  maxComboEver: 0,
  totalFoodCombos: 0,
  totalPowerUps: 0,
  bestFoodName: 'Rosogolla',
  bestFoodPoints: 0,
  foodTrailHighScore: 0,
  foodTrailBestDistance: 0,
  foodTrailBestCompleted: 0,
  foodTrailTotalCompleted: 0,
  foodTrailRuns: 0,
  bossChaseHighScore: 0,
  bossChaseBestDistance: 0,
  bossChaseBestEscapes: 0,
  bossChaseWins: 0,
  bossChaseRuns: 0,
  selectedCharacter: 'bappa',
  selectedCostumes: { bappa: 'classic', mili: 'classic' },
  collectedFoods: {},
  dailyDate: '',
  dailyCompleted: [],
  masterVolume: 0.9,
  musicVolume: 0.5,
  sfxVolume: 0.78,
  muted: false,
  highQuality: true,
  recentRuns: [],
  completedMissions: [],
  unlockedAchievements: [],
};

function clamp01(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
}

function nonNegNum(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;
}

export function loadSavedData(): SavedData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_DATA,
        selectedCostumes: { ...DEFAULT_DATA.selectedCostumes },
        collectedFoods: {},
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedData>;
    const today = getTodayKey();
    return {
      ...DEFAULT_DATA,
      ...parsed,
      foodTrailHighScore: nonNegNum(parsed.foodTrailHighScore),
      foodTrailBestDistance: nonNegNum(parsed.foodTrailBestDistance),
      foodTrailBestCompleted: nonNegNum(parsed.foodTrailBestCompleted),
      foodTrailTotalCompleted: nonNegNum(parsed.foodTrailTotalCompleted),
      foodTrailRuns: nonNegNum(parsed.foodTrailRuns),
      bossChaseHighScore: nonNegNum(parsed.bossChaseHighScore),
      bossChaseBestDistance: nonNegNum(parsed.bossChaseBestDistance),
      bossChaseBestEscapes: nonNegNum(parsed.bossChaseBestEscapes),
      bossChaseWins: nonNegNum(parsed.bossChaseWins),
      bossChaseRuns: nonNegNum(parsed.bossChaseRuns),
      masterVolume: clamp01(parsed.masterVolume, DEFAULT_DATA.masterVolume),
      musicVolume: clamp01(parsed.musicVolume, DEFAULT_DATA.musicVolume),
      sfxVolume: clamp01(parsed.sfxVolume, DEFAULT_DATA.sfxVolume),
      selectedCharacter: parsed.selectedCharacter === 'mili' ? 'mili' : 'bappa',
      selectedCostumes: {
        bappa: normalizeCostume(parsed.selectedCostumes?.bappa),
        mili: normalizeCostume(parsed.selectedCostumes?.mili),
      },
      collectedFoods:
        parsed.collectedFoods && typeof parsed.collectedFoods === 'object'
          ? { ...parsed.collectedFoods }
          : {},
      dailyDate: typeof parsed.dailyDate === 'string' ? parsed.dailyDate : today,
      dailyCompleted:
        parsed.dailyDate === today && Array.isArray(parsed.dailyCompleted)
          ? parsed.dailyCompleted
          : [],
      recentRuns: Array.isArray(parsed.recentRuns) ? parsed.recentRuns.slice(0, 8) : [],
      completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
    };
  } catch {
    return {
      ...DEFAULT_DATA,
      selectedCostumes: { ...DEFAULT_DATA.selectedCostumes },
      collectedFoods: {},
    };
  }
}

export function saveData(data: SavedData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Gracefully ignore storage quota / privacy errors
  }
}

export function recordRunResult(
  prev: SavedData,
  run: RunSummaryPayload,
): { next: SavedData; isNewHighScore: boolean; unlockedLabels: string[]; bonusPoints: number } {
  const entry: RunRecord = {
    id: `${Date.now()}`,
    mode: run.mode,
    score: run.score,
    distance: Math.round(run.distance),
    foods: run.foods,
    coins: run.coins,
    nearMisses: run.nearMisses,
    maxCombo: run.maxCombo,
    foodTrailCompleted: run.foodTrailCompleted,
    bossChaseVictory: run.bossChaseVictory,
    bossChaseEscapes: run.bossChaseEscapes,
    characterId: run.characterId,
    topFoodName: run.topFoodName,
    date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
  };

  // Merge per-dish counts into shared Food Collection Book
  const mergedFoods: Partial<Record<FoodId, number>> = { ...prev.collectedFoods };
  if (run.foodCounts) {
    for (const [k, count] of Object.entries(run.foodCounts)) {
      const fid = k as FoodId;
      const n = typeof count === 'number' && Number.isFinite(count) ? count : 0;
      if (n > 0) mergedFoods[fid] = (mergedFoods[fid] ?? 0) + n;
    }
  }

  // Strictly keep scoring, best records & run counts separated per game mode
  if (run.mode === 'boss_chase') {
    const escapes = run.bossChaseEscapes ?? 0;
    const isNewBossRecord = run.score > prev.bossChaseHighScore && run.score > 0;
    const next: SavedData = {
      ...prev,
      totalDistance: prev.totalDistance + Math.round(run.distance),
      totalFoods: prev.totalFoods + run.foods,
      totalCoins: prev.totalCoins + run.coins,
      totalNearMisses: prev.totalNearMisses + run.nearMisses,
      totalPowerUps: prev.totalPowerUps + run.powerUpsUsed,
      bestFoodName:
        run.topFoodPoints > prev.bestFoodPoints ? run.topFoodName : prev.bestFoodName,
      bestFoodPoints: Math.max(prev.bestFoodPoints, run.topFoodPoints),
      bossChaseHighScore: Math.max(prev.bossChaseHighScore, run.score),
      bossChaseBestDistance: Math.max(prev.bossChaseBestDistance, Math.round(run.distance)),
      bossChaseBestEscapes: Math.max(prev.bossChaseBestEscapes, escapes),
      bossChaseWins: prev.bossChaseWins + (run.bossChaseVictory ? 1 : 0),
      bossChaseRuns: prev.bossChaseRuns + 1,
      collectedFoods: mergedFoods,
      recentRuns: [entry, ...prev.recentRuns].slice(0, 8),
    };
    saveData(next);
    return {
      next,
      isNewHighScore: isNewBossRecord,
      unlockedLabels: [],
      bonusPoints: 0,
    };
  }

  if (run.mode === 'food_trail') {
    const isNewTrailRecord = run.score > prev.foodTrailHighScore && run.score > 0;
    const next: SavedData = {
      ...prev,
      totalDistance: prev.totalDistance + Math.round(run.distance),
      totalFoods: prev.totalFoods + run.foods,
      totalCoins: prev.totalCoins + run.coins,
      totalNearMisses: prev.totalNearMisses + run.nearMisses,
      totalPowerUps: prev.totalPowerUps + run.powerUpsUsed,
      bestFoodName:
        run.topFoodPoints > prev.bestFoodPoints ? run.topFoodName : prev.bestFoodName,
      bestFoodPoints: Math.max(prev.bestFoodPoints, run.topFoodPoints),
      foodTrailHighScore: Math.max(prev.foodTrailHighScore, run.score),
      foodTrailBestDistance: Math.max(prev.foodTrailBestDistance, Math.round(run.distance)),
      foodTrailBestCompleted: Math.max(prev.foodTrailBestCompleted, run.foodTrailCompleted),
      foodTrailTotalCompleted: prev.foodTrailTotalCompleted + run.foodTrailCompleted,
      foodTrailRuns: prev.foodTrailRuns + 1,
      collectedFoods: mergedFoods,
      recentRuns: [entry, ...prev.recentRuns].slice(0, 8),
    };
    saveData(next);
    return {
      next,
      isNewHighScore: isNewTrailRecord,
      unlockedLabels: [],
      bonusPoints: 0,
    };
  }

  const baseNext: SavedData = {
    ...prev,
    highScore: Math.max(prev.highScore, run.score),
    bestDistance: Math.max(prev.bestDistance, Math.round(run.distance)),
    totalDistance: prev.totalDistance + Math.round(run.distance),
    totalFoods: prev.totalFoods + run.foods,
    totalCoins: prev.totalCoins + run.coins,
    totalNearMisses: prev.totalNearMisses + run.nearMisses,
    totalRuns: prev.totalRuns + 1,
    maxComboEver: Math.max(prev.maxComboEver, run.maxCombo),
    totalFoodCombos: prev.totalFoodCombos + run.foodCombos,
    totalPowerUps: prev.totalPowerUps + run.powerUpsUsed,
    bestFoodName:
      run.topFoodPoints > prev.bestFoodPoints ? run.topFoodName : prev.bestFoodName,
    bestFoodPoints: Math.max(prev.bestFoodPoints, run.topFoodPoints),
    collectedFoods: mergedFoods,
    recentRuns: [entry, ...prev.recentRuns].slice(0, 8),
  };

  const unlocks = evaluateUnlocks(baseNext, run);
  const finalScore = run.score + unlocks.bonusPoints;
  const isNewHighScore = finalScore > prev.highScore && finalScore > 0;
  entry.score = finalScore;

  const next: SavedData = {
    ...baseNext,
    highScore: Math.max(prev.highScore, finalScore),
    completedMissions: unlocks.completedMissions,
    unlockedAchievements: unlocks.unlockedAchievements,
    dailyDate: unlocks.dailyDate,
    dailyCompleted: unlocks.dailyCompleted,
    recentRuns: [entry, ...prev.recentRuns].slice(0, 8),
  };

  saveData(next);
  return {
    next,
    isNewHighScore,
    unlockedLabels: unlocks.newlyUnlockedLabels,
    bonusPoints: unlocks.bonusPoints,
  };
}

export function resetScores(prev: SavedData): SavedData {
  const next: SavedData = {
    ...prev,
    highScore: 0,
    bestDistance: 0,
    totalDistance: 0,
    totalFoods: 0,
    totalCoins: 0,
    totalNearMisses: 0,
    totalRuns: 0,
    maxComboEver: 0,
    totalFoodCombos: 0,
    totalPowerUps: 0,
    bestFoodName: 'Rosogolla',
    bestFoodPoints: 0,
    foodTrailHighScore: 0,
    foodTrailBestDistance: 0,
    foodTrailBestCompleted: 0,
    foodTrailTotalCompleted: 0,
    foodTrailRuns: 0,
    bossChaseHighScore: 0,
    bossChaseBestDistance: 0,
    bossChaseBestEscapes: 0,
    bossChaseWins: 0,
    bossChaseRuns: 0,
    collectedFoods: {},
    dailyDate: getTodayKey(),
    dailyCompleted: [],
    selectedCostumes: { bappa: 'classic', mili: 'classic' },
    recentRuns: [],
    completedMissions: [],
    unlockedAchievements: [],
  };
  saveData(next);
  return next;
}
