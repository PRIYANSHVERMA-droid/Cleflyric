import type { ArtworkPalette, TrackMetadata } from '@/types/cleflyric';
import {
  analyzeLineSemantics,
  analyzeSongLyricIdentity,
  type SongWorld,
} from '@/utils/lyricDirector';
import { hashSeed, type TimedLine } from '@/utils/lyricTimeline';
import type { SongVibeProfile } from '@/utils/songVibe';
import { getSongBpm, hexToRgb } from '@/utils/starBeat';

export type Layout = 'mixed-poster' | 'stacked-editorial' | 'horizontal-ribbon' | 'hero-climax';
export type BlockDir = 'right' | 'down' | 'up' | 'diag-down-right' | 'diag-up-right';
export type SongPersonality =
  | 'velvet-pop'
  | 'noir-cinema'
  | 'voltage-club'
  | 'poster-anthem'
  | 'astral-dream'
  | 'indie-editorial';
export type WatermarkStyle =
  | 'monolith-outline'
  | 'stacked-duotone'
  | 'diagonal-poster'
  | 'framed-editorial';
export type WalkPattern =
  | 'cinematic-labyrinth'
  | 'editorial-drift'
  | 'ascending-gallery'
  | 'kinetic-sweep';
export type AmbientMoteKind =
  | 'none'
  | 'fine-dust'
  | 'warm-embers'
  | 'soft-bokeh'
  | 'rain-streaks';

export interface SpatialFontPairing {
  id: string;
  bodyFont: string;
  heroFont: string;
  outlineFont: string;
  bodyWeight: number;
  heroWeight: number;
  strokeWidthEm: number;
  caseBias: 'mixed' | 'lowercase-intimate' | 'uppercase-bold';
  italicHeroes: boolean;
}

export interface SpatialSongProfile {
  seed: number;
  personality: SongPersonality;
  bpm: number;
  energy: number;
  world: SongWorld;
  fontPairing: SpatialFontPairing;
  colors: {
    bg1: string;
    bg2: string;
    bg1Unit: [number, number, number];
    bg2Unit: [number, number, number];
    primaryRgb: [number, number, number];
    secondaryRgb: [number, number, number];
    chorusColorRgb: [number, number, number];
    inkRgb: [number, number, number];
    strokeRgb: [number, number, number];
    heroInkRgb: [number, number, number];
    ink: string;
    inkSung: string;
    inkUpcoming: string;
    strokeUpcoming: string;
    strokeLit: string;
    heroInk: string;
    glowRgb: [number, number, number];
  };
  camera: {
    springOmega: number;
    rowStaggerFactor: number;
    transitionScale: number;
    followSpeed: number;
    beatZoomAmount: number;
    panTiltDeg: number;
    walkPattern: WalkPattern;
  };
  shaderSwirl: number;
  moteKind: AmbientMoteKind;
  moteStyleId: number; // 0 none, 1 dust, 2 embers, 3 bokeh, 4 rain shimmer
  watermark: {
    style: WatermarkStyle;
    primary: string;
    secondary: string;
  };
  waveformSeed: number[];
}

export interface SpatialWord {
  text: string;
  startMs: number;
  endMs: number;
  aside: boolean;
  outline?: boolean;
  scale?: number;
  heroFont?: boolean;
  italic?: boolean;
}

export interface SpatialRow {
  words: SpatialWord[];
  kind: 'poster' | 'stack' | 'ribbon' | 'setup' | 'hero' | 'response';
}

export interface SpatialBlock {
  index: number;
  archetype: Layout;
  isChorus: boolean;
  startMs: number;
  endMs: number;
  rows: SpatialRow[];
  words: SpatialWord[];
  dir: BlockDir;
}

const CLEAN_SANS_OUTLINE =
  "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

const FONT_PAIRINGS: Record<SongPersonality, SpatialFontPairing> = {
  'velvet-pop': {
    id: 'geometric-reference',
    bodyFont: "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif",
    heroFont: CLEAN_SANS_OUTLINE,
    outlineFont: CLEAN_SANS_OUTLINE,
    bodyWeight: 400,
    heroWeight: 600,
    strokeWidthEm: 0.013,
    caseBias: 'mixed',
    italicHeroes: false,
  },
  'noir-cinema': {
    id: 'cormorant-noir',
    bodyFont: "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif",
    heroFont: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
    outlineFont: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
    bodyWeight: 300,
    heroWeight: 600,
    strokeWidthEm: 0.011,
    caseBias: 'lowercase-intimate',
    italicHeroes: true,
  },
  'voltage-club': {
    id: 'syne-neon',
    bodyFont: "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif",
    heroFont: "'Syne', 'Plus Jakarta Sans', system-ui, sans-serif",
    outlineFont: CLEAN_SANS_OUTLINE,
    bodyWeight: 400,
    heroWeight: 700,
    strokeWidthEm: 0.015,
    caseBias: 'uppercase-bold',
    italicHeroes: false,
  },
  'poster-anthem': {
    id: 'oswald-poster',
    bodyFont: "'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif",
    heroFont: "'Oswald', 'Plus Jakarta Sans', system-ui, sans-serif",
    outlineFont: CLEAN_SANS_OUTLINE,
    bodyWeight: 400,
    heroWeight: 700,
    strokeWidthEm: 0.014,
    caseBias: 'uppercase-bold',
    italicHeroes: false,
  },
  'astral-dream': {
    id: 'astral-syne',
    bodyFont: "'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif",
    heroFont: "'Playfair Display', 'Cormorant Garamond', Georgia, serif",
    outlineFont: "'Playfair Display', 'Cormorant Garamond', Georgia, serif",
    bodyWeight: 300,
    heroWeight: 500,
    strokeWidthEm: 0.011,
    caseBias: 'mixed',
    italicHeroes: true,
  },
  'indie-editorial': {
    id: 'bricolage-indie',
    bodyFont: "'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif",
    heroFont: "'Bricolage Grotesque', 'Syne', system-ui, sans-serif",
    outlineFont: CLEAN_SANS_OUTLINE,
    bodyWeight: 400,
    heroWeight: 700,
    strokeWidthEm: 0.013,
    caseBias: 'mixed',
    italicHeroes: false,
  },
};

const WATERMARK_STYLES: readonly WatermarkStyle[] = [
  'monolith-outline',
  'stacked-duotone',
  'diagonal-poster',
  'framed-editorial',
];

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'of',
  'for', 'by', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'it', 'its',
  'so', 'as', 'do', 'did', 'my', 'me', 'i', "i'm", "i'll", "i've", 'we', 'us',
  'he', 'him', 'she', 'her', 'they', 'them', 'your', 'you', "you're", "you'll",
  'that', 'this', 'with', 'from', 'just', 'not', 'no', 'oh', 'uh', 'ah', 'ya',
  'yeah', 'na', 'la', 'ha', 'ke', 'ki', 'ka', 'ko', 'se', 'hai', 'ho', 'mein',
]);

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToUnit([r, g, b]: [number, number, number]): [number, number, number] {
  return [r / 255, g / 255, b / 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const wrapH = ((h % 1) + 1) % 1;
  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clampByte(hue2rgb(p, q, wrapH + 1 / 3) * 255),
    clampByte(hue2rgb(p, q, wrapH) * 255),
    clampByte(hue2rgb(p, q, wrapH - 1 / 3) * 255),
  ];
}

function rgbToHex([r, g, b]: [number, number, number]): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => clampByte(v).toString(16).padStart(2, '0'))
      .join('')
  );
}

function tuneLobe(
  rgb: [number, number, number],
  hueShift = 0,
  minSat = 0.54,
  maxSat = 0.88,
  minLum = 0.42,
  maxLum = 0.62
): [number, number, number] {
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  return hslToRgb(
    h + hueShift,
    Math.min(maxSat, Math.max(minSat, s)),
    Math.min(maxLum, Math.max(minLum, l))
  );
}

function pickPersonality(
  world: SongWorld,
  mood: SongVibeProfile['mood'],
  energy: number,
  seed: number
): SongPersonality {
  if (mood === 'sad' || world === 'rain-heartbreak') return 'noir-cinema';
  if (world === 'fire-rebel' || world === 'money-flex') return 'poster-anthem';
  if (mood === 'pop-party' && energy >= 1.12) return 'voltage-club';
  if (world === 'cosmos') return 'astral-dream';
  if (world === 'journey') return 'indie-editorial';
  if (world === 'night-city' && seed % 2 === 1) return 'voltage-club';
  if (mood === 'romantic' && energy < 0.9) return 'noir-cinema';
  return seed % 5 === 0 ? 'indie-editorial' : 'velvet-pop';
}

function moteToId(kind: AmbientMoteKind): number {
  switch (kind) {
    case 'fine-dust':
      return 1;
    case 'warm-embers':
      return 2;
    case 'soft-bokeh':
      return 3;
    case 'rain-streaks':
      return 4;
    default:
      return 0;
  }
}

function pickMoteKind(
  personality: SongPersonality,
  world: SongWorld,
  seed: number
): AmbientMoteKind {
  if (world === 'rain-heartbreak') return seed % 3 === 0 ? 'soft-bokeh' : 'rain-streaks';
  switch (personality) {
    case 'poster-anthem':
      return 'warm-embers';
    case 'noir-cinema':
      return seed % 2 === 0 ? 'soft-bokeh' : 'rain-streaks';
    case 'astral-dream':
      return 'fine-dust';
    case 'voltage-club':
      return seed % 2 === 0 ? 'warm-embers' : 'fine-dust';
    default:
      return seed % 4 === 0 ? 'soft-bokeh' : 'fine-dust';
  }
}

function cleanWatermarkTitle(track: TrackMetadata | null): { primary: string; secondary: string } {
  const rawTitle = (track?.title ?? '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*-\s*(remaster|remix|live|version|edit|acoustic|slowed|reverb).*/i, '')
    .trim();
  const primary = (rawTitle || 'SONORA').slice(0, 22).trim().toUpperCase();
  const secondary = (track?.artist || 'SPATIAL TYPE').slice(0, 26).trim().toUpperCase();
  return { primary, secondary };
}

function buildWaveformSeed(seed: number, energy: number): number[] {
  const amp = 0.78 + Math.min(0.32, Math.max(0, (energy - 0.55) * 0.4));
  return Array.from({ length: 44 }, (_, i) => {
    const pos = i / 43;
    const bell = 0.46 + 0.54 * Math.pow(Math.sin(pos * Math.PI), 0.62);
    const wave =
      6 +
      7.2 * Math.abs(Math.sin(seed * 0.017 + i * 0.21)) +
      5.2 * Math.abs(Math.cos(seed * 0.031 + i * 1.9));
    return Math.min(20, Math.max(5, Number((wave * bell * amp).toFixed(2))));
  });
}

export function buildSpatialSongProfile(
  track: TrackMetadata | null,
  lines: TimedLine[],
  palette: ArtworkPalette,
  vibe: SongVibeProfile
): SpatialSongProfile {
  const identity = analyzeSongLyricIdentity(track, lines, palette, vibe);
  const seed = hashSeed(`${track?.id ?? 'default'}::${track?.title ?? ''}::${track?.artist ?? ''}`);
  const energy = Math.min(1.4, Math.max(0.5, vibe.energy));
  const bpm = getSongBpm(energy, track?.id);
  const personality = pickPersonality(identity.world, vibe.mood, energy, seed);
  const fontPairing = FONT_PAIRINGS[personality];

  // Derive 100% of colors from album art / vibe palette
  const rawPrimary = hexToRgb(palette.primary || identity.accentHex, [190, 92, 62]);
  const rawSecondary = hexToRgb(palette.secondary || identity.secondaryHex, [139, 92, 246]);
  const rawAccent = hexToRgb(palette.accent || identity.accentHex, [225, 29, 72]);

  const primaryRgb = tuneLobe(rawPrimary, 0, 0.56, 0.88, 0.34, 0.46);
  const [pH] = rgbToHsl(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  const [sH] = rgbToHsl(rawSecondary[0], rawSecondary[1], rawSecondary[2]);
  const hueSep = Math.min(Math.abs(pH - sH), 1 - Math.abs(pH - sH));

  // Counter-glow separates smoothly even on monochrome artwork
  const secondaryRgb =
    hueSep < 0.07
      ? tuneLobe(rawPrimary, seed % 2 === 0 ? 0.1 : -0.1, 0.52, 0.84, 0.32, 0.44)
      : tuneLobe(rawSecondary, 0, 0.5, 0.82, 0.3, 0.42);

  // Vivid chorus bloom color (deep velvety crimson/amber/cobalt — never washed-out pastel)
  const [aH] = rgbToHsl(rawAccent[0], rawAccent[1], rawAccent[2]);
  const chorusHueDiff = Math.min(Math.abs(pH - aH), 1 - Math.abs(pH - aH));
  const chorusShift = chorusHueDiff < 0.08 ? (seed % 2 === 0 ? -0.12 : 0.12) : 0;
  const chorusColorRgb = tuneLobe(rawAccent, chorusShift, 0.68, 0.94, 0.38, 0.5);
  const [cH] = rgbToHsl(chorusColorRgb[0], chorusColorRgb[1], chorusColorRgb[2]);

  const bg1Rgb = hslToRgb(pH + 0.02, 0.36, 0.022);
  const bg2Rgb = hslToRgb(sH, 0.32, 0.011);
  const bg1 = rgbToHex(bg1Rgb);
  const bg2 = rgbToHex(bg2Rgb);

  const inkRgb = hslToRgb(cH, 0.18, 0.965);
  const strokeRgb = hslToRgb(cH, 0.22, 0.98);
  const heroInkRgb = hslToRgb(cH, 0.34, 0.93);
  const ink = rgbToHex(inkRgb);
  const inkSungRgb = hslToRgb(pH, 0.12, 0.92);
  const inkSung = `rgba(${inkSungRgb[0]}, ${inkSungRgb[1]}, ${inkSungRgb[2]}, 0.78)`;
  const inkUpcomingRgb = hslToRgb(pH, 0.08, 0.92);
  const inkUpcoming = `rgba(${inkUpcomingRgb[0]}, ${inkUpcomingRgb[1]}, ${inkUpcomingRgb[2]}, 0.095)`;
  const strokeUpcoming = `rgba(${inkUpcomingRgb[0]}, ${inkUpcomingRgb[1]}, ${inkUpcomingRgb[2]}, 0.085)`;
  const strokeLit = rgbToHex(strokeRgb);
  const heroInk = rgbToHex(heroInkRgb);

  // Personality-driven camera spring, row silk stagger, swirl, and walk choreography
  let springOmega = 13.6;
  let rowStaggerFactor = 0.2;
  let beatZoomAmount = 0.015;
  let panTiltDeg = 0.55;
  let shaderSwirl = 0.85;
  let walkPattern: WalkPattern = 'cinematic-labyrinth';

  switch (personality) {
    case 'noir-cinema':
      springOmega = 9.8;
      rowStaggerFactor = 0.27;
      beatZoomAmount = 0.01;
      panTiltDeg = 0;
      shaderSwirl = 0.65;
      walkPattern = 'editorial-drift';
      break;
    case 'voltage-club':
      springOmega = 16.2;
      rowStaggerFactor = 0.14;
      beatZoomAmount = 0.024;
      panTiltDeg = 1.4;
      shaderSwirl = 1.25;
      walkPattern = 'kinetic-sweep';
      break;
    case 'poster-anthem':
      springOmega = 14.8;
      rowStaggerFactor = 0.16;
      beatZoomAmount = 0.022;
      panTiltDeg = 0.95;
      shaderSwirl = 1.05;
      walkPattern = 'kinetic-sweep';
      break;
    case 'astral-dream':
      springOmega = 11.4;
      rowStaggerFactor = 0.24;
      beatZoomAmount = 0.012;
      panTiltDeg = 0.35;
      shaderSwirl = 1.15;
      walkPattern = 'ascending-gallery';
      break;
    case 'indie-editorial':
      springOmega = 12.6;
      rowStaggerFactor = 0.22;
      beatZoomAmount = 0.013;
      panTiltDeg = 0.45;
      shaderSwirl = 0.78;
      walkPattern = 'editorial-drift';
      break;
    default:
      springOmega = 13.6;
      rowStaggerFactor = 0.2;
      beatZoomAmount = 0.016;
      panTiltDeg = 0.65;
      shaderSwirl = 0.88;
      walkPattern = 'cinematic-labyrinth';
      break;
  }

  const transitionScale = Math.min(1.4, Math.max(0.68, 13.6 / springOmega));
  const followSpeed = springOmega * 0.85;

  const watermarkStyle = WATERMARK_STYLES[(seed >>> 2) % WATERMARK_STYLES.length];
  const { primary, secondary } = cleanWatermarkTitle(track);
  const moteKind = pickMoteKind(personality, identity.world, seed);

  return {
    seed,
    personality,
    bpm,
    energy,
    world: identity.world,
    fontPairing,
    colors: {
      bg1,
      bg2,
      bg1Unit: rgbToUnit(bg1Rgb),
      bg2Unit: rgbToUnit(bg2Rgb),
      primaryRgb,
      secondaryRgb,
      chorusColorRgb,
      inkRgb,
      strokeRgb,
      heroInkRgb,
      ink,
      inkSung,
      inkUpcoming,
      strokeUpcoming,
      strokeLit,
      heroInk,
      glowRgb: chorusColorRgb,
    },
    camera: {
      springOmega,
      rowStaggerFactor,
      transitionScale,
      followSpeed,
      beatZoomAmount,
      panTiltDeg,
      walkPattern,
    },
    shaderSwirl,
    moteKind,
    moteStyleId: moteToId(moteKind),
    watermark: {
      style: watermarkStyle,
      primary,
      secondary,
    },
    waveformSeed: buildWaveformSeed(seed, energy),
  };
}

function cadence(text: string): number {
  const letters = text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  const vowels = text.match(/[aeiouy]+/gi)?.length ?? 0;
  const pause = /[.!?,:;…]$/.test(text) ? 0.7 : 0;
  return 1 + Math.max(0, letters - 2) * 0.24 + Math.max(0, vowels - 1) * 0.45 + pause;
}

function timeWords(lines: readonly TimedLine[], bpm: number): SpatialWord[][] {
  let aside = false;
  const beatMs = 60_000 / Math.max(60, bpm);
  return lines.map((line, n) => {
    const cues = line.wordTimings?.startsMs;
    const limit = lines[n + 1]?.startMs ?? Infinity;
    const lastStart = cues?.[cues.length - 1] ?? 0;
    const end = Math.min(limit, line.wordTimings?.endMs ?? Math.max(line.endMs, lastStart + 300));
    const precise =
      cues?.length === line.words.length &&
      end > lastStart &&
      cues.every((ms, i) => ms >= line.startMs && (!i || ms > cues[i - 1]));
    const weights = line.words.map(cadence);
    const total = Math.max(1, weights.reduce((a, b) => a + b, 0));
    // Cap plain-LRC singing span using BPM so short lines before long pauses
    // still illuminate crisply on the vocal beat rather than stretching across silence.
    const estimatedSpan = Math.min(
      line.durationMs,
      Math.max(850, total * beatMs * 0.42)
    );
    let elapsed = 0;
    return line.words.map((text, i) => {
      if (text.includes('(')) aside = true;
      const startMs = precise ? cues[i] : line.startMs + estimatedSpan * (elapsed / total);
      elapsed += weights[i];
      const endMs = precise ? cues[i + 1] ?? end : line.startMs + estimatedSpan * (elapsed / total);
      const word: SpatialWord = { text, startMs, endMs, aside };
      if (text.includes(')')) aside = false;
      return word;
    });
  });
}

function phraseKey(words: SpatialWord[]): string {
  return words.map((w) => w.text.toLowerCase()).join(' ').replace(/[^\p{L}\p{M}\p{N} ]/gu, '').trim();
}

function groupPhrases(lines: readonly TimedLine[], bpm: number): SpatialWord[][] {
  const phrases: SpatialWord[][] = [];
  let group: SpatialWord[] = [];
  for (const line of timeWords(lines, bpm)) {
    if (!line.length) continue;
    if (group.length) {
      const last = group[group.length - 1];
      const gap = line[0].startMs - last.endMs;
      const response = line[0].aside || phraseKey(group) === phraseKey(line);
      const span = line[line.length - 1].endMs - group[0].startMs;
      if (
        gap > 650 ||
        group.length + line.length > 24 ||
        (!response &&
          (group.length >= 10 ||
            last.endMs - group[0].startMs >= 3550 ||
            (span > 5950 && group.length >= 5)))
      ) {
        phrases.push(group);
        group = [];
      }
    }
    group.push(...line);
    while (group.length > 24) {
      phrases.push(group.splice(0, Math.ceil(group.length / Math.ceil(group.length / 20))));
    }
  }
  if (group.length) phrases.push(group);
  return phrases;
}

function splitRows(words: SpatialWord[], proportions: number[]): SpatialWord[][] {
  const parts = proportions.slice(0, words.length);
  const result: SpatialWord[][] = [];
  let start = 0;
  for (let row = 0; row < parts.length - 1; row++) {
    const remaining = words.slice(start);
    const sizes = remaining.map((w) => w.text.length + 1);
    const target =
      (sizes.reduce((a, b) => a + b, 0) * parts[row]) /
      parts.slice(row).reduce((a, b) => a + b, 0);
    const maxCount = remaining.length - (parts.length - row - 1);
    let count = 1;
    let size = sizes[0];
    while (count < maxCount && size + sizes[count] / 2 <= target) {
      size += sizes[count++];
    }
    result.push(words.slice(start, start + count));
    start += count;
  }
  if (words.length) result.push(words.slice(start));
  return result;
}

function lower(text: string): string {
  return /^I(?:['’]|$)/.test(text) ? text : text.toLowerCase();
}

function cleanTok(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
}

function pickDir(
  archetype: Layout,
  index: number,
  pattern: WalkPattern,
  prevDir: BlockDir | undefined,
  prevWasRibbon: boolean,
  seed: number
): BlockDir {
  if (index === 0) return 'down';
  if (prevWasRibbon) return 'down';
  if (archetype === 'horizontal-ribbon') {
    return 'down';
  }
  let pool: readonly BlockDir[];
  switch (pattern) {
    case 'ascending-gallery':
      pool = ['down', 'diag-down-right', 'down', 'down'];
      break;
    case 'editorial-drift':
      pool = ['down', 'down', 'diag-down-right', 'down'];
      break;
    case 'kinetic-sweep':
      pool = ['down', 'diag-down-right', 'down', 'right'];
      break;
    default:
      pool = ['down', 'down', 'diag-down-right', 'down', 'diag-down-right'];
      break;
  }
  const opposite: Partial<Record<BlockDir, BlockDir>> = { up: 'down', down: 'up' };
  let chosen = pool[(index + seed) % pool.length];
  if (prevDir && chosen === opposite[prevDir]) {
    chosen = 'down';
  }
  return chosen;
}

function compose(
  words: SpatialWord[],
  index: number,
  isChorus: boolean,
  titleTokens: Set<string>,
  profile: SpatialSongProfile,
  semanticHero: string,
  previous?: Layout
): SpatialRow[] {
  let last = words.length - 1;
  while (last > 0 && words[last].aside) last--;
  const echo = words.findIndex((word, i) => i > 0 && word.aside);
  const half = Math.floor(words.length / 2);
  const repeated = half > 0 && phraseKey(words.slice(0, half)) === phraseKey(words.slice(half));
  const isEcho =
    repeated ||
    (echo >= 3 && words.length - echo >= 4 && words.slice(echo).every((word) => word.aside));

  const lastClean = cleanTok(words[last].text);
  const lastDuration = words[last].endMs - words[last].startMs;
  const lastIsTitle = titleTokens.has(lastClean);
  const lastIsSemantic = semanticHero.length >= 3 && lastClean === semanticHero;
  const isNonLexicalVocal =
    /^(?:mm+|hm+|uh+|oh+|ah+|ooh+|whoa+|woah+|yeah+|hey+|la+|na+|da+|ha+)(?:-(?:mm+|hm+|uh+|oh+|ah+|ooh+|whoa+|woah+|yeah+|hey+|la+|na+|da+|ha+))*$/i.test(
      words[last].text.replace(/[^a-zA-Z-]/g, '')
    );
  const climax =
    !isEcho &&
    !isNonLexicalVocal &&
    !words[last].aside &&
    !(index === 0 && words.length <= 3) &&
    lastClean.length >= 4 &&
    (last === 0 ||
      ((echo < 0 || echo > last) &&
        (last < words.length - 1 ||
          lastIsTitle ||
          lastIsSemantic ||
          lastDuration >= 700 ||
          previous === 'horizontal-ribbon' ||
          (index + profile.seed) % 5 === 3)));

  if (climax) {
    const setup = words.slice(0, last);
    const rows = splitRows(setup, setup.length > 10 ? [1, 1, 0.8] : setup.length > 4 ? [1, 0.8] : [1]);
    const useCaps = profile.fontPairing.caseBias !== 'lowercase-intimate' || lastIsTitle;
    words[last].text = useCaps ? words[last].text.toUpperCase() : words[last].text;
    words[last].heroFont = true;
    words[last].italic = profile.fontPairing.italicHeroes && !useCaps;
    const result: SpatialRow[] = rows.map((line) => ({ kind: 'setup', words: line }));
    result.push({ kind: 'hero', words: [words[last]] });
    if (last + 1 < words.length) result.push({ kind: 'response', words: words.slice(last + 1) });
    return result;
  }

  const ribbon =
    !isEcho &&
    words.length >= 4 &&
    previous !== 'horizontal-ribbon' &&
    (isChorus || previous === 'stacked-editorial' || previous === 'hero-climax' || (index + profile.seed) % 5 === 2);

  if (ribbon) {
    words.forEach((word, i) => {
      const clean = cleanTok(word.text);
      const isTitle = titleTokens.has(clean);
      const held = word.endMs - word.startMs >= 560;
      const emphatic =
        !word.aside &&
        (isTitle || (previous === 'hero-climax' && i > 0) || (isChorus && held));
      const useUpper = emphatic && profile.fontPairing.caseBias !== 'lowercase-intimate';
      word.text = useUpper ? word.text.toUpperCase() : lower(word.text);
      word.outline =
        word.text.startsWith('(') || (emphatic && (isTitle || i % 4 === 1));
      word.heroFont = emphatic || isTitle;
      word.italic = profile.fontPairing.italicHeroes && !useUpper && held;
      word.scale = isTitle
        ? 1.24
        : emphatic
          ? 1.14
          : [0.92, 1.12, 0.84, 1.08, 1][(i + (profile.seed % 3)) % 5];
    });
    return [{ kind: 'ribbon', words }];
  }

  if (isEcho || previous === 'mixed-poster' || words.length < 5) {
    const pivot = repeated ? half : echo;
    const parts = isEcho ? [words.slice(0, pivot), words.slice(pivot)] : [words];
    return parts.flatMap((part) => {
      const count = Math.min(isEcho ? 2 : 4, Math.max(1, Math.round(phraseKey(part).length / 19)));
      return splitRows(part, isEcho && count === 2 ? [1.18, 1] : Array(count).fill(1)).map(
        (line, rIdx): SpatialRow => {
          for (const w of line) {
            if (profile.fontPairing.caseBias === 'uppercase-bold' && !w.aside && rIdx === 0) {
              w.text = w.text.toUpperCase();
              w.heroFont = true;
            } else if (profile.fontPairing.italicHeroes && rIdx === count - 1) {
              w.italic = true;
              w.heroFont = true;
            }
          }
          return { kind: 'stack', words: line };
        }
      );
    });
  }

  const count = words.length >= 10 ? 4 : words.length >= 7 ? 3 : 2;
  return splitRows(words, [1.16, 0.94, 1.2, 0.84].slice(0, count)).map((line, i) => {
    const rowUpper =
      profile.fontPairing.caseBias === 'uppercase-bold'
        ? i % 2 === 0 || line.length <= 2
        : profile.fontPairing.caseBias === 'lowercase-intimate'
          ? i === 0 && isChorus
          : i % 2 === 0;
    for (const w of line) {
      w.text = rowUpper ? w.text.toUpperCase() : w.text.toLowerCase();
      w.heroFont = rowUpper;
      w.italic = profile.fontPairing.italicHeroes && !rowUpper;
      if (titleTokens.has(cleanTok(w.text)) && !w.aside) {
        w.outline = true;
        w.heroFont = true;
      }
    }
    return { kind: 'poster', words: line };
  });
}

export function compileSpatialCanvas(
  lines: readonly TimedLine[],
  profile: SpatialSongProfile,
  track: TrackMetadata | null,
  reducedMotion = false
): SpatialBlock[] {
  const phrases = groupPhrases(lines, profile.bpm);
  if (phrases.length === 0) return [];

  const titleTokens = new Set(
    (track?.title ?? '')
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .split(/[^\p{L}\p{N}']+/u)
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
  );

  const freq = new Map<string, number>();
  for (const words of phrases) {
    const key = phraseKey(words);
    if (key) freq.set(key, (freq.get(key) ?? 0) + 1);
  }

  const fallbackIdentity = {
    seed: profile.seed,
    world: profile.world,
    worldLabel: profile.world,
    accentHex: '#ffffff',
    secondaryHex: '#ffffff',
    neonRgb: profile.colors.primaryRgb,
    neonSecondaryRgb: profile.colors.secondaryRgb,
    surfaceStyle: 'noir' as const,
    displayFont: profile.fontPairing.heroFont,
    newspaperMasthead: '',
    newspaperPaperBg: '',
    newspaperDeskBg: '',
    newspaperInk: '',
    mapPalette: 'midnight-navy' as const,
    mapTopology: 'city-grid' as const,
    mapRegion: { city: '', streetA: '', streetB: '', landmark: '', routeCodeA: '', routeCodeB: '' },
    ambientEffect: 'bokeh' as const,
    songTopSubjects: ['aurora-vibe', 'aurora-vibe', 'aurora-vibe'] as const,
    calendarTag: '',
    calendarSlot: '',
    fileSizeLabel: '',
    fileProfile: '',
  };

  const blocks: SpatialBlock[] = [];
  for (const words of phrases) {
    const index = blocks.length;
    const prev = blocks[index - 1];
    const key = phraseKey(words);
    const isChorus =
      (freq.get(key) ?? 0) >= 2 ||
      words.some((w) => !w.aside && titleTokens.has(cleanTok(w.text)));

    const syntheticLine: TimedLine = {
      lineIndex: index,
      text: words.map((w) => w.text).join(' '),
      startMs: words[0].startMs,
      endMs: words[words.length - 1].endMs,
      durationMs: Math.max(1, words[words.length - 1].endMs - words[0].startMs),
      words: words.map((w) => w.text),
    };
    const semanticHero = cleanTok(
      analyzeLineSemantics(
        syntheticLine,
        track,
        fallbackIdentity as unknown as Parameters<typeof analyzeLineSemantics>[2]
      ).heroWord
    );

    let rows = compose(
      words,
      index,
      isChorus,
      titleTokens,
      profile,
      semanticHero,
      prev?.archetype
    );

    if (reducedMotion && rows[0].kind === 'ribbon') {
      words.forEach((word) => {
        word.outline = false;
      });
      rows = splitRows(words, [1, 1, 1, 1]).map((row) => ({ kind: 'stack', words: row }));
    }

    const type = rows[0].kind;
    const archetype: Layout =
      type === 'poster'
        ? 'mixed-poster'
        : type === 'stack'
          ? 'stacked-editorial'
          : type === 'ribbon'
            ? 'horizontal-ribbon'
            : 'hero-climax';

    const dir = pickDir(
      archetype,
      index,
      profile.camera.walkPattern,
      prev?.dir,
      prev?.archetype === 'horizontal-ribbon',
      profile.seed
    );

    blocks.push({
      index,
      archetype,
      isChorus,
      words,
      rows,
      startMs: words[0].startMs,
      endMs: words[words.length - 1].endMs,
      dir,
    });
  }
  return blocks;
}

function latestStart(items: readonly { startMs: number }[], ms: number): number {
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (items[mid].startMs <= ms) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

export function findActiveSpatialPosition(
  blocks: readonly SpatialBlock[],
  ms: number,
  synced: boolean
) {
  const end = blocks[blocks.length - 1]?.endMs ?? 0;
  const time = !synced && end > 0 ? Math.max(0, ms) % end : Math.max(0, ms);
  const index = Math.max(0, latestStart(blocks, time));
  const block = blocks[index];
  const word = block ? latestStart(block.words, time) : -1;
  return {
    index,
    word,
    time,
    gap: !block || word < 0 || time > block.endMs + 850,
  };
}

export function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

/**
 * Returns frosted-glass whole-word glow values for a single word at `time`:
 * - `rim`: crisp edge stroke wakes quickly (~75-115ms, cubic ease-out)
 * - `lit`: smooth whole-word frosted-glass fill bloom (~110-190ms, cubic ease-out)
 * - `active`: rises with `lit`, stays 1 while sung, then eases smoothly to 0 over 220ms
 */
export function computeWordGlow(
  word: SpatialWord,
  time: number
): { lit: number; active: number; rim: number } {
  const elapsed = time - word.startMs;
  if (elapsed <= 0) {
    // Subtle 90ms pre-beat rim wake so incoming phrases never look dead during camera lead
    if (elapsed > -90) {
      const pre = smooth((elapsed + 90) / 90);
      return { lit: pre * 0.08, active: 0, rim: pre * 0.38 };
    }
    return { lit: 0, active: 0, rim: 0 };
  }

  const rawDur = Math.max(120, word.endMs - word.startMs);
  const rimDur = Math.min(140, Math.max(85, rawDur * 0.46));
  const litDur = Math.min(260, Math.max(160, rawDur * 0.78));

  const tRim = Math.min(1, elapsed / rimDur);
  const tLit = Math.min(1, elapsed / litDur);
  const rim = 1 - Math.pow(1 - tRim, 3.2);
  const lit = 1 - Math.pow(1 - tLit, 3.4);

  let active = lit;
  if (time > word.endMs) {
    const fadeT = Math.min(1, (time - word.endMs) / 260);
    active = 1 - fadeT * fadeT * (3 - 2 * fadeT);
  }
  return { lit, active, rim };
}

export function spatialFocus(
  words: readonly SpatialWord[],
  centers: readonly { x: number; y: number }[],
  time: number
) {
  if (centers.length === 0) return { x: 0, y: 0 };
  let { x, y } = centers[0];
  for (let i = 1; i < words.length && i < centers.length; i++) {
    const cue = words[i].startMs;
    const before = Math.min(340, Math.max(120, (cue - words[i - 1].startMs) * 0.56));
    const after = Math.min(420, Math.max(160, (words[i].endMs - cue) * 0.78));
    if (time < cue - 340) break;
    const t = smooth((time - cue + before) / (before + after));
    x += (centers[i].x - centers[i - 1].x) * t;
    y += (centers[i].y - centers[i - 1].y) * t;
  }
  return { x, y };
}

export function followLevel(
  current: number,
  target: number,
  dt: number,
  attack: number,
  release: number
): number {
  const seconds = target > current ? attack : release;
  return target + (current - target) * Math.exp(-dt / Math.max(0.001, seconds));
}
