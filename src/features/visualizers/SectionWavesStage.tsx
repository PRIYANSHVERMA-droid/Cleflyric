import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import { getLiveProgressMs } from '@/utils/playbackClock';
import { getSongBpm } from '@/utils/starBeat';

type Section = {
  start_ms: number;
  energy: number;
  speed: number;
  density: number;
  distortion: number;
  camera: 'orbit' | 'drift' | 'zoom';
};

type Plan = { bpm: number; palette: string[]; sections: Section[] };

const vertexShader = `
uniform float uPhase, uEnergy, uDistortion, uBeat, uDensity, uSize;
attribute float seed;
varying float vH;
varying float vShow;
void main() {
  vec3 p = position;
  float w = sin(p.x * 0.8 + uPhase) + cos(p.z * 0.9 + uPhase * 0.7);
  w += sin((p.x + p.z) * 2.5 + uPhase * 1.8) * uDistortion;
  p.y = w * (0.25 + uEnergy * 0.7) * (1.0 + uBeat * 0.25);
  vH = clamp(p.y * 0.4 + 0.5, 0.0, 1.0);
  vShow = step(seed, uDensity);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (1.0 + uBeat * 0.6) / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const fragmentShader = `
uniform vec3 uA, uB, uC;
varying float vH;
varying float vShow;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5 || vShow < 0.5) discard;
  vec3 c = vH < 0.5 ? mix(uA, uB, vH * 2.0) : mix(uB, uC, vH * 2.0 - 1.0);
  gl_FragColor = vec4(c, 1.0 - smoothstep(0.1, 0.5, d));
}`;

function makePlan(palette: { background: string; primary: string; secondary: string; accent: string }, energy: number, trackId: string | undefined, durationMs: number): Plan {
  const levels = [0.32, 0.48, 0.66, 0.82, 0.58, 0.34];
  return {
    bpm: getSongBpm(energy, trackId),
    palette: [palette.background, palette.primary, palette.secondary, palette.accent],
    sections: levels.map((level, i) => ({
      start_ms: Math.round((durationMs * i) / levels.length),
      energy: Math.min(0.95, level * (0.72 + energy * 0.38)),
      speed: 0.18 + level * 0.62,
      density: 0.28 + level * 0.58,
      distortion: 0.08 + level * 0.48,
      camera: (['drift', 'orbit', 'orbit', 'zoom', 'orbit', 'drift'] as const)[i],
    })),
  };
}

function WaveField({ plan, isPlaying, durationMs }: { plan: Plan; isPlaying: boolean; durationMs: number }) {
  const phase = useRef(0);
  const current = useRef({ energy: 0.3, speed: 0.2, density: 0.4, distortion: 0.1 });
  const uniforms = useMemo(() => ({
    uPhase: { value: 0 }, uEnergy: { value: 0.3 }, uDistortion: { value: 0.1 },
    uBeat: { value: 0 }, uDensity: { value: 0.4 }, uSize: { value: 34 },
    uA: { value: new THREE.Color(plan.palette[1]) },
    uB: { value: new THREE.Color(plan.palette[2]) },
    uC: { value: new THREE.Color(plan.palette[3]) },
  }), []);
  useEffect(() => {
    uniforms.uA.value.set(plan.palette[1]);
    uniforms.uB.value.set(plan.palette[2]);
    uniforms.uC.value.set(plan.palette[3]);
  }, [plan.palette, uniforms]);
  const geometry = useMemo(() => {
    const n = 150;
    const positions = new Float32Array(n * n * 3);
    const seeds = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) {
      positions[i * 3] = ((i % n) / n - 0.5) * 14;
      positions[i * 3 + 2] = (Math.floor(i / n) / n - 0.5) * 14;
      seeds[i] = ((i * 16807) % 2147483647) / 2147483647;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
    return g;
  }, []);

  useFrame(({ camera }, delta) => {
    const now = Math.min(durationMs, getLiveProgressMs());
    const section = [...plan.sections].reverse().find((item) => item.start_ms <= now) ?? plan.sections[0];
    const c = current.current;
    const k = 1 - Math.exp(-delta * 1.5);
    c.energy += (section.energy - c.energy) * k;
    c.speed += (section.speed - c.speed) * k;
    c.density += (section.density - c.density) * k;
    c.distortion += (section.distortion - c.distortion) * k;
    if (isPlaying) phase.current += delta * (0.4 + c.speed * 3);
    const beat = isPlaying ? Math.pow(1 - ((now / (60000 / plan.bpm)) % 1), 4) * c.energy : 0;
    uniforms.uPhase.value = phase.current;
    uniforms.uEnergy.value = c.energy;
    uniforms.uDensity.value = c.density;
    uniforms.uDistortion.value = c.distortion;
    uniforms.uBeat.value = beat;
    const t = phase.current * 0.08;
    const angle = section.camera === 'orbit' ? t : Math.sin(t) * 0.3;
    const radius = section.camera === 'zoom' ? 6 : 9;
    camera.position.lerp(new THREE.Vector3(Math.sin(angle) * radius, 3.5, Math.cos(angle) * radius), k);
    camera.lookAt(0, 0, 0);
  });

  return <points geometry={geometry} frustumCulled={false}>
    <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
  </points>;
}

export function SectionWavesStage() {
  const track = useCleflyricStore((s) => s.playback.track);
  const isPlaying = useCleflyricStore((s) => s.playback.isPlaying);
  const palette = useCleflyricStore((s) => s.palette);
  const energy = useCleflyricStore((s) => s.vibe.energy);
  const plan = useMemo(() => makePlan(palette, energy, track?.id, track?.durationMs || 180_000), [palette, energy, track?.id, track?.durationMs]);

  return <div className="absolute inset-0">
    <Canvas camera={{ position: [0, 3.5, 9], fov: 55 }} dpr={[1, 1.5]}>
      <color attach="background" args={[plan.palette[0]]} />
      <WaveField plan={plan} isPlaying={isPlaying} durationMs={track?.durationMs || 180_000} />
    </Canvas>
  </div>;
}
