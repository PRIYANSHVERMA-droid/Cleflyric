import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Settings2,
  Sparkles,
  Unlock,
  Wand2,
  X,
} from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { toast } from '@/components/liquid-glass/glass-toast';
import { SIDEBAR_GUTTER, useSidebarMetrics } from '@/hooks/useSidebarMetrics';
import { useSyncedLyricIndex } from '@/hooks/useSyncedLyricIndex';
import { getElectronAPI } from '@/services/electronBridge';
import { selectShouldHideFullscreenHud, useCleflyricStore } from '@/store/useCleflyricStore';
import type {
  AiCueEffectId,
  AiFilmAct,
  AiKeyStatusMap,
  AiKineticEngineId,
  AiLyricCue,
  AiProviderId,
  AiSongVisualizerBundle,
  AiTypographySpec,
} from '@/types/cleflyric';
import { audioEngine } from '@/utils/audioAnalyser';
import {
  EDGE_BEAM_GRADIENT,
  HOLLOW_RING_MASK,
  resolveEdgeColors,
  resolveEdgeLightParams,
} from '@/utils/edgeLight';
import { getLiveProgressMs } from '@/utils/playbackClock';
import { getSongBpm } from '@/utils/starBeat';
import { AI_PROVIDER_LIST, AI_PROVIDERS } from './aiProviders';
import { GenesisFallbackRenderer } from './fallbackCanvas';
import { Genesis3DStage } from './Genesis3DStage';
import type { Genesis3DCuePulses } from './genesis3dWorlds';
import { GenesisKineticStage } from './GenesisKineticStage';
import { AiShaderStage } from './AiShaderStage';

const EMPTY_KEY_STATUS: AiKeyStatusMap = {
  google: { configured: false, masked: '' },
  openai: { configured: false, masked: '' },
  anthropic: { configured: false, masked: '' },
};

const QUICK_REMIX_CHIPS = [
  'Volcanic obsidian monolith + particle forge',
  'Floating 3D album glass + Z-tunnel lyrics',
  'Monsoon mirror lake + constellation lyrics',
  'Cyberpunk neon grid vault + whip-cut camera',
  'Solar eclipse astrolabe orrery + stars',
  'Sakura sky lanterns + romantic spatial artboard',
];

const KINETIC_ENGINE_OPTIONS: ReadonlyArray<{ id: AiKineticEngineId | 'auto'; label: string }> = [
  { id: 'auto', label: 'AI Auto' },
  { id: 'z-tunnel', label: 'Z-Tunnel' },
  { id: 'spatial-board', label: 'Spatial' },
  { id: 'particle-forge', label: 'Forge' },
  { id: 'constellation-chart', label: 'Star Chart' },
  { id: 'editorial-collage', label: 'Editorial' },
];

type StageStatus =
  | 'idle'
  | 'needs-key'
  | 'waiting-debounce'
  | 'generating'
  | 'ready'
  | 'error';

function findActForSeconds(acts: AiFilmAct[], sec: number): { act: AiFilmAct; index: number } {
  for (let i = 0; i < acts.length; i++) {
    const a = acts[i];
    if (sec >= a.startSec && (sec < a.endSec || i === acts.length - 1)) {
      return { act: a, index: i };
    }
  }
  return { act: acts[acts.length - 1], index: acts.length - 1 };
}

function findActiveEmphasisWords(cues: AiLyricCue[], sec: number): string[] {
  const words: string[] = [];
  for (const cue of cues) {
    if (Math.abs(sec - cue.timeSec) <= 4.5) {
      words.push(...cue.emphasisWords);
    }
  }
  return words;
}

export const AiGenesisStage = memo(function AiGenesisStage() {
  const api = getElectronAPI();
  const track = useCleflyricStore((s) => s.playback.track);
  const isPlaying = useCleflyricStore((s) => s.playback.isPlaying);
  const palette = useCleflyricStore((s) => s.palette);
  const vibe = useCleflyricStore((s) => s.vibe);
  const settings = useCleflyricStore((s) => s.settings);
  const updateSettings = useCleflyricStore((s) => s.updateSettings);
  const setRoute = useCleflyricStore((s) => s.setRoute);
  const route = useCleflyricStore((s) => s.route);
  const hideHud = useCleflyricStore(selectShouldHideFullscreenHud);
  const sidebarCollapsed = useCleflyricStore((s) => s.sidebarCollapsed);
  const miniPlayer = useCleflyricStore((s) => s.miniPlayer);
  const searchOpen = useCleflyricStore((s) => s.searchOpen);
  const queueOpen = useCleflyricStore((s) => s.queueOpen);
  const isFullScreen = useCleflyricStore((s) => s.windowState.isFullScreen);
  const isMaximized = useCleflyricStore((s) => s.windowState.isMaximized);
  const activeQueueTrackIds = useCleflyricStore((s) => s.activeQueueTrackIds);
  const knownTracks = useCleflyricStore((s) => s.knownTracks);
  const { isMd, sidebarWidth } = useSidebarMetrics(sidebarCollapsed);

  const { lyrics, activeIndex } = useSyncedLyricIndex();

  const [keyStatus, setKeyStatus] = useState<AiKeyStatusMap>(EMPTY_KEY_STATUS);
  const [keysLoaded, setKeysLoaded] = useState(false);
  const [bundle, setBundle] = useState<AiSongVisualizerBundle | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [status, setStatus] = useState<StageStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeActIndex, setActiveActIndex] = useState(0);
  const [pinnedActIndex, setPinnedActIndex] = useState<number | null>(null);
  const [kineticOverride, setKineticOverride] = useState<AiKineticEngineId | 'auto'>('auto');
  const [chapterBanner, setChapterBanner] = useState<{ title: string; quote: string } | null>(null);
  const [activeEmphasisWords, setActiveEmphasisWords] = useState<string[]>([]);
  const [albumDataUrl, setAlbumDataUrl] = useState<string | null>(null);
  const [realVisualMode, setRealVisualMode] = useState(true);
  const [actImages, setActImages] = useState<Record<string, string>>({});
  const [actShaders, setActShaders] = useState<Record<string, string>>({});
  const [generatingActId, setGeneratingActId] = useState<string | null>(null);
  const [sceneImageError, setSceneImageError] = useState<string | null>(null);
  const realVisualElRef = useRef<HTMLDivElement | null>(null);
  const failedActIdsRef = useRef<Set<string>>(new Set());
  const imageQuotaExhaustedRef = useRef(false);

  // Interactive HUD state
  const [setupDismissed, setSetupDismissed] = useState(false);
  const [setupForceOpen, setSetupForceOpen] = useState(false);
  const [setupProvider, setSetupProvider] = useState<AiProviderId>(settings.aiProvider || 'google');
  const [setupKeyInput, setSetupKeyInput] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [remixOpen, setRemixOpen] = useState(false);
  const [remixPrompt, setRemixPrompt] = useState('');

  const fallbackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackRendererRef = useRef<GenesisFallbackRenderer | null>(null);
  const edgeOverlayRef = useRef<HTMLDivElement | null>(null);
  const prewarmedTrackIdsRef = useRef<Set<string>>(new Set());
  const triggeredCueIndicesRef = useRef<Set<number>>(new Set());
  const lastProgressSecRef = useRef<number>(0);

  const cuePulsesRef = useRef<Genesis3DCuePulses>({
    shockwave: 0,
    shatter: 0,
    cameraPunch: 0,
    bloomSurge: 0,
    goldenFlare: 0,
    glitch: 0,
    slowBreath: 0,
  });
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const lyricsRef = useRef(lyrics);
  lyricsRef.current = lyrics;
  const paletteRef = useRef(palette);
  paletteRef.current = palette;
  const vibeRef = useRef(vibe);
  vibeRef.current = vibe;
  const bundleRef = useRef<AiSongVisualizerBundle | null>(null);
  bundleRef.current = bundle;
  const pinnedActRef = useRef<number | null>(null);
  pinnedActRef.current = pinnedActIndex;
  const activeActIndexRef = useRef(0);
  activeActIndexRef.current = activeActIndex;

  const activeProvider: AiProviderId = settings.aiProvider || 'google';
  const activeKeyConfigured = keyStatus[activeProvider]?.configured ?? false;

  const contentLeftOffset = !miniPlayer && !hideHud && isMd ? sidebarWidth + SIDEBAR_GUTTER : 0;
  const showDirectorHud = route === 'now-playing' && !miniPlayer && !searchOpen && !queueOpen;

  // Perimeter Edge Light settings (matching KineticFlowStage)
  const cornerRadius = isFullScreen || isMaximized ? 0 : 8;
  const ambientVisibility = settings.ambientLineVisibility ?? 'fullscreen';
  const edgeActive =
    (route === 'now-playing' || route === 'lyrics') &&
    (ambientVisibility === 'always' || (ambientVisibility === 'fullscreen' && isFullScreen));
  const edgeParams = resolveEdgeLightParams({
    style: settings.ambientLineStyle ?? 'hybrid',
    thickness: settings.ambientLineThickness ?? 3,
    intensity: settings.ambientLineIntensity ?? 1.0,
    glow: settings.ambientLineGlow ?? 0.8,
    performanceMode: settings.performanceMode,
  });

  // Load album art as clean data URL for the 3D Glass Gallery Monolith
  useEffect(() => {
    const artUrl = track?.albumArtUrl || '';
    if (!artUrl) {
      setAlbumDataUrl(null);
      return;
    }
    if (artUrl.startsWith('data:')) {
      setAlbumDataUrl(artUrl);
      return;
    }
    if (!api?.system?.fetchImageDataUrl) {
      setAlbumDataUrl(artUrl);
      return;
    }
    let cancelled = false;
    void api.system
      .fetchImageDataUrl(artUrl)
      .then((res) => {
        if (!cancelled && res.ok && res.dataUrl) {
          setAlbumDataUrl(res.dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setAlbumDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [api, track?.albumArtUrl]);

  // Subtle pointer parallax for 3D camera
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerRef.current.x = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerRef.current.y = -(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  // Load saved API key statuses
  const refreshKeyStatus = useCallback(async () => {
    if (!api?.ai) {
      setKeysLoaded(true);
      return;
    }
    try {
      const next = await api.ai.getKeyStatus();
      setKeyStatus(next);
    } catch {
      setKeyStatus(EMPTY_KEY_STATUS);
    } finally {
      setKeysLoaded(true);
    }
  }, [api]);

  useEffect(() => {
    void refreshKeyStatus();
  }, [refreshKeyStatus, activeProvider]);

  useEffect(() => {
    setSetupProvider(activeProvider);
  }, [activeProvider]);

  // Fire a 3D optical cue impulse
  const triggerCueVisualEffect = useCallback((effect: AiCueEffectId) => {
    const c = cuePulsesRef.current;
    switch (effect) {
      case 'shockwave':
        c.shockwave = 0.02;
        c.cameraPunch = 0.9;
        break;
      case 'shatter-burst':
        c.shatter = 1.0;
        c.shockwave = 0.02;
        c.bloomSurge = 1.0;
        break;
      case 'camera-punch':
        c.cameraPunch = 1.0;
        c.bloomSurge = 0.65;
        break;
      case 'golden-flare':
        c.goldenFlare = 1.0;
        c.bloomSurge = 0.8;
        break;
      case 'chroma-glitch':
        c.glitch = 1.0;
        c.cameraPunch = 0.7;
        break;
      case 'slow-breath':
        c.slowBreath = 1.0;
        break;
      case 'bloom-surge':
      default:
        c.bloomSurge = 1.0;
        break;
    }
  }, []);

  // Generate or regenerate the V5 3D + Kinetic bundle for the active track
  const triggerGenerate = useCallback(
    async (opts?: { forceRegenerate?: boolean; customPrompt?: string }) => {
      if (!api?.ai || !track) return;
      setStatus('generating');
      setErrorMessage(null);

      try {
        const curPalette = paletteRef.current;
        const curVibe = vibeRef.current;
        const curLyrics = lyricsRef.current;
        const bpm = getSongBpm(curVibe.energy, track.id);

        const result = await api.ai.generateVisualizer({
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          durationMs: track.durationMs,
          albumArtUrl: track.albumArtUrl,
          palette: {
            primary: curPalette.primary,
            secondary: curPalette.secondary,
            accent: curPalette.accent,
            background: curPalette.background,
            glow: curPalette.glow,
          },
          bpm,
          energy: curVibe.energy,
          vibeLabel: curVibe.vibeLabel,
          lyricsSample: curLyrics?.lines?.map((l) => ({ timeMs: l.timeMs, text: l.text })),
          forceRegenerate: opts?.forceRegenerate,
          customPrompt: opts?.customPrompt,
        });

        const latestTrack = useCleflyricStore.getState().playback.track;
        if (!latestTrack || latestTrack.id !== track.id) return;

        if (!result.ok || !result.bundle) {
          if (result.errorCode === 'no-key') {
            setStatus('needs-key');
            setErrorMessage(null);
          } else {
            setStatus('error');
            setErrorMessage(result.error || 'Could not generate AI visualizer for this track.');
          }
          return;
        }

        triggeredCueIndicesRef.current.clear();
        setPinnedActIndex(null);
        setKineticOverride('auto');
        setFromCache(Boolean(result.fromCache));
        setBundle(result.bundle);
        const curSec = getLiveProgressMs() / 1000;
        const matched = findActForSeconds(result.bundle.acts, curSec);
        setActiveActIndex(matched.index);
        setActiveEmphasisWords(findActiveEmphasisWords(result.bundle.lyricCues, curSec));
        setStatus('ready');
        triggerCueVisualEffect('bloom-surge');

        if (!result.fromCache) {
          toast.success(
            `Genesis AI directed "${result.bundle.conceptTitle}" (${result.bundle.acts.length} 3D acts)`,
            {
              description: `${AI_PROVIDERS[result.bundle.provider].shortName} (${result.bundle.model})`,
            }
          );
        }
      } catch (err) {
        setStatus('error');
        setErrorMessage(err instanceof Error ? err.message : 'Unexpected AI generation error.');
      }
    },
    [api, track, triggerCueVisualEffect]
  );

  // Resolve cached visualizer or trigger fresh V5 generation on track change
  useEffect(() => {
    if (!keysLoaded) return;
    if (!track) {
      setBundle(null);
      setFromCache(false);
      setErrorMessage(null);
      setPinnedActIndex(null);
      setStatus(activeKeyConfigured ? 'idle' : 'needs-key');
      return;
    }

    let cancelled = false;
    let debounceTimer: number | null = null;

    const resolveTrack = async () => {
      setErrorMessage(null);
      setPinnedActIndex(null);
      setKineticOverride('auto');
      triggeredCueIndicesRef.current.clear();

      const cached = api?.ai ? await api.ai.getCachedVisualizer(track.id) : null;
      if (cancelled) return;

      if (cached) {
        setFromCache(true);
        setBundle(cached);
        const curSec = getLiveProgressMs() / 1000;
        setActiveActIndex(findActForSeconds(cached.acts, curSec).index);
        setActiveEmphasisWords(findActiveEmphasisWords(cached.lyricCues, curSec));
        setStatus('ready');
        return;
      }

      setBundle(null);
      setFromCache(false);

      if (!activeKeyConfigured) {
        setStatus('needs-key');
        return;
      }

      setStatus('waiting-debounce');
      debounceTimer = window.setTimeout(() => {
        if (!cancelled) {
          void triggerGenerate();
        }
      }, 2200);
    };

    void resolveTrack();
    return () => {
      cancelled = true;
      if (debounceTimer) window.clearTimeout(debounceTimer);
    };
  }, [activeKeyConfigured, activeProvider, api, keysLoaded, track, triggerGenerate]);

  // Real-time 60fps Sync Loop: Act transitions, Lyric Cues, Cue decay, Fallback Canvas & Perimeter Edge Light
  useEffect(() => {
    if (!fallbackRendererRef.current) fallbackRendererRef.current = new GenesisFallbackRenderer();

    let rafId = 0;
    let lastNow = performance.now();
    let elapsed = 0;
    let edgeAngle = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (document.visibilityState === 'hidden') return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      if (isPlaying) elapsed += dt;
      else elapsed += dt * 0.25;

      const state = useCleflyricStore.getState();
      const curTrack = state.playback.track;
      const audio = audioEngine.sample(dt, state.vibe.energy, curTrack?.id, state.playback.isPlaying);
      const progressMs = getLiveProgressMs();
      const progressSec = progressMs / 1000;

      if (progressSec + 2.5 < lastProgressSecRef.current) {
        triggeredCueIndicesRef.current.clear();
      }
      lastProgressSecRef.current = progressSec;

      const activeBundle = bundleRef.current;
      let currentAct: AiFilmAct | null = null;

      if (activeBundle && activeBundle.acts.length > 0) {
        if (pinnedActRef.current !== null) {
          const idx = Math.min(activeBundle.acts.length - 1, Math.max(0, pinnedActRef.current));
          currentAct = activeBundle.acts[idx];
        } else {
          const matched = findActForSeconds(activeBundle.acts, progressSec);
          currentAct = matched.act;
          if (matched.index !== activeActIndexRef.current) {
            activeActIndexRef.current = matched.index;
            setActiveActIndex(matched.index);
          }

          for (let i = 0; i < activeBundle.lyricCues.length; i++) {
            const cue = activeBundle.lyricCues[i];
            if (
              !triggeredCueIndicesRef.current.has(i) &&
              progressSec >= cue.timeSec &&
              progressSec <= cue.timeSec + 2.2
            ) {
              triggeredCueIndicesRef.current.add(i);
              triggerCueVisualEffect(cue.effect);
              setActiveEmphasisWords(cue.emphasisWords);
            }
          }
        }
      }

      // Advance decaying 3D cue impulses
      const pulses = cuePulsesRef.current;
      if (pulses.shockwave > 0) {
        pulses.shockwave += dt * 0.9;
        if (pulses.shockwave >= 1) pulses.shockwave = 0;
      }
      pulses.shatter = Math.max(0, pulses.shatter - dt * 1.15);
      pulses.cameraPunch = Math.max(0, pulses.cameraPunch - dt * 2.2);
      pulses.bloomSurge = Math.max(0, pulses.bloomSurge - dt * 0.95);
      pulses.goldenFlare = Math.max(0, pulses.goldenFlare - dt * 0.85);
      pulses.glitch = Math.max(0, pulses.glitch - dt * 3.0);
      pulses.slowBreath = Math.max(0, pulses.slowBreath - dt * 0.55);

      // Beat-flowing perimeter edge light (same kinetic glow as Kinetic Flow)
      const edgeEl = edgeOverlayRef.current;
      if (edgeEl && edgeActive) {
        const flowSpeed = state.settings.ambientLineFlowSpeed ?? 1.0;
        if (state.settings.ambientLineFlow ?? true) {
          edgeAngle = (edgeAngle + dt * (28 + audio.energy * 36) * flowSpeed) % 360;
        }
        const resolved = resolveEdgeColors({
          colorMode: state.settings.ambientLineColorMode ?? 'song',
          palette: currentAct
            ? { primary: currentAct.palette.primary, accent: currentAct.palette.accent }
            : state.palette,
          themePreset: state.settings.themePreset,
        });
        edgeEl.style.setProperty('--edge-angle', `${edgeAngle.toFixed(1)}deg`);
        edgeEl.style.setProperty(
          '--edge-c1',
          `rgb(${resolved.primary[0]}, ${resolved.primary[1]}, ${resolved.primary[2]})`
        );
        edgeEl.style.setProperty(
          '--edge-c2',
          `rgb(${resolved.accent[0]}, ${resolved.accent[1]}, ${resolved.accent[2]})`
        );
        const beatBoost = (state.settings.ambientLineBeatSync ?? true) ? audio.beatPulse * 0.25 : 0;
        edgeEl.style.opacity = Math.min(1, 0.72 + beatBoost).toFixed(3);
      }

      // Beat-synced living Ken Burns motion for real Google AI Studio artwork (zero React re-renders)
      const rvEl = realVisualElRef.current;
      if (rvEl) {
        const driftX = Math.sin(elapsed * 0.14) * 1.4 - pointerRef.current.x * 1.1;
        const driftY = Math.cos(elapsed * 0.11) * 1.0 + pointerRef.current.y * 0.7;
        const beatScale = 1.06 + (state.settings.reducedMotion ? 0 : audio.beatPulse * 0.028 + audio.bass * 0.018 + pulses.cameraPunch * 0.035);
        rvEl.style.transform = `translate3d(${driftX.toFixed(2)}%, ${driftY.toFixed(2)}%, 0) scale(${beatScale.toFixed(4)})`;
      }

      // Render instant procedural fallback canvas ONLY when no V5 bundle is ready yet
      const fbCanvas = fallbackCanvasRef.current;
      if (!currentAct && fbCanvas && fallbackRendererRef.current) {
        const dpr = Math.min(1.25, window.devicePixelRatio || 1);
        const cw = Math.max(1, Math.round(window.innerWidth * dpr));
        const ch = Math.max(1, Math.round(window.innerHeight * dpr));
        if (fbCanvas.width !== cw || fbCanvas.height !== ch) {
          fbCanvas.width = cw;
          fbCanvas.height = ch;
        }
        const ctx = fbCanvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          fallbackRendererRef.current.render(
            ctx,
            window.innerWidth,
            window.innerHeight,
            elapsed,
            dt,
            state.palette,
            audio,
            status === 'generating',
            state.settings.reducedMotion ? 0.35 : state.settings.animationIntensity
          );
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [edgeActive, isPlaying, status, triggerCueVisualEffect]);

  // Reset generated real-AI act visuals when the track changes
  useEffect(() => {
    setActImages({});
    setActShaders({});
    setGeneratingActId(null);
    setSceneImageError(null);
    failedActIdsRef.current.clear();
  }, [track?.id]);

  // Brief chapter title flash when switching between acts
  const displayedActIndex = pinnedActIndex !== null ? pinnedActIndex : activeActIndex;
  const activeAct = bundle?.acts[displayedActIndex] ?? bundle?.acts[0] ?? null;
  const activeActImage = activeAct ? actImages[activeAct.id] ?? null : null;
  const activeActShader = activeAct ? actShaders[activeAct.id] ?? null : null;
  const googleConfigured = keyStatus.google?.configured ?? false;

  // Free-tier fallback: generate a live bespoke WebGL1 GLSL shader with Google AI Studio
  const requestActShader = useCallback(
    async (act: AiFilmAct, forceRegenerate = false) => {
      if (!api?.ai?.generateShader || !track || !bundle || !googleConfigured) return;
      if (!forceRegenerate && actShaders[act.id]) return;
      setGeneratingActId(act.id);
      setSceneImageError(null);
      try {
        const res = await api.ai.generateShader({
          trackId: track.id,
          actId: act.id,
          title: track.title,
          artist: track.artist,
          actTitle: act.actTitle,
          mood: act.emotionalTone,
          motif: act.motifKeyword,
          lyricQuote: act.lyricQuote,
          palette: act.palette,
          customPrompt: bundle.customPrompt,
          forceRegenerate,
        });
        if (res.ok && res.fragmentShader) {
          failedActIdsRef.current.delete(act.id);
          setActShaders((prev) => ({ ...prev, [act.id]: res.fragmentShader! }));
        } else {
          failedActIdsRef.current.add(act.id);
          setSceneImageError(res.error || 'Could not generate AI shader.');
        }
      } catch (err) {
        failedActIdsRef.current.add(act.id);
        setSceneImageError(err instanceof Error ? err.message : 'Shader generation error.');
      } finally {
        setGeneratingActId((cur) => (cur === act.id ? null : cur));
      }
    },
    [actShaders, api, bundle, googleConfigured, track]
  );

  // Automatically generate a real 16:9 image (paid tier) or live WebGL GLSL shader (free tier)
  const requestActVisual = useCallback(
    async (act: AiFilmAct, forceRegenerate = false) => {
      if (!api?.ai || !track || !bundle || !googleConfigured) return;
      if (
        !forceRegenerate &&
        (actImages[act.id] || actShaders[act.id] || failedActIdsRef.current.has(act.id))
      ) {
        return;
      }

      // If we already know this key is on the free tier (429 on images), jump straight to AI GLSL shader
      if (imageQuotaExhaustedRef.current || !api.ai.generateSceneImage) {
        await requestActShader(act, forceRegenerate);
        return;
      }

      setGeneratingActId(act.id);
      setSceneImageError(null);

      const promptParts = [
        `Ultra-sharp photorealistic cinematic 16:9 music-video frame inspired by the song "${track.title}" by ${track.artist}.`,
        `Scene act: "${act.actTitle}". Mood: ${act.emotionalTone}. Visual motif: ${act.motifKeyword}.`,
        bundle.visualStyle ? `Style: ${bundle.visualStyle}.` : '',
        act.lyricQuote ? `Emotional essence: "${act.lyricQuote}".` : '',
        bundle.customPrompt ? `Director note: ${bundle.customPrompt}.` : '',
        `Color palette: deep background ${act.palette.bg}, primary glow ${act.palette.primary}, accent light ${act.palette.accent}, highlight ${act.palette.highlight}.`,
        'Atmospheric volumetric lighting, rich depth of field, movie-still clarity, dark clean central breathing space suitable for floating lyrics. No text, no watermarks, no logos, no subtitles.',
      ].filter(Boolean);

      try {
        const res = await api.ai.generateSceneImage({
          trackId: track.id,
          actId: act.id,
          prompt: promptParts.join(' '),
          forceRegenerate,
        });
        if (res.ok && res.dataUrl) {
          failedActIdsRef.current.delete(act.id);
          setActImages((prev) => ({ ...prev, [act.id]: res.dataUrl! }));
          setGeneratingActId((cur) => (cur === act.id ? null : cur));
          return;
        }
        if (res.errorCode === 'rate-limit') {
          imageQuotaExhaustedRef.current = true;
          setGeneratingActId((cur) => (cur === act.id ? null : cur));
          await requestActShader(act, forceRegenerate);
          return;
        }
        failedActIdsRef.current.add(act.id);
        setSceneImageError(res.error || 'Google AI Studio could not generate an image for this key.');
      } catch (err) {
        failedActIdsRef.current.add(act.id);
        setSceneImageError(err instanceof Error ? err.message : 'Image generation error.');
      } finally {
        setGeneratingActId((cur) => (cur === act.id ? null : cur));
      }
    },
    [actImages, actShaders, api, bundle, googleConfigured, requestActShader, track]
  );

  useEffect(() => {
    if (!realVisualMode || !activeAct || !googleConfigured || !track || !bundle) return;
    if (actImages[activeAct.id] || actShaders[activeAct.id] || failedActIdsRef.current.has(activeAct.id)) {
      return;
    }
    if (generatingActId === activeAct.id) return;
    void requestActVisual(activeAct, false);
  }, [
    actImages,
    actShaders,
    activeAct,
    bundle,
    generatingActId,
    googleConfigured,
    realVisualMode,
    requestActVisual,
    track,
  ]);

  useEffect(() => {
    if (!activeAct || !bundle || bundle.acts.length < 2) return;
    setChapterBanner({ title: activeAct.actTitle, quote: activeAct.lyricQuote });
    const t = window.setTimeout(() => setChapterBanner(null), 3200);
    return () => window.clearTimeout(t);
  }, [activeAct, bundle]);

  // Background pre-warm of next queued track when playing
  useEffect(() => {
    if (status !== 'ready' || !activeKeyConfigured || !api?.ai || !track || !activeQueueTrackIds) return;
    const curIdx = activeQueueTrackIds.indexOf(track.id);
    if (curIdx < 0 || curIdx + 1 >= activeQueueTrackIds.length) return;
    const nextId = activeQueueTrackIds[curIdx + 1];
    if (!nextId || prewarmedTrackIdsRef.current.has(nextId)) return;
    const nextTrack = knownTracks[nextId];
    if (!nextTrack) return;

    const timer = window.setTimeout(() => {
      prewarmedTrackIdsRef.current.add(nextId);
      void api.ai.getCachedVisualizer(nextId).then((cached) => {
        if (cached) return;
        void api.ai.generateVisualizer({
          trackId: nextTrack.id,
          title: nextTrack.title,
          artist: nextTrack.artist,
          album: nextTrack.album,
          durationMs: nextTrack.durationMs,
          albumArtUrl: nextTrack.albumArtUrl,
        });
      });
    }, 9000);

    return () => window.clearTimeout(timer);
  }, [activeKeyConfigured, activeQueueTrackIds, api, knownTracks, status, track]);

  const handleSaveInlineKey = useCallback(async () => {
    if (!api?.ai) return;
    const trimmed = setupKeyInput.trim();
    if (!trimmed) {
      toast.error('Paste your API key first.');
      return;
    }
    setSavingKey(true);
    try {
      const res = await api.ai.setApiKey(setupProvider, trimmed);
      if (!res.ok) {
        toast.error(res.error || 'Could not save API key.');
        return;
      }
      setKeyStatus(res.status);
      setSetupKeyInput('');
      setSetupForceOpen(false);
      await updateSettings({ aiProvider: setupProvider });
      toast.success(`${AI_PROVIDERS[setupProvider].name} key saved & encrypted locally!`);
      if (track) {
        window.setTimeout(() => void triggerGenerate(), 250);
      }
    } finally {
      setSavingKey(false);
    }
  }, [api, setupKeyInput, setupProvider, track, triggerGenerate, updateSettings]);

  const handleToggleLock = useCallback(async () => {
    if (!api?.ai || !bundle) return;
    const nextLocked = !bundle.locked;
    const res = await api.ai.setVisualizerLocked(bundle.trackId, nextLocked);
    if (res.ok) {
      setBundle((prev) => (prev ? { ...prev, locked: nextLocked } : prev));
      toast.success(nextLocked ? 'Pinned this 3D film.' : 'Unlocked this 3D film.');
    }
  }, [api, bundle]);

  const handleRemixSubmit = useCallback(() => {
    if (!track) return;
    const prompt = remixPrompt.trim();
    setRemixOpen(false);
    void triggerGenerate({ forceRegenerate: true, customPrompt: prompt || undefined });
  }, [remixPrompt, track, triggerGenerate]);

  const activeTypography: AiTypographySpec = useMemo(() => {
    const base = bundle?.typography ?? {
      fontFamily: 'playfair',
      motionStyle: 'cinema-fade',
      layout: 'center-hero',
      uppercase: false,
      italic: false,
      letterSpacingEm: 0.02,
      accentColor: palette.accent || '#38bdf8',
      textColor: '#FFFFFF',
      glowColor: palette.primary || '#8b5cf6',
      beatScale: 0.04,
    };
    if (!activeAct) return base;
    return {
      ...base,
      accentColor: activeAct.palette.accent || base.accentColor,
      glowColor: activeAct.palette.primary || base.glowColor,
    };
  }, [activeAct, bundle?.typography, palette.accent, palette.primary]);

  const effectiveKineticEngine: AiKineticEngineId =
    kineticOverride !== 'auto'
      ? kineticOverride
      : activeAct?.kineticEngine || bundle?.defaultKineticEngine || 'spatial-board';

  const effectiveIntensity =
    (settings.metadataReactivity === 'calm'
      ? settings.animationIntensity * 0.65
      : settings.animationIntensity) * (settings.reducedMotion ? 0.35 : 1);

  const showSetupOverlay =
    showDirectorHud &&
    (setupForceOpen || (status === 'needs-key' && !setupDismissed && keysLoaded));
  const selectedProviderMeta = AI_PROVIDERS[setupProvider];

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#05040a]">
      {/* Real Google AI Studio Generated Visual Backdrop (living Ken Burns + beat zoom) */}
      {realVisualMode && activeAct && activeActImage ? (
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#05040a]">
          <div
            ref={realVisualElRef}
            className="absolute inset-0 will-change-transform"
            style={{ transform: 'scale(1.06)' }}
          >
            <AnimatePresence mode="sync">
              <motion.img
                key={`${activeAct.id}-${activeActImage.slice(-16)}`}
                src={activeActImage}
                alt={activeAct.actTitle}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </AnimatePresence>
          </div>
          {/* Subtle atmospheric vignette so kinetic lyrics stay razor sharp */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 78% 68% at 50% 48%, rgba(5,4,10,0.18) 0%, rgba(5,4,10,0.62) 78%, rgba(5,4,10,0.88) 100%)',
            }}
          />
        </div>
      ) : realVisualMode && activeAct && activeActShader ? (
        <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#05040a]">
          <AiShaderStage
            fragmentShader={activeActShader}
            palette={activeAct.palette}
            energy={vibe.energy}
            trackId={track?.id}
            isPlaying={isPlaying}
            reducedMotion={settings.reducedMotion}
            performanceMode={settings.performanceMode}
            onCompileError={() => {
              failedActIdsRef.current.add(activeAct.id);
              setActShaders((prev) => {
                const next = { ...prev };
                delete next[activeAct.id];
                return next;
              });
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 74% 64% at 50% 48%, rgba(5,4,10,0.12) 0%, rgba(5,4,10,0.48) 82%, rgba(5,4,10,0.78) 100%)',
            }}
          />
        </div>
      ) : activeAct ? (
        <Genesis3DStage
          world={activeAct.world3d}
          cameraFlight={activeAct.cameraFlight}
          palette={activeAct.palette}
          bloomStrength={activeAct.bloomStrength}
          cameraSpeed={activeAct.cameraSpeed}
          particleDensity={activeAct.particleDensity}
          intensity={effectiveIntensity}
          isPlaying={isPlaying}
          reducedMotion={settings.reducedMotion}
          performanceMode={settings.performanceMode}
          albumDataUrl={albumDataUrl}
          cuePulsesRef={cuePulsesRef}
          pointerRef={pointerRef}
        />
      ) : (
        <canvas
          ref={fallbackCanvasRef}
          className="absolute inset-0 block h-full w-full"
          aria-label="Genesis AI Backdrop"
        />
      )}

      {/* CLEFLYRIC Beat-Flowing Perimeter Edge Light */}
      {edgeActive && (
        <div
          ref={edgeOverlayRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          style={{ borderRadius: cornerRadius }}
        >
          {edgeParams.showLed && (
            <div
              className="absolute inset-0"
              style={{
                padding: `${edgeParams.ledPaddingPx}px`,
                borderRadius: cornerRadius,
                background: EDGE_BEAM_GRADIENT,
                opacity: edgeParams.ledOpacityFactor,
                ...HOLLOW_RING_MASK,
              }}
            />
          )}
          {edgeParams.showMist && (
            <div
              className="absolute"
              style={{
                inset: `-${edgeParams.mistInsetPx}px`,
                padding: `${edgeParams.mistPaddingPx}px`,
                borderRadius: cornerRadius + edgeParams.mistInsetPx,
                background: EDGE_BEAM_GRADIENT,
                filter: `blur(${edgeParams.mistBlurPx}px)`,
                opacity: edgeParams.mistOpacityFactor,
                ...HOLLOW_RING_MASK,
              }}
            />
          )}
        </div>
      )}

      {/* 5 Word-by-Word Kinetic Motion-Graphics Lyric Engines */}
      {settings.aiShowLyricsOverlay && lyrics && lyrics.lines.length > 0 && activeAct && (
        <GenesisKineticStage
          engine={effectiveKineticEngine}
          lines={lyrics.lines}
          isSynced={lyrics.isSynced}
          trackDurationMs={track?.durationMs || 180_000}
          activeIndex={activeIndex}
          actTitle={activeAct.actTitle}
          motifKeyword={activeAct.motifKeyword}
          emphasisWords={activeEmphasisWords}
          typography={activeTypography}
          palette={activeAct.palette}
          reducedMotion={settings.reducedMotion}
          contentLeftOffset={contentLeftOffset}
          hudHidden={hideHud}
        />
      )}

      {/* Portaled Director HUD (renders at z-[35] above NowPlayingPage chrome so every button is clickable) */}
      {showDirectorHud &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {/* Brief Act Transition Banner */}
            <AnimatePresence>
              {chapterBanner && !hideHud && (
                <motion.div
                  key={chapterBanner.title}
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none fixed top-[74px] left-1/2 z-[34] -translate-x-1/2"
                  style={{
                    marginLeft: contentLeftOffset > 0 ? contentLeftOffset * 0.5 : 0,
                  }}
                >
                  <div className="flex max-w-md flex-col items-center rounded-full border border-white/14 bg-black/58 px-5 py-1.5 text-center backdrop-blur-xl shadow-2xl">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.24em] text-white/90">
                      {chapterBanner.title}
                    </span>
                    <span className="truncate text-[11px] italic text-white/60">
                      &ldquo;{chapterBanner.quote}&rdquo;
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Floating Director Pill & 3D Studio Drawer */}
            <div
              className={`pointer-events-auto fixed top-[74px] right-6 z-[35] flex flex-col items-end gap-2 transition-[opacity,transform] duration-300 ${
                hideHud
                  ? 'pointer-events-none opacity-0 -translate-y-2'
                  : 'opacity-100 translate-y-0'
              }`}
            >
              <div className="flex items-center gap-1.5 rounded-full border border-white/14 bg-black/62 px-3 py-1.5 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
                {status === 'generating' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-300 shrink-0" />
                ) : status === 'error' ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-violet-300 shrink-0" />
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (!activeKeyConfigured && !bundle) {
                      setSetupDismissed(false);
                      setSetupForceOpen(true);
                    } else {
                      setRemixOpen((v) => !v);
                    }
                  }}
                  className="max-w-[270px] cursor-pointer truncate text-xs font-medium text-white/90 hover:text-white transition-colors"
                  title={
                    bundle
                      ? `${bundle.conceptTitle} — ${activeAct?.actTitle ?? bundle.visualStyle}`
                      : 'Genesis AI 3D Studio'
                  }
                >
                  {status === 'generating'
                    ? `Directing 3D stage for "${track?.title ?? 'song'}"…`
                    : status === 'waiting-debounce'
                      ? 'Listening to track…'
                      : status === 'needs-key'
                        ? 'Add Free AI Key to Activate'
                        : activeAct
                          ? `${bundle?.conceptTitle ?? 'Genesis AI'} · ${activeAct.actTitle}`
                          : 'Genesis AI'}
                </button>

                {bundle && googleConfigured && (
                  <button
                    type="button"
                    onClick={() => setRealVisualMode((v) => !v)}
                    title={
                      realVisualMode
                        ? 'Showing real Google AI Studio visuals (click for 3D stage)'
                        : 'Showing 3D stage (click for real Google AI Studio visuals)'
                    }
                    className={`cursor-pointer rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      realVisualMode
                        ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35'
                        : 'bg-white/10 text-white/65 hover:text-white'
                    }`}
                  >
                    {generatingActId === activeAct?.id
                      ? 'Generating…'
                      : realVisualMode
                        ? activeActShader
                          ? 'AI Shader'
                          : 'Real AI'
                        : '3D'}
                  </button>
                )}

                {bundle && googleConfigured && realVisualMode && activeAct && (
                  <button
                    type="button"
                    disabled={generatingActId === activeAct.id}
                    onClick={() => void requestActVisual(activeAct, true)}
                    title="Regenerate a brand-new real AI frame for this act"
                    className="cursor-pointer rounded-full p-1 text-emerald-200/80 hover:bg-white/10 hover:text-emerald-100 disabled:opacity-40 transition-colors"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        generatingActId === activeAct.id ? 'animate-spin' : ''
                      }`}
                    />
                  </button>
                )}

                {bundle && (
                  <span className="hidden sm:inline-flex rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/70">
                    {fromCache ? 'Cached' : AI_PROVIDERS[bundle.provider].shortName}
                  </span>
                )}

                <div className="mx-0.5 h-3.5 w-[1px] bg-white/12" />

                {bundle && (
                  <button
                    type="button"
                    onClick={() => void handleToggleLock()}
                    title={bundle.locked ? 'Pinned (click to unlock)' : 'Pin this 3D film'}
                    className={`cursor-pointer rounded-full p-1 transition-colors hover:bg-white/10 ${
                      bundle.locked ? 'text-amber-300' : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {bundle.locked ? (
                      <Lock className="h-3.5 w-3.5" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    void updateSettings({ aiShowLyricsOverlay: !settings.aiShowLyricsOverlay })
                  }
                  title={
                    settings.aiShowLyricsOverlay
                      ? 'Hide Kinetic Lyrics'
                      : 'Show Kinetic Lyrics'
                  }
                  className={`cursor-pointer rounded-full p-1 transition-colors hover:bg-white/10 ${
                    settings.aiShowLyricsOverlay
                      ? 'text-white/85'
                      : 'text-white/40 hover:text-white'
                  }`}
                >
                  {settings.aiShowLyricsOverlay ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                </button>

                {activeKeyConfigured && track && (
                  <button
                    type="button"
                    onClick={() => setRemixOpen((v) => !v)}
                    title="3D Acts, Kinetic Engine & Remix"
                    className={`cursor-pointer rounded-full p-1 transition-colors hover:bg-white/10 ${
                      remixOpen
                        ? 'bg-violet-500/30 text-violet-200'
                        : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setRoute('settings')}
                  title="AI Provider & API Key Settings"
                  className="cursor-pointer rounded-full p-1 text-white/65 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {sceneImageError && realVisualMode && (
                <div className="max-w-xs rounded-xl border border-amber-400/25 bg-[#120d19]/90 px-3 py-2 text-[10px] text-amber-200/90 backdrop-blur-xl shadow-xl">
                  Real AI image unavailable: {sceneImageError.slice(0, 140)}
                </div>
              )}

              {status === 'error' && errorMessage && (
                <div className="max-w-sm rounded-2xl border border-amber-400/30 bg-[#120d19]/92 p-3.5 text-left backdrop-blur-xl shadow-2xl">
                  <p className="text-xs font-medium text-amber-200 mb-1">Generation paused</p>
                  <p className="text-[11px] text-white/70 leading-relaxed mb-2.5">
                    {errorMessage}
                  </p>
                  <div className="flex items-center gap-2">
                    <GlassButton
                      size="sm"
                      material="tinted"
                      className="bg-violet-600 text-white"
                      icon={<RefreshCw />}
                      iconPosition="start"
                      onClick={() => void triggerGenerate({ forceRegenerate: true })}
                    >
                      Retry
                    </GlassButton>
                    <GlassButton size="sm" material="clear" onClick={() => setRoute('settings')}>
                      API Settings
                    </GlassButton>
                  </div>
                </div>
              )}

              {/* 3D Director Studio & Remix Popover */}
              <AnimatePresence>
                {remixOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="w-[384px] max-h-[74vh] overflow-y-auto rounded-3xl border border-white/14 bg-[#0d0a16]/94 p-4 backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
                  >
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-300">
                          Genesis AI 3D + Kinetic Studio
                        </p>
                        <h3 className="text-sm font-bold text-white mt-0.5">
                          {bundle?.conceptTitle || (track ? 'Direct This Song' : 'Ready for Playback')}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setRemixOpen(false)}
                        className="cursor-pointer rounded-full p-1 text-white/50 hover:bg-white/10 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {!track ? (
                      <div className="space-y-3">
                        <p className="text-xs text-white/70 leading-relaxed">
                          Your{' '}
                          <strong className="text-white">
                            {AI_PROVIDERS[activeProvider].shortName}
                          </strong>{' '}
                          key is connected. Play any track and Genesis AI will direct a bespoke 3D
                          Three.js stage + word-by-word kinetic typography film synced to the lyrics.
                        </p>
                        <GlassButton
                          size="sm"
                          material="clear"
                          className="w-full"
                          onClick={() => {
                            setRemixOpen(false);
                            setRoute('settings');
                          }}
                        >
                          Open AI Settings
                        </GlassButton>
                      </div>
                    ) : (
                      <>
                        {bundle && (
                          <div className="mb-3 space-y-3">
                            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
                              <p className="text-[11px] font-medium text-violet-200">
                                {bundle.visualStyle}
                              </p>
                              <p className="mt-1 text-[11px] text-white/70 leading-relaxed">
                                {bundle.songMeaning}
                              </p>
                              <div className="mt-2 flex items-center justify-between text-[10px] text-white/45">
                                <span>
                                  {AI_PROVIDERS[bundle.provider].shortName} &bull; {bundle.model}
                                </span>
                                <span>
                                  {bundle.acts.length} 3D acts &bull; {bundle.lyricCues.length} cues
                                </span>
                              </div>
                            </div>

                            {/* Live Kinetic Lyric Engine Switcher */}
                            <div>
                              <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
                                Kinetic Lyric Engine
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {KINETIC_ENGINE_OPTIONS.map((opt) => {
                                  const selected = kineticOverride === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => setKineticOverride(opt.id)}
                                      className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                                        selected
                                          ? 'border-violet-400/70 bg-violet-500/25 text-white'
                                          : 'border-white/10 bg-white/[0.04] text-white/65 hover:border-white/25 hover:text-white'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Interactive 3D Act Selector */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
                                <span className="inline-flex items-center gap-1">
                                  <Film className="h-3 w-3 text-violet-300" />
                                  Directed 3D Acts
                                </span>
                                {pinnedActIndex !== null && (
                                  <button
                                    type="button"
                                    onClick={() => setPinnedActIndex(null)}
                                    className="cursor-pointer text-violet-300 hover:text-violet-200"
                                  >
                                    Resume Auto-Sync
                                  </button>
                                )}
                              </div>
                              <div className="space-y-1">
                                {bundle.acts.map((act, idx) => {
                                  const isCur =
                                    pinnedActIndex !== null
                                      ? pinnedActIndex === idx
                                      : activeActIndex === idx;
                                  return (
                                    <button
                                      key={act.id}
                                      type="button"
                                      onClick={() =>
                                        setPinnedActIndex((cur) => (cur === idx ? null : idx))
                                      }
                                      className={`w-full cursor-pointer rounded-xl border px-2.5 py-2 text-left transition-colors ${
                                        isCur
                                          ? 'border-violet-400/60 bg-violet-500/20 text-white'
                                          : 'border-white/8 bg-white/[0.025] text-white/70 hover:border-white/20 hover:text-white'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="truncate text-[11px] font-semibold">
                                          {act.actTitle}
                                        </span>
                                        <span className="flex items-center gap-1 shrink-0 text-[9px] text-white/55">
                                          <span>{act.world3d}</span>
                                          <span
                                            className="h-2 w-2 rounded-full"
                                            style={{ backgroundColor: act.palette.primary }}
                                          />
                                          <span
                                            className="h-2 w-2 rounded-full"
                                            style={{ backgroundColor: act.palette.accent }}
                                          />
                                        </span>
                                      </div>
                                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-white/55">
                                        <span className="truncate italic">
                                          &ldquo;{act.lyricQuote}&rdquo;
                                        </span>
                                        <span className="shrink-0 text-[9px] text-violet-300/80">
                                          {act.kineticEngine}
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}

                        <label className="block text-[11px] font-medium text-white/75 mb-1.5">
                          Remix Direction (Optional)
                        </label>
                        <input
                          type="text"
                          value={remixPrompt}
                          onChange={(e) => setRemixPrompt(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRemixSubmit();
                          }}
                          placeholder="e.g. cyber grid + Z-tunnel, volcanic obsidian + particle forge..."
                          className="w-full rounded-xl border border-white/12 bg-black/45 px-3 py-2 text-xs text-white placeholder-white/35 focus:border-violet-400 focus:outline-none mb-2.5"
                        />

                        <div className="flex flex-wrap gap-1.5 mb-3">
                          {QUICK_REMIX_CHIPS.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => setRemixPrompt(chip)}
                              className="cursor-pointer rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[10px] text-white/70 hover:border-violet-400/50 hover:text-white transition-colors"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <GlassButton
                            size="sm"
                            material="tinted"
                            className="flex-1 bg-violet-600 text-white"
                            icon={<Wand2 />}
                            iconPosition="start"
                            disabled={status === 'generating'}
                            onClick={handleRemixSubmit}
                          >
                            {remixPrompt.trim() ? 'Direct Remix' : 'Regenerate Script'}
                          </GlassButton>
                          {remixPrompt && (
                            <GlassButton
                              size="sm"
                              material="clear"
                              onClick={() => setRemixPrompt('')}
                            >
                              Clear
                            </GlassButton>
                          )}
                        </div>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* First-Run BYOK Setup Overlay */}
            <AnimatePresence>
              {showSetupOverlay && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none fixed inset-0 z-[36] flex items-center justify-center p-6 pb-36"
                  style={{
                    paddingLeft: contentLeftOffset > 0 ? contentLeftOffset + 24 : undefined,
                  }}
                >
                  <div className="pointer-events-auto w-full max-w-xl rounded-[28px] border border-white/16 bg-[#0b0814]/92 p-6 sm:p-7 backdrop-blur-2xl shadow-[0_32px_90px_rgba(0,0,0,0.75)]">
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/20 border border-violet-400/35">
                          <Sparkles className="h-5 w-5 text-violet-300" />
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-violet-300">
                            Bring Your Own AI Key
                          </p>
                          <h2 className="font-display text-xl font-bold text-white">
                            Activate Genesis AI 3D Studio
                          </h2>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSetupDismissed(true);
                          setSetupForceOpen(false);
                        }}
                        aria-label="Hide setup card"
                        className="cursor-pointer rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white transition-colors"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <p className="text-xs text-white/70 leading-relaxed mb-4">
                      Genesis AI reads every song&apos;s lyrics and directs a bespoke real-time 3D
                      Three.js stage with Bloom, camera flights, and word-by-word kinetic motion
                      typography — cached locally forever after the first play. Start free with{' '}
                      <strong className="text-white">Google AI Studio</strong>, or plug in{' '}
                      <strong className="text-white">OpenAI</strong> or{' '}
                      <strong className="text-white">Anthropic</strong>.
                    </p>

                    <div className="grid grid-cols-3 gap-2 mb-4">
                      {AI_PROVIDER_LIST.map((prov) => {
                        const selected = setupProvider === prov.id;
                        const configured = keyStatus[prov.id].configured;
                        return (
                          <button
                            key={prov.id}
                            type="button"
                            onClick={() => {
                              setSetupProvider(prov.id);
                              setSetupKeyInput('');
                            }}
                            className={`cursor-pointer rounded-2xl border p-2.5 text-left transition-all ${
                              selected
                                ? 'border-violet-400/70 bg-violet-500/18 text-white'
                                : 'border-white/10 bg-white/[0.03] text-white/70 hover:border-white/25 hover:text-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold">{prov.shortName}</span>
                              {configured ? (
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                                    prov.id === 'google'
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-white/10 text-white/60'
                                  }`}
                                >
                                  {prov.id === 'google' ? 'FREE' : 'BYOK'}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[10px] text-white/50 line-clamp-1">
                              {prov.badge}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 mb-4">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-semibold text-white">
                          How to get your {selectedProviderMeta.name} key
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            api?.system?.openExternal(selectedProviderMeta.keyConsoleUrl)
                          }
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-violet-500/25 px-2.5 py-1 text-[10px] font-semibold text-violet-200 hover:bg-violet-500/35 transition-colors"
                        >
                          {selectedProviderMeta.keyConsoleLabel}
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </div>
                      <ol className="space-y-1 text-[11px] text-white/65 list-decimal list-inside">
                        {selectedProviderMeta.setupSteps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/40" />
                        <input
                          type="password"
                          value={setupKeyInput}
                          onChange={(e) => setSetupKeyInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleSaveInlineKey();
                          }}
                          placeholder={`Paste ${selectedProviderMeta.shortName} key (${selectedProviderMeta.keyPlaceholder})`}
                          className="w-full rounded-xl border border-white/14 bg-black/55 pl-9 pr-3 py-2.5 text-xs text-white placeholder-white/35 focus:border-violet-400 focus:outline-none"
                        />
                      </div>
                      <GlassButton
                        size="sm"
                        material="tinted"
                        className="bg-violet-600 text-white shrink-0"
                        disabled={savingKey || !setupKeyInput.trim()}
                        onClick={() => void handleSaveInlineKey()}
                      >
                        {savingKey ? 'Saving…' : 'Save & Activate'}
                      </GlassButton>
                    </div>

                    <p className="mt-2.5 text-[10px] text-white/45">
                      Encrypted locally with your OS keychain via Electron SafeStorage. Keys never
                      leave your device except to call {selectedProviderMeta.name} directly.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>,
          document.body
        )}
    </div>
  );
});
