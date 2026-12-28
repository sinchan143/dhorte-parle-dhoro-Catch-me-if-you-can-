import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import type { CharacterAnimState } from '../models/characters';

/**
 * Reusable Production GLB/GLTF Asset Pipeline
 * --------------------------------------------------------------------------
 * Allows external Blender/Substance-authored .glb models to replace any
 * procedural hero asset (characters, vehicles, landmarks, foods) without
 * modifying engine logic.
 *
 * ZERO-404 POLICY: Manifest entries default to `undefined` so no unhosted
 * files are ever requested in preview builds. To enable a custom asset,
 * host the .glb in `/public/models/...` and assign its path here.
 */
export interface AssetManifest {
  characters?: Partial<Record<'bappa' | 'mili', string>>;
  shopkeepers?: Partial<Record<'kachuri_kaku' | 'mishti_da' | 'roll_dada', string>>;
  vehicles?: Partial<Record<'taxi' | 'tram' | 'bus' | 'van' | 'rickshaw' | 'hand_rickshaw', string>>;
  foods?: Record<string, string>;
}

export const ASSET_MANIFEST: AssetManifest = {
  // Drop production .glb paths here when hosting external assets (e.g. '/models/bappa.glb')
};

export interface LoadedGltfAsset {
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

const ANIM_ALIAS_MAP: Record<CharacterAnimState, string[]> = {
  idle: ['idle', 'stand', 'breathe'],
  run: ['run', 'sprint', 'jog', 'chase'],
  jump: ['jump', 'leap', 'air'],
  land: ['land', 'landing', 'recover'],
  slide: ['slide', 'roll', 'duck', 'crouch'],
  stumble: ['stumble', 'hit', 'trip', 'hurt'],
  victory: ['victory', 'win', 'cheer', 'celebrate'],
  gameover: ['gameover', 'caught', 'lose', 'defeat', 'angry'],
};

const ONE_SHOT_STATES = new Set<CharacterAnimState>(['jump', 'land', 'stumble', 'gameover']);

/**
 * Wraps THREE.AnimationMixer with smooth cross-fades between character states
 * and speed-matched playback for rigged skeletal GLB characters.
 */
export class GltfAnimationController {
  private mixer: THREE.AnimationMixer;
  private actions = new Map<CharacterAnimState, THREE.AnimationAction>();
  private currentState: CharacterAnimState | null = null;
  private currentAction: THREE.AnimationAction | null = null;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);

    (Object.keys(ANIM_ALIAS_MAP) as CharacterAnimState[]).forEach((state) => {
      const aliases = ANIM_ALIAS_MAP[state];
      const clip =
        clips.find((c) => aliases.some((a) => c.name.toLowerCase() === a)) ??
        clips.find((c) => aliases.some((a) => c.name.toLowerCase().includes(a)));
      if (clip) {
        const action = this.mixer.clipAction(clip);
        if (ONE_SHOT_STATES.has(state)) {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        } else {
          action.setLoop(THREE.LoopRepeat, Infinity);
        }
        this.actions.set(state, action);
      }
    });

    // Fallback to the first embedded clip if names don't match known aliases
    if (!this.actions.has('idle') && clips.length > 0) {
      this.actions.set('idle', this.mixer.clipAction(clips[0]));
    }
    if (!this.actions.has('run') && this.actions.has('idle')) {
      this.actions.set('run', this.actions.get('idle')!);
    }
  }

  public get hasClips(): boolean {
    return this.actions.size > 0;
  }

  public update(dt: number, state: CharacterAnimState, runSpeed: number): void {
    const nextAction =
      this.actions.get(state) ??
      this.actions.get('run') ??
      this.actions.get('idle') ??
      null;

    if (nextAction && state !== this.currentState) {
      const fadeDuration = state === 'land' || state === 'slide' ? 0.1 : 0.16;
      if (this.currentAction && this.currentAction !== nextAction) {
        this.currentAction.fadeOut(fadeDuration);
      }
      nextAction.reset().fadeIn(fadeDuration).play();
      this.currentAction = nextAction;
      this.currentState = state;
    }

    if (this.currentAction && state === 'run') {
      this.currentAction.timeScale = THREE.MathUtils.clamp(runSpeed / 13.8, 0.75, 1.85);
    } else if (this.currentAction) {
      this.currentAction.timeScale = 1.0;
    }

    this.mixer.update(dt);
  }

  public dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
    this.actions.clear();
  }
}

export class KolkataAssetLoader {
  private manager: THREE.LoadingManager;
  private gltfLoader: GLTFLoader;
  private cache = new Map<string, LoadedGltfAsset>();

  constructor(
    onProgress?: (url: string, loaded: number, total: number) => void,
  ) {
    this.manager = new THREE.LoadingManager();
    this.manager.onProgress = (url, loaded, total) => onProgress?.(url, loaded, total);
    this.gltfLoader = new GLTFLoader(this.manager);
  }

  /**
   * Loads & normalizes a GLB asset grounded flush at y = 0, facing -Z, scaled to targetHeight.
   * Uses SkeletonUtils.clone so rigged SkinnedMesh characters retain valid bone bindings.
   * Returns null immediately if no URL is configured so procedural fallbacks render cleanly.
   */
  public async loadNormalized(
    url: string | undefined,
    targetHeight: number,
  ): Promise<LoadedGltfAsset | null> {
    if (!url) return null;

    const cached = this.cache.get(url);
    if (cached) {
      return {
        scene: cloneSkeleton(cached.scene),
        animations: cached.animations,
      };
    }

    try {
      const gltf = await this.gltfLoader.loadAsync(url);
      const root = gltf.scene;

      // Normalize scale and ground bottom-center at y = 0
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = size.y > 0.001 ? targetHeight / size.y : 1;
      root.scale.setScalar(scale);
      root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      });

      const entry: LoadedGltfAsset = { scene: root, animations: gltf.animations };
      this.cache.set(url, entry);
      return {
        scene: cloneSkeleton(root),
        animations: gltf.animations,
      };
    } catch {
      return null;
    }
  }

  public dispose(): void {
    this.cache.forEach((asset) => {
      asset.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mat) => mat?.dispose());
        }
      });
    });
    this.cache.clear();
  }
}
