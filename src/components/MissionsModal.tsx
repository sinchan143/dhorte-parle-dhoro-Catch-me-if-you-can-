import { useState } from 'react';
import { Award, CheckCircle2, Flame, Trophy, X } from 'lucide-react';
import {
  ACHIEVEMENT_DEFS,
  computeDailyStates,
  computeMissionStates,
  getTodayKey,
} from '../game/missions';
import { SavedData } from '../game/types';

interface MissionsModalProps {
  saved: SavedData;
  initialTab?: 'daily' | 'missions' | 'badges' | 'scores';
  onClose: () => void;
}

type MissionFilter = 'all' | 'distance' | 'food' | 'nearmiss' | 'survival';

export function MissionsModal({
  saved,
  initialTab = 'daily',
  onClose,
}: MissionsModalProps) {
  const [tab, setTab] = useState<'daily' | 'missions' | 'badges' | 'scores'>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<MissionFilter>('all');

  const today = getTodayKey();
  const dailies = computeDailyStates(saved, today);
  const missions = computeMissionStates(saved);
  const filteredMissions =
    categoryFilter === 'all'
      ? missions
      : missions.filter((m) => m.category === categoryFilter);

  const dailyDone = dailies.filter((d) => d.completed).length;
  const missionsDone = missions.filter((m) => m.completed).length;
  const badgesDone = saved.unlockedAchievements.length;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6"
      style={{ background: 'rgba(14, 8, 4, 0.78)' }}
    >
      <div className="kolkata-panel panel-enter flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#FFE39A]">
              Missions &amp; Achievements
            </h2>
            <p className="mt-0.5 text-xs text-[#CBB592]">
              Progress and daily challenges are generated and saved locally
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close missions"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#F6E8CF] transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#F4C542]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 gap-1.5 border-b border-white/10 px-5 py-3 sm:px-6">
          {(
            [
              { id: 'daily', label: `Daily (${dailyDone}/3)` },
              { id: 'missions', label: `Missions (${missionsDone}/${missions.length})` },
              { id: 'badges', label: `Badges (${badgesDone}/${ACHIEVEMENT_DEFS.length})` },
              { id: 'scores', label: 'Records' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className="truncate whitespace-nowrap rounded-lg px-2 py-2 text-xs font-bold transition-colors"
              style={{
                background: tab === t.id ? '#E5A625' : 'rgba(255,255,255,0.06)',
                color: tab === t.id ? '#22140A' : '#E8D7BA',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="kolkata-scroll min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {tab === 'daily' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#E8C882]">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Flame className="h-4 w-4 text-[#F4C542]" />
                  Today’s Street Challenges
                </span>
                <span className="tabular-nums text-[#CBB592]">{today}</span>
              </div>

              {dailies.map((d) => (
                <div
                  key={d.id}
                  className="rounded-xl p-4"
                  style={{
                    background: d.completed
                      ? 'rgba(47, 179, 128, 0.14)'
                      : 'rgba(255, 255, 255, 0.05)',
                    border: d.completed
                      ? '1px solid rgba(92, 224, 168, 0.45)'
                      : '1px solid rgba(255, 255, 255, 0.08)',
                  }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-[#FFF2D6]">
                        {d.completed && <CheckCircle2 className="h-4 w-4 text-[#5CE0A8]" />}
                        {d.title}
                      </div>
                      <p className="mt-0.5 text-xs text-[#CCB590]">{d.subtitle}</p>
                    </div>
                    <span className="tabular-nums shrink-0 text-xs font-bold text-[#F5C52C]">
                      +{d.rewardPoints} pts
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-2.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, (d.progress / d.target) * 100)}%`,
                          backgroundColor: d.completed ? '#5CE0A8' : '#E5A625',
                        }}
                      />
                    </div>
                    <span className="tabular-nums text-[11px] text-[#CBB592]">
                      {d.progress}/{d.target}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'missions' && (
            <div>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'distance', label: 'Distance' },
                    { id: 'food', label: 'Food' },
                    { id: 'nearmiss', label: 'Near-Miss' },
                    { id: 'survival', label: 'Survival' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setCategoryFilter(c.id)}
                    className="rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors"
                    style={{
                      background:
                        categoryFilter === c.id
                          ? 'rgba(229, 166, 37, 0.28)'
                          : 'rgba(255,255,255,0.06)',
                      color: categoryFilter === c.id ? '#FFE39A' : '#D7C2A0',
                    }}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2.5">
                {filteredMissions.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl p-3.5"
                    style={{
                      background: m.completed
                        ? 'rgba(47, 179, 128, 0.12)'
                        : 'rgba(255, 255, 255, 0.045)',
                      border: m.completed
                        ? '1px solid rgba(92, 224, 168, 0.35)'
                        : '1px solid rgba(255, 255, 255, 0.07)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-[#FFF2D6]">
                          {m.completed && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5CE0A8]" />
                          )}
                          {m.title}
                        </div>
                        {m.subtitle && (
                          <div className="mt-0.5 text-xs text-[#CBB592]">
                            {m.subtitle}
                          </div>
                        )}
                      </div>
                      <span className="tabular-nums shrink-0 text-xs font-bold text-[#F5C52C]">
                        +{m.rewardPoints}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, (m.progress / m.target) * 100)}%`,
                            backgroundColor: m.completed ? '#5CE0A8' : '#E5A625',
                          }}
                        />
                      </div>
                      <span className="tabular-nums text-[11px] text-[#CBB592]">
                        {m.progress}/{m.target}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'badges' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {ACHIEVEMENT_DEFS.map((a) => {
                const unlocked = saved.unlockedAchievements.includes(a.id);
                return (
                  <div
                    key={a.id}
                    className="flex items-start gap-3 rounded-xl p-4"
                    style={{
                      background: unlocked
                        ? 'rgba(47, 179, 128, 0.14)'
                        : 'rgba(0, 0, 0, 0.25)',
                      border: unlocked
                        ? '1px solid rgba(92, 224, 168, 0.45)'
                        : '1px solid rgba(255, 255, 255, 0.08)',
                    }}
                  >
                    <Award
                      className="mt-0.5 h-5 w-5 shrink-0"
                      style={{ color: unlocked ? '#5CE0A8' : '#85705A' }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="truncate text-sm font-bold text-[#FFE39A]">
                          {a.title}
                        </div>
                        <span className="tabular-nums text-[11px] font-semibold text-[#F5C52C]">
                          +{a.rewardPoints}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#D7C2A0]">{a.subtitle}</p>
                      <div className="mt-1.5 text-[11px] font-semibold">
                        {unlocked ? (
                          <span className="text-[#5CE0A8]">Unlocked</span>
                        ) : (
                          <span className="text-[#A89275]">Locked</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'scores' && (
            <div>
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl bg-black/25 p-3">
                  <div className="text-[11px] text-[#CBB592]">Best Score</div>
                  <div className="tabular-nums font-display mt-0.5 text-xl font-bold text-[#FFE39A]">
                    {saved.highScore.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl bg-black/25 p-3">
                  <div className="text-[11px] text-[#CBB592]">Best Distance</div>
                  <div className="tabular-nums font-display mt-0.5 text-xl font-bold text-[#FFF2D6]">
                    {saved.bestDistance} m
                  </div>
                </div>
                <div className="rounded-xl bg-black/25 p-3">
                  <div className="text-[11px] text-[#CBB592]">Total Food</div>
                  <div className="tabular-nums font-display mt-0.5 text-xl font-bold text-[#F5C52C]">
                    {saved.totalFoods}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                {saved.recentRuns.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#CBB592]">
                    <Trophy className="mx-auto mb-2 h-7 w-7 text-[#E5A625]/70" />
                    No runs recorded yet. Hit Play to chase down your first rosogolla!
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[#CBB592]">
                        <th className="py-2 font-medium">Runner</th>
                        <th className="py-2 font-medium">Score</th>
                        <th className="py-2 font-medium">Dist</th>
                        <th className="py-2 font-medium">Top Dish</th>
                        <th className="py-2 text-right font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {saved.recentRuns.map((run) => (
                        <tr
                          key={run.id}
                          className="border-b border-white/5 text-[#EFE0C4]"
                        >
                          <td className="py-2.5 capitalize">{run.characterId}</td>
                          <td className="tabular-nums py-2.5 font-bold text-[#FFE39A]">
                            {run.score.toLocaleString()}
                          </td>
                          <td className="tabular-nums py-2.5">{run.distance} m</td>
                          <td className="py-2.5">{run.topFoodName}</td>
                          <td className="py-2.5 text-right text-[#CBB592]">{run.date}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
