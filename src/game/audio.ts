/**
 * DHORTE PARLE DHORO — Arcade Racing Audio & Kolkata Soundscape Engine
 *
 * Original procedurally synthesized instrumental soundtrack (138–150 BPM):
 * - 4-bar evolving arcade groove with A/B lead phrases, bassline, chord stabs,
 *   snare fill turnarounds, and dynamic chase-intensity percussion layers.
 * - Soft Kolkata street ambience bed (filtered breeze & distant crowd murmer)
 *   that ducks cleanly on menu/pause and respects independent volume sliders.
 * - Cooldown-guarded SFX library: tram bells, Ambassador horns, bus engine,
 *   vendor calls, footsteps, jump/land, slide, food/combo/multiplier chimes,
 *   power-up signatures, collision/shield cues, victory, and game-over stings.
 *
 * Zero external audio URLs or missing files — 100% Web Audio API self-contained.
 */

export type MusicState = 'menu' | 'gameplay' | 'chase';

// Upbeat arcade progression: Am -> F -> C -> G (32 sixteenth steps = 2 bars)
const RACING_BASS = [
  110.0, 0, 220.0, 110.0, 110.0, 0, 220.0, 110.0,
  87.31, 0, 174.61, 87.31, 87.31, 0, 174.61, 87.31,
  130.81, 0, 261.63, 130.81, 130.81, 0, 261.63, 130.81,
  98.0, 0, 196.0, 98.0, 123.47, 0, 196.0, 146.83,
];

const RACING_LEAD_A = [
  440.0, 0, 523.25, 0, 659.25, 587.33, 523.25, 0,
  349.23, 0, 440.0, 0, 523.25, 440.0, 392.0, 0,
  523.25, 0, 659.25, 0, 783.99, 659.25, 587.33, 523.25,
  587.33, 0, 493.88, 0, 392.0, 493.88, 587.33, 0,
];

const RACING_LEAD_B = [
  659.25, 0, 587.33, 523.25, 440.0, 0, 523.25, 659.25,
  698.46, 0, 659.25, 523.25, 440.0, 0, 349.23, 440.0,
  783.99, 0, 659.25, 523.25, 587.33, 659.25, 783.99, 0,
  698.46, 659.25, 587.33, 0, 493.88, 0, 587.33, 783.99,
];

const RACING_CHORDS: Array<[number, number, number]> = [
  [220.0, 261.63, 329.63], // Am
  [174.61, 220.0, 261.63], // F
  [261.63, 329.63, 392.0], // C
  [196.0, 246.94, 293.66], // G
];

export class KolkataAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private crowdSource: AudioBufferSourceNode | null = null;
  private trafficLfo: OscillatorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private schedulerTimer: number | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private loopBar = 0;

  private masterVolume = 0.9;
  private musicVolume = 0.5;
  private sfxVolume = 0.78;
  private muted = false;

  private isPlayingMusic = false;
  private isPaused = false;
  private musicState: MusicState = 'gameplay';
  private chaseIntensity = 0;

  // Overlap-prevention cooldown timestamps (seconds in AudioContext time)
  private lastFootstepTime = 0;
  private lastCoinTime = 0;
  private lastHornTime = 0;
  private lastBellTime = 0;
  private lastVendorTime = 0;
  private lastMultTime = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -12;
      this.compressor.knee.value = 16;
      this.compressor.ratio.value = 4.0;
      this.compressor.attack.value = 0.006;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();

      this.musicGain.connect(this.compressor);
      this.sfxGain.connect(this.compressor);
      this.ambienceGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.buildSharedNoiseBuffer();
      this.startAmbienceBed();
      this.applyVolumes();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private buildSharedNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-tinted noise so ambience and slides sound organic, not harsh
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      data[i] = Math.max(-1, Math.min(1, white * 0.55 + last * 1.45));
    }
    this.noiseBuffer = buf;
  }

  private startAmbienceBed(): void {
    if (!this.ctx || !this.noiseBuffer || !this.ambienceGain || this.ambienceSource) return;

    // Layer 1: Gentle Kolkata distant traffic rumble breathing softly via slow LFO
    const trafficSrc = this.ctx.createBufferSource();
    trafficSrc.buffer = this.noiseBuffer;
    trafficSrc.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    lp.Q.value = 0.7;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 72;

    const trafficGain = this.ctx.createGain();
    trafficGain.gain.value = 0.78;

    const lfo = this.ctx.createOscillator();
    const lfoDepth = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    lfoDepth.gain.value = 65;
    lfo.connect(lfoDepth);
    lfoDepth.connect(lp.frequency);
    lfo.start();
    this.trafficLfo = lfo;

    trafficSrc.connect(hp);
    hp.connect(lp);
    lp.connect(trafficGain);
    trafficGain.connect(this.ambienceGain);
    trafficSrc.start();
    this.ambienceSource = trafficSrc;

    // Layer 2: Soft street conversation / bazaar murmur band-limited to warm vocal range
    const crowdSrc = this.ctx.createBufferSource();
    crowdSrc.buffer = this.noiseBuffer;
    crowdSrc.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 540;
    bp.Q.value = 1.4;
    const crowdGain = this.ctx.createGain();
    crowdGain.gain.value = 0.24;
    crowdSrc.connect(bp);
    bp.connect(crowdGain);
    crowdGain.connect(this.ambienceGain);
    crowdSrc.start();
    this.crowdSource = crowdSrc;
  }

  public setVolumes(master: number, music: number, sfx: number, muted: boolean): void {
    this.masterVolume = Math.max(0, Math.min(1, master));
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.03);
    const musicDuck = this.musicState === 'menu' ? 0.22 : this.musicState === 'chase' ? 0.44 : 0.38;
    this.musicGain.gain.setTargetAtTime(this.musicVolume * musicDuck, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.72, now, 0.03);
    const ambLevel = this.isPaused ? 0 : this.musicState === 'menu' ? 0.03 : 0.055;
    this.ambienceGain.gain.setTargetAtTime(this.sfxVolume * ambLevel, now, 0.14);
  }

  public setMusicState(state: MusicState): void {
    if (this.musicState === state) return;
    this.musicState = state;
    this.applyVolumes();
  }

  public setChaseIntensity(intensity: number): void {
    this.chaseIntensity = Math.max(0, Math.min(1, intensity));
  }

  public startMusic(): void {
    this.unlock();
    this.isPaused = false;
    this.applyVolumes();
    if (this.isPlayingMusic || !this.ctx) return;

    this.isPlayingMusic = true;
    this.stepIndex = 0;
    this.loopBar = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.05;

    const scheduleAheadTime = 0.14;
    this.schedulerTimer = window.setInterval(() => {
      if (!this.isPlayingMusic || !this.ctx) return;
      if (this.isPaused || this.ctx.state !== 'running') {
        this.nextNoteTime = this.ctx.currentTime + 0.05;
        return;
      }

      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadTime) {
        this.scheduleRacingStep(this.stepIndex, this.nextNoteTime);
        const bpm = this.musicState === 'chase' ? 144 + this.chaseIntensity * 6 : 138;
        const sixteenthSec = 60 / bpm / 4;
        this.nextNoteTime += sixteenthSec;
        this.stepIndex += 1;
        if (this.stepIndex >= 32) {
          this.stepIndex = 0;
          this.loopBar = (this.loopBar + 1) % 4;
        }
      }
    }, 25);
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    this.applyVolumes();
  }

  public stopMusic(): void {
    this.isPlayingMusic = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private scheduleRacingStep(step: number, t: number): void {
    if (!this.ctx || !this.musicGain || this.muted) return;
    const isMenu = this.musicState === 'menu';
    const isChase = this.musicState === 'chase' || this.chaseIntensity > 0.42;

    // 1. Punchy four-on-the-floor kick drum (lighter on menu)
    if (step % 4 === 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isChase ? 156 : 148, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(isMenu ? 0.24 : 0.46, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.15);
    }

    // 2. Crisp backbeat snare on 2 & 4 + turnaround fill on bar 3
    const isSnareFill = this.loopBar === 3 && (step === 28 || step === 30 || step === 31);
    if ((step % 8 === 4 || isSnareFill) && this.noiseBuffer && !isMenu) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = isSnareFill ? 2250 : 1850;
      filter.Q.value = 0.85;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(isSnareFill ? 0.18 : 0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (isSnareFill ? 0.075 : 0.11));
      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      src.start(t);
      src.stop(t + 0.12);
    }

    // 3. Off-beat closed hi-hat + energetic 16th shaker pulse during chase sequences
    if (this.noiseBuffer && (step % 2 === 0 || step % 4 === 2 || isChase)) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = step % 2 === 1 ? 9200 : 7200;
      const g = this.ctx.createGain();
      const accent = step % 4 === 2 ? 0.105 : step % 2 === 1 ? 0.032 : 0.045;
      g.gain.setValueAtTime(isMenu ? accent * 0.45 : accent, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (step % 4 === 2 ? 0.052 : 0.024));
      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      src.start(t);
      src.stop(t + 0.058);
    }

    // 4. Driving octave synth bassline (brighter filter cutoff as chase intensifies)
    const bassFreq = RACING_BASS[step];
    if (bassFreq > 0) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassFreq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isChase ? 1120 : isMenu ? 540 : 780, t);
      filter.frequency.exponentialRampToValueAtTime(240, t + 0.11);
      g.gain.setValueAtTime(isMenu ? 0.12 : 0.19, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }

    // 5. Arcade lead melody alternating A/B phrases for musical lift
    const leadFreq = (this.loopBar % 2 === 0 ? RACING_LEAD_A : RACING_LEAD_B)[step];
    if (leadFreq > 0 && !isMenu) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = this.loopBar === 2 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(isChase && this.loopBar === 3 ? leadFreq * 1.122 : leadFreq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isChase ? 2800 : 2300, t);
      filter.frequency.exponentialRampToValueAtTime(950, t + 0.16);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(this.loopBar === 2 ? 0.115 : 0.082, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.18);
    }

    // 6. Clean rhythmic chord pulse on bar starts (+ syncopated stab on bar 2/chase)
    const chordHit = step % 8 === 0 || (isChase && step % 8 === 6);
    if (chordHit) {
      const chord = RACING_CHORDS[Math.floor(step / 8)];
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = isMenu ? 920 : 1450;
      const g = this.ctx.createGain();
      const stab = step % 8 === 6;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(stab ? 0.038 : 0.056, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + (stab ? 0.16 : 0.42));
      chord.forEach((f) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        osc.connect(filter);
        osc.start(t);
        osc.stop(t + (stab ? 0.18 : 0.44));
      });
      filter.connect(g);
      g.connect(this.musicGain);
    }
  }

  // ==================== SFX LIBRARY ====================

  private canPlaySfx(): boolean {
    return Boolean(this.ctx && this.sfxGain && !this.muted && this.ctx.state === 'running');
  }

  public playGameStart(): void {
    this.playTramBell();
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const s = t + 0.06 + i * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.22, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(s);
      osc.stop(s + 0.26);
    });
  }

  public playFootstep(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastFootstepTime < 0.095) return;
    this.lastFootstepTime = t;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98 + Math.random() * 24, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.04);
    g.gain.setValueAtTime(0.075, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.048);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.052);
  }

  public playLaneShift(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.065);
    g.gain.setValueAtTime(0.13, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.078);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.085);
  }

  public playJump(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.14);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  public playLanding(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.085);
    g.gain.setValueAtTime(0.21, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  public playSlide(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1550, t);
    filter.frequency.exponentialRampToValueAtTime(420, t + 0.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.22);
  }

  public playCoin(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastCoinTime < 0.05) return;
    this.lastCoinTime = t;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, t);
    osc.frequency.setValueAtTime(1396.91, t + 0.045);
    g.gain.setValueAtTime(0.17, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public playMultiplierUp(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastMultTime < 0.45) return;
    this.lastMultTime = t;
    [659.25, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const s = t + i * 0.05;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.18, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.22);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(s);
      osc.stop(s + 0.24);
    });
  }

  public playFoodCollect(combo: number, rare = false): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const base = 440 * Math.pow(1.06, Math.min(combo, 12));
    const notes = rare ? [base, base * 1.25, base * 1.5, base * 2] : [base, base * 1.25];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = t + i * 0.052;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = rare ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(rare ? 0.25 : 0.21, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + (rare ? 0.3 : 0.18));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.32);
    });
  }

  public playNearMiss(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, t);
    filter.frequency.exponentialRampToValueAtTime(620, t + 0.16);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.17, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.18);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, t + 0.02);
    osc.frequency.exponentialRampToValueAtTime(1318.5, t + 0.12);
    g.gain.setValueAtTime(0.2, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t + 0.02);
    osc.stop(t + 0.2);
  }

  public playPowerUp(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [587.33, 739.99, 880.0, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const s = t + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.23, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(s);
      osc.stop(s + 0.26);
    });
  }

  public playShieldActivate(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const s = t + i * 0.045;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.21, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.34);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(s);
      osc.stop(s + 0.36);
    });
  }

  public playMagnetActivate(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [329.63, 493.88].forEach((base, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base, t + idx * 0.04);
      osc.frequency.exponentialRampToValueAtTime(base * 2.0, t + 0.24 + idx * 0.04);
      g.gain.setValueAtTime(0.2, t + idx * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3 + idx * 0.04);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + idx * 0.04);
      osc.stop(t + 0.32 + idx * 0.04);
    });
  }

  public playSpeedBoost(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(600, t);
      filter.frequency.exponentialRampToValueAtTime(3200, t + 0.26);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.19, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      src.connect(filter);
      filter.connect(ng);
      ng.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.3);
    }
    [440, 659.25, 880].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      osc.frequency.setValueAtTime(freq, t + i * 0.035);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.24 + i * 0.035);
      g.gain.setValueAtTime(0.11, t + i * 0.035);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28 + i * 0.035);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + i * 0.035);
      osc.stop(t + 0.3 + i * 0.035);
    });
  }

  public playTramBell(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastBellTime < 0.7) return;
    this.lastBellTime = t;
    for (let ring = 0; ring < 2; ring++) {
      const start = t + ring * 0.2;
      [1680, 2520, 3360].forEach((freq, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(idx === 0 ? 0.18 : 0.08, start);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + 0.32);
      });
    }
  }

  public playTaxiHorn(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastHornTime < 0.55) return;
    this.lastHornTime = t;
    [0, 0.18].forEach((offset) => {
      const start = t + offset;
      [392, 494].forEach((freq) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);
        filter.type = 'bandpass';
        filter.frequency.value = 880;
        g.gain.setValueAtTime(0.11, start);
        g.gain.exponentialRampToValueAtTime(0.001, start + 0.125);
        osc.connect(filter);
        filter.connect(g);
        g.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + 0.14);
      });
    });
  }

  /** Playful distant street-hawker cadence ("Cha-garom!" / "Phuchka!") */
  public playVendorCall(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    if (t - this.lastVendorTime < 5.0) return;
    this.lastVendorTime = t;
    const notes: Array<[number, number, number]> = [
      [392, 0.0, 0.12],
      [494, 0.13, 0.2],
    ];
    notes.forEach(([freq, offset, dur]) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = t + offset;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.08, start + dur * 0.5);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, start + dur);
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 2.0;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.12, start + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + dur + 0.03);
    });
  }

  // ==================== SUBTLE DISTANT AMBIENCE ONE-SHOTS ====================

  private canPlayAmbience(): boolean {
    return Boolean(this.ctx && this.ambienceGain && !this.muted && !this.isPaused && this.ctx.state === 'running');
  }

  public playAmbientHorn(): void {
    if (!this.canPlayAmbience() || !this.ctx || !this.ambienceGain) return;
    const t = this.ctx.currentTime;
    [0, 0.19].forEach((offset) => {
      if (!this.ctx || !this.ambienceGain) return;
      const start = t + offset;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(385 + Math.random() * 25, start);
      filter.type = 'lowpass';
      filter.frequency.value = 720;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.18, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.ambienceGain);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  public playAmbientTramBell(): void {
    if (!this.canPlayAmbience() || !this.ctx || !this.ambienceGain) return;
    const t = this.ctx.currentTime;
    for (let ring = 0; ring < 2; ring++) {
      const start = t + ring * 0.24;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1640, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.16, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(g);
      g.connect(this.ambienceGain);
      osc.start(start);
      osc.stop(start + 0.3);
    }
  }

  public playAmbientVendorCall(): void {
    if (!this.canPlayAmbience() || !this.ctx || !this.ambienceGain) return;
    const t = this.ctx.currentTime;
    const notes: Array<[number, number, number]> = [
      [355 + Math.random() * 45, 0.0, 0.14],
      [445 + Math.random() * 45, 0.15, 0.22],
    ];
    notes.forEach(([freq, offset, dur]) => {
      if (!this.ctx || !this.ambienceGain) return;
      const start = t + offset;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.07, start + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.9, start + dur);
      filter.type = 'bandpass';
      filter.frequency.value = 980;
      filter.Q.value = 2.2;
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.17, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.ambienceGain);
      osc.start(start);
      osc.stop(start + dur + 0.03);
    });
  }

  public playAmbientSizzle(): void {
    if (!this.canPlayAmbience() || !this.ctx || !this.ambienceGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(this.ambienceGain);
    src.start(t);
    src.stop(t + 0.58);
  }

  public playBusEngine(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(76, t);
    osc.frequency.linearRampToValueAtTime(58, t + 0.4);
    filter.type = 'lowpass';
    filter.frequency.value = 210;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.15, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.46);
  }

  public playShopkeeperShout(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.linearRampToValueAtTime(340, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.28);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(780, t);
    filter.Q.value = 2.4;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.17, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public playStumble(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.22);
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  public playShieldBreak(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [880, 660, 440, 310].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.04);
      g.gain.setValueAtTime(0.22, t + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.04 + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + i * 0.04);
      osc.stop(t + i * 0.04 + 0.18);
    });
  }

  public playVictory(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const s = t + i * 0.1;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, s);
      g.gain.setValueAtTime(0.24, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + (i === 3 ? 0.5 : 0.18));
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(s);
      osc.stop(s + 0.52);
    });
  }

  public playGameOver(): void {
    if (!this.canPlaySfx() || !this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [392, 349.23, 311.13, 261.63].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const s = t + i * 0.15;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.value = 960;
      osc.frequency.setValueAtTime(freq, s);
      if (i === 3) {
        osc.frequency.linearRampToValueAtTime(freq * 0.85, s + 0.42);
      }
      g.gain.setValueAtTime(0.21, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + (i === 3 ? 0.5 : 0.17));
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(s);
      osc.stop(s + 0.52);
    });
  }

  public dispose(): void {
    this.stopMusic();
    [this.ambienceSource, this.crowdSource].forEach((node) => {
      if (node) {
        try {
          node.stop();
          node.disconnect();
        } catch {
          // Ignore already-stopped source
        }
      }
    });
    this.ambienceSource = null;
    this.crowdSource = null;
    if (this.trafficLfo) {
      try {
        this.trafficLfo.stop();
        this.trafficLfo.disconnect();
      } catch {
        // Ignore already-stopped oscillator
      }
      this.trafficLfo = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
