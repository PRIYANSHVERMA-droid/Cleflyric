import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface Genesis3DCuePulses {
  shockwave: number;
  shatter: number;
  cameraPunch: number;
  bloomSurge: number;
  goldenFlare: number;
  glitch: number;
  slowBreath: number;
}

export interface Genesis3DLiveState {
  time: number;
  bass: number;
  mid: number;
  high: number;
  energy: number;
  beat: number;
  downbeat: boolean;
  bands: Uint8Array;
  intensity: number;
  particleDensity: number;
  cameraSpeed: number;
  cues: Genesis3DCuePulses;
  bg: THREE.Color;
  primary: THREE.Color;
  secondary: THREE.Color;
  accent: THREE.Color;
  highlight: THREE.Color;
  reducedMotion: boolean;
  isPlaying: boolean;
  pointerX: number;
  pointerY: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// SHARED VOLUMETRIC ATMOSPHERE BACKDROP (Smooth Filmic Nebula + Vignette)
// ============================================================================
const BACKDROP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const BACKDROP_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBass;
  uniform float uEnergy;
  uniform float uFlare;
  uniform vec3 uBg;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 m = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = m * p * 2.02 + vec2(7.3, 4.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = (uv - 0.5) * vec2(1.75, 1.0);
    float t = uTime * 0.055;

    float n1 = fbm(p * 1.45 + vec2(t, -t * 0.7));
    float n2 = fbm(p * 2.2 - n1 * 1.1 + vec2(-t * 0.6, t * 0.8));

    vec3 col = mix(uBg * 0.34, uSecondary * 0.24, smoothstep(0.0, 0.85, 1.0 - uv.y));
    float radial = exp(-length(p * vec2(0.82, 1.15)) * 1.55);
    col += uPrimary * radial * (0.20 + n1 * 0.22 + uBass * 0.12);
    col += uAccent * smoothstep(0.38, 0.86, n2) * radial * (0.16 + uEnergy * 0.12);

    if (uFlare > 0.02) {
      float streak = exp(-abs(uv.y - 0.5) * 48.0) * exp(-abs(uv.x - 0.5) * 2.2);
      col += mix(uAccent, uHighlight, 0.65) * streak * uFlare * 0.7;
    }

    float vig = smoothstep(1.38, 0.22, length(p * vec2(0.82, 1.1)));
    col *= mix(0.24, 1.0, vig);
    col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 140.0;
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;

export function VolumetricBackdrop({ liveRef }: { liveRef: MutableRefObject<Genesis3DLiveState> }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: BACKDROP_VERT,
        fragmentShader: BACKDROP_FRAG,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uTime: { value: 0 },
          uBass: { value: 0 },
          uEnergy: { value: 0.3 },
          uFlare: { value: 0 },
          uBg: { value: new THREE.Color('#05040a') },
          uPrimary: { value: new THREE.Color('#8b5cf6') },
          uSecondary: { value: new THREE.Color('#1e1b4b') },
          uAccent: { value: new THREE.Color('#38bdf8') },
          uHighlight: { value: new THREE.Color('#fef3c7') },
        },
      }),
    []
  );
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame(() => {
    const s = liveRef.current;
    mat.uniforms.uTime.value = s.time;
    mat.uniforms.uBass.value = s.bass;
    mat.uniforms.uEnergy.value = s.energy;
    mat.uniforms.uFlare.value = s.cues.goldenFlare;
    (mat.uniforms.uBg.value as THREE.Color).copy(s.bg);
    (mat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (mat.uniforms.uSecondary.value as THREE.Color).copy(s.secondary);
    (mat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (mat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
  });

  return (
    <mesh renderOrder={-100} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <primitive object={mat} attach="material" />
    </mesh>
  );
}

// ============================================================================
// SHARED SEAMLESS RADIAL-FADED REFLECTIVE FLOOR (ZERO HARD BLACK HORIZON CUT!)
// ============================================================================
const MIRROR_FLOOR_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MIRROR_FLOOR_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBass;
  uniform float uBeat;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;
  uniform float uRingStyle;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    // Smooth radial fade to completely invisible at edges (zero rectangle seam!)
    float fade = smoothstep(0.98, 0.18, d);
    if (fade < 0.002) discard;

    float shimmer = vnoise(p * 14.0 + vec2(uTime * 0.25, -uTime * 0.35));
    float centerPool = exp(-d * d * 5.2);
    float ring1 = exp(-abs(d - 0.32) * 32.0) * uRingStyle;
    float ring2 = exp(-abs(d - 0.52) * 28.0) * uRingStyle * 0.65;

    vec3 col = uPrimary * centerPool * (0.28 + uBass * 0.22 + shimmer * 0.16);
    col += uAccent * exp(-d * d * 2.4) * (0.14 + shimmer * 0.12);
    col += mix(uAccent, uHighlight, 0.55) * (ring1 + ring2) * (0.45 + uBeat * 0.4);

    float alpha = clamp((centerPool * 0.65 + (ring1 + ring2) * 0.55 + 0.12 * shimmer) * fade, 0.0, 0.85);
    gl_FragColor = vec4(col, alpha);
  }
`;

function SeamlessMirrorFloor({
  liveRef,
  y = -2.45,
  z = -1.6,
  size = 24,
  ringStyle = 1.0,
}: {
  liveRef: MutableRefObject<Genesis3DLiveState>;
  y?: number;
  z?: number;
  size?: number;
  ringStyle?: number;
}) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MIRROR_FLOOR_VERT,
        fragmentShader: MIRROR_FLOOR_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uBass: { value: 0 },
          uBeat: { value: 0 },
          uPrimary: { value: new THREE.Color('#8b5cf6') },
          uAccent: { value: new THREE.Color('#38bdf8') },
          uHighlight: { value: new THREE.Color('#fef3c7') },
          uRingStyle: { value: ringStyle },
        },
      }),
    [ringStyle]
  );
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame(() => {
    const s = liveRef.current;
    mat.uniforms.uTime.value = s.time;
    mat.uniforms.uBass.value = s.bass;
    mat.uniforms.uBeat.value = s.beat;
    (mat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (mat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (mat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
  });

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, z]} material={mat}>
      <planeGeometry args={[size, size]} />
    </mesh>
  );
}

// Reusable circular soft-glowing GPU points shader (zero square particles!)
const GLOW_POINTS_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSlot;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBeat;
  uniform float uShatter;
  varying float vSlot;
  varying float vTwinkle;

  void main() {
    vSlot = aSlot;
    vTwinkle = 0.58 + 0.42 * sin(uTime * (1.4 + aPhase * 2.2) + aPhase * 6.2831);
    vec3 pos = position;
    if (uShatter > 0.01) {
      vec3 dir = normalize(pos + vec3(0.0001));
      pos += dir * uShatter * 1.4;
    }
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (18.0 / max(1.6, -mv.z)) * (0.9 + uBeat * 0.25), 1.5, 42.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const GLOW_POINTS_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;
  uniform float uAlpha;
  varying float vSlot;
  varying float vTwinkle;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float core = exp(-r * r * 26.0);
    float halo = exp(-r * 6.5) * 0.48;
    vec3 col = vSlot < 0.34 ? uPrimary : (vSlot < 0.68 ? uAccent : uHighlight);
    float a = (core + halo) * vTwinkle * uAlpha;
    gl_FragColor = vec4(col * (1.15 + core * 0.8), a);
  }
`;

function useGlowPointsMaterial(alpha = 0.85) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GLOW_POINTS_VERT,
        fragmentShader: GLOW_POINTS_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1 },
          uBeat: { value: 0 },
          uShatter: { value: 0 },
          uPrimary: { value: new THREE.Color('#8b5cf6') },
          uAccent: { value: new THREE.Color('#38bdf8') },
          uHighlight: { value: new THREE.Color('#fef3c7') },
          uAlpha: { value: alpha },
        },
      }),
    [alpha]
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return mat;
}

export function CueShockwaveRing({ liveRef }: { liveRef: MutableRefObject<Genesis3DLiveState> }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(() => {
    const s = liveRef.current;
    const mesh = meshRef.current;
    const mat = matRef.current;
    if (!mesh || !mat) return;
    const sw = s.cues.shockwave;
    if (sw <= 0.005 || sw >= 0.99) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const scale = 0.4 + sw * 9.5;
    mesh.scale.set(scale, scale, 1);
    mat.color.copy(s.accent).lerp(s.highlight, 0.55);
    mat.opacity = Math.pow(1 - sw, 1.6) * 0.72;
  });

  return (
    <mesh ref={meshRef} visible={false} position={[0, 0, -0.4]}>
      <torusGeometry args={[1, 0.018, 12, 96]} />
      <meshBasicMaterial
        ref={matRef}
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

// ============================================================================
// WORLD 1: OBSIDIAN MONOLITH (Volcanic Rim-Lit Crystal + Molten Veins + Embers)
// ============================================================================
const OBSIDIAN_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
    #else
      vNormal = normalize(normalMatrix * normal);
    #endif
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const OBSIDIAN_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  uniform float uTime;
  uniform float uBass;
  uniform float uBeat;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;
  uniform float uVeinStrength;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    vec3 L1 = normalize(vec3(0.6, 0.75, 0.7));
    vec3 L2 = normalize(vec3(-0.7, -0.4, 0.5));

    float spec1 = pow(max(0.0001, dot(N, normalize(L1 + V))), 48.0);
    float spec2 = pow(max(0.0001, dot(N, normalize(L2 + V))), 22.0);
    float fresnel = pow(max(0.0001, 1.0 - max(0.0, dot(N, V))), 2.6);

    // Animated volcanic magma fissure lines glowing inside jet-black obsidian
    float crackWave = abs(sin(vLocalPos.x * 5.2 + vLocalPos.y * 4.4 + uTime * 0.45) * cos(vLocalPos.z * 5.0 - uTime * 0.3));
    float vein = pow(max(0.0, 1.0 - crackWave * 3.8), 4.0) * uVeinStrength;

    vec3 obsidianBase = vec3(0.025, 0.02, 0.032);
    vec3 col = obsidianBase
             + uPrimary * (fresnel * (1.25 + uBass * 0.8) + vein * (1.55 + uBeat * 0.85))
             + uAccent * (spec2 * 0.65 + vein * 0.6)
             + uHighlight * (spec1 * 1.15 + fresnel * fresnel * 0.45);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function ObsidianMonolithWorld({
  liveRef,
}: {
  liveRef: MutableRefObject<Genesis3DLiveState>;
}) {
  const coreRef = useRef<THREE.Mesh>(null);
  const innerCoreRef = useRef<THREE.Mesh>(null);
  const shardsRef = useRef<THREE.InstancedMesh>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const embersRef = useRef<THREE.Points>(null);

  const shardCount = 30;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const shardMeta = useMemo(() => {
    const rand = mulberry32(4109);
    return Array.from({ length: shardCount }, (_, i) => ({
      angle: (i / shardCount) * Math.PI * 2 + rand() * 0.3,
      radius: 2.35 + rand() * 2.2,
      yOff: (rand() - 0.5) * 2.7,
      speed: (0.18 + rand() * 0.30) * (i % 2 === 0 ? 1 : -1),
      sx: 0.12 + rand() * 0.22,
      sy: 0.34 + rand() * 0.58,
      sz: 0.12 + rand() * 0.22,
      phase: rand() * Math.PI * 2,
    }));
  }, []);

  const coreMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: OBSIDIAN_VERT,
        fragmentShader: OBSIDIAN_FRAG,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uBass: { value: 0 },
          uBeat: { value: 0 },
          uPrimary: { value: new THREE.Color('#ef4444') },
          uAccent: { value: new THREE.Color('#f97316') },
          uHighlight: { value: new THREE.Color('#fde68a') },
          uVeinStrength: { value: 1.0 },
        },
      }),
    []
  );

  const shardMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: OBSIDIAN_VERT,
        fragmentShader: OBSIDIAN_FRAG,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uBass: { value: 0 },
          uBeat: { value: 0 },
          uPrimary: { value: new THREE.Color('#ef4444') },
          uAccent: { value: new THREE.Color('#f97316') },
          uHighlight: { value: new THREE.Color('#fde68a') },
          uVeinStrength: { value: 0.45 },
        },
      }),
    []
  );

  useEffect(() => {
    return () => {
      coreMat.dispose();
      shardMat.dispose();
    };
  }, [coreMat, shardMat]);

  const emberGeo = useMemo(() => {
    const count = 360;
    const rand = mulberry32(9913);
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const slot = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 14;
      pos[i * 3 + 1] = -3.2 + rand() * 8.5;
      pos[i * 3 + 2] = -6 + rand() * 9;
      size[i] = 0.8 + rand() * 2.2;
      phase[i] = rand();
      slot[i] = rand() > 0.35 ? 0.1 : 0.85;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    return g;
  }, []);
  useEffect(() => () => emberGeo.dispose(), [emberGeo]);

  const emberMat = useGlowPointsMaterial(0.92);
  const innerMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const ring1MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const ring2MatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta);
    const s = liveRef.current;
    const t = s.time;
    const shatterBoost = s.cues.shatter * 1.35 + s.beat * 0.22;

    for (const m of [coreMat, shardMat]) {
      m.uniforms.uTime.value = t;
      m.uniforms.uBass.value = s.bass;
      m.uniforms.uBeat.value = s.beat;
      (m.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
      (m.uniforms.uAccent.value as THREE.Color).copy(s.accent);
      (m.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
    }

    if (coreRef.current) {
      coreRef.current.rotation.y = t * 0.26;
      coreRef.current.rotation.x = Math.sin(t * 0.38) * 0.24;
      coreRef.current.scale.setScalar(1.0 + s.bass * 0.12 + s.beat * 0.06);
    }
    if (innerCoreRef.current) {
      innerCoreRef.current.rotation.y = -t * 0.48;
      innerCoreRef.current.rotation.z = t * 0.3;
      innerCoreRef.current.scale.setScalar(1.04 + s.bass * 0.14);
    }
    if (innerMatRef.current) {
      innerMatRef.current.color.copy(s.primary).lerp(s.highlight, 0.3 + s.beat * 0.3);
    }
    if (shardsRef.current) {
      for (let i = 0; i < shardCount; i++) {
        const m = shardMeta[i];
        const a = m.angle + t * m.speed;
        const r = m.radius + shatterBoost + Math.sin(t * 1.3 + m.phase) * 0.18;
        dummy.position.set(
          Math.cos(a) * r,
          m.yOff + Math.sin(t * 0.9 + m.phase) * 0.28,
          Math.sin(a) * r - 0.5
        );
        dummy.rotation.set(t * 0.45 + m.phase, a, Math.sin(t + m.phase) * 0.45);
        dummy.scale.set(m.sx, m.sy, m.sz);
        dummy.updateMatrix();
        shardsRef.current.setMatrixAt(i, dummy.matrix);
      }
      shardsRef.current.instanceMatrix.needsUpdate = true;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.set(Math.PI * 0.38 + Math.sin(t * 0.3) * 0.15, t * 0.22, t * 0.14);
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.set(-Math.PI * 0.32, -t * 0.28, Math.cos(t * 0.25) * 0.2);
    }
    if (ring1MatRef.current) ring1MatRef.current.color.copy(s.primary).lerp(s.highlight, 0.3);
    if (ring2MatRef.current) ring2MatRef.current.color.copy(s.accent).lerp(s.highlight, 0.35);

    const posAttr = emberGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const rise = dt * (0.85 + s.energy * 1.15);
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] += rise * (0.65 + ((i % 7) / 7) * 0.7);
      arr[i] += Math.sin(t * 1.2 + i) * dt * 0.18;
      if (arr[i + 1] > 5.2) arr[i + 1] = -3.2;
    }
    posAttr.needsUpdate = true;

    emberMat.uniforms.uTime.value = t;
    emberMat.uniforms.uBeat.value = s.beat;
    emberMat.uniforms.uShatter.value = s.cues.shatter;
    (emberMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (emberMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (emberMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
    if (embersRef.current) embersRef.current.rotation.y = t * 0.04;
  });

  return (
    <group position={[0, 0.15, -2.0]}>
      <mesh ref={coreRef} material={coreMat}>
        <icosahedronGeometry args={[1.42, 1]} />
      </mesh>
      <mesh ref={innerCoreRef}>
        <icosahedronGeometry args={[1.52, 1]} />
        <meshBasicMaterial
          ref={innerMatRef}
          wireframe
          transparent
          opacity={0.48}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <instancedMesh ref={shardsRef} args={[undefined, undefined, shardCount]} material={shardMat}>
        <octahedronGeometry args={[1, 0]} />
      </instancedMesh>
      <mesh ref={ring1Ref}>
        <torusGeometry args={[2.55, 0.022, 12, 96]} />
        <meshBasicMaterial ref={ring1MatRef} toneMapped={false} transparent opacity={0.85} />
      </mesh>
      <mesh ref={ring2Ref}>
        <torusGeometry args={[3.35, 0.015, 12, 96]} />
        <meshBasicMaterial ref={ring2MatRef} toneMapped={false} transparent opacity={0.72} />
      </mesh>
      <SeamlessMirrorFloor liveRef={liveRef} y={-2.55} z={0} size={22} ringStyle={1.0} />
      <points ref={embersRef} geometry={emberGeo} material={emberMat} />
    </group>
  );
}

// ============================================================================
// WORLD 2: GLASS GALLERY (3D Holographic Glass Album Monolith + Iridescent Ribbons)
// ============================================================================
const HOLO_PRISM_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HOLO_PRISM_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBeat;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    float ang = atan(p.y, p.x);

    // Sleek holographic frosted-glass album prism with caustic sheen + concentric vinyl emblem
    float wave = 0.5 + 0.5 * sin(p.x * 3.8 + uTime * 0.6 + sin(p.y * 3.2 - uTime * 0.5));
    float sheen = exp(-pow((p.x * 0.7 + p.y * 0.7) - sin(uTime * 0.45) * 0.6, 2.0) * 9.0);
    float ring1 = exp(-abs(d - 0.56) * 34.0);
    float ring2 = exp(-abs(d - 0.34) * 38.0);
    float grooves = 0.5 + 0.5 * sin(d * 48.0 - uTime * 1.4);

    vec3 col = mix(uSecondary * 0.38, uPrimary * 0.52, wave);
    col += uAccent * exp(-d * 1.8) * (0.38 + grooves * 0.14);
    col += mix(uAccent, uHighlight, 0.55) * (ring1 * 0.75 + ring2 * 0.45) * (0.85 + uBeat * 0.45);
    col += uHighlight * sheen * 0.36;

    // Beveled glass border catchlight
    float edge = max(abs(p.x), abs(p.y));
    col += mix(uAccent, uHighlight, 0.6) * smoothstep(0.92, 0.99, edge) * 0.95;

    // Subtle animated light glint orbiting outer ring
    vec2 dotPos = vec2(cos(uTime * 0.8), sin(uTime * 0.8)) * 0.56;
    col += uHighlight * exp(-length(p - dotPos) * 14.0) * 0.95;

    gl_FragColor = vec4(col, 0.92);
  }
`;

export function GlassGalleryWorld({
  liveRef,
  albumTexture,
}: {
  liveRef: MutableRefObject<Genesis3DLiveState>;
  albumTexture: THREE.Texture | null;
}) {
  const slabGroupRef = useRef<THREE.Group>(null);
  const frameMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const ribbon1Ref = useRef<THREE.Mesh>(null);
  const ribbon2Ref = useRef<THREE.Mesh>(null);
  const ribbon1MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const ribbon2MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const bokehRef = useRef<THREE.Points>(null);

  const holoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: HOLO_PRISM_VERT,
        fragmentShader: HOLO_PRISM_FRAG,
        transparent: true,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uBeat: { value: 0 },
          uPrimary: { value: new THREE.Color('#8b5cf6') },
          uSecondary: { value: new THREE.Color('#1e1b4b') },
          uAccent: { value: new THREE.Color('#f43f5e') },
          uHighlight: { value: new THREE.Color('#fef3c7') },
        },
      }),
    []
  );
  useEffect(() => () => holoMat.dispose(), [holoMat]);

  const ribbonGeos = useMemo(() => {
    const mk = (seed: number, r: number, yAmp: number) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        pts.push(
          new THREE.Vector3(
            Math.cos(a) * (r + Math.sin(a * 3 + seed) * 0.45),
            Math.sin(a * 2 + seed) * yAmp,
            Math.sin(a) * (r * 0.72 + Math.cos(a * 2) * 0.35)
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      return new THREE.TubeGeometry(curve, 128, 0.028, 10, true);
    };
    return [mk(0.4, 3.25, 0.95), mk(2.1, 3.9, 1.25)];
  }, []);
  useEffect(() => () => ribbonGeos.forEach((g) => g.dispose()), [ribbonGeos]);

  const bokehGeo = useMemo(() => {
    const count = 240;
    const rand = mulberry32(7731);
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const slot = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 16;
      pos[i * 3 + 1] = (rand() - 0.5) * 9;
      pos[i * 3 + 2] = -7 + rand() * 8;
      size[i] = 1.2 + rand() * 3.0;
      phase[i] = rand();
      slot[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    return g;
  }, []);
  useEffect(() => () => bokehGeo.dispose(), [bokehGeo]);
  const bokehMat = useGlowPointsMaterial(0.75);

  useFrame(() => {
    const s = liveRef.current;
    const t = s.time;

    holoMat.uniforms.uTime.value = t;
    holoMat.uniforms.uBeat.value = s.beat;
    (holoMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (holoMat.uniforms.uSecondary.value as THREE.Color).copy(s.secondary);
    (holoMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (holoMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);

    if (slabGroupRef.current) {
      slabGroupRef.current.position.y = 0.25 + Math.sin(t * 0.85) * 0.14;
      slabGroupRef.current.rotation.y = Math.sin(t * 0.38) * 0.24 + s.pointerX * 0.14;
      slabGroupRef.current.rotation.x = Math.cos(t * 0.32) * 0.08 - s.pointerY * 0.08;
      slabGroupRef.current.scale.setScalar(1 + s.beat * 0.045 + s.cues.cameraPunch * 0.06);
    }
    if (frameMatRef.current) {
      frameMatRef.current.color.copy(s.accent).lerp(s.highlight, 0.35 + s.beat * 0.3);
    }
    if (ribbon1Ref.current) {
      ribbon1Ref.current.rotation.y = t * 0.24;
      ribbon1Ref.current.rotation.z = Math.sin(t * 0.2) * 0.18;
    }
    if (ribbon2Ref.current) {
      ribbon2Ref.current.rotation.y = -t * 0.19;
      ribbon2Ref.current.rotation.x = Math.cos(t * 0.22) * 0.16;
    }
    if (ribbon1MatRef.current) ribbon1MatRef.current.color.copy(s.primary).lerp(s.highlight, 0.25);
    if (ribbon2MatRef.current) ribbon2MatRef.current.color.copy(s.accent).lerp(s.highlight, 0.3);

    bokehMat.uniforms.uTime.value = t;
    bokehMat.uniforms.uBeat.value = s.beat;
    bokehMat.uniforms.uShatter.value = s.cues.shatter;
    (bokehMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (bokehMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (bokehMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
    if (bokehRef.current) bokehRef.current.rotation.y = t * 0.03;
  });

  return (
    <group position={[0, 0.15, -2.5]}>
      <group ref={slabGroupRef}>
        <mesh>
          <boxGeometry args={[2.95, 2.95, 0.16]} />
          <meshStandardMaterial color="#0b0d17" metalness={0.88} roughness={0.14} />
        </mesh>
        <mesh position={[0, 0, 0.01]}>
          <boxGeometry args={[3.04, 3.04, 0.10]} />
          <meshBasicMaterial
            ref={frameMatRef}
            wireframe
            transparent
            opacity={0.72}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0, 0.092]}>
          <planeGeometry args={[2.72, 2.72]} />
          {albumTexture ? (
            <meshStandardMaterial
              map={albumTexture}
              roughness={0.18}
              metalness={0.12}
              emissive="#ffffff"
              emissiveMap={albumTexture}
              emissiveIntensity={0.22}
            />
          ) : (
            <primitive object={holoMat} attach="material" />
          )}
        </mesh>
      </group>

      <mesh ref={ribbon1Ref} geometry={ribbonGeos[0]}>
        <meshBasicMaterial
          ref={ribbon1MatRef}
          transparent
          opacity={0.86}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={ribbon2Ref} geometry={ribbonGeos[1]}>
        <meshBasicMaterial
          ref={ribbon2MatRef}
          transparent
          opacity={0.76}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>

      <SeamlessMirrorFloor liveRef={liveRef} y={-2.55} z={0} size={22} ringStyle={0.85} />
      <points ref={bokehRef} geometry={bokehGeo} material={bokehMat} />
    </group>
  );
}

// ============================================================================
// WORLD 3: CELESTIAL ORRERY (3D Eclipse + Astrolabe Gyroscopes + Spiral Galaxy)
// ============================================================================
const CORONA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CORONA_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBeat;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    float ang = atan(p.y, p.x);
    float r = 0.42;
    float dr = max(0.0, d - r);
    float rays = 0.55 + 0.45 * sin(ang * 9.0 + uTime * 0.45) * sin(ang * 15.0 - uTime * 0.32);
    float corona = exp(-dr * 5.2) * (0.55 + rays * 0.65);
    float rim = exp(-abs(d - r) * 42.0) * (1.35 + uBeat * 0.55);

    vec2 dp = p - vec2(r * 0.72, r * 0.69);
    float diamond = exp(-length(dp) * 14.0) * (1.3 + uBeat * 0.7);
    float spikeH = exp(-abs(dp.y) * 70.0) * exp(-abs(dp.x) * 3.5);
    float spikeV = exp(-abs(dp.x) * 70.0) * exp(-abs(dp.y) * 3.5);

    vec3 col = mix(uPrimary, uHighlight, 0.52) * corona
             + uAccent * exp(-dr * 2.8) * 0.35
             + uHighlight * (rim + diamond + (spikeH + spikeV) * 0.85);
    float alpha = clamp(corona + rim + diamond + (spikeH + spikeV) * 0.6, 0.0, 1.0);
    if (d < r - 0.015) alpha = 0.0;
    gl_FragColor = vec4(col, alpha);
  }
`;

export function CelestialOrreryWorld({
  liveRef,
}: {
  liveRef: MutableRefObject<Genesis3DLiveState>;
}) {
  const ringsRef = useRef<Array<THREE.Mesh | null>>([]);
  const moonsRef = useRef<THREE.Group>(null);
  const galaxyRef = useRef<THREE.Points>(null);

  const coronaMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORONA_VERT,
        fragmentShader: CORONA_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uBeat: { value: 0 },
          uPrimary: { value: new THREE.Color('#7c3aed') },
          uAccent: { value: new THREE.Color('#38bdf8') },
          uHighlight: { value: new THREE.Color('#fef3c7') },
        },
      }),
    []
  );
  useEffect(() => () => coronaMat.dispose(), [coronaMat]);

  const galaxyGeo = useMemo(() => {
    const count = 900;
    const rand = mulberry32(31415);
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const slot = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const arm = i % 3;
      const rad = 1.6 + Math.pow(rand(), 0.72) * 8.5;
      const angle = arm * ((Math.PI * 2) / 3) + rad * 0.52 + (rand() - 0.5) * 0.9;
      pos[i * 3] = Math.cos(angle) * rad;
      pos[i * 3 + 1] = (rand() - 0.5) * (1.2 + rad * 0.22);
      pos[i * 3 + 2] = Math.sin(angle) * rad - 1.5;
      size[i] = 0.7 + rand() * 2.1;
      phase[i] = rand();
      slot[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    return g;
  }, []);
  useEffect(() => () => galaxyGeo.dispose(), [galaxyGeo]);

  const galaxyMat = useGlowPointsMaterial(0.88);
  const ringMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const moonMatsRef = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  useFrame(() => {
    const s = liveRef.current;
    const t = s.time;

    coronaMat.uniforms.uTime.value = t;
    coronaMat.uniforms.uBeat.value = s.beat;
    (coronaMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (coronaMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (coronaMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);

    const speeds = [0.22, -0.18, 0.14, -0.26];
    const tilts = [0.42, -0.68, 1.05, 0.18];
    ringsRef.current.forEach((mesh, idx) => {
      if (!mesh) return;
      mesh.rotation.x = tilts[idx] + Math.sin(t * 0.2 + idx) * 0.12;
      mesh.rotation.y = t * speeds[idx];
      mesh.rotation.z = t * speeds[idx] * 0.5;
    });
    ringMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      mat.emissive.copy(idx % 2 === 0 ? s.highlight : s.accent);
      mat.emissiveIntensity = 0.7 + s.beat * 0.55;
    });
    moonMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      mat.color.copy(idx === 0 ? s.highlight : idx === 1 ? s.accent : s.primary);
    });
    if (moonsRef.current) {
      moonsRef.current.rotation.y = t * 0.35;
      moonsRef.current.rotation.z = 0.24;
    }

    galaxyMat.uniforms.uTime.value = t;
    galaxyMat.uniforms.uBeat.value = s.beat;
    galaxyMat.uniforms.uShatter.value = s.cues.shatter;
    (galaxyMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (galaxyMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (galaxyMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
    if (galaxyRef.current) {
      galaxyRef.current.rotation.y = t * 0.055;
      galaxyRef.current.rotation.x = 0.38;
    }
  });

  const ringRadii = [2.15, 2.72, 3.32, 3.92];
  return (
    <group position={[0, 0.25, -2.4]}>
      <mesh position={[0, 0, -0.05]}>
        <planeGeometry args={[6.6, 6.6]} />
        <primitive object={coronaMat} attach="material" />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.34, 48, 48]} />
        <meshStandardMaterial color="#030208" metalness={0.85} roughness={0.3} />
      </mesh>

      {ringRadii.map((rad, idx) => (
        <mesh
          key={rad}
          ref={(el) => {
            ringsRef.current[idx] = el;
          }}
        >
          <torusGeometry args={[rad, idx % 2 === 0 ? 0.022 : 0.014, 12, 110]} />
          <meshStandardMaterial
            ref={(el) => {
              ringMatsRef.current[idx] = el;
            }}
            color="#1b1826"
            metalness={0.95}
            roughness={0.14}
            emissive="#fde68a"
            emissiveIntensity={0.8}
            toneMapped={false}
          />
        </mesh>
      ))}

      <group ref={moonsRef}>
        {[
          [2.72, 0.3, 0],
          [-2.1, -0.45, 2.55],
          [0.9, 0.85, -3.2],
        ].map((pos, idx) => (
          <mesh key={idx} position={pos as [number, number, number]}>
            <sphereGeometry args={[0.11 + idx * 0.02, 20, 20]} />
            <meshBasicMaterial
              ref={(el) => {
                moonMatsRef.current[idx] = el;
              }}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      <points ref={galaxyRef} geometry={galaxyGeo} material={galaxyMat} />
    </group>
  );
}

// ============================================================================
// WORLD 4: CYBER GRID VAULT (Infinite Neon Grid + Sleek Architectural Pillars + 3D Audio Arc)
// ============================================================================
const GRID_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GRID_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBass;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;

  void main() {
    vec2 g = vec2((vUv.x - 0.5) * 32.0, vUv.y * 32.0 - uTime * 2.4);
    vec2 cell = abs(fract(g - 0.5) - 0.5) / 0.048;
    float line = 1.0 - min(min(cell.x, cell.y), 1.0);
    float fade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
    float centerFade = exp(-abs(vUv.x - 0.5) * 3.0);
    vec3 col = mix(uPrimary, uAccent, smoothstep(0.2, 0.85, vUv.y));
    float glow = line * fade * (0.55 + centerFade * 0.65 + uBass * 0.45);
    gl_FragColor = vec4(col * glow * 1.35, glow * 0.92);
  }
`;

export function CyberGridVaultWorld({
  liveRef,
}: {
  liveRef: MutableRefObject<Genesis3DLiveState>;
}) {
  const pillarsRef = useRef<THREE.InstancedMesh>(null);
  const stripsRef = useRef<THREE.InstancedMesh>(null);
  const barsRef = useRef<THREE.InstancedMesh>(null);
  const stripMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const barMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const pillarCount = 24;
  const barCount = 32;

  const gridMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: GRID_VERT,
        fragmentShader: GRID_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uBass: { value: 0 },
          uPrimary: { value: new THREE.Color('#7c3aed') },
          uAccent: { value: new THREE.Color('#22d3ee') },
        },
      }),
    []
  );
  useEffect(() => () => gridMat.dispose(), [gridMat]);

  useFrame(() => {
    const s = liveRef.current;
    const t = s.time;

    gridMat.uniforms.uTime.value = t * (0.8 + s.cameraSpeed * 0.4);
    gridMat.uniforms.uBass.value = s.bass;
    (gridMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (gridMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);

    if (stripMatRef.current) {
      stripMatRef.current.color.copy(s.accent).lerp(s.highlight, 0.28 + s.beat * 0.3);
    }
    if (barMatRef.current) {
      barMatRef.current.color.copy(s.primary).lerp(s.accent, 0.55);
    }

    if (pillarsRef.current && stripsRef.current) {
      const zSpan = 28;
      for (let i = 0; i < pillarCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const row = Math.floor(i / 2);
        const zRaw = ((row / (pillarCount / 2)) * zSpan + t * 2.8) % zSpan;
        const z = 4 - zRaw;
        const h = 5.4 + Math.sin(row + t) * 0.35;

        // Dark architectural obsidian pillar body
        dummy.position.set(side * 4.9, 0.4, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.32, h, 0.32);
        dummy.updateMatrix();
        pillarsRef.current.setMatrixAt(i, dummy.matrix);

        // Razor-thin glowing neon trim strip on inner face
        dummy.position.set(side * 4.72, 0.4, z);
        dummy.scale.set(0.045, h, 0.045);
        dummy.updateMatrix();
        stripsRef.current.setMatrixAt(i, dummy.matrix);
      }
      pillarsRef.current.instanceMatrix.needsUpdate = true;
      stripsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (barsRef.current) {
      for (let i = 0; i < barCount; i++) {
        const u = i / (barCount - 1) - 0.5;
        const ang = u * Math.PI * 0.85;
        const bandIdx = Math.min(63, Math.floor((Math.abs(u) * 2) * 42));
        const amp = (s.bands[bandIdx] || 70) / 255;
        const h = 0.4 + amp * 3.1 * s.intensity + s.beat * 0.4;
        dummy.position.set(Math.sin(ang) * 5.8, -2.0 + h * 0.5, -Math.cos(ang) * 5.8 - 2.2);
        dummy.rotation.set(0, -ang, 0);
        dummy.scale.set(0.14, h, 0.14);
        dummy.updateMatrix();
        barsRef.current.setMatrixAt(i, dummy.matrix);
      }
      barsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.2, -8]}>
        <planeGeometry args={[36, 36]} />
        <primitive object={gridMat} attach="material" />
      </mesh>
      <instancedMesh ref={pillarsRef} args={[undefined, undefined, pillarCount]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#070812" metalness={0.92} roughness={0.2} />
      </instancedMesh>
      <instancedMesh ref={stripsRef} args={[undefined, undefined, pillarCount]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial ref={stripMatRef} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={barsRef} args={[undefined, undefined, barCount]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial ref={barMatRef} transparent opacity={0.68} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

// ============================================================================
// WORLD 5: CATHEDRAL SANCTUM (3D Light Arches + Ethereal Feathered Sunbeams)
// ============================================================================
const BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEAM_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec3 vNormal;
  uniform vec3 uColor;
  uniform float uStrength;

  void main() {
    // Ultra-soft feathered mist falloff so sunbeams NEVER look like hard plastic cones!
    float edge = pow(abs(vNormal.z), 3.6);
    float vertical = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
    float alpha = edge * vertical * uStrength;
    gl_FragColor = vec4(uColor * 1.25, alpha);
  }
`;

export function CathedralSanctumWorld({
  liveRef,
}: {
  liveRef: MutableRefObject<Genesis3DLiveState>;
}) {
  const archesRef = useRef<THREE.Group>(null);
  const archMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const dustRef = useRef<THREE.Points>(null);

  const beamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uColor: { value: new THREE.Color('#fde68a') },
          uStrength: { value: 0.12 },
        },
      }),
    []
  );
  useEffect(() => () => beamMat.dispose(), [beamMat]);

  const dustGeo = useMemo(() => {
    const count = 360;
    const rand = mulberry32(5517);
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const slot = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 14;
      pos[i * 3 + 1] = -2.2 + rand() * 8;
      pos[i * 3 + 2] = -14 + rand() * 16;
      size[i] = 0.7 + rand() * 1.8;
      phase[i] = rand();
      slot[i] = rand() > 0.3 ? 0.85 : 0.45;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    return g;
  }, []);
  useEffect(() => () => dustGeo.dispose(), [dustGeo]);
  const dustMat = useGlowPointsMaterial(0.8);

  useFrame(() => {
    const s = liveRef.current;
    const t = s.time;

    archMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      mat.emissive.copy(s.highlight).lerp(s.primary, 0.32);
      mat.emissiveIntensity = (0.72 - idx * 0.06) + s.beat * 0.38 + s.cues.goldenFlare * 0.7;
    });

    (beamMat.uniforms.uColor.value as THREE.Color).copy(s.highlight).lerp(s.accent, 0.25);
    beamMat.uniforms.uStrength.value = 0.09 + s.energy * 0.06 + s.beat * 0.04 + s.cues.goldenFlare * 0.12;

    if (archesRef.current) {
      archesRef.current.position.z = (t * 0.75) % 3.2;
    }

    dustMat.uniforms.uTime.value = t;
    dustMat.uniforms.uBeat.value = s.beat;
    dustMat.uniforms.uShatter.value = s.cues.shatter;
    (dustMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (dustMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (dustMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
    if (dustRef.current) dustRef.current.rotation.y = Math.sin(t * 0.05) * 0.12;
  });

  const archIndices = [0, 1, 2, 3, 4, 5, 6];
  return (
    <group>
      <group ref={archesRef}>
        {archIndices.map((idx) => (
          <group key={idx} position={[0, -0.35, -idx * 3.2 - 1.2]}>
            <mesh>
              <torusGeometry args={[3.6, 0.048, 12, 64, Math.PI]} />
              <meshStandardMaterial
                ref={(el) => {
                  archMatsRef.current[idx] = el;
                }}
                color="#14111a"
                metalness={0.9}
                roughness={0.18}
                emissive="#fde68a"
                emissiveIntensity={0.75}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[-3.6, -1.1, 0]}>
              <boxGeometry args={[0.10, 2.2, 0.10]} />
              <meshStandardMaterial color="#12101a" metalness={0.88} roughness={0.22} />
            </mesh>
            <mesh position={[3.6, -1.1, 0]}>
              <boxGeometry args={[0.10, 2.2, 0.10]} />
              <meshStandardMaterial color="#12101a" metalness={0.88} roughness={0.22} />
            </mesh>
          </group>
        ))}
      </group>

      {[-3.0, -1.2, 0.8, 2.8].map((x, idx) => (
        <mesh
          key={x}
          position={[x, 2.2, -5.0 - idx * 1.6]}
          rotation={[0.08, 0, -0.34]}
          material={beamMat}
        >
          <cylinderGeometry args={[0.45, 1.85, 12, 24, 1, true]} />
        </mesh>
      ))}

      <SeamlessMirrorFloor liveRef={liveRef} y={-2.45} z={-6.0} size={28} ringStyle={0.45} />
      <points ref={dustRef} geometry={dustGeo} material={dustMat} />
    </group>
  );
}

// ============================================================================
// WORLD 6: MONSOON MIRROR (3D Rain-Rippled Lake + Soft Optical Bokeh + Rain)
// ============================================================================
const RIPPLE_WATER_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIPPLE_WATER_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uBass;
  uniform float uBeat;
  uniform vec3 uBg;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float rippleRing(vec2 p, float t) {
    vec2 id = floor(p);
    vec2 gv = fract(p) - 0.5;
    float rnd = hash21(id);
    float age = fract(t * 0.42 + rnd);
    float rad = age * 0.46;
    float d = abs(length(gv) - rad);
    float ring = exp(-d * 48.0) * (1.0 - age) * (1.0 - age);
    return ring;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 18.0;
    float r1 = rippleRing(p, uTime);
    float r2 = rippleRing(p * 1.45 + vec2(3.7, 8.2), uTime * 1.15);
    float ripples = r1 + r2 * 0.7;

    float colA = exp(-abs(vUv.x - 0.34) * 11.0);
    float colB = exp(-abs(vUv.x - 0.66) * 11.0);
    float colC = exp(-abs(vUv.x - 0.50) * 14.0);
    float waveShimmer = 0.6 + 0.4 * sin(vUv.y * 80.0 - uTime * 3.5 + ripples * 8.0);
    float horizonFade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);

    vec3 col = uBg * 0.22;
    col += uPrimary * colA * waveShimmer * 0.5;
    col += uAccent * colB * waveShimmer * 0.5;
    col += uHighlight * colC * waveShimmer * 0.34;
    col += mix(uAccent, uHighlight, 0.55) * ripples * (0.9 + uBeat * 0.65);

    gl_FragColor = vec4(col * horizonFade, 0.94 * horizonFade);
  }
`;

// Soft out-of-focus 50mm f/1.2 optical bokeh shader (NO hard flat circles!)
const SOFT_BOKEH_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SOFT_BOKEH_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec3 uColor;
  uniform float uAlpha;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    if (d > 1.0) discard;
    float soft = exp(-d * d * 4.8) * smoothstep(1.0, 0.35, d);
    float core = exp(-d * d * 14.0) * 0.45;
    float a = (soft * 0.72 + core) * uAlpha;
    gl_FragColor = vec4(uColor * (1.05 + core * 0.6), a);
  }
`;

export function MonsoonMirrorWorld({
  liveRef,
}: {
  liveRef: MutableRefObject<Genesis3DLiveState>;
}) {
  const rainRef = useRef<THREE.InstancedMesh>(null);
  const rainMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const rainCount = 420;

  const rainMeta = useMemo(() => {
    const rand = mulberry32(8088);
    return Array.from({ length: rainCount }, () => ({
      x: (rand() - 0.5) * 18,
      y: -2.2 + rand() * 11,
      z: -10 + rand() * 12,
      speed: 8 + rand() * 6,
      len: 0.38 + rand() * 0.48,
    }));
  }, []);

  const bokehOrbs = useMemo(() => {
    const rand = mulberry32(6421);
    return Array.from({ length: 12 }, (_, i) => ({
      x: (i / 11 - 0.5) * 13.0 + (rand() - 0.5) * 1.1,
      y: -0.5 + rand() * 3.6,
      z: -7.5 - rand() * 4.5,
      size: 1.4 + rand() * 2.1,
      slot: i % 3,
      phase: rand() * Math.PI * 2,
    }));
  }, []);

  const bokehMats = useMemo(
    () =>
      bokehOrbs.map(
        () =>
          new THREE.ShaderMaterial({
            vertexShader: SOFT_BOKEH_VERT,
            fragmentShader: SOFT_BOKEH_FRAG,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
            uniforms: {
              uColor: { value: new THREE.Color('#38bdf8') },
              uAlpha: { value: 0.45 },
            },
          })
      ),
    [bokehOrbs]
  );
  useEffect(() => () => bokehMats.forEach((m) => m.dispose()), [bokehMats]);

  const waterMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: RIPPLE_WATER_VERT,
        fragmentShader: RIPPLE_WATER_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uBass: { value: 0 },
          uBeat: { value: 0 },
          uBg: { value: new THREE.Color('#040814') },
          uPrimary: { value: new THREE.Color('#3b82f6') },
          uAccent: { value: new THREE.Color('#f43f5e') },
          uHighlight: { value: new THREE.Color('#e0f2fe') },
        },
      }),
    []
  );
  useEffect(() => () => waterMat.dispose(), [waterMat]);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta);
    const s = liveRef.current;
    const t = s.time;

    waterMat.uniforms.uTime.value = t;
    waterMat.uniforms.uBass.value = s.bass;
    waterMat.uniforms.uBeat.value = s.beat;
    (waterMat.uniforms.uBg.value as THREE.Color).copy(s.bg);
    (waterMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (waterMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (waterMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);

    if (rainMatRef.current) {
      rainMatRef.current.color.copy(s.highlight).lerp(s.accent, 0.3);
    }

    if (rainRef.current) {
      const fallMul = s.reducedMotion ? 0.25 : 1 + s.energy * 0.45;
      for (let i = 0; i < rainCount; i++) {
        const r = rainMeta[i];
        r.y -= r.speed * fallMul * dt;
        r.x -= r.speed * 0.08 * fallMul * dt;
        if (r.y < -2.4) {
          r.y = 7.5;
          r.x = ((i * 1.618) % 1 - 0.5) * 18;
        }
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0, 0, -0.08);
        dummy.scale.set(0.008, r.len, 0.008);
        dummy.updateMatrix();
        rainRef.current.setMatrixAt(i, dummy.matrix);
      }
      rainRef.current.instanceMatrix.needsUpdate = true;
    }

    bokehMats.forEach((mat, i) => {
      const orb = bokehOrbs[i];
      const base = orb.slot === 0 ? s.primary : orb.slot === 1 ? s.accent : s.highlight;
      (mat.uniforms.uColor.value as THREE.Color).copy(base);
      mat.uniforms.uAlpha.value = 0.28 + 0.14 * Math.sin(t * 0.8 + orb.phase) + s.beat * 0.08;
    });
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.05, -5]}>
        <planeGeometry args={[36, 30]} />
        <primitive object={waterMat} attach="material" />
      </mesh>
      {bokehOrbs.map((orb, idx) => (
        <mesh key={idx} position={[orb.x, orb.y, orb.z]} material={bokehMats[idx]}>
          <planeGeometry args={[orb.size, orb.size]} />
        </mesh>
      ))}
      <instancedMesh ref={rainRef} args={[undefined, undefined, rainCount]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial
          ref={rainMatRef}
          transparent
          opacity={0.30}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
}

// ============================================================================
// WORLD 7: SAKURA LANTERNS (Warm Amber Sky Lanterns + Sculpted Petals + Moon Halo)
// ============================================================================
const LANTERN_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING
      vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    #else
      vNormal = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #endif
  }
`;

const LANTERN_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  varying vec3 vNormal;
  uniform float uTime;
  uniform float uBeat;
  uniform vec3 uPrimary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;

  void main() {
    // Authentic warm silk paper lantern: golden candle glow near bottom, warm amber/rose top, delicate ribs!
    float flame = smoothstep(0.95, 0.08, vUv.y);
    float ribs = 0.88 + 0.12 * sin(vUv.x * 37.7);
    float topRim = smoothstep(0.88, 0.99, vUv.y);
    vec3 warmGold = mix(uAccent, vec3(1.0, 0.72, 0.28), 0.65);
    vec3 deepAmber = mix(uPrimary, vec3(0.72, 0.24, 0.12), 0.55);
    vec3 col = mix(deepAmber, warmGold, flame) * ribs;
    col += uHighlight * pow(flame, 3.0) * (0.45 + uBeat * 0.25);
    col *= (1.0 - topRim * 0.55);
    gl_FragColor = vec4(col, 0.94);
  }
`;

const MOON_HALO_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec3 uHighlight;
  uniform vec3 uPrimary;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float d = length(p);
    if (d > 1.0) discard;
    float disc = smoothstep(0.38, 0.35, d);
    float crater = 0.92 + 0.08 * sin(p.x * 16.0 + p.y * 12.0) * cos(p.y * 22.0 - p.x * 10.0);
    float halo = exp(-max(0.0, d - 0.35) * 4.5) * 0.55;
    vec3 col = uHighlight * disc * crater + mix(uHighlight, uPrimary, 0.45) * halo;
    float a = clamp(disc + halo, 0.0, 1.0);
    gl_FragColor = vec4(col, a);
  }
`;

export function SakuraLanternsWorld({
  liveRef,
}: {
  liveRef: MutableRefObject<Genesis3DLiveState>;
}) {
  const lanternsRef = useRef<THREE.InstancedMesh>(null);
  const petalsRef = useRef<THREE.InstancedMesh>(null);
  const petalMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const lanternCount = 30;
  const petalCount = 170;

  // Custom curved tapered cherry-blossom petal geometry
  const petalGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.5);
    shape.bezierCurveTo(0.42, -0.22, 0.46, 0.32, 0.08, 0.52);
    shape.lineTo(0, 0.38);
    shape.lineTo(-0.08, 0.52);
    shape.bezierCurveTo(-0.46, 0.32, -0.42, -0.22, 0, -0.5);
    return new THREE.ShapeGeometry(shape, 8);
  }, []);
  useEffect(() => () => petalGeo.dispose(), [petalGeo]);

  const lanternMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: LANTERN_VERT,
        fragmentShader: LANTERN_FRAG,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uBeat: { value: 0 },
          uPrimary: { value: new THREE.Color('#f43f5e') },
          uAccent: { value: new THREE.Color('#f59e0b') },
          uHighlight: { value: new THREE.Color('#fef3c7') },
        },
      }),
    []
  );

  const moonMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SOFT_BOKEH_VERT,
        fragmentShader: MOON_HALO_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uHighlight: { value: new THREE.Color('#fef3c7') },
          uPrimary: { value: new THREE.Color('#f43f5e') },
        },
      }),
    []
  );

  useEffect(() => {
    return () => {
      lanternMat.dispose();
      moonMat.dispose();
    };
  }, [lanternMat, moonMat]);

  const lanternMeta = useMemo(() => {
    const rand = mulberry32(2029);
    return Array.from({ length: lanternCount }, () => ({
      x: (rand() - 0.5) * 14,
      y: -2.2 + rand() * 8.2,
      z: -9.5 + rand() * 7.8,
      rise: 0.24 + rand() * 0.38,
      sway: 0.32 + rand() * 0.58,
      scale: 0.18 + rand() * 0.22,
      phase: rand() * Math.PI * 2,
    }));
  }, []);

  const petalMeta = useMemo(() => {
    const rand = mulberry32(7104);
    return Array.from({ length: petalCount }, () => ({
      x: (rand() - 0.5) * 16,
      y: -2.0 + rand() * 9.0,
      z: -7.5 + rand() * 9.0,
      vx: 0.35 + rand() * 0.55,
      vy: 0.35 + rand() * 0.5,
      rotSpeed: (rand() - 0.5) * 2.4,
      scale: 0.12 + rand() * 0.13,
      phase: rand() * Math.PI * 2,
    }));
  }, []);

  const starGeo = useMemo(() => {
    const count = 260;
    const rand = mulberry32(1919);
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const slot = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 26;
      pos[i * 3 + 1] = 0.2 + rand() * 9;
      pos[i * 3 + 2] = -12 - rand() * 6;
      size[i] = 0.8 + rand() * 1.8;
      phase[i] = rand();
      slot[i] = 0.85;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    return g;
  }, []);
  useEffect(() => () => starGeo.dispose(), [starGeo]);
  const starMat = useGlowPointsMaterial(0.85);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta);
    const s = liveRef.current;
    const t = s.time;

    lanternMat.uniforms.uTime.value = t;
    lanternMat.uniforms.uBeat.value = s.beat;
    (lanternMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (lanternMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (lanternMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);

    (moonMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
    (moonMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);

    if (petalMatRef.current) {
      petalMatRef.current.color.copy(s.primary).lerp(s.highlight, 0.52);
      petalMatRef.current.emissive.copy(s.primary);
      petalMatRef.current.emissiveIntensity = 0.32 + s.mid * 0.25;
    }

    if (lanternsRef.current) {
      const mul = s.reducedMotion ? 0.2 : 1;
      for (let i = 0; i < lanternCount; i++) {
        const l = lanternMeta[i];
        l.y += l.rise * dt * mul;
        if (l.y > 6.2) l.y = -2.2;
        dummy.position.set(l.x + Math.sin(t * 0.55 + l.phase) * l.sway, l.y, l.z);
        dummy.rotation.set(
          Math.sin(t * 0.6 + l.phase) * 0.08,
          t * 0.25 + l.phase,
          Math.cos(t * 0.5 + l.phase) * 0.08
        );
        const pulse = 1 + Math.sin(t * 3.2 + l.phase) * 0.04 + s.beat * 0.04;
        dummy.scale.set(l.scale * pulse, l.scale * 1.45 * pulse, l.scale * pulse);
        dummy.updateMatrix();
        lanternsRef.current.setMatrixAt(i, dummy.matrix);
      }
      lanternsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (petalsRef.current) {
      const mul = s.reducedMotion ? 0.2 : 1 + s.energy * 0.38;
      for (let i = 0; i < petalCount; i++) {
        const p = petalMeta[i];
        p.x += (p.vx + Math.sin(t + p.phase) * 0.25) * dt * mul;
        p.y -= p.vy * dt * mul;
        if (p.y < -2.3) {
          p.y = 6.8;
          p.x = -8.5 + ((i * 2.31) % 14);
        }
        if (p.x > 8.8) p.x = -8.8;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(t * p.rotSpeed + p.phase, t * p.rotSpeed * 0.7, p.phase);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        petalsRef.current.setMatrixAt(i, dummy.matrix);
      }
      petalsRef.current.instanceMatrix.needsUpdate = true;
    }

    starMat.uniforms.uTime.value = t;
    starMat.uniforms.uBeat.value = s.beat;
    (starMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (starMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (starMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
  });

  return (
    <group>
      {/* Glowing Lunar Halo Billboard */}
      <mesh position={[1.4, 1.9, -11.5]} material={moonMat}>
        <planeGeometry args={[6.2, 6.2]} />
      </mesh>
      <instancedMesh ref={lanternsRef} args={[undefined, undefined, lanternCount]} material={lanternMat}>
        <cylinderGeometry args={[0.72, 0.56, 1.0, 14]} />
      </instancedMesh>
      <instancedMesh ref={petalsRef} args={[petalGeo, undefined, petalCount]}>
        <meshStandardMaterial
          ref={petalMatRef}
          color="#fda4af"
          emissive="#f43f5e"
          emissiveIntensity={0.35}
          roughness={0.4}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <SeamlessMirrorFloor liveRef={liveRef} y={-2.35} z={-4.5} size={28} ringStyle={0.35} />
      <points geometry={starGeo} material={starMat} />
    </group>
  );
}

// ============================================================================
// WORLD 8: LIQUID MERCURY (Sleek Glossy Dark Liquid-Chrome Sculptural Fluid)
// ============================================================================
const MERCURY_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uBass;
  uniform float uMid;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vDisp;

  float sWave(vec3 p, float t) {
    return 0.58 * sin(p.x * 1.9 + t * 0.9) * cos(p.y * 2.0 - t * 0.75) * sin(p.z * 1.8 + t * 0.65)
         + 0.28 * sin(p.x * 3.4 - t * 1.3 + p.y * 2.6) * cos(p.z * 3.1 + t * 1.0);
  }

  void main() {
    float amp = 0.20 + uBass * 0.22 + uMid * 0.12;
    float d = sWave(position, uTime) * amp;
    vec3 displaced = position + normal * d;

    float eps = 0.03;
    float dx = sWave(position + vec3(eps, 0.0, 0.0), uTime) * amp - d;
    float dy = sWave(position + vec3(0.0, eps, 0.0), uTime) * amp - d;
    float dz = sWave(position + vec3(0.0, 0.0, eps), uTime) * amp - d;
    vec3 perturbed = normalize(normal - vec3(dx, dy, dz) * 3.8);

    vDisp = d;
    vNormal = normalize(normalMatrix * perturbed);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const MERCURY_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying float vDisp;
  uniform vec3 uBg;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;
  uniform float uBeat;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    vec3 L1 = normalize(vec3(0.65, 0.78, 0.75));
    vec3 L2 = normalize(vec3(-0.78, -0.35, 0.62));

    float diff1 = max(0.0, dot(N, L1));
    float diff2 = max(0.0, dot(N, L2));
    float spec1 = pow(max(0.0001, dot(N, normalize(L1 + V))), 68.0);
    float spec2 = pow(max(0.0001, dot(N, normalize(L2 + V))), 34.0);
    float fresnel = pow(max(0.0001, 1.0 - max(0.0, dot(N, V))), 3.1);

    // Rich obsidian-chrome studio fluid: deep glossy dark center + blazing iridescent rim highlights!
    vec3 base = mix(uBg * 0.16, uSecondary * 0.34, smoothstep(-0.22, 0.25, vDisp));
    vec3 col = base
             + uPrimary * (diff1 * 0.38 + fresnel * 1.15)
             + uAccent * (diff2 * 0.32 + fresnel * 0.85 + spec2 * 0.85)
             + uHighlight * spec1 * (1.55 + uBeat * 0.75);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function LiquidMercuryWorld({
  liveRef,
}: {
  liveRef: MutableRefObject<Genesis3DLiveState>;
}) {
  const blobRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const ring2MatRef = useRef<THREE.MeshBasicMaterial>(null);
  const motesRef = useRef<THREE.Points>(null);

  const blobMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MERCURY_VERT,
        fragmentShader: MERCURY_FRAG,
        toneMapped: false,
        uniforms: {
          uTime: { value: 0 },
          uBass: { value: 0 },
          uMid: { value: 0 },
          uBeat: { value: 0 },
          uBg: { value: new THREE.Color('#06040f') },
          uPrimary: { value: new THREE.Color('#a855f7') },
          uSecondary: { value: new THREE.Color('#3b0764') },
          uAccent: { value: new THREE.Color('#38bdf8') },
          uHighlight: { value: new THREE.Color('#fef3c7') },
        },
      }),
    []
  );
  useEffect(() => () => blobMat.dispose(), [blobMat]);

  const motesGeo = useMemo(() => {
    const count = 260;
    const rand = mulberry32(6061);
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const slot = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = 2.6 + rand() * 4.2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = (rand() - 0.5) * 4.5;
      pos[i * 3 + 2] = Math.sin(a) * r;
      size[i] = 0.8 + rand() * 2.0;
      phase[i] = rand();
      slot[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
    return g;
  }, []);
  useEffect(() => () => motesGeo.dispose(), [motesGeo]);
  const motesMat = useGlowPointsMaterial(0.82);

  useFrame(() => {
    const s = liveRef.current;
    const t = s.time;

    blobMat.uniforms.uTime.value = t;
    blobMat.uniforms.uBass.value = s.bass;
    blobMat.uniforms.uMid.value = s.mid;
    blobMat.uniforms.uBeat.value = s.beat;
    (blobMat.uniforms.uBg.value as THREE.Color).copy(s.bg);
    (blobMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (blobMat.uniforms.uSecondary.value as THREE.Color).copy(s.secondary);
    (blobMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (blobMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);

    if (blobRef.current) {
      blobRef.current.rotation.y = t * 0.24;
      blobRef.current.rotation.x = Math.sin(t * 0.28) * 0.22;
      blobRef.current.scale.setScalar(1 + s.beat * 0.05);
    }
    if (ringRef.current) {
      ringRef.current.rotation.set(Math.PI * 0.42, t * 0.2, Math.sin(t * 0.3) * 0.25);
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.set(-Math.PI * 0.36, -t * 0.16, Math.cos(t * 0.25) * 0.22);
    }
    if (ringMatRef.current) ringMatRef.current.color.copy(s.accent).lerp(s.highlight, 0.35);
    if (ring2MatRef.current) ring2MatRef.current.color.copy(s.primary).lerp(s.highlight, 0.3);

    motesMat.uniforms.uTime.value = t;
    motesMat.uniforms.uBeat.value = s.beat;
    motesMat.uniforms.uShatter.value = s.cues.shatter;
    (motesMat.uniforms.uPrimary.value as THREE.Color).copy(s.primary);
    (motesMat.uniforms.uAccent.value as THREE.Color).copy(s.accent);
    (motesMat.uniforms.uHighlight.value as THREE.Color).copy(s.highlight);
    if (motesRef.current) motesRef.current.rotation.y = -t * 0.08;
  });

  return (
    <group position={[0, 0.15, -2.0]}>
      <mesh ref={blobRef} material={blobMat}>
        <icosahedronGeometry args={[1.62, 6]} />
      </mesh>
      <mesh ref={ringRef}>
        <torusGeometry args={[2.75, 0.018, 12, 110]} />
        <meshBasicMaterial
          ref={ringMatRef}
          transparent
          opacity={0.78}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <mesh ref={ring2Ref}>
        <torusGeometry args={[3.35, 0.014, 12, 110]} />
        <meshBasicMaterial
          ref={ring2MatRef}
          transparent
          opacity={0.62}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <points ref={motesRef} geometry={motesGeo} material={motesMat} />
    </group>
  );
}
