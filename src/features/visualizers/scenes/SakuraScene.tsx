import { useMemo } from 'react';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import type { ArtworkPalette, SakuraTimeMode } from '@/types/cleflyric';
import { resolveSakuraTimeMode } from '@/utils/sakuraMood';
import { deriveSongVibe } from '@/utils/songVibe';
import { SakuraEnvironment } from '../sakura/SakuraEnvironment';

export interface SakuraSceneProps {
  palette: ArtworkPalette;
  intensity: number;
  isPlaying: boolean;
  reducedMotion: boolean;
  lowPerformance: boolean;
  beatSync?: boolean;
  energy?: number;
  trackId?: string;
  particleDensity?: number;
  sakuraMode?: SakuraTimeMode;
}

/**
 * SakuraScene — Phase 1 real-time 3D GLB scene host.
 * Preserves Sonora's single R3F <Canvas> and delegates asset loading, materials,
 * lighting, and camera framing to modular subsystems under `../sakura/`.
 */
export default function SakuraScene({
  palette,
  intensity,
  isPlaying,
  reducedMotion,
  lowPerformance,
  beatSync = true,
  energy = 0.72,
  trackId,
  particleDensity = 1,
  sakuraMode,
}: SakuraSceneProps) {
  const track = useCleflyricStore((s) => s.playback.track);
  const timeOverride = useCleflyricStore((s) => s.sakuraTimeOverride);

  const resolvedMode = useMemo<SakuraTimeMode>(() => {
    if (sakuraMode === 'day' || sakuraMode === 'night') return sakuraMode;
    if (timeOverride === 'day' || timeOverride === 'night') return timeOverride;
    if (!track) return 'night';
    const vibe = deriveSongVibe(track, palette);
    return resolveSakuraTimeMode(track, vibe, palette, timeOverride);
  }, [sakuraMode, timeOverride, track, palette]);

  return (
    <SakuraEnvironment
      sakuraMode={resolvedMode}
      reducedMotion={reducedMotion}
      lowPerformance={lowPerformance}
      particleDensity={particleDensity}
      intensity={intensity}
      isPlaying={isPlaying}
      beatSync={beatSync}
      energyHint={energy}
      trackId={trackId ?? track?.id}
    />
  );
}
