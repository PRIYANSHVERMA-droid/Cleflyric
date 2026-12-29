import * as THREE from 'three';
import { AudioReactiveSystem, type AudioReactiveState } from './AudioReactiveSystem';
import {
  DAY_LIGHTING,
  DAY_SUN_DIR,
  NIGHT_LIGHTING,
  NIGHT_MOON_DIR,
  lerpColor,
} from './EnvironmentLighting';
import type { LoadedSakuraAssets, SakuraCameraAnchor } from './EnvironmentLoader';
import type {
  BlossomShaderHandle,
  LandscapeLayerHandle,
  LanternMaterialHandle,
} from './EnvironmentMaterials';
import { FogSystem } from './FogSystem';
import { LanternSystem } from './LanternSystem';
import { PetalSystem } from './PetalSystem';
import { WaterSystem } from './WaterSystem';
import { Festival } from './Festival';
import { CameraRig } from './CameraRig';
import { Wildlife } from './Wildlife';
import { Weather } from './Weather';
import { settings, interaction } from './SakuraSettings';
import { WindSystem } from './WindSystem';

export interface FramedCameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

/**
 * Computes responsive framing matching Stillwater.blend's pulled-back wide view,
 * ensuring the 12.8m canopy, rocky island, stone lantern, and water reflection area
 * stay generously framed on both widescreen and narrower viewports.
 */
export function computeResponsiveCamera(
  wideAnchor: SakuraCameraAnchor,
  aspect: number
): FramedCameraPose {
  const basePos = wideAnchor.position;
  const target: [number, number, number] = wideAnchor.target ?? [0.0, 2.65, 0.0];
  const baseFov = wideAnchor.fov || 33.0;
  const refAspect = 16 / 9;
  const pullBack = aspect < refAspect ? Math.min(1.55, refAspect / Math.max(0.65, aspect)) : 1.0;

  const dx = basePos[0] - target[0];
  const dy = basePos[1] - target[1];
  const dz = basePos[2] - target[2];

  return {
    position: [
      target[0] + dx * pullBack,
      target[1] + dy * (0.95 + 0.05 * pullBack),
      target[2] + dz * pullBack,
    ],
    target,
    fov: baseFov,
  };
}

/** Exponential smoothing helper for Day/Night mood crossfades. */
export function dampMix(current: number, target: number, dt: number, speed = 2.6): number {
  const alpha = 1 - Math.exp(-Math.max(0, dt) * speed);
  const next = current + (target - current) * alpha;
  return Math.abs(target - next) < 0.001 ? target : next;
}

export interface EnvironmentUpdateContext {
  dt: number;
  nightMix: number;
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  assets: LoadedSakuraAssets;
  skyMaterial: THREE.ShaderMaterial;
  fog: THREE.FogExp2;
  hemiLight: THREE.HemisphereLight | null;
  keyLight: THREE.DirectionalLight | null;
  rimLight: THREE.DirectionalLight | null;
  lanternLight: THREE.PointLight | null;
  lanternHandle: LanternMaterialHandle;
  blossomHandle: BlossomShaderHandle;
  mountainHandles: LandscapeLayerHandle[];
  cedarHandles: [LandscapeLayerHandle, LandscapeLayerHandle];
  sedgeMesh: THREE.Object3D | null;
  reducedMotion: boolean;
  isPlaying: boolean;
  beatSync: boolean;
  intensity: number;
  energyHint: number;
  trackId?: string;
}

/**
 * Coordinates every independent Sakura 3D subsystem inside Sonora's single R3F
 * render loop, including optional THREE.AnimationMixer playback for imported
 * Blender animation clips and unified GPU resource disposal.
 */
export class EnvironmentController {
  public readonly audioSystem: AudioReactiveSystem;
  public readonly windSystem: WindSystem;
  public readonly lanternSystem: LanternSystem;
  public readonly fogSystem: FogSystem;
  public readonly petalSystem: PetalSystem;
  public readonly waterSystem: WaterSystem;

  private readonly shoreDetails: THREE.Object3D[];
  readonly festival: Festival;
  readonly wildlife: Wildlife;
  readonly weather: Weather;
  readonly cameraRig = new CameraRig();
  private readonly mixers: THREE.AnimationMixer[] = [];
  private readonly tmpColor = new THREE.Color();
  private readonly tmpKeyDir = new THREE.Vector3();
  private readonly washiDayColor = new THREE.Color('#d6cfc4');
  private readonly washiNightColor = new THREE.Color('#ffd28a');
  private readonly hideList: THREE.Object3D[] = [];

  constructor(
    assets: LoadedSakuraAssets,
    lowPerformance: boolean,
    isWebGL2: boolean,
    particleDensity: number
  ) {
    this.shoreDetails = assets.village.children.filter((o) =>
      ['Skiff', 'Oar', 'Rails', 'Local', 'Cabins', 'Cliff', 'Falls'].includes(o.name)
    );
    this.festival = new Festival(lowPerformance);
    this.wildlife = new Wildlife(lowPerformance);
    this.weather = new Weather(lowPerformance);
    this.audioSystem = new AudioReactiveSystem();
    this.windSystem = new WindSystem();
    this.lanternSystem = new LanternSystem(assets.metadata.lanternLightPos);
    this.fogSystem = new FogSystem();
    this.petalSystem = new PetalSystem(
      assets.metadata.lanternLightPos,
      lowPerformance,
      particleDensity,
      assets.blossomInstances
    );
    this.waterSystem = new WaterSystem(
      assets.metadata.lanternLightPos,
      lowPerformance,
      isWebGL2,
      assets.shore
    );

    // Initialize AnimationMixer automatically if future GLB exports carry clips
    if (assets.animations.length > 0) {
      const mixerMap = new Map<THREE.Object3D, THREE.AnimationMixer>();
      for (const { target, clip } of assets.animations) {
        let mixer = mixerMap.get(target);
        if (!mixer) {
          mixer = new THREE.AnimationMixer(target);
          mixerMap.set(target, mixer);
          this.mixers.push(mixer);
        }
        mixer.clipAction(clip).play();
      }
    }
  }

  public update(ctx: EnvironmentUpdateContext): AudioReactiveState {
    const {
      dt,
      nightMix: m,
      gl,
      scene,
      camera,
      assets,
      skyMaterial,
      fog,
      hemiLight,
      keyLight,
      rimLight,
      lanternLight,
      lanternHandle,
      blossomHandle,
      mountainHandles,
      cedarHandles,
      sedgeMesh,
      reducedMotion,
      isPlaying,
      beatSync,
      intensity,
      energyHint,
      trackId,
    } = ctx;

    // Advance any imported Blender keyframe animations
    for (const mixer of this.mixers) {
      mixer.update(dt);
    }

    // Sky & atmospheric horizon fog
    lerpColor(skyMaterial.uniforms.uZenith.value, DAY_LIGHTING.skyZenith, NIGHT_LIGHTING.skyZenith, m);
    lerpColor(skyMaterial.uniforms.uMid.value, DAY_LIGHTING.skyMid, NIGHT_LIGHTING.skyMid, m);
    lerpColor(
      skyMaterial.uniforms.uHorizon.value,
      DAY_LIGHTING.skyHorizon,
      NIGHT_LIGHTING.skyHorizon,
      m
    );
    skyMaterial.uniforms.uNightMix.value = m;

    lerpColor(fog.color, DAY_LIGHTING.fogColor, NIGHT_LIGHTING.fogColor, m);
    fog.density = THREE.MathUtils.lerp(DAY_LIGHTING.fogDensity, NIGHT_LIGHTING.fogDensity, m);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(fog.color);
    }

    // Music reactivity (smooth, peak-normalized, strictly restrained)
    const audio = this.audioSystem.update({
      dt,
      isPlaying,
      beatSync,
      reducedMotion,
      intensity,
      energyHint,
      trackId,
    });

    const opt = settings();
    this.cameraRig.update(
      dt,
      camera,
      computeResponsiveCamera(assets.metadata.cameras.wide, camera.aspect),
      audio,
      reducedMotion
    );
    this.weather.update(dt, m, reducedMotion, audio);
    const { rain, mist, t } = this.weather.u;
    const storm = interaction.event === 'Petal storm' && !reducedMotion;
    this.festival.update(dt, m, audio, reducedMotion, this.petalSystem);
    this.wildlife.group.visible = opt.wildlife;
    this.wildlife.update(dt, m, rain.value + this.weather.u.snow.value, reducedMotion, audio);
    assets.village.visible = opt.village;
    for (const part of this.shoreDetails) {
      part.visible = opt.lakeside;
      if (!part.visible) continue;
      const elapsed = t.value;
      if (part.name === 'Local' || part.name === 'Cabins') {
        part.position.x = reducedMotion ? -25 : ((elapsed * 3 + 27) % 239) - 68;
        part.visible = part.position.x < 55;
        if (part.name === 'Cabins') {
          const glass = (part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material;
          glass.emissive.set('#ffad5a');
          glass.emissiveIntensity = 0.66 * m;
        }
      }
      if (part.name === 'Skiff' || part.name === 'Oar') {
        part.position.set(
          -8.4 + 0.66 * Math.sin(elapsed * 0.11),
          0.012 + 0.015 * Math.cos(elapsed * 0.78),
          1.1
        );
        part.rotation.set(
          0.039 * Math.sin(elapsed),
          -0.41 + 0.091 * Math.sin(elapsed * 0.12),
          0.014 * Math.cos(elapsed * 0.74)
        );
      }
      if (part.name === 'Falls') {
        part.position.y = -0.18 + 0.053 * Math.sin(elapsed * 6);
        (part as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material.opacity =
          0.42 + 0.07 * Math.sin(5 * elapsed);
      }
    }
    if (assets.windows) {
      assets.windows.emissive.set('#ffad54');
      assets.windows.emissiveIntensity = m * (0.29 + audio.lanternBoost * 0.55);
    }
    const sky = skyMaterial.uniforms;
    sky.uClock.value = t.value;
    sky.uMoonPhase.value = opt.moon;
    sky.uClouds.value = rain.value + 0.3 * mist.value;
    sky.uAurora.value = opt.preset === 'Celestial Lake' ? 1 : opt.preset === 'Dreamscape' ? 0.55 : 0;
    if (opt.preset === 'Golden Memories') {
      sky.uHorizon.value.lerp(this.tmpColor.set('#ffd29e'), 1 - m);
      sky.uMid.value.lerp(this.tmpColor.set('#e7ac92'), 1 - m);
    }
    if (opt.preset === 'Dreamscape') sky.uMid.value.set('#4a3568');
    fog.density += mist.value * 0.009;
    this.waterSystem.material.uniforms.uFish.value = opt.wildlife ? 1 : 0;
    this.waterSystem.material.uniforms.uRain.value = rain.value;
    this.waterSystem.material.uniforms.uMoonStrength.value = 0.08 + 0.92 * opt.moon;
    // Primary lights
    if (hemiLight) {
      lerpColor(hemiLight.color, DAY_LIGHTING.hemiSky, NIGHT_LIGHTING.hemiSky, m);
      lerpColor(hemiLight.groundColor, DAY_LIGHTING.hemiGround, NIGHT_LIGHTING.hemiGround, m);
      hemiLight.intensity = THREE.MathUtils.lerp(
        DAY_LIGHTING.hemiIntensity,
        NIGHT_LIGHTING.hemiIntensity,
        m
      );
    }

    this.tmpKeyDir.copy(DAY_LIGHTING.keyDir).lerp(NIGHT_LIGHTING.keyDir, m).normalize();
    if (keyLight) {
      keyLight.position.copy(this.tmpKeyDir).multiplyScalar(28);
      lerpColor(keyLight.color, DAY_LIGHTING.keyColor, NIGHT_LIGHTING.keyColor, m);
      keyLight.intensity =
        THREE.MathUtils.lerp(DAY_LIGHTING.keyIntensity, NIGHT_LIGHTING.keyIntensity, m) *
        (1 + audio.lightingBoost) *
        (1 - rain.value * 0.45);
    }

    if (rimLight) {
      lerpColor(rimLight.color, DAY_LIGHTING.rimColor, NIGHT_LIGHTING.rimColor, m);
      rimLight.position.set(-12 + 9 * m, 12 - 6 * m, 14);
      rimLight.intensity = THREE.MathUtils.lerp(
        DAY_LIGHTING.rimIntensity,
        NIGHT_LIGHTING.rimIntensity,
        m
      );
    }

    // Environmental animation subsystems
    interaction.gust *= Math.exp(-dt * 2.6);
    interaction.lyric *= Math.exp(-dt * 1.6);
    interaction.light *= Math.exp(-dt * 0.48);
    const windState = this.windSystem.update(
      dt,
      reducedMotion,
      audio.windBoost + 0.22 * rain.value + interaction.gust
    );
    windState.strength *= opt.wind;
    this.windSystem.uniforms.uWindStrength.value = windState.strength;
    const lanternState = this.lanternSystem.update(
      dt,
      m,
      DAY_LIGHTING.lanternIntensity,
      NIGHT_LIGHTING.lanternIntensity,
      DAY_LIGHTING.washiEmissive,
      NIGHT_LIGHTING.washiEmissive,
      reducedMotion,
      audio.lanternBoost + interaction.light + (beatSync && isPlaying ? interaction.lyric : 0)
    );

    if (lanternLight) {
      lanternLight.intensity = lanternState.lightIntensity;
      lanternLight.color.copy(lanternState.color);
    }
    if (lanternHandle.washiMaterial) {
      lanternHandle.washiMaterial.emissiveIntensity = lanternState.washiEmissive;
      lerpColor(lanternHandle.washiMaterial.color, this.washiDayColor, this.washiNightColor, m);
    }

    // Instanced blossom canopy uniforms
    const bu = blossomHandle.uniforms;
    bu.uNightMix.value = m;
    bu.uKeyDir.value.copy(this.tmpKeyDir);
    lerpColor(bu.uKeyColor.value, DAY_LIGHTING.blossomKeyColor, NIGHT_LIGHTING.blossomKeyColor, m);
    lerpColor(bu.uFillColor.value, DAY_LIGHTING.blossomFillColor, NIGHT_LIGHTING.blossomFillColor, m);
    lerpColor(bu.uAmbientTop.value, DAY_LIGHTING.blossomAmbientTop, NIGHT_LIGHTING.blossomAmbientTop, m);
    lerpColor(
      bu.uAmbientBottom.value,
      DAY_LIGHTING.blossomAmbientBottom,
      NIGHT_LIGHTING.blossomAmbientBottom,
      m
    );
    if (opt.preset === 'Winter Sakura') {
      bu.uKeyColor.value.multiply(this.tmpColor.set('#d2e5ff'));
      bu.uAmbientTop.value.multiplyScalar(1.36);
    }
    if (opt.preset === 'Crimson Autumn') {
      bu.uKeyColor.value.multiply(this.tmpColor.set('#ff9c51'));
      bu.uFillColor.value.multiply(this.tmpColor.set('#ff8140'));
      bu.uAmbientTop.value.multiply(this.tmpColor.set('#ff8742'));
    }
    bu.uLanternIntensity.value = lanternState.lightIntensity;
    bu.uLanternColor.value.copy(lanternState.color);
    bu.uFogColor.value.copy(fog.color);
    bu.uFogDensity.value = fog.density;

    // Valley mist + mountains + cedars
    lerpColor(this.tmpColor, DAY_LIGHTING.mistColor, NIGHT_LIGHTING.mistColor, m);
    this.fogSystem.update(
      dt,
      m,
      this.tmpColor,
      reducedMotion,
      NIGHT_MOON_DIR,
      assets.metadata.lanternLightPos,
      lanternState.lightIntensity,
      DAY_SUN_DIR,
      audio.atmosphereBoost,
      mist.value
    );

    const syncLayer = (lh: LandscapeLayerHandle) => {
      lh.uniforms.uNightMix.value = m;
      lh.uniforms.uKeyDir.value.copy(this.tmpKeyDir);
      lerpColor(lh.uniforms.uKeyColor.value, DAY_LIGHTING.keyColor, NIGHT_LIGHTING.keyColor, m);
      lerpColor(lh.uniforms.uAmbientTop.value, DAY_LIGHTING.hemiSky, NIGHT_LIGHTING.hemiSky, m);
      lerpColor(lh.uniforms.uAmbientBottom.value, DAY_LIGHTING.hemiGround, NIGHT_LIGHTING.hemiGround, m);
      lh.uniforms.uMistColor.value.copy(this.tmpColor);
      lh.uniforms.uFogTime.value = this.fogSystem.fogTimeUniform.value;
      lh.uniforms.uWindTime.value = windState.time;
      lh.uniforms.uWindStrength.value = windState.strength;
    };
    for (const mh of mountainHandles) syncLayer(mh);
    for (const ch of cedarHandles) syncLayer(ch);

    // Falling petals, floating petals, and downbeat ripples
    if (audio.triggerWaterRipple) {
      this.petalSystem.triggerRipple();
    }
    this.petalSystem.update(
      dt,
      m,
      reducedMotion,
      windState.dirX,
      windState.dirZ,
      windState.strength,
      this.tmpKeyDir,
      mountainHandles[0].uniforms.uKeyColor.value,
      lanternState.color,
      lanternState.lightIntensity,
      audio.petalSpeedBoost,
      audio.petalShimmer,
      storm ? 1 : opt.storms ? audio.bloom : 0
    );

    // Hide petals & tiny shoreline sedges during planar reflection pass to cut triangle cost
    this.hideList.length = 0;
    this.hideList.push(this.weather.group, this.petalSystem.fallingMesh, this.petalSystem.floatingMesh);
    if (sedgeMesh) this.hideList.push(sedgeMesh);

    lerpColor(this.tmpColor, DAY_LIGHTING.waterDeep, NIGHT_LIGHTING.waterDeep, m);
    this.waterSystem.update({
      gl,
      scene,
      camera,
      waterObject: assets.water,
      dt,
      nightMix: m,
      reducedMotion,
      keyDir: this.tmpKeyDir,
      keyColor: mountainHandles[0].uniforms.uKeyColor.value,
      skyHorizon: skyMaterial.uniforms.uHorizon.value,
      skyZenith: skyMaterial.uniforms.uZenith.value,
      waterDeep: this.tmpColor,
      mistColor: mountainHandles[0].uniforms.uMistColor.value,
      fogColor: fog.color,
      fogDensity: fog.density,
      lanternIntensity: lanternState.waterGlowIntensity,
      lanternColor: lanternState.color,
      audioWaveBoost: audio.waterWaveBoost,
      ripples: this.petalSystem.ripples,
      hideDuringReflection: this.hideList,
      setClipBelowWater: (clip: boolean) => {
        const v = clip ? 1.0 : 0.0;
        for (const mh of mountainHandles) mh.uniforms.uClipBelowWater.value = v;
        for (const ch of cedarHandles) ch.uniforms.uClipBelowWater.value = v;
        this.fogSystem.setClipBelowWater(clip);
      },
    });

    gl.toneMappingExposure =
      THREE.MathUtils.lerp(DAY_LIGHTING.exposure, NIGHT_LIGHTING.exposure, m) + audio.exposureBoost;

    return audio;
  }

  public dispose(): void {
    for (const mixer of this.mixers) {
      mixer.stopAllAction();
      mixer.uncacheRoot(mixer.getRoot());
    }
    this.mixers.length = 0;
    this.festival.dispose();
    this.wildlife.dispose();
    this.weather.dispose();
    this.waterSystem.dispose();
    this.lanternSystem.dispose();
    this.fogSystem.dispose();
    this.petalSystem.dispose();
  }
}
