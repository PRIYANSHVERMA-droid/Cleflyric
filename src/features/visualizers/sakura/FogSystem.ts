import * as THREE from 'three';

const FOG_PLANE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FOG_PLANE_FRAG = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uSpeed;
  uniform float uScale;
  uniform float uOpacity;
  uniform vec3 uMistColor;
  uniform vec3 uMoonDir;
  uniform vec3 uSunDir;
  uniform vec3 uLanternPos;
  uniform float uLanternIntensity;
  uniform float uNightMix;
  uniform float uScatterBoost;
  uniform float uClipBelowWater;
  uniform float uNearLayer;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = p * 2.05 + vec2(7.3, 3.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    if (uClipBelowWater > 0.5 && vWorldPos.y < 0.0) discard;

    // Slowly drifting wispy horizontal fog bands
    vec2 p = vec2(vUv.x * uScale + uTime * uSpeed, vUv.y * 2.4);
    float warp = fbm(p * 0.7 - vec2(uTime * uSpeed * 0.45, 0.0));
    float wisp = fbm(p + vec2(warp * 0.8, 0.0));
    wisp = smoothstep(0.32, 0.82, wisp);

    // Feathered soft edges on all four sides (never a visible card edge)
    float edgeX = smoothstep(0.0, 0.22, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
    float bottomFade = smoothstep(0.0, 0.26, vUv.y);
    float topFade = 1.0 - smoothstep(0.38, 1.0, vUv.y);
    float alpha = wisp * edgeX * bottomFade * topFade * uOpacity;

    if (alpha < 0.004) discard;

    // Subtle volumetric moonlight forward scatter & diffused spring morning scatter
    vec3 viewDir = normalize(vWorldPos - cameraPosition);
    float scatterGain = 1.0 + uScatterBoost;
    float moonScatter = pow(max(0.0, dot(viewDir, normalize(uMoonDir))), 6.0) * 0.14 * uNightMix * scatterGain;
    float sunScatter = pow(max(0.0, dot(viewDir, normalize(uSunDir))), 4.0) * 0.08 * (1.0 - uNightMix) * scatterGain;
    vec3 fogCol = uMistColor + vec3(0.24, 0.36, 0.56) * moonScatter + vec3(1.0, 0.95, 0.88) * sunScatter;

    if (uNearLayer > 0.5) {
      vec3 dL = vWorldPos - uLanternPos;
      float lScatter = exp(-dot(dL.xz, dL.xz) * 0.012) * exp(-max(0.0, dL.y) * 0.25);
      fogCol += vec3(0.68, 0.42, 0.18) * lScatter * uLanternIntensity * 0.025 * uNightMix;
    }

    gl_FragColor = vec4(fogCol, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

interface FogLayerDef {
  name: string;
  z: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  scale: number;
  nightOpacity: number;
  dayOpacity: number;
}

const FOG_LAYERS: FogLayerDef[] = [
  {
    name: 'ValleyFog_Near',
    z: -24,
    y: 4.0,
    width: 150,
    height: 13.5,
    speed: 0.026,
    scale: 5.5,
    nightOpacity: 0.14,
    dayOpacity: 0.18,
  },
  {
    name: 'ValleyFog_Mid',
    z: -56,
    y: 6.4,
    width: 260,
    height: 21.0,
    speed: 0.017,
    scale: 6.8,
    nightOpacity: 0.15,
    dayOpacity: 0.2,
  },
  {
    name: 'ValleyFog_Far',
    z: -112,
    y: 10.2,
    width: 440,
    height: 32.0,
    speed: 0.011,
    scale: 7.4,
    nightOpacity: 0.13,
    dayOpacity: 0.17,
  },
];

export class FogSystem {
  public readonly group: THREE.Group;
  public readonly fogTimeUniform: THREE.IUniform<number> = { value: 0 };
  private readonly meshes: THREE.Mesh[] = [];
  private readonly materials: THREE.ShaderMaterial[] = [];
  private time = 0;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'ValleyFogSystem';

    for (const def of FOG_LAYERS) {
      const geo = new THREE.PlaneGeometry(def.width, def.height, 1, 1);
      const mat = new THREE.ShaderMaterial({
        vertexShader: FOG_PLANE_VERT,
        fragmentShader: FOG_PLANE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uSpeed: { value: def.speed },
          uScale: { value: def.scale },
          uOpacity: { value: def.nightOpacity },
          uMistColor: { value: new THREE.Color('#0e2345') },
          uMoonDir: { value: new THREE.Vector3(0.29, 0.21, -0.93).normalize() },
          uSunDir: { value: new THREE.Vector3(-0.62, 0.36, -0.70).normalize() },
          uLanternPos: { value: new THREE.Vector3(2.11, 1.14, 1.04) },
          uLanternIntensity: { value: 4.3 },
          uNightMix: { value: 1.0 },
          uScatterBoost: { value: 0.0 },
          uClipBelowWater: { value: 0.0 },
          uNearLayer: { value: def.name === 'ValleyFog_Near' ? 1.0 : 0.0 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: true,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = def.name;
      mesh.position.set(0, def.y, def.z);
      // A single pass suffices for a planar layer viewed from either camera.
      mat.forceSinglePass = true;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.meshes.push(mesh);
      this.materials.push(mat);
    }
  }

  public setClipBelowWater(clip: boolean): void {
    const v = clip ? 1.0 : 0.0;
    for (const mat of this.materials) {
      mat.uniforms.uClipBelowWater.value = v;
    }
  }

  public update(
    dt: number,
    nightMix: number,
    mistColor: THREE.Color,
    reducedMotion: boolean,
    moonDir?: THREE.Vector3,
    lanternPos?: [number, number, number],
    lanternIntensity?: number,
    sunDir?: THREE.Vector3,
    audioAtmosphereBoost = 0, mist = 0
  ): void {
    const speedMult = reducedMotion ? 0.25 : 1.0;
    this.time += Math.min(0.05, Math.max(0, dt)) * speedMult;
    this.fogTimeUniform.value = this.time;

    for (let i = 0; i < this.materials.length; i++) {
      const mat = this.materials[i];
      const def = FOG_LAYERS[i];
      mat.uniforms.uTime.value = this.time;
      mat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
        def.dayOpacity,
        def.nightOpacity,
        nightMix
      ) * (1 + mist * 1.85);
      mat.uniforms.uNightMix.value = nightMix;
      mat.uniforms.uScatterBoost.value = Math.min(0.14, Math.max(0, audioAtmosphereBoost));
      (mat.uniforms.uMistColor.value as THREE.Color).copy(mistColor);
      if (moonDir) (mat.uniforms.uMoonDir.value as THREE.Vector3).copy(moonDir);
      if (sunDir) (mat.uniforms.uSunDir.value as THREE.Vector3).copy(sunDir);
      if (lanternPos) (mat.uniforms.uLanternPos.value as THREE.Vector3).set(...lanternPos);
      if (lanternIntensity !== undefined) mat.uniforms.uLanternIntensity.value = lanternIntensity;
    }
  }

  public dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
  }
}
