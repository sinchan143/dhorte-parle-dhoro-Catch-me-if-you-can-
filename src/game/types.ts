export type GameScreen = 'menu' | 'characters' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'normal' | 'food_trail' | 'boss_chase';

export type CharacterId = 'bappa' | 'mili';

export type CostumeId = 'classic' | 'festive' | 'evening';

export type ShopkeeperId = 'kachuri_kaku' | 'mishti_da' | 'roll_dada';

export type LocationId =
  | 'dacres_lane'
  | 'college_street'
  | 'new_market'
  | 'zakaria_street'
  | 'gariahat'
  | 'park_street'
  | 'bidhan_sarani';

export type FoodId =
  | 'rosogolla'
  | 'sandesh'
  | 'mishti_doi'
  | 'kachuri'
  | 'phuchka'
  | 'jhalmuri'
  | 'telebhaja'
  | 'ghugni'
  | 'kathi_roll'
  | 'fish_fry'
  | 'kabiraji_cutlet'
  | 'sweets_box';

export type PowerUpId = 'magnet' | 'shield' | 'speed' | 'double' | 'protect';

export interface CostumeConfig {
  id: CostumeId;
  name: string;
  bengaliName: string;
  description: string;
  shirtTint: string;
  bottomTint: string;
  trimTint: string;
  shoeTint: string;
  unlockType: 'default' | 'runs' | 'coins' | 'score';
  unlockTarget: number;
  unlockLabel: string;
}

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  bengaliName: string;
  age: string;
  tagline: string;
  personality: string;
  description: string;
  accentColor: string;
  shirtColor: string;
  bottomColor: string;
  glbPath?: string; // Future GLB/GLTF swap slot
}

export interface ShopkeeperConfig {
  id: ShopkeeperId;
  name: string;
  bengaliName: string;
  specialty: string;
  catchphrase: string;
  glbPath?: string; // Future GLB/GLTF swap slot
}

export type FoodCategory = 'mishti' | 'savory' | 'rare';

export interface FoodConfig {
  id: FoodId;
  name: string;
  bengaliName: string;
  points: number;
  category: FoodCategory;
  description: string;
  discoveryHint: string;
  rare?: boolean;
  color: string;
}

export interface PowerUpConfig {
  id: PowerUpId;
  name: string;
  duration: number; // seconds (0 = instant / until hit)
  color: string;
  description: string;
}

export type StreetSurfaceStyle = 'cobble_lane' | 'tram_avenue' | 'market_paved';
export type ArchitectureStyle =
  | 'colonial_alley'
  | 'book_arcade'
  | 'gothic_market'
  | 'zakaria_arch'
  | 'saree_bazaar'
  | 'park_promenade'
  | 'north_heritage';

export interface LocationConfig {
  id: LocationId;
  name: string;
  displayTitle?: string;
  bengaliName: string;
  officialName: string;
  geographyNote: string;
  unlocked: boolean;
  comingSoonNote?: string;
  previewImage?: string;
  description: string;
  hasTrams: boolean;
  baseHalfWidth: number; // Real relative street half-width (narrow alley vs wide avenue)
  curveStrength: number; // Sweeping road bend amplitude
  surfaceStyle: StreetSurfaceStyle;
  archStyle: ArchitectureStyle;
  isEvening?: boolean;
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  buildingPalette: string[];
  shopSigns: Array<{ title: string; subtitle: string; bg: string; fg: string; border: string }>;
}

export interface ScorePopup {
  id: number;
  text: string;
  subtext?: string;
  color: string;
  screenX: number; // percentage 0..100
  screenY: number; // percentage 0..100
}

export interface ActivePowerUpState {
  id: PowerUpId;
  name: string;
  remaining: number;
  duration: number;
  color: string;
}

export interface FoodTrailChallenge {
  index: number; // 1-based stage
  title: string;
  bengaliTitle: string;
  targetFoods: [FoodId, FoodId, FoodId];
  bonusPoints: number;
  rewardPowerUp: PowerUpId;
  speedScale: number;
  gapScale: number;
}

export interface FoodTrailTargetItem {
  foodId: FoodId;
  name: string;
  color: string;
  collected: boolean;
}

export interface FoodTrailProgressState {
  stageIndex: number;
  title: string;
  bengaliTitle: string;
  targets: FoodTrailTargetItem[];
  bonusPoints: number;
  rewardPowerUp: PowerUpId;
  rewardPowerUpName: string;
  completedThisRun: number;
}

export interface BossChaseState {
  bossName: string;
  bossBengaliName: string;
  bossTitle: string;
  targetDistance: number;
  progressPct: number;
  intensityPct: number;
  waveIndex: number;
  waveLabel: string;
  escapesCount: number;
  narrowEscapes: number;
  victory: boolean;
  line: string;
  achievements: string[];
}

export interface RunRecord {
  id: string;
  mode?: GameMode;
  score: number;
  distance: number;
  foods: number;
  coins: number;
  nearMisses?: number;
  maxCombo?: number;
  foodTrailCompleted?: number;
  bossChaseVictory?: boolean;
  bossChaseEscapes?: number;
  characterId: CharacterId;
  topFoodName: string;
  date: string;
}

export interface RunSummaryPayload {
  mode: GameMode;
  score: number;
  distance: number;
  foods: number;
  coins: number;
  nearMisses: number;
  obstaclesDodged: number;
  maxCombo: number;
  foodCombos: number;
  foodTrailCompleted: number;
  bossChaseVictory?: boolean;
  bossChaseEscapes?: number;
  powerUpsUsed: number;
  comboBonusPoints: number;
  characterId: CharacterId;
  topFoodName: string;
  topFoodPoints: number;
  foodCounts?: Partial<Record<FoodId, number>>;
}

export interface MissionState {
  id: string;
  title: string;
  subtitle?: string;
  category: 'distance' | 'food' | 'nearmiss' | 'survival';
  target: number;
  progress: number;
  rewardPoints: number;
  completed: boolean;
  isDaily?: boolean;
}

export interface SavedData {
  highScore: number;
  bestDistance: number;
  totalDistance: number;
  totalFoods: number;
  totalCoins: number;
  totalNearMisses: number;
  totalRuns: number;
  maxComboEver: number;
  totalFoodCombos: number;
  totalPowerUps: number;
  bestFoodName: string;
  bestFoodPoints: number;
  foodTrailHighScore: number;
  foodTrailBestDistance: number;
  foodTrailBestCompleted: number;
  foodTrailTotalCompleted: number;
  foodTrailRuns: number;
  bossChaseHighScore: number;
  bossChaseBestDistance: number;
  bossChaseBestEscapes: number;
  bossChaseWins: number;
  bossChaseRuns: number;
  selectedCharacter: CharacterId;
  selectedCostumes: Record<CharacterId, CostumeId>;
  collectedFoods: Partial<Record<FoodId, number>>;
  dailyDate: string;
  dailyCompleted: string[];
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  highQuality: boolean;
  recentRuns: RunRecord[];
  completedMissions: string[];
  unlockedAchievements: string[];
}

export interface HudSnapshot {
  screen: GameScreen;
  mode: GameMode;
  score: number;
  bestScore: number;
  distance: number;
  foodsCollected: number;
  coins: number;
  nearMissCount: number;
  obstaclesDodged: number;
  speedKmh: number;
  combo: number;
  maxCombo: number;
  scoreMultiplier: number;
  foodComboLabel: string;
  comboBonusPoints: number;
  foodCombosCount: number;
  foodTrail: FoodTrailProgressState | null;
  foodTrailCompleted: number;
  bossChase: BossChaseState | null;
  chaseDistance: number; // 0 = caught, 100 = far away
  chaseIntensity: number; // 0 = calm, 1 = very close
  pursuer: ShopkeeperConfig;
  activePowerUps: ActivePowerUpState[];
  shieldActive: boolean;
  protectActive: boolean;
  topFoodName: string;
  topFoodPoints: number;
  isNewHighScore: boolean;
  caughtReason: string;
  popups: ScorePopup[];
  toastText: string;
  unlockedThisRun: string[];
  location: LocationConfig;
  roadLabel: string;
  characterId: CharacterId;
}

export const LANE_WIDTH = 2.65;
export const LANE_POSITIONS = [-LANE_WIDTH, 0, LANE_WIDTH] as const;

export const COSTUMES: Record<CharacterId, CostumeConfig[]> = {
  bappa: [
    {
      id: 'classic',
      name: 'Dacres Classic',
      bengaliName: 'ডেকার্স ক্লাসিক',
      description: 'Sky-blue cotton bush shirt, olive school shorts & canvas sneakers.',
      shirtTint: '#FFFFFF',
      bottomTint: '#FFFFFF',
      trimTint: '#F6E8C8',
      shoeTint: '#C8322C',
      unlockType: 'default',
      unlockTarget: 0,
      unlockLabel: 'Unlocked by default',
    },
    {
      id: 'festive',
      name: 'Marigold Addabaj',
      bengaliName: 'গাঁদা উৎসব',
      description: 'Warm saffron-tinted shirt & deep terracotta trim inspired by autumn Puja lanes.',
      shirtTint: '#F5C468',
      bottomTint: '#7C869E',
      trimTint: '#FFF1CE',
      shoeTint: '#B23A24',
      unlockType: 'runs',
      unlockTarget: 1,
      unlockLabel: 'Complete 1 street run',
    },
    {
      id: 'evening',
      name: 'Mint Tramway',
      bengaliName: 'মিন্ট ট্রামওয়ে',
      description: 'Cool sea-mint vintage shirt paired with heritage charcoal shorts.',
      shirtTint: '#A6E3C6',
      bottomTint: '#72655F',
      trimTint: '#FFF5DA',
      shoeTint: '#1F5C4E',
      unlockType: 'score',
      unlockTarget: 2500,
      unlockLabel: 'Score 2,500+ in a run',
    },
  ],
  mili: [
    {
      id: 'classic',
      name: 'Dacres Classic',
      bengaliName: 'ডেকার্স ক্লাসিক',
      description: 'Marigold cotton frock tunic with crimson piping & navy shorts.',
      shirtTint: '#FFFFFF',
      bottomTint: '#1F3354',
      trimTint: '#A41E24',
      shoeTint: '#C4282E',
      unlockType: 'default',
      unlockTarget: 0,
      unlockLabel: 'Unlocked by default',
    },
    {
      id: 'festive',
      name: 'Puja Vermilion',
      bengaliName: 'পূজার সিঁদুর',
      description: 'Festive vermilion-coral tunic & warm cream borders for autumn streets.',
      shirtTint: '#F29A86',
      bottomTint: '#4B2838',
      trimTint: '#FFF0C2',
      shoeTint: '#9C1F2B',
      unlockType: 'runs',
      unlockTarget: 1,
      unlockLabel: 'Complete 1 street run',
    },
    {
      id: 'evening',
      name: 'Peacock Bazaar',
      bengaliName: 'ময়ূর বাজার',
      description: 'Gariahat silk-inspired teal tunic with golden brass trim.',
      shirtTint: '#8AD9D2',
      bottomTint: '#24344D',
      trimTint: '#F2BE3C',
      shoeTint: '#185A66',
      unlockType: 'score',
      unlockTarget: 2500,
      unlockLabel: 'Score 2,500+ in a run',
    },
  ],
};

export function isCostumeUnlocked(costume: CostumeConfig, saved: SavedData): boolean {
  if (costume.unlockType === 'default') return true;
  if (costume.unlockType === 'runs') return saved.totalRuns >= costume.unlockTarget;
  if (costume.unlockType === 'coins') return saved.totalCoins >= costume.unlockTarget;
  if (costume.unlockType === 'score') return saved.highScore >= costume.unlockTarget;
  return false;
}

export const CHARACTERS: Record<CharacterId, CharacterConfig> = {
  bappa: {
    id: 'bappa',
    name: 'Bappa',
    bengaliName: 'বাপ্পা',
    age: '11 yrs',
    tagline: 'Mischievous street sprinter',
    personality: 'Bold · Playful · Rosogolla Hunter',
    description:
      'Known around Dacres Lane for snatching warm rosogollas before Kachuri Kaku blinks. Wears his sky-blue bush shirt, shorts, and ochre cloth jhola.',
    accentColor: '#2B6CB0',
    shirtColor: '#6BA7D6',
    bottomColor: '#3A4B3C',
  },
  mili: {
    id: 'mili',
    name: 'Mili',
    bengaliName: 'মিলি',
    age: '11 yrs',
    tagline: 'Quick-footed lane navigator',
    personality: 'Sharp · Fearless · Phuchka Champion',
    description:
      'Sharp-eyed and fearless through crowded tram tracks and bamboo stalls. Wears a marigold-crimson cotton frock tunic with twin braided ribbons.',
    accentColor: '#C53030',
    shirtColor: '#E69F22',
    bottomColor: '#263859',
  },
};

export const SHOPKEEPERS: Record<ShopkeeperId, ShopkeeperConfig> = {
  kachuri_kaku: {
    id: 'kachuri_kaku',
    name: 'Kachuri Kaku',
    bengaliName: 'কচুরি কাকু',
    specialty: 'Club Kachuri & Alur Dom',
    catchphrase: 'Daraa! Amar kachuri niye palachhish!',
  },
  mishti_da: {
    id: 'mishti_da',
    name: 'Mishti Da',
    bengaliName: 'মিষ্টি দা',
    specialty: 'Warm Rosogolla & Sandesh',
    catchphrase: 'O Bappa, mishtir daam ta diye ja!',
  },
  roll_dada: {
    id: 'roll_dada',
    name: 'Roll Dada',
    bengaliName: 'রোল দাদা',
    specialty: 'Double Egg Kathi Roll',
    catchphrase: 'Ektu dara, roll-ta garom achhe!',
  },
};

export const SHOPKEEPER_LIST: ShopkeeperConfig[] = [
  SHOPKEEPERS.kachuri_kaku,
  SHOPKEEPERS.mishti_da,
  SHOPKEEPERS.roll_dada,
];

export const FOODS: Record<FoodId, FoodConfig> = {
  rosogolla: {
    id: 'rosogolla',
    name: 'Rosogolla',
    bengaliName: 'রসগোল্লা',
    points: 50,
    category: 'mishti',
    color: '#FFF7E8',
    description: 'Cloud-soft chhena dumplings soaked in warm cardamom sugar syrup — the undisputed crown jewel of Kolkata mishti.',
    discoveryHint: 'Appears early along Dacres Lane.',
  },
  sandesh: {
    id: 'sandesh',
    name: 'Sandesh',
    bengaliName: 'সন্দেশ',
    points: 60,
    category: 'mishti',
    color: '#F6E1A8',
    description: 'Delicate hand-moulded milk fudge scented with fresh nolen gur or rose essence, served on crisp butter paper.',
    discoveryHint: 'Common in sweet trails down the lane.',
  },
  mishti_doi: {
    id: 'mishti_doi',
    name: 'Mishti Doi',
    bengaliName: 'মিষ্টি দই',
    points: 70,
    category: 'mishti',
    color: '#C26A3E',
    description: 'Caramelised sweet yoghurt set thick in porous earthen bhaars that keep it cool under the Kolkata afternoon sun.',
    discoveryHint: 'Look for terracotta pots floating over the cobbles.',
  },
  kachuri: {
    id: 'kachuri',
    name: 'Kachuri',
    bengaliName: 'কচুরি',
    points: 80,
    category: 'savory',
    color: '#D4923B',
    description: 'Golden puffed breakfast breads stuffed with spiced hing-dal, scooped straight out of bubbling iron karahis.',
    discoveryHint: 'Kachuri Kaku guards these closely in Dacres Lane.',
  },
  phuchka: {
    id: 'phuchka',
    name: 'Phuchka',
    bengaliName: 'ফুচকা',
    points: 90,
    category: 'savory',
    color: '#C98A3A',
    description: 'Crisp semolina shells filled with spicy mashed potato, black salt, and tangy tamarind-mint jal.',
    discoveryHint: 'Spot them floating in inviting jump arcs.',
  },
  jhalmuri: {
    id: 'jhalmuri',
    name: 'Jhalmuri',
    bengaliName: 'ঝালমুড়ি',
    points: 100,
    category: 'savory',
    color: '#E2C98A',
    description: 'Puffed rice tossed briskly with mustard oil, chanachur, green chilli, cucumber, and coconut inside a paper thonga.',
    discoveryHint: 'Tucked beside market stalls and handcarts.',
  },
  telebhaja: {
    id: 'telebhaja',
    name: 'Telebhaja',
    bengaliName: 'তেলেভাজা',
    points: 110,
    category: 'savory',
    color: '#B86A28',
    description: 'Rainy-evening favourites — crisp besan-battered beguni, alur chop, and piyaji dusted with rock salt.',
    discoveryHint: 'Rewards bold lane changes near carts.',
  },
  ghugni: {
    id: 'ghugni',
    name: 'Ghugni',
    bengaliName: 'ঘুগনি',
    points: 110,
    category: 'savory',
    color: '#D9A729',
    description: 'Simmered yellow-pea curry topped with chopped onion, coriander, roasted cumin, and a bright squeeze of gondhoraj lime.',
    discoveryHint: 'Served warm inside sal-leaf bowls on busy stretches.',
  },
  kathi_roll: {
    id: 'kathi_roll',
    name: 'Kathi Roll',
    bengaliName: 'কাঠি রোল',
    points: 120,
    category: 'savory',
    color: '#DEC184',
    description: 'Flaky egg-coated paratha wrapped tight around spiced filling, crisp red onions, and lime juice.',
    discoveryHint: 'Roll Dada keeps these hot past 120 m.',
  },
  fish_fry: {
    id: 'fish_fry',
    name: 'Fish Fry',
    bengaliName: 'ফিশ ফ্রাই',
    points: 140,
    category: 'savory',
    color: '#CC7F2C',
    description: 'Classic Kolkata bhetki fillet marinated in green coriander-mint paste and fried to a crackling golden crumb.',
    discoveryHint: 'Appears in higher-speed stretches past early lanes.',
  },
  kabiraji_cutlet: {
    id: 'kabiraji_cutlet',
    name: 'Kabiraji Cutlet',
    bengaliName: 'কবিরাজি',
    points: 150,
    category: 'savory',
    color: '#D99E3D',
    description: 'Cabin-style spiced cutlet wrapped in a lacy, golden egg-net crust — an unmistakable 1990s Kolkata adda icon.',
    discoveryHint: 'Look on riskier outer lanes for big combo points.',
  },
  sweets_box: {
    id: 'sweets_box',
    name: 'Bengali Sweets Box',
    bengaliName: 'মিষ্টির বাক্স',
    points: 200,
    category: 'rare',
    rare: true,
    color: '#B8292F',
    description: 'A crimson ribbon-tied festival box bursting with assorted mishti — the ultimate jackpot of every chase!',
    discoveryHint: 'Rare golden sparkle bonus along challenging lanes.',
  },
};

export const FOOD_LIST: FoodConfig[] = Object.values(FOODS);

export const POWERUPS: Record<PowerUpId, PowerUpConfig> = {
  magnet: {
    id: 'magnet',
    name: 'Food Magnet',
    duration: 9,
    color: '#D64545',
    description: 'Draws nearby sweets and coins toward you.',
  },
  shield: {
    id: 'shield',
    name: 'Shield',
    duration: 14,
    color: '#3B82C4',
    description: 'Blocks one collision stumble.',
  },
  speed: {
    id: 'speed',
    name: 'Speed Boost',
    duration: 6,
    color: '#E07A22',
    description: 'Bursts ahead and outruns the shopkeeper.',
  },
  double: {
    id: 'double',
    name: 'Double Score',
    duration: 10,
    color: '#E6B422',
    description: 'Doubles points from every food collected.',
  },
  protect: {
    id: 'protect',
    name: 'Safe Guard',
    duration: 6.5,
    color: '#2FB380',
    description: 'Deflects all collisions for a brief burst.',
  },
};

/** Exact 6 showcase worlds requested for World Selection. */
export const WORLD_SELECT_ORDER: LocationId[] = [
  'dacres_lane',
  'college_street',
  'new_market',
  'park_street',
  'gariahat',
  'bidhan_sarani',
];

export const LOCATION_ORDER: LocationId[] = [
  'dacres_lane',
  'college_street',
  'new_market',
  'zakaria_street',
  'gariahat',
  'park_street',
  'bidhan_sarani',
];

export const LOCATION_CONFIGS: Record<LocationId, LocationConfig> = {
  dacres_lane: {
    id: 'dacres_lane',
    name: 'Dacres Lane',
    displayTitle: 'Dacres Lane',
    bengaliName: 'ডেকার্স লেন',
    officialName: 'James Hickey Sarani',
    geographyNote: 'Waterloo St ↔ Esplanade Row East',
    unlocked: true,
    description:
      'Narrow colonial food alley famed for Chitto Babur Dokan, stew & toast, hot kachuris, tea stalls, and bustling office-hour lunch crowds.',
    hasTrams: false,
    baseHalfWidth: 3.45,
    curveStrength: 2.3,
    surfaceStyle: 'cobble_lane',
    archStyle: 'colonial_alley',
    skyTop: '#4A89C4',
    skyHorizon: '#DCE7F0',
    fogColor: '#D6DFE6',
    fogDensity: 0.0052,
    sunColor: '#FBF7F0',
    sunIntensity: 1.92,
    hemiSky: '#CBE0F2',
    hemiGround: '#8B8780',
    buildingPalette: ['#F0B429', '#D64933', '#1B7B85', '#F8E7C2', '#C22E35', '#238559', '#E67A28', '#266C9C'],
    shopSigns: [
      { title: 'চিত্তবাবুর দোকান', subtitle: 'ডেকার্স লেন · স্টু ও পাউরুটি', bg: '#155C3D', fg: '#FFE9A3', border: '#F5C43D' },
      { title: 'আদি মিষ্টান্ন ভাণ্ডার', subtitle: 'গরম রসগোল্লা ও সন্দেশ', bg: '#B01E28', fg: '#FFF6DE', border: '#FAD04E' },
      { title: 'সত্যনারায়ণ টি স্টল', subtitle: 'মাটির ভাঁড়ে চা · সিঙ্গারা', bg: '#15537D', fg: '#FFEBB3', border: '#F5BC38' },
      { title: 'কলকাতা রোল কর্নার', subtitle: 'ডিম রোল · ফিশ ফ্রাই · কবিরাজি', bg: '#D45A14', fg: '#FFF8E2', border: '#2D1609' },
      { title: 'লুচি ও আলুর দম', subtitle: 'শালপাতার গরম টিফিন', bg: '#8C1D3A', fg: '#FFEAA8', border: '#F2C13E' },
      { title: 'ডেকার্স লস্যি ঘর', subtitle: 'ঠান্ডা দই লস্যি ও শরবত', bg: '#18666C', fg: '#FFF3D1', border: '#F4C542' },
      { title: 'জয় মা তারা টিফিন', subtitle: 'খিচুড়ি · তেলেভাজা · ঘুগনি', bg: '#A62B22', fg: '#FFEDA8', border: '#F7C948' },
      { title: 'অফিস পাড়া ক্যান্টিন', subtitle: 'মধ্যাহ্নভোজ · কাটলেট ও চা', bg: '#1E6B47', fg: '#FFF2C8', border: '#F0BD3C' },
    ],
  },
  college_street: {
    id: 'college_street',
    name: 'College Street',
    displayTitle: 'College Street',
    bengaliName: 'কলেজ স্ট্রিট',
    officialName: 'Boi Para',
    geographyNote: 'College Square ↔ Indian Coffee House corridor',
    unlocked: false,
    comingSoonNote: 'Coming soon — tram & bookstall chase route in development',
    description:
      'Historic book-lovers boulevard lined with second-hand wooden book stalls, blue tarpaulins, Coffee House vibes, and steel tram tracks.',
    hasTrams: true,
    baseHalfWidth: 4.55,
    curveStrength: 3.1,
    surfaceStyle: 'tram_avenue',
    archStyle: 'book_arcade',
    skyTop: '#4587C2',
    skyHorizon: '#DAE6EF',
    fogColor: '#D3DEE6',
    fogDensity: 0.005,
    sunColor: '#FCF8F2',
    sunIntensity: 1.9,
    hemiSky: '#CEE2F3',
    hemiGround: '#87837C',
    buildingPalette: ['#E8A82A', '#266E7C', '#C94B38', '#F6E5C0', '#2E7D55', '#D97B30', '#386FA4', '#A8323B'],
    shopSigns: [
      { title: 'ইন্ডিয়ান কফি হাউস', subtitle: 'আড্ডা · কফি · কবিরাজি কাটলেট', bg: '#6E261C', fg: '#FFE9A8', border: '#F2BF3C' },
      { title: 'আদর্শ বুক হাউস', subtitle: 'বইপাড়া · নতুন ও পুরাতন বই', bg: '#175478', fg: '#FFF5DA', border: '#F7C948' },
      { title: 'বিদ্যাসাগর গ্রন্থালয়', subtitle: 'পাঠ্যপুস্তক ও উপন্যাস', bg: '#196144', fg: '#FFECAD', border: '#F2BA3A' },
      { title: 'পুঁথি ঘর প্রকাশনী', subtitle: 'স্থাপিত ১৯৪২ · কলেজ স্ট্রিট', bg: '#B02828', fg: '#FFF7DF', border: '#F8CE4E' },
      { title: 'প্যারামাউন্ট শরবত', subtitle: 'ডাব শরবত ও কোকো মালাই', bg: '#186B6B', fg: '#FFF1C8', border: '#F4C542' },
      { title: 'কলেজ স্কয়ার মিষ্টি', subtitle: 'সন্দেশ ও রসগোল্লা', bg: '#C96614', fg: '#FFF8E2', border: '#2E180B' },
    ],
  },
  new_market: {
    id: 'new_market',
    name: 'New Market',
    displayTitle: 'New Market',
    bengaliName: 'নিউ মার্কেট',
    officialName: 'Sir Stuart Hogg Market',
    geographyNote: 'Lindsay Street ↔ Hogg Market Gothic arches',
    unlocked: false,
    comingSoonNote: 'Coming soon — Gothic arcade & bakery district',
    description:
      'Red-brick Victorian Gothic arches, bustling festive awnings, confectionery counters, flower vendors, and crowded shopping arcades.',
    hasTrams: false,
    baseHalfWidth: 4.35,
    curveStrength: 2.8,
    surfaceStyle: 'market_paved',
    archStyle: 'gothic_market',
    skyTop: '#4B8BC6',
    skyHorizon: '#DEE8F0',
    fogColor: '#D7E0E6',
    fogDensity: 0.005,
    sunColor: '#FBF7F1',
    sunIntensity: 1.92,
    hemiSky: '#CEE3F4',
    hemiGround: '#8A847D',
    buildingPalette: ['#C83E2E', '#F2C14E', '#B83227', '#F6E6C6', '#D45735', '#1F7A70', '#E37E2A', '#B52D38'],
    shopSigns: [
      { title: 'নিউ মার্কেট · হগ বাজার', subtitle: 'স্থাপিত ১৮৭৪ · লিন্ডসে স্ট্রিট', bg: '#9E1F24', fg: '#FFF5DA', border: '#F8CE4E' },
      { title: 'নাহুম অ্যান্ড সন্স', subtitle: 'ঐতিহ্যবাহী কেক ও পেস্ট্রি', bg: '#1A5C40', fg: '#FFEBA8', border: '#F4C542' },
      { title: 'জলযোগ মিষ্টান্ন', subtitle: 'নিমকি · রসমালাই · সিঙ্গারা', bg: '#165278', fg: '#FFF4D8', border: '#F2BC3C' },
      { title: 'রঙীন ফুল ও শাড়ি', subtitle: 'নিউ মার্কেট আর্কেড', bg: '#C75818', fg: '#FFF8E4', border: '#F7D052' },
      { title: 'ভিক্টোরিয়া বস্ত্রালয়', subtitle: 'তাঁত ও সিল্ক শাড়ি', bg: '#7D1E42', fg: '#FFEBA8', border: '#F4C542' },
      { title: 'ক্যালকাটা রোলের দোকান', subtitle: 'চিকেন ও এগ রোল', bg: '#206B63', fg: '#FFF4D4', border: '#F2C242' },
    ],
  },
  zakaria_street: {
    id: 'zakaria_street',
    name: 'Zakaria Street',
    displayTitle: 'Zakaria Street',
    bengaliName: 'জাকারিয়া স্ট্রিট',
    officialName: 'Near Nakhoda Masjid',
    geographyNote: 'Chitpur ↔ Zakaria Street Mughlai food lane',
    unlocked: false,
    comingSoonNote: 'Coming soon — lantern-lit Mughlai evening route',
    description:
      'Lantern-lit narrow Mughlai food lane with ornate scalloped arches, brass hanging lamps, kebab counters, and rich evening colours.',
    hasTrams: false,
    baseHalfWidth: 3.55,
    curveStrength: 2.5,
    surfaceStyle: 'cobble_lane',
    archStyle: 'zakaria_arch',
    isEvening: true,
    skyTop: '#335884',
    skyHorizon: '#C9C4CE',
    fogColor: '#B8B7C2',
    fogDensity: 0.0058,
    sunColor: '#F0E6DC',
    sunIntensity: 1.62,
    hemiSky: '#A6BED8',
    hemiGround: '#6E6B68',
    buildingPalette: ['#1B7B6B', '#F0A828', '#C43832', '#F5E1BE', '#246894', '#D96B28', '#8C2D46', '#217E58'],
    shopSigns: [
      { title: 'জাকারিয়া কাবাব ঘর', subtitle: 'গরম শিক কাবাব ও রুমালি রুটি', bg: '#155C45', fg: '#FFEBA3', border: '#F7C848' },
      { title: 'রয়েল বিরিয়ানি হাউস', subtitle: 'চাঁপ · বিরিয়ানি · ফিরনি', bg: '#9C1F2B', fg: '#FFF5DA', border: '#FAD04E' },
      { title: 'আমিনিয়া মিষ্টান্ন', subtitle: 'সেমাই ও শাহি টুকরা', bg: '#164E75', fg: '#FFEBB3', border: '#F4BC38' },
      { title: 'তাসকিন চা ও বাকরখানি', subtitle: 'জাফরান চা · সন্ধ্যার আড্ডা', bg: '#C45B18', fg: '#FFF8E2', border: '#F7C948' },
      { title: 'নখোদা বাজার', subtitle: 'সুগন্ধি মশলা ও লাচ্ছা', bg: '#6E1E4A', fg: '#FFEAA8', border: '#F2C13E' },
      { title: 'সুফিয়ান হালিম কর্নার', subtitle: 'স্পেশাল হালিম ও পায়া', bg: '#18666C', fg: '#FFF3D1', border: '#F4C542' },
    ],
  },
  gariahat: {
    id: 'gariahat',
    name: 'Gariahat',
    displayTitle: 'Gariahat',
    bengaliName: 'গড়িয়াহাট',
    officialName: 'Gariahat Crossing & Market',
    geographyNote: 'Rashbehari Avenue ↔ Gariahat Road junction',
    unlocked: false,
    comingSoonNote: 'Coming soon — bustling South Kolkata saree bazaar',
    description:
      'Vibrant South Kolkata shopping crossing bursting with colourful silk & cotton saree shops, umbrellas, phuchka carts, and lively crowds.',
    hasTrams: true,
    baseHalfWidth: 4.75,
    curveStrength: 3.0,
    surfaceStyle: 'market_paved',
    archStyle: 'saree_bazaar',
    skyTop: '#4386C2',
    skyHorizon: '#DDE7EF',
    fogColor: '#D6DFE6',
    fogDensity: 0.0048,
    sunColor: '#FCF8F2',
    sunIntensity: 1.95,
    hemiSky: '#CCE2F4',
    hemiGround: '#89857E',
    buildingPalette: ['#E8384F', '#F2B426', '#16857E', '#F8E7C2', '#D96424', '#266FA8', '#A8266E', '#2A8F58'],
    shopSigns: [
      { title: 'গড়িয়াহাট শাড়ি মহল', subtitle: 'বালুচরী · জামদানি · তাঁত', bg: '#A81C48', fg: '#FFF5DA', border: '#F8CE4E' },
      { title: 'বেঙ্গল ফুচকা কর্নার', subtitle: 'ঝাল টক জল ও ঘুগনি', bg: '#17664B', fg: '#FFEBA8', border: '#F4C542' },
      { title: 'আদি ঢাকেশ্বরী বস্ত্রালয়', subtitle: 'গড়িয়াহাট মোড় · স্থাপিত ১৯৫৮', bg: '#C4451E', fg: '#FFF7E0', border: '#FAD04E' },
      { title: 'মিলন মিষ্টান্ন ভাণ্ডার', subtitle: 'মিষ্টি দই · নলেন গুড়ের সন্দেশ', bg: '#16527D', fg: '#FFF2CE', border: '#F5BC38' },
      { title: 'রাসবিহারী বাজার', subtitle: 'তাজা মাছ ও সবজি বাজার', bg: '#1B6E68', fg: '#FFF5D8', border: '#F2C13E' },
      { title: 'দক্ষিণ কলকাতা বুকস', subtitle: 'পত্রিকা ও গানের ক্যাসেট', bg: '#D47B14', fg: '#FFF8E2', border: '#2E180B' },
    ],
  },
  park_street: {
    id: 'park_street',
    name: 'Park Street',
    displayTitle: 'Park Street',
    bengaliName: 'পার্ক স্ট্রিট',
    officialName: 'Mother Teresa Sarani',
    geographyNote: 'Chowringhee ↔ Park Street dining promenade',
    unlocked: false,
    comingSoonNote: 'Coming soon — golden twilight avenue with cafe awnings',
    description:
      'Grand golden-twilight avenue lined with heritage European bakeries, curved striped awnings, warm globe lamps, and vintage Ambassador taxis.',
    hasTrams: false,
    baseHalfWidth: 5.0,
    curveStrength: 2.9,
    surfaceStyle: 'market_paved',
    archStyle: 'park_promenade',
    isEvening: true,
    skyTop: '#355D8C',
    skyHorizon: '#CFCAD2',
    fogColor: '#BEBEC8',
    fogDensity: 0.0054,
    sunColor: '#F2EAE0',
    sunIntensity: 1.66,
    hemiSky: '#ACC4DC',
    hemiGround: '#726F6B',
    buildingPalette: ['#F5DEC0', '#1B6D75', '#C84238', '#EBB036', '#266E56', '#D47448', '#2C5C88', '#A63448'],
    shopSigns: [
      { title: 'পার্ক স্ট্রিট বেকারি', subtitle: 'পেস্ট্রি · প্যাটিস · চা', bg: '#8C2232', fg: '#FFEBA8', border: '#F7CC4E' },
      { title: 'ক্লাসিক টি রুম', subtitle: 'কেক ও কফি · স্থাপিত ১৯২৭', bg: '#18546B', fg: '#FFF5DA', border: '#F4C542' },
      { title: 'ম্যারিগোল্ড রেস্তোরাঁ', subtitle: 'চেলো কাবাব ও লাইভ মিউজিক', bg: '#195E44', fg: '#FFECAD', border: '#F2BE42' },
      { title: 'ভিন্টেজ মিউজিক শপ', subtitle: 'রেকর্ড ও ক্যাসেট · পার্ক স্ট্রিট', bg: '#B8541A', fg: '#FFF8E2', border: '#F5CA4E' },
      { title: 'চৌরঙ্গী মিষ্টান্ন', subtitle: 'রসগোল্লা ও মালাই চমচম', bg: '#264E78', fg: '#FFF3D4', border: '#F4C542' },
      { title: 'পার্ক আর্কেড ক্যাফে', subtitle: 'সন্ধ্যার জলখাবার ও কফি', bg: '#7A284C', fg: '#FFEAA8', border: '#F2C13E' },
    ],
  },
  bidhan_sarani: {
    id: 'bidhan_sarani',
    name: 'Bidhan Sarani',
    displayTitle: 'North Kolkata',
    bengaliName: 'উত্তর কলকাতা · বিধান সরণি',
    officialName: 'Cornwallis Street',
    geographyNote: 'Shyambazar ↔ Hatibagan heritage tram corridor',
    unlocked: false,
    comingSoonNote: 'Coming soon — heritage cinema & khorkhori tram route',
    description:
      'North Kolkata heritage avenue with pillared verandahs, emerald khorkhori shutters, cinema halls, sweet shops, and clanging tram lines.',
    hasTrams: true,
    baseHalfWidth: 4.5,
    curveStrength: 3.3,
    surfaceStyle: 'tram_avenue',
    archStyle: 'north_heritage',
    skyTop: '#4A89C4',
    skyHorizon: '#DCE7EF',
    fogColor: '#D6DFE6',
    fogDensity: 0.005,
    sunColor: '#FBF7F0',
    sunIntensity: 1.92,
    hemiSky: '#CBE1F2',
    hemiGround: '#8A867F',
    buildingPalette: ['#EBA822', '#C9382E', '#207C62', '#F5E4BE', '#1E6E8A', '#D96B28', '#9C2B3B', '#2E7D4A'],
    shopSigns: [
      { title: 'হাতিবাগান সিনেমা হল', subtitle: 'ম্যাটিনি · উত্তম-সুচিত্রা', bg: '#9C1E24', fg: '#FFEBA8', border: '#F8CE4E' },
      { title: 'শ্যামবাজার মিষ্টান্ন', subtitle: 'ছানার জিলিপি ও রসগোল্লা', bg: '#155C3D', fg: '#FFF5DA', border: '#F5C43D' },
      { title: 'বিধান সরণি ট্রাম ডিপো', subtitle: 'উত্তর কলকাতা · রুট নং ৫', bg: '#164F7A', fg: '#FFEBB3', border: '#F2BC38' },
      { title: 'উত্তরপাড়া বই ও খাতা', subtitle: 'বিধান সরণি · স্থাপিত ১৯৫১', bg: '#C45818', fg: '#FFF8E2', border: '#F7C948' },
      { title: 'নবীন চা ও তেলেভাজা', subtitle: 'বেগুনি · আলুর চপ · মুড়ি', bg: '#7A1E3E', fg: '#FFE9A8', border: '#F0BD3C' },
      { title: 'ভবতারিণী বস্ত্রালয়', subtitle: 'ধুতি · পাঞ্জাবি · তাঁত শাড়ি', bg: '#1E666B', fg: '#FFF3D1', border: '#F4C542' },
    ],
  },
};
