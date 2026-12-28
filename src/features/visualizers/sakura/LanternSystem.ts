import * as THREE from 'three';

export interface LanternFrameState {
  lightIntensity: number;
  washiEmissive: number;
  waterGlowIntensity: number;
  color: THREE.Color;
  haloOpacity: number;
}

function createWarmHaloTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 224, 158, 0.95)');
  grad.addColorStop(0.24, 'rgba(255, 178, 86, 0.52)');
  grad.addColorStop(0.58, 'rgba(255, 134, 46, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 110, 28, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class LanternSystem {
  public readonly haloSprite: THREE.Sprite;
  private readonly haloTexture: THREE.CanvasTexture;
  private readonly haloMaterial: THREE.SpriteMaterial;
  private readonly coolAmber = new THREE.Color('#ff9d36');
  private readonly warmGold = new THREE.Color('#ffc268');
  private time = 0;

  public readonly state: LanternFrameState = {
    lightIntensity: 4.8,
    washiEmissive: 3.6,
    waterGlowIntensity: 4.8,
    color: new THREE.Color('#ffad4a'),
    haloOpacity: 0.2,
  };

  constructor(lanternPos: [number, number, number]) {
    this.haloTexture = createWarmHaloTexture();
    this.haloMaterial = new THREE.SpriteMaterial({
      map: this.haloTexture,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.haloSprite = new THREE.Sprite(this.haloMaterial);
    this.haloSprite.name = 'Lantern_WarmHalo';
    this.haloSprite.position.set(lanternPos[0], lanternPos[1] + 0.02, lanternPos[2]);
    this.haloSprite.scale.set(1.55, 1.55, 1.0);
  }

  public update(
    dt: number,
    nightMix: number,
    dayLightIntensity: number,
    nightLightIntensity: number,
    dayEmissive: number,
    nightEmissive: number,
    reducedMotion: boolean,
    audioWarmthBoost = 0
  ): LanternFrameState {
    this.time += Math.min(0.05, Math.max(0, dt));
    const t = this.time;

    // Gentle, natural oil-flame flicker (±6.5%, restrained under reducedMotion)
    const rawFlicker =
      Math.sin(t * 2.1) * 0.42 +
      Math.sin(t * 5.3 + 0.8) * 0.28 +
      Math.sin(t * 11.7 + 2.1) * 0.18 +
      Math.sin(t * 17.3 + 4.0) * 0.12;
    const amp = reducedMotion ? 0.01 : 0.065;
    const mod = (1.0 + rawFlicker * amp) * (1.0 + Math.min(0.12, Math.max(0, audioWarmthBoost)));
    const tempT = THREE.MathUtils.clamp(0.5 + rawFlicker * 0.45, 0, 1);

    const baseLight = THREE.MathUtils.lerp(dayLightIntensity, nightLightIntensity, nightMix);
    const baseEmissive = THREE.MathUtils.lerp(dayEmissive, nightEmissive, nightMix);

    this.state.lightIntensity = baseLight * mod;
    this.state.washiEmissive = baseEmissive * (0.97 + rawFlicker * amp * 0.75);
    this.state.waterGlowIntensity = baseLight * (1 + audioWarmthBoost) * (0.96 + rawFlicker * amp * 0.85);
    this.state.color.copy(this.coolAmber).lerp(this.warmGold, tempT);
    // Restrained warm firebox halo visible mainly at night
    this.state.haloOpacity = Math.max(0, nightMix * 0.22 * (0.92 + rawFlicker * amp * 0.9));

    this.haloMaterial.opacity = this.state.haloOpacity;
    this.haloSprite.visible = this.state.haloOpacity > 0.005;
    const s = 1.48 + (mod - 1.0) * 0.9;
    this.haloSprite.scale.set(s, s, 1.0);

    return this.state;
  }

  public dispose(): void {
    this.haloMaterial.dispose();
    this.haloTexture.dispose();
  }
}
