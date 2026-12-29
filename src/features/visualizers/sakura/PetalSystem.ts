import * as THREE from 'three';
import { createSinglePetalTexture } from './sakuraTextures';

const FALLING_PETAL_VERT = /* glsl */ `
  attribute vec3 aSpawn;
  attribute float aOpacity;
  attribute vec4 aParams; // x=fallSpeed, y=size, z=phase, w=driftScale
  attribute vec3 aRot;    // angular velocity x, y, z

  uniform float uTime;
  uniform vec2 uWindDir;
  uniform float uWindStrength;
  uniform float uMotionScale;

  varying vec2 vUv;
  varying float vAlpha;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  mat3 rotXYZ(vec3 a) {
    float cx = cos(a.x), sx = sin(a.x);
    float cy = cos(a.y), sy = sin(a.y);
    float cz = cos(a.z), sz = sin(a.z);
    mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cx, -sx, 0.0, sx, cx);
    mat3 ry = mat3(cy, 0.0, sy, 0.0, 1.0, 0.0, -sy, 0.0, cy);
    mat3 rz = mat3(cz, -sz, 0.0, sz, cz, 0.0, 0.0, 0.0, 1.0);
    return rz * ry * rx;
  }

  void main() {
    vUv = uv;
    float t = uTime;
    float size = aParams.y;
    float phase = aParams.z;
    float driftScale = aParams.w;
    vAlpha = aOpacity;
    float flutter = sin(t * (2.7 + driftScale) + phase) * 0.65;
    vec3 ang = aRot * (t + phase * 3.0) + vec3(flutter, phase, 0.0);
    mat3 rMat = rotXYZ(ang);

    vec3 localPos = rMat * (position * size);
    vec3 wp = aSpawn + localPos;
    vWorldPos = wp;
    vWorldNormal = normalize(rMat * normal);

    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }
`;

const FALLING_PETAL_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uPetalMap;
  uniform float uNightMix;
  uniform float uAudioShimmer;
  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uLanternPos;
  uniform vec3 uLanternColor;
  uniform float uLanternIntensity;

  varying vec2 vUv;
  varying float vAlpha;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 tex = texture2D(uPetalMap, vUv);
    float alpha = tex.a * vAlpha * mix(0.92, 0.82, uNightMix);
    if (alpha < 0.06) discard;

    vec3 N = normalize(vWorldNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 L = normalize(uKeyDir);
    float ndl = max(0.0, (dot(N, L) + 0.65) / 1.65);

    vec3 ambient = mix(vec3(0.76, 0.56, 0.64), vec3(0.32, 0.36, 0.50), uNightMix);
    vec3 toLantern = uLanternPos - vWorldPos;
    float d2 = dot(toLantern, toLantern);
    float lAtten = 1.0 / (1.0 + 0.12 * d2);
    vec3 lanternBounce = uLanternColor * uLanternIntensity * lAtten * 0.24 * uNightMix;

    // Gentle blush enrichment on bright daytime skies so drifting petals read clearly
    vec3 petalTint = mix(vec3(1.06, 0.72, 0.84), vec3(1.0, 0.94, 0.97), uNightMix);
    vec3 col = tex.rgb * petalTint * (ambient + uKeyColor * ndl * mix(0.45, 0.58, uNightMix) + lanternBounce) * (1.0 + uAudioShimmer);
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const FLOATING_PETAL_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uMotionScale;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    float t = uTime;
    // Subtle bob matching low-amplitude lake swell
    wp.y += sin(wp.x * 0.5 + wp.z * 0.7 + t * 1.1) * 0.006;
    wp.x += sin(t * 0.28 + wp.z * 0.4) * 0.18;
    wp.z += cos(t * 0.17 + wp.x * 0.9) * 0.14;
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FLOATING_PETAL_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uPetalMap;
  uniform float uNightMix;
  uniform vec3 uLanternPos;
  uniform vec3 uLanternColor;
  uniform float uLanternIntensity;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec4 tex = texture2D(uPetalMap, vUv);
    if (tex.a < 0.12) discard;

    vec3 ambient = mix(vec3(0.86, 0.84, 0.88), vec3(0.24, 0.30, 0.44), uNightMix);
    vec3 toLantern = uLanternPos - vWorldPos;
    float d2 = dot(toLantern, toLantern);
    float lAtten = 1.0 / (1.0 + 0.14 * d2);
    vec3 lanternBounce = uLanternColor * uLanternIntensity * lAtten * 0.28 * uNightMix;

    vec3 col = tex.rgb * (ambient + lanternBounce);
    gl_FragColor = vec4(col, tex.a * mix(0.76, 0.68, uNightMix));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createCuppedPetalGeometry(): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Gentle organic cup curve like a real cherry petal
    const z = -(x * x + y * y) * 0.28 + x * 0.06;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

interface RippleSlot {
  vec: THREE.Vector4; // x, z, age01, strength
  duration: number;
}

export class PetalSystem {
  public readonly group: THREE.Group;
  public readonly fallingMesh: THREE.InstancedMesh;
  public readonly floatingMesh: THREE.InstancedMesh;
  public readonly ripples: THREE.Vector4[];

  private readonly petalTexture: THREE.CanvasTexture;
  private readonly fallingGeo: THREE.PlaneGeometry;
  private readonly fallingMat: THREE.ShaderMaterial;
  private readonly floatingGeo: THREE.PlaneGeometry;
  private readonly floatingMat: THREE.ShaderMaterial;
  private readonly rippleSlots: RippleSlot[];
  private readonly rng = seededRandom(42719);
  private readonly birthHeights: Float32Array;
  private cooldown = 0;
  private accent = 0;
  private time = 0;
  private readonly regular: number;
  private burst = 0;
  private lastBloom = 0;

  constructor(
    lanternPos: [number, number, number],
    lowPerformance: boolean,
    particleDensity: number,
    private readonly blossoms: Float32Array
  ) {
    this.group = new THREE.Group();
    this.group.name = 'PetalSystem';

    this.petalTexture = createSinglePetalTexture();
    const density = THREE.MathUtils.clamp(particleDensity, 0.4, 1.4);
    this.regular = Math.round((lowPerformance ? 110 : 220) * density);
    const fallingCount = this.regular * 4;
    const floatingCount = Math.round((lowPerformance ? 68 : 155) * density);

    // 1. Falling 3D cupped petals (100% GPU-animated)
    this.fallingGeo = createCuppedPetalGeometry();
    this.birthHeights = new Float32Array(fallingCount);
    const spawns = new Float32Array(fallingCount * 3);
    const params = new Float32Array(fallingCount * 4);
    const rots = new Float32Array(fallingCount * 3);

    for (let i = 0; i < fallingCount; i++) {
      const offset = Math.floor(this.rng() * (blossoms.length / 12)) * 12;
      const size = 0.048 + this.rng() * 0.055;
      const phase = this.rng() * Math.PI * 2;
      const speed = 0.34 + this.rng() * 0.39;
      params.set([speed, size, phase, 0.55 + this.rng() * 0.78], i * 4);
      const fraction = this.rng();
      spawns.set(
        [
          blossoms[offset] + fraction * 3.2,
          blossoms[offset + 1] * (1 - fraction),
          blossoms[offset + 2] + fraction * 1.85,
        ],
        i * 3
      );
      this.birthHeights[i] = blossoms[offset + 1];
      rots[i * 3] = (this.rng() - 0.5) * 2.2;
      rots[i * 3 + 1] = (this.rng() - 0.5) * 2.0;
      rots[i * 3 + 2] = (this.rng() - 0.5) * 2.6;
    }
    this.fallingGeo.setAttribute(
      'aSpawn',
      new THREE.InstancedBufferAttribute(spawns, 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.fallingGeo.setAttribute(
      'aOpacity',
      new THREE.InstancedBufferAttribute(new Float32Array(fallingCount), 1).setUsage(
        THREE.DynamicDrawUsage
      )
    );
    this.fallingGeo.setAttribute('aParams', new THREE.InstancedBufferAttribute(params, 4));
    this.fallingGeo.setAttribute('aRot', new THREE.InstancedBufferAttribute(rots, 3));

    this.fallingMat = new THREE.ShaderMaterial({
      vertexShader: FALLING_PETAL_VERT,
      fragmentShader: FALLING_PETAL_FRAG,
      uniforms: {
        uPetalMap: { value: this.petalTexture },
        uTime: { value: 0 },
        uWindDir: { value: new THREE.Vector2(0.88, 0.47) },
        uWindStrength: { value: 0.75 },
        uMotionScale: { value: 1.0 },
        uNightMix: { value: 1.0 },
        uAudioShimmer: { value: 0.0 },
        uKeyDir: { value: new THREE.Vector3(0.45, 0.55, -0.65).normalize() },
        uKeyColor: { value: new THREE.Color('#bfd6f6') },
        uLanternPos: { value: new THREE.Vector3(...lanternPos) },
        uLanternColor: { value: new THREE.Color('#ffad4a') },
        uLanternIntensity: { value: 4.8 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: true,
    });

    this.fallingMesh = new THREE.InstancedMesh(this.fallingGeo, this.fallingMat, fallingCount);
    this.fallingMesh.name = 'FallingPetals_Instanced';
    const identity = new THREE.Matrix4();
    for (let i = 0; i < fallingCount; i++) {
      this.fallingMesh.setMatrixAt(i, identity);
    }
    this.fallingMesh.instanceMatrix.needsUpdate = true;
    this.fallingMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(4, 3.5, 2), 32);
    this.fallingMesh.renderOrder = 3;
    this.group.add(this.fallingMesh);

    // 2. Delicate floating petals on the lake surface
    this.floatingGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
    this.floatingGeo.rotateX(-Math.PI * 0.5);
    this.floatingMat = new THREE.ShaderMaterial({
      vertexShader: FLOATING_PETAL_VERT,
      fragmentShader: FLOATING_PETAL_FRAG,
      uniforms: {
        uPetalMap: { value: this.petalTexture },
        uTime: { value: 0 },
        uMotionScale: { value: 1.0 },
        uNightMix: { value: 1.0 },
        uLanternPos: { value: new THREE.Vector3(...lanternPos) },
        uLanternColor: { value: new THREE.Color('#ffad4a') },
        uLanternIntensity: { value: 4.8 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: true,
    });

    this.floatingMesh = new THREE.InstancedMesh(this.floatingGeo, this.floatingMat, floatingCount);
    this.floatingMesh.name = 'FloatingPetals_Instanced';
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);

    let placed = 0;
    let attempts = 0;
    while (placed < floatingCount && attempts < floatingCount * 12) {
      attempts++;
      const angle = this.rng() * Math.PI * 2;
      const dist = 5.4 + this.rng() * 11.5;
      const px = Math.cos(angle) * dist * 1.15;
      const pz = Math.sin(angle) * dist * 0.85 + 3.2;
      // Keep clear of the rocky island interior
      const ellip = Math.hypot((px - 0.15) / 5.4, (pz + 0.05) / 3.7);
      if (ellip < 1.08) continue;

      pos.set(px, 0.018, pz);
      quat.setFromAxisAngle(yAxis, this.rng() * Math.PI * 2);
      const sz = 0.047 + this.rng() * 0.041;
      scale.set(sz, sz, sz);
      m4.compose(pos, quat, scale);
      this.floatingMesh.setMatrixAt(placed, m4);
      placed++;
    }
    this.floatingMesh.count = placed;
    this.floatingMesh.instanceMatrix.needsUpdate = true;
    this.floatingMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 3), 24);
    this.floatingMesh.renderOrder = 1;
    this.group.add(this.floatingMesh);

    // Keep four events shared with the lake shader. Trigger only at actual impacts.
    this.rippleSlots = Array.from({ length: 4 }, () => ({
      vec: new THREE.Vector4(0, 0, 2, 0),
      duration: 2.8,
    }));
    this.ripples = this.rippleSlots.map((s) => s.vec);
  }

  public splash(x: number, z: number, strength = 1) {
    const slot = this.rippleSlots.reduce((a, b) => (a.vec.z > b.vec.z ? a : b));
    slot.vec.set(x, z, 0.001, strength);
    slot.duration = 1.64;
  }

  public triggerRipple(): void {
    // Accent the next landing instead of emitting a ring in empty water.
    this.accent = 1;
  }

  private advect(dt: number, dirX: number, dirZ: number, gust: number): void {
    const pos = this.fallingGeo.getAttribute('aSpawn') as THREE.InstancedBufferAttribute;
    const params = this.fallingGeo.getAttribute('aParams');
    const alpha = this.fallingGeo.getAttribute('aOpacity') as THREE.InstancedBufferAttribute;
    this.accent = Math.max(0, this.accent - dt * 0.7);
    this.cooldown -= dt;
    const release = this.burst === 1;
    this.fallingMesh.count = this.burst > 0 ? pos.count : this.regular;
    for (let i = 0; i < this.fallingMesh.count; i++) {
      if (release && i >= this.regular) {
        const k = Math.floor(this.rng() * (this.blossoms.length / 12)) * 12;
        pos.setXYZ(i, this.blossoms[k], this.blossoms[k + 1], this.blossoms[k + 2]);
        this.birthHeights[i] = this.blossoms[k + 1];
      }
      const speed = params.getX(i),
        phase = params.getZ(i),
        glide = params.getW(i);
      const t = this.time;
      const sway = Math.sin(t * (1.65 + glide) + phase);
      const drift = (0.31 + 0.26 * gust + (i >= this.regular ? this.burst * 0.84 : 0)) * glide;
      let x = pos.getX(i) + dt * (dirX * drift + sway * 0.34);
      let z = pos.getZ(i) + dt * (dirZ * drift + Math.cos(1.43 * t + phase) * 0.28);
      const oldY = pos.getY(i);
      let y = oldY - dt * speed * (0.92 + 0.26 * sway);
      if (oldY > 0 && y <= 0 && this.cooldown <= 0 && Math.hypot(x / 4.25, z / 3.05) > 1.0) {
        const slot = this.rippleSlots.find((s) => s.vec.z >= 1);
        if (slot) {
          slot.vec.set(x, z, 0.001, 0.42 + 0.18 * glide + this.accent * 0.19);
          slot.duration = 2.35 + glide * 0.47;
          this.cooldown = 0.64;
          this.accent = 0;
        }
      }
      if (y < -0.33) {
        const k = Math.floor(this.rng() * (this.blossoms.length / 12)) * 12;
        x = this.blossoms[k];
        y = this.blossoms[k + 1];
        z = this.blossoms[k + 2];
        this.birthHeights[i] = y;
      }
      pos.setXYZ(i, x, y, z);
      alpha.setX(
        i,
        Math.min(
          i < this.regular ? 1 : this.burst * 3,
          Math.max(0, (this.birthHeights[i] - y) * 4),
          Math.max(0, (y + 0.04) * 17)
        )
      );
    }
    pos.needsUpdate = true;
    alpha.needsUpdate = true;
  }

  public update(
    dt: number,
    nightMix: number,
    reducedMotion: boolean,
    windDirX: number,
    windDirZ: number,
    windStrength: number,
    keyDir: THREE.Vector3,
    keyColor: THREE.Color,
    lanternColor: THREE.Color,
    lanternIntensity: number,
    audioSpeedBoost = 0,
    audioShimmer = 0,
    bloom = 0
  ): void {
    const clampedDt = Math.min(0.05, Math.max(0, dt));
    this.time += clampedDt * (reducedMotion ? 0.18 : 1) * (1 + audioSpeedBoost);
    const motionScale = reducedMotion ? 0.18 : 1.0;

    // Advance ripple slots
    for (const slot of this.rippleSlots) {
      if (slot.vec.z < 1.0) {
        slot.vec.z += (clampedDt * motionScale) / slot.duration;
      }
    }
    if (bloom > 0.9 && this.lastBloom < 0.9 && !reducedMotion) this.burst = 1;
    this.lastBloom = bloom;
    if (reducedMotion) this.burst = 0;
    this.advect(clampedDt * motionScale * (1 + audioSpeedBoost), windDirX, windDirZ, windStrength);

    this.burst = Math.max(0, this.burst - clampedDt / 8);
    const fu = this.fallingMat.uniforms;
    fu.uTime.value = this.time;
    (fu.uWindDir.value as THREE.Vector2).set(windDirX, windDirZ);
    fu.uWindStrength.value = windStrength;
    fu.uMotionScale.value = motionScale;
    fu.uNightMix.value = nightMix;
    fu.uAudioShimmer.value = Math.min(0.14, Math.max(0, audioShimmer));
    (fu.uKeyDir.value as THREE.Vector3).copy(keyDir);
    (fu.uKeyColor.value as THREE.Color).copy(keyColor);
    (fu.uLanternColor.value as THREE.Color).copy(lanternColor);
    fu.uLanternIntensity.value = lanternIntensity;

    const wu = this.floatingMat.uniforms;
    wu.uTime.value = this.time;
    wu.uMotionScale.value = motionScale;
    wu.uNightMix.value = nightMix;
    (wu.uLanternColor.value as THREE.Color).copy(lanternColor);
    wu.uLanternIntensity.value = lanternIntensity;
  }

  public dispose(): void {
    this.fallingMesh.dispose();
    this.floatingMesh.dispose();
    this.fallingGeo.dispose();
    this.fallingMat.dispose();
    this.floatingGeo.dispose();
    this.floatingMat.dispose();
    this.petalTexture.dispose();
  }
}
