import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  extractYouTubeVideoId,
  YouTubeVideoBackdrop,
} from '@/components/visuals/YouTubeVideoBackdrop';
import { SIDEBAR_GUTTER, useSidebarMetrics } from '@/hooks/useSidebarMetrics';
import { useSyncedLyricIndex } from '@/hooks/useSyncedLyricIndex';
import { getElectronAPI } from '@/services/electronBridge';
import { selectShouldHideFullscreenHud, useCleflyricStore } from '@/store/useCleflyricStore';
import { audioEngine } from '@/utils/audioAnalyser';
import {
  EDGE_BEAM_GRADIENT,
  HOLLOW_RING_MASK,
  resolveEdgeColors,
  resolveEdgeLightParams,
  type Rgb,
} from '@/utils/edgeLight';
import { LYRIC_LOOKAHEAD_MS } from '@/utils/lyricTimeline';
import { getLiveProgressMs } from '@/utils/playbackClock';
import { getBeatState, getSongBpm, getTapBeatOverride } from '@/utils/starBeat';

type WordVisual =
  | { kind: 'glyph'; key: string; path: string }
  | { kind: 'emoji'; key: string; emoji: string };

interface TimedWord {
  id: string;
  text: string;
  cleanKey: string;
  visual: WordVisual | null;
  isHero: boolean;
  startMs: number;
  durationSec: number;
  lineTimeMs: number;
  lineEndMs: number;
  lineIndex: number;
  wordIndex: number;
}

interface WarpStreak {
  angle: number;
  dist: number;
  speed: number;
  len: number;
  alpha: number;
  width: number;
}

interface WordNodeRefs {
  root: HTMLDivElement | null;
  crisp: HTMLSpanElement | null;
  glow: HTMLSpanElement | null;
  softBlur: HTMLSpanElement | null;
  trails: Array<HTMLSpanElement | null>;
}

interface TargetCameraState {
  pos: number;
  inGap: boolean;
  activeIdx: number;
}

const STAGGER_PATTERN = [-1.05, 0.96, -0.78, 1.12, -0.92, 0.72, -0.64, 0.88] as const;

const INSTRUMENTAL_GAP_MS = 2400;

const MONOCHROME_GLYPHS: ReadonlyArray<{ key: string; words: readonly string[]; path: string }> = [
  {
    key: 'moon',
    words: ['tonight', 'night', 'midnight', 'moon', 'dark', 'darkness'],
    path: 'M20.9 15.2A9.9 9.9 0 0 1 8.6 2.4 10.2 10.2 0 1 0 21.6 15Z',
  },
  {
    key: 'music',
    words: ['music', 'song', 'songs', 'beat', 'melody', 'rhythm', 'sing', 'singing'],
    path: 'M9 5 21 2v14c0 4.4-7 5.4-7 1.4 0-2.2 2.4-3.6 4.5-3.4V7L11.5 9v10c0 4.4-7.5 5.4-7.5 1.4 0-2.3 2.7-3.8 5-3.4Z',
  },
  {
    key: 'loud',
    words: [
      'loud',
      'louder',
      'sound',
      'sounds',
      'noise',
      'voice',
      'scream',
      'shout',
      'hear',
      'listen',
      'echo',
    ],
    path: 'M3 9v6h4l5 5V4L7 9H3Zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02ZM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77Z',
  },
  {
    key: 'wish',
    words: ['wish', 'wishing', 'magic', 'wonder', 'dream', 'dreams', 'dreaming', 'hope'],
    path: 'M12 2c.35 3.45 2.55 5.65 6 6-3.45.35-5.65 2.55-6 6-.35-3.45-2.55-5.65-6-6 3.45-.35 5.65-2.55 6-6ZM6 14c.2 1.9 1.4 3.1 3.3 3.3-1.9.2-3.1 1.4-3.3 3.3-.2-1.9-1.4-3.1-3.3-3.3 1.9-.2 3.1-1.4 3.3-3.3Zm13-1c.15 1.45 1.05 2.35 2.5 2.5-1.45.15-2.35 1.05-2.5 2.5-.15-1.45-1.05-2.35-2.5-2.5 1.45-.15 2.35-1.05 2.5-2.5Z',
  },
  {
    key: 'crowd',
    words: ['crowd', 'people', 'everyone', 'everybody', 'friends', 'strangers'],
    path: 'M12 6.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Zm-6 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm12 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM7.5 19v-1.2c0-2.5 2.02-4.3 4.5-4.3s4.5 1.8 4.5 4.3V19h-9Zm-6.5 0v-1c0-1.93 1.57-3.5 3.5-3.5.78 0 1.5.26 2.08.7-.68.84-1.08 1.9-1.08 3.05V19H1Zm17.5 0v-.75c0-1.15-.4-2.21-1.08-3.05.58-.44 1.3-.7 2.08-.7 1.93 0 3.5 1.57 3.5 3.5v1h-4.5Z',
  },
  {
    key: 'together',
    words: ['together', 'both', 'closer', 'close', 'beside', 'couple', 'each'],
    path: 'M8.5 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm7 1.5a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2ZM2.5 19.5V18c0-2.76 2.69-5 6-5s6 2.24 6 5v1.5h-12Zm13.2-5.3c.65-.13 1.3-.2 1.9-.2 2.65 0 4.4 1.8 4.4 4v1.5h-5.8V18c0-1.45-.58-2.78-1.5-3.8Z',
  },
  {
    key: 'dance',
    words: ['dance', 'dancing', 'danced', 'groove', 'sway', 'move', 'floor'],
    path: 'M13.5 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM7.2 7.2l4.8 1.1 3.7-2.2 1.4 2.2-2.9 1.9-.8 3.4 3.4 3.6-1.8 1.9-3.6-3.7-2.1 2.4L6.8 21l-1.9-1.5 2.6-3.3 1.6-2.2.7-3.1-3.1-.7.5-3ZM18.5 10c1.4.8 2.2 2.1 2.2 3.5 0 .7-.2 1.4-.6 2l-1.4-.8c.2-.4.4-.8.4-1.2 0-.9-.5-1.7-1.4-2.2l.8-1.3Z',
  },
  {
    key: 'time',
    words: ['time', 'forever', 'always', 'never', 'wait', 'waiting', 'moment', 'clock', 'hours', 'seconds'],
    path: 'M4 2h16v3h-1c0 3.5-2.4 5.5-5 7 2.6 1.5 5 3.5 5 7h1v3H4v-3h1c0-3.5 2.4-5.5 5-7-2.6-1.5-5-3.5-5-7H4Zm4 3c0 2.1 1.8 4 4 5.2C14.2 9 16 7.1 16 5Z',
  },
  {
    key: 'eye',
    words: ['eye', 'eyes', 'look', 'looking', 'see', 'seeing', 'watch', 'stare'],
    path: 'M.5 12S5 4 12 4s11.5 8 11.5 8S19 20 12 20 .5 12 .5 12Zm11.5-5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
  },
  {
    key: 'speak',
    words: ['tell', 'say', 'saying', 'speak', 'talk', 'talking', 'whisper', 'whispers', 'words', 'secret'],
    path: 'M5 2h14a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-7l-6 4v-4H5a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z',
  },
  {
    key: 'home',
    words: ['home', 'house', 'door', 'room', 'city', 'street'],
    path: 'm1 11 11-9 11 9-2 2-2-1.6V22h-5v-7h-4v7H5V11.4L3 13Z',
  },
  {
    key: 'up',
    words: ['up', 'rise', 'rising', 'high', 'higher', 'above'],
    path: 'M12 2.5 3.5 11h5.2v9.5a1 1 0 0 0 1 1h4.6a1 1 0 0 0 1-1V11h5.2L12 2.5Z',
  },
  {
    key: 'down',
    words: ['down', 'fall', 'falling', 'fell', 'low', 'deep', 'deeper'],
    path: 'M12 21.5 20.5 13h-5.2V3.5a1 1 0 0 0-1-1H9.7a1 1 0 0 0-1 1V13H3.5L12 21.5Z',
  },
  {
    key: 'fly',
    words: ['fly', 'flying', 'away', 'gone', 'leave', 'leaving', 'lost', 'escape'],
    path: 'm2 10 20-8-6 20-5-7 7-9-9 7Z',
  },
  {
    key: 'mind',
    words: ['head', 'mind', 'think', 'thinking', 'thinkin', 'memory', 'memories', 'remember', 'forget'],
    path: 'M11 4C9 1 5 2 5 5 2 5 1 8 3 10c-3 2-2 6 1 7-1 3 2 5 5 4l2-2Zm2 0c2-3 6-2 6 1 3 0 4 3 2 5 3 2 2 6-1 7 1 3-2 5-5 4l-2-2Z',
  },
  {
    key: 'phone',
    words: ['phone', 'call', 'calling', 'ring', 'ringing'],
    path: 'M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2Z',
  },
  {
    key: 'hand',
    words: ['hand', 'hands', 'hold', 'holding', 'touch', 'feel', 'feeling', 'reach'],
    path: 'M12 2a1.5 1.5 0 0 1 1.5 1.5V11h1V5a1.5 1.5 0 0 1 3 0v6.5h1V8a1.5 1.5 0 0 1 3 0v7.5a6.5 6.5 0 0 1-6.5 6.5h-2a6.5 6.5 0 0 1-5.4-2.9l-3.2-4.8a1.6 1.6 0 0 1 2.5-1.9L9 14V4.5a1.5 1.5 0 0 1 3 0V11h.5V3.5A1.5 1.5 0 0 1 12 2Z',
  },
  {
    key: 'world',
    words: ['world', 'earth', 'globe', 'planet', 'everywhere'],
    path: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.9 6h-3.1a14 14 0 0 0-1.3-3.6A8 8 0 0 1 18.9 8ZM12 4.1c.8 1 1.4 2.4 1.8 3.9h-3.6c.4-1.5 1-2.9 1.8-3.9ZM4.1 12c0-.7.1-1.3.2-2h3.4a16 16 0 0 0 0 4H4.3a8 8 0 0 1-.2-2Zm1 4h3.1c.3 1.3.7 2.5 1.3 3.6A8 8 0 0 1 5.1 16Zm3.1-8H5.1a8 8 0 0 1 4.4-3.6C8.9 5.5 8.5 6.7 8.2 8Zm3.8 11.9c-.8-1-1.4-2.4-1.8-3.9h3.6c-.4 1.5-1 2.9-1.8 3.9Zm2.3-5.9H9.7a14 14 0 0 1 0-4h4.6a14 14 0 0 1 0 4Zm.2 5.6c.6-1.1 1-2.3 1.3-3.6h3.1a8 8 0 0 1-4.4 3.6Zm1.8-5.6a16 16 0 0 0 0-4h3.4a8 8 0 0 1 0 4h-3.4Z',
  },
  {
    key: 'star',
    words: ['star', 'stars', 'sky', 'shine', 'shining'],
    path: 'm12 2 2.9 6.3L22 9.2l-5 4.8 1.2 7L12 17.6 5.8 21 7 14l-5-4.8 7.1-.9Z',
  },
  {
    key: 'rain',
    words: ['rain', 'raining', 'cry', 'crying', 'tears', 'tear'],
    path: 'M12 1C9 6 4 11 4 15a8 8 0 0 0 16 0c0-4-5-9-8-14Z',
  },
  {
    key: 'sun',
    words: ['sun', 'sunlight', 'light', 'lights', 'bright', 'morning', 'dawn'],
    path: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5 1.2 3h-2.4L12 2Zm0 20-1.2-3h2.4L12 22ZM2 12l3-1.2v2.4L2 12Zm20 0-3 1.2v-2.4L22 12ZM4.9 4.9l2.9 1.3-1.6 1.6-1.3-2.9Zm14.2 14.2-2.9-1.3 1.6-1.6 1.3 2.9Zm0-14.2-1.3 2.9-1.6-1.6 2.9-1.3ZM4.9 19.1l1.3-2.9 1.6 1.6-2.9 1.3Z',
  },
];

const EMOJI_VISUALS: ReadonlyArray<{ key: string; words: readonly string[]; emoji: string }> = [
  { key: 'heart-fire', words: ['love', 'loving', 'lover', 'heart', 'hearts'], emoji: '❤️‍🔥' },
  { key: 'kiss', words: ['baby', 'kiss', 'kisses', 'lips'], emoji: '💋' },
  {
    key: 'broken',
    words: ['broken', 'break', 'hurt', 'hurts', 'pain', 'ache', 'guilty', 'sorry'],
    emoji: '💔',
  },
  { key: 'fire', words: ['fire', 'burn', 'burning', 'flame', 'flames', 'hot', 'heat'], emoji: '🔥' },
  { key: 'ocean', words: ['ocean', 'wave', 'waves', 'water', 'sea', 'drown', 'swim'], emoji: '🌊' },
  { key: 'rose', words: ['rose', 'roses', 'flower', 'flowers', 'bloom', 'petals'], emoji: '🌹' },
  { key: 'crown', words: ['crown', 'king', 'queen', 'gold', 'golden'], emoji: '👑' },
  { key: 'diamond', words: ['diamond', 'diamonds', 'money', 'rich'], emoji: '💎' },
  { key: 'disco', words: ['party', 'club', 'vibe', 'vibes', 'disco'], emoji: '🪩' },
  { key: 'angel', words: ['angel', 'angels', 'heaven', 'wings'], emoji: '🪽' },
  { key: 'devil', words: ['devil', 'hell', 'wild', 'sin', 'crazy'], emoji: '😈' },
  {
    key: 'zap',
    words: ['fast', 'run', 'running', 'lightning', 'electric', 'rush', 'thunder', 'storm'],
    emoji: '⚡',
  },
  { key: 'car', words: ['drive', 'driving', 'ride', 'riding', 'car', 'highway'], emoji: '🏎️' },
  { key: 'ghost', words: ['ghost', 'ghosts', 'shadow', 'shadows', 'haunt'], emoji: '👻' },
  { key: 'smile', words: ['smile', 'smiling', 'happy', 'laugh', 'joy'], emoji: '😊' },
  { key: 'trophy', words: ['won', 'win', 'winner', 'champion'], emoji: '🏆' },
  { key: 'butterfly', words: ['butterfly', 'butterflies', 'free', 'freedom'], emoji: '🦋' },
  { key: 'cold', words: ['cold', 'freeze', 'frozen', 'snow', 'winter'], emoji: '❄️' },
  { key: 'wine', words: ['wine', 'drink', 'drinking', 'drunk', 'champagne'], emoji: '🍷' },
  { key: 'sparkles', words: ['karma', 'fate', 'destiny', 'soul', 'spirit'], emoji: '✨' },
];

const KEYWORD_VISUAL_MAP: Map<string, WordVisual> = (() => {
  const map = new Map<string, WordVisual>();
  for (const entry of MONOCHROME_GLYPHS) {
    const visual: WordVisual = { kind: 'glyph', key: entry.key, path: entry.path };
    for (const word of entry.words) {
      map.set(word, visual);
    }
  }
  for (const entry of EMOJI_VISUALS) {
    const visual: WordVisual = { kind: 'emoji', key: entry.key, emoji: entry.emoji };
    for (const word of entry.words) {
      if (!map.has(word)) {
        map.set(word, visual);
      }
    }
  }
  return map;
})();

function getWordVisual(cleanKey: string): WordVisual | null {
  return KEYWORD_VISUAL_MAP.get(cleanKey) ?? null;
}

function getWordStagger(wordIdx: number): number {
  return STAGGER_PATTERN[Math.abs(wordIdx) % STAGGER_PATTERN.length];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smootherstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function computeTargetCameraPos(wordTimeline: TimedWord[], effectiveMs: number): TargetCameraState {
  if (wordTimeline.length === 0) {
    return { pos: -1.8, inGap: true, activeIdx: -1 };
  }

  let lo = 0;
  let hi = wordTimeline.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (wordTimeline[mid].startMs <= effectiveMs) lo = mid + 1;
    else hi = mid;
  }
  const idx = lo - 1;

  if (idx < 0) {
    const leadMs = wordTimeline[0].startMs - effectiveMs;
    if (leadMs > INSTRUMENTAL_GAP_MS) {
      return { pos: -1.8, inGap: true, activeIdx: -1 };
    }
    const u = clamp(1 - leadMs / INSTRUMENTAL_GAP_MS, 0, 1);
    return { pos: -1.6 + 1.6 * smoothstep(0, 1, u), inGap: false, activeIdx: -1 };
  }

  const cur = wordTimeline[idx];
  const next = wordTimeline[idx + 1];
  if (
    effectiveMs > cur.lineEndMs + INSTRUMENTAL_GAP_MS &&
    (!next || next.startMs - effectiveMs > INSTRUMENTAL_GAP_MS)
  ) {
    return { pos: idx + 0.25, inGap: true, activeIdx: idx };
  }

  const wordSpanMs =
    next && next.startMs - cur.startMs < 3500
      ? Math.max(110, next.startMs - cur.startMs)
      : Math.max(200, cur.durationSec * 1000);
  const moveStartMs = next
    ? Math.max(
        cur.startMs + Math.min(cur.durationSec * 1000 * 0.66, 920),
        next.startMs - Math.min(wordSpanMs * 0.36, 480)
      )
    : cur.lineEndMs;

  if (effectiveMs <= moveStartMs) {
    const t = clamp((effectiveMs - cur.startMs) / Math.max(80, moveStartMs - cur.startMs), 0, 1);
    return { pos: idx + 0.14 * t, inGap: false, activeIdx: idx };
  }

  if (next) {
    const t = clamp((effectiveMs - moveStartMs) / Math.max(80, next.startMs - moveStartMs), 0, 1);
    return { pos: idx + 0.14 + 0.86 * smootherstep(t), inGap: false, activeIdx: idx };
  }

  return { pos: idx + 0.14, inGap: false, activeIdx: idx };
}

function getMaxAhead(performanceMode: 'high' | 'balanced' | 'low'): number {
  if (performanceMode === 'low') return 2;
  return 3;
}

function applyWordTransforms(params: {
  nodes: Map<string, WordNodeRefs>;
  wordById: Map<string, TimedWord>;
  camPos: number;
  camVel: number;
  inGap: boolean;
  stageW: number;
  stageH: number;
  reducedMotion: boolean;
  performanceMode: 'high' | 'balanced' | 'low';
}): void {
  const { nodes, wordById, camPos, camVel, inGap, stageW, stageH, reducedMotion, performanceMode } =
    params;
  const maxAhead = getMaxAhead(performanceMode);

  for (const [id, refs] of nodes) {
    const root = refs.root;
    if (!root) continue;
    const word = wordById.get(id);
    if (!word) {
      root.style.opacity = '0';
      root.style.visibility = 'hidden';
      root.style.pointerEvents = 'none';
      if (refs.glow) refs.glow.style.opacity = '0';
      continue;
    }

    const d = word.wordIndex - camPos;
    if (inGap || d < -1.35 || d > maxAhead + 0.8) {
      root.style.opacity = '0';
      root.style.visibility = 'hidden';
      root.style.pointerEvents = 'none';
      if (refs.glow) refs.glow.style.opacity = '0';
      continue;
    }

    if (reducedMotion) {
      if (d > -0.5 && d < 0.5) {
        const heroScale = word.isHero ? 1.05 : 1;
        root.style.visibility = 'visible';
        root.style.transform = `translate3d(0px, 0px, 0) scale(${heroScale.toFixed(4)})`;
        root.style.opacity = (1 - Math.abs(d) * 0.25).toFixed(3);
        root.style.zIndex = '40';
        root.style.pointerEvents = 'auto';
        if (refs.glow) {
          const g = clamp(1 - Math.abs(d) * 1.8, 0, 1) * (word.isHero ? 0.85 : 0.72);
          refs.glow.style.opacity = g.toFixed(3);
          refs.glow.style.transform = 'scale(1.02)';
        }
      } else if (d >= 0.5 && d <= 1.5) {
        root.style.visibility = 'visible';
        root.style.transform = `translate3d(0px, ${(-stageH * 0.08).toFixed(1)}px, 0) scale(0.56)`;
        root.style.opacity = '0.55';
        root.style.zIndex = '20';
        root.style.pointerEvents = 'none';
        if (refs.glow) refs.glow.style.opacity = '0';
      } else {
        root.style.opacity = '0';
        root.style.visibility = 'hidden';
        root.style.pointerEvents = 'none';
        if (refs.glow) refs.glow.style.opacity = '0';
      }
      if (refs.crisp) refs.crisp.style.opacity = '1';
      if (refs.softBlur) refs.softBlur.style.opacity = '0';
      for (const trail of refs.trails) {
        if (trail) trail.style.opacity = '0';
      }
      continue;
    }

    const stagger = getWordStagger(word.wordIndex);
    const heroBoost = word.isHero ? 1 + 0.07 * (1 - smoothstep(0, 1.2, Math.abs(d))) : 1;
    const arrival = d >= 0 ? 1 - smoothstep(0, 1.15, d) : 1 - smoothstep(0, 0.32, -d);
    const glowPeak = Math.pow(clamp(arrival, 0, 1), 1.2) * (word.isHero ? 0.98 : 0.86);
    if (refs.glow) {
      refs.glow.style.opacity = glowPeak.toFixed(3);
      refs.glow.style.transform = `scale(${(1 + glowPeak * 0.055).toFixed(3)})`;
    }
    root.style.visibility = 'visible';

    if (d >= 0) {
      // Approaching continuously from upper horizon to center focal plane
      const scale = (1 / (1 + d * 0.78)) * heroBoost;
      const arc = Math.sin(Math.min(1, d / 3.6) * Math.PI * 0.82) * smoothstep(0, 0.72, d);
      const xPx = stagger * stageW * 0.112 * arc;
      const yPx = stageH * (0.015 - (d / (1 + d * 0.23)) * 0.132);
      const rotX = Math.min(11, d * 2.8);
      const farFade = 1 - smoothstep(maxAhead - 0.65, maxAhead + 0.55, d);
      const opacity = clamp((1 / (1 + d * 0.42)) * farFade, 0, 1);

      root.style.transform = `translate3d(${xPx.toFixed(2)}px, ${yPx.toFixed(2)}px, 0) rotateX(${rotX.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      root.style.opacity = opacity.toFixed(3);
      root.style.zIndex = String(Math.max(1, Math.round(40 - d * 8)));
      root.style.pointerEvents = d < 0.38 ? 'auto' : 'none';

      const dofMix = performanceMode === 'low' ? 0 : smoothstep(2.1, 3.6, d) * 0.42;
      if (refs.crisp) {
        refs.crisp.style.opacity = (1 - dofMix * 0.45).toFixed(3);
      }
      if (refs.softBlur) {
        refs.softBlur.style.opacity = (dofMix * 0.55).toFixed(3);
        refs.softBlur.style.transform = 'translate3d(0, 0, 0)';
      }
      for (const trail of refs.trails) {
        if (trail) trail.style.opacity = '0';
      }
    } else {
      // Crisp, luminous fly-past exit above the artist/title signature lane
      const p = -d;
      const scale = (1 + Math.pow(p, 1.32) * 1.15) * heroBoost;
      const xPx = stagger * stageW * 0.135 * Math.pow(p, 1.2);
      const yPx = stageH * (0.015 + 0.075 * Math.pow(p, 1.25));
      const rotX = -Math.min(8, p * 8.5);
      const opacity = Math.max(0, 1 - smoothstep(0.03, 0.56, p));

      root.style.transform = `translate3d(${xPx.toFixed(2)}px, ${yPx.toFixed(2)}px, 0) rotateX(${rotX.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      root.style.opacity = opacity.toFixed(3);
      root.style.zIndex = '50';
      root.style.pointerEvents = 'none';

      if (performanceMode !== 'low') {
        const speedBoost = clamp(0.68 + Math.abs(camVel) * 0.24, 0.68, 1.28);
        const smear = clamp(smoothstep(0.02, 0.34, p) * speedBoost, 0, 1);

        if (refs.crisp) {
          refs.crisp.style.opacity = (1 - smear * 0.72).toFixed(3);
        }
        if (refs.softBlur) {
          refs.softBlur.style.opacity = (smear * 0.82).toFixed(3);
          refs.softBlur.style.transform = `translate3d(${(-stagger * 10 * smear).toFixed(1)}px, ${(-5 * smear).toFixed(1)}px, 0) scaleX(${(1 + smear * 0.12).toFixed(3)})`;
        }
        for (let i = 0; i < refs.trails.length; i++) {
          const trail = refs.trails[i];
          if (!trail) continue;
          const step = i + 1;
          const baseAlpha = step === 1 ? 0.38 : step === 2 ? 0.22 : 0.11;
          trail.style.opacity = (smear * baseAlpha).toFixed(3);
          trail.style.transform = `translate3d(${(-stagger * 24 * step * smear).toFixed(1)}px, ${(-12 * step * smear).toFixed(1)}px, 0) scale(${(1 - step * 0.05 * smear).toFixed(3)}) scaleX(${(1 + step * 0.08 * smear).toFixed(3)})`;
        }
      } else {
        if (refs.crisp) refs.crisp.style.opacity = '1';
        if (refs.softBlur) refs.softBlur.style.opacity = '0';
        for (const trail of refs.trails) {
          if (trail) trail.style.opacity = '0';
        }
      }
    }
  }
}

function renderWordContent(word: TimedWord, isGhost: boolean) {
  const visual = word.visual;
  return (
    <>
      <span>{word.text}</span>
      {visual?.kind === 'glyph' && (
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="currentColor"
          className={`ml-[0.22em] inline-block h-[0.76em] w-[0.76em] shrink-0 text-current ${
            isGhost
              ? ''
              : 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.88)] drop-shadow-[0_6px_18px_rgba(0,0,0,0.52)]'
          }`}
        >
          <path fillRule="evenodd" d={visual.path} />
        </svg>
      )}
      {visual?.kind === 'emoji' && (
        <span
          aria-hidden="true"
          className={`ml-[0.2em] inline-block text-[0.74em] leading-none align-[-0.04em] ${
            isGhost ? 'opacity-50' : 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]'
          }`}
        >
          {visual.emoji}
        </span>
      )}
    </>
  );
}

const WORD_FONT_STYLE: CSSProperties = {
  fontSize: 'clamp(2.4rem, 6.2vw, 4.8rem)',
};

const WORD_TEXT_SHADOW =
  '0 2px 6px rgba(0,0,0,0.92), 0 6px 20px rgba(0,0,0,0.72), 0 16px 42px rgba(0,0,0,0.52), 0 0 16px rgba(255,255,255,0.20)';

type RgbNorm = [number, number, number];

function hexToRgbNorm(hex: string, fallback: RgbNorm): RgbNorm {
  const clean = (hex || '').replace('#', '').trim();
  if (clean.length !== 6) return fallback;
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return fallback;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function upgradeArtworkUrl(url: string): string | null {
  if (!url) return null;
  let upgraded = url;
  if (/lh3\.googleusercontent\.com|yt3\.ggpht\.com/i.test(url)) {
    if (/=w\d+-h\d+[^&?]*/i.test(url)) {
      upgraded = url.replace(/=w\d+-h\d+[^&?]*/i, '=w1200-h1200-l90-rj');
    } else if (/=s\d+[^&?]*/i.test(url)) {
      upgraded = url.replace(/=s\d+[^&?]*/i, '=s1200-l90-rj');
    }
  } else if (/i\.scdn\.co\/image\//i.test(url)) {
    upgraded = url.replace(/ab67616d0000(?:1e02|4851)/i, 'ab67616d0000b273');
  } else if (/mzstatic\.com/i.test(url)) {
    upgraded = url.replace(/\/\d+x\d+bb\./i, '/1200x1200bb.');
  } else if (/i\.ytimg\.com\/vi\/[^/]+\/(?:hqdefault|mqdefault|sddefault)\.jpg/i.test(url)) {
    upgraded = url.replace(/\/(?:hqdefault|mqdefault|sddefault)\.jpg/i, '/maxresdefault.jpg');
  }
  return upgraded !== url ? upgraded : null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

const GLASS_VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

function buildKineticGlassFragSrc(quality: 'high' | 'balanced' | 'low'): string {
  const useCas = quality !== 'low';
  const useBicubic = quality === 'high';
  const prismDispersion = quality === 'high';
  return `
precision highp float;
varying vec2 vUv;

uniform sampler2D uTexPrev;
uniform sampler2D uTexCurr;
uniform float uHasPrev;
uniform float uHasCurr;
uniform float uPrevAspect;
uniform float uCurrAspect;
uniform vec2 uPrevTexSize;
uniform vec2 uCurrTexSize;
uniform float uMix;

uniform vec2 uRes;
uniform float uTime;
uniform float uBass;
uniform float uMid;
uniform float uHigh;
uniform float uBeat;
uniform float uDownbeat;
uniform float uWordPulse;
uniform float uReducedMotion;

uniform vec2 uFlowOffset;
uniform float uFlowPhase;
uniform vec2 uParallax;
uniform float uLyricActive;
uniform float uHudVisible;

uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uAccent;

vec2 coverFit(vec2 uv, float viewAspect, float texAspect, float zoom, float kenBurnsY) {
  vec2 c = (uv - 0.5) / max(zoom, 0.01);
  if (viewAspect > texAspect) {
    float ratio = texAspect / viewAspect;
    float maxShift = max(0.0, 0.5 * (1.0 - ratio / max(zoom, 0.01)));
    // Keep portrait/square covers comfortably framed with gentle breathing (never decapitating faces)
    c.y = c.y * ratio + (0.06 + kenBurnsY * 0.14) * maxShift;
  } else {
    c.x *= viewAspect / texAspect;
  }
  return clamp(c + 0.5, 0.002, 0.998);
}

// Fast 5-tap Catmull-Rom bicubic texture sampler for ultra-crisp 640px-to-4K scaling
vec3 sampleTexBicubic(sampler2D tex, vec2 uv, vec2 texSize) {
  vec2 samplePos = uv * texSize;
  vec2 texPos1 = floor(samplePos - 0.5) + 0.5;
  vec2 f = samplePos - texPos1;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 offset12 = w2 / max(w12, vec2(0.0001));
  vec2 invSize = 1.0 / max(texSize, vec2(1.0));
  vec2 texPos0 = clamp((texPos1 - 1.0) * invSize, vec2(0.002), vec2(0.998));
  vec2 texPos3 = clamp((texPos1 + 2.0) * invSize, vec2(0.002), vec2(0.998));
  vec2 texPos12 = clamp((texPos1 + offset12) * invSize, vec2(0.002), vec2(0.998));
  vec3 result = vec3(0.0);
  result += texture2D(tex, vec2(texPos12.x, texPos0.y)).rgb * (w12.x * w0.y);
  result += texture2D(tex, vec2(texPos0.x, texPos12.y)).rgb * (w0.x * w12.y);
  result += texture2D(tex, vec2(texPos12.x, texPos12.y)).rgb * (w12.x * w12.y);
  result += texture2D(tex, vec2(texPos3.x, texPos12.y)).rgb * (w3.x * w12.y);
  result += texture2D(tex, vec2(texPos12.x, texPos3.y)).rgb * (w12.x * w3.y);
  float wSum = (w12.x * w0.y) + (w0.x * w12.y) + (w12.x * w12.y) + (w3.x * w12.y) + (w12.x * w3.y);
  return clamp(result / max(wSum, 0.0001), 0.0, 1.0);
}

// Silky, low-frequency sculpted flowing crystal glass (calm, velvety, hypnotic)
float flowingGlassHeight(vec2 p, float t, vec2 drift) {
  float motion = 1.0 - uReducedMotion;
  vec2 gp = p - uParallax * 0.020 * motion;
  float ca = cos(0.46);
  float sa = sin(0.46);
  vec2 q = vec2(ca * gp.x - sa * gp.y, sa * gp.x + ca * gp.y);
  float curve = sin(q.y * 1.15 - t * 0.20 + drift.y * 0.45) * 0.28;

  float w1 = sin((q.x + curve) * 1.65 - t * 0.32 + drift.x * 0.50);
  float w2 = sin((q.x * -0.42 + q.y * 0.90) * 2.15 + t * 0.24 + uFlowPhase * 0.18);
  float w3 = cos((q.x * 0.65 - q.y * 0.72) * 2.90 - t * 0.28 + w1 * 0.45);
  return (w1 * 0.52 + w2 * 0.34 + w3 * 0.14) * motion;
}

vec3 sampleFallback(vec2 p, float t) {
  vec3 voidCol = vec3(0.025, 0.020, 0.036);
  vec2 d = uFlowOffset * 0.18;
  vec2 c1 = vec2(-0.36 + sin(t * 0.16 + d.x) * 0.16, 0.20 + cos(t * 0.12 + d.y) * 0.12);
  vec2 c2 = vec2(0.38 + cos(t * 0.13 - d.y) * 0.15, -0.22 + sin(t * 0.11 + d.x) * 0.12);
  vec2 c3 = vec2(sin(t * 0.10) * 0.18, cos(t * 0.14) * 0.14);
  float g1 = exp(-dot(p - c1, p - c1) * 1.45);
  float g2 = exp(-dot(p - c2, p - c2) * 1.50);
  float g3 = exp(-dot(p - c3, p - c3) * 2.10);

  vec3 col = voidCol;
  col += uPrimary * g1 * (0.58 + uBass * 0.14);
  col += uSecondary * g2 * (0.52 + uMid * 0.12);
  col += uAccent * g3 * (0.30 + uBeat * 0.10);
  return col;
}

vec3 sampleArtCrisp(vec2 baseUv, float viewAspect, vec2 offset, vec2 p, float t) {
  float motion = 1.0 - uReducedMotion;
  float zoom = 1.028 + sin(t * 0.22) * 0.006 * motion + uBass * 0.004;
  vec2 coverParallax = uParallax * 0.010 * motion;
  float kenBurnsY = sin(t * 0.065) * motion;
  vec2 uvShifted = baseUv + offset + coverParallax;
  vec2 currUv = coverFit(uvShifted, viewAspect, uCurrAspect, zoom, kenBurnsY);
  vec3 currCol = uHasCurr > 0.5
    ? ${useBicubic ? 'sampleTexBicubic(uTexCurr, currUv, uCurrTexSize)' : 'texture2D(uTexCurr, currUv).rgb'}
    : sampleFallback(p + offset, t);
  if (uMix >= 0.999) return currCol;
  vec2 prevUv = coverFit(uvShifted, viewAspect, uPrevAspect, zoom, kenBurnsY);
  vec3 prevCol = uHasPrev > 0.5
    ? ${useBicubic ? 'sampleTexBicubic(uTexPrev, prevUv, uPrevTexSize)' : 'texture2D(uTexPrev, prevUv).rgb'}
    : sampleFallback(p + offset, t);
  return mix(prevCol, currCol, uMix);
}

void main() {
  vec2 uv = vUv;
  float viewAspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * viewAspect, uv.y - 0.5);
  float t = uTime;

  float eps = 0.018;
  float h0 = flowingGlassHeight(p, t, uFlowOffset);
  float hx = flowingGlassHeight(p + vec2(eps, 0.0), t, uFlowOffset);
  float hy = flowingGlassHeight(p + vec2(0.0, eps), t, uFlowOffset);
  vec2 grad = vec2(hx - h0, hy - h0) / eps;
  float slope = length(grad);
  float crestMask = smoothstep(0.22, 1.28, slope);

  float motion = 1.0 - uReducedMotion;
  float refrAmp = (0.014 + uBass * 0.003 + uMid * 0.0025) * motion;
  vec2 refrOffset = grad * refrAmp * (0.30 + 0.70 * crestMask);

  ${
    useCas
      ? `
  vec2 px = 1.0 / max(uRes, vec2(1.0));
  vec3 cCenter = sampleArtCrisp(uv, viewAspect, refrOffset, p, t);
  vec3 cN = sampleArtCrisp(uv, viewAspect, refrOffset + vec2(0.0, px.y), p, t);
  vec3 cS = sampleArtCrisp(uv, viewAspect, refrOffset - vec2(0.0, px.y), p, t);
  vec3 cE = sampleArtCrisp(uv, viewAspect, refrOffset + vec2(px.x, 0.0), p, t);
  vec3 cW = sampleArtCrisp(uv, viewAspect, refrOffset - vec2(px.x, 0.0), p, t);

  // AMD FidelityFX Contrast-Adaptive Sharpening (CAS) — removes bilinear softness without halos
  vec3 mn = min(min(min(cN, cS), min(cW, cE)), cCenter);
  vec3 mx = max(max(max(cN, cS), max(cW, cE)), cCenter);
  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(0.001)), 0.0, 1.0));
  float peak = -1.0 / mix(8.0, 5.0, 0.72);
  vec3 wCas = amp * peak;
  vec3 art = clamp((cCenter + (cN + cS + cW + cE) * wCas) / (1.0 + 4.0 * wCas), 0.0, 1.0);
  ${
    prismDispersion
      ? `
  float disp = (0.0018 + uHigh * 0.0010) * crestMask * motion;
  if (disp > 0.00005) {
    vec2 dispOff = (grad / max(slope, 0.001)) * disp;
    art.r = clamp(sampleArtCrisp(uv, viewAspect, refrOffset + dispOff, p, t).r + (art.r - cCenter.r), 0.0, 1.0);
    art.b = clamp(sampleArtCrisp(uv, viewAspect, refrOffset - dispOff, p, t).b + (art.b - cCenter.b), 0.0, 1.0);
  }
  `
      : ''
  }
  `
      : `
  vec3 art = sampleArtCrisp(uv, viewAspect, refrOffset, p, t);
  `
  }

  // Monotonic photographic clarity grading: rich natural skin tones with smooth highlight shoulder (never clips or flattens)
  float luma = dot(art, vec3(0.2126, 0.7152, 0.0722));
  vec3 satArt = max(vec3(0.0), mix(vec3(luma), art, 1.12));
  vec3 graded = satArt * (0.90 + uBass * 0.03);
  graded = graded / (1.0 + max(graded - vec3(0.66), vec3(0.0)) * 0.55);

  // Ultra-wide, invisible-edge cinematic breathing feather when lyrics are active (no dark oval bruise)
  vec2 zVec = p * vec2(0.42, 0.65);
  float lyricZone = exp(-dot(zVec, zVec) * 0.65);
  float zoneDarken = uLyricActive * lyricZone * 0.07;
  vec3 col = graded * (1.0 - zoneDarken);

  // Two-sided physical crystal glass shading: smooth specular ridge + cool shadow-refraction bevel
  vec3 normal = normalize(vec3(-grad * 0.50, 1.0));
  vec3 viewDir = normalize(vec3(-p * 0.30, 1.0));
  vec3 lightDir1 = normalize(vec3(-0.38 + sin(t * 0.16 + uFlowOffset.x * 0.25) * 0.22, 0.44 + cos(t * 0.13) * 0.14, 1.0));
  vec3 lightDir2 = normalize(vec3(0.46 + cos(t * 0.14 - uFlowOffset.y * 0.22) * 0.20, -0.24 + sin(t * 0.12) * 0.12, 0.94));
  float spec1 = pow(max(0.0, dot(reflect(-lightDir1, normal), viewDir)), 22.0);
  float spec2 = pow(max(0.0, dot(reflect(-lightDir2, normal), viewDir)), 10.0);
  float fresnel = pow(max(0.0, 1.0 - max(0.0, dot(normal, viewDir))), 2.2);
  float glassDepth = clamp(dot(normal, -lightDir1), 0.0, 1.0) * crestMask;

  // Subtle shadow-side bevel makes flowing clear glass unmistakably legible even over bright cream/white art
  col *= (1.0 - glassDepth * 0.11);

  // Monotonic specular & glass sheen addition with gentle filmic shoulder
  vec3 crystalTint = mix(vec3(1.0), uAccent, 0.14);
  vec3 glassLight = vec3(0.0);
  glassLight += crystalTint * spec1 * (0.20 + uHigh * 0.10 + uDownbeat * 0.07 + uWordPulse * 0.04);
  glassLight += mix(vec3(0.96, 0.98, 1.0), uPrimary, 0.16) * spec2 * (0.08 + uMid * 0.04);
  glassLight += crystalTint * fresnel * crestMask * (0.14 + uBass * 0.05 + uMid * 0.04 + uBeat * 0.02 + uWordPulse * 0.04);

  // Two airy diagonal glass reflection sheets sweeping cleanly across the pane
  float band1 = (p.x * 0.62 + p.y * 0.78 - sin(t * 0.14 + uFlowOffset.x * 0.24) * 0.56) * 2.6;
  float band2 = (p.x * -0.48 + p.y * 0.88 - cos(t * 0.11 - uFlowOffset.y * 0.22) * 0.52) * 3.1;
  float sheen1 = exp(-(band1 * band1));
  float sheen2 = exp(-(band2 * band2));
  glassLight += mix(vec3(1.0), uAccent, 0.12) * sheen1 * 0.075;
  glassLight += mix(vec3(1.0), uPrimary, 0.14) * sheen2 * 0.05;

  // Screen-like highlight blend (never clips to harsh white, stays luminous and smooth)
  col = col + glassLight * (1.0 - col * 0.72);

  // Uniform HUD-aware top/bottom optical scrims: crisp TopModeBar when HUD is shown, spotless cover in fullscreen
  float topScrim = smoothstep(0.87, 1.0, uv.y) * (0.10 + 0.36 * uHudVisible);
  float botScrim = smoothstep(0.14, 0.0, uv.y) * (0.06 + 0.12 * uHudVisible);
  col *= (1.0 - topScrim) * (1.0 - botScrim);

  // Light framing vignette keeping the 4K cover lush and luminous
  float vig = 1.0 - smoothstep(0.42, 1.22, length(p * vec2(0.76, 1.0)));
  col = mix(vec3(0.02, 0.02, 0.03), col, 0.78 + 0.22 * vig);

  // Thin optical glass bevel catchlight around the viewport edge
  float edgeMin = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  float glassRim = exp(-edgeMin * 52.0) * (0.12 + uBass * 0.06 + uDownbeat * 0.06 + uBeat * 0.03);
  col += crystalTint * glassRim;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
}

interface KineticGlassUniforms {
  texMix: number;
  time: number;
  bass: number;
  mid: number;
  high: number;
  beat: number;
  downbeat: number;
  wordPulse: number;
  reducedMotion: number;
  flowOffsetX: number;
  flowOffsetY: number;
  flowPhase: number;
  parallaxX: number;
  parallaxY: number;
  lyricActive: number;
  hudVisible: number;
  primary: RgbNorm;
  secondary: RgbNorm;
  accent: RgbNorm;
}

interface KineticGlassPipeline {
  resize: () => void;
  uploadArtwork: (url: string) => void;
  render: (u: KineticGlassUniforms) => boolean;
}

export const KineticFlowStage = memo(function KineticFlowStage() {
  const { lyrics, isLoading, track, seekToLine: seekSyncedLine } = useSyncedLyricIndex();
  const isPlaying = useCleflyricStore((s) => s.playback.isPlaying);
  const lyricOffsetMs = useCleflyricStore((s) => s.lyricOffsetMs);
  const palette = useCleflyricStore((s) => s.palette);
  const vibeEnergy = useCleflyricStore((s) => s.vibe.energy);
  const beatSync = useCleflyricStore((s) => s.beatSync);
  const reducedMotion = useCleflyricStore((s) => s.settings.reducedMotion);
  const performanceMode = useCleflyricStore((s) => s.settings.performanceMode);
  const animationIntensity = useCleflyricStore((s) => s.settings.animationIntensity);
  const metadataReactivity = useCleflyricStore((s) => s.settings.metadataReactivity);
  const effectiveIntensity = reducedMotion
    ? 0
    : animationIntensity * (metadataReactivity === 'calm' ? 0.6 : 1);
  const isFullScreen = useCleflyricStore((s) => s.windowState.isFullScreen);
  const isMaximized = useCleflyricStore((s) => s.windowState.isMaximized);
  const route = useCleflyricStore((s) => s.route);
  const connected = useCleflyricStore(
    (s) => s.connectionStatus.connected || s.ytMusicStatus.connected
  );
  const sidebarCollapsed = useCleflyricStore((s) => s.sidebarCollapsed);
  const miniPlayer = useCleflyricStore((s) => s.miniPlayer);
  const shouldHideHud = useCleflyricStore(selectShouldHideFullscreenHud);
  const { isMd, sidebarWidth } = useSidebarMetrics(sidebarCollapsed);
  const showSidebar = (route !== 'welcome' || connected) && !miniPlayer && !shouldHideHud;
  const contentLeftOffset = showSidebar && isMd ? sidebarWidth + SIDEBAR_GUTTER : 0;
  const ambientVisibility = useCleflyricStore((s) => s.settings.ambientLineVisibility ?? 'fullscreen');
  const ambientStyle = useCleflyricStore((s) => s.settings.ambientLineStyle ?? 'hybrid');
  const ambientThickness = useCleflyricStore((s) => s.settings.ambientLineThickness ?? 3);
  const ambientIntensity = useCleflyricStore((s) => s.settings.ambientLineIntensity ?? 1.0);
  const ambientGlow = useCleflyricStore((s) => s.settings.ambientLineGlow ?? 0.8);
  const ambientFlow = useCleflyricStore((s) => s.settings.ambientLineFlow ?? true);
  const ambientColorMode = useCleflyricStore((s) => s.settings.ambientLineColorMode ?? 'song');
  const ambientFlowSpeed = useCleflyricStore((s) => s.settings.ambientLineFlowSpeed ?? 1.0);
  const ambientBeatSync = useCleflyricStore((s) => s.settings.ambientLineBeatSync ?? true);
  const themePreset = useCleflyricStore((s) => s.settings.themePreset);

  const cornerRadius = isFullScreen || isMaximized ? 0 : 8;
  const ownsEdgeLight = route === 'now-playing' || route === 'lyrics';
  const edgeActive =
    ownsEdgeLight &&
    (ambientVisibility === 'always' || (ambientVisibility === 'fullscreen' && isFullScreen));
  const edgeParams = resolveEdgeLightParams({
    style: ambientStyle,
    thickness: ambientThickness,
    intensity: ambientIntensity,
    glow: ambientGlow,
    performanceMode,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const tunnelSwayRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glBackdropRef = useRef<HTMLCanvasElement | null>(null);
  const glPipelineRef = useRef<KineticGlassPipeline | null>(null);
  const texMixRef = useRef(1);
  const edgeOverlayRef = useRef<HTMLDivElement | null>(null);
  const backdropPulseRef = useRef<HTMLDivElement | null>(null);
  const wordNodeRefs = useRef<Map<string, WordNodeRefs>>(new Map());
  const stageSizeRef = useRef({ w: 1200, h: 720 });
  const camStateRef = useRef({ pos: -1.8, vel: 0, inGap: true });
  const wordPulseRef = useRef(0);
  const vanishDriftRef = useRef(0);

  const albumArtUrl = track?.albumArtUrl || '';
  const albumArtUrlRef = useRef(albumArtUrl);
  albumArtUrlRef.current = albumArtUrl;
  const paletteRgbRef = useRef({
    primary: hexToRgbNorm(palette.primary, [0.78, 0.14, 0.24]),
    secondary: hexToRgbNorm(palette.secondary, [0.42, 0.08, 0.22]),
    accent: hexToRgbNorm(palette.accent, [0.98, 0.44, 0.48]),
  });
  paletteRgbRef.current = {
    primary: hexToRgbNorm(palette.primary, [0.78, 0.14, 0.24]),
    secondary: hexToRgbNorm(palette.secondary, [0.42, 0.08, 0.22]),
    accent: hexToRgbNorm(palette.accent, [0.98, 0.44, 0.48]),
  };

  const edgeConfigRef = useRef({
    flow: ambientFlow,
    flowSpeed: ambientFlowSpeed,
    beatSync: ambientBeatSync,
    intensity: ambientIntensity,
    active: edgeActive,
  });
  useEffect(() => {
    edgeConfigRef.current = {
      flow: ambientFlow,
      flowSpeed: ambientFlowSpeed,
      beatSync: ambientBeatSync,
      intensity: ambientIntensity,
      active: edgeActive,
    };
  }, [ambientFlow, ambientFlowSpeed, ambientBeatSync, ambientIntensity, edgeActive]);

  const targetColorsRef = useRef<{ primary: Rgb; accent: Rgb }>(
    resolveEdgeColors({ colorMode: ambientColorMode, palette, themePreset })
  );
  useEffect(() => {
    targetColorsRef.current = resolveEdgeColors({
      colorMode: ambientColorMode,
      palette,
      themePreset,
    });
  }, [ambientColorMode, palette, themePreset]);

  const ytVideoId = useMemo(
    () => extractYouTubeVideoId(track?.externalUrl || track?.uri, track?.albumArtUrl),
    [track?.externalUrl, track?.uri, track?.albumArtUrl]
  );
  const [ytEmbedReady, setYtEmbedReady] = useState(false);
  const showYouTubeVideo = Boolean(ytVideoId && ytEmbedReady);
  const showYouTubeVideoRef = useRef(showYouTubeVideo);
  showYouTubeVideoRef.current = showYouTubeVideo;

  // Reload WebGL artwork texture smoothly without tearing down the GL context
  useEffect(() => {
    glPipelineRef.current?.uploadArtwork(albumArtUrl);
  }, [albumArtUrl]);

  // Isolated WebGL liquid-glass flow backdrop pipeline (CSS fallback remains underneath)
  useEffect(() => {
    const canvas = glBackdropRef.current;
    if (!canvas) return;
    canvas.style.opacity = '0';

    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl', {
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      gl = null;
    }
    if (!gl) return;

    const quality =
      performanceMode === 'low' ? 'low' : performanceMode === 'balanced' ? 'balanced' : 'high';
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, GLASS_VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, buildKineticGlassFragSrc(quality));
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const makeEmptyTex = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([10, 6, 12, 255])
      );
      return tex;
    };

    let texPrev = makeEmptyTex();
    let texCurr = makeEmptyTex();
    let hasPrev = 0;
    let hasCurr = 0;
    let prevAspect = 1;
    let currAspect = 1;
    let prevTexSize: [number, number] = [640, 640];
    let currTexSize: [number, number] = [640, 640];
    let reqToken = 0;
    let disposed = false;
    let contextLost = false;
    let revealed = false;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      canvas.style.opacity = '0';
      revealed = false;
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    const loadBestImage = async (targetUrl: string): Promise<HTMLImageElement | null> => {
      try {
        return await loadImage(targetUrl);
      } catch {
        const api = getElectronAPI();
        if (api?.system?.fetchImageDataUrl) {
          try {
            const res = await api.system.fetchImageDataUrl(targetUrl);
            if (res.ok && res.dataUrl) {
              return await loadImage(res.dataUrl);
            }
          } catch {
            return null;
          }
        }
        return null;
      }
    };

    const uploadArtwork = async (url: string) => {
      const token = ++reqToken;
      if (!url) {
        hasPrev = hasCurr;
        prevAspect = currAspect;
        hasCurr = 0;
        texMixRef.current = 0;
        return;
      }

      const upgraded = upgradeArtworkUrl(url);
      const candidates = upgraded ? [upgraded, url] : [url];
      let img: HTMLImageElement | null = null;

      for (let i = 0; i < candidates.length; i++) {
        const candidateUrl = candidates[i];
        const isLast = i === candidates.length - 1;
        const loaded = await loadBestImage(candidateUrl);
        if (disposed || contextLost || token !== reqToken) return;
        if (!loaded) continue;
        if (isLast || (loaded.naturalWidth >= 200 && loaded.naturalHeight >= 200)) {
          img = loaded;
          break;
        }
      }
      if (disposed || contextLost || token !== reqToken) return;

      if (!img) {
        hasPrev = hasCurr;
        prevAspect = currAspect;
        hasCurr = 0;
        texMixRef.current = 0;
        return;
      }

      const recycled = texPrev;
      texPrev = texCurr;
      hasPrev = hasCurr;
      prevAspect = currAspect;
      prevTexSize = currTexSize;

      texCurr = recycled;
      gl.bindTexture(gl.TEXTURE_2D, texCurr);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        hasCurr = 1;
        const imgW = img.naturalWidth || img.width || 640;
        const imgH = img.naturalHeight || img.height || 640;
        currTexSize = [imgW, imgH];
        currAspect = imgW / Math.max(1, imgH);
        texMixRef.current = 0;
      } catch {
        hasCurr = 0;
        texMixRef.current = 0;
      }
    };

    const uTexPrev = gl.getUniformLocation(prog, 'uTexPrev');
    const uTexCurr = gl.getUniformLocation(prog, 'uTexCurr');
    const uHasPrev = gl.getUniformLocation(prog, 'uHasPrev');
    const uHasCurr = gl.getUniformLocation(prog, 'uHasCurr');
    const uPrevAspect = gl.getUniformLocation(prog, 'uPrevAspect');
    const uCurrAspect = gl.getUniformLocation(prog, 'uCurrAspect');
    const uPrevTexSize = gl.getUniformLocation(prog, 'uPrevTexSize');
    const uCurrTexSize = gl.getUniformLocation(prog, 'uCurrTexSize');
    const uMix = gl.getUniformLocation(prog, 'uMix');
    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uBass = gl.getUniformLocation(prog, 'uBass');
    const uMid = gl.getUniformLocation(prog, 'uMid');
    const uHigh = gl.getUniformLocation(prog, 'uHigh');
    const uBeat = gl.getUniformLocation(prog, 'uBeat');
    const uDownbeat = gl.getUniformLocation(prog, 'uDownbeat');
    const uWordPulse = gl.getUniformLocation(prog, 'uWordPulse');
    const uReducedMotion = gl.getUniformLocation(prog, 'uReducedMotion');
    const uFlowOffset = gl.getUniformLocation(prog, 'uFlowOffset');
    const uFlowPhase = gl.getUniformLocation(prog, 'uFlowPhase');
    const uParallax = gl.getUniformLocation(prog, 'uParallax');
    const uLyricActive = gl.getUniformLocation(prog, 'uLyricActive');
    const uHudVisible = gl.getUniformLocation(prog, 'uHudVisible');
    const uPrimary = gl.getUniformLocation(prog, 'uPrimary');
    const uSecondary = gl.getUniformLocation(prog, 'uSecondary');
    const uAccent = gl.getUniformLocation(prog, 'uAccent');

    gl.uniform1i(uTexPrev, 0);
    gl.uniform1i(uTexCurr, 1);

    const resizeGL = () => {
      if (disposed || contextLost) return;
      const dpr = window.devicePixelRatio || 1;
      const glScale =
        performanceMode === 'low'
          ? Math.min(dpr, 1.0)
          : performanceMode === 'balanced'
            ? Math.min(dpr, 1.5)
            : Math.min(dpr, 2.0);
      const w = Math.max(1, Math.round(canvas.clientWidth * glScale));
      const h = Math.max(1, Math.round(canvas.clientHeight * glScale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resizeGL();

    const pipeline: KineticGlassPipeline = {
      resize: resizeGL,
      uploadArtwork: (url: string) => {
        void uploadArtwork(url);
      },
      render: (u: KineticGlassUniforms) => {
        if (disposed || contextLost) return false;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texPrev);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, texCurr);

        gl.uniform1f(uHasPrev, hasPrev);
        gl.uniform1f(uHasCurr, hasCurr);
        gl.uniform1f(uPrevAspect, prevAspect);
        gl.uniform1f(uCurrAspect, currAspect);
        gl.uniform2f(uPrevTexSize, prevTexSize[0], prevTexSize[1]);
        gl.uniform2f(uCurrTexSize, currTexSize[0], currTexSize[1]);
        gl.uniform1f(uMix, u.texMix);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, u.time);
        gl.uniform1f(uBass, u.bass);
        gl.uniform1f(uMid, u.mid);
        gl.uniform1f(uHigh, u.high);
        gl.uniform1f(uBeat, u.beat);
        gl.uniform1f(uDownbeat, u.downbeat);
        gl.uniform1f(uWordPulse, u.wordPulse);
        gl.uniform1f(uReducedMotion, u.reducedMotion);
        gl.uniform2f(uFlowOffset, u.flowOffsetX, u.flowOffsetY);
        gl.uniform1f(uFlowPhase, u.flowPhase);
        gl.uniform2f(uParallax, u.parallaxX, u.parallaxY);
        gl.uniform1f(uLyricActive, u.lyricActive);
        gl.uniform1f(uHudVisible, u.hudVisible);
        gl.uniform3f(uPrimary, u.primary[0], u.primary[1], u.primary[2]);
        gl.uniform3f(uSecondary, u.secondary[0], u.secondary[1], u.secondary[2]);
        gl.uniform3f(uAccent, u.accent[0], u.accent[1], u.accent[2]);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        if (!revealed) {
          revealed = true;
          canvas.style.opacity = '1';
        }
        return true;
      },
    };

    glPipelineRef.current = pipeline;
    if (albumArtUrlRef.current) {
      void uploadArtwork(albumArtUrlRef.current);
    }

    return () => {
      disposed = true;
      if (glPipelineRef.current === pipeline) glPipelineRef.current = null;
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      if (!contextLost) {
        gl.deleteTexture(texPrev);
        gl.deleteTexture(texCurr);
        gl.deleteBuffer(buf);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        gl.deleteProgram(prog);
      }
    };
  }, [performanceMode]);

  // Build weighted word-by-word timeline across all synced lyric lines
  const wordTimeline = useMemo<TimedWord[]>(() => {
    if (!lyrics || !lyrics.isSynced || lyrics.lines.length === 0) return [];
    const items: TimedWord[] = [];
    const trackDuration = track?.durationMs || 0;
    let runningIdx = 0;
    let prevVisualKey: string | null = null;

    for (let li = 0; li < lyrics.lines.length; li++) {
      const line = lyrics.lines[li];
      if (line.timeMs === null) continue;
      const lineStartMs = line.timeMs;
      const tokens = line.text.split(/\s+/).filter(Boolean);
      if (tokens.length === 0) continue;

      const nextLineTime = lyrics.lines[li + 1]?.timeMs ?? null;

      const rawGap =
        nextLineTime !== null && nextLineTime > lineStartMs
          ? nextLineTime - lineStartMs
          : trackDuration > lineStartMs
            ? trackDuration - lineStartMs
            : 3200;
      const activeSpanMs = Math.min(4400, Math.max(1, rawGap * 0.92));
      const lineEndMs = lineStartMs + activeSpanMs;

      const weights = tokens.map((tok) => {
        const stripped = tok.replace(/[^\p{L}\p{N}']/gu, '');
        const hasPunct = /[,.;:!?…।]$/.test(tok);
        return Math.max(2, stripped.length) + (hasPunct ? 2.4 : 0);
      });
      const totalWeight = Math.max(1, weights.reduce((a, b) => a + b, 0));

      let acc = 0;
      const lineStartIdx = items.length;
      for (let wi = 0; wi < tokens.length; wi++) {
        const tok = tokens[wi];
        const wordStart = Math.round(lineStartMs + (acc / totalWeight) * activeSpanMs);
        acc += weights[wi];
        const cleanKey = tok.toLowerCase().replace(/[^a-z0-9]/g, '');
        const rawVisual = getWordVisual(cleanKey);
        const visual: WordVisual | null =
          rawVisual && rawVisual.key !== prevVisualKey ? rawVisual : null;
        prevVisualKey = visual ? visual.key : null;

        items.push({
          id: `${track?.id || 'trk'}-${li}-${wi}-${runningIdx}`,
          text: tok,
          cleanKey,
          visual,
          isHero: Boolean(visual) || cleanKey.length >= 7,
          startMs: wordStart,
          durationSec: 0.36,
          lineTimeMs: lineStartMs,
          lineEndMs,
          lineIndex: li,
          wordIndex: runningIdx,
        });
        runningIdx++;
      }

      for (let k = lineStartIdx; k < items.length; k++) {
        const nextStartMs = k + 1 < items.length ? items[k + 1].startMs : lineEndMs;
        const durSec = (nextStartMs - items[k].startMs) / 1000;
        items[k].durationSec = Math.min(1.5, Math.max(0.12, durSec));
      }
    }
    return items;
  }, [lyrics, track?.id, track?.durationMs]);

  const wordById = useMemo(() => {
    const map = new Map<string, TimedWord>();
    for (const w of wordTimeline) {
      map.set(w.id, w);
    }
    return map;
  }, [wordTimeline]);

  const [windowAnchor, setWindowAnchor] = useState(-1);
  const [isInstrumentalGap, setIsInstrumentalGap] = useState(true);

  const liveRef = useRef({
    wordTimeline,
    wordById,
    lyricOffsetMs,
    isPlaying,
    reducedMotion,
    performanceMode,
    beatSync,
    vibeEnergy,
    effectiveIntensity,
    trackId: track?.id,
    hudVisible: !shouldHideHud,
  });
  liveRef.current = {
    wordTimeline,
    wordById,
    lyricOffsetMs,
    isPlaying,
    reducedMotion,
    performanceMode,
    beatSync,
    vibeEnergy,
    effectiveIntensity,
    trackId: track?.id,
    hudVisible: !shouldHideHud,
  };

  const seekToLine = useCallback(
    (timeMs: number | null) => {
      seekSyncedLine(timeMs);
    },
    [seekSyncedLine]
  );

  const registerWordNode = useCallback((id: string) => {
    let entry = wordNodeRefs.current.get(id);
    if (!entry) {
      entry = { root: null, crisp: null, glow: null, softBlur: null, trails: [] };
      wordNodeRefs.current.set(id, entry);
    }
    return entry;
  }, []);

  // Single unified 60/120fps rAF engine: critically-damped 3D spring camera,
  // zero-thrash GPU backdrop breathing, gimbal sway, edge-glow & warp filaments
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas ? canvas.getContext('2d') : null;
    const stageEl = stageRef.current;

    let w = stageEl?.clientWidth || canvas?.clientWidth || 1200;
    let h = stageEl?.clientHeight || canvas?.clientHeight || 720;
    stageSizeRef.current = { w, h };

    const resize = () => {
      w = stageEl?.clientWidth || canvas?.clientWidth || 1200;
      h = stageEl?.clientHeight || canvas?.clientHeight || 720;
      stageSizeRef.current = { w, h };
      if (canvas) {
        canvas.width = Math.round(w);
        canvas.height = Math.round(h);
      }
      glPipelineRef.current?.resize();
    };
    resize();

    const ro = new ResizeObserver(resize);
    if (stageEl) ro.observe(stageEl);
    else if (canvas) ro.observe(canvas);

    const maxR = Math.hypot(w, h) * 0.65;
    const streaks: WarpStreak[] = Array.from({ length: 34 }, (_, i) => ({
      angle: ((i * 137.508) % 360) * (Math.PI / 180) + (Math.random() - 0.5) * 0.08,
      dist: 42 + Math.random() * maxR,
      speed: 74 + Math.random() * 165,
      len: 10 + Math.random() * 24,
      alpha: 0.05 + Math.random() * 0.09,
      width: 0.45 + (i % 2) * 0.25,
    }));

    let rafId = 0;
    let lastNow = performance.now();
    let elapsed = 0;
    let flowTime = 0;
    let flowOffsetX = 0;
    let flowOffsetY = 0;
    let flowPhase = 0;
    let smoothBass = 0;
    let smoothMid = 0;
    let smoothHigh = 0;
    let smoothBeat = 0;
    let smoothDownbeat = 0;
    let edgeAngleDeg = 24;
    let bloomEnv = 0;
    let bgPulseEnv = 0;
    let playFactor = liveRef.current.isPlaying ? 1 : 0;
    let smoothDriftX = 0;
    let smoothLyricActive = 0;
    let smoothHudVisible = liveRef.current.hudVisible ? 1 : 0;
    const curPrimary: Rgb = [...targetColorsRef.current.primary];
    const curAccent: Rgb = [...targetColorsRef.current.accent];
    let hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';

    let camPos = -1.8;
    let camVel = 0;
    let lastTimelineRef: TimedWord[] | null = null;
    let lastTrackIdRef: string | undefined = undefined;
    let lastWordBeatIdx = -2;
    let lastWindowAnchor = -1;
    let lastInGap = true;

    const frame = (now: number) => {
      rafId = 0;
      if (hidden) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const cur = liveRef.current;
      if (cur.isPlaying) {
        elapsed += dt;
      }

      // Continuous musical target position + exact critically-damped 2nd-order spring
      const effectiveMs = getLiveProgressMs() + cur.lyricOffsetMs + LYRIC_LOOKAHEAD_MS;
      const target = computeTargetCameraPos(cur.wordTimeline, effectiveMs);

      const timelineChanged =
        cur.wordTimeline !== lastTimelineRef || cur.trackId !== lastTrackIdRef;
      if (timelineChanged || Math.abs(target.pos - camPos) > 3.5) {
        camPos = target.pos;
        camVel = 0;
        lastTimelineRef = cur.wordTimeline;
        lastTrackIdRef = cur.trackId;
        lastWordBeatIdx = Math.floor(camPos + 0.15);
      } else {
        const omega = cur.reducedMotion ? 24 : 14.5;
        const x = camPos - target.pos;
        const exp = Math.exp(-omega * dt);
        const nextX = (x + (camVel + omega * x) * dt) * exp;
        const nextV = (camVel - (camVel + omega * x) * omega * dt) * exp;
        camPos = target.pos + nextX;
        camVel = nextV;
      }

      camStateRef.current.pos = camPos;
      camStateRef.current.vel = camVel;
      camStateRef.current.inGap = target.inGap;

      // Subtle impulse on each word crossing
      const crossedWordIdx = Math.floor(camPos + 0.15);
      if (crossedWordIdx !== lastWordBeatIdx) {
        lastWordBeatIdx = crossedWordIdx;
        if (crossedWordIdx >= 0) {
          wordPulseRef.current = 0.78;
          vanishDriftRef.current = getWordStagger(crossedWordIdx) * 0.015;
        }
      }

      // Minimal React updates: only when the padded DOM window shifts or gap toggles
      const nextAnchor = cur.wordTimeline.length === 0 ? -1 : Math.max(-1, Math.floor(camPos));
      if (nextAnchor !== lastWindowAnchor) {
        lastWindowAnchor = nextAnchor;
        setWindowAnchor(nextAnchor);
      }
      if (target.inGap !== lastInGap) {
        lastInGap = target.inGap;
        setIsInstrumentalGap(target.inGap);
      }

      // Apply continuous GPU-composited 3D perspective transforms to all mounted words
      applyWordTransforms({
        nodes: wordNodeRefs.current,
        wordById: cur.wordById,
        camPos,
        camVel,
        inGap: target.inGap,
        stageW: w,
        stageH: h,
        reducedMotion: cur.reducedMotion,
        performanceMode: cur.performanceMode,
      });

      // Tiny organic gimbal breathing sway on the 3D tunnel container
      const swayEl = tunnelSwayRef.current;
      if (swayEl) {
        if (cur.reducedMotion) {
          swayEl.style.transform = 'translate3d(0px, 0px, 0)';
        } else {
          const sx = Math.sin(elapsed * 0.55) * 2.5;
          const sy = Math.cos(elapsed * 0.41) * 2.2;
          swayEl.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0)`;
        }
      }

      // Smooth ~600ms color transition on song/theme change without restarting rAF loop
      const cLerp = 1 - Math.exp(-dt * 5.0);
      const tgtP = targetColorsRef.current.primary;
      const tgtA = targetColorsRef.current.accent;
      curPrimary[0] += (tgtP[0] - curPrimary[0]) * cLerp;
      curPrimary[1] += (tgtP[1] - curPrimary[1]) * cLerp;
      curPrimary[2] += (tgtP[2] - curPrimary[2]) * cLerp;
      curAccent[0] += (tgtA[0] - curAccent[0]) * cLerp;
      curAccent[1] += (tgtA[1] - curAccent[1]) * cLerp;
      curAccent[2] += (tgtA[2] - curAccent[2]) * cLerp;

      const audio = cur.beatSync
        ? audioEngine.sample(dt, cur.vibeEnergy, cur.trackId, cur.isPlaying)
        : null;
      const tapOverride = getTapBeatOverride(cur.trackId);
      const bpm = tapOverride?.bpm ?? getSongBpm(cur.vibeEnergy, cur.trackId);
      const starBeat = cur.beatSync
        ? getBeatState(getLiveProgressMs(), bpm, cur.isPlaying, tapOverride?.phaseAnchorMs ?? 0)
        : null;

      const rawBass = audio ? audio.bass : 0;
      const rawBeat = Math.max(
        audio ? audio.beatPulse : 0,
        starBeat ? starBeat.beatPulse * (starBeat.isBarDownbeat ? 1.0 : 0.86) : 0
      );
      const bp =
        cur.reducedMotion || !cur.beatSync
          ? 0
          : Math.min(1.5, (rawBeat * 0.72 + rawBass * 0.28) * cur.effectiveIntensity);

      wordPulseRef.current = Math.max(0, wordPulseRef.current * Math.exp(-dt * 4.5));
      if (wordPulseRef.current < 0.01) wordPulseRef.current = 0;

      playFactor += ((cur.isPlaying ? 1 : 0) - playFactor) * (1 - Math.exp(-dt * 3.0));

      // Advance smooth liquid-glass drift & audio smoothing for the WebGL shader
      const rawMid = audio ? audio.mid : 0;
      const rawHigh = audio ? audio.high : 0;
      const rawDownbeat = starBeat?.isBarDownbeat ? starBeat.beatPulse : 0;
      if (!cur.reducedMotion) {
        const flowSpeed = cur.isPlaying ? 0.85 + bp * 0.14 : 0.24;
        flowTime += dt * flowSpeed;
        flowOffsetX += Math.sin(flowTime * 0.21) * 0.08 * dt;
        flowOffsetY += Math.cos(flowTime * 0.17) * 0.07 * dt;
        flowPhase += dt * (cur.isPlaying ? 0.42 + rawMid * 0.25 : 0.12);
      }
      const aLerp = 1 - Math.exp(-dt * 8.0);
      smoothBass += ((cur.reducedMotion || !cur.beatSync ? 0 : rawBass) - smoothBass) * aLerp;
      smoothMid += ((cur.reducedMotion || !cur.beatSync ? 0 : rawMid) - smoothMid) * aLerp;
      smoothHigh += ((cur.reducedMotion || !cur.beatSync ? 0 : rawHigh) - smoothHigh) * aLerp;
      smoothBeat += ((cur.reducedMotion || !cur.beatSync ? 0 : rawBeat) - smoothBeat) * aLerp;
      smoothDownbeat +=
        ((cur.reducedMotion || !cur.beatSync ? 0 : rawDownbeat) - smoothDownbeat) * aLerp;

      const lyricTarget = !target.inGap && cur.wordTimeline.length > 0 ? 1 : 0;
      smoothLyricActive += (lyricTarget - smoothLyricActive) * (1 - Math.exp(-dt * 3.2));
      smoothHudVisible += ((cur.hudVisible ? 1 : 0) - smoothHudVisible) * (1 - Math.exp(-dt * 5.0));

      const parallaxX = cur.reducedMotion ? 0 : Math.sin(elapsed * 0.55) * 0.65 + smoothDriftX * 6.0;
      const parallaxY = cur.reducedMotion ? 0 : Math.cos(elapsed * 0.41) * 0.55;

      if (texMixRef.current < 1) {
        texMixRef.current = Math.min(1, texMixRef.current + dt * 1.25);
      }

      // Render WebGL liquid-glass flow backdrop (skipped when YouTube video is playing)
      let glRendered = false;
      const glCanvas = glBackdropRef.current;
      if (showYouTubeVideoRef.current) {
        if (glCanvas && glCanvas.style.opacity !== '0') {
          glCanvas.style.opacity = '0';
        }
      } else if (glPipelineRef.current) {
        const pal = paletteRgbRef.current;
        glRendered = glPipelineRef.current.render({
          texMix: texMixRef.current,
          time: flowTime,
          bass: smoothBass,
          mid: smoothMid,
          high: smoothHigh,
          beat: smoothBeat,
          downbeat: smoothDownbeat,
          wordPulse: cur.reducedMotion ? 0 : wordPulseRef.current,
          reducedMotion: cur.reducedMotion ? 1 : 0,
          flowOffsetX,
          flowOffsetY,
          flowPhase,
          parallaxX,
          parallaxY,
          lyricActive: smoothLyricActive,
          hudVisible: smoothHudVisible,
          primary: pal.primary,
          secondary: pal.secondary,
          accent: pal.accent,
        });
        if (glRendered && glCanvas && glCanvas.style.opacity !== '1') {
          glCanvas.style.opacity = '1';
        }
      }

      // CSS fallback: GPU-composited slow breathing zoom + beat pulse + subtle parallax sway
      const bgNode = backdropPulseRef.current;
      if (bgNode && !glRendered && !showYouTubeVideoRef.current) {
        if (cur.reducedMotion) {
          bgNode.style.transform = 'translate3d(0px, 0px, 0) scale(1.02)';
        } else {
          const bgPulseTarget =
            cur.performanceMode === 'low'
              ? 0
              : Math.min(1, bp * 0.42 + wordPulseRef.current * 0.28);
          bgPulseEnv +=
            (bgPulseTarget - bgPulseEnv) *
            (1 - Math.exp(-dt * (bgPulseTarget > bgPulseEnv ? 18 : 4.2)));
          const slowBreathe = 1.04 + Math.sin(elapsed * 0.28) * 0.012;
          const totalScale = slowBreathe + bgPulseEnv * 0.014;
          const px = Math.sin(elapsed * 0.20) * 5;
          const py = Math.cos(elapsed * 0.17) * 4;
          bgNode.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) scale(${totalScale.toFixed(4)})`;
        }
      }

      const edgeCfg = edgeConfigRef.current;
      const safeInt = Math.min(1.5, Math.max(0.25, edgeCfg.intensity));
      const edgeSpeedMult = Math.min(2.5, Math.max(0.2, edgeCfg.flowSpeed));
      const edgeBeatOn = cur.beatSync && edgeCfg.beatSync;

      const edgeBeatHit =
        edgeBeatOn && cur.isPlaying
          ? Math.min(1, rawBeat * 0.85 + rawBass * 0.3 + wordPulseRef.current * 0.35)
          : 0;
      const bloomRate = edgeBeatHit > bloomEnv ? 28 : 3.57;
      bloomEnv += (edgeBeatHit - bloomEnv) * (1 - Math.exp(-dt * bloomRate));

      if (!cur.reducedMotion && edgeCfg.flow) {
        const beatEnergy = edgeBeatOn
          ? Math.min(1.15, bloomEnv * 0.85 + rawBass * 0.3 + wordPulseRef.current * 0.2)
          : 0;
        const baseDegPerSec = (14 + playFactor * (55.4 - 14)) * edgeSpeedMult;
        const surgeDegPerSec = edgeBeatOn ? playFactor * 95 * edgeSpeedMult : 0;
        edgeAngleDeg = (edgeAngleDeg + (baseDegPerSec + beatEnergy * surgeDegPerSec) * dt) % 360;
      }

      if (edgeCfg.active) {
        const baseInt = Math.min(1, (0.56 + playFactor * 0.19) * safeInt);
        const edgeIntensity = cur.reducedMotion
          ? Math.min(1, 0.75 * safeInt)
          : Math.min(1, baseInt + (edgeBeatOn ? bloomEnv * 0.28 * safeInt : 0));

        const overlay = edgeOverlayRef.current;
        if (overlay) {
          overlay.style.setProperty('--edge-angle', `${edgeAngleDeg.toFixed(2)}deg`);
          overlay.style.setProperty(
            '--edge-c1',
            `rgb(${Math.round(curPrimary[0])}, ${Math.round(curPrimary[1])}, ${Math.round(curPrimary[2])})`
          );
          overlay.style.setProperty(
            '--edge-c2',
            `rgb(${Math.round(curAccent[0])}, ${Math.round(curAccent[1])}, ${Math.round(curAccent[2])})`
          );
          overlay.style.setProperty('--edge-intensity', edgeIntensity.toFixed(3));
        }
      }

      // Soft luminous glass bokeh motes drifting gently outward (zero scratchy lines over 4K art)
      if (ctx) {
        smoothDriftX += (vanishDriftRef.current - smoothDriftX) * (1 - Math.exp(-dt * 4.5));
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const cx = w * (0.5 + smoothDriftX);
        const cy = h * 0.42;
        const diagMax = Math.hypot(w, h) * 0.65;
        const speedMult = cur.reducedMotion
          ? 0.04
          : (cur.isPlaying ? 0.36 + bp * 0.35 : 0.12) + wordPulseRef.current * 0.18;

        for (let i = 0; i < 20; i++) {
          const s = streaks[i];
          s.dist += s.speed * 0.45 * speedMult * (0.35 + (s.dist / diagMax) * 0.9) * dt;
          if (s.dist > diagMax) {
            s.dist = 56 + Math.random() * 88;
          }

          const x = cx + Math.cos(s.angle) * s.dist;
          const y = cy + Math.sin(s.angle) * s.dist;
          const radius = (1.6 + s.width * 2.2) * (0.75 + (s.dist / diagMax) * 0.9);
          const fadeIn = Math.min(1, s.dist / 160);
          const fadeOut = Math.max(0, 1 - s.dist / diagMax);
          const a = Math.min(
            0.08,
            s.alpha * 0.85 * fadeIn * fadeOut * (0.8 + bp * 0.25)
          );
          if (a <= 0.006) continue;

          const grad = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.4);
          grad.addColorStop(0, `rgba(255, 252, 248, ${a.toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 252, 248, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, radius * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    const startLoop = () => {
      if (!rafId && !hidden) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(frame);
      }
    };
    const onVisibility = () => {
      hidden = document.visibilityState === 'hidden';
      if (hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        startLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    startLoop();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      ro.disconnect();
    };
  }, []);

  // Padded React slice so words fade cleanly to opacity 0 before unmounting (zero pop/stutter)
  const maxAhead = getMaxAhead(performanceMode);
  const visibleTunnelWords = useMemo(() => {
    if (!track || wordTimeline.length === 0) return [];
    const start = Math.max(0, windowAnchor - 2);
    const end = Math.min(wordTimeline.length, windowAnchor + maxAhead + 2);
    if (start >= end) return [];
    return wordTimeline.slice(start, end);
  }, [track, wordTimeline, windowAnchor, maxAhead]);

  // Synchronously place newly mounted words before paint so there is never a 1-frame flash
  useLayoutEffect(() => {
    const cam = camStateRef.current;
    const size = stageSizeRef.current;
    applyWordTransforms({
      nodes: wordNodeRefs.current,
      wordById,
      camPos: cam.pos,
      camVel: cam.vel,
      inGap: cam.inGap,
      stageW: size.w,
      stageH: size.h,
      reducedMotion,
      performanceMode,
    });
  }, [visibleTunnelWords, wordById, reducedMotion, performanceMode]);

  const showElevatedSignature = Boolean(
    track && !isLoading && (isInstrumentalGap || wordTimeline.length === 0)
  );

  const artFilter = 'saturate(1.14) brightness(0.76) contrast(1.06)';

  const enableBlurLayers = !reducedMotion && performanceMode !== 'low';
  const trailBlurLevels =
    performanceMode === 'high' ? ([5, 11, 17] as const) : ([5, 11] as const);

  return (
    <div
      ref={stageRef}
      style={{ '--kinetic-accent': palette.accent || '#a78bfa' } as CSSProperties}
      className="relative h-full w-full overflow-hidden bg-[#06040a] select-none"
    >
      {/* Layer 1A: CSS fallback crisp album art backdrop (shown when WebGL unavailable) */}
      {!showYouTubeVideo && (
        <>
          <div
            ref={backdropPulseRef}
            aria-hidden="true"
            style={{
              transform: 'translate3d(0px, 0px, 0) scale(1.04)',
              transformOrigin: 'center center',
            }}
            className="pointer-events-none absolute inset-0 will-change-transform"
          >
            <AnimatePresence mode="sync">
              {track?.albumArtUrl ? (
                <motion.img
                  key={track.albumArtUrl}
                  src={track.albumArtUrl}
                  alt=""
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: reducedMotion ? 0.92 : 0.96 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reducedMotion ? 0.45 : 0.9 }}
                  style={{
                    filter: artFilter,
                    transform: 'translateZ(0)',
                    backfaceVisibility: 'hidden',
                  }}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
              ) : (
                <div
                  aria-hidden="true"
                  style={{
                    background: [
                      `radial-gradient(circle at 46% 36%, ${palette.primary}aa 0%, transparent 56%)`,
                      `radial-gradient(circle at 58% 64%, ${palette.secondary}88 0%, transparent 58%)`,
                      `radial-gradient(circle at 30% 72%, ${palette.accent}55 0%, transparent 54%)`,
                      '#08040c',
                    ].join(', '),
                  }}
                  className="pointer-events-none absolute inset-0"
                />
              )}
            </AnimatePresence>
          </div>

          {/* CSS fallback crisp diagonal glass sheen */}
          <div
            aria-hidden="true"
            style={{
              background:
                'linear-gradient(128deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.0) 28%, rgba(255,255,255,0.05) 48%, rgba(255,255,255,0.0) 68%, rgba(255,255,255,0.06) 100%)',
            }}
            className="pointer-events-none absolute inset-0 z-[5]"
          />

          {/* CSS fallback top & bottom optical scrims for HUD contrast */}
          <div
            aria-hidden="true"
            style={{
              background:
                'linear-gradient(to bottom, rgba(4,4,8,0.42) 0%, rgba(4,4,8,0.0) 18%, rgba(4,4,8,0.0) 84%, rgba(2,2,6,0.28) 100%)',
            }}
            className="pointer-events-none absolute inset-0 z-[5]"
          />
        </>
      )}

      {/* Layer 1B: WebGL liquid-glass flowing backdrop shader */}
      <canvas
        ref={glBackdropRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute inset-0 z-10 h-full w-full transition-opacity duration-500"
      />

      {/* Layer 1C: Live YouTube Video (when playing YT) */}
      <div className="pointer-events-none absolute inset-0 z-[12]">
        <YouTubeVideoBackdrop
          videoId={ytVideoId}
          isPlaying={isPlaying}
          appearance="kinetic"
          onReadyChange={setYtEmbedReady}
        />
      </div>

      {/* Layer 2: Ultra-subtle radial atmospheric warp filaments */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 h-full w-full"
      />

      {/* 2-Layer GPU-Composited Conic-Gradient Flowing Edge Glow (linked to Settings → Ambient Edge Light) */}
      <div
        ref={edgeOverlayRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-40 overflow-hidden transition-opacity duration-500 ease-out ${
          edgeActive ? 'opacity-100' : 'opacity-0'
        }`}
        style={
          {
            borderRadius: cornerRadius ? `${cornerRadius}px` : 'inherit',
            '--edge-angle': '24deg',
            '--edge-c1': `rgb(${targetColorsRef.current.primary.join(', ')})`,
            '--edge-c2': `rgb(${targetColorsRef.current.accent.join(', ')})`,
            '--edge-intensity': Math.min(1, edgeParams.baseIntensity).toFixed(3),
          } as CSSProperties
        }
      >
        {/* Layer 1 — Wide soft inward colored glow ring (blur wrapper outside mask so inner edge feathers smoothly) */}
        {edgeActive && edgeParams.showMist && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              filter: `blur(${edgeParams.mistBlurPx}px)`,
              opacity: `calc(var(--edge-intensity) * ${edgeParams.mistOpacityFactor.toFixed(3)})`,
              mixBlendMode: 'screen',
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: `${edgeParams.mistInsetPx}px`,
                padding: `${edgeParams.mistPaddingPx}px`,
                borderRadius: 'inherit',
                background: EDGE_BEAM_GRADIENT,
                ...HOLLOW_RING_MASK,
              }}
            />
          </div>
        )}
        {/* Layer 2 — Crisp LED perimeter filament */}
        {edgeActive && edgeParams.showLed && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              padding: `${edgeParams.ledPaddingPx}px`,
              borderRadius: 'inherit',
              background: EDGE_BEAM_GRADIENT,
              ...HOLLOW_RING_MASK,
              opacity: 'var(--edge-intensity)',
            }}
          />
        )}
      </div>

      {/* Foreground Stage Wrapper: smoothly centered inside open viewport beside sidebar */}
      <div
        style={{ paddingLeft: `${contentLeftOffset}px` }}
        className="pointer-events-none relative z-30 h-full w-full transition-[padding-left] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
      >
      <div className="relative h-full w-full">
      {/* Layer 3: Editorial Artist / Song Title Signature (elevated in gaps, whispered cleanly below exit lane) */}
      {track && !isLoading && (
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={
            showElevatedSignature
              ? { top: '48%', y: '-50%', scale: 1.18, opacity: 0.94 }
              : { top: '68%', y: '0%', scale: 1, opacity: 1 }
          }
          transition={
            reducedMotion
              ? { duration: 0.2 }
              : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
          }
          className="pointer-events-none absolute left-1/2 z-20 flex max-w-[82vw] -translate-x-1/2 flex-col items-center text-center"
        >
          <span
            style={{
              textShadow: '0 2px 12px rgba(0,0,0,0.92), 0 0 22px rgba(0,0,0,0.65)',
            }}
            className={`truncate max-w-full font-semibold uppercase tracking-[0.26em] transition-colors duration-500 ${
              showElevatedSignature
                ? 'text-[clamp(1.1rem,2.4vw,2rem)] text-white/95'
                : 'text-[clamp(0.7rem,1.05vw,0.92rem)] text-white/82'
            }`}
          >
            {track.artist}
          </span>
          <span
            style={{
              textShadow: '0 2px 10px rgba(0,0,0,0.90), 0 0 18px rgba(0,0,0,0.58)',
            }}
            className={`mt-1 truncate max-w-full font-medium uppercase tracking-[0.34em] transition-colors duration-500 ${
              showElevatedSignature
                ? 'text-[clamp(0.68rem,1.1vw,0.9rem)] text-white/82'
                : 'text-[clamp(0.56rem,0.78vw,0.68rem)] text-white/62'
            }`}
          >
            {track.title}
          </span>
        </motion.div>
      )}

      {/* Layer 4: Continuous Critically-Damped 3D Z-Tunnel Stage (Zero Per-Frame Filter Thrash) */}
      {track && (
        <div
          style={{ perspective: '920px' }}
          className="pointer-events-none relative z-30 flex h-full w-full items-center justify-center px-6"
        >
          {isLoading ? (
            <p
              style={{ textShadow: '0 2px 10px rgba(0,0,0,0.92)' }}
              className="text-xs font-medium uppercase tracking-[0.28em] text-white/88"
            >
              Syncing kinetic lyrics...
            </p>
          ) : (
            <div
              ref={tunnelSwayRef}
              style={{ transformStyle: 'preserve-3d' }}
              className="relative flex h-64 w-full max-w-5xl items-center justify-center will-change-transform"
            >
              {visibleTunnelWords.map((word) => (
                <div
                  key={word.id}
                  ref={(el) => {
                    if (el) {
                      registerWordNode(word.id).root = el;
                    } else {
                      wordNodeRefs.current.delete(word.id);
                    }
                  }}
                  style={{
                    opacity: 0,
                    visibility: 'hidden',
                    pointerEvents: 'none',
                    transformStyle: 'preserve-3d',
                  }}
                  className="absolute flex items-center justify-center text-center whitespace-nowrap will-change-[transform,opacity]"
                >
                  <button
                    type="button"
                    onClick={() => seekToLine(word.lineTimeMs)}
                    style={WORD_FONT_STYLE}
                    className="relative inline-flex cursor-pointer items-center justify-center border-0 bg-transparent px-3 py-1 font-extrabold leading-[0.96] tracking-[-0.045em] text-white focus:outline-none"
                  >
                    {/* Static pre-blurred velocity-driven luminous comet trails (screen-blended, zero grey mud) */}
                    {enableBlurLayers &&
                      trailBlurLevels.map((blurPx, trailIdx) => (
                        <span
                          key={blurPx}
                          ref={(el) => {
                            const entry = el
                              ? registerWordNode(word.id)
                              : wordNodeRefs.current.get(word.id);
                            if (entry) entry.trails[trailIdx] = el;
                          }}
                          aria-hidden="true"
                          style={{
                            opacity: 0,
                            filter: `blur(${blurPx}px)`,
                            mixBlendMode: 'screen',
                            backfaceVisibility: 'hidden',
                            color:
                              trailIdx === 0
                                ? '#ffffff'
                                : 'color-mix(in srgb, #ffffff 68%, var(--kinetic-accent) 32%)',
                            textShadow:
                              trailIdx === 0
                                ? '0 0 22px var(--kinetic-accent)'
                                : '0 0 28px var(--kinetic-accent)',
                          }}
                          className="pointer-events-none absolute inset-0 inline-flex items-center justify-center px-3 py-1 will-change-[transform,opacity]"
                        >
                          {renderWordContent(word, true)}
                        </span>
                      ))}

                    {/* Static pre-blurred DOF & luminous motion-smear crossfade layer */}
                    {enableBlurLayers && (
                      <span
                        ref={(el) => {
                          const entry = el
                            ? registerWordNode(word.id)
                            : wordNodeRefs.current.get(word.id);
                          if (entry) entry.softBlur = el;
                        }}
                        aria-hidden="true"
                        style={{
                          opacity: 0,
                          filter: 'blur(4px)',
                          mixBlendMode: 'screen',
                          backfaceVisibility: 'hidden',
                        }}
                        className="pointer-events-none absolute inset-0 inline-flex items-center justify-center px-3 py-1 text-white will-change-[transform,opacity]"
                      >
                        {renderWordContent(word, true)}
                      </span>
                    )}

                    {/* Pre-blurred arrival glow halo (opacity & transform only, blooms radiantly as word comes up) */}
                    <span
                      ref={(el) => {
                        const entry = el
                          ? registerWordNode(word.id)
                          : wordNodeRefs.current.get(word.id);
                        if (entry) entry.glow = el;
                      }}
                      aria-hidden="true"
                      style={{
                        opacity: 0,
                        color: '#FFFFFF',
                        filter: performanceMode === 'low' ? undefined : 'blur(7px)',
                        textShadow:
                          '0 0 14px rgba(255,255,255,0.96), 0 0 32px rgba(255,255,255,0.74), 0 0 58px color-mix(in srgb, #ffffff 45%, var(--kinetic-accent) 55%)',
                        mixBlendMode: 'screen',
                        backfaceVisibility: 'hidden',
                      }}
                      className="pointer-events-none absolute inset-0 inline-flex items-center justify-center px-3 py-1 will-change-[transform,opacity]"
                    >
                      {renderWordContent(word, true)}
                    </span>

                    {/* Crisp hero foreground layer */}
                    <span
                      ref={(el) => {
                        const entry = el
                          ? registerWordNode(word.id)
                          : wordNodeRefs.current.get(word.id);
                        if (entry) entry.crisp = el;
                      }}
                      style={{
                        opacity: 1,
                        color: '#FFFFFF',
                        WebkitTextStroke: '1.25px rgba(0, 0, 0, 0.34)',
                        paintOrder: 'stroke fill',
                        textShadow: WORD_TEXT_SHADOW,
                        backfaceVisibility: 'hidden',
                      }}
                      className="relative inline-flex items-center justify-center will-change-[opacity]"
                    >
                      {renderWordContent(word, false)}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      </div>
      </div>
    </div>
  );
});
