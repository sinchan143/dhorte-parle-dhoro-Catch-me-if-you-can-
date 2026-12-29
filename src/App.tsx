import { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterSelect } from './components/CharacterSelect';
import { FoodBookModal } from './components/FoodBookModal';
import {
  GameOverModal,
  PauseModal,
  SettingsModal,
} from './components/GameOverlays';
import { GameplayHud } from './components/GameplayHud';
import { MainMenu } from './components/MainMenu';
import { MissionsModal } from './components/MissionsModal';
import { WorldSelectModal } from './components/WorldSelectModal';
import { KolkataAudio } from './game/audio';
import { KolkataRunnerEngine } from './game/engine';
import { CharacterAnimState } from './game/models/characters';
import { loadSavedData, recordRunResult, resetScores, saveData } from './game/storage';
import {
  CharacterId,
  CostumeId,
  GameMode,
  HudSnapshot,
  LOCATION_CONFIGS,
  LocationId,
  SHOPKEEPER_LIST,
} from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KolkataRunnerEngine | null>(null);
  const audioRef = useRef<KolkataAudio | null>(null);
  const savedRef = useRef(loadSavedData());

  const [saved, setSaved] = useState(savedRef.current);
  const [selectedLocation, setSelectedLocation] = useState<LocationId>('dacres_lane');
  const [showWorlds, setShowWorlds] = useState(false);
  const [showMissions, setShowMissions] = useState(false);
  const [showFoodBook, setShowFoodBook] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    screen: 'menu',
    mode: 'normal',
    score: 0,
    bestScore: savedRef.current.highScore,
    distance: 0,
    foodsCollected: 0,
    coins: 0,
    nearMissCount: 0,
    obstaclesDodged: 0,
    speedKmh: 0,
    combo: 0,
    maxCombo: 0,
    scoreMultiplier: 1,
    foodComboLabel: '',
    comboBonusPoints: 0,
    foodCombosCount: 0,
    foodTrail: null,
    foodTrailCompleted: 0,
    bossChase: null,
    chaseDistance: 60,
    chaseIntensity: 0,
    pursuer: SHOPKEEPER_LIST[0],
    activePowerUps: [],
    shieldActive: false,
    protectActive: false,
    topFoodName: 'Rosogolla',
    topFoodPoints: 0,
    isNewHighScore: false,
    caughtReason: '',
    popups: [],
    toastText: '',
    unlockedThisRun: [],
    location: LOCATION_CONFIGS.dacres_lane,
    roadLabel: 'Dacres Lane · James Hickey Sarani',
    characterId: savedRef.current.selectedCharacter,
  });

  // Mount Three.js engine once inside an isolated ref container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new KolkataAudio();
    audio.setVolumes(
      savedRef.current.masterVolume,
      savedRef.current.musicVolume,
      savedRef.current.sfxVolume,
      savedRef.current.muted,
    );
    audioRef.current = audio;

    try {
      const engine = new KolkataRunnerEngine(
        container,
        audio,
        savedRef.current.selectedCharacter,
        savedRef.current.highQuality,
        {
          onHudUpdate: (snapshot) => setHud(snapshot),
          onRunFinished: (summary) => {
            const { next, isNewHighScore, unlockedLabels, bonusPoints } = recordRunResult(
              savedRef.current,
              summary,
            );
            savedRef.current = next;
            setSaved(next);
            return { isNewHighScore, unlockedLabels, bonusPoints };
          },
        },
      );
      // Sync persisted best scores (kept separate per mode) & costumes onto both hero rigs
      engine.setBestScore(savedRef.current.highScore);
      engine.setFoodTrailBestScore(savedRef.current.foodTrailHighScore);
      engine.setBossChaseBestScore(savedRef.current.bossChaseHighScore);
      engine.setCostume('bappa', savedRef.current.selectedCostumes.bappa);
      engine.setCostume('mili', savedRef.current.selectedCostumes.mili);
      engineRef.current = engine;
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : '3D graphics are unavailable in this browser.',
      );
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  const closeAllModals = useCallback(() => {
    setShowWorlds(false);
    setShowMissions(false);
    setShowFoodBook(false);
    setShowSettings(false);
  }, []);

  const handlePlayMode = useCallback(
    (mode: GameMode) => {
      closeAllModals();
      engineRef.current?.setBestScore(savedRef.current.highScore);
      engineRef.current?.setFoodTrailBestScore(savedRef.current.foodTrailHighScore);
      engineRef.current?.setBossChaseBestScore(savedRef.current.bossChaseHighScore);
      engineRef.current?.startGame(mode);
    },
    [closeAllModals],
  );

  const handlePlay = useCallback(() => {
    const activeMode = engineRef.current?.getGameMode() ?? 'normal';
    handlePlayMode(activeMode);
  }, [handlePlayMode]);

  const handleSelectCharacter = useCallback((id: CharacterId) => {
    const next = { ...savedRef.current, selectedCharacter: id };
    savedRef.current = next;
    setSaved(next);
    saveData(next);
    engineRef.current?.setCharacter(id, next.selectedCostumes[id]);
  }, []);

  const handleSelectCostume = useCallback((charId: CharacterId, costumeId: CostumeId) => {
    const next = {
      ...savedRef.current,
      selectedCostumes: {
        ...savedRef.current.selectedCostumes,
        [charId]: costumeId,
      },
    };
    savedRef.current = next;
    setSaved(next);
    saveData(next);
    engineRef.current?.setCostume(charId, costumeId);
  }, []);

  const handleChangePreviewPose = useCallback((pose: CharacterAnimState) => {
    engineRef.current?.setCharacterPreviewPose(pose);
  }, []);

  const handleSelectLocation = useCallback((id: LocationId) => {
    if (!LOCATION_CONFIGS[id].unlocked) return;
    setSelectedLocation(id);
    engineRef.current?.setLocation(id);
  }, []);

  const handleUpdateVolume = useCallback((master: number, music: number, sfx: number, muted: boolean) => {
    const next = { ...savedRef.current, masterVolume: master, musicVolume: music, sfxVolume: sfx, muted };
    savedRef.current = next;
    setSaved(next);
    saveData(next);
    audioRef.current?.setVolumes(master, music, sfx, muted);
  }, []);

  const handleToggleMute = useCallback(() => {
    handleUpdateVolume(
      savedRef.current.masterVolume,
      savedRef.current.musicVolume,
      savedRef.current.sfxVolume,
      !savedRef.current.muted,
    );
  }, [handleUpdateVolume]);

  const handleToggleQuality = useCallback((high: boolean) => {
    const next = { ...savedRef.current, highQuality: high };
    savedRef.current = next;
    setSaved(next);
    saveData(next);
    engineRef.current?.setQuality(high);
  }, []);

  const handleResetScores = useCallback(() => {
    const next = resetScores(savedRef.current);
    savedRef.current = next;
    setSaved(next);
    engineRef.current?.setBestScore(0);
    engineRef.current?.setFoodTrailBestScore(0);
    engineRef.current?.setBossChaseBestScore(0);
    engineRef.current?.setCostume('bappa', 'classic');
    engineRef.current?.setCostume('mili', 'classic');
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#21150D]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Graceful fallback if WebGL is unavailable */}
      {webglError && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#21150D] p-8 text-center">
          <h1 className="font-bangla text-4xl text-[#FFE39A]">ধরতে পারলে ধর!</h1>
          <p className="mt-3 max-w-md text-sm text-[#E5D5B8]">{webglError}</p>
        </div>
      )}

      {/* Semantic DOM Screens Layered Above Canvas */}
      {!webglError && hud.screen === 'menu' && (
        <MainMenu
          selectedCharacter={saved.selectedCharacter}
          selectedLocation={selectedLocation}
          saved={saved}
          onPlayMode={handlePlayMode}
          onOpenCharacters={() => {
            closeAllModals();
            engineRef.current?.setScreen('characters');
          }}
          onOpenWorlds={() => {
            closeAllModals();
            setShowWorlds(true);
          }}
          onOpenMissions={() => {
            closeAllModals();
            setShowMissions(true);
          }}
          onOpenFoodBook={() => {
            closeAllModals();
            setShowFoodBook(true);
          }}
          onOpenSettings={() => {
            closeAllModals();
            setShowSettings(true);
          }}
          onToggleMute={handleToggleMute}
        />
      )}

      {!webglError && hud.screen === 'characters' && (
        <CharacterSelect
          selectedCharacter={saved.selectedCharacter}
          saved={saved}
          onSelect={handleSelectCharacter}
          onSelectCostume={handleSelectCostume}
          onRotate={(a) => engineRef.current?.rotateCharacterPreview(a)}
          onDragRotate={(dx) => engineRef.current?.dragCharacterPreview(dx)}
          onChangePose={handleChangePreviewPose}
          onStartGame={handlePlay}
          onBack={() => engineRef.current?.setScreen('menu')}
        />
      )}

      {!webglError && hud.screen === 'playing' && (
        <GameplayHud
          hud={hud}
          muted={saved.muted}
          onPause={() => engineRef.current?.togglePause()}
          onToggleMute={handleToggleMute}
          onTouchAction={(action) => engineRef.current?.triggerAction(action)}
        />
      )}

      {!webglError && hud.screen === 'paused' && (
        <PauseModal
          saved={saved}
          locationName={hud.location.name}
          mode={hud.mode}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => handlePlayMode(hud.mode)}
          onMainMenu={() => {
            closeAllModals();
            engineRef.current?.setScreen('menu');
          }}
          onUpdateVolume={handleUpdateVolume}
        />
      )}

      {!webglError && hud.screen === 'gameover' && (
        <GameOverModal
          hud={hud}
          saved={saved}
          onRetry={() => handlePlayMode(hud.mode)}
          onMainMenu={() => {
            closeAllModals();
            engineRef.current?.setScreen('menu');
          }}
          onOpenMissions={() => setShowMissions(true)}
        />
      )}

      {showWorlds && (
        <WorldSelectModal
          selectedLocation={selectedLocation}
          onSelectPlayable={handleSelectLocation}
          onPlayDacres={handlePlay}
          onClose={() => setShowWorlds(false)}
        />
      )}

      {showMissions && (
        <MissionsModal saved={saved} onClose={() => setShowMissions(false)} />
      )}

      {showFoodBook && (
        <FoodBookModal saved={saved} onClose={() => setShowFoodBook(false)} />
      )}

      {showSettings && (
        <SettingsModal
          saved={saved}
          onUpdateVolume={handleUpdateVolume}
          onToggleQuality={handleToggleQuality}
          onResetScores={handleResetScores}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
