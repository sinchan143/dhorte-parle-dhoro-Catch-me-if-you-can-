import { useState } from 'react';
import { Lock, X } from 'lucide-react';
import { FOOD_LIST, FoodConfig, SavedData } from '../game/types';

interface FoodBookModalProps {
  saved: SavedData;
  onClose: () => void;
}

type FoodFilter = 'all' | 'collected' | 'mishti' | 'savory';

function DishEmblem({ food, discovered }: { food: FoodConfig; discovered: boolean }) {
  const fill = discovered ? food.color : '#3A2B20';
  const stroke = discovered ? '#FFE39A' : '#6A5442';
  return (
    <svg
      viewBox="0 0 64 64"
      className="h-12 w-12 shrink-0"
      aria-hidden="true"
    >
      {/* Sal-leaf / porcelain heritage plate */}
      <circle cx="32" cy="34" r="24" fill="rgba(0,0,0,0.28)" stroke={stroke} strokeWidth="1.6" strokeOpacity="0.6" />
      <circle cx="32" cy="34" r="18" fill="none" stroke={stroke} strokeWidth="0.9" strokeDasharray="3 3" strokeOpacity="0.45" />

      {food.id === 'rosogolla' && (
        <>
          <circle cx="26" cy="36" r="8" fill={fill} />
          <circle cx="39" cy="34" r="7.5" fill={fill} opacity="0.92" />
          <circle cx="32" cy="25" r="7" fill={fill} opacity="0.96" />
        </>
      )}
      {food.id === 'sandesh' && (
        <>
          <rect x="19" y="27" width="26" height="14" rx="5" fill={fill} />
          <circle cx="32" cy="34" r="3" fill={discovered ? '#B83228' : '#4E3B2C'} />
        </>
      )}
      {food.id === 'mishti_doi' && (
        <>
          <path d="M20 28 H44 L40 44 H24 Z" fill={fill} />
          <ellipse cx="32" cy="28" rx="12" ry="4" fill={discovered ? '#F3DFBE' : '#574333'} />
        </>
      )}
      {food.id === 'phuchka' && (
        <>
          <circle cx="24" cy="37" r="7" fill={fill} />
          <circle cx="40" cy="37" r="7" fill={fill} />
          <circle cx="32" cy="26" r="7" fill={fill} />
          <circle cx="32" cy="24" r="2.6" fill={discovered ? '#4E7C3A' : '#4E3B2C'} />
        </>
      )}
      {food.id === 'jhalmuri' && (
        <path d="M32 16 L46 44 H18 Z" fill={fill} stroke={stroke} strokeWidth="1" />
      )}
      {food.id === 'kachuri' && (
        <>
          <ellipse cx="29" cy="34" rx="11" ry="8" fill={fill} />
          <ellipse cx="39" cy="38" rx="8" ry="6" fill={discovered ? '#E0A44A' : '#4E3B2C'} />
        </>
      )}
      {food.id === 'telebhaja' && (
        <>
          <ellipse cx="26" cy="36" rx="8" ry="11" transform="rotate(-18 26 36)" fill={fill} />
          <ellipse cx="38" cy="34" rx="7" ry="10" transform="rotate(14 38 34)" fill={discovered ? '#D9822B' : '#4E3B2C'} />
        </>
      )}
      {food.id === 'ghugni' && (
        <>
          <path d="M16 32 Q32 50 48 32 Z" fill={discovered ? '#6B4226' : '#3C2D22'} />
          <ellipse cx="32" cy="32" rx="16" ry="5.5" fill={fill} />
        </>
      )}
      {food.id === 'kathi_roll' && (
        <g transform="rotate(-24 32 34)">
          <rect x="14" y="27" width="36" height="13" rx="6" fill={fill} />
          <rect x="28" y="27" width="16" height="13" rx="2" fill={discovered ? '#F8EFE2' : '#4E3B2C'} />
        </g>
      )}
      {(food.id === 'fish_fry' || food.id === 'kabiraji_cutlet') && (
        <path d="M16 35 L32 21 L48 35 L32 45 Z" fill={fill} stroke={stroke} strokeWidth="1.2" />
      )}
      {food.id === 'sweets_box' && (
        <>
          <rect x="18" y="24" width="28" height="20" rx="3" fill={fill} />
          <rect x="30" y="24" width="4" height="20" fill={discovered ? '#F4C542' : '#574333'} />
          <rect x="18" y="32" width="28" height="4" fill={discovered ? '#F4C542' : '#574333'} />
        </>
      )}
    </svg>
  );
}

export function FoodBookModal({ saved, onClose }: FoodBookModalProps) {
  const [filter, setFilter] = useState<FoodFilter>('all');
  const discoveredCount = FOOD_LIST.filter(
    (f) => (saved.collectedFoods[f.id] ?? 0) > 0,
  ).length;
  const pct = Math.round((discoveredCount / FOOD_LIST.length) * 100);

  const visibleFoods = FOOD_LIST.filter((f) => {
    const found = (saved.collectedFoods[f.id] ?? 0) > 0;
    if (filter === 'collected') return found;
    if (filter === 'mishti') return f.category === 'mishti' || f.category === 'rare';
    if (filter === 'savory') return f.category === 'savory';
    return true;
  });

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6"
      style={{ background: 'rgba(14, 8, 4, 0.78)' }}
    >
      <div className="kolkata-panel panel-enter flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#FFE39A]">
              Kolkata Food Collection Book
            </h2>
            <p className="mt-0.5 text-xs text-[#CBB592]">
              <span className="tabular-nums font-semibold text-[#F4C542]">
                {discoveredCount}/{FOOD_LIST.length}
              </span>{' '}
              dishes discovered ({pct}%) · {saved.totalFoods} total snacks tasted
            </p>
            <div className="mt-2 h-1.5 w-60 max-w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-[#E5A625] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close food book"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#F6E8CF] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#F4C542]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-5 py-3 sm:px-6">
          {(
            [
              { id: 'all', label: 'All Dishes' },
              { id: 'collected', label: `Discovered (${discoveredCount})` },
              { id: 'mishti', label: 'Mishti & Rare' },
              { id: 'savory', label: 'Savory Street Snacks' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className="whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors"
              style={{
                background: filter === tab.id ? '#E5A625' : 'rgba(255,255,255,0.06)',
                color: filter === tab.id ? '#22140A' : '#E8D7BA',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Grid */}
        <div className="kolkata-scroll min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {visibleFoods.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#CBB592]">
              No dishes discovered in this category yet. Hit Play on Dacres Lane to collect your first plate!
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleFoods.map((food) => {
                const count = saved.collectedFoods[food.id] ?? 0;
                const discovered = count > 0;
                return (
                  <article
                    key={food.id}
                    className="flex flex-col justify-between rounded-xl p-4"
                    style={{
                      background: discovered
                        ? 'rgba(255, 255, 255, 0.055)'
                        : 'rgba(0, 0, 0, 0.25)',
                      border: discovered
                        ? food.rare
                          ? '1px solid rgba(244, 197, 66, 0.55)'
                          : '1px solid rgba(235, 186, 78, 0.22)'
                        : '1px solid rgba(255, 255, 255, 0.07)',
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <DishEmblem food={food} discovered={discovered} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate font-display text-base font-bold text-[#FFF2D6]">
                            {discovered ? food.name : 'Undiscovered Dish'}
                          </h3>
                          {!discovered && <Lock className="h-3.5 w-3.5 shrink-0 text-[#9E876C]" />}
                        </div>
                        <div className="font-bangla text-xs text-[#E8C57B]">
                          {discovered ? food.bengaliName : 'অজানা খাবার'}
                        </div>
                        <div className="mt-1 text-[11px] text-[#CBB592]">
                          <span className="capitalize">{food.category}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="tabular-nums">{food.points} pts</span>
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-[#E2D0B2]">
                      {discovered ? food.description : food.discoveryHint}
                    </p>

                    <div className="mt-3 border-t border-white/10 pt-2 text-[11px] text-[#CBB592]">
                      {discovered ? (
                        <span className="tabular-nums font-semibold text-[#5CE0A8]">
                          Collected {count} {count === 1 ? 'time' : 'times'}
                        </span>
                      ) : (
                        <span>Not yet collected</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
