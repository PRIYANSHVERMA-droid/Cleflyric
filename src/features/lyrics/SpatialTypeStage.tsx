import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { SIDEBAR_GUTTER, useSidebarMetrics } from '@/hooks/useSidebarMetrics';
import { useLyricsQuery } from '@/hooks/useLyricsQuery';
import { getElectronAPI } from '@/services/electronBridge';
import {
  selectShouldHideFullscreenHud,
  useCleflyricStore,
} from '@/store/useCleflyricStore';
import { audioEngine } from '@/utils/audioAnalyser';
import { formatDuration } from '@/utils/format';
import { buildLineTimings, LYRIC_LOOKAHEAD_MS } from '@/utils/lyricTimeline';
import {
  getLiveProgressMs,
  subscribePlaybackClock,
  syncPlaybackClock,
} from '@/utils/playbackClock';
import { SpatialAuraRenderer } from '@/utils/spatialAuraShader';
import {
  buildSpatialSongProfile,
  compileSpatialCanvas,
  computeWordGlow,
  findActiveSpatialPosition,
  followLevel,
  smooth,
  type SpatialBlock,
} from '@/utils/spatialTypeDirector';
import './spatial-type.css';

const BACK_RADIUS = 2;
const AHEAD_RADIUS = 3;
const SETTLE_TAIL_MS = 950;
const CAMERA_LEAD_MS = 110;

interface PanelSize {
  width: number;
  height: number;
  firstCenterX: number;
  lastCenterX: number;
}

interface Panel {
  el: HTMLElement;
  block: SpatialBlock;
  width: number;
  height: number;
  centers: { x: number; y: number }[];
  rows: HTMLElement[];
  rowY: Float32Array;
  spans: HTMLElement[];
  lastWl: Float32Array;
  lastWa: Float32Array;
  lastWr: Float32Array;
}

interface WorldNode {
  left: number;
  top: number;
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
  leftEdge: number;
  rightEdge: number;
  topEdge: number;
  bottomEdge: number;
  entryX: number;
  exitX: number;
}

async function toggleFullscreen(): Promise<void> {
  const api = getElectronAPI();
  if (api) {
    const isFullScreen = useCleflyricStore.getState().windowState.isFullScreen;
    await api.window.setFullScreen(!isFullScreen);
    return;
  }
  if (typeof document !== 'undefined') {
    const store = useCleflyricStore.getState();
    const nextFullScreen = !(Boolean(document.fullscreenElement) || store.windowState.isFullScreen);
    store.setWindowState({ ...store.windowState, isFullScreen: nextFullScreen });
    if (nextFullScreen) {
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        void document.documentElement.requestFullscreen?.().catch(() => {});
      }
    } else if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }
}

function smoothstepRange(edge0: number, edge1: number, x: number): number {
  return smooth((x - edge0) / Math.max(0.0001, edge1 - edge0));
}

function measureSinglePanel(el: HTMLElement, block: SpatialBlock, w: number, h: number): Panel {
  const rows = Array.from(el.querySelectorAll<HTMLElement>('.st-row'));
  const spans = Array.from(el.querySelectorAll<HTMLElement>('.st-word'));

  for (const row of rows) row.style.fontSize = '100px';
  spans.forEach((span, j) => {
    const tok = block.words[j];
    span.style.fontSize = block.archetype === 'horizontal-ribbon' && tok ? `${tok.scale ?? 1}em` : '';
  });

  const widths = rows.map((row) => Math.max(0.01, row.offsetWidth / 100));
  const lengths =
    block.archetype === 'horizontal-ribbon'
      ? spans.map((s) => Math.max(0.01, s.offsetWidth / 100))
      : [];

  const widest = Math.max(0.01, ...widths);
  const setupWidths = widths.filter((_, r) => block.rows[r]?.kind === 'setup');
  const setupWidth = setupWidths.length > 0 ? Math.max(1, ...setupWidths) : 1;

  const sizes = block.rows.map(({ kind, words: rowWords }, r) => {
    const allAside = rowWords.length > 0 && rowWords.every((tw) => tw.aside);
    if (allAside && kind !== 'ribbon') {
      return Math.min((w * 0.52) / widths[r], w * 0.056);
    }
    switch (kind) {
      case 'poster':
        return Math.min((w * 0.62) / widths[r], w * 0.106);
      case 'stack':
        return Math.min((w * 0.66) / widest, w * 0.088);
      case 'setup':
        return Math.min((w * 0.62) / setupWidth, w * 0.048);
      case 'hero':
        return Math.min((w * 0.7) / widths[r], w * 0.175);
      case 'response':
        return Math.min((w * 0.54) / widths[r], w * 0.042);
      case 'ribbon':
        return Math.min(w * 0.098, h * 0.24);
    }
  });

  if (block.archetype === 'horizontal-ribbon' && sizes[0]) {
    spans.forEach((span, j) => {
      const tok = block.words[j];
      if (!tok) return;
      const natural = tok.scale ?? 1;
      const unitW = Math.max(0.01, lengths[j] / natural);
      span.style.fontSize = `${Math.min(natural, (w * 0.76) / (unitW * sizes[0]))}em`;
    });
  }

  const totalH = sizes.reduce(
    (sum, size, r) => sum + size * (block.rows[r]?.kind === 'stack' ? 1.32 : 1.24),
    0
  );
  const fit = Math.min(1, (h * 0.78) / Math.max(1, totalH));
  rows.forEach((row, r) => {
    row.style.fontSize = `${sizes[r] * fit}px`;
  });

  const width = Math.max(1, el.offsetWidth);
  const height = Math.max(1, el.offsetHeight);
  const isRibbon = block.archetype === 'horizontal-ribbon';

  // For ribbons, centers[i].x is measured from LEFT edge so `node.left + centers[i].x` is exact.
  // For centered blocks, centers[i] is relative to panel center.
  const centers = spans.map((span) => ({
    x: isRibbon
      ? span.offsetLeft + span.offsetWidth / 2
      : span.offsetLeft + span.offsetWidth / 2 - width / 2,
    y: span.offsetTop + span.offsetHeight / 2 - height / 2,
  }));

  const lastWl = new Float32Array(spans.length);
  const lastWa = new Float32Array(spans.length);
  const lastWr = new Float32Array(spans.length);
  lastWl.fill(-1);
  lastWa.fill(-1);
  lastWr.fill(-1);

  return {
    el,
    block,
    width,
    height,
    centers,
    rows,
    rowY: new Float32Array(rows.length),
    spans,
    lastWl,
    lastWa,
    lastWr,
  };
}

function computeWorldNodes(
  blocks: readonly SpatialBlock[],
  sizeCache: Map<number, PanelSize>,
  w: number,
  h: number
): WorldNode[] {
  const nodes: WorldNode[] = new Array(blocks.length);
  const gapX = w * 0.3;
  const gapY = h * 0.25;

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const sz = sizeCache.get(b.index);
    const isRibbon = b.archetype === 'horizontal-ribbon';
    const estW = isRibbon ? Math.max(w * 0.9, b.words.length * w * 0.115) : w * 0.62;
    const estH = isRibbon ? h * 0.24 : Math.min(h * 0.56, b.rows.length * h * 0.13);
    const width = sz ? sz.width : estW;
    const height = sz ? sz.height : estH;
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const firstCenterX = sz ? sz.firstCenterX : Math.min(width * 0.15, w * 0.12);
    const lastCenterX = sz ? sz.lastCenterX : Math.max(width * 0.85, width - w * 0.12);

    if (i === 0) {
      const left = isRibbon ? -halfW : 0;
      const cx = 0;
      nodes[0] = {
        left,
        top: 0,
        cx,
        cy: 0,
        halfW,
        halfH,
        leftEdge: isRibbon ? left : cx - halfW,
        rightEdge: isRibbon ? left + width : cx + halfW,
        topEdge: -halfH,
        bottomEdge: halfH,
        entryX: isRibbon ? left + firstCenterX : cx,
        exitX: isRibbon ? left + lastCenterX : cx,
      };
      continue;
    }

    const prev = nodes[i - 1];
    let left = 0;
    let cy = 0;
    let cx = 0;

    switch (b.dir) {
      case 'down':
        cy = prev.bottomEdge + gapY + halfH;
        if (isRibbon) {
          left = prev.exitX - firstCenterX;
          cx = left + halfW;
        } else {
          cx = prev.exitX;
          left = cx;
        }
        break;
      case 'up':
        cy = prev.topEdge - gapY - halfH;
        if (isRibbon) {
          left = prev.exitX - firstCenterX;
          cx = left + halfW;
        } else {
          cx = prev.exitX;
          left = cx;
        }
        break;
      case 'diag-down-right':
        cy = prev.bottomEdge + gapY * 0.55 + halfH * 0.45;
        if (isRibbon) {
          left = prev.rightEdge + gapX * 0.85;
          cx = left + halfW;
        } else {
          const leftEdge = prev.rightEdge + gapX * 0.85;
          cx = leftEdge + halfW;
          left = cx;
        }
        break;
      case 'diag-up-right':
        cy = prev.topEdge - gapY * 0.55 - halfH * 0.45;
        if (isRibbon) {
          left = prev.rightEdge + gapX * 0.85;
          cx = left + halfW;
        } else {
          const leftEdge = prev.rightEdge + gapX * 0.85;
          cx = leftEdge + halfW;
          left = cx;
        }
        break;
      default: // 'right'
        cy = prev.cy;
        if (isRibbon) {
          left = prev.rightEdge + gapX;
          cx = left + halfW;
        } else {
          const leftEdge = prev.rightEdge + gapX;
          cx = leftEdge + halfW;
          left = cx;
        }
        break;
    }

    const leftEdge = isRibbon ? left : cx - halfW;
    const rightEdge = isRibbon ? left + width : cx + halfW;

    nodes[i] = {
      left,
      top: cy,
      cx,
      cy,
      halfW,
      halfH,
      leftEdge,
      rightEdge,
      topEdge: cy - halfH,
      bottomEdge: cy + halfH,
      entryX: isRibbon ? left + firstCenterX : cx,
      exitX: isRibbon ? left + lastCenterX : cx,
    };
  }

  return nodes;
}

function applyWordGlow(panel: Panel, time: number, isActive: boolean, reduced: boolean): void {
  const { block, spans, lastWl, lastWa, lastWr } = panel;
  for (let i = 0; i < spans.length; i++) {
    const tok = block.words[i];
    if (!tok) continue;

    let lit = 1;
    let active = 0;
    let rim = 1;

    if (reduced) {
      lit = isActive ? (time >= tok.startMs ? 1 : 0) : 1;
      active = isActive && time >= tok.startMs && time <= tok.endMs ? 1 : 0;
      rim = lit;
    } else if (isActive) {
      const g = computeWordGlow(tok, time);
      lit = g.lit;
      active = g.active;
      rim = g.rim;
    }

    const qLit = lit >= 0.995 ? 1 : lit <= 0.005 ? 0 : Math.round(lit * 200) / 200;
    const qAct = active >= 0.995 ? 1 : active <= 0.005 ? 0 : Math.round(active * 200) / 200;
    const qRim = rim >= 0.995 ? 1 : rim <= 0.005 ? 0 : Math.round(rim * 100) / 100;

    if (lastWl[i] !== qLit) {
      lastWl[i] = qLit;
      spans[i].style.setProperty('--wl', qLit.toString());
    }
    if (lastWa[i] !== qAct) {
      lastWa[i] = qAct;
      spans[i].style.setProperty('--wa', qAct.toString());
    }
    if (lastWr[i] !== qRim) {
      lastWr[i] = qRim;
      spans[i].style.setProperty('--wr', qRim.toString());
    }
  }
}

export const SpatialTypeStage = memo(function SpatialTypeStage() {
  const { data: lyrics } = useLyricsQuery();
  const track = useCleflyricStore((s) => s.playback.track);
  const isPlaying = useCleflyricStore((s) => s.playback.isPlaying);
  const palette = useCleflyricStore((s) => s.palette);
  const vibe = useCleflyricStore((s) => s.vibe);
  const lyricOffsetMs = useCleflyricStore((s) => s.lyricOffsetMs);
  const route = useCleflyricStore((s) => s.route);
  const windowState = useCleflyricStore((s) => s.windowState);
  const miniPlayer = useCleflyricStore((s) => s.miniPlayer);
  const activeProvider = useCleflyricStore((s) => s.activeProvider);
  const beatSync = useCleflyricStore((s) => s.beatSync);
  const performanceMode = useCleflyricStore((s) => s.settings.performanceMode);
  const reducedMotion = useCleflyricStore((s) => s.settings.reducedMotion);
  const animationIntensity = useCleflyricStore((s) => s.settings.animationIntensity);
  const hideControlsInFullscreen = useCleflyricStore((s) => s.settings.hideControlsInFullscreen);
  const hideHud = useCleflyricStore(selectShouldHideFullscreenHud);

  const collapsed = useCleflyricStore((s) => s.sidebarCollapsed);
  const { isMd, sidebarWidth } = useSidebarMetrics(collapsed);
  const left =
    isMd && !hideHud && !miniPlayer && route === 'now-playing'
      ? sidebarWidth + SIDEBAR_GUTTER
      : 0;
  const showPlayer =
    route === 'now-playing' &&
    Boolean(track) &&
    !miniPlayer &&
    !(hideHud && hideControlsInFullscreen);

  const viewRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const auraCanvasRef = useRef<HTMLCanvasElement>(null);
  const watermarkRef = useRef<HTMLDivElement>(null);
  const waveformTrackRef = useRef<HTMLDivElement>(null);
  const elapsedRef = useRef<HTMLSpanElement>(null);
  const scrubbingRef = useRef(false);

  const synced = Boolean(lyrics?.isSynced && lyrics.lines.some((line) => line.timeMs !== null));
  const timedLines = useMemo(
    () => buildLineTimings(lyrics?.lines ?? [], synced, track?.durationMs ?? 0),
    [lyrics?.lines, synced, track?.durationMs]
  );

  const profile = useMemo(
    () => buildSpatialSongProfile(track, timedLines, palette, vibe),
    [track, timedLines, palette, vibe]
  );

  const blocks = useMemo(
    () => compileSpatialCanvas(timedLines, profile, track, reducedMotion),
    [timedLines, profile, track, reducedMotion]
  );

  const [index, setIndex] = useState(0);
  const visibleStart = Math.max(0, index - BACK_RADIUS);
  const visible = blocks.slice(visibleStart, index + AHEAD_RADIUS + 1);

  // Permanent measurement cache: NEVER pruned on scroll (prevents world teleportation!)
  const sizeCacheRef = useRef<Map<number, PanelSize>>(new Map());
  // Mounted DOM panel cache: tracks only `[index - BACK_RADIUS, index + AHEAD_RADIUS]`
  const panelCacheRef = useRef<Map<number, Panel>>(new Map());
  const worldNodesRef = useRef<WorldNode[]>([]);
  const stageSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const triggerDrawRef = useRef<(() => void) | null>(null);
  const auraRendererRef = useRef<SpatialAuraRenderer | null>(null);

  // Mirrored refs so the single 60/120fps engine loop never tears down on `index` changes
  const indexRef = useRef(index);
  const blocksRef = useRef(blocks);
  const profileRef = useRef(profile);
  const syncedRef = useRef(synced);
  const lyricOffsetRef = useRef(lyricOffsetMs);
  const trackRef = useRef(track);
  const isPlayingRef = useRef(isPlaying);
  const reducedMotionRef = useRef(reducedMotion);
  const performanceModeRef = useRef(performanceMode);
  const beatSyncRef = useRef(beatSync);
  const intensityRef = useRef(animationIntensity);

  indexRef.current = index;
  blocksRef.current = blocks;
  profileRef.current = profile;
  syncedRef.current = synced;
  lyricOffsetRef.current = lyricOffsetMs;
  trackRef.current = track;
  isPlayingRef.current = isPlaying;
  reducedMotionRef.current = reducedMotion;
  performanceModeRef.current = performanceMode;
  beatSyncRef.current = beatSync;
  intensityRef.current = animationIntensity;

  const simRef = useRef({
    snappedKey: '',
    camX: 0,
    camY: 0,
    vx: 0,
    vy: 0,
    camZoom: 1,
    vZoom: 0,
    camTilt: 0,
    focusX: 0.5,
    focusY: 0.5,
    wmX: 0,
    wmY: 0,
    wmOpacity: 0.62,
    bassEnv: 0,
    midEnv: 0,
    highEnv: 0,
    beatEnv: 0,
    downbeatEnv: 0,
    chorusEnv: 0,
    gapEnv: 0,
    barEnv: new Float32Array(44),
    prevSecond: -1,
    prevLitCount: -1,
    settleUntil: 0,
  });

  const syncWorldPositions = useCallback(() => {
    const curBlocks = blocksRef.current;
    const { w, h } = stageSizeRef.current;
    if (w <= 0 || h <= 0) return;
    const nodes = computeWorldNodes(curBlocks, sizeCacheRef.current, w, h);
    worldNodesRef.current = nodes;
    panelCacheRef.current.forEach((panel, idx) => {
      const node = nodes[idx];
      if (!node) return;
      panel.el.style.left = `${node.left.toFixed(1)}px`;
      panel.el.style.top = `${node.top.toFixed(1)}px`;
    });
  }, []);

  const remeasureAll = useCallback(() => {
    const view = viewRef.current;
    if (!view) return;
    const w = Math.max(1, view.clientWidth);
    const h = Math.max(1, view.clientHeight);
    stageSizeRef.current = { w, h };
    simRef.current.snappedKey = '';
    panelCacheRef.current.clear();
    sizeCacheRef.current.clear();
    const curBlocks = blocksRef.current;
    view.querySelectorAll<HTMLElement>('.st-block').forEach((el) => {
      const idx = Number(el.dataset.index);
      const block = curBlocks[idx];
      if (block) {
        const panel = measureSinglePanel(el, block, w, h);
        panelCacheRef.current.set(idx, panel);
        sizeCacheRef.current.set(idx, {
          width: panel.width,
          height: panel.height,
          firstCenterX: panel.centers[0]?.x ?? 0,
          lastCenterX: panel.centers[panel.centers.length - 1]?.x ?? panel.width,
        });
      }
    });
    syncWorldPositions();
    triggerDrawRef.current?.();
  }, [syncWorldPositions]);

  // Initialize WebGL volumetric fluid aura renderer once
  useEffect(() => {
    const canvas = auraCanvasRef.current;
    if (!canvas) return;
    const renderer = new SpatialAuraRenderer(canvas);
    auraRendererRef.current = renderer;
    return () => {
      renderer.dispose();
      auraRendererRef.current = null;
    };
  }, []);

  // Full remeasure ONLY when blocks change (new song / lyrics / reducedMotion)
  useLayoutEffect(() => {
    simRef.current.snappedKey = '';
    const pos = findActiveSpatialPosition(
      blocks,
      getLiveProgressMs() + lyricOffsetRef.current + LYRIC_LOOKAHEAD_MS,
      synced
    );
    indexRef.current = pos.index;
    setIndex(pos.index);
    remeasureAll();
  }, [blocks, synced, remeasureAll]);

  // Measure near panels synchronously only if unmeasured; defer far-ahead (idx >= index + 2)
  // to the next frame so cue-switch frames have ZERO layout reflows!
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    let { w, h } = stageSizeRef.current;
    if (w <= 0 || h <= 0) {
      w = Math.max(1, view.clientWidth);
      h = Math.max(1, view.clientHeight);
      stageSizeRef.current = { w, h };
    }

    const cache = panelCacheRef.current;
    const sizeCache = sizeCacheRef.current;
    const curBlocks = blocksRef.current;
    const minKeep = Math.max(0, index - BACK_RADIUS - 1);
    const maxKeep = index + AHEAD_RADIUS + 1;

    for (const key of Array.from(cache.keys())) {
      if (key < minKeep || key > maxKeep) {
        cache.delete(key);
      }
    }

    const deferredEls: Array<{ el: HTMLElement; idx: number }> = [];
    let addedNow = false;

    view.querySelectorAll<HTMLElement>('.st-block').forEach((el) => {
      const idx = Number(el.dataset.index);
      const existing = cache.get(idx);
      if (existing && existing.el === el && existing.block === curBlocks[idx]) return;
      const block = curBlocks[idx];
      if (!block) return;

      if (idx >= index + 2 && cache.size > 0) {
        deferredEls.push({ el, idx });
        return;
      }

      const panel = measureSinglePanel(el, block, w, h);
      cache.set(idx, panel);
      const prevSize = sizeCache.get(idx);
      if (
        !prevSize ||
        Math.abs(prevSize.width - panel.width) > 0.5 ||
        Math.abs(prevSize.height - panel.height) > 0.5
      ) {
        sizeCache.set(idx, {
          width: panel.width,
          height: panel.height,
          firstCenterX: panel.centers[0]?.x ?? 0,
          lastCenterX: panel.centers[panel.centers.length - 1]?.x ?? panel.width,
        });
        addedNow = true;
      }
    });

    if (addedNow || worldNodesRef.current.length !== curBlocks.length) {
      syncWorldPositions();
    }
    triggerDrawRef.current?.();

    if (deferredEls.length === 0) return;

    const deferId = requestAnimationFrame(() => {
      let addedLater = false;
      const curSize = stageSizeRef.current;
      const curB = blocksRef.current;
      for (const { el, idx } of deferredEls) {
        if (!el.isConnected) continue;
        const block = curB[idx];
        if (!block) continue;
        const existing = panelCacheRef.current.get(idx);
        if (existing && existing.el === el && existing.block === block) continue;
        const panel = measureSinglePanel(el, block, curSize.w, curSize.h);
        panelCacheRef.current.set(idx, panel);
        const prevSize = sizeCacheRef.current.get(idx);
        if (
          !prevSize ||
          Math.abs(prevSize.width - panel.width) > 0.5 ||
          Math.abs(prevSize.height - panel.height) > 0.5
        ) {
          sizeCacheRef.current.set(idx, {
            width: panel.width,
            height: panel.height,
            firstCenterX: panel.centers[0]?.x ?? 0,
            lastCenterX: panel.centers[panel.centers.length - 1]?.x ?? panel.width,
          });
          addedLater = true;
        }
      }
      if (addedLater) {
        syncWorldPositions();
      }
    });

    return () => cancelAnimationFrame(deferId);
  }, [index, blocks, syncWorldPositions]);

  // ResizeObserver + font-ready listener (never torn down on `index` changes)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const onResize = () => {
      const w = view.clientWidth;
      const h = view.clientHeight;
      if (w !== stageSizeRef.current.w || h !== stageSizeRef.current.h) {
        remeasureAll();
      }
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(view);
    document.fonts?.addEventListener('loadingdone', remeasureAll);
    return () => {
      ro.disconnect();
      document.fonts?.removeEventListener('loadingdone', remeasureAll);
    };
  }, [remeasureAll]);

  // Single uninterrupted 60/120fps physics + 3D fly-up arc + silk row stagger + WebGL aura loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const world = worldRef.current;
      const watermark = watermarkRef.current;
      const auraCanvas = auraCanvasRef.current;
      const curBlocks = blocksRef.current;
      const curProfile = profileRef.current;
      const curTrack = trackRef.current;
      const curPlaying = isPlayingRef.current;
      const curReduced = reducedMotionRef.current;
      const curLowPerf = performanceModeRef.current === 'low';
      const curBeatSync = beatSyncRef.current;
      const curIntensity = Math.min(1.45, Math.max(0.35, intensityRef.current));
      const { w, h } = stageSizeRef.current;
      const s = simRef.current;

      const rawProgress = Math.max(0, getLiveProgressMs());
      const wordTimeMs = rawProgress + lyricOffsetRef.current + LYRIC_LOOKAHEAD_MS;
      const wordPos = findActiveSpatialPosition(curBlocks, wordTimeMs, syncedRef.current);
      // Early +110ms camera lead so the upward glide launches ahead of the vocal and arrives on beat
      const camPos = findActiveSpatialPosition(
        curBlocks,
        wordTimeMs + CAMERA_LEAD_MS,
        syncedRef.current
      );

      if (camPos.index !== indexRef.current) {
        indexRef.current = camPos.index;
        setIndex(camPos.index);
      }

      // Multi-band audio analysis smoothed via followLevel
      const audio = audioEngine.sample(dt, curProfile.energy, curTrack?.id, curPlaying);
      const liveReactive = curPlaying && !curReduced;
      const targetBass = liveReactive && curBeatSync ? Math.min(1.3, audio.bass * 0.92 + audio.beatPulse * 0.48) : 0;
      const targetMid = liveReactive ? Math.min(1.2, audio.mid * 0.95 + audio.energy * 0.22) : 0;
      const targetHigh = liveReactive ? Math.min(1.2, audio.high * 1.15) : 0;
      const targetBeat = liveReactive && curBeatSync ? audio.beatPulse : 0;

      s.bassEnv = followLevel(s.bassEnv, targetBass, dt, 0.02, 0.2);
      s.midEnv = followLevel(s.midEnv, targetMid, dt, 0.038, 0.28);
      s.highEnv = followLevel(s.highEnv, targetHigh, dt, 0.03, 0.22);
      s.beatEnv = followLevel(s.beatEnv, targetBeat, dt, 0.012, 0.16);
      if (liveReactive && curBeatSync && audio.beatHit && audio.isBarDownbeat) {
        s.downbeatEnv = 1;
      } else {
        s.downbeatEnv = followLevel(s.downbeatEnv, 0, dt, 0.015, 0.48);
      }

      const activeBlock = curBlocks[camPos.index];
      const activePanel = panelCacheRef.current.get(camPos.index);
      const activeNode = worldNodesRef.current[camPos.index];

      s.chorusEnv = followLevel(s.chorusEnv, activeBlock?.isChorus ? 1 : 0, dt, 0.22, 0.55);
      s.gapEnv = followLevel(s.gapEnv, wordPos.gap ? 1 : 0, dt, 0.35, 0.28);

      // Compute exact camera target on the rigid 2D artboard
      let targetX = activeNode ? activeNode.cx : 0;
      let targetY = activeNode ? activeNode.cy : 0;
      let wordOffsetX = 0;
      let wordOffsetY = 0;
      let isRibbonTracking = false;

      if (activePanel && activeNode) {
        const isRibbon = activePanel.block.archetype === 'horizontal-ribbon';
        // During the 110ms camera lead window (`camPos.index !== wordPos.index`),
        // target Word 0 of the incoming block instead of the previous block's last word index!
        const sameBlock = camPos.index === wordPos.index;
        const wIdx = sameBlock
          ? Math.max(0, Math.min(activePanel.centers.length - 1, wordPos.word))
          : 0;
        const curCenter = activePanel.centers[wIdx] ?? { x: 0, y: 0 };

        if (isRibbon && activePanel.centers.length > 0) {
          isRibbonTracking = true;
          const curTok = activePanel.block.words[wIdx];
          const nextCenter = activePanel.centers[wIdx + 1] ?? curCenter;
          const rawWp =
            sameBlock && curTok && curTok.endMs > curTok.startMs
              ? Math.min(1, Math.max(0, (wordPos.time - curTok.startMs) / (curTok.endMs - curTok.startMs)))
              : 0;
          const trackX = curCenter.x + (nextCenter.x - curCenter.x) * (rawWp * 0.35);
          targetX = activeNode.left + trackX;
          targetY = activeNode.cy;
          wordOffsetY = curCenter.y;
        } else {
          targetX = activeNode.cx;
          targetY = activeNode.cy;
          wordOffsetX = curCenter.x;
          wordOffsetY = curCenter.y;
        }
      }

      const targetZoom = curReduced
        ? 1
        : (1 - s.gapEnv * 0.055 + s.chorusEnv * 0.018) +
          s.bassEnv * curProfile.camera.beatZoomAmount * curIntensity;

      // Single critically-damped 2nd-order spring camera
      const layoutKey = `${curTrack?.id ?? 'none'}::${curBlocks.length}`;
      const jumpDist = Math.hypot(targetX - s.camX, targetY - s.camY);
      const snapNow = curReduced || s.snappedKey !== layoutKey || (w > 0 && jumpDist > w * 3.5);

      if (snapNow) {
        s.camX = targetX;
        s.camY = targetY;
        s.vx = 0;
        s.vy = 0;
        s.camZoom = targetZoom;
        s.vZoom = 0;
        s.camTilt = 0;
      } else {
        const omega = isRibbonTracking
          ? curProfile.camera.springOmega * 0.65
          : curProfile.camera.springOmega;
        const omegaSq = omega * omega;
        const damp = 2 * omega;
        const subSteps = dt > 0.025 ? 2 : 1;
        const hDt = dt / subSteps;

        for (let step = 0; step < subSteps; step++) {
          const ax = (targetX - s.camX) * omegaSq - s.vx * damp;
          const ay = (targetY - s.camY) * omegaSq - s.vy * damp;
          s.vx += ax * hDt;
          s.vy += ay * hDt;
          s.camX += s.vx * hDt;
          s.camY += s.vy * hDt;

          const zOmega = curProfile.camera.springOmega * 0.52;
          const aZoom = (targetZoom - s.camZoom) * (zOmega * zOmega) - s.vZoom * (2 * zOmega);
          s.vZoom += aZoom * hDt;
          s.camZoom += s.vZoom * hDt;
        }

        const tiltTarget =
          curProfile.camera.panTiltDeg === 0
            ? 0
            : Math.max(
                -curProfile.camera.panTiltDeg,
                Math.min(curProfile.camera.panTiltDeg, -s.vx * 0.00046)
              );
        s.camTilt += (tiltTarget - s.camTilt) * (1 - Math.exp(-dt * 9.5));
      }

      if (world) {
        // CRITICAL: translate3d MUST be rightmost so (camX, camY) moves to viewport origin FIRST,
        // then scale & rotate pivot around viewport center with 0.0px lever-arm drift at any coordinate!
        world.style.transform = curReduced
          ? `translate3d(${(-s.camX).toFixed(2)}px, ${(-s.camY).toFixed(2)}px, 0)`
          : `scale(${s.camZoom.toFixed(4)}) rotate(${s.camTilt.toFixed(3)}deg) translate3d(${(-s.camX).toFixed(2)}px, ${(-s.camY).toFixed(2)}px, 0)`;
      }

      // Continuous 1:1 distance-locked 3D fly-up arc + silk row-by-row spring stagger
      const safeW = Math.max(1, w);
      const safeH = Math.max(1, h);
      const staggerK = curProfile.camera.rowStaggerFactor;

      panelCacheRef.current.forEach((panel, idx) => {
        const node = worldNodesRef.current[idx];
        const isActive = idx === camPos.index;
        const neighborStr = String(!isActive);
        if (panel.el.dataset.neighbor !== neighborStr) {
          panel.el.dataset.neighbor = neighborStr;
          panel.el.setAttribute('aria-hidden', neighborStr);
        }

        if (node) {
          const isRibbon = panel.block.archetype === 'horizontal-ribbon';
          const refX = isRibbon ? (isActive ? s.camX : node.entryX) : node.cx;
          const dx = (refX - s.camX) / safeW;
          const dy = (node.cy - s.camY) / safeH;
          const dist = isActive
            ? Math.hypot(dx * 0.65, dy)
            : Math.hypot(dx * 1.35, dy);

          if (curReduced) {
            panel.el.style.opacity = isActive ? '1' : '0';
            panel.el.style.transform = isRibbon
              ? 'translate3d(0, -50%, 0)'
              : 'translate3d(-50%, -50%, 0)';
          } else {
            const fadeT = smoothstepRange(0.18, 0.94, dist);
            const depthT = smoothstepRange(0.12, 0.95, dist);
            const neighborCap = isRibbon ? 0.14 : 0.34;
            const opacity = isActive
              ? Math.max(0.66, 1 - smoothstepRange(0.32, 1.05, dist) * 0.34)
              : Math.max(0, Math.min(neighborCap, (1 - fadeT) * neighborCap));
            // Keep scale=1 on horizontal-ribbon (left-anchored) so tracking never drifts sideways
            const scale = isRibbon ? 1 : 1 - depthT * 0.09;
            const tz = isRibbon ? -depthT * 45 : -depthT * 72;
            const rotX = Math.max(-6, Math.min(6, dy * 7));
            const anchorTx = isRibbon ? '0' : '-50%';

            panel.el.style.opacity = opacity.toFixed(3);
            panel.el.style.transform = `translate3d(${anchorTx}, -50%, ${tz.toFixed(1)}px) rotateX(${rotX.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
          }

          // Row-by-row velocity-coupled silk spring stagger (always spreads trailing rows, never compresses!)
          if (!curReduced && panel.rows.length > 1) {
            const rowCount = panel.rows.length;
            for (let r = 0; r < rowCount; r++) {
              const lagIdx = s.vy >= 0 ? r : rowCount - 1 - r;
              const targetRowY = Math.max(
                -22,
                Math.min(30, s.vy * 0.015 * lagIdx * staggerK)
              );
              const nextY = followLevel(panel.rowY[r], targetRowY, dt, 0.045, 0.14);
              panel.rowY[r] = Math.abs(nextY) < 0.08 ? 0 : nextY;
              panel.rows[r].style.transform = `translate3d(0, ${panel.rowY[r].toFixed(2)}px, 0)`;
            }
          }
        }

        if (isActive || panel.lastWl[0] !== 1) {
          applyWordGlow(panel, wordPos.time, isActive, curReduced);
        }
      });

      // Track live normalized vocal focus position for the WebGL backlit projector
      if (w > 0 && h > 0) {
        const targetFx = Math.min(0.84, Math.max(0.16, 0.5 + (wordOffsetX * s.camZoom) / w));
        const targetFy = Math.min(0.82, Math.max(0.18, 0.5 + (wordOffsetY * s.camZoom) / h));
        const fLerp = snapNow ? 1 : 1 - Math.exp(-dt * curProfile.camera.followSpeed);
        s.focusX += (targetFx - s.focusX) * fLerp;
        s.focusY += (targetFy - s.focusY) * fLerp;
      }

      // Update GPU WebGL volumetric fluid aura shader
      const renderer = auraRendererRef.current;
      if (renderer && auraCanvas) {
        const cw = auraCanvas.clientWidth || w || window.innerWidth;
        const ch = auraCanvas.clientHeight || h || window.innerHeight;
        renderer.render({
          timeSec: now * 0.001,
          width: cw,
          height: ch,
          panX: s.camX,
          panY: s.camY,
          focusX: s.focusX,
          focusY: s.focusY,
          bg1: curProfile.colors.bg1Unit,
          bg2: curProfile.colors.bg2Unit,
          colorA: [
            curProfile.colors.primaryRgb[0] / 255,
            curProfile.colors.primaryRgb[1] / 255,
            curProfile.colors.primaryRgb[2] / 255,
          ],
          colorB: [
            curProfile.colors.secondaryRgb[0] / 255,
            curProfile.colors.secondaryRgb[1] / 255,
            curProfile.colors.secondaryRgb[2] / 255,
          ],
          colorC: [
            curProfile.colors.chorusColorRgb[0] / 255,
            curProfile.colors.chorusColorRgb[1] / 255,
            curProfile.colors.chorusColorRgb[2] / 255,
          ],
          bass: s.bassEnv * curIntensity,
          mid: s.midEnv * curIntensity,
          high: s.highEnv * curIntensity,
          beat: s.beatEnv * curIntensity,
          downbeat: s.downbeatEnv * curIntensity,
          chorus: s.chorusEnv,
          gap: s.gapEnv,
          swirl: curProfile.shaderSwirl,
          moteStyle: curReduced ? 0 : curProfile.moteStyleId,
          lowPerf: curLowPerf,
        });
      }

      // Counter-parallax colossal watermark driven rigidly from camera position
      if (watermark) {
        const targetWmX = -s.camX * 0.14;
        const targetWmY = -s.camY * 0.14;
        const wLerp = snapNow ? 1 : 1 - Math.exp(-dt * 7.5);
        s.wmX += (targetWmX - s.wmX) * wLerp;
        s.wmY += (targetWmY - s.wmY) * wLerp;
        const targetWmOp =
          0.5 + s.gapEnv * 0.42 + s.chorusEnv * 0.18 + s.midEnv * 0.18 + s.downbeatEnv * 0.14;
        s.wmOpacity += (targetWmOp - s.wmOpacity) * (snapNow ? 1 : 1 - Math.exp(-dt * 5));
        const wmScale = 1 + s.bassEnv * 0.024 + s.gapEnv * 0.035;
        const diag = curProfile.watermark.style === 'diagonal-poster' ? ' rotate(-10deg)' : '';
        watermark.style.transform = curReduced
          ? diag.trim() || 'none'
          : `translate3d(${(s.wmX % Math.max(1, w * 0.65)).toFixed(1)}px, ${(s.wmY % Math.max(1, h * 0.35)).toFixed(1)}px, 0) scale(${wmScale.toFixed(4)})${diag}`;
        watermark.style.opacity = Math.min(1, s.wmOpacity).toFixed(3);
      }

      // Smooth 44-bar audio-reactive waveform scrubber
      const trackEl = waveformTrackRef.current;
      if (trackEl && !scrubbingRef.current) {
        const bars = trackEl.children;
        const barCount = bars.length;
        const durationMs = curTrack?.durationMs || 1;
        const litCount = Math.round((barCount * rawProgress) / durationMs);

        for (let i = 0; i < barCount; i++) {
          const bar = bars[i] as HTMLElement;
          if (s.prevLitCount !== litCount) {
            bar.dataset.lit = String(i < litCount);
          }
          const target =
            liveReactive && !curLowPerf
              ? 0.68 + audio.bands[Math.min(audio.bands.length - 1, i)] / 340 + s.bassEnv * 0.14
              : 1;
          const prevEnv = s.barEnv[i] ?? 1;
          const nextEnv = followLevel(prevEnv, target, dt, 0.028, 0.18);
          s.barEnv[i] = nextEnv;
          bar.style.transform = `scaleY(${Math.min(1.38, nextEnv).toFixed(3)})`;
        }
        s.prevLitCount = litCount;

        if (elapsedRef.current) {
          const sec = Math.floor(rawProgress / 1000);
          if (sec !== s.prevSecond) {
            elapsedRef.current.textContent = formatDuration(rawProgress);
            trackEl.setAttribute('aria-valuenow', String(Math.round(rawProgress)));
            s.prevSecond = sec;
          }
        }
      } else {
        s.prevSecond = -1;
      }

      s.snappedKey = layoutKey;
    };

    const kick = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(loop);
    };

    const loop = (now: number) => {
      rafId = 0;
      drawFrame(now);
      if (isPlayingRef.current || now < simRef.current.settleUntil) {
        rafId = requestAnimationFrame(loop);
      }
    };

    triggerDrawRef.current = () => {
      simRef.current.settleUntil = performance.now() + SETTLE_TAIL_MS;
      drawFrame(performance.now());
      kick();
    };

    const onClock = () => {
      if (!isPlayingRef.current) {
        simRef.current.settleUntil = performance.now() + SETTLE_TAIL_MS;
      }
      kick();
    };

    const unsubscribe = subscribePlaybackClock(onClock);
    drawFrame(performance.now());
    kick();

    return () => {
      unsubscribe();
      triggerDrawRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    triggerDrawRef.current?.();
  }, [isPlaying, profile]);

  const seekToMs = useCallback(
    async (rawTargetMs: number) => {
      const t = trackRef.current;
      const clamped = Math.max(
        0,
        Math.min(t?.durationMs ?? rawTargetMs, Math.round(rawTargetMs))
      );
      syncPlaybackClock({
        progressMs: clamped,
        durationMs: t?.durationMs ?? 1,
        isPlaying: isPlayingRef.current,
        trackId: t?.id ?? null,
        forceSnap: true,
      });
      triggerDrawRef.current?.();
      const api = getElectronAPI();
      if (!api) return;
      const providerApi = activeProvider === 'ytmusic' ? api.ytmusic : api.spotify;
      await providerApi.controlPlayback('seek', clamped);
      window.dispatchEvent(
        new CustomEvent('cleflyric:refresh-playback', { detail: { delayMs: 250 } })
      );
    },
    [activeProvider]
  );

  const handleTransport = useCallback(
    async (action: 'play' | 'pause' | 'next' | 'previous') => {
      const t = trackRef.current;
      if (action === 'play' || action === 'pause') {
        const nextPlaying = action === 'play';
        const liveMs = getLiveProgressMs();
        syncPlaybackClock({
          progressMs: liveMs,
          durationMs: t?.durationMs ?? 1,
          isPlaying: nextPlaying,
          trackId: t?.id ?? null,
          forceSnap: true,
        });
        useCleflyricStore.setState((s) => ({
          playback: {
            ...s.playback,
            isPlaying: nextPlaying,
            progressMs: liveMs,
            timestamp: Date.now(),
          },
        }));
      }
      const api = getElectronAPI();
      if (!api) return;
      const providerApi = activeProvider === 'ytmusic' ? api.ytmusic : api.spotify;
      await providerApi.controlPlayback(action);
      window.dispatchEvent(
        new CustomEvent('cleflyric:refresh-playback', {
          detail: { delayMs: action === 'next' || action === 'previous' ? 400 : 500 },
        })
      );
    },
    [activeProvider]
  );

  const seekFromPointerX = useCallback(
    (clientX: number, commit: boolean) => {
      const el = waveformTrackRef.current;
      const t = trackRef.current;
      if (!el || !t || t.durationMs <= 0) return;
      const rect = el.getBoundingClientRect();
      const frac = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
      const targetMs = frac * t.durationMs;
      if (elapsedRef.current) {
        elapsedRef.current.textContent = formatDuration(targetMs);
      }
      if (commit) {
        void seekToMs(targetMs);
      }
    },
    [seekToMs]
  );

  const handleWaveformPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    scrubbingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromPointerX(e.clientX, false);
  };

  const handleWaveformPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    seekFromPointerX(e.clientX, false);
  };

  const handleWaveformPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    seekFromPointerX(e.clientX, true);
  };

  const stageVars = useMemo<CSSProperties>(() => {
    const [pR, pG, pB] = profile.colors.primaryRgb;
    const [gR, gG, gB] = profile.colors.glowRgb;
    const [iR, iG, iB] = profile.colors.inkRgb;
    const [sR, sG, sB] = profile.colors.strokeRgb;
    const [hR, hG, hB] = profile.colors.heroInkRgb;
    return {
      '--st-left': `${left}px`,
      '--st-bg-1': profile.colors.bg1,
      '--st-bg-2': profile.colors.bg2,
      '--st-ink': profile.colors.ink,
      '--st-ink-rgb': `${iR}, ${iG}, ${iB}`,
      '--st-stroke-rgb': `${sR}, ${sG}, ${sB}`,
      '--st-hero-rgb': `${hR}, ${hG}, ${hB}`,
      '--st-glow-rgb': `${gR}, ${gG}, ${gB}`,
      '--st-glow-soft': `rgba(${pR}, ${pG}, ${pB}, 0.22)`,
      '--st-body-font': profile.fontPairing.bodyFont,
      '--st-hero-font': profile.fontPairing.heroFont,
      '--st-outline-font': profile.fontPairing.outlineFont,
      '--st-stroke-w': `${profile.fontPairing.strokeWidthEm}em`,
    } as CSSProperties;
  }, [left, profile]);

  return (
    <div
      className="st-stage"
      data-low-perf={performanceMode === 'low'}
      data-reduced-motion={reducedMotion}
      data-personality={profile.personality}
      style={stageVars}
    >
      {/* Layer 0: GPU WebGL Volumetric Fluid Light Field */}
      <canvas ref={auraCanvasRef} className="st-aura-canvas" aria-hidden="true" />

      {/* Layer 1: Colossal Counter-Parallax Ghost Watermark */}
      <div
        ref={watermarkRef}
        className="st-watermark"
        data-style={profile.watermark.style}
        aria-hidden="true"
      >
        <div className="st-watermark-main">{profile.watermark.primary}</div>
        {profile.watermark.style === 'stacked-duotone' && (
          <div className="st-watermark-sub">{profile.watermark.secondary}</div>
        )}
      </div>

      {/* Subtle organic grain */}
      <div className="st-grain" aria-hidden="true" />

      {/* Layer 2: 3D Perspective Infinite Camera World */}
      <div
        className="st-viewport"
        ref={viewRef}
        style={{
          top: hideHud || miniPlayer ? '5%' : 'max(84px, 8%)',
          bottom: showPlayer ? 'max(96px, 15%)' : '6%',
        }}
      >
        <div ref={worldRef} className="st-world">
          {visible.map((block) => (
            <div
              key={block.index}
              className="st-block"
              data-index={block.index}
              data-archetype={block.archetype}
              data-neighbor={block.index !== index}
              aria-hidden={block.index !== index}
            >
              {block.rows.map((row, i) => (
                <div key={i} className="st-row" data-kind={row.kind}>
                  {row.words.map((word, wi) => (
                    <span
                      key={`${word.startMs}-${wi}`}
                      className="st-word"
                      data-outline={word.outline ? 'true' : 'false'}
                      data-hero-font={word.heroFont ? 'true' : 'false'}
                      data-italic={word.italic ? 'true' : 'false'}
                      onClick={(e) => {
                        e.stopPropagation();
                        void seekToMs(word.startMs - lyricOffsetMs);
                      }}
                    >
                      {word.text}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
        {!blocks.length && track && (
          <div className="st-track">
            <strong>{track.title}</strong>
            <span>{track.artist}</span>
          </div>
        )}
      </div>

      {/* Layer 3: Ultra-Minimal Smoky Cinema Player Capsule */}
      {showPlayer && track && (
        <div
          className="st-player"
          data-dim={hideHud}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {track.albumArtUrl ? (
            <img src={track.albumArtUrl} alt={track.album} className="st-cover" />
          ) : (
            <div className="st-cover" />
          )}
          <div className="st-details">
            <strong>{track.title}</strong>
            <span>{track.artist}</span>
          </div>
          <div className="st-controls">
            <button
              type="button"
              aria-label="Previous track"
              title="Previous"
              onClick={() => void handleTransport('previous')}
            >
              <SkipBack className="h-3.5 w-3.5 fill-current" />
            </button>
            <button
              type="button"
              aria-label={isPlaying ? 'Pause' : 'Play'}
              title={isPlaying ? 'Pause' : 'Play'}
              onClick={() => void handleTransport(isPlaying ? 'pause' : 'play')}
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current translate-x-[0.5px]" />
              )}
            </button>
            <button
              type="button"
              aria-label="Next track"
              title="Next"
              onClick={() => void handleTransport('next')}
            >
              <SkipForward className="h-3.5 w-3.5 fill-current" />
            </button>
            <button
              type="button"
              aria-label={windowState.isFullScreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={windowState.isFullScreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
              onClick={() => void toggleFullscreen()}
            >
              {windowState.isFullScreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
          <div className="st-progress">
            <span ref={elapsedRef}>0:00</span>
            <div
              ref={waveformTrackRef}
              role="slider"
              aria-label="Seek track"
              aria-valuemin={0}
              aria-valuemax={track.durationMs}
              aria-valuenow={Math.round(getLiveProgressMs())}
              tabIndex={0}
              onPointerDown={handleWaveformPointerDown}
              onPointerMove={handleWaveformPointerMove}
              onPointerUp={handleWaveformPointerUp}
              onPointerCancel={() => {
                scrubbingRef.current = false;
                if (elapsedRef.current) {
                  elapsedRef.current.textContent = formatDuration(getLiveProgressMs());
                }
              }}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                e.stopPropagation();
                void seekToMs(getLiveProgressMs() + (e.key === 'ArrowRight' ? 5000 : -5000));
              }}
              className="st-waveform"
            >
              {profile.waveformSeed.map((height, i) => (
                <span key={i} style={{ height }} />
              ))}
            </div>
            <span>{formatDuration(track.durationMs)}</span>
          </div>
        </div>
      )}
    </div>
  );
});
