import { useState } from 'react';
import { Lock, MapPin, Play, TramFront, X } from 'lucide-react';
import { LOCATION_CONFIGS, LocationId, WORLD_SELECT_ORDER } from '../game/types';
import { WORLD_ARTWORK } from './worldArtwork';

interface WorldSelectModalProps {
  selectedLocation: LocationId;
  onSelectPlayable: (id: LocationId) => void;
  onPlayDacres: () => void;
  onClose: () => void;
}

export function WorldSelectModal({
  selectedLocation,
  onSelectPlayable,
  onPlayDacres,
  onClose,
}: WorldSelectModalProps) {
  const [focusedId, setFocusedId] = useState<LocationId>(selectedLocation);
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});
  const focused = LOCATION_CONFIGS[focusedId];
  const focusedImg = WORLD_ARTWORK[focusedId];

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6"
      style={{ background: 'rgba(14, 8, 4, 0.78)' }}
    >
      <div className="kolkata-panel panel-enter flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#FFE39A]">
              Kolkata Streets
            </h2>
            <p className="mt-0.5 text-xs text-[#CBB592]">
              1 playable route · 5 iconic neighbourhoods coming soon
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close world selection"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#F6E8CF] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#F4C542]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body: 6-card grid + selected world preview detail */}
        <div className="kolkata-scroll grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 sm:p-6 lg:grid-cols-12">
          {/* 6 Location Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
            {WORLD_SELECT_ORDER.map((id) => {
              const loc = LOCATION_CONFIGS[id];
              const isFocused = focusedId === id;
              const imgUrl = WORLD_ARTWORK[id];
              const imgFailed = failedImgs[id];
              return (
                <button
                  key={id}
                  onClick={() => {
                    setFocusedId(id);
                    if (loc.unlocked) onSelectPlayable(id);
                  }}
                  className="group relative flex flex-col overflow-hidden rounded-xl text-left transition-transform duration-150 hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
                  style={{
                    background: 'rgba(18, 12, 8, 0.72)',
                    border: isFocused
                      ? '1px solid #F4C542'
                      : '1px solid rgba(255,255,255,0.1)',
                  }}
                >
                  <div
                    className="relative aspect-[16/9] w-full overflow-hidden"
                    style={{
                      background: `linear-gradient(135deg, ${loc.skyTop}, ${loc.skyHorizon})`,
                    }}
                  >
                    {imgUrl && !imgFailed ? (
                      <img
                        src={imgUrl}
                        alt={`1990s ${loc.displayTitle ?? loc.name}, Kolkata street illustration`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImgs((prev) => ({ ...prev, [id]: true }))
                        }
                        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                          loc.unlocked ? '' : 'brightness-[0.72] saturate-[0.78]'
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#FFF2D6]/85">
                        <MapPin className="h-8 w-8" />
                      </div>
                    )}

                    {/* Contrast scrim for clean unboxed bottom text */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(to top, rgba(16,10,6,0.88) 0%, rgba(16,10,6,0.18) 55%, rgba(16,10,6,0.15) 100%)',
                      }}
                    />

                    <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bangla text-xs leading-tight text-[#FFE39A]">
                          {loc.bengaliName}
                        </div>
                        <div className="truncate font-display text-base font-bold leading-tight text-[#FFF6E5]">
                          {loc.displayTitle ?? loc.name}
                        </div>
                      </div>
                      {!loc.unlocked ? (
                        <Lock className="mb-0.5 h-4 w-4 shrink-0 text-[#F2DEC0]" />
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]">
                    <span className="truncate text-[#CBB592]">
                      {loc.unlocked ? 'Playable now' : 'Coming soon'}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-[#E6C57D]">
                      {loc.hasTrams ? (
                        <>
                          <TramFront className="h-3 w-3" />
                          Tram route
                        </>
                      ) : (
                        'Food lane'
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Focused World Showcase Pane */}
          <aside className="flex flex-col justify-between rounded-xl bg-black/25 p-4 lg:col-span-5">
            <div>
              <div
                className="relative aspect-[16/9] w-full overflow-hidden rounded-lg"
                style={{
                  background: `linear-gradient(135deg, ${focused.skyTop}, ${focused.skyHorizon})`,
                }}
              >
                {focusedImg && !failedImgs[focusedId] && (
                  <img
                    src={focusedImg}
                    alt={`${focused.displayTitle ?? focused.name} preview`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImgs((prev) => ({ ...prev, [focusedId]: true }))
                    }
                    className={`h-full w-full object-cover ${
                      focused.unlocked ? '' : 'brightness-[0.78] saturate-[0.82]'
                    }`}
                  />
                )}
              </div>

              <div className="mt-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#E8C882]">
                  <span className="font-bangla text-sm">{focused.bengaliName}</span>
                  <span aria-hidden="true" className="opacity-45">·</span>
                  <span>{focused.officialName}</span>
                </div>
                <h3 className="font-display mt-1 text-2xl font-bold text-[#FFF3DA]">
                  {focused.displayTitle ?? focused.name}
                </h3>
                <p className="mt-1 text-xs text-[#CBB592]">
                  {focused.geographyNote}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#E7D5B6]">
                  {focused.description}
                </p>
              </div>
            </div>

            <div className="mt-5 border-t border-white/10 pt-4">
              {focused.unlocked ? (
                <button
                  onClick={onPlayDacres}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E5A625] py-3 text-sm font-bold text-[#22140A] transition-transform hover:scale-[1.015] hover:bg-[#F2B83A] active:scale-[0.985]"
                  style={{ boxShadow: '0 4px 0 #915E0C' }}
                >
                  <Play className="h-4 w-4 fill-current" />
                  Play {focused.displayTitle ?? focused.name}
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-start gap-2 rounded-lg bg-white/[0.06] px-3.5 py-2.5 text-xs text-[#E6D4B5]">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#E6C57D]" />
                    <span>{focused.comingSoonNote ?? 'Coming soon in a future update.'}</span>
                  </div>
                  <button
                    onClick={onPlayDacres}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.1] py-2.5 text-xs font-semibold text-[#FFE39A] transition-colors hover:bg-white/[0.16]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play Dacres Lane instead
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
