import { useState } from 'react';
import { Award, Home, Keyboard, Play, RotateCcw, Smartphone, Trash2, X } from 'lucide-react';
import { computeMissionStates } from '../game/missions';
import { HudSnapshot, SavedData } from '../game/types';

interface PauseModalProps {
  saved: SavedData;
  locationName: string;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onUpdateVolume: (master: number, music: number, sfx: number, muted: boolean) => void;
}

export function PauseModal({
  saved,
  locationName,
  onResume,
  onRestart,
  onMainMenu,
  onUpdateVolume,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ background: 'rgba(16, 10, 5, 0.74)' }}
    >
      <div className="kolkata-panel panel-enter w-full max-w-md rounded-2xl p-6">
        <h2 className="font-display text-2xl font-bold text-[#FFE39A]">Paused</h2>
        <p className="mt-0.5 text-xs text-[#CBB592]">
          Catch your breath on {locationName}
        </p>

        <div className="mt-5 space-y-4">
          <label className="block">
            <div className="flex justify-between text-xs text-[#F2DEC0]">
              <span>Master Volume</span>
              <span className="tabular-nums">{Math.round(saved.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={saved.masterVolume}
              onChange={(e) =>
                onUpdateVolume(Number(e.target.value), saved.musicVolume, saved.sfxVolume, saved.muted)
              }
              className="kolkata-slider mt-1.5 w-full"
            />
          </label>
          <label className="block">
            <div className="flex justify-between text-xs text-[#F2DEC0]">
              <span>Music &amp; Ambience</span>
              <span className="tabular-nums">{Math.round(saved.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={saved.musicVolume}
              onChange={(e) =>
                onUpdateVolume(saved.masterVolume, Number(e.target.value), saved.sfxVolume, saved.muted)
              }
              className="kolkata-slider mt-1.5 w-full"
            />
          </label>
          <label className="block">
            <div className="flex justify-between text-xs text-[#F2DEC0]">
              <span>Sound Effects</span>
              <span className="tabular-nums">{Math.round(saved.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={saved.sfxVolume}
              onChange={(e) =>
                onUpdateVolume(saved.masterVolume, saved.musicVolume, Number(e.target.value), saved.muted)
              }
              className="kolkata-slider mt-1.5 w-full"
            />
          </label>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={onResume}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E5A625] py-3 text-sm font-bold text-[#22140A] transition-colors hover:bg-[#F2B83A]"
            style={{ boxShadow: '0 3px 0 #915E0C' }}
          >
            <Play className="h-4 w-4 fill-current" />
            Resume
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={onRestart}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.08] py-2.5 text-sm font-semibold text-[#F6E8CF] transition-colors hover:bg-white/[0.14]"
            >
              <RotateCcw className="h-4 w-4" />
              Restart
            </button>
            <button
              onClick={onMainMenu}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.08] py-2.5 text-sm font-semibold text-[#F6E8CF] transition-colors hover:bg-white/[0.14]"
            >
              <Home className="h-4 w-4" />
              Main Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  hud: HudSnapshot;
  saved: SavedData;
  onRetry: () => void;
  onMainMenu: () => void;
  onOpenMissions: () => void;
}

export function GameOverModal({
  hud,
  saved,
  onRetry,
  onMainMenu,
  onOpenMissions,
}: GameOverModalProps) {
  const activeMissions = computeMissionStates(saved)
    .filter((m) => !m.completed)
    .sort((a, b) => b.progress / b.target - a.progress / a.target)
    .slice(0, 2);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-end p-4 sm:p-8"
      style={{ background: 'linear-gradient(to left, rgba(16,9,4,0.82), rgba(16,9,4,0.16))' }}
    >
      <div className="kolkata-panel panel-enter kolkata-scroll max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl p-6">
        <div className="text-xs font-semibold text-[#E8A054]">
          Caught by {hud.pursuer.name} ·{' '}
          <span className="font-bangla">{hud.pursuer.bengaliName}</span>
        </div>
        <h2 className="font-bangla mt-1 text-4xl text-[#FFE39A]">ধরা পড়ে গেছ!</h2>
        <p className="mt-1 text-xs italic text-[#E2D0B2]">
          “{hud.caughtReason || hud.pursuer.catchphrase}”
        </p>

        {hud.isNewHighScore && (
          <div className="mt-3 rounded-lg bg-[#E5A625]/20 px-3 py-1.5 text-xs font-bold text-[#FFD95C]">
            New Personal Record!
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 text-left">
          <div className="rounded-xl bg-black/30 p-3">
            <div className="text-[11px] text-[#CBB592]">Final Score</div>
            <div className="tabular-nums font-display mt-0.5 text-2xl font-bold text-[#FFE39A]">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl bg-black/30 p-3">
            <div className="text-[11px] text-[#CBB592]">Distance Covered</div>
            <div className="tabular-nums font-display mt-0.5 text-2xl font-bold text-[#FFF2D6]">
              {hud.distance} m
            </div>
          </div>
          <div className="rounded-xl bg-black/30 p-3">
            <div className="text-[11px] text-[#CBB592]">Food Collected</div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-[#FFF2D6]">
              {hud.foodsCollected} dishes
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#D7C3A4]">
              Top: {hud.topFoodName}
            </div>
          </div>
          <div className="rounded-xl bg-black/30 p-3">
            <div className="text-[11px] text-[#CBB592]">Near-Miss Bonus</div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-[#F5C52C]">
              {hud.nearMissCount} close {hud.nearMissCount === 1 ? 'call' : 'calls'}
            </div>
            <div className="tabular-nums text-[11px] text-[#D7C3A4]">
              Dodged: {hud.obstaclesDodged} · Max ×{hud.maxCombo}
            </div>
          </div>
        </div>

        {/* Newly unlocked rewards */}
        {hud.unlockedThisRun.length > 0 && (
          <div className="mt-3 space-y-1 rounded-xl bg-[#2FB380]/15 px-3.5 py-2.5 text-xs text-[#C8F7E0]">
            {hud.unlockedThisRun.slice(0, 4).map((lbl) => (
              <div key={lbl} className="flex items-center gap-1.5 font-semibold">
                <Award className="h-3.5 w-3.5 shrink-0 text-[#5CE0A8]" />
                <span>{lbl}</span>
              </div>
            ))}
          </div>
        )}

        {/* Active Mission Progress */}
        {activeMissions.length > 0 && (
          <div className="mt-4 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#E8C882]">Next Missions</span>
              <button
                onClick={onOpenMissions}
                className="font-semibold text-[#FFE39A] hover:underline"
              >
                View all
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {activeMissions.map((m) => (
                <div key={m.id} className="text-xs">
                  <div className="flex items-center justify-between gap-2 text-[#EFE0C4]">
                    <span className="truncate">{m.title}</span>
                    <span className="tabular-nums shrink-0 text-[11px] text-[#CBB592]">
                      {m.progress}/{m.target}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#E5A625]"
                      style={{ width: `${Math.min(100, (m.progress / m.target) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-3 flex justify-between text-[11px] text-[#CBB592]">
          <span className="tabular-nums">Coins +{hud.coins}</span>
          <span className="tabular-nums">Personal Best: {saved.highScore.toLocaleString()}</span>
        </div>

        <div className="mt-5 flex gap-2.5">
          <button
            onClick={onRetry}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#E5A625] py-3 text-sm font-bold text-[#22140A] transition-colors hover:bg-[#F2B83A]"
            style={{ boxShadow: '0 3px 0 #915E0C' }}
          >
            <RotateCcw className="h-4 w-4" />
            Restart
          </button>
          <button
            onClick={onMainMenu}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.08] px-5 py-3 text-sm font-semibold text-[#F6E8CF] transition-colors hover:bg-white/[0.14]"
          >
            <Home className="h-4 w-4" />
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  saved: SavedData;
  onUpdateVolume: (master: number, music: number, sfx: number, muted: boolean) => void;
  onToggleQuality: (high: boolean) => void;
  onResetScores: () => void;
  onClose: () => void;
}

export function SettingsModal({
  saved,
  onUpdateVolume,
  onToggleQuality,
  onResetScores,
  onClose,
}: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ background: 'rgba(14, 8, 4, 0.78)' }}
    >
      <div className="kolkata-panel panel-enter kolkata-scroll max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#FFE39A]">Settings</h2>
            <p className="text-xs text-[#CBB592]">Saved automatically in this browser</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#F6E8CF] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#F4C542]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <label className="block">
            <div className="flex justify-between text-xs text-[#F2DEC0]">
              <span>Master Volume</span>
              <span className="tabular-nums">{Math.round(saved.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={saved.masterVolume}
              onChange={(e) =>
                onUpdateVolume(Number(e.target.value), saved.musicVolume, saved.sfxVolume, saved.muted)
              }
              className="kolkata-slider mt-1.5 w-full"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-xs text-[#F2DEC0]">
              <span>Music &amp; Street Ambience</span>
              <span className="tabular-nums">{Math.round(saved.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={saved.musicVolume}
              onChange={(e) =>
                onUpdateVolume(saved.masterVolume, Number(e.target.value), saved.sfxVolume, saved.muted)
              }
              className="kolkata-slider mt-1.5 w-full"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-xs text-[#F2DEC0]">
              <span>Sound Effects</span>
              <span className="tabular-nums">{Math.round(saved.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={saved.sfxVolume}
              onChange={(e) =>
                onUpdateVolume(saved.masterVolume, saved.musicVolume, Number(e.target.value), saved.muted)
              }
              className="kolkata-slider mt-1.5 w-full"
            />
          </label>

          <div className="flex items-center justify-between rounded-xl bg-black/25 px-4 py-3">
            <div>
              <div className="text-xs font-semibold text-[#FFF2D6]">Mute All Audio</div>
              <div className="text-[11px] text-[#CBB592]">Silence music and sound effects</div>
            </div>
            <button
              onClick={() =>
                onUpdateVolume(saved.masterVolume, saved.musicVolume, saved.sfxVolume, !saved.muted)
              }
              className="rounded-lg px-4 py-1.5 text-xs font-bold transition-colors"
              style={{
                background: saved.muted ? '#B8322E' : '#2E7D58',
                color: '#FFF6E8',
              }}
            >
              {saved.muted ? 'Muted' : 'Sound On'}
            </button>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-black/25 px-4 py-3">
            <div>
              <div className="text-xs font-semibold text-[#FFF2D6]">Graphics Quality</div>
              <div className="text-[11px] text-[#CBB592]">
                Higher shadows &amp; sharper pixel ratio
              </div>
            </div>
            <button
              onClick={() => onToggleQuality(!saved.highQuality)}
              className="rounded-lg px-4 py-1.5 text-xs font-bold transition-colors"
              style={{
                background: saved.highQuality ? '#E5A625' : '#4E4136',
                color: saved.highQuality ? '#22140A' : '#F6E8CF',
              }}
            >
              {saved.highQuality ? 'High' : 'Balanced'}
            </button>
          </div>

          {/* Controls Guide */}
          <div className="rounded-xl bg-black/25 p-4">
            <h3 className="text-xs font-bold text-[#FFE39A]">Controls Guide</h3>
            <div className="mt-3 grid grid-cols-1 gap-3 text-xs text-[#E5D4B6] sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <Keyboard className="mt-0.5 h-4 w-4 shrink-0 text-[#F4C542]" />
                <div>
                  <div className="font-semibold text-[#FFF2D6]">Keyboard</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-[#CBB592]">
                    ← / → or A / D: Switch lane<br />
                    ↑ / W / Space: Jump<br />
                    ↓ / S: Slide · Esc: Pause
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#F4C542]" />
                <div>
                  <div className="font-semibold text-[#FFF2D6]">Mobile / Touch</div>
                  <div className="mt-0.5 text-[11px] leading-relaxed text-[#CBB592]">
                    Swipe left / right to change lane<br />
                    Swipe up to jump, down to slide<br />
                    Or tap on-screen arrow buttons
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Inline Reset Confirmation (no window.confirm) */}
          {!confirmReset ? (
            <button
              onClick={() => setConfirmReset(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold text-[#F0A49B] transition-colors hover:bg-[#4A2520]"
              style={{ border: '1px solid rgba(224, 92, 78, 0.35)' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset Scores &amp; Progress
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#4A2520]/80 px-4 py-2.5 text-xs">
              <span className="text-[#FFDAD5]">Reset all local records?</span>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmReset(false)}
                  className="rounded-md bg-white/10 px-3 py-1 font-semibold text-[#F6E8CF]"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    onResetScores();
                    setConfirmReset(false);
                  }}
                  className="rounded-md bg-[#C8322C] px-3 py-1 font-bold text-white"
                >
                  Confirm
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
