import * as THREE from 'three';

export interface WindUniforms {
  uWindTime: THREE.IUniform<number>;
  uWindStrength: THREE.IUniform<number>;
  uWindDir: THREE.IUniform<THREE.Vector2>;
}

/**
 * Shared GLSL macro-sway formula so tree_wood.glb and all 15,698 instanced
 * blossom sprays move in exact lockstep while keeping the trunk & roots anchored.
 * Maximum tip displacement is ~4cm, preserving the original tree silhouette.
 */
export const BRANCH_SWAY_GLSL = /* glsl */ `
  vec3 computeBranchSway(vec3 wp, float windTime, float windStrength, vec2 windDir) {
    float hMask = smoothstep(2.1, 6.8, wp.y);
    float rMask = smoothstep(1.0, 5.6, length(wp.xz));
    float mask = max(hMask * (0.33 + 0.67 * rMask), rMask * smoothstep(1.4, 3.1, wp.y) * 0.59);
    float phase = windTime * 1.15 + wp.x * 0.42 + wp.z * 0.35;
    float swayA = sin(phase) * 0.65 + sin(phase * 1.93 + 1.2) * 0.35;
    float swayB = cos(phase * 0.78 + 0.6) * 0.55;
    float amp = 0.034 * windStrength * mask;
    return vec3(windDir.x * swayA + swayB * 0.35, swayA * 0.14, windDir.y * swayA) * amp;
  }
`;

export interface WindState {
  time: number;
  strength: number;
  gust: number;
  dirX: number;
  dirZ: number;
}

export class WindSystem {
  public readonly uniforms: WindUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 0.75 },
    uWindDir: { value: new THREE.Vector2(0.88, 0.47).normalize() },
  };

  public readonly state: WindState = {
    time: 0,
    strength: 0.75,
    gust: 0.75,
    dirX: 0.88,
    dirZ: 0.47,
  };

  public update(dt: number, reducedMotion: boolean, audioWindBoost = 0): WindState {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    const t = this.state.time + clampedDt;
    this.state.time = t;

    // Slow organic lake breeze combining incommensurate waves
    const wave =
      Math.sin(t * 0.31) * 0.55 +
      Math.sin(t * 0.73 + 1.4) * 0.3 +
      Math.sin(t * 1.47 + 2.9) * 0.15;
    const gust = THREE.MathUtils.clamp(0.75 + wave * 0.4, 0.35, 1.15);
    const angle = 0.46 + Math.sin(t * 0.19) * 0.22;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const boosted = Math.min(1.25, gust * (1.0 + Math.max(0, audioWindBoost)));
    const strength = reducedMotion ? boosted * 0.15 : boosted;

    this.state.gust = gust;
    this.state.strength = strength;
    this.state.dirX = dirX;
    this.state.dirZ = dirZ;

    this.uniforms.uWindTime.value = t;
    this.uniforms.uWindStrength.value = strength;
    this.uniforms.uWindDir.value.set(dirX, dirZ);

    return this.state;
  }
}
