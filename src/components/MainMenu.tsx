import {
  Play,
  Users,
  MapPin,
  Trophy,
  UtensilsCrossed,
  Settings,
  Volume2,
  VolumeX,
  Flame,
  Siren,
} from 'lucide-react';
import {
  CHARACTERS,
  CharacterId,
  FOOD_LIST,
  GameMode,
  LOCATION_CONFIGS,
  LocationId,
  SavedData,
} from '../game/types';
import { computeMissionStates } from '../game/missions';

interface MainMenuProps {
  selectedCharacter: CharacterId;
  selectedLocation: LocationId;
  saved: SavedData;
  onPlayMode: (mode: GameMode) => void;
  onOpenCharacters: () => void;
  onOpenWorlds: () => void;
  onOpenMissions: () => void;
  onOpenFoodBook: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export function MainMenu({
  selectedCharacter,
  selectedLocation,
  saved,
  onPlayMode,
  onOpenCharacters,
  onOpenWorlds,
  onOpenMissions,
  onOpenFoodBook,
  onOpenSettings,
  onToggleMute,
}: MainMenuProps) {
  const activeChar = CHARACTERS[selectedCharacter];
  const activeLoc = LOCATION_CONFIGS[selectedLocation];
  const missions = computeMissionStates(saved);
  const completedMissionsCount = missions.filter((m) => m.completed).length;
  const discoveredFoodsCount = FOOD_LIST.filter(
    (f) => (saved.collectedFoods[f.id] ?? 0) > 0,
  ).length;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between overflow-y-auto p-4 sm:p-6 md:p-8">
      {/* Subtle left-side scrim so title lockup reads clearly while keeping Bappa & Mili bright on the right */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(22,13,7,0.72) 0%, rgba(22,13,7,0.34) 48%, rgba(22,13,7,0.04) 78%, rgba(22,13,7,0.22) 100%)',
        }}
      />

      {/* Top minimal bar */}
      <header className="relative z-10 flex items-center justify-between gap-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 text-xs text-[#F4E6CC]">
          <span className="font-bangla text-sm text-[#F6C84C]">
            {activeLoc.bengaliName}
          </span>
          <span aria-hidden="true" className="opacity-45">·</span>
          <span className="font-semibold text-[#FFF4DC]">
            {activeLoc.displayTitle ?? activeLoc.name}
          </span>
          <span aria-hidden="true" className="hidden opacity-45 sm:inline">·</span>
          <span className="hidden text-[#D7C2A0] sm:inline">{activeLoc.officialName}</span>
        </div>

        <button
          onClick={onToggleMute}
          aria-label={saved.muted ? 'Unmute audio' : 'Mute audio'}
          className="kolkata-hud-chip pointer-events-auto flex h-10 w-10 items-center justify-center rounded-lg text-[#F6E8CF] transition-colors hover:bg-[#3A2517] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
        >
          {saved.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </header>

      {/* Main focal layout: left dock with three distinct mode cards leaving Bappa & Mili visible on center-right */}
      <main className="relative z-10 my-auto flex w-full max-w-6xl flex-col justify-center py-4 lg:py-0">
        <div className="menu-enter kolkata-panel pointer-events-auto w-full max-w-[660px] rounded-2xl p-5 sm:p-6">
          <p className="text-xs font-medium tracking-wide text-[#E8C882]">
            1990s Kolkata Street Runner · {activeChar.name} &amp;{' '}
            {activeChar.id === 'bappa' ? 'Mili' : 'Bappa'}
          </p>

          <h1
            className="font-bangla mt-1.5 text-4xl font-normal leading-[1.1] text-[#FFE39A] sm:text-5xl"
            style={{ textShadow: '0 3px 0 #7C221B, 0 10px 24px rgba(0,0,0,0.45)' }}
          >
            ধরতে পারলে ধর!
          </h1>

          <p className="font-display mt-1.5 text-xl font-bold tracking-tight text-[#FFF3DA] sm:text-2xl">
            Dhorte Parle Dhoro
          </p>
          <p className="mt-1 text-xs text-[#DFCBA8] sm:text-sm">
            Choose your chase mode and hit the bustling lanes of 1990s Kolkata.
          </p>

          {/* Three Independent Mode Selection Cards */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {/* Mode 1: NORMAL PLAY */}
            <button
              type="button"
              onClick={() => onPlayMode('normal')}
              className="group flex flex-col justify-between rounded-xl border border-[#F4C542]/45 bg-[#3A2413]/90 p-3.5 text-left transition-transform duration-150 hover:scale-[1.015] hover:border-[#FFE39A] hover:bg-[#492D17] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFE39A]"
              style={{ boxShadow: '0 4px 0 rgba(145, 94, 12, 0.72)' }}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[13px] font-bold tracking-wide text-[#FFE39A]">
                    Normal Play
                  </span>
                  <Play className="h-4 w-4 shrink-0 fill-[#F5C52C] text-[#F5C52C] transition-transform group-hover:translate-x-0.5" />
                </div>
                <p className="mt-1 text-[11px] font-semibold text-[#F6D379]">
                  Run. Dodge. Survive.
                </p>
                <p className="mt-1.5 text-[11px] leading-snug text-[#E5D3B3]">
                  Classic endless Kolkata street chase.
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-[#DEC8A2]">
                <span>Best</span>
                <strong className="tabular-nums font-bold text-[#FFE39A]">
                  {saved.highScore.toLocaleString()}
                </strong>
              </div>
            </button>

            {/* Mode 2: KOLKATA FOOD TRAIL */}
            <button
              type="button"
              onClick={() => onPlayMode('food_trail')}
              className="group flex flex-col justify-between rounded-xl border border-[#3AB88B]/50 bg-[#15352C]/92 p-3.5 text-left transition-transform duration-150 hover:scale-[1.015] hover:border-[#7BE8BE] hover:bg-[#1B4438] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7BE8BE]"
              style={{ boxShadow: '0 4px 0 rgba(17, 79, 59, 0.85)' }}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[13px] font-bold tracking-wide text-[#B7F7DE]">
                    Food Trail
                  </span>
                  <Flame className="h-4 w-4 shrink-0 text-[#5CE0A8] transition-transform group-hover:scale-110" />
                </div>
                <p className="mt-1 text-[11px] font-semibold text-[#7BE8BE]">
                  Collect. Complete. Conquer.
                </p>
                <p className="mt-1.5 text-[11px] leading-snug text-[#CFEAE0]">
                  Kolkata street-food mission challenge.
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-[#B8DDD0]">
                <span>Best</span>
                <strong className="tabular-nums font-bold text-[#9EF5D2]">
                  {saved.foodTrailBestCompleted} · {saved.foodTrailHighScore.toLocaleString()}
                </strong>
              </div>
            </button>

            {/* Mode 3: KOLKATA BOSS CHASE */}
            <button
              type="button"
              onClick={() => onPlayMode('boss_chase')}
              className="group flex flex-col justify-between rounded-xl border border-[#D95B4A]/55 bg-[#3D1A18]/92 p-3.5 text-left transition-transform duration-150 hover:scale-[1.015] hover:border-[#FF9D8E] hover:bg-[#4F221F] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF9D8E]"
              style={{ boxShadow: '0 4px 0 rgba(112, 30, 26, 0.88)' }}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-[13px] font-bold tracking-wide text-[#FFD0C8]">
                    Boss Chase
                  </span>
                  <Siren className="h-4 w-4 shrink-0 text-[#FF8A75] transition-transform group-hover:scale-110" />
                </div>
                <p className="mt-1 text-[11px] font-semibold text-[#FFA494]">
                  Outrun Boro Kaku.
                </p>
                <p className="mt-1.5 text-[11px] leading-snug text-[#F0CBC4]">
                  Escape the furious shopkeeper across 1000m.
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-[#E6BEB7]">
                <span>Best</span>
                <strong className="tabular-nums font-bold text-[#FFC0B5]">
                  {saved.bossChaseBestDistance}m · {saved.bossChaseHighScore.toLocaleString()}
                </strong>
              </div>
            </button>
          </div>

          {/* Secondary Navigation Grid */}
          <nav aria-label="Game menu" className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={onOpenCharacters}
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-lg bg-white/[0.06] px-3.5 py-2 text-left text-sm font-semibold text-[#F8EBD2] transition-colors hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <Users className="h-4 w-4 text-[#F4C542]" />
                Characters
              </span>
              <span className="text-[11px] font-normal text-[#CCB590]">{activeChar.name}</span>
            </button>

            <button
              onClick={onOpenWorlds}
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-lg bg-white/[0.06] px-3.5 py-2 text-left text-sm font-semibold text-[#F8EBD2] transition-colors hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <MapPin className="h-4 w-4 text-[#F4C542]" />
                Worlds
              </span>
              <span className="tabular-nums text-[11px] font-normal text-[#CCB590]">1/6</span>
            </button>

            <button
              onClick={onOpenMissions}
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-lg bg-white/[0.06] px-3.5 py-2 text-left text-sm font-semibold text-[#F8EBD2] transition-colors hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <Trophy className="h-4 w-4 text-[#F4C542]" />
                Missions
              </span>
              <span className="tabular-nums text-[11px] font-normal text-[#CCB590]">
                {completedMissionsCount}/{missions.length}
              </span>
            </button>

            <button
              onClick={onOpenFoodBook}
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-lg bg-white/[0.06] px-3.5 py-2 text-left text-sm font-semibold text-[#F8EBD2] transition-colors hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <UtensilsCrossed className="h-4 w-4 text-[#F4C542]" />
                Food Book
              </span>
              <span className="tabular-nums text-[11px] font-normal text-[#CCB590]">
                {discoveredFoodsCount}/{FOOD_LIST.length}
              </span>
            </button>
          </nav>

          <button
            onClick={onOpenSettings}
            className="mt-2 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-[#E8D6B5] transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
          >
            <Settings className="h-4 w-4 text-[#F4C542]" />
            Settings &amp; Controls
          </button>

          {/* Quiet shared stats strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-[#DFC9A4]">
            <span>
              Distance{' '}
              <strong className="tabular-nums font-bold text-[#FFF2D6]">
                {saved.bestDistance} m
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-35">·</span>
            <span>
              Coins{' '}
              <strong className="tabular-nums font-bold text-[#F5C52C]">
                {saved.totalCoins}
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-35">·</span>
            <span>
              Trail Done{' '}
              <strong className="tabular-nums font-bold text-[#7BE8BE]">
                {saved.foodTrailTotalCompleted}
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-35">·</span>
            <span>
              Boss Wins{' '}
              <strong className="tabular-nums font-bold text-[#FFA494]">
                {saved.bossChaseWins}
              </strong>
            </span>
          </div>
        </div>
      </main>

      {/* Bottom slim quiet line */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#F2DFBF]">
        <span className="font-bangla text-sm text-[#FFE29B]">
          খাও • দৌড়াও • পালাও!
        </span>
        <span className="hidden text-[#E4CFA9] sm:inline">
          Arrow Keys / WASD / Swipe to play · All progress saved locally
        </span>
      </footer>
    </div>
  );
}
