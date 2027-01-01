import { Suspense, lazy, memo, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  DynamicR3FSceneTheme,
  DynamicStageTheme,
} from '@/components/visuals/DynamicThemeHost';
import {
  extractYouTubeVideoId,
  YouTubeVideoBackdrop,
} from '@/components/visuals/YouTubeVideoBackdrop';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import { VisualizerMode } from '@/types/cleflyric';
import { resolveHogwartsHouse } from '@/utils/hogwartsHouses';
import { resolveSakuraTimeMode, SAKURA_PROFILES } from '@/utils/sakuraMood';
import { overlayTransition } from '@/utils/motion';
import { getEffectiveCoreThemeOverride, isCoreTheme } from '@/utils/themeRegistry';
import UniverseScene from './scenes/UniverseScene';

const AmbientScene = lazy(() => import('./scenes/AmbientScene'));
const LyricsBackdropScene = lazy(() => import('./scenes/LyricsBackdropScene'));
const PartyScene = lazy(() => import('./scenes/PartyScene'));
const StarScene = lazy(() => import('./scenes/StarScene'));
const KineticFlowStage = lazy(() =>
  import('@/features/lyrics/KineticFlowStage').then((m) => ({ default: m.KineticFlowStage }))
);
const AiGenesisStage = lazy(() =>
  import('@/features/visualizers/ai/AiGenesisStage').then((m) => ({ default: m.AiGenesisStage }))
);
const SectionWavesStage = lazy(() =>
  import('./SectionWavesStage').then((m) => ({ default: m.SectionWavesStage }))
);

interface VisualEngineProps {
  modeOverride?: VisualizerMode;
  className?: string;
  isActive?: boolean;
}

const CAMERA_CONFIG = {
  position: [0, 0, 6.2] as [number, number, number],
  fov: 48,
  near: 0.1,
  far: 100,
};

function CameraModeReset({
  activeMode,
  preserveCamera,
}: {
  activeMode: VisualizerMode;
  preserveCamera: boolean;
}) {
  const { camera } = useThree();

  useEffect(() => {
    if (preserveCamera) return;
    camera.position.set(0, 0, 6.2);
    camera.lookAt(0, 0, 0);
    const persp = camera as THREE.PerspectiveCamera;
    if (persp.isPerspectiveCamera) {
      persp.fov = 48;
      persp.near = 0.1;
      persp.far = 100;
      persp.updateProjectionMatrix();
    }
  }, [activeMode, preserveCamera, camera]);

  return null;
}

function InvalidateOnActivation({ active }: { active: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (active) invalidate();
  }, [active, invalidate]);
  return null;
}

export const VisualEngine = memo(function VisualEngine({
  modeOverride,
  className = '',
  isActive = true,
}: VisualEngineProps) {
  const visualizer = useCleflyricStore((s) => s.visualizer);
  const installedThemes = useCleflyricStore((s) => s.installedThemes);
  const palette = useCleflyricStore((s) => s.palette);
  const vibe = useCleflyricStore((s) => s.vibe);
  const vibeEnergy = vibe.energy;
  const track = useCleflyricStore((s) => s.playback.track);
  const trackId = track?.id;
  const trackUrl = track?.externalUrl || track?.uri;
  const trackArtUrl = track?.albumArtUrl;
  const hogwartsHouseOverride = useCleflyricStore((s) => s.hogwartsHouseOverride);
  const hogwartsSortNonce = useCleflyricStore((s) => s.hogwartsSortNonce);
  const sakuraTimeOverride = useCleflyricStore((s) => s.sakuraTimeOverride);
  const hogwartsHouse = useMemo(
    () => resolveHogwartsHouse(track, hogwartsHouseOverride, hogwartsSortNonce),
    [track, hogwartsHouseOverride, hogwartsSortNonce]
  );
  const sakuraMode = useMemo(
    () => resolveSakuraTimeMode(track, vibe, palette, sakuraTimeOverride),
    [track, vibe, palette, sakuraTimeOverride]
  );
  const starFormationOverride = useCleflyricStore((s) => s.starFormationOverride);
  const particleDensity = useCleflyricStore((s) => s.particleDensity);
  const beatSync = useCleflyricStore((s) => s.beatSync);
  const performanceMode = useCleflyricStore((s) => s.settings.performanceMode);
  const metadataReactivity = useCleflyricStore((s) => s.settings.metadataReactivity);
  const animationIntensity = useCleflyricStore((s) => s.settings.animationIntensity);
  const reducedMotion = useCleflyricStore((s) => s.settings.reducedMotion);
  const isPlaying = useCleflyricStore((s) => s.playback.isPlaying);

  const [isVisible, setIsVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden'
  );

  useEffect(() => {
    const onVisChange = () => {
      setIsVisible(document.visibilityState !== 'hidden');
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  const activeMode = modeOverride ?? visualizer;
  const installedTheme = useMemo(
    () => installedThemes.find((t) => t.id === activeMode),
    [installedThemes, activeMode]
  );
  const coreOverride = useMemo(
    () =>
      isCoreTheme(activeMode)
        ? getEffectiveCoreThemeOverride(activeMode, installedThemes)
        : undefined,
    [activeMode, installedThemes]
  );
  const effectiveInstalledTheme = isCoreTheme(activeMode) ? coreOverride : installedTheme;
  const isUnknownMode = !isCoreTheme(activeMode) && !installedTheme;
  const effectiveMode = isUnknownMode ? 'universe' : activeMode;

  const renderActive = isActive && isVisible;
  const ambientVideoId = useMemo(
    () => (effectiveMode === 'ambient' ? extractYouTubeVideoId(trackUrl, trackArtUrl) : null),
    [effectiveMode, trackUrl, trackArtUrl]
  );
  const [ambientVideoReady, setAmbientVideoReady] = useState(false);

  const isCustomStageTheme =
    effectiveMode === 'kinetic-flow' ||
    effectiveMode === 'ai-genesis' ||
    effectiveMode === 'plasma-wave' ||
    installedTheme?.renderKind === 'stage';
  const preserveCamera =
    effectiveMode === 'party' ||
    Boolean(effectiveInstalledTheme?.customCamera);

  const lowPerformance = performanceMode !== 'high';

  const dpr: [number, number] = useMemo(() => {
    if (effectiveMode === 'universe' || effectiveMode === 'party') {
      if (performanceMode === 'low') return [0.65, 1];
      if (performanceMode === 'balanced') return [0.85, 1.25];
      return [1, 1.5];
    }
    if (performanceMode === 'low') return [0.65, 1];
    if (performanceMode === 'balanced') return [0.8, 1.1];
    return [1, 1.25];
  }, [effectiveMode, performanceMode]);

  const glConfig = useMemo(
    () => ({
      antialias: performanceMode === 'high',
      powerPreference:
        performanceMode === 'high' ? ('high-performance' as const) : ('low-power' as const),
      alpha: true,
      stencil: false,
      depth: true,
    }),
    [performanceMode]
  );

  const effectiveIntensity =
    (metadataReactivity === 'calm' ? animationIntensity * 0.6 : animationIntensity) *
    vibeEnergy;

  const sceneProps = useMemo(
    () => ({
      palette,
      intensity: effectiveIntensity,
      isPlaying,
      reducedMotion,
      lowPerformance,
      beatSync,
    }),
    [palette, effectiveIntensity, isPlaying, reducedMotion, lowPerformance, beatSync]
  );

  const backdropGradient = useMemo(() => {
    if (effectiveMode === 'constellation-wave') return '#050507';
    if (effectiveMode === 'glyph-motion') return '#000000';
    if (effectiveMode === 'lyric-cinema') {
      return `radial-gradient(circle at 50% 45%, ${palette.primary}3d 0%, #1a0308 55%, #040103 100%)`;
    }
    if (effectiveMode === 'spatial-type') {
      return `radial-gradient(circle at 46% 48%, ${palette.primary}2e 0%, #09060a 58%, #040306 100%)`;
    }
    if (effectiveMode === 'party') {
      return 'radial-gradient(circle at 20% 22%, rgba(236, 72, 153, 0.24) 0%, transparent 52%), radial-gradient(circle at 82% 72%, rgba(6, 182, 212, 0.22) 0%, transparent 54%), radial-gradient(circle at 50% 45%, rgba(139, 92, 246, 0.16) 0%, #030306 78%)';
    }
    if (effectiveMode === 'ambient') {
      return 'radial-gradient(circle at 22% 18%, rgba(253, 186, 116, 0.18) 0%, transparent 52%), radial-gradient(circle at 80% 78%, rgba(167, 139, 250, 0.18) 0%, transparent 54%), radial-gradient(circle at 50% 50%, rgba(244, 114, 182, 0.1) 0%, #030306 78%)';
    }
    if (effectiveMode === 'star') {
      return `radial-gradient(circle at 24% 22%, ${palette.primary}38 0%, transparent 56%), radial-gradient(circle at 78% 76%, ${palette.accent}30 0%, transparent 58%), radial-gradient(circle at 50% 50%, ${palette.secondary}26 0%, #05020a 84%)`;
    }
    if (effectiveMode === 'hogwarts') {
      return `radial-gradient(circle at 50% 25%, ${hogwartsHouse.bgTop} 0%, ${hogwartsHouse.bgMid} 58%, ${hogwartsHouse.bgBottom} 100%)`;
    }
    if (effectiveMode === 'sakura') {
      return SAKURA_PROFILES[sakuraMode].backdropGradient;
    }
    return `radial-gradient(circle at 22% 18%, ${palette.primary}2c 0%, transparent 52%), radial-gradient(circle at 80% 78%, ${palette.accent}24 0%, transparent 54%), radial-gradient(circle at 50% 50%, ${palette.secondary}16 0%, #030306 78%)`;
  }, [
    effectiveMode,
    hogwartsHouse.bgBottom,
    hogwartsHouse.bgMid,
    hogwartsHouse.bgTop,
    sakuraMode,
    palette.accent,
    palette.primary,
    palette.secondary,
  ]);

  return (
    <div className={`absolute inset-0 h-full w-full overflow-hidden bg-void ${className}`}>
      {isCustomStageTheme && (!isActive || !isVisible) ? (
        <div className="pointer-events-none absolute inset-0" style={{ background: backdropGradient }} />
      ) : isCustomStageTheme ? (
        <motion.div
          key={effectiveMode}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={overlayTransition}
          className="absolute inset-0 will-change-[opacity]"
        >
          <Suspense fallback={<div className="pointer-events-none absolute inset-0" style={{ background: backdropGradient }} />}>
            {effectiveMode === 'kinetic-flow' && !coreOverride ? (
              <KineticFlowStage />
            ) : effectiveMode === 'ai-genesis' && !coreOverride ? (
              <AiGenesisStage />
            ) : effectiveMode === 'plasma-wave' && !coreOverride ? (
              <SectionWavesStage />
            ) : effectiveInstalledTheme ? (
              <DynamicStageTheme
                key={`${effectiveInstalledTheme.id}@${effectiveInstalledTheme.version}`}
                themeRecord={effectiveInstalledTheme}
              />
            ) : null}
          </Suspense>
        </motion.div>
      ) : (
        <>
          {/* Dynamic deep atmospheric gradient */}
          <AnimatePresence initial={false}>
            <motion.div
              key={backdropGradient}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute inset-0"
              style={{ background: backdropGradient }}
            />
          </AnimatePresence>

          {effectiveMode === 'ambient' && renderActive && (
            <YouTubeVideoBackdrop
              videoId={ambientVideoId}
              isPlaying={isPlaying}
              appearance="ambient"
              onReadyChange={setAmbientVideoReady}
            />
          )}

          <Canvas
            dpr={dpr}
            frameloop={renderActive ? 'always' : 'never'}
            camera={CAMERA_CONFIG}
            gl={glConfig}
            className="visual-engine-canvas absolute inset-0 block h-full w-full border-0 p-0 m-0"
          >
            <InvalidateOnActivation active={renderActive} />
            <CameraModeReset activeMode={effectiveMode} preserveCamera={preserveCamera} />
            <Suspense fallback={null}>
              {effectiveMode === 'ambient' &&
                (coreOverride ? (
                  <DynamicR3FSceneTheme
                    key={`${coreOverride.id}@${coreOverride.version}`}
                    themeRecord={coreOverride}
                    sceneProps={{
                      ...sceneProps,
                      hasVideoBackdrop: Boolean(ambientVideoId && ambientVideoReady),
                    }}
                  />
                ) : (
                  <AmbientScene
                    {...sceneProps}
                    hasVideoBackdrop={Boolean(ambientVideoId && ambientVideoReady)}
                  />
                ))}
              {effectiveMode === 'party' &&
                (coreOverride ? (
                  <DynamicR3FSceneTheme
                    key={`${coreOverride.id}@${coreOverride.version}`}
                    themeRecord={coreOverride}
                    sceneProps={sceneProps}
                  />
                ) : (
                  <PartyScene {...sceneProps} />
                ))}
              {effectiveMode === 'lyrics' &&
                (coreOverride ? (
                  <DynamicR3FSceneTheme
                    key={`${coreOverride.id}@${coreOverride.version}`}
                    themeRecord={coreOverride}
                    sceneProps={sceneProps}
                  />
                ) : (
                  <LyricsBackdropScene {...sceneProps} />
                ))}
              {effectiveMode === 'star' &&
                (coreOverride ? (
                  <DynamicR3FSceneTheme
                    key={`${coreOverride.id}@${coreOverride.version}`}
                    themeRecord={coreOverride}
                    sceneProps={{
                      ...sceneProps,
                      energy: vibeEnergy,
                      trackId,
                      particleDensity,
                      starFormation: starFormationOverride,
                    }}
                  />
                ) : (
                  <StarScene
                    {...sceneProps}
                    energy={vibeEnergy}
                    trackId={trackId}
                    particleDensity={particleDensity}
                    starFormation={starFormationOverride}
                  />
                ))}
              {effectiveMode === 'universe' &&
                (coreOverride ? (
                  <DynamicR3FSceneTheme
                    key={`${coreOverride.id}@${coreOverride.version}`}
                    themeRecord={coreOverride}
                    sceneProps={sceneProps}
                  />
                ) : (
                  <UniverseScene {...sceneProps} />
                ))}
              {installedTheme && !isCoreTheme(activeMode) && installedTheme.renderKind === 'r3f-scene' && (
                <DynamicR3FSceneTheme
                  key={`${installedTheme.id}@${installedTheme.version}`}
                  themeRecord={installedTheme}
                  sceneProps={
                    effectiveMode === 'hogwarts'
                      ? {
                          ...sceneProps,
                          energy: vibeEnergy,
                          trackId,
                          particleDensity,
                          house: hogwartsHouse,
                        }
                      : effectiveMode === 'sakura'
                        ? {
                            ...sceneProps,
                            energy: vibeEnergy,
                            trackId,
                            particleDensity,
                            sakuraMode,
                          }
                        : {
                            ...sceneProps,
                            energy: vibeEnergy,
                            trackId,
                            particleDensity,
                          }
                  }
                />
              )}
            </Suspense>
          </Canvas>

          {/* Subtle vignette & organic film grain */}
          {effectiveMode !== 'star' && effectiveMode !== 'universe' && (
            <div className="pointer-events-none absolute inset-0 cinematic-vignette" />
          )}
          {effectiveMode !== 'universe' && (
            <div className="pointer-events-none absolute inset-0 film-grain" />
          )}
        </>
      )}
    </div>
  );
});
