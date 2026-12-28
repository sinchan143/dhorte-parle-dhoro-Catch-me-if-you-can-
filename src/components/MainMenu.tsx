import {
  Play,
  Users,
  MapPin,
  Trophy,
  UtensilsCrossed,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CHARACTERS,
  CharacterId,
  FOOD_LIST,
  LOCATION_CONFIGS,
  LocationId,
  SavedData,
} from '../game/types';
import { computeMissionStates } from '../game/missions';

interface MainMenuProps {
  selectedCharacter: CharacterId;
  selectedLocation: LocationId;
  saved: SavedData;
  onPlay: () => void;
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
  onPlay,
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
      {/* Subtle left-side scrim so title lockup reads effortlessly while keeping Bappa & Mili bright on the right */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(22,13,7,0.72) 0%, rgba(22,13,7,0.34) 44%, rgba(22,13,7,0.04) 76%, rgba(22,13,7,0.22) 100%)',
        }}
      />

      {/* Top minimal bar */}
      <header className="relative z-10 flex items-center justify-between gap-4">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 text-xs text-[#F4E6CC]">
          <span className="font-bangla text-sm text-[#F6C84C]">
            {activeLoc.bengaliName}
          </span>
          <span aria-hidden="true" className="opacity-45">·</span>
          <span className="font-semibold text-[#FFF4DC]">{activeLoc.displayTitle ?? activeLoc.name}</span>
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

      {/* Main focal layout: editorial left dock leaving Bappa & Mili brightly unobstructed on center-right */}
      <main className="relative z-10 my-auto flex w-full max-w-6xl flex-col justify-center py-4 lg:py-0">
        <div className="menu-enter kolkata-panel pointer-events-auto w-full max-w-[440px] rounded-2xl p-6 sm:p-7">
          <p className="text-xs font-medium tracking-wider text-[#E8C882]">
            1990s Kolkata Street Runner · {activeChar.name} &amp; {activeChar.id === 'bappa' ? 'Mili' : 'Bappa'}
          </p>

          <h1
            className="font-bangla mt-2 text-5xl font-normal leading-[1.1] text-[#FFE39A] sm:text-[54px]"
            style={{ textShadow: '0 3px 0 #7C221B, 0 10px 24px rgba(0,0,0,0.45)' }}
          >
            ধরতে পারলে ধর!
          </h1>

          <p className="font-display mt-2 text-2xl font-bold tracking-tight text-[#FFF3DA]">
            Dhorte Parle Dhoro
          </p>
          <p className="mt-1 text-sm text-[#DFCBA8]">
            The Great Kolkata Street Chase — dodge trams, snatch hot snacks, and outrun angry shopkeepers.
          </p>

          {/* Primary Play Action */}
          <button
            onClick={onPlay}
            className="mt-5 flex w-full items-center justify-center gap-2.5 whitespace-nowrap rounded-xl bg-[#E5A625] px-8 py-3.5 text-base font-bold text-[#22140A] transition-transform duration-150 hover:scale-[1.015] hover:bg-[#F2B83A] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFE39A]"
            style={{ boxShadow: '0 4px 0 #915E0C' }}
          >
            <Play className="h-5 w-5 fill-current" />
            Play
          </button>

          {/* Secondary Navigation Grid (all wired, zero placeholders) */}
          <nav
            aria-label="Game menu"
            className="mt-4 grid grid-cols-2 gap-2"
          >
            <button
              onClick={onOpenCharacters}
              className="flex min-h-[46px] items-center justify-between gap-2 rounded-lg bg-white/[0.06] px-3.5 py-2.5 text-left text-sm font-semibold text-[#F8EBD2] transition-colors hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <Users className="h-4 w-4 text-[#F4C542]" />
                Characters
              </span>
              <span className="text-[11px] font-normal text-[#CCB590]">{activeChar.name}</span>
            </button>

            <button
              onClick={onOpenWorlds}
              className="flex min-h-[46px] items-center justify-between gap-2 rounded-lg bg-white/[0.06] px-3.5 py-2.5 text-left text-sm font-semibold text-[#F8EBD2] transition-colors hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <MapPin className="h-4 w-4 text-[#F4C542]" />
                Worlds
              </span>
              <span className="tabular-nums text-[11px] font-normal text-[#CCB590]">1/6</span>
            </button>

            <button
              onClick={onOpenMissions}
              className="flex min-h-[46px] items-center justify-between gap-2 rounded-lg bg-white/[0.06] px-3.5 py-2.5 text-left text-sm font-semibold text-[#F8EBD2] transition-colors hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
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
              className="flex min-h-[46px] items-center justify-between gap-2 rounded-lg bg-white/[0.06] px-3.5 py-2.5 text-left text-sm font-semibold text-[#F8EBD2] transition-colors hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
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
            className="mt-2 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-[#E8D6B5] transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
          >
            <Settings className="h-4 w-4 text-[#F4C542]" />
            Settings &amp; Controls
          </button>

          {/* Quiet record summary hairline divider */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5 text-xs text-[#DFC9A4]">
            <span>
              Best Score{' '}
              <strong className="tabular-nums font-bold text-[#FFE39A]">
                {saved.highScore.toLocaleString()}
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-35">·</span>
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
