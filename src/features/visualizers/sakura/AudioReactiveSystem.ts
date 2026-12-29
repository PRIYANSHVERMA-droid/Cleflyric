import { SongDirector, type Section } from './SongDirector';
import { getLiveProgressMs } from '@/utils/playbackClock';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import { audioEngine } from '@/utils/audioAnalyser';

export interface AudioReactiveState {
  bass: number;
  mid: number;
  high: number;
  energy: number;
  waterWaveBoost: number;
  lightingBoost: number;
  lanternBoost: number;
  windBoost: number;
  petalSpeedBoost: number;
  petalShimmer: number;
  atmosphereBoost: number;
  exposureBoost: number;
  section: Section;
  pulse: number;
  swell: number;
  bloom: number;
  triggerWaterRipple: boolean;
}

export interface AudioReactiveParams {
  dt: number;
  isPlaying: boolean;
  beatSync: boolean;
  reducedMotion: boolean;
  intensity: number;
  energyHint: number;
  trackId?: string;
}

function expSmooth(
  current: number,
  target: number,
  dt: number,
  attack: number,
  release: number
): number {
  const rate = target > current ? attack : release;
  const alpha = 1 - Math.exp(-Math.max(0, dt) * rate);
  return current + (target - current) * alpha;
}

/**
 * Cinematic music-reactivity governor for the 3D Sakura environment.
 * Uses adaptive rolling peak normalization and slow asymmetric smoothing so the
 * scene breathes musically without bouncing trees, distorting mountains, or flashing lights.
 */
export class AudioReactiveSystem {
  private peakBass = 0.42;
  private peakMid = 0.42;
  private peakHigh = 0.36;
  private peakEnergy = 1.05;

  private smoothBass = 0;
  private smoothMid = 0;
  private smoothHigh = 0;
  private smoothEnergy = 0;

  private track?: string;
  private readonly director = new SongDirector();
  private rippleCooldown = 0;

  public readonly state: AudioReactiveState = {
    bass: 0,
    mid: 0,
    high: 0,
    energy: 0,
    waterWaveBoost: 0,
    lightingBoost: 0,
    lanternBoost: 0,
    windBoost: 0,
    petalSpeedBoost: 0,
    petalShimmer: 0,
    atmosphereBoost: 0,
    exposureBoost: 0,
    section: 'idle',
    pulse: 0,
    swell: 0,
    bloom: 0,
    triggerWaterRipple: false,
  };

  public update(params: AudioReactiveParams): AudioReactiveState {
    const dt = Math.min(0.05, Math.max(0, params.dt));
    if (this.track !== params.trackId) {
      this.track = params.trackId;
      this.smoothBass = this.smoothMid = this.smoothHigh = this.smoothEnergy = 0;
      this.rippleCooldown = 0;
      this.peakBass = this.peakMid = 0.42;
      this.peakHigh = 0.36;
      this.peakEnergy = 1.05;
    }
    const active = params.isPlaying && params.beatSync && params.intensity > 0;
    const motionScale = params.reducedMotion ? 0.25 : 1.0;
    const intensityScale = Math.min(1.25, Math.max(0, params.intensity)) * motionScale;

    this.rippleCooldown = Math.max(0, this.rippleCooldown - dt);
    let triggerWaterRipple = false;

    let targetBass = 0;
    let targetMid = 0;
    let targetHigh = 0;
    let targetEnergy = 0;

    const director = this.director;
    const track = useCleflyricStore.getState().playback.track;
    const time = getLiveProgressMs();
    if (active) {
      const frame = audioEngine.sample(dt, params.energyHint, params.trackId, params.isPlaying);
      const rawBass = Number.isFinite(frame.bass) ? frame.bass : 0;
      let rawMid = Number.isFinite(frame.mid) ? frame.mid : 0;
      let rawHigh = Number.isFinite(frame.high) ? frame.high : 0;
      let rawEnergy = Number.isFinite(frame.energy) ? frame.energy : 0;
      if (frame.isLiveAudio) {
        // The shared analyser emits 64 taps across 3/4 of Nyquist. Include
        // vocals and strings, and ignore the synthetic energy floor on silence.
        let body = 0,
          air = 0;
        for (let i = 1; i < 40; i++) {
          const power = (frame.bands[i] / 255) ** 2;
          if (i < 10) body += power;
          else air += power;
        }
        rawMid = Math.sqrt(body / 9);
        rawHigh = Math.sqrt(air / 30);
        rawEnergy = 0.35 + rawBass * 0.32 + rawMid * 0.48 + rawHigh * 0.2;
      }

      // Adaptive rolling peak normalization with safe floors for quiet acoustic tracks
      const peakDecay = Math.exp(-dt * 0.18);
      this.peakBass = Math.max(0.36, this.peakBass * peakDecay, rawBass);
      this.peakMid = Math.max(0.36, this.peakMid * peakDecay, rawMid);
      this.peakHigh = Math.max(0.28, this.peakHigh * peakDecay, rawHigh);
      this.peakEnergy = Math.max(0.95, this.peakEnergy * peakDecay, rawEnergy);

      targetBass = Math.min(1, Math.max(0, rawBass / this.peakBass));
      targetMid = Math.min(1, Math.max(0, rawMid / this.peakMid));
      targetHigh = Math.min(1, Math.max(0, rawHigh / this.peakHigh));
      targetEnergy = Math.min(
        1,
        Math.max(0, (rawEnergy - 0.35) / Math.max(0.35, this.peakEnergy - 0.35))
      );

      director.update(
        dt,
        track?.id ?? params.trackId,
        time,
        track?.durationMs ?? 0,
        true,
        frame.isLiveAudio,
        frame.beatHit,
        frame.isBarDownbeat,
        targetEnergy,
        targetBass
      );
      if (
        !params.reducedMotion &&
        director.downbeat &&
        this.rippleCooldown <= 0 &&
        this.smoothBass > 0.22
      ) {
        this.rippleCooldown = 1.35;
        triggerWaterRipple = true;
      }
    }

    if (!active) director.update(dt, params.trackId, time, 0, false, false, false, false, 0, 0);
    const drive = params.reducedMotion ? 0 : Math.min(1, intensityScale);
    this.state.section = director.section;
    this.state.pulse = director.pulse * drive;
    this.state.swell = director.swell * drive;
    this.state.bloom = director.bloom * drive;

    // Slow, velvety attack & release (zero frame-to-frame jitter or beat strobing)
    this.smoothBass = expSmooth(this.smoothBass, targetBass, dt, 4.5, 2.0);
    this.smoothMid = expSmooth(this.smoothMid, targetMid, dt, 2.6, 1.4);
    this.smoothHigh = expSmooth(this.smoothHigh, targetHigh, dt, 3.4, 1.8);
    this.smoothEnergy = expSmooth(this.smoothEnergy, targetEnergy, dt, 1.3, 0.85);

    const b = Math.min(1, Math.max(0, this.smoothBass * intensityScale));
    const m = Math.min(1, Math.max(0, this.smoothMid * intensityScale));
    const h = Math.min(1, Math.max(0, this.smoothHigh * intensityScale));
    const e = Math.min(1, Math.max(0, this.smoothEnergy * intensityScale));

    this.state.bass = this.smoothBass;
    this.state.mid = this.smoothMid;
    this.state.high = this.smoothHigh;
    this.state.energy = this.smoothEnergy;
    this.state.waterWaveBoost = Math.min(0.56, b * 0.36 + this.state.pulse * 0.2);
    this.state.lightingBoost = Math.min(0.05, m * 0.048);
    this.state.lanternBoost = Math.min(0.32, m * 0.17 + this.state.pulse * 0.14);
    this.state.windBoost = Math.min(0.55, h * 0.24 + b * 0.04 + this.state.bloom * 0.25);
    this.state.petalSpeedBoost = Math.min(
      0.8,
      h * 0.3 + this.state.swell * 0.17 + this.state.bloom * 0.33
    );
    this.state.petalShimmer = Math.min(0.14, h * 0.13);
    this.state.atmosphereBoost = Math.min(0.14, e * 0.13);
    this.state.exposureBoost = Math.min(0.025, e * 0.022);
    this.state.triggerWaterRipple = triggerWaterRipple;

    return this.state;
  }
}
