import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ASSET_MANIFEST,
  GltfAnimationController,
  KolkataAssetLoader,
} from './assets/assetLoader';
import { KolkataAudio } from './audio';
import {
  ArticulatedCharacter,
  CharacterAnimState,
  createBossShopkeeper,
  createPlayableCharacter,
  createShopkeeper,
} from './models/characters';
import {
  createStreetSegment,
  disposeStreetSegment,
  StreetSegmentHandle,
} from './models/environment';
import { createCoinModel, createFoodModel, createPowerUpModel } from './models/foods';
import { buildObstacleEntity, ObstacleEntity, ObstacleKind } from './models/obstacles';
import { PedestrianActor } from './models/pedestrians';
import { createSkyBackdropForColors, createTextureLibrary, TextureLibrary } from './textures';
import {
  getLaneOffset,
  getStreetLandmarkLabel,
  sampleRoad,
  SEGMENT_LEN,
  SEGMENTS_VISIBLE,
} from './world/roadSpline';
import { buildFoodTrailHudState, getFoodTrailChallenge } from './foodTrail';
import {
  BOSS_CHASE_TARGET_DISTANCE,
  BOSS_NARROW_ESCAPE_LINES,
  BOSS_PROFILE,
  BOSS_STUMBLE_LINES,
  buildBossChaseHudState,
  evaluateBossEscapeAchievements,
  getBossWaveForDistance,
} from './bossChase';
import {
  ActivePowerUpState,
  CharacterId,
  COSTUMES,
  CostumeId,
  FOOD_LIST,
  FoodConfig,
  FoodId,
  GameMode,
  GameScreen,
  HudSnapshot,
  LANE_WIDTH,
  LOCATION_CONFIGS,
  LocationId,
  POWERUPS,
  PowerUpId,
  RunSummaryPayload,
  ScorePopup,
  SHOPKEEPER_LIST,
  ShopkeeperConfig,
} from './types';

interface CollectibleItem {
  kind: 'food' | 'coin' | 'powerup';
  food?: FoodConfig;
  powerUp?: PowerUpId;
  mesh: THREE.Group;
  lane: number;
  baseY: number;
  phase: number;
  active: boolean;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface RingPulse {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface SpeedStreak {
  mesh: THREE.Mesh;
  side: number;
  baseY: number;
  speed: number;
  z: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunFinished: (summary: RunSummaryPayload) => {
    isNewHighScore: boolean;
    unlockedLabels: string[];
    bonusPoints: number;
  };
}

// Module-scope pre-allocated math helpers (zero GC in render loop)
const _v3 = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) ?? '');
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export class KolkataRunnerEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private audio: KolkataAudio;
  private assetLoader: KolkataAssetLoader;
  private isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private texLib!: TextureLibrary;
  private pmremGenerator!: THREE.PMREMGenerator;

  private worldGroup!: THREE.Group;
  private segments: Map<number, StreetSegmentHandle> = new Map();
  private chunkPedestrians: PedestrianActor[] = [];
  private obstacles: Array<
    ObstacleEntity & {
      sPos: number;
      crossOffset: number;
      nearMissAwarded?: boolean;
      enginePlayed?: boolean;
      beaconRef?: THREE.Mesh | null;
    }
  > = [];
  private obstaclePool: Map<ObstacleKind, Array<ObstacleEntity & { beaconRef?: THREE.Mesh | null }>> = new Map();
  private lastWindowMinIdx = Number.NaN;
  private collectibles: Array<CollectibleItem & { sPos: number; magnetPull?: boolean }> = [];
  private collectingAnims: Array<{
    mesh: THREE.Group;
    age: number;
    duration: number;
    startScale: number;
    startY: number;
    startX: number;
    startZ: number;
  }> = [];
  private lastCoinPopupAt = -1;
  private particles: BurstParticle[] = [];
  private ringPulses: RingPulse[] = [];
  private speedStreaks: SpeedStreak[] = [];
  private dustMotes!: THREE.Points;
  private portraitFill!: THREE.DirectionalLight;
  private portraitRim!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private customSkyTex: THREE.CanvasTexture | null = null;
  private maxAniso = 1;

  private playerRig!: ArticulatedCharacter;
  private menuCompanionRig: ArticulatedCharacter | null = null;
  private playerGltfCtrl: GltfAnimationController | null = null;
  private playerGltfObj: THREE.Object3D | null = null;
  private playerShieldMesh!: THREE.Mesh;
  private playerProtectMesh!: THREE.Mesh;
  private shopkeeperRigs: Map<string, ArticulatedCharacter> = new Map();
  private shopkeeperGltfCtrls: Map<string, GltfAnimationController> = new Map();
  private bossShopkeeperRig!: ArticulatedCharacter;
  private activeShopkeeperRig!: ArticulatedCharacter;
  private activePursuer: ShopkeeperConfig = SHOPKEEPER_LIST[0];

  private locationId: LocationId = 'dacres_lane';
  private characterId: CharacterId = 'bappa';
  private costumeId: CostumeId = 'classic';
  private companionCostumeId: CostumeId = 'classic';
  private gameMode: GameMode = 'normal';
  private bestScore = 0;
  private foodTrailBestScore = 0;
  private bossChaseBestScore = 0;
  private screen: GameScreen = 'menu';

  private frameId = 0;
  private isDisposed = false;
  private lastFrameTimeMs = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;

  // Player Physics & Input State
  private currentLane = 1; // 0 = left, 1 = center, 2 = right
  private playerX = 0;
  private playerY = 0;
  private playerVelY = 0;
  private isJumping = false;
  private landingTimer = 0;
  private slideTimer = 0;
  private stumbleTimer = 0;
  private invulnTimer = 0;
  private coyoteTimer = 0;
  private queuedVertAction: 'jump' | 'slide' | null = null;
  private queuedVertTimer = 0;

  // Gameplay Progression State
  private speed = 13.2;
  private distance = 0;
  private score = 0;
  private foodsCollected = 0;
  private coins = 0;
  private nearMissCount = 0;
  private obstaclesDodged = 0;
  private nearMissFovKick = 0;
  private landingCamDip = 0;
  private collectFovPulse = 0;
  private shoutCooldown = 0;
  private ambientCueTimer = 4.5;
  private dodgeStreak = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private comboBonusPoints = 0;
  private foodCombosCount = 0;
  private powerUpsUsed = 0;
  private foodCatHistory: Array<'sweet' | 'savory'> = [];
  private foodComboLabel = '';
  private foodComboTimer = 0;
  private toastText = '';
  private toastTimer = 0;
  private unlockedThisRun: string[] = [];
  private foodCounts: Partial<Record<FoodId, number>> = {};
  private chaseDistance = 60; // 0 = caught, 100 = far away
  private topFoodName = 'Rosogolla';
  private topFoodPoints = 0;
  private isNewHighScore = false;
  private caughtReason = '';
  private lastMultiplier = 1;
  private victoryBurstTimer = 0;
  private trailStageIndex = 1;
  private trailCollected: Set<FoodId> = new Set();
  private trailCompletedThisRun = 0;
  private trailFoodsSinceTarget = 0;
  private bossWaveIndex = 1;
  private bossEscapesCount = 0;
  private bossNarrowEscapes = 0;
  private bossStumbles = 0;
  private bossVictory = false;
  private bossLine: string = BOSS_PROFILE.catchLine;
  private bossAchievements: string[] = [];
  private camLookTarget = new THREE.Vector3(0, 1.05, -13.5);
  private camBaseX = 0;
  private camBaseY = 3.25;
  private camBaseZ = 5.65;
  private static readonly EMPTY_POPUPS: Array<{
    id: number;
    text: string;
    subtext?: string;
    color: string;
    screenX: number;
    screenY: number;
  }> = [];

  // Active Power-Ups
  private magnetTimer = 0;
  private shieldTimer = 0;
  private speedBoostTimer = 0;
  private doubleTimer = 0;
  private protectTimer = 0;

  // Spawner & Floating Popups
  private spawnSCursor = 26;
  private obstacleSeed = 0;
  private lastPatternId = '';
  private hitstopTimer = 0;
  private popupIdSeq = 1;
  private popups: Array<ScorePopup & { worldPos: THREE.Vector3; age: number }> = [];
  private playerLateralOffset = 0;
  private currentRoadLabel = 'Dacres Lane · James Hickey Sarani';

  // Character Select Turntable
  private charPreviewYaw = 0.25;
  private targetCharPreviewYaw = 0.25;
  private charPreviewPose: CharacterAnimState = 'idle';

  // Bound event listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private touchStartX = 0;
  private touchStartY = 0;
  private onTouchStartBound: (e: TouchEvent) => void;
  private onTouchEndBound: (e: TouchEvent) => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  // Camera shake
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private highQuality = true;

  constructor(
    container: HTMLElement,
    audio: KolkataAudio,
    initialChar: CharacterId,
    highQuality: boolean,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.audio = audio;
    this.assetLoader = new KolkataAssetLoader();
    this.characterId = initialChar;
    this.highQuality = highQuality;
    this.callbacks = callbacks;
    this.isSoftwareGl = false;

    this.onResizeBound = this.handleResize.bind(this);
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onTouchStartBound = this.handleTouchStart.bind(this);
    this.onTouchEndBound = this.handleTouchEnd.bind(this);
    this.onContextLostBound = (e: Event) => e.preventDefault();
    this.onContextRestoredBound = () => this.renderer.compile(this.scene, this.camera);

    this.initScene();
    this.attachEvents();
    this.emitHud();
    this.lastFrameTimeMs = performance.now();
    this.startLoop();
  }

  private initScene(): void {
    const loc = LOCATION_CONFIGS[this.locationId];
    const width = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight || 720);

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.highQuality,
      powerPreference: 'high-performance',
    });
    this.isSoftwareGl = isSoftwareRenderer(this.renderer.getContext());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, this.highQuality ? 2 : 1.25),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.highQuality;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(width, height);
    this.container.appendChild(this.renderer.domElement);

    const maxAniso = Math.max(1, this.renderer.capabilities.getMaxAnisotropy());
    this.maxAniso = maxAniso;
    this.texLib = createTextureLibrary(maxAniso);

    this.scene = new THREE.Scene();
    this.applyLocationAtmosphere(loc);

    // Studio environment map for crisp chrome/brass/glass reflections (controlled intensity prevents washout!)
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envScene = new RoomEnvironment();
    this.scene.environment = this.pmremGenerator.fromScene(envScene, 0.04).texture;
    this.scene.environmentIntensity = 0.48;
    envScene.dispose();

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.15, 220);
    this.camera.position.set(0, 3.25, 5.65);
    this.camBaseX = 0;
    this.camBaseY = 3.25;
    this.camBaseZ = 5.65;

    // Clean neutral daylight-balanced lighting rig (natural shadows & authentic colours, zero yellow cast)
    this.hemiLight = new THREE.HemisphereLight(loc.hemiSky, loc.hemiGround, loc.isEvening ? 0.68 : 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(loc.sunColor, loc.sunIntensity);
    this.sunLight.position.set(16, 26, 18);
    this.sunLight.castShadow = !this.isSoftwareGl && this.highQuality;
    const shadowSize = !this.isSoftwareGl && this.highQuality ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    this.sunLight.shadow.camera.left = -18;
    this.sunLight.shadow.camera.right = 18;
    this.sunLight.shadow.camera.top = 18;
    this.sunLight.shadow.camera.bottom = -18;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    const rim = new THREE.DirectionalLight('#F2F6FA', 0.34);
    rim.position.set(-10, 10, -24);
    this.scene.add(rim);

    // Gentle neutral-white front fill light keeps character faces natural & clearly visible
    this.portraitFill = new THREE.DirectionalLight('#F8FAFC', 0.38);
    this.portraitFill.position.set(0, 1.8, 6.0);
    this.scene.add(this.portraitFill);

    // Subtle neutral rim light separates hair & woven clothing in portrait view without yellow tint
    this.portraitRim = new THREE.DirectionalLight('#EEF3F8', 0.0);
    this.portraitRim.position.set(-2.6, 2.4, -2.8);
    this.scene.add(this.portraitRim);

    // Curved Kolkata street world root shifted relative to current traveled distance
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);
    this.rebuildStreetWindow(0);

    // Build all 3 humorous shopkeeper rigs up front for instant switching
    SHOPKEEPER_LIST.forEach((sk) => {
      const rig = createShopkeeper(sk.id, this.texLib);
      rig.root.rotation.y = Math.PI; // Facing -Z down the lane!
      rig.root.visible = false;
      this.scene.add(rig.root);
      this.shopkeeperRigs.set(sk.id, rig);
      void this.tryAttachGltfShopkeeper(sk.id, rig);
    });
    this.activePursuer = SHOPKEEPER_LIST[0];
    this.activeShopkeeperRig = this.shopkeeperRigs.get(this.activePursuer.id)!;
    this.activeShopkeeperRig.root.visible = true;

    // Dedicated imposing Boss Shopkeeper rig ("Boro Kaku") used strictly in Boss Chase mode
    this.bossShopkeeperRig = createBossShopkeeper(this.texLib);
    this.bossShopkeeperRig.root.rotation.y = Math.PI;
    this.bossShopkeeperRig.root.visible = false;
    this.scene.add(this.bossShopkeeperRig.root);
    this.activeShopkeeperRig.root.position.set(1.05, 0, 2.25);

    // Build initial player character
    this.buildPlayerRig(this.characterId);

    // Pre-allocate pooled burst particles (zero GC)
    const pGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < 48; i++) {
      const pMat = new THREE.MeshBasicMaterial({ color: '#FFE066', transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(pGeo, pMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.5 });
    }

    // Pre-allocate pooled shockwave rings for foods, power-ups, near-misses & impacts
    const ringGeo = new THREE.TorusGeometry(0.45, 0.045, 8, 28);
    for (let i = 0; i < 12; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: '#FFE066',
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, rMat);
      mesh.rotation.x = Math.PI / 2;
      mesh.visible = false;
      this.scene.add(mesh);
      this.ringPulses.push({ mesh, life: 0, maxLife: 0.45, maxScale: 2.2 });
    }

    // Subtle edge motion streaks visible only during speed boosts or peak sprint
    const streakGeo = new THREE.BoxGeometry(0.032, 0.032, 2.8);
    for (let i = 0; i < 10; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#FFF3CC' : '#FFD466',
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(streakGeo, sMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.speedStreaks.push({
        mesh,
        side: i % 2 === 0 ? -1 : 1,
        baseY: 0.9 + (i % 5) * 0.42,
        speed: 22 + (i % 3) * 7,
        z: -4 - i * 2.2,
      });
    }

    // Subtle upper-air sunlight motes (kept high above road so foreground stays razor sharp!)
    const moteCount = this.isSoftwareGl ? 24 : 56;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * 18;
      motePositions[i * 3 + 1] = 2.2 + Math.random() * 5.2;
      motePositions[i * 3 + 2] = -Math.random() * 34 + 3;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: '#FFE6A8',
      size: 0.075,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustMotes = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.dustMotes);

    // Seed initial street props for lively main menu backdrop
    this.populateMenuBackdrop();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildPlayerRig(id: CharacterId): void {
    if (this.playerGltfCtrl) {
      this.playerGltfCtrl.dispose();
      this.playerGltfCtrl = null;
    }
    if (this.playerGltfObj) {
      this.playerRig?.root.remove(this.playerGltfObj);
      this.playerGltfObj = null;
    }
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
    }
    this.playerRig = createPlayableCharacter(id, this.texLib);
    this.applyCostumeToRig(this.playerRig, id, this.costumeId);
    this.playerRig.root.rotation.y = Math.PI; // Run toward -Z
    this.scene.add(this.playerRig.root);

    // Build companion rig (the other hero) so BOTH Bappa & Mili shine together on the Main Menu!
    if (this.menuCompanionRig) {
      this.scene.remove(this.menuCompanionRig.root);
      this.menuCompanionRig = null;
    }
    const partnerId: CharacterId = id === 'bappa' ? 'mili' : 'bappa';
    this.menuCompanionRig = createPlayableCharacter(partnerId, this.texLib);
    this.applyCostumeToRig(this.menuCompanionRig, partnerId, this.companionCostumeId);
    this.menuCompanionRig.root.visible = this.screen === 'menu';
    this.menuCompanionRig.root.position.set(0.95, 0, 0.35);
    this.menuCompanionRig.root.rotation.y = -0.28;
    this.scene.add(this.menuCompanionRig.root);

    // Translucent golden-blue protective Shield halo attached around player
    this.playerShieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 16, 12),
      new THREE.MeshBasicMaterial({
        color: '#4DA3F0',
        transparent: true,
        opacity: 0.24,
        wireframe: true,
        depthWrite: false,
      }),
    );
    this.playerShieldMesh.position.y = 0.82;
    this.playerShieldMesh.visible = false;
    this.playerRig.root.add(this.playerShieldMesh);

    // Emerald-gold Safe Guard protection halo attached around player
    this.playerProtectMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.045, 8, 28),
      new THREE.MeshBasicMaterial({
        color: '#2FB380',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    this.playerProtectMesh.rotation.x = Math.PI / 2;
    this.playerProtectMesh.position.y = 0.82;
    this.playerProtectMesh.visible = false;
    this.playerRig.root.add(this.playerProtectMesh);

    void this.tryAttachGltfCharacter(id, this.playerRig);
  }

  private async tryAttachGltfCharacter(id: CharacterId, rig: ArticulatedCharacter): Promise<void> {
    const url = ASSET_MANIFEST.characters?.[id];
    if (!url) return;
    const loaded = await this.assetLoader.loadNormalized(url, 1.44);
    if (!loaded || this.isDisposed || this.characterId !== id || this.playerRig !== rig) return;

    rig.bodyPivot.visible = false;
    this.playerGltfObj = loaded.scene;
    rig.root.add(loaded.scene);
    const ctrl = new GltfAnimationController(loaded.scene, loaded.animations);
    if (ctrl.hasClips) {
      this.playerGltfCtrl = ctrl;
    } else {
      ctrl.dispose();
    }
  }

  private async tryAttachGltfShopkeeper(id: ShopkeeperConfig['id'], rig: ArticulatedCharacter): Promise<void> {
    const url = ASSET_MANIFEST.shopkeepers?.[id];
    if (!url) return;
    const loaded = await this.assetLoader.loadNormalized(url, 1.66);
    if (!loaded || this.isDisposed) return;

    rig.bodyPivot.visible = false;
    rig.root.add(loaded.scene);
    const ctrl = new GltfAnimationController(loaded.scene, loaded.animations);
    if (ctrl.hasClips) {
      this.shopkeeperGltfCtrls.set(id, ctrl);
    } else {
      ctrl.dispose();
    }
  }

  private applyLocationAtmosphere(loc: typeof LOCATION_CONFIGS.dacres_lane): void {
    if (this.customSkyTex) {
      this.customSkyTex.dispose();
      this.customSkyTex = null;
    }
    this.customSkyTex = createSkyBackdropForColors(
      loc.skyTop,
      loc.skyHorizon,
      this.maxAniso,
      Boolean(loc.isEvening),
    );
    this.scene.background = this.customSkyTex;
    // Linear distant fog: crystal-clear foreground & mid-street (0-62m), natural skyline perspective!
    this.scene.fog = new THREE.Fog(loc.fogColor, 62, 195);
    if (this.hemiLight) {
      this.hemiLight.color.set(loc.hemiSky);
      this.hemiLight.groundColor.set(loc.hemiGround);
      this.hemiLight.intensity = loc.isEvening ? 0.68 : 0.78;
    }
    if (this.sunLight) {
      this.sunLight.color.set(loc.sunColor);
      this.sunLight.intensity = loc.sunIntensity;
    }
    this.currentRoadLabel = getStreetLandmarkLabel(this.distance, loc);
  }

  private clearStreetSegments(): void {
    this.segments.forEach((seg) => {
      this.worldGroup.remove(seg.group);
      disposeStreetSegment(seg);
    });
    this.segments.clear();
    this.chunkPedestrians = [];
  }

  private rebuildStreetWindow(currentS: number): void {
    this.clearStreetSegments();
    const loc = LOCATION_CONFIGS[this.locationId];
    const startIdx = Math.floor(currentS / SEGMENT_LEN) - 2;
    const endIdx = startIdx + SEGMENTS_VISIBLE;
    for (let idx = startIdx; idx <= endIdx; idx++) {
      const seg = createStreetSegment(idx, loc, this.texLib, this.maxAniso);
      this.worldGroup.add(seg.group);
      this.segments.set(idx, seg);
      this.chunkPedestrians.push(...seg.pedestrians);
    }
    const curSp = sampleRoad(currentS, loc);
    this.worldGroup.position.set(-curSp.x, 0, currentS);
  }

  private updateStreetWindow(currentS: number): void {
    const loc = LOCATION_CONFIGS[this.locationId];
    const minIdx = Math.floor(currentS / SEGMENT_LEN) - 2;
    const maxIdx = minIdx + SEGMENTS_VISIBLE;

    if (minIdx !== this.lastWindowMinIdx) {
      this.lastWindowMinIdx = minIdx;
      let dirty = false;
      // Remove segments safely behind camera
      for (const [idx, seg] of this.segments.entries()) {
        if (idx < minIdx) {
          this.worldGroup.remove(seg.group);
          disposeStreetSegment(seg);
          this.segments.delete(idx);
          dirty = true;
        }
      }
      // Spawn seamless segments ahead along the curve
      for (let idx = minIdx; idx <= maxIdx; idx++) {
        if (!this.segments.has(idx)) {
          const seg = createStreetSegment(idx, loc, this.texLib, this.maxAniso);
          this.worldGroup.add(seg.group);
          this.segments.set(idx, seg);
          dirty = true;
        }
      }
      if (dirty) {
        this.chunkPedestrians.length = 0;
        this.segments.forEach((s) => {
          for (let i = 0; i < s.pedestrians.length; i++) {
            this.chunkPedestrians.push(s.pedestrians[i]);
          }
        });
      }
    }

    const curSp = sampleRoad(currentS, loc);
    this.worldGroup.position.set(-curSp.x, 0, currentS);
  }

  private populateMenuBackdrop(): void {
    this.clearDynamicEntities();
    const loc = LOCATION_CONFIGS[this.locationId];
    this.rebuildStreetWindow(0);

    // Place period-appropriate iconic vehicles along the real curving street!
    if (loc.hasTrams) {
      const tram = buildObstacleEntity('tram', this.texLib, 0);
      const tsp = sampleRoad(38, loc);
      tram.group.position.set(tsp.x, 0, -38);
      tram.group.rotation.y = tsp.yaw;
      this.worldGroup.add(tram.group);
      this.obstacles.push({ ...tram, sPos: 38, crossOffset: 0 });
    } else {
      const rick = buildObstacleEntity('hand_rickshaw', this.texLib, 0);
      const rsp = sampleRoad(22, loc);
      rick.group.position.set(rsp.x + getLaneOffset(0, 22, loc), 0, -22);
      rick.group.rotation.y = rsp.yaw;
      this.worldGroup.add(rick.group);
      this.obstacles.push({ ...rick, sPos: 22, crossOffset: 0 });
    }

    const taxi = buildObstacleEntity('taxi', this.texLib, 1);
    const txSp = sampleRoad(30, loc);
    taxi.group.position.set(txSp.x + getLaneOffset(2, 30, loc), 0, -30);
    taxi.group.rotation.y = txSp.yaw;
    this.worldGroup.add(taxi.group);
    this.obstacles.push({ ...taxi, sPos: 30, crossOffset: 0 });

    // Tempting Bengali sweets along the curved lane
    this.spawnFoodItem(0, 14, 0.52, FOOD_LIST[0]); // Rosogolla
    this.spawnFoodItem(2, 11, 0.52, FOOD_LIST[4]); // Phuchka
  }

  private releaseObstacle(
    obs: ObstacleEntity & {
      beaconRef?: THREE.Mesh | null;
      nearMissAwarded?: boolean;
      enginePlayed?: boolean;
    },
  ): void {
    this.worldGroup.remove(obs.group);
    let bucket = this.obstaclePool.get(obs.kind);
    if (!bucket) {
      bucket = [];
      this.obstaclePool.set(obs.kind, bucket);
    }
    if (bucket.length < 4) {
      obs.active = true;
      obs.hornPlayed = false;
      obs.nearMissAwarded = false;
      obs.enginePlayed = false;
      obs.moveSpeed = obs.baseMoveSpeed;
      bucket.push(obs);
    } else {
      obs.group.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose();
          if (Array.isArray(m.material)) {
            for (let i = 0; i < m.material.length; i++) {
              if (m.material[i] && !m.material[i].userData?.shared) m.material[i].dispose();
            }
          } else if (m.material && !m.material.userData?.shared) {
            m.material.dispose();
          }
        }
      });
    }
  }

  private clearDynamicEntities(): void {
    for (let i = 0; i < this.obstacles.length; i++) {
      this.releaseObstacle(this.obstacles[i]);
    }
    this.obstacles.length = 0;
    for (let i = 0; i < this.collectibles.length; i++) {
      this.worldGroup.remove(this.collectibles[i].mesh);
    }
    this.collectibles.length = 0;
    for (let i = 0; i < this.collectingAnims.length; i++) {
      this.worldGroup.remove(this.collectingAnims[i].mesh);
    }
    this.collectingAnims.length = 0;
    this.lastCoinPopupAt = -1;
    this.popups.length = 0;
    this.lastWindowMinIdx = Number.NaN;
  }

  public setLocation(id: LocationId): void {
    if (this.locationId === id) return;
    this.locationId = id;
    this.distance = 0;
    const loc = LOCATION_CONFIGS[id];
    this.applyLocationAtmosphere(loc);
    this.populateMenuBackdrop();
    this.emitHud();
  }

  /** Safely tints clothing fabric materials ONLY (zero touch to skin, eyes, or hair geometry). */
  private applyCostumeToRig(rig: ArticulatedCharacter, id: CharacterId, costumeId: CostumeId): void {
    const cfg = COSTUMES[id].find((c) => c.id === costumeId) ?? COSTUMES[id][0];
    const shirtMap = id === 'mili' ? this.texLib.fabricMiliKurta : this.texLib.fabricBappaShirt;
    const bottomMap = id === 'bappa' ? this.texLib.fabricShortsTwill : null;
    const seen = new Set<THREE.Material>();

    rig.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
        seen.add(m);
        if (m.map === shirtMap) {
          m.color.set(cfg.shirtTint);
        } else if (bottomMap && m.map === bottomMap) {
          m.color.set(cfg.bottomTint);
        } else if (m.userData.baseHex === undefined) {
          const hex = '#' + m.color.getHexString().toUpperCase();
          m.userData.baseHex = hex;
          if (id === 'mili' && hex === '#1F3354') {
            m.userData.slot = 'bottom';
            m.color.set(cfg.bottomTint);
          } else if (hex === '#C8322C' || hex === '#C4282E') {
            m.userData.slot = 'shoe';
            m.color.set(cfg.shoeTint);
          } else if ((id === 'mili' && hex === '#A41E24') || (id === 'bappa' && hex === '#F6E8C8')) {
            m.userData.slot = 'trim';
            m.color.set(cfg.trimTint);
          }
        } else if (m.userData.slot === 'bottom') {
          m.color.set(cfg.bottomTint);
        } else if (m.userData.slot === 'shoe') {
          m.color.set(cfg.shoeTint);
        } else if (m.userData.slot === 'trim') {
          m.color.set(cfg.trimTint);
        }
      }
    });
  }

  public setCostume(charId: CharacterId, costumeId: CostumeId): void {
    if (charId === this.characterId) {
      this.costumeId = costumeId;
      if (this.playerRig) this.applyCostumeToRig(this.playerRig, charId, costumeId);
    } else {
      this.companionCostumeId = costumeId;
      if (this.menuCompanionRig) this.applyCostumeToRig(this.menuCompanionRig, charId, costumeId);
    }
  }

  public setBestScore(score: number): void {
    this.bestScore = Math.max(0, Math.round(score));
  }

  public setFoodTrailBestScore(score: number): void {
    this.foodTrailBestScore = Math.max(0, Math.round(score));
  }

  public setBossChaseBestScore(score: number): void {
    this.bossChaseBestScore = Math.max(0, Math.round(score));
  }

  public getGameMode(): GameMode {
    return this.gameMode;
  }

  public setCharacterPreviewPose(pose: CharacterAnimState): void {
    this.charPreviewPose = pose;
  }

  public setCharacter(id: CharacterId, costumeId?: CostumeId): void {
    const nextCostume = costumeId ?? this.costumeId;
    if (this.characterId === id) {
      if (nextCostume !== this.costumeId) {
        this.costumeId = nextCostume;
        if (this.playerRig) this.applyCostumeToRig(this.playerRig, id, nextCostume);
      }
      return;
    }
    const prevCostume = this.costumeId;
    this.characterId = id;
    this.costumeId = costumeId ?? this.companionCostumeId;
    this.companionCostumeId = prevCostume;
    this.buildPlayerRig(id);
    this.emitHud();
  }

  public setScreen(next: GameScreen): void {
    this.screen = next;
    const loc = LOCATION_CONFIGS[this.locationId];
    if (next === 'menu') {
      this.audio.setPaused(false);
      this.audio.setMusicState('menu');
      this.audio.setChaseIntensity(0);
      this.portraitFill.intensity = 0.46;
      this.portraitRim.intensity = 0.26;
      this.distance = 0;
      this.applyLocationAtmosphere(loc);
      this.populateMenuBackdrop();
      this.playerRig.root.position.set(0.22, 0, 0.2);
      this.playerRig.root.rotation.y = 0.24;
      if (this.menuCompanionRig) {
        this.menuCompanionRig.root.visible = true;
        this.menuCompanionRig.root.position.set(1.22, 0, -0.35);
        this.menuCompanionRig.root.rotation.y = -0.22;
      }
      this.bossShopkeeperRig.root.visible = false;
      this.activeShopkeeperRig = this.shopkeeperRigs.get(this.activePursuer.id)!;
      this.shopkeeperRigs.forEach((rig, id) => {
        rig.root.visible = id === this.activePursuer.id;
      });
      this.activeShopkeeperRig.root.visible = true;
      this.activeShopkeeperRig.root.position.set(0.7, 0, -4.4);
      this.activeShopkeeperRig.root.rotation.y = 0.08;
    } else if (next === 'characters') {
      this.audio.setPaused(false);
      this.audio.setMusicState('menu');
      this.portraitFill.intensity = 0.56;
      this.portraitRim.intensity = 0.4;
      this.distance = 0;
      this.clearDynamicEntities();
      this.rebuildStreetWindow(0);
      this.applyLocationAtmosphere(loc);
      this.playerRig.root.position.set(0, 0, 0);
      this.charPreviewYaw = 0.24;
      this.targetCharPreviewYaw = 0.24;
      this.charPreviewPose = 'idle';
      if (this.menuCompanionRig) this.menuCompanionRig.root.visible = false;
      this.bossShopkeeperRig.root.visible = false;
      this.activeShopkeeperRig.root.visible = false;
    } else if (next === 'paused') {
      this.audio.setPaused(true);
    } else if (next === 'playing') {
      this.audio.setPaused(false);
      this.portraitFill.intensity = 0.38;
      this.portraitRim.intensity = 0.0;
      if (this.menuCompanionRig) this.menuCompanionRig.root.visible = false;
    }
    this.emitHud();
  }

  public rotateCharacterPreview(angleRad: number): void {
    this.targetCharPreviewYaw = angleRad;
  }

  public dragCharacterPreview(deltaX: number): void {
    this.targetCharPreviewYaw += deltaX * 0.012;
  }

  public setQuality(highQuality: boolean): void {
    this.highQuality = highQuality;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, highQuality ? 2 : 1.25),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && highQuality;
    this.renderer.shadowMap.needsUpdate = true;
  }

  public startGame(mode?: GameMode): void {
    if (mode) this.gameMode = mode;
    this.audio.unlock();
    this.audio.setMusicState('gameplay');
    this.audio.setChaseIntensity(0.25);
    this.audio.startMusic();
    this.audio.setPaused(false);
    this.audio.playGameStart();
    this.spawnRingPulse(0, 0.16, 0, '#FFD466', 2.8, 0.52);
    this.spawnBurst(0, 0.35, 0, '#FFE066', 10);

    this.clearDynamicEntities();
    this.currentLane = 1;
    this.playerLateralOffset = 0;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVelY = 0;
    this.isJumping = false;
    this.landingTimer = 0;
    this.slideTimer = 0;
    this.stumbleTimer = 0;
    this.invulnTimer = 0;
    this.coyoteTimer = 0;
    this.queuedVertAction = null;
    this.queuedVertTimer = 0;

    this.speed = 13.2;
    this.distance = 0;
    this.score = 0;
    this.foodsCollected = 0;
    this.coins = 0;
    this.nearMissCount = 0;
    this.obstaclesDodged = 0;
    this.nearMissFovKick = 0;
    this.landingCamDip = 0;
    this.collectFovPulse = 0;
    this.shoutCooldown = 4.5;
    this.dodgeStreak = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.comboBonusPoints = 0;
    this.foodCombosCount = 0;
    this.powerUpsUsed = 0;
    this.foodCatHistory = [];
    this.foodComboLabel = '';
    this.foodComboTimer = 0;
    this.toastText = '';
    this.toastTimer = 0;
    this.unlockedThisRun = [];
    this.foodCounts = {};
    this.chaseDistance = 60;
    this.topFoodName = 'Rosogolla';
    this.topFoodPoints = 0;
    this.isNewHighScore = false;
    this.caughtReason = '';
    this.lastMultiplier = 1;
    this.victoryBurstTimer = 0;
    this.trailStageIndex = 1;
    this.trailCollected.clear();
    this.trailCompletedThisRun = 0;
    this.trailFoodsSinceTarget = 0;
    this.bossWaveIndex = 1;
    this.bossEscapesCount = 0;
    this.bossNarrowEscapes = 0;
    this.bossStumbles = 0;
    this.bossVictory = false;
    this.bossAchievements = [];
    this.bossLine = getBossWaveForDistance(0).bossLine;
    if (this.menuCompanionRig) this.menuCompanionRig.root.visible = false;

    this.magnetTimer = 0;
    this.shieldTimer = 0;
    this.speedBoostTimer = 0;
    this.doubleTimer = 0;
    this.protectTimer = 0;

    if (this.gameMode === 'boss_chase') {
      // Dedicated Boss Chase pursuer: Boro Kaku!
      this.activePursuer = {
        id: 'kachuri_kaku',
        name: BOSS_PROFILE.name,
        bengaliName: BOSS_PROFILE.bengaliName,
        specialty: BOSS_PROFILE.title,
        catchphrase: BOSS_PROFILE.catchLine,
      };
      this.shopkeeperRigs.forEach((rig) => {
        rig.root.visible = false;
      });
      this.bossShopkeeperRig.root.visible = true;
      this.activeShopkeeperRig = this.bossShopkeeperRig;
      this.chaseDistance = 54;
      this.toastText = 'Boss Chase! Escape 1000m from Boro Kaku!';
      this.toastTimer = 2.8;
    } else {
      // Pick a humorous pursuer shopkeeper for Normal Play / Food Trail
      this.bossShopkeeperRig.root.visible = false;
      this.activePursuer = SHOPKEEPER_LIST[Math.floor(Math.random() * SHOPKEEPER_LIST.length)];
      this.shopkeeperRigs.forEach((rig, id) => {
        rig.root.visible = id === this.activePursuer.id;
      });
      this.activeShopkeeperRig = this.shopkeeperRigs.get(this.activePursuer.id)!;
    }

    this.playerRig.root.position.set(0, 0, 0);
    this.playerRig.root.rotation.y = Math.PI;
    this.activeShopkeeperRig.root.rotation.y = Math.PI;
    this.portraitFill.intensity = 0.38;
    this.portraitRim.intensity = 0.0;
    this.playerShieldMesh.visible = false;
    this.playerProtectMesh.visible = false;

    const loc = LOCATION_CONFIGS[this.locationId];
    this.applyLocationAtmosphere(loc);
    this.rebuildStreetWindow(0);

    this.spawnSCursor = 28;
    this.lastPatternId = '';
    this.hitstopTimer = 0;
    for (let i = 0; i < 6; i++) {
      this.spawnNextPattern();
    }

    this.screen = 'playing';
    this.emitHud();
  }

  public togglePause(): void {
    if (this.screen === 'playing') {
      this.screen = 'paused';
      this.audio.setPaused(true);
      this.emitHud();
    } else if (this.screen === 'paused') {
      this.screen = 'playing';
      this.audio.setPaused(false);
      this.lastFrameTimeMs = performance.now(); // prevent huge dt jump
      this.emitHud();
    }
  }

  public triggerAction(action: 'left' | 'right' | 'jump' | 'slide'): void {
    if (this.screen !== 'playing') return;
    this.audio.unlock();
    if (action === 'left') {
      if (this.currentLane > 0) {
        this.currentLane--;
        this.audio.playLaneShift();
      }
      return;
    }
    if (action === 'right') {
      if (this.currentLane < 2) {
        this.currentLane++;
        this.audio.playLaneShift();
      }
      return;
    }
    if (action === 'slide') {
      if (this.isJumping) {
        // Snappy fast-fall straight into low slide!
        this.playerVelY = -22;
      }
      this.slideTimer = 0.68;
      this.queuedVertAction = null;
      this.queuedVertTimer = 0;
      this.audio.playSlide();
      this.spawnBurst(this.playerX, 0.2, 0.3, '#D4BA98', 6);
      return;
    }
    // Jump executes immediately when grounded; tight 0.12s buffer only if pressed right before landing
    if (!this.isJumping || this.coyoteTimer > 0) {
      this.performJump();
    } else {
      this.queuedVertAction = 'jump';
      this.queuedVertTimer = 0.12;
    }
  }

  private performJump(): void {
    this.isJumping = true;
    this.coyoteTimer = 0;
    this.slideTimer = 0;
    this.landingTimer = 0;
    this.playerVelY = 12.9;
    this.queuedVertAction = null;
    this.queuedVertTimer = 0;
    this.audio.playJump();
    this.spawnBurst(this.playerX, 0.15, 0, '#D9C2A3', 6);
  }

  private tryConsumeVertAction(): void {
    if (this.queuedVertAction === 'jump' && (!this.isJumping || this.coyoteTimer > 0)) {
      this.performJump();
    }
  }

  private spawnFoodItem(
    lane: number,
    sPos: number,
    y: number,
    food: FoodConfig,
    requireClearLane = false,
  ): void {
    if (requireClearLane && !this.isCollectibleLaneClear(lane, sPos, 1.35)) return;
    const loc = LOCATION_CONFIGS[this.locationId];
    const sp = sampleRoad(sPos, loc);
    const mesh = createFoodModel(food.id, this.texLib, this.maxAniso);
    mesh.scale.setScalar(1.24);
    mesh.rotation.x = 0.14;
    mesh.position.set(sp.x + getLaneOffset(lane, sPos, loc), y, -sPos);
    this.worldGroup.add(mesh);
    this.collectibles.push({
      kind: 'food',
      food,
      mesh,
      lane,
      baseY: y,
      phase: Math.random() * Math.PI * 2,
      active: true,
      sPos,
    });
  }

  private spawnCoin(
    lane: number,
    sPos: number,
    y: number,
    requireClearLane = false,
  ): void {
    if (requireClearLane && !this.isCollectibleLaneClear(lane, sPos, 1.3)) return;
    const loc = LOCATION_CONFIGS[this.locationId];
    const sp = sampleRoad(sPos, loc);
    const mesh = createCoinModel(this.maxAniso);
    mesh.scale.setScalar(1.0);
    mesh.rotation.x = 0;
    mesh.position.set(sp.x + getLaneOffset(lane, sPos, loc), y, -sPos);
    this.worldGroup.add(mesh);
    this.collectibles.push({
      kind: 'coin',
      mesh,
      lane,
      baseY: y,
      phase: Math.random() * Math.PI * 2,
      active: true,
      sPos,
    });
  }

  private spawnPowerUp(lane: number, sPos: number, id: PowerUpId): void {
    const loc = LOCATION_CONFIGS[this.locationId];
    const sp = sampleRoad(sPos, loc);
    const mesh = createPowerUpModel(id, this.maxAniso);
    mesh.scale.setScalar(1.06);
    mesh.rotation.x = 0.08;
    mesh.position.set(sp.x + getLaneOffset(lane, sPos, loc), 0.88, -sPos);
    this.worldGroup.add(mesh);
    this.collectibles.push({
      kind: 'powerup',
      powerUp: id,
      mesh,
      lane,
      baseY: 0.88,
      phase: Math.random() * Math.PI * 2,
      active: true,
      sPos,
    });
  }

  private getObstacleCruiseSpeed(kind: ObstacleKind): number {
    switch (kind) {
      case 'tram':
        return 10.6;
      case 'taxi':
        return 9.0;
      case 'van':
        return 8.6;
      case 'bus':
        return 8.2;
      case 'rickshaw':
        return 4.4;
      case 'hand_rickshaw':
        return 3.0;
      case 'handcart':
        return 2.8;
      default:
        return 0;
    }
  }

  private getObstacleHalfDepthEstimate(kind: ObstacleKind): number {
    switch (kind) {
      case 'tram':
        return 3.78;
      case 'bus':
        return 3.04;
      case 'van':
        return 1.98;
      case 'taxi':
      case 'taxi_parked':
        return 1.92;
      case 'hand_rickshaw':
        return 1.15;
      case 'handcart':
        return 1.12;
      case 'rickshaw':
        return 1.0;
      case 'food_cart':
        return 0.98;
      case 'puddle':
        return 0.62;
      case 'basket':
        return 0.56;
      case 'crate':
      case 'vendor_stall':
        return 0.54;
      case 'construction':
        return 0.46;
      case 'pedestrian':
        return 0.3;
      case 'barricade':
      case 'overhead_awning':
        return 0.28;
      case 'street_dog':
        return 0.26;
      case 'low_barrier':
        return 0.24;
    }
  }

  private hasLaneConflict(lane: number, sPos: number, halfDepth: number, minGap = 2.8): boolean {
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      if (!obs.active || !obs.isHazard) continue;
      if (obs.kind === 'pedestrian' || obs.kind === 'street_dog') continue;
      if (obs.lane !== lane) continue;
      if (Math.abs(obs.sPos - sPos) < obs.halfDepth + halfDepth + minGap) {
        return true;
      }
    }
    return false;
  }

  private wouldCreateWall(
    lane: number,
    sPos: number,
    moveSpeed: number,
    halfDepth: number,
  ): boolean {
    const refSpeed = Math.max(12, this.speed);
    const relSpeed = refSpeed + moveSpeed;
    const tEnter = (sPos - halfDepth - this.distance) / relSpeed - 0.28;
    const tExit = (sPos + halfDepth - this.distance) / relSpeed + 0.28;

    let otherBlockedMask = 0;
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      if (!obs.active || !obs.isHazard) continue;
      if (obs.kind === 'pedestrian' || obs.kind === 'street_dog') continue;
      if (obs.lane === lane) continue;
      const oRelSpeed = refSpeed + obs.moveSpeed;
      const oEnter = (obs.sPos - obs.halfDepth - this.distance) / oRelSpeed;
      const oExit = (obs.sPos + obs.halfDepth - this.distance) / oRelSpeed;
      if (oEnter <= tExit && oExit >= tEnter) {
        otherBlockedMask |= 1 << obs.lane;
      }
    }
    // If both remaining lanes are blocked within the same intercept window, refuse to place!
    const allMask = otherBlockedMask | (1 << lane);
    return (allMask & 0b111) === 0b111;
  }

  private isCollectibleLaneClear(lane: number, sPos: number, pad = 1.6): boolean {
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      if (!obs.active || !obs.isHazard) continue;
      if (obs.kind === 'pedestrian' || obs.kind === 'street_dog') continue;
      if (obs.lane !== lane) continue;
      if (Math.abs(obs.sPos - sPos) < obs.halfDepth + pad) {
        return false;
      }
    }
    return true;
  }

  private spawnObstacle(kind: ObstacleKind, lane: number, sPos: number): ObstacleEntity | null {
    const loc = LOCATION_CONFIGS[this.locationId];
    if (kind === 'tram' && !loc.hasTrams) return null;

    const isHazardKind = kind !== 'puddle';
    const isCrossing = kind === 'pedestrian' || kind === 'street_dog';
    const estHalfDepth = this.getObstacleHalfDepthEstimate(kind);
    const estSpeed = this.getObstacleCruiseSpeed(kind);

    if (isHazardKind && !isCrossing) {
      if (this.hasLaneConflict(lane, sPos, estHalfDepth, 2.8)) return null;
      if (this.wouldCreateWall(lane, sPos, estSpeed, estHalfDepth)) return null;
    }

    const sp = sampleRoad(sPos, loc);
    const pool = this.obstaclePool.get(kind);
    let entity: ObstacleEntity & { beaconRef?: THREE.Mesh | null };
    if (pool && pool.length > 0) {
      entity = pool.pop()!;
    } else {
      const built = buildObstacleEntity(kind, this.texLib, this.obstacleSeed++);
      const beaconObj =
        kind === 'construction'
          ? ((built.group.getObjectByName('beacon') as THREE.Mesh | undefined) ?? null)
          : null;
      entity = { ...built, beaconRef: beaconObj };
    }
    entity.active = true;
    entity.hornPlayed = false;
    entity.moveSpeed = entity.baseMoveSpeed;
    entity.lane = lane;
    const safeCrossEdge = Math.max(1.2, sp.halfWidth - entity.halfWidth - 0.14);
    const crossOffset = isCrossing ? (entity.crossSpeed > 0 ? -safeCrossEdge : safeCrossEdge) : 0;
    const lat = isCrossing ? crossOffset : getLaneOffset(lane, sPos, loc);
    entity.group.position.set(sp.x + lat, 0, -sPos);
    entity.group.rotation.y = isCrossing
      ? (entity.crossSpeed > 0 ? Math.PI / 2 : -Math.PI / 2) + sp.yaw
      : sp.yaw;
    this.worldGroup.add(entity.group);
    this.obstacles.push({
      ...entity,
      sPos,
      crossOffset,
      nearMissAwarded: false,
      enginePlayed: false,
    });
    return entity;
  }

  private pickFood(): FoodConfig {
    // In Kolkata Food Trail mode, fairly weight & guarantee needed target foods so challenges stay exciting
    if (this.gameMode === 'food_trail') {
      const challenge = getFoodTrailChallenge(this.trailStageIndex);
      const needed = challenge.targetFoods.filter((fid) => !this.trailCollected.has(fid));
      if (needed.length > 0 && (this.trailFoodsSinceTarget >= 3 || Math.random() < 0.52)) {
        const chosenId = needed[Math.floor(Math.random() * needed.length)];
        const found = FOOD_LIST.find((f) => f.id === chosenId);
        if (found) {
          this.trailFoodsSinceTarget = 0;
          return found;
        }
      }
      this.trailFoodsSinceTarget += 1;
    }
    if (Math.random() < 0.06) return FOOD_LIST[FOOD_LIST.length - 1];
    const common = FOOD_LIST.slice(0, -1);
    return common[Math.floor(Math.random() * common.length)];
  }

  private getScoreMultiplier(): number {
    const comboMult =
      this.combo >= 10 ? 3 : this.combo >= 6 ? 2 : this.combo >= 3 ? 1.5 : 1;
    return comboMult * (this.doubleTimer > 0 ? 2 : 1);
  }

  private getFoodCategory(foodId: string): 'sweet' | 'savory' {
    return foodId === 'rosogolla' ||
      foodId === 'sandesh' ||
      foodId === 'mishti_doi' ||
      foodId === 'sweets_box'
      ? 'sweet'
      : 'savory';
  }

  private spawnNextPattern(): void {
    const loc = LOCATION_CONFIGS[this.locationId];
    const difficulty = Math.min(1, this.distance / 1500);
    const s = this.spawnSCursor;

    // Gentle introductory zone (0–120m): always single clear hazard + inviting food lines!
    if (this.distance < 120) {
      const introPool = ['intro_jump', 'intro_slide', 'intro_stall'].filter(
        (id) => id !== this.lastPatternId,
      );
      const chosenIntro = introPool[Math.floor(Math.random() * introPool.length)];
      this.lastPatternId = chosenIntro;
      const lane = Math.floor(Math.random() * 3);

      if (chosenIntro === 'intro_jump') {
        this.spawnObstacle('low_barrier', lane, s);
        this.spawnFoodItem(lane, s, 1.82, this.pickFood());
        this.spawnCoin(lane, s - 2.6, 1.12);
        this.spawnCoin(lane, s + 2.6, 1.12);
      } else if (chosenIntro === 'intro_slide') {
        this.spawnObstacle('overhead_awning', lane, s);
        this.spawnCoin(lane, s - 2.5, 0.42);
        this.spawnFoodItem(lane, s, 0.34, this.pickFood());
        this.spawnCoin(lane, s + 2.5, 0.42);
      } else {
        this.spawnObstacle(Math.random() < 0.5 ? 'construction' : 'vendor_stall', lane, s);
        const safe = (lane + 1) % 3;
        for (let i = 0; i < 3; i++) {
          this.spawnCoin(safe, s - 2 + i * 2.5, 0.72, true);
        }
        this.spawnFoodItem(safe, s + 5.8, 0.46, this.pickFood(), true);
      }
      this.spawnSCursor += Math.max(24, this.speed * 1.45) + Math.random() * 4;
      return;
    }

    // Named non-repeating pattern deck — ALWAYS guarantees at least 1 unobstructed safe lane!
    const deck: string[] =
      this.gameMode === 'boss_chase'
        ? [
            'jump_and_vehicle',
            'slide_awning',
            'kolkata_traffic',
            'bazaar_weave',
            'construction_zone',
            'jump_and_vehicle',
            'kolkata_traffic',
          ]
        : [
            'jump_and_vehicle',
            'slide_awning',
            'bazaar_weave',
            'kolkata_traffic',
            'construction_zone',
            'crossing_life',
          ];
    if (loc.hasTrams) deck.push('tram_corridor');
    const available = deck.filter((id) => id !== this.lastPatternId);
    const chosen = available[Math.floor(Math.random() * available.length)];
    this.lastPatternId = chosen;

    if (chosen === 'tram_corridor') {
      const tramSpawned = this.spawnObstacle('tram', 1, s + 6);
      const safeLane = Math.random() < 0.5 ? 0 : 2;
      const otherLane = safeLane === 0 ? 2 : 0;
      if (tramSpawned && Math.random() < 0.55 + difficulty * 0.25) {
        this.spawnObstacle(
          Math.random() < 0.5 ? 'construction' : 'barricade',
          otherLane,
          s + 1,
        );
      }
      for (let i = 0; i < 4; i++) {
        this.spawnCoin(safeLane, s - 3 + i * 2.7, 0.72, true);
      }
      this.spawnFoodItem(safeLane, s + 8.5, 0.45, this.pickFood(), true);
    } else if (chosen === 'jump_and_vehicle') {
      const lane = Math.floor(Math.random() * 3);
      const kind: ObstacleKind =
        Math.random() < 0.36 ? 'barricade' : Math.random() < 0.68 ? 'crate' : 'low_barrier';
      if (this.spawnObstacle(kind, lane, s)) {
        this.spawnFoodItem(lane, s, 1.88, this.pickFood());
        this.spawnCoin(lane, s - 2.6, 1.15);
        this.spawnCoin(lane, s + 2.6, 1.15);
      }
      const side = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
      const sideVeh: ObstacleKind =
        loc.baseHalfWidth < 3.9
          ? Math.random() < 0.5 ? 'hand_rickshaw' : 'food_cart'
          : Math.random() < 0.4 ? 'taxi_parked' : Math.random() < 0.72 ? 'taxi' : 'rickshaw';
      this.spawnObstacle(sideVeh, side, s + 5.5);
    } else if (chosen === 'slide_awning') {
      const lane = Math.floor(Math.random() * 3);
      if (this.spawnObstacle('overhead_awning', lane, s)) {
        this.spawnCoin(lane, s - 2.5, 0.42);
        this.spawnFoodItem(lane, s, 0.34, this.pickFood());
        this.spawnCoin(lane, s + 2.5, 0.42);
      }
      this.spawnObstacle(Math.random() < 0.55 ? 'puddle' : 'vendor_stall', (lane + 1) % 3, s + 3);
    } else if (chosen === 'bazaar_weave') {
      const safe = Math.floor(Math.random() * 3);
      const occA = (safe + 1) % 3;
      const occB = (safe + 2) % 3;
      const kindA: ObstacleKind =
        Math.random() < 0.45 ? 'food_cart' : Math.random() < 0.75 ? 'vendor_stall' : 'handcart';
      this.spawnObstacle(kindA, occA, s);
      if (Math.random() < 0.5 + difficulty * 0.3) {
        const kindB: ObstacleKind =
          loc.baseHalfWidth < 3.9 ? 'basket' : Math.random() < 0.5 ? 'taxi_parked' : 'crate';
        this.spawnObstacle(kindB, occB, s + 4.5);
      }
      for (let i = 0; i < 3; i++) {
        this.spawnFoodItem(safe, s - 1 + i * 3.1, 0.45, this.pickFood(), true);
      }
    } else if (chosen === 'kolkata_traffic') {
      const lane = Math.random() < 0.5 ? 0 : 2;
      const veh: ObstacleKind =
        loc.baseHalfWidth < 3.9
          ? Math.random() < 0.45 ? 'hand_rickshaw' : Math.random() < 0.8 ? 'handcart' : 'rickshaw'
          : Math.random() < 0.38 ? 'taxi' : Math.random() < 0.68 ? 'van' : 'bus';
      this.spawnObstacle(veh, lane, s + 3);
      const safe = lane === 0 ? 2 : 0;
      this.spawnObstacle(Math.random() < 0.5 ? 'basket' : 'handcart', 1, s + 8.0);
      for (let i = 0; i < 3; i++) {
        this.spawnFoodItem(safe, s - 1 + i * 3.4, 0.45, this.pickFood(), true);
      }
    } else if (chosen === 'construction_zone') {
      const safe = Math.floor(Math.random() * 3);
      const occA = (safe + 1) % 3;
      const occB = (safe + 2) % 3;
      if (this.spawnObstacle('construction', occA, s)) {
        this.spawnFoodItem(occA, s, 1.82, this.pickFood());
      }
      if (Math.random() < 0.55 + difficulty * 0.25) {
        const sideKind: ObstacleKind =
          loc.baseHalfWidth < 3.9 ? 'low_barrier' : 'taxi_parked';
        this.spawnObstacle(sideKind, occB, s + 4.2);
      }
      for (let i = 0; i < 3; i++) {
        this.spawnCoin(safe, s - 1 + i * 2.8, 0.72, true);
      }
    } else {
      // crossing_life: Crossing street dog / pedestrian + generous escape coins
      this.spawnObstacle(Math.random() < 0.45 ? 'street_dog' : 'pedestrian', 1, s);
      const lane = Math.floor(Math.random() * 3);
      for (let i = 0; i < 4; i++) {
        this.spawnCoin(lane, s - 2 + i * 2.5, 0.72, true);
      }
      this.spawnFoodItem((lane + 1) % 3, s + 5, 0.45, this.pickFood(), true);
    }

    // Power-up spawn strictly on a verified unobstructed lane!
    if (Math.random() < 0.18 && this.distance > 35) {
      const puList: PowerUpId[] = ['magnet', 'shield', 'speed', 'double', 'protect'];
      const pu = puList[Math.floor(Math.random() * puList.length)];
      const puS = s + 9.5;
      const clearLanes = [0, 1, 2].filter((l) => this.isCollectibleLaneClear(l, puS, 2.0));
      if (clearLanes.length > 0) {
        const puLane = clearLanes[Math.floor(Math.random() * clearLanes.length)];
        this.spawnPowerUp(puLane, puS, pu);
      }
    }

    const minReactionGap = Math.max(17.5, this.speed * 0.92);
    const gapScale =
      this.gameMode === 'food_trail'
        ? getFoodTrailChallenge(this.trailStageIndex).gapScale
        : this.gameMode === 'boss_chase'
          ? getBossWaveForDistance(this.distance).gapScale
          : 1;
    const gap = Math.max(
      minReactionGap,
      (24.5 - difficulty * 4.5 + Math.random() * 4.5) * gapScale,
    );
    this.spawnSCursor += gap;
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: string, count = 8): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.life <= 0) {
        p.life = 0.42 + Math.random() * 0.25;
        p.maxLife = p.life;
        p.mesh.visible = true;
        p.mesh.position.set(x, y, z);
        (p.mesh.material as THREE.MeshBasicMaterial).color.set(colorHex);
        p.vel.set(
          (Math.random() - 0.5) * 6,
          2.2 + Math.random() * 4.2,
          (Math.random() - 0.5) * 4,
        );
        spawned++;
      }
    }
  }

  private spawnRingPulse(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    maxScale = 2.1,
    duration = 0.42,
  ): void {
    const limit = this.highQuality ? this.ringPulses.length : Math.floor(this.ringPulses.length / 2);
    for (let i = 0; i < limit; i++) {
      const r = this.ringPulses[i];
      if (r.life <= 0) {
        r.life = duration;
        r.maxLife = duration;
        r.maxScale = maxScale;
        r.mesh.visible = true;
        r.mesh.position.set(x, y, z);
        r.mesh.scale.setScalar(0.3);
        const mat = r.mesh.material as THREE.MeshBasicMaterial;
        mat.color.set(colorHex);
        mat.opacity = 0.88;
        return;
      }
    }
  }

  private addPopup(worldX: number, worldY: number, worldZ: number, text: string, color: string, subtext?: string): void {
    const projected = this.projectToScreen(worldX, worldY, worldZ);
    this.popups.push({
      id: this.popupIdSeq++,
      text,
      subtext,
      color,
      screenX: projected.x,
      screenY: projected.y,
      worldPos: new THREE.Vector3(worldX, worldY, worldZ),
      age: 0,
    });
    if (this.popups.length > 6) this.popups.shift();
  }

  private projectToScreen(x: number, y: number, z: number): { x: number; y: number } {
    _v3.set(x, y, z).project(this.camera);
    return {
      x: THREE.MathUtils.clamp((_v3.x * 0.5 + 0.5) * 100, 12, 88),
      y: THREE.MathUtils.clamp((-_v3.y * 0.5 + 0.5) * 100, 12, 78),
    };
  }

  private triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private handleBossVictory(): void {
    this.bossVictory = true;
    this.bossLine = BOSS_PROFILE.victoryLine;
    this.score += 1000;
    this.bossEscapesCount += 1;
    this.handleGameOver(BOSS_PROFILE.victoryLine, true);
  }

  private handleGameOver(reason: string, victory = false): void {
    this.screen = 'gameover';
    this.caughtReason = reason;
    if (this.gameMode === 'boss_chase') {
      this.bossVictory = victory;
      this.bossLine = victory ? BOSS_PROFILE.victoryLine : BOSS_PROFILE.catchLine;
      this.bossAchievements = evaluateBossEscapeAchievements({
        distance: this.distance,
        victory,
        narrowEscapes: this.bossNarrowEscapes,
        waveReached: this.bossWaveIndex,
        stumbles: this.bossStumbles,
      });
    }
    this.audio.setMusicState('menu');
    this.audio.setChaseIntensity(0);
    if (!victory) this.triggerShake(0.32, 0.28);
    const result = this.callbacks.onRunFinished({
      mode: this.gameMode,
      score: Math.round(this.score),
      distance: this.distance,
      foods: this.foodsCollected,
      coins: this.coins,
      nearMisses: this.nearMissCount,
      obstaclesDodged: this.obstaclesDodged,
      maxCombo: this.maxCombo,
      foodCombos: this.foodCombosCount,
      foodTrailCompleted: this.trailCompletedThisRun,
      bossChaseVictory: victory,
      bossChaseEscapes: this.bossEscapesCount,
      powerUpsUsed: this.powerUpsUsed,
      comboBonusPoints: this.comboBonusPoints,
      characterId: this.characterId,
      topFoodName: this.topFoodName,
      topFoodPoints: this.topFoodPoints,
      foodCounts: { ...this.foodCounts },
    });
    this.isNewHighScore = result.isNewHighScore || victory;
    this.unlockedThisRun = result.unlockedLabels;
    this.score += result.bonusPoints;
    if (this.gameMode === 'food_trail') {
      this.foodTrailBestScore = Math.max(this.foodTrailBestScore, Math.round(this.score));
    } else if (this.gameMode === 'boss_chase') {
      this.bossChaseBestScore = Math.max(this.bossChaseBestScore, Math.round(this.score));
    } else {
      this.bestScore = Math.max(this.bestScore, Math.round(this.score));
    }
    if (this.isNewHighScore) {
      this.audio.playVictory();
      this.victoryBurstTimer = 0.25;
      this.spawnRingPulse(this.playerX, 0.25, 0, '#FFD43B', 3.4, 0.65);
      this.spawnBurst(this.playerX, 1.35, 0, '#FFD43B', 16);
      this.portraitFill.intensity = 0.54;
      this.portraitRim.intensity = 0.36;
    } else {
      this.audio.playGameOver();
      this.spawnRingPulse(this.playerX, 0.2, 0, '#E8734A', 2.4, 0.48);
      this.portraitFill.intensity = 0.48;
      this.portraitRim.intensity = 0.28;
    }
    this.emitHud();
  }

  private updateGameplay(dt: number): void {
    // Brief impact punch freeze on stumble / shield break (never delays normal running/controls)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    // Smooth accessible-to-intense difficulty progression per active mode
    const speedScale =
      this.gameMode === 'food_trail'
        ? getFoodTrailChallenge(this.trailStageIndex).speedScale
        : this.gameMode === 'boss_chase'
          ? getBossWaveForDistance(this.distance).speedScale
          : 1;
    const targetBaseSpeed = Math.min(28.5, (13.2 + this.distance * 0.0082) * speedScale);
    const boostAdd = this.speedBoostTimer > 0 ? 9.8 : 0;
    this.speed = THREE.MathUtils.damp(this.speed, targetBaseSpeed + boostAdd, 3.2, dt);

    const moveDist = this.speed * dt;
    this.distance += moveDist;
    this.score += moveDist * (this.doubleTimer > 0 ? 2.4 : 1.2);

    // Timers
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.lastMultiplier = this.getScoreMultiplier();
        this.foodCatHistory = [];
      }
    }
    if (this.foodComboTimer > 0) {
      this.foodComboTimer = Math.max(0, this.foodComboTimer - dt);
      if (this.foodComboTimer <= 0) this.foodComboLabel = '';
    }
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer <= 0) this.toastText = '';
    }
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.speedBoostTimer > 0) this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    if (this.doubleTimer > 0) this.doubleTimer = Math.max(0, this.doubleTimer - dt);
    if (this.protectTimer > 0) this.protectTimer = Math.max(0, this.protectTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.queuedVertTimer > 0) {
      this.queuedVertTimer -= dt;
      this.tryConsumeVertAction();
      if (this.queuedVertTimer <= 0) this.queuedVertAction = null;
    }

    const loc = LOCATION_CONFIGS[this.locationId];
    const curSample = sampleRoad(this.distance, loc);
    this.currentRoadLabel = getStreetLandmarkLabel(this.distance, loc);

    // Crisp, immediate 3-lane horizontal switch synchronized smoothly to curved road width
    const targetLat = getLaneOffset(this.currentLane, this.distance, loc);
    const prevLat = this.playerLateralOffset;
    this.playerLateralOffset = THREE.MathUtils.damp(this.playerLateralOffset, targetLat, 25.0, dt);
    this.playerX = this.playerLateralOffset;
    const lean = THREE.MathUtils.clamp(
      (this.playerLateralOffset - prevLat) / Math.max(dt, 0.001) / 14,
      -1,
      1,
    );

    // Vertical jump physics with athletic landing recoil
    if (this.landingTimer > 0) {
      this.landingTimer = Math.max(0, this.landingTimer - dt);
    }
    if (this.isJumping) {
      this.playerVelY -= 32.5 * dt;
      this.playerY += this.playerVelY * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVelY = 0;
        this.isJumping = false;
        this.landingTimer = 0.14;
        this.landingCamDip = 0.12;
        this.audio.playLanding();
        this.spawnBurst(this.playerX, 0.12, 0, '#D4BC99', 6);
        this.spawnRingPulse(this.playerX, 0.08, 0, '#E8D5B5', 1.45, 0.28);
      }
    }

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }

    if (this.nearMissFovKick > 0) {
      this.nearMissFovKick = Math.max(0, this.nearMissFovKick - dt * 10);
    }
    if (this.landingCamDip > 0) {
      this.landingCamDip = THREE.MathUtils.damp(this.landingCamDip, 0, 14, dt);
    }
    if (this.collectFovPulse > 0) {
      this.collectFovPulse = Math.max(0, this.collectFovPulse - dt * 4.2);
    }
    if (this.shoutCooldown > 0) {
      this.shoutCooldown = Math.max(0, this.shoutCooldown - dt);
    }

    this.playerRig.root.position.set(this.playerX, this.playerY, 0);
    // Align runner heading gracefully into the street curve!
    this.playerRig.root.rotation.y = Math.PI + curSample.yaw;
    const blinkVisible = this.invulnTimer > 0 ? Math.floor(this.elapsed * 20) % 2 === 0 : true;
    if (this.playerGltfObj) {
      this.playerGltfObj.visible = blinkVisible;
      this.playerRig.bodyPivot.visible = false;
    } else {
      this.playerRig.bodyPivot.visible = blinkVisible;
    }
    this.playerShieldMesh.visible = this.shieldTimer > 0;
    if (this.playerShieldMesh.visible) {
      this.playerShieldMesh.rotation.y += dt * 2.2;
    }
    this.playerProtectMesh.visible = this.protectTimer > 0;
    if (this.playerProtectMesh.visible) {
      this.playerProtectMesh.rotation.z += dt * 4.2;
      this.playerProtectMesh.position.y = 0.72 + Math.sin(this.elapsed * 6.5) * 0.14;
    }

    let pState: CharacterAnimState = 'run';
    if (this.stumbleTimer > 0) pState = 'stumble';
    else if (this.isJumping) pState = 'jump';
    else if (this.slideTimer > 0) pState = 'slide';
    else if (this.landingTimer > 0) pState = 'land';

    const urgency = THREE.MathUtils.clamp(1 - (this.chaseDistance - 20) / 65, 0, 1);
    this.audio.setChaseIntensity(urgency);
    this.audio.setMusicState(this.chaseDistance < 42 ? 'chase' : 'gameplay');
    if (this.chaseDistance < 34 && this.shoutCooldown <= 0) {
      this.audio.playShopkeeperShout();
      this.shoutCooldown = 6.5;
    }

    this.playerRig.update(
      dt,
      this.elapsed,
      pState,
      this.speed,
      lean,
      () => {
        if (!this.isJumping && this.slideTimer <= 0) this.audio.playFootstep();
      },
      urgency,
    );
    this.playerGltfCtrl?.update(dt, pState, this.speed);

    // Update shopkeeper / Boro Kaku boss chase distance, wave escalation & victory check
    let targetChaseDrift = this.speedBoostTimer > 0 ? 18 : -1.2;
    if (this.gameMode === 'boss_chase') {
      const wave = getBossWaveForDistance(this.distance);
      if (wave.index > this.bossWaveIndex) {
        this.bossWaveIndex = wave.index;
        this.bossEscapesCount += 1;
        this.bossLine = wave.bossLine;
        if (wave.clearBonus > 0) {
          this.score += wave.clearBonus;
          this.comboBonusPoints += wave.clearBonus;
          this.chaseDistance = Math.min(92, this.chaseDistance + 12);
          this.toastText = `Wave ${wave.index}: ${wave.label}! +${wave.clearBonus}`;
          this.toastTimer = 2.4;
          this.audio.playPowerUp();
          this.spawnRingPulse(this.playerX, 0.4, 0, '#FF8A65', 3.2, 0.55);
        }
      }
      if (this.distance >= BOSS_CHASE_TARGET_DISTANCE) {
        this.handleBossVictory();
        return;
      }
      targetChaseDrift = this.speedBoostTimer > 0 ? 18 : wave.chaseDrift;
    }
    this.chaseDistance = THREE.MathUtils.clamp(
      this.chaseDistance + targetChaseDrift * dt,
      20,
      95,
    );
    // Keep pursuer visibly right behind player inside the improved wider camera frame
    const skZ =
      this.gameMode === 'boss_chase'
        ? THREE.MathUtils.mapLinear(this.chaseDistance, 0, 100, 1.15, 3.55)
        : THREE.MathUtils.mapLinear(this.chaseDistance, 0, 100, 1.25, 4.15);
    const skSp = sampleRoad(Math.max(0, this.distance - skZ), loc);
    const skTargetX = skSp.x - curSample.x + this.playerX;
    const skX = THREE.MathUtils.damp(this.activeShopkeeperRig.root.position.x, skTargetX, 6.5, dt);
    this.activeShopkeeperRig.root.position.set(skX, 0, skZ);
    this.activeShopkeeperRig.root.rotation.y = Math.PI + skSp.yaw;
    this.activeShopkeeperRig.update(dt, this.elapsed, 'run', this.speed * 0.96, 0, undefined, urgency);
    if (this.gameMode === 'boss_chase') {
      const bossRing = this.bossShopkeeperRig.root.getObjectByName('boss_ground_ring');
      if (bossRing) {
        const pulse = 0.96 + Math.sin(this.elapsed * 5.8) * 0.08;
        bossRing.scale.set(pulse, pulse, 1);
      }
    } else {
      this.shopkeeperGltfCtrls.get(this.activePursuer.id)?.update(dt, 'run', this.speed * 0.96);
    }

    // Stream continuous curved Kolkata street segments seamlessly!
    this.updateStreetWindow(this.distance);

    // Maintain ahead obstacle/food patterns along the curve with plenty of sightline for fast trams/taxis
    while (this.spawnSCursor < this.distance + 135) {
      this.spawnNextPattern();
    }

    // Hero physical collision bounds (tightened to match Bappa/Mili torso cleanly across narrow lanes)
    const heroHalfW = 0.2;
    const heroHalfD = 0.26;
    const pMinY = this.playerY;
    const pMaxY = this.playerY + (this.slideTimer > 0 ? 0.72 : 1.48);

    // Update obstacles along curved spline & check collisions accurately
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      const isCrossing = obs.kind === 'pedestrian' || obs.kind === 'street_dog';

      // Prevent oncoming vehicles from driving straight through stationary/slower hazards in the same lane
      if (!isCrossing && obs.baseMoveSpeed > 0 && obs.active) {
        let desiredSpeed = obs.baseMoveSpeed;
        let minAllowedS = -Infinity;
        for (let j = 0; j < this.obstacles.length; j++) {
          if (i === j) continue;
          const other = this.obstacles[j];
          if (!other.active || !other.isHazard || other.lane !== obs.lane) continue;
          if (other.kind === 'pedestrian' || other.kind === 'street_dog') continue;
          if (other.sPos < obs.sPos) {
            const safeDist = obs.halfDepth + other.halfDepth + 1.4;
            const distAhead = obs.sPos - other.sPos;
            if (distAhead < safeDist + 5.0) {
              desiredSpeed = Math.min(desiredSpeed, other.moveSpeed);
              minAllowedS = Math.max(minAllowedS, other.sPos + safeDist);
            }
          }
        }
        obs.moveSpeed = THREE.MathUtils.damp(obs.moveSpeed, desiredSpeed, 4.5, dt);
        obs.sPos = Math.max(minAllowedS, obs.sPos - obs.moveSpeed * dt);
      } else {
        obs.sPos -= obs.moveSpeed * dt;
      }

      const relS = obs.sPos - this.distance;
      const obsSp = sampleRoad(obs.sPos, loc);

      if (obs.wheels.length > 0 && obs.moveSpeed > 0.15) {
        const spin = (obs.moveSpeed + 4) * dt * 2.2;
        for (let wi = 0; wi < obs.wheels.length; wi++) {
          obs.wheels[wi].rotation.x += spin;
        }
      }

      if (isCrossing && relS < 46) {
        obs.crossOffset += obs.crossSpeed * dt;
        const limit = Math.max(1.2, obsSp.halfWidth - obs.halfWidth - 0.14);
        if (obs.crossOffset > limit) {
          obs.crossOffset = limit;
          obs.crossSpeed = -Math.abs(obs.crossSpeed);
        } else if (obs.crossOffset < -limit) {
          obs.crossOffset = -limit;
          obs.crossSpeed = Math.abs(obs.crossSpeed);
        }
        obs.group.position.set(obsSp.x + obs.crossOffset, 0, -obs.sPos);
        obs.group.rotation.y = (obs.crossSpeed > 0 ? Math.PI / 2 : -Math.PI / 2) + obsSp.yaw;
        if (obs.pedestrian) {
          obs.pedestrian.update(dt, this.elapsed, Math.abs(obs.crossSpeed));
        } else if (obs.dogRig) {
          const trot = Math.sin(this.elapsed * 16 + i);
          obs.dogRig.legs[0].rotation.z = trot * 0.55;
          obs.dogRig.legs[1].rotation.z = -trot * 0.55;
          obs.dogRig.legs[2].rotation.z = -trot * 0.55;
          obs.dogRig.legs[3].rotation.z = trot * 0.55;
          obs.dogRig.tail.rotation.y = Math.sin(this.elapsed * 14) * 0.4;
          obs.group.rotation.y = (obs.crossSpeed > 0 ? 0 : Math.PI) + obsSp.yaw;
        }
      } else {
        obs.group.position.set(obsSp.x + getLaneOffset(obs.lane, obs.sPos, loc), 0, -obs.sPos);
        if (!isCrossing) obs.group.rotation.y = obsSp.yaw;
      }

      const worldObsX = obs.group.position.x - curSample.x;
      const worldObsZ = -relS;

      if (obs.beaconRef) {
        const pulse = 0.55 + Math.sin(this.elapsed * 9.5 + i * 1.7) * 0.45;
        obs.beaconRef.scale.setScalar(0.92 + pulse * 0.22);
        const bm = obs.beaconRef.material as THREE.MeshBasicMaterial;
        bm.color.setHex(pulse > 0.55 ? 0xffb838 : 0xe85d1a);
      }

      if (!obs.hornPlayed && relS > 18 && relS < 34) {
        if (obs.kind === 'tram') {
          this.audio.playTramBell();
          obs.hornPlayed = true;
        } else if (obs.kind === 'taxi' || obs.kind === 'van' || obs.kind === 'rickshaw') {
          this.audio.playTaxiHorn();
          obs.hornPlayed = true;
        } else if (obs.kind === 'bus') {
          this.audio.playBusEngine();
          this.audio.playTaxiHorn();
          obs.hornPlayed = true;
        } else if (obs.kind === 'vendor_stall' || obs.kind === 'food_cart') {
          this.audio.playVendorCall();
          obs.hornPlayed = true;
        }
      }

      const dz = Math.abs(relS);
      const dx = Math.abs(worldObsX - this.playerX);
      const hitZ = dz < obs.halfDepth + heroHalfD;
      const hitX = dx < obs.halfWidth + heroHalfW;

      if (obs.active && hitZ && hitX) {
        if (!obs.isHazard) {
          if (this.playerY < 0.25 && !obs.hornPlayed) {
            obs.hornPlayed = true;
            this.spawnBurst(this.playerX, 0.15, 0, '#A8D0E6', 10);
          }
        } else if (pMaxY > obs.minY + 0.02 && pMinY < obs.maxY - 0.04 && this.invulnTimer <= 0) {
          if (this.speedBoostTimer > 0) {
            obs.active = false;
            this.obstaclesDodged += 1;
            this.score += 30;
            this.spawnBurst(worldObsX, 1.0, worldObsZ, '#F5B841', 12);
            this.spawnRingPulse(worldObsX, 0.9, worldObsZ, '#F5B841', 2.8, 0.38);
            this.triggerShake(0.14, 0.14);
          } else if (this.protectTimer > 0) {
            obs.active = false;
            this.obstaclesDodged += 1;
            const bonus = this.doubleTimer > 0 ? 100 : 50;
            this.score += bonus;
            this.spawnBurst(worldObsX, 1.0, worldObsZ, '#2FB380', 12);
            this.spawnRingPulse(worldObsX, 0.88, worldObsZ, '#2FB380', 2.6, 0.42);
            this.addPopup(this.playerX, 1.85, 0, `Deflected! +${bonus}`, '#2FB380');
            this.triggerShake(0.14, 0.14);
          } else if (this.shieldTimer > 0) {
            this.shieldTimer = 0;
            obs.active = false;
            this.invulnTimer = 1.15;
            this.hitstopTimer = 0.045;
            this.audio.playShieldBreak();
            this.spawnBurst(this.playerX, 0.9, 0, '#4DA3F0', 14);
            this.spawnRingPulse(this.playerX, 0.85, 0, '#4DA3F0', 3.1, 0.48);
            this.addPopup(this.playerX, 1.8, 0, 'Shield Saved!', '#4DA3F0');
            this.triggerShake(0.18, 0.18);
          } else {
            obs.active = false;
            const damage = obs.isHeavy ? 42 : 28;
            this.chaseDistance = Math.max(0, this.chaseDistance - damage);
            this.combo = 0;
            this.lastMultiplier = this.getScoreMultiplier();
            this.dodgeStreak = 0;
            this.foodCatHistory = [];
            this.audio.playStumble();
            this.spawnBurst(this.playerX, 0.9, 0, '#E8734A', 12);
            this.spawnRingPulse(this.playerX, 0.35, 0, '#E8734A', 2.2, 0.36);
            this.triggerShake(0.28, 0.24);

            if (this.chaseDistance <= 12) {
              this.handleGameOver(this.activePursuer.catchphrase);
              return;
            }
            this.hitstopTimer = 0.055;
            this.stumbleTimer = 0.4;
            this.invulnTimer = 1.25;
            if (this.gameMode === 'boss_chase') {
              this.bossStumbles += 1;
              this.bossLine = BOSS_STUMBLE_LINES[this.bossStumbles % BOSS_STUMBLE_LINES.length];
            }
            this.addPopup(this.playerX, 1.9, 0, `${this.activePursuer.name} is closing in!`, '#FF8A65');
          }
        } else if (!obs.nearMissAwarded) {
          // Clean vertical dodge feedback: rewarded for jumping cleanly over or sliding cleanly under!
          const jumpedOver = obs.minY === 0 && obs.maxY <= 1.38 && pMinY >= obs.maxY - 0.04 && pMinY < obs.maxY + 1.15;
          const slidUnder = obs.minY > 0.8 && this.slideTimer > 0 && pMaxY <= obs.minY + 0.02;
          if (jumpedOver || slidUnder) {
            obs.nearMissAwarded = true;
            this.nearMissCount += 1;
            this.dodgeStreak += 1;
            const mult = this.getScoreMultiplier();
            const bossBonus = this.gameMode === 'boss_chase' ? 40 : 0;
            const bonus = Math.round(35 * mult) + bossBonus;
            this.score += bonus;
            if (this.gameMode === 'boss_chase') {
              this.bossNarrowEscapes += 1;
              this.bossEscapesCount += 1;
              this.bossLine =
                BOSS_NARROW_ESCAPE_LINES[this.bossNarrowEscapes % BOSS_NARROW_ESCAPE_LINES.length];
            }
            this.chaseDistance = Math.min(95, this.chaseDistance + (slidUnder ? 4.5 : 4));
            this.nearMissFovKick = 2.2;
            this.audio.playNearMiss();
            const color = slidUnder ? '#4CE0B3' : '#FFE066';
            this.spawnBurst(this.playerX, slidUnder ? 0.55 : 0.95, 0, color, 8);
            this.spawnRingPulse(this.playerX, slidUnder ? 0.45 : 0.72, 0, color, 1.9, 0.32);
            this.addPopup(
              this.playerX,
              2.0,
              0,
              `${slidUnder ? 'Clean Slide!' : 'Nice Jump!'} +${bonus}`,
              color,
            );
            if (this.dodgeStreak >= 3) {
              this.dodgeStreak = 0;
              this.chaseDistance = Math.min(95, this.chaseDistance + 12);
              this.toastText = 'Escaped! Pursuer pushed back!';
              this.toastTimer = 2.1;
              this.audio.playPowerUp();
              this.spawnRingPulse(this.playerX, 0.28, 0, '#FFD43B', 3.2, 0.55);
            }
          }
        }
      } else if (
        obs.active &&
        obs.isHazard &&
        !obs.nearMissAwarded &&
        relS < 0.85 &&
        relS > -1.35 &&
        dx >= obs.halfWidth + heroHalfW &&
        dx < obs.halfWidth + 1.35 &&
        pMaxY > obs.minY &&
        pMinY < obs.maxY
      ) {
        obs.nearMissAwarded = true;
        this.nearMissCount += 1;
        this.dodgeStreak += 1;
        const mult = this.getScoreMultiplier();
        const bonus = Math.round(40 * mult) + (this.gameMode === 'boss_chase' ? 40 : 0);
        this.score += bonus;
        if (this.gameMode === 'boss_chase') {
          this.bossNarrowEscapes += 1;
          this.bossEscapesCount += 1;
          this.bossLine =
            BOSS_NARROW_ESCAPE_LINES[this.bossNarrowEscapes % BOSS_NARROW_ESCAPE_LINES.length];
        }
        this.chaseDistance = Math.min(95, this.chaseDistance + 5.5);
        this.nearMissFovKick = 2.8;
        this.audio.playNearMiss();
        this.spawnBurst(this.playerX, 1.05, 0, '#FFE066', 9);
        this.spawnRingPulse(this.playerX, 0.82, 0, '#FFE066', 2.0, 0.34);
        this.addPopup(this.playerX, 2.05, 0, `Close Call! +${bonus}`, '#FFE066');

        // 3 consecutive close calls push shopkeeper back with an escape surge!
        if (this.dodgeStreak >= 3) {
          this.dodgeStreak = 0;
          this.chaseDistance = Math.min(95, this.chaseDistance + 12);
          this.toastText = 'Escaped! Pursuer pushed back!';
          this.toastTimer = 2.1;
          this.audio.playPowerUp();
          this.spawnRingPulse(this.playerX, 0.28, 0, '#FFD43B', 3.2, 0.55);
        }
      }

      if (relS < -1.8 && obs.active && obs.isHazard) {
        obs.active = false;
        this.obstaclesDodged += 1;
        this.score += Math.round(15 * (this.doubleTimer > 0 ? 2 : 1));
      }

      if (relS < -14) {
        this.releaseObstacle(obs);
        this.obstacles.splice(i, 1);
      }
    }

    // Update collectibles along curved centerline & Food Magnet pull
    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const item = this.collectibles[i];
      const relS = item.sPos - this.distance;
      const isp = sampleRoad(item.sPos, loc);

      item.phase += dt * 3.2;
      if (item.kind === 'coin') {
        item.mesh.rotation.y += dt * 3.8;
        const glint = item.mesh.userData.coinGlint as THREE.Object3D | undefined;
        if (glint) glint.rotation.z -= dt * 4.5;
      } else if (item.kind === 'powerup') {
        item.mesh.rotation.y += dt * 2.1;
        const orbit = item.mesh.userData.orbitGroup as THREE.Object3D | undefined;
        if (orbit) orbit.rotation.y += dt * 2.9;
      } else {
        item.mesh.rotation.y += dt * 1.45;
      }

      let worldItemX = isp.x - curSample.x + getLaneOffset(item.lane, item.sPos, loc);
      let worldItemY = item.baseY + Math.sin(item.phase) * 0.13;

      if (
        this.magnetTimer > 0 &&
        (item.kind === 'food' || item.kind === 'coin') &&
        relS > -2.2 &&
        relS < 11
      ) {
        item.magnetPull = true;
      }

      if (item.magnetPull) {
        const pulledX = THREE.MathUtils.damp(item.mesh.position.x - curSample.x, this.playerX, 12, dt);
        item.mesh.position.x = pulledX + curSample.x;
        worldItemX = pulledX;
        worldItemY = THREE.MathUtils.damp(item.mesh.position.y, this.playerY + 0.85, 12, dt);
        item.mesh.position.y = worldItemY;
        item.sPos = THREE.MathUtils.damp(item.sPos, this.distance, 10, dt);
        item.mesh.position.z = -item.sPos;
      } else {
        item.mesh.position.set(isp.x + getLaneOffset(item.lane, item.sPos, loc), worldItemY, -item.sPos);
      }

      const dx = Math.abs(worldItemX - this.playerX);
      const dy = Math.abs(worldItemY - (this.playerY + (this.slideTimer > 0 ? 0.55 : 0.85)));
      const dz = Math.abs(relS);

      if (item.active && dx < 1.1 && dy < 1.28 && dz < 1.15) {
        item.active = false;
        this.collectItem(item, worldItemX, worldItemY, -relS);
        this.collectingAnims.push({
          mesh: item.mesh,
          age: 0,
          duration: 0.22,
          startScale: item.mesh.scale.x,
          startY: item.mesh.position.y,
          startX: item.mesh.position.x,
          startZ: item.mesh.position.z,
        });
        this.collectibles.splice(i, 1);
        continue;
      }

      if (relS < -12) {
        this.worldGroup.remove(item.mesh);
        this.collectibles.splice(i, 1);
      }
    }

    // Advance snappy collectible pop-and-vanish animations (score/sound already fired instantly)
    for (let i = this.collectingAnims.length - 1; i >= 0; i--) {
      const a = this.collectingAnims[i];
      a.age += dt;
      const t = Math.min(1, a.age / a.duration);
      if (t >= 1) {
        this.worldGroup.remove(a.mesh);
        this.collectingAnims.splice(i, 1);
        continue;
      }
      const pop = t < 0.35 ? 1 + (t / 0.35) * 0.38 : 1.38 * (1 - (t - 0.35) / 0.65);
      a.mesh.scale.setScalar(Math.max(0.05, a.startScale * pop));
      a.mesh.position.y = a.startY + t * 0.72;
      a.mesh.position.x = a.startX;
      a.mesh.position.z = a.startZ + t * 0.35;
      a.mesh.rotation.y += dt * 11;
    }

    // Balanced third-person runner camera (consistent across all 3 modes!):
    // Elevated & pulled back just enough to show all 3 lanes & upcoming obstacles early
    // while keeping Bappa/Mili (~24% viewport height) crisp and recognizable during runs, jumps & slides.
    const lookAheadSp = sampleRoad(this.distance + 16, loc);
    const curveShiftX = lookAheadSp.x - curSample.x;

    const chaseUrgencyFov = urgency > 0.55 ? (urgency - 0.55) * 2.4 : 0;
    const targetFov =
      (this.speedBoostTimer > 0 ? 64.5 : 60 + (this.speed - 13.8) * 0.16) +
      this.nearMissFovKick * 0.65 +
      this.collectFovPulse * 0.8 +
      chaseUrgencyFov -
      this.landingCamDip * 3.8;
    const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.01) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    const behindSp = sampleRoad(Math.max(0, this.distance - 4.6), loc);
    const targetCamX = behindSp.x - curSample.x + this.playerX * 0.64;
    this.camBaseX = THREE.MathUtils.damp(this.camBaseX, targetCamX, 10.5, dt);
    const targetCamY = 3.25 + this.playerY * 0.38 - this.landingCamDip * 0.65;
    this.camBaseY = THREE.MathUtils.damp(this.camBaseY, targetCamY, 8.5, dt);
    const targetCamZ =
      5.65 + (this.speedBoostTimer > 0 ? 0.4 : 0) - (urgency > 0.5 ? (urgency - 0.5) * 0.28 : 0);
    this.camBaseZ = THREE.MathUtils.damp(this.camBaseZ, targetCamZ, 6.0, dt);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.24;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.18;
    }

    this.camera.position.set(this.camBaseX + shakeX, this.camBaseY + shakeY, this.camBaseZ);
    _lookAt.set(
      curveShiftX * 0.56 + this.playerX * 0.28,
      1.05 + this.playerY * 0.28,
      -13.5,
    );
    this.camLookTarget.lerp(_lookAt, 1 - Math.exp(-11 * dt));
    this.camera.lookAt(this.camLookTarget);
    this.camera.rotation.z = THREE.MathUtils.damp(
      this.camera.rotation.z,
      -lean * 0.014 + curSample.yaw * 0.05,
      7.5,
      dt,
    );
  }

  private collectItem(item: CollectibleItem, wx: number, wy: number, wz: number): void {
    if (item.kind === 'coin') {
      this.coins += 1;
      const pts = 10 * (this.doubleTimer > 0 ? 2 : 1);
      this.score += pts;
      this.audio.playCoin();
      this.spawnBurst(wx, wy, wz, '#FFE066', 7);
      this.spawnRingPulse(wx, wy, wz, '#F5C438', 1.15, 0.24);
      if (this.elapsed - this.lastCoinPopupAt > 0.24) {
        this.lastCoinPopupAt = this.elapsed;
        this.addPopup(wx, wy + 0.48, wz, `+${pts}`, '#FFE582');
      }
      return;
    }

    if (item.kind === 'food' && item.food) {
      const f = item.food;
      this.foodsCollected += 1;
      this.foodCounts[f.id] = (this.foodCounts[f.id] ?? 0) + 1;
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.comboTimer = 3.4;

      const mult = this.getScoreMultiplier();
      if (mult > this.lastMultiplier) {
        this.audio.playMultiplierUp();
        this.spawnRingPulse(this.playerX, 0.24, 0, '#FFD43B', 2.8, 0.48);
      }
      this.lastMultiplier = mult;
      const earned = Math.round(f.points * mult);
      this.score += earned;

      // In Normal Play keep passive bonus combos unchanged; in Food Trail track dedicated 3-dish challenges
      if (this.gameMode === 'food_trail') {
        const challenge = getFoodTrailChallenge(this.trailStageIndex);
        if (
          challenge.targetFoods.includes(f.id) &&
          !this.trailCollected.has(f.id)
        ) {
          this.trailCollected.add(f.id);
          if (this.trailCollected.size >= 3) {
            this.trailCompletedThisRun += 1;
            const bonus = Math.round(challenge.bonusPoints * (this.doubleTimer > 0 ? 2 : 1));
            this.score += bonus;
            this.comboBonusPoints += bonus;
            this.chaseDistance = Math.min(95, this.chaseDistance + 18);
            const rewardCfg = POWERUPS[challenge.rewardPowerUp];
            this.activatePowerUp(challenge.rewardPowerUp);
            this.audio.playVictory();
            this.spawnBurst(this.playerX, 1.4, 0, '#5CE0A8', 18);
            this.spawnRingPulse(this.playerX, 0.9, 0, rewardCfg.color, 3.4, 0.62);
            this.foodComboLabel = `Trail ${challenge.index} Complete! +${bonus}`;
            this.foodComboTimer = 2.6;
            this.toastText = `Reward: ${rewardCfg.name} activated`;
            this.toastTimer = 2.6;
            this.trailStageIndex += 1;
            this.trailCollected.clear();
            this.trailFoodsSinceTarget = 0;
          } else {
            this.audio.playMultiplierUp();
            this.spawnRingPulse(wx, Math.max(0.22, wy - 0.1), wz, '#5CE0A8', 2.4, 0.42);
            this.toastText = `Food Trail ${this.trailCollected.size}/3 · ${f.name}!`;
            this.toastTimer = 1.6;
          }
        }
      } else {
        // Normal Play passive food category combos
        const cat = this.getFoodCategory(f.id);
        this.foodCatHistory.push(cat);
        if (this.foodCatHistory.length > 6) this.foodCatHistory.shift();

        let comboEvent: { label: string; bonus: number } | null = null;
        if (
          this.foodCatHistory.length === 6 &&
          this.foodCatHistory.includes('sweet') &&
          this.foodCatHistory.includes('savory')
        ) {
          comboEvent = { label: 'Kolkata Thali!', bonus: 250 };
          this.foodCatHistory = [];
        } else if (this.foodCatHistory.length >= 3) {
          const last3 = this.foodCatHistory.slice(-3);
          if (last3.every((c) => c === 'sweet')) {
            comboEvent = { label: 'Mishti Trio!', bonus: 150 };
            this.foodCatHistory = [];
          } else if (last3.every((c) => c === 'savory')) {
            comboEvent = { label: 'Street Feast!', bonus: 150 };
            this.foodCatHistory = [];
          }
        }

        if (comboEvent) {
          const b = Math.round(comboEvent.bonus * (this.doubleTimer > 0 ? 2 : 1));
          this.score += b;
          this.comboBonusPoints += b;
          this.foodCombosCount += 1;
          this.foodComboLabel = `${comboEvent.label} +${b}`;
          this.foodComboTimer = 2.2;
          this.chaseDistance = Math.min(95, this.chaseDistance + 9);
          this.audio.playPowerUp();
          this.spawnBurst(this.playerX, 1.35, 0, '#FFD43B', 14);
          this.spawnRingPulse(this.playerX, 0.9, 0, '#FFD43B', 3.0, 0.52);
        }
      }

      if (f.points >= this.topFoodPoints) {
        this.topFoodPoints = f.points;
        this.topFoodName = f.name;
      }

      this.chaseDistance = Math.min(95, this.chaseDistance + (f.rare ? 14 : 4.5));

      this.playerRig.triggerJoy();
      this.collectFovPulse = Math.min(1.0, this.collectFovPulse + (f.rare ? 0.9 : 0.42));
      this.audio.playFoodCollect(this.combo, f.rare);
      this.spawnBurst(wx, wy, wz, f.rare ? '#FFD43B' : f.color, f.rare ? 16 : 9);
      this.spawnRingPulse(wx, Math.max(0.2, wy - 0.1), wz, f.rare ? '#FFD43B' : f.color, f.rare ? 2.6 : 1.65, f.rare ? 0.46 : 0.3);
      this.addPopup(
        wx,
        wy + 0.65,
        wz,
        `+${earned} ${f.name}`,
        f.rare ? '#FFD43B' : '#FFF3CC',
        this.combo >= 3 ? `Combo ×${this.combo}` : undefined,
      );
      return;
    }

    if (item.kind === 'powerup' && item.powerUp) {
      const cfg = POWERUPS[item.powerUp];
      this.activatePowerUp(item.powerUp);
      this.playerRig.triggerJoy();
      this.collectFovPulse = Math.min(1.0, this.collectFovPulse + 0.65);
      this.spawnBurst(wx, wy, wz, cfg.color, 16);
      this.spawnRingPulse(this.playerX, 0.35, 0, cfg.color, 3.2, 0.54);
      this.spawnRingPulse(this.playerX, 0.6, 0, '#FFFFFF', 2.0, 0.32);
      const effectHint =
        item.powerUp === 'magnet'
          ? 'Pulls food & coins'
          : item.powerUp === 'shield'
            ? 'Blocks 1 hit'
            : item.powerUp === 'speed'
              ? 'Unstoppable dash!'
              : item.powerUp === 'double'
                ? '2× Points active!'
                : 'Deflects obstacles';
      this.addPopup(wx, wy + 0.85, 0, cfg.name, cfg.color, effectHint);
      this.toastText = `${cfg.name} — ${effectHint}`;
      this.toastTimer = 2.0;
    }
  }

  private activatePowerUp(id: PowerUpId): void {
    const cfg = POWERUPS[id];
    this.powerUpsUsed += 1;
    if (id === 'magnet') {
      this.magnetTimer = cfg.duration;
      this.audio.playMagnetActivate();
    } else if (id === 'shield') {
      this.shieldTimer = cfg.duration;
      this.audio.playShieldActivate();
    } else if (id === 'speed') {
      this.speedBoostTimer = cfg.duration;
      this.audio.playSpeedBoost();
    } else if (id === 'double') {
      this.doubleTimer = cfg.duration;
      this.audio.playPowerUp();
    } else if (id === 'protect') {
      this.protectTimer = cfg.duration;
      this.audio.playShieldActivate();
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (p.life > 0) {
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.vel.y -= 12 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += dt * 6;
        p.mesh.rotation.y += dt * 5;
        const alpha = p.life / p.maxLife;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
        p.mesh.scale.setScalar(0.5 + alpha * 0.7);
      }
    }

    for (const r of this.ringPulses) {
      if (r.life > 0) {
        r.life -= dt;
        if (r.life <= 0) {
          r.mesh.visible = false;
          continue;
        }
        const progress = 1 - r.life / r.maxLife;
        const ease = 1 - (1 - progress) * (1 - progress);
        r.mesh.scale.setScalar(0.32 + ease * r.maxScale);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.82;
      }
    }

    const showStreaks =
      this.screen === 'playing' &&
      this.highQuality &&
      (this.speedBoostTimer > 0 || this.speed > 24.5);
    for (const s of this.speedStreaks) {
      if (!showStreaks) {
        s.mesh.visible = false;
        continue;
      }
      s.mesh.visible = true;
      s.z += (this.speed * 1.4 + s.speed) * dt;
      if (s.z > 5.5) {
        s.z = -18 - Math.random() * 14;
      }
      const xOffset = this.playerX + s.side * (3.1 + Math.sin(this.elapsed * 2 + s.baseY) * 0.3);
      s.mesh.position.set(xOffset, s.baseY, s.z);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity =
        this.speedBoostTimer > 0 ? 0.5 : 0.24;
    }
  }

  private updatePopups(dt: number): void {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.age += dt;
      if (p.age > 0.95) {
        this.popups.splice(i, 1);
      }
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.isDisposed) return;
      const now = performance.now();
      const rawDt = Math.max(0, (now - this.lastFrameTimeMs) * 0.001);
      this.lastFrameTimeMs = now;
      const dt = Math.min(rawDt, 0.05);
      this.elapsed += dt;

      if (this.screen === 'playing') {
        this.updateGameplay(dt);
      } else if (this.screen === 'menu') {
        // Live golden-hour Dacres Lane showcase featuring BOTH Bappa and Mili!
        this.playerRig.root.position.set(0.18, 0, 0.25);
        this.playerRig.root.rotation.y = 0.22 + Math.sin(this.elapsed * 0.45) * 0.08;
        this.playerRig.update(dt, this.elapsed, 'idle', 0, 0);
        this.playerGltfCtrl?.update(dt, 'idle', 0);

        if (this.menuCompanionRig) {
          this.menuCompanionRig.root.visible = true;
          this.menuCompanionRig.root.position.set(1.22, 0, -0.35);
          this.menuCompanionRig.root.rotation.y = -0.22 + Math.cos(this.elapsed * 0.4) * 0.08;
          this.menuCompanionRig.update(dt, this.elapsed + 1.3, 'idle', 0, 0);
        }

        this.activeShopkeeperRig.root.position.set(0.7, 0, -4.4);
        this.activeShopkeeperRig.root.rotation.y = 0.08;
        this.activeShopkeeperRig.update(dt, this.elapsed, 'idle', 0, 0);
        this.shopkeeperGltfCtrls.get(this.activePursuer.id)?.update(dt, 'idle', 0);

        // Framed smoothly so both heroes stand clearly on the right-center of Dacres Lane
        const nextMenuFov = THREE.MathUtils.damp(this.camera.fov, 48, 5.5, dt);
        if (Math.abs(nextMenuFov - this.camera.fov) > 0.01) {
          this.camera.fov = nextMenuFov;
          this.camera.updateProjectionMatrix();
        }
        const menuCamX = -0.35 + Math.sin(this.elapsed * 0.24) * 0.26;
        const menuCamY = 1.52 + Math.sin(this.elapsed * 0.38) * 0.05;
        this.camBaseX = THREE.MathUtils.damp(this.camBaseX, menuCamX, 4.5, dt);
        this.camBaseY = THREE.MathUtils.damp(this.camBaseY, menuCamY, 4.5, dt);
        this.camBaseZ = THREE.MathUtils.damp(this.camBaseZ, 3.95, 4.5, dt);
        this.camera.position.set(this.camBaseX, this.camBaseY, this.camBaseZ);
        _v3b.set(0.2, 0.88, -1.6);
        this.camLookTarget.lerp(_v3b, 1 - Math.exp(-5.5 * dt));
        this.camera.lookAt(this.camLookTarget);

        // Gently bob menu showcase sweets
        for (let ci = 0; ci < this.collectibles.length; ci++) {
          const c = this.collectibles[ci];
          c.phase += dt * 2.5;
          c.mesh.rotation.y += dt * 1.4;
          c.mesh.position.y = c.baseY + Math.sin(c.phase) * 0.12;
        }
      } else if (this.screen === 'characters') {
        // Clean sunlit turntable portrait view showing front, side & back consistency!
        this.charPreviewYaw = THREE.MathUtils.damp(
          this.charPreviewYaw,
          this.targetCharPreviewYaw,
          8.5,
          dt,
        );
        this.playerRig.root.position.set(0, 0, 0);
        this.playerRig.root.rotation.y = this.charPreviewYaw;
        const previewSpeed = this.charPreviewPose === 'run' ? 14 : 0;
        this.playerRig.update(dt, this.elapsed, this.charPreviewPose, previewSpeed, 0);
        this.playerGltfCtrl?.update(dt, this.charPreviewPose, previewSpeed);

        // Smoothly ease into crisp full-body sunlit portrait framing head-to-shoe
        const nextCharFov = THREE.MathUtils.damp(this.camera.fov, 46, 6.0, dt);
        if (Math.abs(nextCharFov - this.camera.fov) > 0.01) {
          this.camera.fov = nextCharFov;
          this.camera.updateProjectionMatrix();
        }
        this.camBaseX = THREE.MathUtils.damp(this.camBaseX, 0, 5.5, dt);
        this.camBaseY = THREE.MathUtils.damp(this.camBaseY, 1.04, 5.5, dt);
        this.camBaseZ = THREE.MathUtils.damp(this.camBaseZ, 2.55, 5.5, dt);
        this.camera.position.set(this.camBaseX, this.camBaseY, this.camBaseZ);
        _v3b.set(0, 0.74, 0);
        this.camLookTarget.lerp(_v3b, 1 - Math.exp(-6.5 * dt));
        this.camera.lookAt(this.camLookTarget);
      } else if (this.screen === 'gameover') {
        // Turn hero smoothly toward the camera so facial expressions & victory celebration shine!
        const endAnim = this.isNewHighScore ? 'victory' : 'gameover';
        this.playerRig.root.position.set(this.playerX, 0, 0);
        this.playerRig.root.rotation.y = THREE.MathUtils.damp(
          this.playerRig.root.rotation.y,
          0.32,
          7.5,
          dt,
        );
        this.playerRig.update(dt, this.elapsed, endAnim, 0, 0);
        this.playerGltfCtrl?.update(dt, endAnim, 0);
        this.activeShopkeeperRig.root.position.set(
          THREE.MathUtils.damp(this.activeShopkeeperRig.root.position.x, this.playerX + 0.58, 7, dt),
          0,
          THREE.MathUtils.damp(this.activeShopkeeperRig.root.position.z, 1.25, 7, dt),
        );
        this.activeShopkeeperRig.root.rotation.y = THREE.MathUtils.damp(
          this.activeShopkeeperRig.root.rotation.y,
          -0.25,
          7,
          dt,
        );
        this.activeShopkeeperRig.update(dt, this.elapsed, 'gameover', 0, 0);
        this.shopkeeperGltfCtrls.get(this.activePursuer.id)?.update(dt, 'gameover', 0);

        this.camBaseX = THREE.MathUtils.damp(this.camBaseX, this.playerX + 0.68, 4, dt);
        this.camBaseY = THREE.MathUtils.damp(this.camBaseY, 1.28, 4, dt);
        this.camBaseZ = THREE.MathUtils.damp(this.camBaseZ, 3.05, 4, dt);
        this.camera.position.set(this.camBaseX, this.camBaseY, this.camBaseZ);
        _v3b.set(this.playerX + 0.16, 0.86, 0.25);
        this.camLookTarget.lerp(_v3b, 1 - Math.exp(-5.0 * dt));
        this.camera.lookAt(this.camLookTarget);

        if (this.isNewHighScore) {
          this.victoryBurstTimer -= dt;
          if (this.victoryBurstTimer <= 0) {
            this.victoryBurstTimer = 1.45;
            this.spawnBurst(
              this.playerX + (Math.random() - 0.5) * 0.8,
              1.4 + Math.random() * 0.5,
              0,
              Math.random() < 0.5 ? '#FFD43B' : '#FF8A65',
              10,
            );
            this.spawnRingPulse(this.playerX, 0.22, 0, '#FFD43B', 2.4, 0.58);
          }
        }
      }

      // Animate sidewalk pedestrians, overhead bunting & rising food-stall steam strictly in nearby visible range
      if (this.screen === 'playing' || this.screen === 'menu') {
        const curS = this.screen === 'playing' ? this.distance : 0;
        const t = this.elapsed;
        this.segments.forEach((seg) => {
          if (seg.sEnd < curS - 12 || seg.sStart > curS + 78) return;
          for (let i = 0; i < seg.pedestrians.length; i++) {
            seg.pedestrians[i].update(dt, t);
          }
          for (let j = 0; j < seg.swayDecor.length; j++) {
            seg.swayDecor[j].rotation.z = Math.sin(t * 2.1 + j * 0.9 + seg.segIndex) * 0.11;
          }
          for (let k = 0; k < seg.steamPuffs.length; k++) {
            const puff = seg.steamPuffs[k];
            const phase = (t * 0.65 + k * 0.43 + seg.segIndex * 0.27) % 1;
            const baseY = Number(puff.userData.baseY ?? 1.25);
            puff.position.y = baseY + phase * 0.72;
            const s = 0.65 + phase * 1.15;
            puff.scale.set(s, s * 1.25, s);
          }
        });

        // Subtle periodic Kolkata street ambience one-shots (quieter than music & gameplay SFX)
        this.ambientCueTimer -= dt;
        if (this.ambientCueTimer <= 0) {
          this.ambientCueTimer = (this.screen === 'playing' ? 4.2 : 6.0) + Math.random() * 3.8;
          const loc = LOCATION_CONFIGS[this.locationId];
          const roll = Math.random();
          if (loc.hasTrams && roll < 0.24) {
            this.audio.playAmbientTramBell();
          } else if (roll < 0.52) {
            this.audio.playAmbientHorn();
          } else if (roll < 0.78) {
            this.audio.playAmbientVendorCall();
          } else {
            this.audio.playAmbientSizzle();
          }
        }
      }

      // Gently drift golden dust motes in the sunlight
      if (this.dustMotes) {
        const pos = this.dustMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
        const speedDrift = this.screen === 'playing' ? this.speed * 0.45 : 0.45;
        for (let m = 0; m < pos.count; m++) {
          let z = pos.getZ(m) + speedDrift * dt;
          let y = pos.getY(m) + Math.sin(this.elapsed * 0.9 + m) * 0.14 * dt;
          if (z > 5) z = -32;
          if (y > 7.6) y = 2.2;
          if (y < 2.0) y = 7.2;
          pos.setZ(m, z);
          pos.setY(m, y);
        }
        pos.needsUpdate = true;
      }

      this.updateParticles(dt);
      this.updatePopups(dt);

      this.renderer.render(this.scene, this.camera);

      // Throttled HUD updates to keep React ultra-smooth
      this.hudEmitAccum += dt;
      if (this.screen === 'playing' && this.hudEmitAccum >= 0.08) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.isDisposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private emitHud(): void {
    const activePowerUps: ActivePowerUpState[] = [];
    if (this.magnetTimer > 0) {
      activePowerUps.push({
        id: 'magnet',
        name: POWERUPS.magnet.name,
        remaining: this.magnetTimer,
        duration: POWERUPS.magnet.duration,
        color: POWERUPS.magnet.color,
      });
    }
    if (this.shieldTimer > 0) {
      activePowerUps.push({
        id: 'shield',
        name: POWERUPS.shield.name,
        remaining: this.shieldTimer,
        duration: POWERUPS.shield.duration,
        color: POWERUPS.shield.color,
      });
    }
    if (this.speedBoostTimer > 0) {
      activePowerUps.push({
        id: 'speed',
        name: POWERUPS.speed.name,
        remaining: this.speedBoostTimer,
        duration: POWERUPS.speed.duration,
        color: POWERUPS.speed.color,
      });
    }
    if (this.doubleTimer > 0) {
      activePowerUps.push({
        id: 'double',
        name: POWERUPS.double.name,
        remaining: this.doubleTimer,
        duration: POWERUPS.double.duration,
        color: POWERUPS.double.color,
      });
    }

    if (this.protectTimer > 0) {
      activePowerUps.push({
        id: 'protect',
        name: POWERUPS.protect.name,
        remaining: this.protectTimer,
        duration: POWERUPS.protect.duration,
        color: POWERUPS.protect.color,
      });
    }

    const chaseIntensity =
      this.screen === 'playing'
        ? THREE.MathUtils.clamp(1 - (this.chaseDistance - 20) / 60, 0, 1)
        : 0;

    const activeBest =
      this.gameMode === 'food_trail'
        ? this.foodTrailBestScore
        : this.gameMode === 'boss_chase'
          ? this.bossChaseBestScore
          : this.bestScore;
    const foodTrailState =
      this.gameMode === 'food_trail'
        ? buildFoodTrailHudState(
            getFoodTrailChallenge(this.trailStageIndex),
            this.trailCollected,
            this.trailCompletedThisRun,
          )
        : null;
    const bossChaseState =
      this.gameMode === 'boss_chase'
        ? buildBossChaseHudState({
            distance: this.distance,
            chaseDistance: this.chaseDistance,
            wave: getBossWaveForDistance(this.distance),
            escapesCount: this.bossEscapesCount,
            narrowEscapes: this.bossNarrowEscapes,
            victory: this.bossVictory,
            line: this.bossLine,
            achievements: this.bossAchievements,
          })
        : null;

    this.callbacks.onHudUpdate({
      screen: this.screen,
      mode: this.gameMode,
      score: Math.round(this.score),
      bestScore: Math.max(activeBest, Math.round(this.score)),
      distance: Math.round(this.distance),
      foodsCollected: this.foodsCollected,
      coins: this.coins,
      nearMissCount: this.nearMissCount,
      obstaclesDodged: this.obstaclesDodged,
      speedKmh: Math.round(this.speed * 2.1),
      combo: this.combo,
      maxCombo: this.maxCombo,
      scoreMultiplier: this.getScoreMultiplier(),
      foodComboLabel: this.foodComboLabel,
      comboBonusPoints: this.comboBonusPoints,
      foodCombosCount: this.foodCombosCount,
      foodTrail: foodTrailState,
      foodTrailCompleted: this.trailCompletedThisRun,
      bossChase: bossChaseState,
      chaseDistance: Math.round(this.chaseDistance),
      chaseIntensity,
      pursuer: this.activePursuer,
      activePowerUps,
      shieldActive: this.shieldTimer > 0,
      protectActive: this.protectTimer > 0,
      topFoodName: this.topFoodName,
      topFoodPoints: this.topFoodPoints,
      isNewHighScore: this.isNewHighScore,
      caughtReason: this.caughtReason,
      popups:
        this.popups.length === 0
          ? KolkataRunnerEngine.EMPTY_POPUPS
          : this.popups.map(({ id, text, subtext, color, screenX, screenY }) => ({
              id,
              text,
              subtext,
              color,
              screenX,
              screenY,
            })),
      toastText: this.toastText,
      unlockedThisRun: this.unlockedThisRun,
      location: LOCATION_CONFIGS[this.locationId],
      roadLabel: this.currentRoadLabel,
      characterId: this.characterId,
    });
  }

  private handleResize(): void {
    const width = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight || 720);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.repeat) return; // Prevent accidental repeated lane shifts or jumps while holding a key!

    if (e.key === 'Escape') {
      if (this.screen === 'playing' || this.screen === 'paused') {
        e.preventDefault();
        this.togglePause();
      }
      return;
    }

    if (this.screen !== 'playing') return;

    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      e.preventDefault();
      this.triggerAction('left');
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      this.triggerAction('right');
    } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
      e.preventDefault();
      this.triggerAction('jump');
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      e.preventDefault();
      this.triggerAction('slide');
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    if (e.touches.length === 0) return;
    this.touchStartX = e.touches[0].clientX;
    this.touchStartY = e.touches[0].clientY;
  }

  private handleTouchEnd(e: TouchEvent): void {
    if (this.screen !== 'playing' || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - this.touchStartX;
    const dy = e.changedTouches[0].clientY - this.touchStartY;
    const minSwipe = 28;
    if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      this.triggerAction(dx > 0 ? 'right' : 'left');
    } else {
      this.triggerAction(dy < 0 ? 'jump' : 'slide');
    }
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    this.container.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    this.container.addEventListener('touchend', this.onTouchEndBound, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound);
  }

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    this.container.removeEventListener('touchstart', this.onTouchStartBound);
    this.container.removeEventListener('touchend', this.onTouchEndBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    if (this.customSkyTex) {
      this.customSkyTex.dispose();
      this.customSkyTex = null;
    }
    if (this.playerGltfCtrl) {
      this.playerGltfCtrl.dispose();
      this.playerGltfCtrl = null;
    }
    this.shopkeeperGltfCtrls.forEach((ctrl) => ctrl.dispose());
    this.shopkeeperGltfCtrls.clear();
    this.clearStreetSegments();
    this.assetLoader.dispose();
    this.texLib.dispose();
    this.pmremGenerator.dispose();
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        const mesh = obj as THREE.Mesh | THREE.Points;
        if (mesh.geometry && !mesh.geometry.userData?.shared && !disposedGeos.has(mesh.geometry)) {
          disposedGeos.add(mesh.geometry);
          mesh.geometry.dispose();
        }
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (m && !m.userData?.shared && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        });
      }
    });
    // Dispose any pooled obstacle meshes safely (skipping shared geometries/materials)
    this.obstaclePool.forEach((bucket) => {
      for (let i = 0; i < bucket.length; i++) {
        bucket[i].group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            if (mesh.geometry && !mesh.geometry.userData?.shared && !disposedGeos.has(mesh.geometry)) {
              disposedGeos.add(mesh.geometry);
              mesh.geometry.dispose();
            }
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (let m = 0; m < mats.length; m++) {
              const mat = mats[m];
              if (mat && !mat.userData?.shared && !disposedMats.has(mat)) {
                disposedMats.add(mat);
                mat.dispose();
              }
            }
          }
        });
      }
    });
    this.obstaclePool.clear();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { LANE_WIDTH };
