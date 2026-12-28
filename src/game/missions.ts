import { MissionState, RunSummaryPayload, SavedData } from './types';

export interface MissionDef {
  id: string;
  title: string;
  subtitle: string;
  category: 'distance' | 'food' | 'nearmiss' | 'survival';
  target: number;
  rewardPoints: number;
  evaluate: (saved: SavedData, run?: RunSummaryPayload) => number;
}

export interface AchievementDef {
  id: string;
  title: string;
  subtitle: string;
  category: 'distance' | 'food' | 'nearmiss' | 'survival';
  rewardPoints: number;
  check: (saved: SavedData, run?: RunSummaryPayload) => boolean;
}

export interface DailyChallengeDef {
  id: string;
  title: string;
  subtitle: string;
  category: 'distance' | 'food' | 'nearmiss' | 'survival';
  target: number;
  rewardPoints: number;
  evaluateRun: (run: RunSummaryPayload) => number;
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const DAILY_POOL: DailyChallengeDef[] = [
  {
    id: 'daily_sprint_300',
    title: 'Morning Lane Dash',
    subtitle: 'Run 300 m in a single chase today',
    category: 'distance',
    target: 300,
    rewardPoints: 180,
    evaluateRun: (r) => Math.round(r.distance),
  },
  {
    id: 'daily_snacks_10',
    title: 'Midday Tiffin Run',
    subtitle: 'Collect 10 Kolkata street dishes in one run',
    category: 'food',
    target: 10,
    rewardPoints: 180,
    evaluateRun: (r) => r.foods,
  },
  {
    id: 'daily_nearmiss_3',
    title: 'Close Shave on Esplanade',
    subtitle: 'Pull off 3 close calls in a single run',
    category: 'nearmiss',
    target: 3,
    rewardPoints: 200,
    evaluateRun: (r) => r.nearMisses,
  },
  {
    id: 'daily_combo_5',
    title: 'Hot Food Streak',
    subtitle: 'Reach a ×5 consecutive food combo',
    category: 'survival',
    target: 5,
    rewardPoints: 220,
    evaluateRun: (r) => r.maxCombo,
  },
  {
    id: 'daily_score_1800',
    title: 'Evening Adda Record',
    subtitle: 'Score 1,800 points in a single run',
    category: 'survival',
    target: 1800,
    rewardPoints: 250,
    evaluateRun: (r) => Math.round(r.score),
  },
  {
    id: 'daily_coins_25',
    title: 'Pocket Change Raid',
    subtitle: 'Grab 25 vintage coins in a single run',
    category: 'food',
    target: 25,
    rewardPoints: 160,
    evaluateRun: (r) => r.coins,
  },
  {
    id: 'daily_dodges_15',
    title: 'Traffic Hopper',
    subtitle: 'Cleanly dodge 15 obstacles in one run',
    category: 'survival',
    target: 15,
    rewardPoints: 200,
    evaluateRun: (r) => r.obstaclesDodged,
  },
];

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deterministically picks 3 daily-style challenges locally from today's date (zero server calls). */
export function getDailyChallenges(dateKey = getTodayKey()): DailyChallengeDef[] {
  const seed = hashDateKey(dateKey);
  const picked: DailyChallengeDef[] = [];
  const pool = [...DAILY_POOL];
  let cursor = seed;
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = cursor % pool.length;
    picked.push(pool.splice(idx, 1)[0]);
    cursor = Math.floor(cursor / 3) + 7 + i * 13;
  }
  return picked;
}

export function computeDailyStates(saved: SavedData, dateKey = getTodayKey()): MissionState[] {
  const defs = getDailyChallenges(dateKey);
  const completedIds = saved.dailyDate === dateKey ? saved.dailyCompleted : [];
  const lastRun = saved.recentRuns[0];
  return defs.map((d) => {
    const done = completedIds.includes(d.id);
    const bestTodayEstimate = lastRun
      ? Math.min(
          d.target,
          d.id === 'daily_sprint_300'
            ? lastRun.distance
            : d.id === 'daily_snacks_10'
              ? lastRun.foods
              : d.id === 'daily_nearmiss_3'
                ? lastRun.nearMisses ?? 0
                : d.id === 'daily_combo_5'
                  ? lastRun.maxCombo ?? 0
                  : d.id === 'daily_score_1800'
                    ? lastRun.score
                    : d.id === 'daily_coins_25'
                      ? lastRun.coins
                      : 0,
        )
      : 0;
    return {
      id: d.id,
      title: d.title,
      subtitle: d.subtitle,
      category: d.category,
      target: d.target,
      progress: done ? d.target : Math.min(d.target, bestTodayEstimate),
      rewardPoints: d.rewardPoints,
      completed: done,
      isDaily: true,
    };
  });
}

export const MISSION_DEFS: MissionDef[] = [
  {
    id: 'dist_250',
    title: 'Sprint 250 m in a single run',
    subtitle: 'Find your rhythm down Dacres Lane',
    category: 'distance',
    target: 250,
    rewardPoints: 200,
    evaluate: (s, r) => Math.max(s.bestDistance, Math.round(r?.distance ?? 0)),
  },
  {
    id: 'dist_750',
    title: 'Dash 750 m past Kolkata lanes',
    subtitle: 'Outrun the shopkeepers past the Esplanade crossings',
    category: 'distance',
    target: 750,
    rewardPoints: 450,
    evaluate: (s, r) => Math.max(s.bestDistance, Math.round(r?.distance ?? 0)),
  },
  {
    id: 'dist_1500',
    title: 'Complete a 1,500 m street marathon',
    subtitle: 'Endure full arcade speed down the avenues',
    category: 'distance',
    target: 1500,
    rewardPoints: 800,
    evaluate: (s, r) => Math.max(s.bestDistance, Math.round(r?.distance ?? 0)),
  },
  {
    id: 'food_12',
    title: 'Collect 12 dishes in one run',
    subtitle: 'Snatch sweets and snacks without missing a beat',
    category: 'food',
    target: 12,
    rewardPoints: 200,
    evaluate: (s, r) => Math.max(r?.foods ?? 0, s.recentRuns[0]?.foods ?? 0),
  },
  {
    id: 'food_total_60',
    title: 'Taste 60 dishes across runs',
    subtitle: 'Build up your lifetime Kolkata tiffin log',
    category: 'food',
    target: 60,
    rewardPoints: 500,
    evaluate: (s) => s.totalFoods,
  },
  {
    id: 'nearmiss_4',
    title: 'Pull off 4 close calls in a run',
    subtitle: 'Switch lanes just before taxis and carts',
    category: 'nearmiss',
    target: 4,
    rewardPoints: 250,
    evaluate: (s, r) => Math.max(r?.nearMisses ?? 0, s.recentRuns[0]?.nearMisses ?? 0),
  },
  {
    id: 'nearmiss_total_20',
    title: 'Stack 20 lifetime close calls',
    subtitle: 'Master tight timing around crowded crossings',
    category: 'nearmiss',
    target: 20,
    rewardPoints: 600,
    evaluate: (s) => s.totalNearMisses,
  },
  {
    id: 'survival_combo_6',
    title: 'Build a ×6 food streak combo',
    subtitle: 'Chain consecutive snacks for higher multipliers',
    category: 'survival',
    target: 6,
    rewardPoints: 300,
    evaluate: (s, r) => Math.max(s.maxComboEver, r?.maxCombo ?? 0),
  },
  {
    id: 'survival_combo_food',
    title: 'Trigger a named Kolkata food combo',
    subtitle: 'Collect a Mishti Trio, Street Feast, or Kolkata Thali',
    category: 'survival',
    target: 1,
    rewardPoints: 250,
    evaluate: (s, r) => Math.max(s.totalFoodCombos, r?.foodCombos ?? 0),
  },
  {
    id: 'survival_score_4000',
    title: 'Score 4,000 points in one run',
    subtitle: 'Combine distance, food combos, and near-misses',
    category: 'survival',
    target: 4000,
    rewardPoints: 600,
    evaluate: (s, r) => Math.max(s.highScore, Math.round(r?.score ?? 0)),
  },
];

export const ACHIEVEMENT_DEFS: AchievementDef[] = [
  {
    id: 'ach_first_escape',
    title: 'First Chase',
    subtitle: 'Complete your first Kolkata street run',
    category: 'survival',
    rewardPoints: 100,
    check: (s) => s.totalRuns >= 1,
  },
  {
    id: 'ach_sweet_tooth',
    title: 'Mishti Lover',
    subtitle: 'Trigger a Mishti Trio, Street Feast, or Thali combo',
    category: 'food',
    rewardPoints: 200,
    check: (s) => s.totalFoodCombos >= 1,
  },
  {
    id: 'ach_tram_dodger',
    title: 'Lane Wizard',
    subtitle: 'Pull off 10 lifetime close calls',
    category: 'nearmiss',
    rewardPoints: 250,
    check: (s) => s.totalNearMisses >= 10,
  },
  {
    id: 'ach_power_runner',
    title: 'Bazaar Boost',
    subtitle: 'Activate 8 power-ups across runs',
    category: 'survival',
    rewardPoints: 250,
    check: (s) => s.totalPowerUps >= 8,
  },
  {
    id: 'ach_feast_master',
    title: 'Dacres Lane Legend',
    subtitle: 'Score 5,000+ points in a single run',
    category: 'distance',
    rewardPoints: 500,
    check: (s) => s.highScore >= 5000,
  },
  {
    id: 'ach_combo_king',
    title: 'Unstoppable Streak',
    subtitle: 'Reach a food streak combo of ×10',
    category: 'survival',
    rewardPoints: 400,
    check: (s) => s.maxComboEver >= 10,
  },
];

export function computeMissionStates(saved: SavedData): MissionState[] {
  return MISSION_DEFS.map((m) => {
    const raw = m.evaluate(saved);
    const done = saved.completedMissions.includes(m.id) || raw >= m.target;
    return {
      id: m.id,
      title: m.title,
      subtitle: m.subtitle,
      category: m.category,
      target: m.target,
      progress: Math.min(m.target, raw),
      rewardPoints: m.rewardPoints,
      completed: done,
    };
  });
}

export function evaluateUnlocks(
  saved: SavedData,
  run: RunSummaryPayload,
  dateKey = getTodayKey(),
): {
  completedMissions: string[];
  unlockedAchievements: string[];
  dailyDate: string;
  dailyCompleted: string[];
  newlyUnlockedLabels: string[];
  bonusPoints: number;
} {
  const completedMissions = [...saved.completedMissions];
  const unlockedAchievements = [...saved.unlockedAchievements];
  const dailyCompleted = saved.dailyDate === dateKey ? [...saved.dailyCompleted] : [];
  const newlyUnlockedLabels: string[] = [];
  let bonusPoints = 0;

  for (const d of getDailyChallenges(dateKey)) {
    if (!dailyCompleted.includes(d.id) && d.evaluateRun(run) >= d.target) {
      dailyCompleted.push(d.id);
      newlyUnlockedLabels.push(`Daily: ${d.title}`);
      bonusPoints += d.rewardPoints;
    }
  }

  for (const m of MISSION_DEFS) {
    if (!completedMissions.includes(m.id) && m.evaluate(saved, run) >= m.target) {
      completedMissions.push(m.id);
      newlyUnlockedLabels.push(`Mission: ${m.title}`);
      bonusPoints += m.rewardPoints;
    }
  }

  for (const a of ACHIEVEMENT_DEFS) {
    if (!unlockedAchievements.includes(a.id) && a.check(saved, run)) {
      unlockedAchievements.push(a.id);
      newlyUnlockedLabels.push(`Badge: ${a.title}`);
      bonusPoints += a.rewardPoints;
    }
  }

  return {
    completedMissions,
    unlockedAchievements,
    dailyDate: dateKey,
    dailyCompleted,
    newlyUnlockedLabels,
    bonusPoints,
  };
}
