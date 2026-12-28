import React, { useRef, useState } from 'react';
import { ArrowLeft, Check, Lock, Play, RotateCw } from 'lucide-react';
import {
  CHARACTERS,
  CharacterId,
  COSTUMES,
  CostumeId,
  isCostumeUnlocked,
  SavedData,
} from '../game/types';
import { CharacterAnimState } from '../game/models/characters';

interface CharacterSelectProps {
  selectedCharacter: CharacterId;
  saved: SavedData;
  onSelect: (id: CharacterId) => void;
  onSelectCostume: (charId: CharacterId, costumeId: CostumeId) => void;
  onRotate: (angleRad: number) => void;
  onDragRotate: (deltaX: number) => void;
  onChangePose: (pose: CharacterAnimState) => void;
  onStartGame: () => void;
  onBack: () => void;
}

export function CharacterSelect({
  selectedCharacter,
  saved,
  onSelect,
  onSelectCostume,
  onRotate,
  onDragRotate,
  onChangePose,
  onStartGame,
  onBack,
}: CharacterSelectProps) {
  const dragXRef = useRef<number | null>(null);
  const [pose, setPose] = useState<CharacterAnimState>('idle');
  const [activeView, setActiveView] = useState<'front' | 'side' | 'back'>('front');
  const current = CHARACTERS[selectedCharacter];
  const costumes = COSTUMES[selectedCharacter];
  const activeCostumeId = saved.selectedCostumes[selectedCharacter] ?? 'classic';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragXRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragXRef.current === null) return;
    const dx = e.clientX - dragXRef.current;
    dragXRef.current = e.clientX;
    onDragRotate(dx);
  };

  const handlePointerUp = () => {
    dragXRef.current = null;
  };

  const handlePose = (nextPose: CharacterAnimState) => {
    setPose(nextPose);
    onChangePose(nextPose);
  };

  const handleView = (view: 'front' | 'side' | 'back', rad: number) => {
    setActiveView(view);
    onRotate(rad);
  };

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6">
      {/* Top minimal bar */}
      <div className="relative z-10 flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="kolkata-hud-chip pointer-events-auto flex min-h-[42px] items-center gap-2 whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-sm font-semibold text-[#F6E8CF] transition-colors hover:bg-[#49301E] focus-visible:outline-2 focus-visible:outline-[#F4C542]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <h2 className="font-display text-lg font-bold text-[#FFE39A] sm:text-xl" style={{ textShadow: '0 2px 10px rgba(0,0,0,0.65)' }}>
          Characters &amp; Costumes
        </h2>

        <div className="kolkata-hud-chip pointer-events-auto hidden items-center gap-1 rounded-lg p-1 sm:flex">
          {(
            [
              { id: 'front', label: 'Front', rad: 0 },
              { id: 'side', label: 'Side', rad: Math.PI / 2 },
              { id: 'back', label: 'Back', rad: Math.PI },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              onClick={() => handleView(v.id, v.rad)}
              className="rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors"
              style={{
                background: activeView === v.id ? '#E5A625' : 'transparent',
                color: activeView === v.id ? '#24150B' : '#F4E4C4',
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main split: unobstructed 3D rotation area + clean right-side inspector dock */}
      <div className="relative z-10 my-2 flex min-h-0 flex-1 flex-col gap-3 lg:flex-row lg:items-center lg:gap-6">
        {/* Interactive 3D drag stage */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="pointer-events-auto flex min-h-[210px] flex-1 cursor-grab flex-col items-center justify-end pb-2 active:cursor-grabbing"
        >
          <div className="kolkata-hud-chip flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs text-[#F2DEC0]">
            <RotateCw className="h-3.5 w-3.5 text-[#F4C542]" />
            <span>Drag to rotate 360°</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            {(
              [
                { id: 'idle', label: 'Idle Pose' },
                { id: 'victory', label: 'Celebrate' },
                { id: 'run', label: 'Sprint' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                onClick={(e) => {
                  e.stopPropagation();
                  handlePose(p.id);
                }}
                className="rounded-md px-3 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  background: pose === p.id ? '#E5A625' : 'rgba(26, 17, 11, 0.78)',
                  color: pose === p.id ? '#24150B' : '#F0DFC0',
                  border: pose === p.id ? '1px solid #FFE39A' : '1px solid rgba(235,186,78,0.28)',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right heritage character & costume panel */}
        <aside className="kolkata-panel panel-enter kolkata-scroll pointer-events-auto max-h-[54vh] w-full overflow-y-auto rounded-2xl p-5 lg:max-h-[82vh] lg:w-[370px] lg:shrink-0">
          {/* Runner Switcher */}
          <div className="grid grid-cols-2 gap-2">
            {(['bappa', 'mili'] as CharacterId[]).map((id) => {
              const char = CHARACTERS[id];
              const isSelected = selectedCharacter === id;
              return (
                <button
                  key={id}
                  onClick={() => onSelect(id)}
                  className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#FFE39A]"
                  style={{
                    background: isSelected ? '#E5A625' : 'rgba(255,255,255,0.06)',
                    color: isSelected ? '#22140A' : '#F6E7C8',
                    border: isSelected
                      ? '1px solid #FFE39A'
                      : '1px solid rgba(235, 186, 78, 0.2)',
                  }}
                >
                  <div>
                    <div className="font-bangla text-lg leading-none">{char.bengaliName}</div>
                    <div className="mt-1 text-xs font-bold">{char.name}</div>
                  </div>
                  {isSelected && <Check className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Personality & Bio */}
          <div className="mt-4 border-b border-white/10 pb-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#E8C882]">
              <span className="font-semibold text-[#FFE39A]">{current.tagline}</span>
              <span aria-hidden="true" className="opacity-45">·</span>
              <span>{current.age}</span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#D6B882]">{current.personality}</p>
            <p className="mt-2 text-xs leading-relaxed text-[#E7D5B6]">
              {current.description}
            </p>
          </div>

          {/* Costume Picker */}
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-semibold text-[#FFE39A]">Outfits</h3>
              <span className="tabular-nums text-[#CBB592]">
                {costumes.filter((c) => isCostumeUnlocked(c, saved)).length}/{costumes.length} unlocked
              </span>
            </div>

            <div className="mt-2.5 space-y-2">
              {costumes.map((costume) => {
                const unlocked = isCostumeUnlocked(costume, saved);
                const selected = activeCostumeId === costume.id;
                return (
                  <button
                    key={costume.id}
                    disabled={!unlocked}
                    onClick={() => unlocked && onSelectCostume(selectedCharacter, costume.id)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#F4C542] disabled:cursor-not-allowed disabled:opacity-65"
                    style={{
                      background: selected
                        ? 'rgba(229, 166, 37, 0.2)'
                        : 'rgba(255, 255, 255, 0.04)',
                      border: selected
                        ? '1px solid #F4C542'
                        : '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    {/* Crisp fabric color swatch */}
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-white/20"
                    >
                      <span
                        className="h-full w-1/2"
                        style={{
                          backgroundColor:
                            costume.id === 'classic'
                              ? current.shirtColor
                              : costume.shirtTint,
                        }}
                      />
                      <span
                        className="h-full w-1/2"
                        style={{
                          backgroundColor:
                            costume.id === 'classic'
                              ? current.bottomColor
                              : costume.bottomTint,
                        }}
                      />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-[#FFF2D6]">
                          {costume.name}
                        </span>
                        <span className="font-bangla text-[11px] text-[#E6C57D]">
                          {costume.bengaliName}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-[11px] text-[#CCB590]">
                        {unlocked ? costume.description : costume.unlockLabel}
                      </span>
                    </span>

                    <span className="shrink-0">
                      {!unlocked ? (
                        <Lock className="h-4 w-4 text-[#B89D76]" />
                      ) : selected ? (
                        <Check className="h-4 w-4 text-[#FFE39A]" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={onStartGame}
            className="mt-5 flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#E5A625] px-6 py-3.5 text-sm font-bold text-[#22140A] transition-transform hover:scale-[1.015] hover:bg-[#F2B83A] active:scale-[0.985]"
            style={{ boxShadow: '0 4px 0 #915E0C' }}
          >
            <Play className="h-4 w-4 fill-current" />
            Run as {current.name}
          </button>
        </aside>
      </div>
    </div>
  );
}
