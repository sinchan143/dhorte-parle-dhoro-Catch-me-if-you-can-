import { Check, Pause, Volume2, VolumeX, Magnet, Shield, ShieldCheck, Zap, Sparkles } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameplayHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onTouchAction: (action: 'left' | 'right' | 'jump' | 'slide') => void;
}

export function GameplayHud({
  hud,
  muted,
  onPause,
  onToggleMute,
  onTouchAction,
}: GameplayHudProps) {
  const dangerLevel =
    hud.chaseDistance < 32 ? 'danger' : hud.chaseDistance < 55 ? 'close' : 'safe';
  const meterColor =
    dangerLevel === 'danger' ? '#E05246' : dangerLevel === 'close' ? '#E8A438' : '#57B874';

  const getPowerIcon = (id: string) => {
    if (id === 'magnet') return <Magnet className="h-3.5 w-3.5" />;
    if (id === 'shield') return <Shield className="h-3.5 w-3.5" />;
    if (id === 'protect') return <ShieldCheck className="h-3.5 w-3.5" />;
    if (id === 'speed') return <Zap className="h-3.5 w-3.5" />;
    return <Sparkles className="h-3.5 w-3.5" />;
  };

  const speedBoostActive = hud.activePowerUps.some((p) => p.id === 'speed');
  const protectActive = hud.protectActive;
  const beatingRecord = hud.score > 0 && hud.score >= hud.bestScore && hud.bestScore > 0;
  const vignetteOpacity =
    hud.chaseIntensity > 0.45 ? Math.min(0.46, (hud.chaseIntensity - 0.45) * 0.82) : 0;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3.5 sm:p-5">
      {/* Subtle diegetic edge vignette when shopkeeper is dangerously close */}
      {vignetteOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 transition-opacity duration-200"
          style={{
            opacity: vignetteOpacity,
            background:
              'radial-gradient(ellipse at center, rgba(168, 32, 24, 0) 56%, rgba(168, 32, 24, 0.85) 100%)',
          }}
        />
      )}

      {/* Golden speed-boost edge glow */}
      {speedBoostActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(244, 180, 42, 0) 64%, rgba(244, 168, 34, 0.34) 100%)',
          }}
        />
      )}

      {/* Emerald Safe-Guard aura glow */}
      {protectActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(47, 179, 128, 0) 64%, rgba(47, 179, 128, 0.34) 100%)',
          }}
        />
      )}

      {/* Top HUD Bar */}
      <div className="relative z-10 flex items-start justify-between gap-2.5">
        {/* Top-Left: Score, Best Score, Distance, Food & Coins */}
        <div className="kolkata-hud-chip rounded-xl px-3.5 py-2.5 sm:px-4">
          <div className="flex items-baseline gap-2">
            <span className="tabular-nums font-display text-2xl font-bold leading-none text-[#FFE39A] sm:text-3xl">
              {hud.score.toLocaleString()}
            </span>
            {hud.scoreMultiplier > 1 && (
              <span className="tabular-nums text-xs font-bold text-[#F5C52C]">
                ×{hud.scoreMultiplier}
              </span>
            )}
          </div>

          <div className="mt-1 flex items-center gap-2 text-[11px] text-[#D9C4A0]">
            <span>
              {beatingRecord ? (
                <strong className="font-semibold text-[#5CE0A8]">New Record</strong>
              ) : (
                <>
                  Best{' '}
                  <strong className="tabular-nums font-semibold text-[#F6E3B6]">
                    {hud.bestScore.toLocaleString()}
                  </strong>
                </>
              )}
            </span>
            <span aria-hidden="true" className="opacity-40">·</span>
            <span className="tabular-nums font-semibold text-[#FFF0CE]">{hud.distance} m</span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#E6D4B4]">
            <span className="tabular-nums">Food {hud.foodsCollected}</span>
            <span aria-hidden="true" className="opacity-40">·</span>
            <span className="tabular-nums text-[#F5C52C]">Coins {hud.coins}</span>
            {hud.combo >= 3 && (
              <>
                <span aria-hidden="true" className="opacity-40">·</span>
                <span className="font-bold text-[#FFD24C]">Streak ×{hud.combo}</span>
              </>
            )}
          </div>

          {hud.nearMissCount > 0 && (
            <div className="mt-0.5 text-[10px] font-medium text-[#F6DA93]">
              <span className="tabular-nums">{hud.nearMissCount}</span> close{' '}
              {hud.nearMissCount === 1 ? 'call' : 'calls'}
            </div>
          )}
        </div>

        {/* Top-Center: Shopkeeper Chase Meter + Street Landmark */}
        <div className="hidden flex-col items-center gap-1.5 sm:flex">
          <div
            className="kolkata-hud-chip flex min-w-[216px] flex-col items-center rounded-xl px-4 py-2"
            style={{
              borderColor:
                dangerLevel === 'danger'
                  ? 'rgba(224, 82, 70, 0.72)'
                  : 'rgba(235, 186, 78, 0.3)',
            }}
          >
            <div className="flex w-full items-center justify-between text-xs">
              <span className="font-semibold text-[#F6E6C6]">{hud.pursuer.name}</span>
              <span className="font-bangla text-[#F4C542]">{hud.pursuer.bengaliName}</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${Math.max(8, Math.min(100, 100 - hud.chaseDistance))}%`,
                  backgroundColor: meterColor,
                }}
              />
            </div>
            <div className="mt-1 flex w-full items-center justify-between text-[11px] text-[#D7C3A4]">
              <span>
                {dangerLevel === 'danger'
                  ? 'Very close!'
                  : dangerLevel === 'close'
                    ? 'Chasing hard'
                    : 'Safe lead'}
              </span>
              <span className="tabular-nums">{hud.speedKmh} km/h</span>
            </div>
          </div>
          <div className="kolkata-hud-chip rounded-md px-3 py-0.5 text-[11px] font-medium tracking-wide text-[#F4D99B]">
            {hud.roadLabel}
          </div>

          {hud.mode === 'food_trail' && hud.foodTrail && (
            <div
              className="mt-0.5 rounded-xl border border-[#3AB88B]/55 px-3.5 py-2 text-[#E5FAF2]"
              style={{ background: 'rgba(18, 48, 39, 0.9)' }}
            >
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="font-semibold text-[#7BE8BE]">
                  Food Trail {hud.foodTrail.stageIndex} · {hud.foodTrail.title}
                </span>
                <span className="tabular-nums text-[#B7E9D6]">
                  Done {hud.foodTrail.completedThisRun}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-3">
                {hud.foodTrail.targets.map((target) => (
                  <div
                    key={target.foodId}
                    className={`flex items-center gap-1.5 text-xs ${
                      target.collected ? 'text-[#7BE8BE] line-through opacity-85' : 'text-[#F4FAF7]'
                    }`}
                  >
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                      style={{
                        borderColor: target.collected ? '#5CE0A8' : target.color,
                        backgroundColor: target.collected ? '#248F68' : 'transparent',
                      }}
                    >
                      {target.collected ? (
                        <Check className="h-2.5 w-2.5 text-white" />
                      ) : (
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: target.color }}
                        />
                      )}
                    </span>
                    <span className="whitespace-nowrap font-medium">{target.name}</span>
                  </div>
                ))}
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[#B7E9D6]">
                <span className="font-bangla text-[11px] text-[#9EF5D2]">
                  {hud.foodTrail.bengaliTitle}
                </span>
                <span className="tabular-nums">
                  +{hud.foodTrail.bonusPoints} · {hud.foodTrail.rewardPowerUpName}
                </span>
              </div>
            </div>
          )}
          {hud.mode === 'boss_chase' && hud.bossChase && (
            <div
              className="mt-0.5 min-w-[272px] rounded-xl border border-[#D95B4A]/60 px-3.5 py-2 text-[#FBE8E5]"
              style={{ background: 'rgba(54, 19, 17, 0.92)' }}
            >
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="font-semibold text-[#FFC0B5]">
                  {hud.bossChase.bossName} ·{' '}
                  <span className="font-bangla font-normal text-[#FFD9CE]">
                    {hud.bossChase.bossBengaliName}
                  </span>
                </span>
                <span className="tabular-nums font-semibold text-[#FFA494]">
                  Wave {hud.bossChase.waveIndex}/4
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-3 text-[10px] text-[#F0CBC4]">
                <span>{hud.bossChase.waveLabel}</span>
                <span className="tabular-nums font-semibold text-[#FFE39A]">
                  {Math.min(hud.distance, hud.bossChase.targetDistance)}/{hud.bossChase.targetDistance} m
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${Math.max(0, Math.min(100, hud.bossChase.progressPct))}%`,
                    background: 'linear-gradient(90deg, #E86A4A 0%, #F5C52C 100%)',
                  }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-3 text-[10px] text-[#E6BEB7]">
                <span className="tabular-nums">
                  Intensity{' '}
                  <strong className="text-[#FF9D8E]">{hud.bossChase.intensityPct}%</strong>
                </span>
                <span className="tabular-nums">
                  Escapes{' '}
                  <strong className="text-[#FFE39A]">{hud.bossChase.escapesCount}</strong>
                </span>
              </div>
              <p className="mt-1 truncate text-[10px] italic text-[#FFD9CE]/90">
                “{hud.bossChase.line}”
              </p>
            </div>
          )}
        </div>

        {/* Top-Right: Audio/Pause + Active Power-Ups */}
        <div className="flex flex-col items-end gap-2">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="kolkata-hud-chip flex h-10 w-10 items-center justify-center rounded-lg text-[#F6E8CF] transition-colors hover:bg-[#49301E] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              onClick={onPause}
              aria-label="Pause game"
              className="kolkata-hud-chip flex h-10 w-10 items-center justify-center rounded-lg text-[#F6E8CF] transition-colors hover:bg-[#49301E] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {hud.activePowerUps.map((pu) => (
            <div
              key={pu.id}
              className="kolkata-hud-chip flex w-36 flex-col gap-1 rounded-lg px-2.5 py-1.5"
              style={{ borderColor: pu.color }}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#F8EBCE]">
                <span className="flex items-center gap-1" style={{ color: pu.color }}>
                  {getPowerIcon(pu.id)}
                  {pu.name}
                </span>
                <span className="tabular-nums">{pu.remaining.toFixed(1)}s</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(0, Math.min(100, (pu.remaining / pu.duration) * 100))}%`,
                    backgroundColor: pu.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Compact mobile Food Trail progress banner (only during Food Trail mode) */}
      {hud.mode === 'food_trail' && hud.foodTrail && (
        <div
          className="relative z-10 mx-auto mt-1.5 w-full max-w-sm rounded-xl border border-[#3AB88B]/55 px-3 py-1.5 text-[#E5FAF2] sm:hidden"
          style={{ background: 'rgba(18, 48, 39, 0.92)' }}
        >
          <div className="flex items-center justify-between text-[10px] text-[#9EF5D2]">
            <span className="font-semibold">
              Trail {hud.foodTrail.stageIndex} · {hud.foodTrail.title}
            </span>
            <span className="tabular-nums">+{hud.foodTrail.bonusPoints}</span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            {hud.foodTrail.targets.map((target) => (
              <div
                key={target.foodId}
                className={`flex items-center gap-1 text-[11px] ${
                  target.collected ? 'text-[#7BE8BE] line-through opacity-80' : 'text-[#F4FAF7]'
                }`}
              >
                <span
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border"
                  style={{
                    borderColor: target.collected ? '#5CE0A8' : target.color,
                    backgroundColor: target.collected ? '#248F68' : 'transparent',
                  }}
                >
                  {target.collected && <Check className="h-2.5 w-2.5 text-white" />}
                </span>
                <span className="truncate font-medium">{target.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compact mobile Boss Chase banner (only during Boss Chase mode) */}
      {hud.mode === 'boss_chase' && hud.bossChase && (
        <div
          className="relative z-10 mx-auto mt-1.5 w-full max-w-sm rounded-xl border border-[#D95B4A]/60 px-3 py-1.5 text-[#FBE8E5] sm:hidden"
          style={{ background: 'rgba(54, 19, 17, 0.93)' }}
        >
          <div className="flex items-center justify-between text-[10px] text-[#FFC0B5]">
            <span className="font-semibold">
              {hud.bossChase.bossName} · Wave {hud.bossChase.waveIndex}/4
            </span>
            <span className="tabular-nums text-[#FFE39A]">
              {Math.min(hud.distance, hud.bossChase.targetDistance)}/{hud.bossChase.targetDistance}m
            </span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${Math.max(0, Math.min(100, hud.bossChase.progressPct))}%`,
                background: 'linear-gradient(90deg, #E86A4A 0%, #F5C52C 100%)',
              }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[#E6BEB7]">
            <span className="truncate italic text-[#FFD9CE]/90">“{hud.bossChase.line}”</span>
            <span className="tabular-nums shrink-0">
              {hud.bossChase.intensityPct}% · {hud.bossChase.escapesCount} esc
            </span>
          </div>
        </div>
      )}

      {/* Dynamic Center Food Combo / Escape Surge Banner */}
      {(hud.foodComboLabel || hud.toastText) && (
        <div className="pointer-events-none fixed left-1/2 top-28 z-20 -translate-x-1/2 text-center">
          {hud.foodComboLabel && (
            <div
              className="popup-float rounded-lg px-4 py-1.5 text-sm font-bold text-[#FFE39A] md:text-base"
              style={{
                background: 'rgba(138, 42, 22, 0.92)',
                border: '1px solid #F5C52C',
                boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
              }}
            >
              {hud.foodComboLabel}
            </div>
          )}
          {hud.toastText && (
            <div
              className="mt-1.5 rounded-lg px-3.5 py-1 text-xs font-semibold text-[#C8F7E0]"
              style={{
                background: 'rgba(22, 82, 56, 0.92)',
                border: '1px solid rgba(47, 179, 128, 0.82)',
              }}
            >
              {hud.toastText}
            </div>
          )}
        </div>
      )}

      {/* Floating 3D-to-2D Food Score Popups */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {hud.popups.map((p) => (
          <div
            key={p.id}
            className="popup-float absolute text-center"
            style={{
              left: `${p.screenX}%`,
              top: `${p.screenY}%`,
            }}
          >
            <div
              className="whitespace-nowrap text-base font-bold md:text-lg"
              style={{
                color: p.color,
                textShadow: '0 2px 6px rgba(0,0,0,0.85)',
              }}
            >
              {p.text}
            </div>
            {p.subtext && (
              <div
                className="text-xs font-semibold text-[#FFE39A]"
                style={{ textShadow: '0 2px 5px rgba(0,0,0,0.9)' }}
              >
                {p.subtext}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Bottom slim keyboard hint / accessible mobile touch arrows */}
      <div className="relative z-10 flex items-end justify-between">
        <div
          className="hidden rounded-md px-3 py-1.5 text-[11px] text-[#E5D4B6] md:block"
          style={{ background: 'rgba(24, 16, 10, 0.62)' }}
        >
          ← → Lane · ↑ / Space Jump · ↓ Slide · Esc Pause
        </div>

        <div className="pointer-events-auto mx-auto flex items-center gap-2.5 md:hidden">
          {(
            [
              { action: 'left', glyph: '←', label: 'Move left' },
              { action: 'slide', glyph: '↓', label: 'Slide' },
              { action: 'jump', glyph: '↑', label: 'Jump' },
              { action: 'right', glyph: '→', label: 'Move right' },
            ] as const
          ).map((btn) => (
            <button
              key={btn.action}
              aria-label={btn.label}
              onClick={() => onTouchAction(btn.action)}
              className="kolkata-hud-chip flex h-12 w-12 items-center justify-center rounded-xl text-lg font-bold text-[#FFE39A] active:scale-95"
            >
              {btn.glyph}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
