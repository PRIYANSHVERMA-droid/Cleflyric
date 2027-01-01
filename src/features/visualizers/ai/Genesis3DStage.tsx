import {
  Component,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import * as THREE from 'three';
import type {
  Ai3dWorldId,
  AiActPalette,
  AiCameraFlightId,
  PerformanceMode,
} from '@/types/cleflyric';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import { audioEngine } from '@/utils/audioAnalyser';
import {
  CathedralSanctumWorld,
  CelestialOrreryWorld,
  CueShockwaveRing,
  CyberGridVaultWorld,
  GlassGalleryWorld,
  LiquidMercuryWorld,
  MonsoonMirrorWorld,
  ObsidianMonolithWorld,
  SakuraLanternsWorld,
  VolumetricBackdrop,
  type Genesis3DCuePulses,
  type Genesis3DLiveState,
} from './genesis3dWorlds';

class BloomErrorBoundary extends Component<
  { children: ReactNode; onFail: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(): void {
    this.props.onFail();
  }
  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

export interface Genesis3DStageProps {
  world: Ai3dWorldId;
  cameraFlight: AiCameraFlightId;
  palette: AiActPalette;
  bloomStrength: number;
  cameraSpeed: number;
  particleDensity: number;
  intensity: number;
  isPlaying: boolean;
  reducedMotion: boolean;
  performanceMode: PerformanceMode;
  albumDataUrl: string | null;
  cuePulsesRef: MutableRefObject<Genesis3DCuePulses>;
  pointerRef: MutableRefObject<{ x: number; y: number }>;
  onGlReady?: () => void;
}

interface DirectorRigProps {
  world: Ai3dWorldId;
  cameraFlight: AiCameraFlightId;
  palette: AiActPalette;
  bloomStrength: number;
  cameraSpeed: number;
  particleDensity: number;
  intensity: number;
  isPlaying: boolean;
  reducedMotion: boolean;
  allowBloom: boolean;
  albumDataUrl: string | null;
  cuePulsesRef: MutableRefObject<Genesis3DCuePulses>;
  pointerRef: MutableRefObject<{ x: number; y: number }>;
}

function DirectorSceneRig({
  world,
  cameraFlight,
  palette,
  bloomStrength,
  cameraSpeed,
  particleDensity,
  intensity,
  isPlaying,
  reducedMotion,
  allowBloom,
  albumDataUrl,
  cuePulsesRef,
  pointerRef,
}: DirectorRigProps) {
  const { camera, scene } = useThree();
  const [albumTexture, setAlbumTexture] = useState<THREE.Texture | null>(null);
  const [bloomFailed, setBloomFailed] = useState(false);

  const keyLightRef = useRef<THREE.PointLight>(null);
  const accentLightRef = useRef<THREE.PointLight>(null);
  const dirLightRef = useRef<THREE.DirectionalLight>(null);

  const targetColors = useMemo(
    () => ({
      bg: new THREE.Color(palette.bg || '#05040a'),
      primary: new THREE.Color(palette.primary || '#8b5cf6'),
      secondary: new THREE.Color(palette.secondary || '#1e1b4b'),
      accent: new THREE.Color(palette.accent || '#38bdf8'),
      highlight: new THREE.Color(palette.highlight || '#fef3c7'),
    }),
    [palette.accent, palette.bg, palette.highlight, palette.primary, palette.secondary]
  );

  const liveRef = useRef<Genesis3DLiveState>({
    time: 0,
    bass: 0.25,
    mid: 0.25,
    high: 0.25,
    energy: 0.35,
    beat: 0,
    downbeat: false,
    bands: new Uint8Array(64),
    intensity: 1,
    particleDensity: 1,
    cameraSpeed: 0.8,
    cues: {
      shockwave: 0,
      shatter: 0,
      cameraPunch: 0,
      bloomSurge: 0,
      goldenFlare: 0,
      glitch: 0,
      slowBreath: 0,
    },
    bg: new THREE.Color(palette.bg || '#05040a'),
    primary: new THREE.Color(palette.primary || '#8b5cf6'),
    secondary: new THREE.Color(palette.secondary || '#1e1b4b'),
    accent: new THREE.Color(palette.accent || '#38bdf8'),
    highlight: new THREE.Color(palette.highlight || '#fef3c7'),
    reducedMotion: false,
    isPlaying: true,
    pointerX: 0,
    pointerY: 0,
  });

  // Load album artwork data URL into Three.js texture cleanly
  useEffect(() => {
    if (!albumDataUrl) {
      setAlbumTexture(null);
      return;
    }
    let disposed = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (disposed) return;
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      setAlbumTexture((prev) => {
        prev?.dispose();
        return tex;
      });
    };
    img.onerror = () => {
      if (!disposed) setAlbumTexture(null);
    };
    img.src = albumDataUrl;
    return () => {
      disposed = true;
    };
  }, [albumDataUrl]);

  useEffect(() => {
    return () => {
      albumTexture?.dispose();
    };
  }, [albumTexture]);

  // Configure exponential atmospheric fog matching act background
  useEffect(() => {
    const fog = new THREE.FogExp2(palette.bg || '#05040a', 0.045);
    scene.fog = fog;
    return () => {
      scene.fog = null;
    };
  }, [palette.bg, scene]);

  const camTarget = useMemo(() => new THREE.Vector3(0, 0.1, -1.6), []);
  const desiredCam = useMemo(() => new THREE.Vector3(0, 0.35, 6.2), []);
  const whipOffsetRef = useRef({ x: 0, y: 0, z: 0 });

  useFrame((_, delta) => {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const s = liveRef.current;
    // Use this song's energy and id so the 3D beat matches its tempo
    const { vibe, playback } = useCleflyricStore.getState();
    const audio = audioEngine.sample(dt, vibe.energy, playback.track?.id, isPlaying);

    const cues = cuePulsesRef.current;
    const slowMul = 1 - cues.slowBreath * 0.65;
    const playMul = isPlaying ? 1 : 0.25;
    const motionMul = reducedMotion ? 0.18 : 1;
    s.time += dt * slowMul * playMul * motionMul;

    const smooth = 1 - Math.exp(-dt * 11);
    s.bass += (audio.bass - s.bass) * smooth;
    s.mid += (audio.mid - s.mid) * smooth;
    s.high += (audio.high - s.high) * smooth;
    s.energy += (audio.energy - s.energy) * (1 - Math.exp(-dt * 5));
    s.beat = audio.beatPulse;
    s.downbeat = audio.isBarDownbeat;
    s.bands = audio.bands;
    s.intensity = intensity;
    s.particleDensity = particleDensity;
    s.cameraSpeed = cameraSpeed;
    s.reducedMotion = reducedMotion;
    s.isPlaying = isPlaying;
    s.pointerX += (pointerRef.current.x - s.pointerX) * (1 - Math.exp(-dt * 6));
    s.pointerY += (pointerRef.current.y - s.pointerY) * (1 - Math.exp(-dt * 6));

    // Smoothly copy decaying lyric cue impulses
    s.cues = { ...cues };

    // Smooth palette color transitions across acts
    const colRate = 1 - Math.exp(-dt * 3.0);
    s.bg.lerp(targetColors.bg, colRate);
    s.primary.lerp(targetColors.primary, colRate);
    s.secondary.lerp(targetColors.secondary, colRate);
    s.accent.lerp(targetColors.accent, colRate);
    s.highlight.lerp(targetColors.highlight, colRate);

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(s.bg);
    }

    // Dynamic 3-point audio-reactive lighting rig
    if (keyLightRef.current) {
      keyLightRef.current.color.copy(s.primary);
      keyLightRef.current.intensity = 18 + s.bass * 24 + cues.bloomSurge * 18;
      keyLightRef.current.position.set(
        Math.cos(s.time * 0.45) * 4.8,
        2.4 + Math.sin(s.time * 0.3) * 0.8,
        2.6
      );
    }
    if (accentLightRef.current) {
      accentLightRef.current.color.copy(s.accent);
      accentLightRef.current.intensity = 14 + s.mid * 18 + cues.goldenFlare * 20;
      accentLightRef.current.position.set(
        -Math.cos(s.time * 0.38) * 5.2,
        -1.0 + Math.cos(s.time * 0.42) * 1.1,
        1.8
      );
    }
    if (dirLightRef.current) {
      dirLightRef.current.color.copy(s.highlight);
      dirLightRef.current.intensity = 1.15 + s.beat * 0.65 + cues.goldenFlare * 1.1;
    }

    // 6 Choreographed 3D Camera Flight Modes
    const ct = s.time * (0.45 + cameraSpeed * 0.55);
    const punch = cues.cameraPunch * 0.95 + s.beat * 0.14 * intensity;
    const px = s.pointerX * 0.55;
    const py = s.pointerY * 0.32;

    switch (cameraFlight) {
      case 'dolly-push':
        desiredCam.set(
          Math.sin(ct * 0.32) * 0.85 + px,
          0.35 + Math.cos(ct * 0.28) * 0.25 + py,
          6.8 - ((ct * 0.16) % 2.1) - punch
        );
        camTarget.set(0, 0.15, -1.6);
        break;
      case 'low-hero':
        desiredCam.set(
          Math.sin(ct * 0.35) * 1.35 + px,
          -1.05 + Math.sin(ct * 0.22) * 0.22 + py,
          5.9 - punch
        );
        camTarget.set(0, 0.65, -1.8);
        break;
      case 'fly-through':
        desiredCam.set(
          Math.sin(ct * 0.42) * 1.15 + px,
          0.2 + Math.cos(ct * 0.35) * 0.38 + py,
          5.5 + Math.sin(ct * 0.25) * 0.8 - punch
        );
        camTarget.set(Math.sin(ct * 0.3) * 0.6, 0.1, -6.5);
        break;
      case 'pendulum-sway':
        desiredCam.set(
          Math.sin(ct * 0.48) * 1.75 + px,
          0.32 + Math.sin(ct * 0.96) * 0.28 + py,
          6.15 - punch * 0.7
        );
        camTarget.set(0, 0.12, -1.6);
        break;
      case 'whip-cut':
        if (audio.isBarDownbeat && !reducedMotion) {
          whipOffsetRef.current.x = (Math.sin(s.time * 17.3) > 0 ? 1 : -1) * 1.85;
          whipOffsetRef.current.y = Math.cos(s.time * 11.7) * 0.65;
        }
        whipOffsetRef.current.x *= Math.exp(-dt * 2.8);
        whipOffsetRef.current.y *= Math.exp(-dt * 2.8);
        desiredCam.set(
          Math.sin(ct * 0.5) * 1.2 + whipOffsetRef.current.x + px,
          0.25 + whipOffsetRef.current.y + py,
          5.8 - punch * 1.15
        );
        camTarget.set(0, 0.15, -1.6);
        break;
      case 'orbit-cinema':
      default:
        desiredCam.set(
          Math.sin(ct * 0.38) * 2.2 + px,
          0.42 + Math.cos(ct * 0.26) * 0.42 + py,
          Math.cos(ct * 0.38) * 1.4 + 5.1 - punch
        );
        camTarget.set(0, 0.12, -1.6);
        break;
    }

    // Subtle glitch camera jolt on intense lyric cues
    if (cues.glitch > 0.05 && !reducedMotion) {
      desiredCam.x += Math.sin(s.time * 95) * cues.glitch * 0.22;
      desiredCam.y += Math.cos(s.time * 82) * cues.glitch * 0.14;
    }

    camera.position.lerp(desiredCam, 1 - Math.exp(-dt * 4.5));
    camera.lookAt(camTarget);

    // Lens kick on every beat
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 48 - (reducedMotion || !isPlaying ? 0 : s.beat * 3.5 * Math.min(1.5, intensity));
      camera.updateProjectionMatrix();
    }
  });

  const effectiveBloom = Math.max(0.35, Math.min(1.65, bloomStrength));

  return (
    <>
      <VolumetricBackdrop liveRef={liveRef} />
      <ambientLight intensity={0.45} />
      <pointLight ref={keyLightRef} position={[4, 2.5, 3]} intensity={24} distance={24} decay={2} />
      <pointLight ref={accentLightRef} position={[-4, -1, 2]} intensity={18} distance={24} decay={2} />
      <directionalLight ref={dirLightRef} position={[0, 6, 4]} intensity={1.3} />

      {world === 'obsidian-monolith' && <ObsidianMonolithWorld liveRef={liveRef} />}
      {world === 'glass-gallery' && (
        <GlassGalleryWorld liveRef={liveRef} albumTexture={albumTexture} />
      )}
      {world === 'celestial-orrery' && <CelestialOrreryWorld liveRef={liveRef} />}
      {world === 'cyber-grid-vault' && <CyberGridVaultWorld liveRef={liveRef} />}
      {world === 'cathedral-sanctum' && <CathedralSanctumWorld liveRef={liveRef} />}
      {world === 'monsoon-mirror' && <MonsoonMirrorWorld liveRef={liveRef} />}
      {world === 'sakura-lanterns' && <SakuraLanternsWorld liveRef={liveRef} />}
      {world === 'liquid-mercury' && <LiquidMercuryWorld liveRef={liveRef} />}

      <CueShockwaveRing liveRef={liveRef} />

      {allowBloom && !bloomFailed && (
        <BloomErrorBoundary onFail={() => setBloomFailed(true)}>
          <EffectComposer
            multisampling={0}
            stencilBuffer={false}
            frameBufferType={THREE.UnsignedByteType}
          >
            <Bloom
              mipmapBlur
              luminanceThreshold={0.28}
              intensity={effectiveBloom}
              radius={0.72}
            />
          </EffectComposer>
        </BloomErrorBoundary>
      )}
    </>
  );
}

export const Genesis3DStage = memo(function Genesis3DStage(props: Genesis3DStageProps) {
  const dpr: [number, number] =
    props.performanceMode === 'low'
      ? [0.7, 1]
      : props.performanceMode === 'balanced'
        ? [0.9, 1.25]
        : [1, 1.5];

  const allowBloom = props.performanceMode !== 'low';

  return (
    <Canvas
      dpr={dpr}
      camera={{ position: [0, 0.35, 6.2], fov: 48, near: 0.1, far: 90 }}
      gl={{
        antialias: props.performanceMode === 'high',
        powerPreference: props.performanceMode === 'high' ? 'high-performance' : 'default',
        alpha: false,
        stencil: false,
        depth: true,
      }}
      onCreated={() => props.onGlReady?.()}
      className="absolute inset-0 block h-full w-full"
    >
      <DirectorSceneRig
        world={props.world}
        cameraFlight={props.cameraFlight}
        palette={props.palette}
        bloomStrength={props.bloomStrength}
        cameraSpeed={props.cameraSpeed}
        particleDensity={props.particleDensity}
        intensity={props.intensity}
        isPlaying={props.isPlaying}
        reducedMotion={props.reducedMotion}
        allowBloom={allowBloom}
        albumDataUrl={props.albumDataUrl}
        cuePulsesRef={props.cuePulsesRef}
        pointerRef={props.pointerRef}
      />
    </Canvas>
  );
});
