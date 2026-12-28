import type { ArtworkPalette, TrackMetadata } from '@/types/cleflyric';
import type { TimedLine } from '@/utils/lyricTimeline';
import type { SongMood, SongVibeProfile } from '@/utils/songVibe';

export type CinemaAct = 1 | 2 | 3 | 4 | 5;

export type CinemaShot =
  | 'chat'
  | 'card-lyrics'
  | 'shatter'
  | 'world-3a'
  | 'world-3b'
  | 'world-3c'
  | 'climax'
  | 'neon-dual'
  | 'neon-eye'
  | 'neon-reflect'
  | 'neon-outro';

export type LandscapeBiome =
  | 'flower-meadow'
  | 'mirror-ocean'
  | 'alpine-ridge'
  | 'rain-rooftop'
  | 'desert-dunes';

export type DreamscapeVariant = 'hilltop-chair' | 'sky-pier' | 'floating-frame';

export type ClimaxVariant =
  | 'inferno-flames'
  | 'lightning-storm'
  | 'solar-eclipse'
  | 'neon-smoke';

export type IrisPattern = 'starburst' | 'nebula' | 'concentric' | 'crescent';

export type MarqueeVariant = 'stacked-tilt' | 'angled-poster' | 'pulse-columns';

export type SilhouettePose = 'armchair' | 'standing-back' | 'standing-side';

export interface ChatScript {
  outgoing: string;
  receipt: string;
  reply1: string;
  reply2: string;
}

export interface FontPairing {
  script: string;
  display: string;
  kicker: string;
  marquee: string;
}

export interface CardColorGrade {
  bgDeep: string;
  bgMid: string;
  wallText: string;
  wallGlow: string;
  cardTop: string;
  cardBottom: string;
  cardBorder: string;
  bubbleSentStart: string;
  bubbleSentEnd: string;
  bubbleRecvBg: string;
  accentGlow: string;
  shardTint: string;
}

export interface WorldColorGrade {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  terrainNear: string;
  terrainFar: string;
  glow: string;
  rimLight: string;
  accent: string;
  starColor: string;
}

export interface ClimaxColorGrade {
  bgDeep: string;
  bgMid: string;
  core: string;
  outer: string;
  ember: string;
  titleTop: string;
  titleBottom: string;
  titleGlow: string;
  rim: string;
}

export interface NeonColorGrade {
  bgDeep: string;
  mid: string;
  primary: string;
  hot: string;
  soft: string;
  textGlow: string;
  irisOuter: string;
  irisInner: string;
  spiritCore: string;
}

export interface ShatterShard {
  /** Normalized triangle vertices inside [0, 1] x [0, 1] */
  pts: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
  cx: number;
  cy: number;
  /** Outward velocity magnitude in viewport fractions */
  vx: number;
  vy: number;
  /** Angular rotation speed in radians over full burst */
  vr: number;
  /** Crack reveal order [0..1] radiating from impact */
  crackOrder: number;
  /** Frost / tint opacity variation */
  alpha: number;
  /** Highlight intensity */
  glint: number;
  /** Subtle album-art tint flag for corner shards */
  hasAlbumGlint: boolean;
  /** Secondary flip angle for 2.5D tumbling */
  tiltSpeed: number;
}

export interface SongCinemaProfile {
  seed: number;
  chatScript: ChatScript;
  cardGrade: CardColorGrade;
  world3A: WorldColorGrade;
  world3B: WorldColorGrade;
  world3C: WorldColorGrade;
  climax: ClimaxColorGrade;
  neon: NeonColorGrade;
  landscapeBiome: LandscapeBiome;
  dreamscapeVariant: DreamscapeVariant;
  climaxVariant: ClimaxVariant;
  eyeIrisVariant: IrisPattern;
  marqueeVariant: MarqueeVariant;
  silhouettePose: SilhouettePose;
  fontPairing: FontPairing;
}

export interface CinemaTimelineState {
  act: CinemaAct;
  shot: CinemaShot;
  actProgress: number;
  shotProgress: number;
  shatterProgress: number;
  /** 0 empty, 1 sent, 2 read, 3 typing1, 4 reply1, 5 typing2, 6 reply2, 7 fade-out */
  chatStep: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** Rack-focus blur in px (0 when crisp) */
  rackFocusBlur: number;
  /** Outro card blend (0..1) */
  outroBlend: number;
  /** Wall backdrop visibility factor (0..1) */
  wallAlpha: number;
}

export interface FormattedCinemaLyric {
  kicker: string;
  main: string;
  scriptWord: string;
  scriptPosition: 'top' | 'bottom' | 'inline-end';
}

export function hashCinemaSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 220, g: 38, b: 68 };
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
}

function mixHex(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const k = clamp(t, 0, 1);
  return rgbToHex(
    ca.r + (cb.r - ca.r) * k,
    ca.g + (cb.g - ca.g) * k,
    ca.b + (cb.b - ca.b) * k
  );
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: (h / 6) * 360, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const lig = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

type MoodBucket = 'heartbreak' | 'romantic' | 'night-party' | 'dreamy';

const CHAT_SCRIPTS: Record<MoodBucket, Omit<ChatScript, 'receipt'>[]> = {
  heartbreak: [
    { outgoing: "Please don't leave me 🙏", reply1: 'Sorry', reply2: "It's over" },
    { outgoing: 'Are we really done?', reply1: "I'm tired of trying", reply2: 'Take care of yourself' },
    { outgoing: "I'm still waiting outside", reply1: "Don't wait for me", reply2: 'Go home please' },
    { outgoing: 'One last chance?', reply1: 'We had enough chances', reply2: 'Goodbye' },
    { outgoing: 'Do you still miss us?', reply1: 'It hurts to remember', reply2: 'Let me move on' },
    { outgoing: 'I never stopped loving you', reply1: "Love wasn't enough", reply2: "I'm sorry" },
  ],
  romantic: [
    { outgoing: 'You still awake?', reply1: 'Always for you', reply2: 'Meet me at the corner' },
    { outgoing: 'Look up at the sky right now', reply1: 'The stars are unreal', reply2: 'Wish you were here' },
    { outgoing: 'I heard our song again', reply1: 'Did you smile?', reply2: "I'm on my way over" },
    { outgoing: 'Promise you will stay?', reply1: 'Not going anywhere', reply2: 'Hold my hand first' },
    { outgoing: 'Thinking about last night', reply1: 'Best night of my life', reply2: 'Let us do it again' },
    { outgoing: 'Save me a seat by the window', reply1: 'Already saved it', reply2: 'Bring your hoodie' },
  ],
  'night-party': [
    { outgoing: 'Where is everyone tonight?', reply1: 'Rooftop is packed', reply2: 'Get up here now' },
    { outgoing: 'Midnight drive?', reply1: 'Keys are in my hand', reply2: 'Play that loud track' },
    { outgoing: 'City looks electric tonight', reply1: 'Neon everywhere', reply2: 'No sleep till sunrise' },
    { outgoing: 'DJ just dropped the intro', reply1: 'I can feel the bass', reply2: 'Front row in 2 mins' },
    { outgoing: 'Ready to lose our voices?', reply1: 'Born ready', reply2: 'Lights just went red' },
    { outgoing: 'Afterparty at the pier?', reply1: 'Already heading out', reply2: 'Tell them we are live' },
  ],
  dreamy: [
    { outgoing: 'Did you see the clouds turn gold?', reply1: 'Feels like a movie', reply2: 'Pause time right here' },
    { outgoing: 'Sometimes I wish we could rewind', reply1: 'Just to feel it once more', reply2: 'That sky was ours' },
    { outgoing: 'Do you hear the ocean tonight?', reply1: 'Even from up here', reply2: 'Breathe it all in' },
    { outgoing: 'I wrote a verse about that day', reply1: 'Send it to me', reply2: 'I still keep every note' },
    { outgoing: 'Halfway between sleep and sky', reply1: 'Stay right there', reply2: 'The quiet feels warm' },
    { outgoing: 'If I disappear for a while', reply1: "I'll find the horizon", reply2: 'Wait under the moon' },
  ],
};

const RECEIPTS = ['Read', 'Read 2:14 AM', 'Seen just now', 'Read 11:48 PM', 'Delivered'];

const LANDSCAPE_BIOMES: LandscapeBiome[] = [
  'flower-meadow',
  'mirror-ocean',
  'alpine-ridge',
  'rain-rooftop',
  'desert-dunes',
];

const DREAMSCAPE_VARIANTS: DreamscapeVariant[] = [
  'hilltop-chair',
  'sky-pier',
  'floating-frame',
];

const CLIMAX_VARIANTS: ClimaxVariant[] = [
  'inferno-flames',
  'lightning-storm',
  'solar-eclipse',
  'neon-smoke',
];

const IRIS_PATTERNS: IrisPattern[] = [
  'starburst',
  'nebula',
  'concentric',
  'crescent',
];

const MARQUEE_VARIANTS: MarqueeVariant[] = [
  'stacked-tilt',
  'angled-poster',
  'pulse-columns',
];

const SILHOUETTE_POSES: SilhouettePose[] = [
  'armchair',
  'standing-back',
  'standing-side',
];

const FONT_PAIRINGS: FontPairing[] = [
  {
    script: '"Dancing Script", "Caveat", cursive',
    display: '"Plus Jakarta Sans", "Syne", sans-serif',
    kicker: '"Plus Jakarta Sans", system-ui, sans-serif',
    marquee: '"Oswald", "Syne", sans-serif',
  },
  {
    script: '"Cormorant Garamond", "Playfair Display", serif',
    display: '"Syne", "Plus Jakarta Sans", sans-serif',
    kicker: '"Plus Jakarta Sans", system-ui, sans-serif',
    marquee: '"Oswald", "Bricolage Grotesque", sans-serif',
  },
  {
    script: '"Caveat", "Dancing Script", cursive',
    display: '"Bricolage Grotesque", "Plus Jakarta Sans", sans-serif',
    kicker: '"Plus Jakarta Sans", system-ui, sans-serif',
    marquee: '"Oswald", "Syne", sans-serif',
  },
  {
    script: '"Playfair Display", "Cormorant Garamond", serif',
    display: '"Oswald", "Syne", sans-serif',
    kicker: '"Plus Jakarta Sans", system-ui, sans-serif',
    marquee: '"Syne", "Oswald", sans-serif',
  },
];

const NEON_PRESETS: NeonColorGrade[] = [
  // Hot Magenta (closest match to video Act 5)
  {
    bgDeep: '#090006',
    mid: '#2d001b',
    primary: '#ff1f8f',
    hot: '#ff70c0',
    soft: '#ffa8db',
    textGlow: 'rgba(255, 31, 143, 0.85)',
    irisOuter: '#8d0048',
    irisInner: '#ff4dab',
    spiritCore: '#ffd6ee',
  },
  // Electric Cyan
  {
    bgDeep: '#00080c',
    mid: '#002838',
    primary: '#00d9ff',
    hot: '#6eeeff',
    soft: '#b5f6ff',
    textGlow: 'rgba(0, 217, 255, 0.85)',
    irisOuter: '#005e78',
    irisInner: '#4ce8ff',
    spiritCore: '#dcfbff',
  },
  // Neon Crimson Rose
  {
    bgDeep: '#0c0003',
    mid: '#38000f',
    primary: '#ff234c',
    hot: '#ff6f8a',
    soft: '#ffb0c0',
    textGlow: 'rgba(255, 35, 76, 0.85)',
    irisOuter: '#80001e',
    irisInner: '#ff5273',
    spiritCore: '#ffdbe3',
  },
  // Ultraviolet
  {
    bgDeep: '#05000c',
    mid: '#210042',
    primary: '#b44cff',
    hot: '#d594ff',
    soft: '#ebd1ff',
    textGlow: 'rgba(180, 76, 255, 0.85)',
    irisOuter: '#51118c',
    irisInner: '#cc7aff',
    spiritCore: '#f1e1ff',
  },
  // Amber Gold
  {
    bgDeep: '#0b0500',
    mid: '#361a00',
    primary: '#ff9914',
    hot: '#ffc466',
    soft: '#ffe2ad',
    textGlow: 'rgba(255, 153, 20, 0.82)',
    irisOuter: '#7d3d00',
    irisInner: '#ffb347',
    spiritCore: '#fff0d1',
  },
  // Glacial Teal
  {
    bgDeep: '#000908',
    mid: '#003029',
    primary: '#14f1c9',
    hot: '#6ffce2',
    soft: '#c2fff3',
    textGlow: 'rgba(20, 241, 201, 0.82)',
    irisOuter: '#006b57',
    irisInner: '#4ef5d6',
    spiritCore: '#dcfff8',
  },
];

function detectMoodBucket(
  vibeMood: SongMood,
  title: string,
  lyricLines: readonly TimedLine[]
): MoodBucket {
  const sample = `${title} ${lyricLines
    .slice(0, 12)
    .map((l) => l.text)
    .join(' ')}`.toLowerCase();

  if (
    /\b(leave|over|sorry|goodbye|alone|cry|tears|broken|miss|gone|khada|intezar|intezaar|bekarar|dard|judai|tanha|alvida|bewafa|hurt|lost|cold)\b/.test(
      sample
    ) ||
    vibeMood === 'sad'
  ) {
    return 'heartbreak';
  }
  if (
    /\b(night|party|dance|club|bass|neon|fire|burn|drive|rooftop|midnight|vibe|lights|disco|beats)\b/.test(
      sample
    ) ||
    vibeMood === 'pop-party'
  ) {
    return 'night-party';
  }
  if (
    /\b(love|heart|kiss|stay|hold|forever|yours|tum|tera|tere|dil|ishq|pyar|pyaar|nazar|nazaron|choo|mohabbat|jaan)\b/.test(
      sample
    ) ||
    vibeMood === 'romantic'
  ) {
    return 'romantic';
  }
  return 'dreamy';
}

export function buildSongCinemaProfile(
  track: TrackMetadata | null,
  palette: ArtworkPalette,
  vibe: SongVibeProfile,
  lyricLines: readonly TimedLine[]
): SongCinemaProfile {
  const seedKey = `${track?.id ?? 'default'}|${track?.title ?? 'Lyric Cinema'}|${track?.artist ?? 'CLEFLYRIC'}|${track?.album ?? ''}`;
  const seed = hashCinemaSeed(seedKey);
  const rand = mulberry32(seed);

  const moodBucket = detectMoodBucket(vibe.mood, track?.title ?? '', lyricLines);
  const scripts = CHAT_SCRIPTS[moodBucket];
  const baseScript = scripts[Math.floor(rand() * scripts.length)];
  const receipt = RECEIPTS[Math.floor(rand() * RECEIPTS.length)];
  const chatScript: ChatScript = { ...baseScript, receipt };

  // Build Card Grade anchored directly to album art palette
  const primaryRgb = hexToRgb(palette.primary || '#e11d48');
  const primaryHsl = rgbToHsl(primaryRgb.r, primaryRgb.g, primaryRgb.b);
  const baseHue = primaryHsl.s < 0.08 ? ((seed % 360) + 360) % 360 : primaryHsl.h;
  const vividCard = hslToHex(baseHue, clamp(Math.max(0.78, primaryHsl.s), 0.65, 0.94), 0.48);
  const brightCard = hslToHex(baseHue + 6, 0.95, 0.57);
  const deepCard = hslToHex(baseHue - 4, 0.88, 0.09);
  const midCard = hslToHex(baseHue, 0.85, 0.22);

  const cardGrade: CardColorGrade = {
    bgDeep: deepCard,
    bgMid: midCard,
    wallText: mixHex(vividCard, '#ff4d4d', 0.12),
    wallGlow: rgba(vividCard, 0.55),
    cardTop: rgba(brightCard, 0.92),
    cardBottom: rgba(mixHex(deepCard, '#000000', 0.5), 0.82),
    cardBorder: rgba(mixHex(brightCard, '#ffffff', 0.55), 0.48),
    bubbleSentStart: hslToHex(baseHue + 18, 0.95, 0.58),
    bubbleSentEnd: vividCard,
    bubbleRecvBg: rgba(mixHex(brightCard, '#1a0a0e', 0.7), 0.78),
    accentGlow: rgba(brightCard, 0.65),
    shardTint: mixHex(vividCard, '#ffddd2', 0.35),
  };

  // World 3A — Horizon Twilight (matches crimson/sunset/meadow feel, shifts per song hue)
  const w3aHue = (baseHue + 350 + rand() * 35) % 360;
  const world3A: WorldColorGrade = {
    skyTop: hslToHex((w3aHue + 285) % 360, 0.68, 0.16),
    skyMid: hslToHex((w3aHue + 335) % 360, 0.86, 0.44),
    skyHorizon: hslToHex((w3aHue + 16) % 360, 0.98, 0.62),
    terrainNear: hslToHex(w3aHue, 0.96, 0.34),
    terrainFar: hslToHex((w3aHue + 10) % 360, 0.94, 0.52),
    glow: hslToHex((w3aHue + 24) % 360, 1, 0.74),
    rimLight: hslToHex((w3aHue + 26) % 360, 0.98, 0.86),
    accent: hslToHex((w3aHue + 40) % 360, 0.95, 0.68),
    starColor: '#fff5f0',
  };

  // World 3B — Contrasting Luminous Dreamscape (sky-blue/golden/pastel contrast to 3A)
  const w3bHue = (baseHue + 195 + (rand() - 0.5) * 40 + 360) % 360;
  const world3B: WorldColorGrade = {
    skyTop: hslToHex(w3bHue, 0.82, 0.42),
    skyMid: hslToHex((w3bHue + 12) % 360, 0.88, 0.64),
    skyHorizon: hslToHex((w3bHue + 22) % 360, 0.92, 0.86),
    terrainNear: hslToHex((w3bHue + 135) % 360, 0.55, 0.24),
    terrainFar: hslToHex((w3bHue + 115) % 360, 0.58, 0.42),
    glow: '#fff8e1',
    rimLight: '#fffbeb',
    accent: hslToHex((baseHue + 30) % 360, 0.88, 0.66),
    starColor: '#ffffff',
  };

  // World 3C — Warm Golden/Atmospheric Backlit Close-Up Clouds
  const w3cHue = (baseHue + 28 + (rand() - 0.5) * 28 + 360) % 360;
  const world3C: WorldColorGrade = {
    skyTop: hslToHex((w3cHue + 210) % 360, 0.22, 0.34),
    skyMid: hslToHex(w3cHue, 0.48, 0.56),
    skyHorizon: hslToHex((w3cHue + 10) % 360, 0.86, 0.78),
    terrainNear: '#09070a',
    terrainFar: hslToHex(w3cHue, 0.42, 0.28),
    glow: hslToHex((w3cHue + 14) % 360, 0.96, 0.82),
    rimLight: hslToHex((w3cHue + 18) % 360, 0.94, 0.86),
    accent: hslToHex((w3cHue + 8) % 360, 0.9, 0.65),
    starColor: '#fff5e0',
  };

  // Climax Act 4 palette
  const climaxVariant = CLIMAX_VARIANTS[Math.floor(rand() * CLIMAX_VARIANTS.length)];
  const climaxHue =
    climaxVariant === 'inferno-flames'
      ? (baseHue > 55 && baseHue < 300 ? 12 : baseHue)
      : climaxVariant === 'lightning-storm'
        ? (baseHue + 210) % 360
        : climaxVariant === 'solar-eclipse'
          ? (baseHue + 28) % 360
          : baseHue;

  const climax: ClimaxColorGrade = {
    bgDeep: hslToHex(climaxHue, 0.92, 0.08),
    bgMid: hslToHex(climaxHue, 0.95, 0.34),
    core: hslToHex((climaxHue + 34) % 360, 1, 0.68),
    outer: hslToHex(climaxHue, 0.98, 0.48),
    ember: hslToHex((climaxHue + 42) % 360, 1, 0.76),
    titleTop: hslToHex((climaxHue + 6) % 360, 0.96, 0.56),
    titleBottom: hslToHex((climaxHue - 4 + 360) % 360, 0.95, 0.28),
    titleGlow: rgba(hslToHex((climaxHue + 18) % 360, 1, 0.58), 0.75),
    rim: hslToHex((climaxHue + 32) % 360, 1, 0.72),
  };

  // Act 5 Neon Monochrome — deterministic pick biased so red/romantic songs lean hot magenta
  let neonIdx = Math.floor(rand() * NEON_PRESETS.length);
  if ((moodBucket === 'heartbreak' || moodBucket === 'romantic') && baseHue < 30 && rand() < 0.6) {
    neonIdx = 0; // Hot magenta match for crimson heartbreak songs
  }
  const neon = NEON_PRESETS[neonIdx];

  return {
    seed,
    chatScript,
    cardGrade,
    world3A,
    world3B,
    world3C,
    climax,
    neon,
    landscapeBiome: LANDSCAPE_BIOMES[Math.floor(rand() * LANDSCAPE_BIOMES.length)],
    dreamscapeVariant: DREAMSCAPE_VARIANTS[Math.floor(rand() * DREAMSCAPE_VARIANTS.length)],
    climaxVariant,
    eyeIrisVariant: IRIS_PATTERNS[Math.floor(rand() * IRIS_PATTERNS.length)],
    marqueeVariant: MARQUEE_VARIANTS[Math.floor(rand() * MARQUEE_VARIANTS.length)],
    silhouettePose: SILHOUETTE_POSES[Math.floor(rand() * SILHOUETTE_POSES.length)],
    fontPairing: FONT_PAIRINGS[Math.floor(rand() * FONT_PAIRINGS.length)],
  };
}

function computeChatStep(chatMs: number, chatTotalMs: number): CinemaTimelineState['chatStep'] {
  const p = clamp(chatMs / Math.max(0.0001, chatTotalMs), 0, 1);
  if (p < 0.1) return 0;
  if (p < 0.22) return 1;
  if (p < 0.31) return 2;
  if (p < 0.44) return 3;
  if (p < 0.58) return 4;
  if (p < 0.71) return 5;
  if (p < 0.9) return 6;
  return 7;
}

function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - (1 - x) ** 3;
}

export function evaluateCinemaTimeline(
  progressMs: number,
  durationMs: number,
  _hasLyrics: boolean,
  _isInstrumentalGap: boolean
): CinemaTimelineState {
  const dur = Math.max(12_000, durationMs || 60_000);
  const t = clamp(progressMs, 0, dur);

  // Short clips / demos (<= 75s): exact 5-act reference video pacing
  if (dur <= 75_000) {
    const p = t / dur;
    if (p < 0.185) {
      const actP = p / 0.185;
      return {
        act: 1,
        shot: 'chat',
        actProgress: actP,
        shotProgress: actP,
        shatterProgress: 0,
        chatStep: computeChatStep(p, 0.185),
        rackFocusBlur: 0,
        outroBlend: 0,
        wallAlpha: 1,
      };
    }
    if (p < 0.415) {
      const actP = (p - 0.185) / (0.455 - 0.185);
      const shotP = (p - 0.185) / (0.415 - 0.185);
      return {
        act: 2,
        shot: 'card-lyrics',
        actProgress: actP,
        shotProgress: shotP,
        shatterProgress: 0,
        chatStep: 7,
        rackFocusBlur: 0,
        outroBlend: 0,
        wallAlpha: 1,
      };
    }
    if (p < 0.455) {
      const shatterP = (p - 0.415) / (0.455 - 0.415);
      return {
        act: 2,
        shot: 'shatter',
        actProgress: 0.85 + shatterP * 0.15,
        shotProgress: shatterP,
        shatterProgress: shatterP,
        chatStep: 7,
        rackFocusBlur: 0,
        outroBlend: 0,
        wallAlpha: clamp(1 - (shatterP - 0.35) / 0.65, 0, 1),
      };
    }
    if (p < 0.525) {
      const sP = (p - 0.455) / (0.525 - 0.455);
      return {
        act: 3,
        shot: 'world-3a',
        actProgress: (p - 0.455) / (0.67 - 0.455),
        shotProgress: sP,
        shatterProgress: 0,
        chatStep: 7,
        rackFocusBlur: (1 - easeOutCubic(clamp(sP / 0.18, 0, 1))) * 10,
        outroBlend: 0,
        wallAlpha: 0,
      };
    }
    if (p < 0.595) {
      const sP = (p - 0.525) / (0.595 - 0.525);
      return {
        act: 3,
        shot: 'world-3b',
        actProgress: (p - 0.455) / (0.67 - 0.455),
        shotProgress: sP,
        shatterProgress: 0,
        chatStep: 7,
        rackFocusBlur: (1 - easeOutCubic(clamp(sP / 0.16, 0, 1))) * 8,
        outroBlend: 0,
        wallAlpha: 0,
      };
    }
    if (p < 0.67) {
      const sP = (p - 0.595) / (0.67 - 0.595);
      return {
        act: 3,
        shot: 'world-3c',
        actProgress: (p - 0.455) / (0.67 - 0.455),
        shotProgress: sP,
        shatterProgress: 0,
        chatStep: 7,
        rackFocusBlur: (1 - easeOutCubic(clamp(sP / 0.28, 0, 1))) * 14,
        outroBlend: 0,
        wallAlpha: 0,
      };
    }
    if (p < 0.74) {
      const sP = (p - 0.67) / (0.74 - 0.67);
      return {
        act: 4,
        shot: 'climax',
        actProgress: sP,
        shotProgress: sP,
        shatterProgress: 0,
        chatStep: 7,
        rackFocusBlur: 0,
        outroBlend: 0,
        wallAlpha: 0,
      };
    }
    if (p < 0.8) {
      const sP = (p - 0.74) / (0.8 - 0.74);
      return {
        act: 5,
        shot: 'neon-dual',
        actProgress: (p - 0.74) / 0.26,
        shotProgress: sP,
        shatterProgress: 0,
        chatStep: 7,
        rackFocusBlur: 0,
        outroBlend: 0,
        wallAlpha: 0,
      };
    }
    if (p < 0.86) {
      const sP = (p - 0.8) / (0.86 - 0.8);
      return {
        act: 5,
        shot: 'neon-eye',
        actProgress: (p - 0.74) / 0.26,
        shotProgress: sP,
        shatterProgress: 0,
        chatStep: 7,
        rackFocusBlur: (1 - easeOutCubic(clamp(sP / 0.14, 0, 1))) * 6,
        outroBlend: 0,
        wallAlpha: 0,
      };
    }
    if (p < 0.93) {
      const sP = (p - 0.86) / (0.93 - 0.86);
      return {
        act: 5,
        shot: 'neon-reflect',
        actProgress: (p - 0.74) / 0.26,
        shotProgress: sP,
        shatterProgress: 0,
        chatStep: 7,
        rackFocusBlur: 0,
        outroBlend: 0,
        wallAlpha: 0,
      };
    }
    const sP = (p - 0.93) / 0.07;
    return {
      act: 5,
      shot: 'neon-outro',
      actProgress: (p - 0.74) / 0.26,
      shotProgress: sP,
      shatterProgress: 0,
      chatStep: 7,
      rackFocusBlur: 0,
      outroBlend: easeOutCubic(clamp(sP / 0.35, 0, 1)),
      wallAlpha: 0,
    };
  }

  // Standard full-length songs (> 75s): crisp prologue + shatter + looping reels + outro
  const chatEndMs = 11_200;
  const cardEndMs = 25_200;
  const shatterEndMs = 27_000;
  const outroDurMs = clamp(dur * 0.07, 6_000, 11_000);
  const outroStartMs = dur - outroDurMs;

  if (t < chatEndMs) {
    const actP = t / chatEndMs;
    return {
      act: 1,
      shot: 'chat',
      actProgress: actP,
      shotProgress: actP,
      shatterProgress: 0,
      chatStep: computeChatStep(t, chatEndMs),
      rackFocusBlur: 0,
      outroBlend: 0,
      wallAlpha: 1,
    };
  }

  if (t < cardEndMs) {
    const shotP = (t - chatEndMs) / (cardEndMs - chatEndMs);
    return {
      act: 2,
      shot: 'card-lyrics',
      actProgress: shotP * 0.88,
      shotProgress: shotP,
      shatterProgress: 0,
      chatStep: 7,
      rackFocusBlur: 0,
      outroBlend: 0,
      wallAlpha: 1,
    };
  }

  if (t < shatterEndMs) {
    const shatterP = (t - cardEndMs) / (shatterEndMs - cardEndMs);
    return {
      act: 2,
      shot: 'shatter',
      actProgress: 0.88 + shatterP * 0.12,
      shotProgress: shatterP,
      shatterProgress: shatterP,
      chatStep: 7,
      rackFocusBlur: 0,
      outroBlend: 0,
      wallAlpha: clamp(1 - (shatterP - 0.35) / 0.65, 0, 1),
    };
  }

  if (t >= outroStartMs) {
    const sP = (t - outroStartMs) / outroDurMs;
    return {
      act: 5,
      shot: 'neon-outro',
      actProgress: sP,
      shotProgress: sP,
      shatterProgress: 0,
      chatStep: 7,
      rackFocusBlur: 0,
      outroBlend: easeOutCubic(clamp(sP / 0.32, 0, 1)),
      wallAlpha: 0,
    };
  }

  // Looping cinematic reel segments (total ~52s without reprise, +13.8s reprise on pass >= 1)
  const reelSegments: Array<{ act: CinemaAct; shot: CinemaShot; ms: number }> = [
    { act: 3, shot: 'world-3a', ms: 7_500 },
    { act: 3, shot: 'world-3b', ms: 7_500 },
    { act: 3, shot: 'world-3c', ms: 7_500 },
    { act: 4, shot: 'climax', ms: 5_500 },
    { act: 5, shot: 'neon-dual', ms: 6_500 },
    { act: 5, shot: 'neon-eye', ms: 5_500 },
    { act: 5, shot: 'neon-reflect', ms: 7_500 },
    { act: 5, shot: 'neon-outro', ms: 4_500 },
  ];
  const baseReelMs = reelSegments.reduce((s, x) => s + x.ms, 0);
  const repriseSegments: Array<{ act: CinemaAct; shot: CinemaShot; ms: number }> = [
    { act: 2, shot: 'card-lyrics', ms: 12_000 },
    { act: 2, shot: 'shatter', ms: 1_800 },
    ...reelSegments,
  ];
  const repriseCycleMs = repriseSegments.reduce((s, x) => s + x.ms, 0);

  const afterShatter = t - shatterEndMs;
  const activeSegments = afterShatter < baseReelMs ? reelSegments : repriseSegments;
  let local = afterShatter < baseReelMs ? afterShatter : (afterShatter - baseReelMs) % repriseCycleMs;

  let chosen = activeSegments[0];
  let shotP = 0;
  for (const seg of activeSegments) {
    if (local < seg.ms) {
      chosen = seg;
      shotP = local / seg.ms;
      break;
    }
    local -= seg.ms;
  }

  let rackFocusBlur = 0;
  if (chosen.shot === 'world-3a') rackFocusBlur = (1 - easeOutCubic(clamp(shotP / 0.16, 0, 1))) * 10;
  else if (chosen.shot === 'world-3b') rackFocusBlur = (1 - easeOutCubic(clamp(shotP / 0.14, 0, 1))) * 8;
  else if (chosen.shot === 'world-3c') rackFocusBlur = (1 - easeOutCubic(clamp(shotP / 0.25, 0, 1))) * 14;
  else if (chosen.shot === 'neon-eye') rackFocusBlur = (1 - easeOutCubic(clamp(shotP / 0.12, 0, 1))) * 6;

  return {
    act: chosen.act,
    shot: chosen.shot,
    actProgress: shotP,
    shotProgress: shotP,
    shatterProgress: chosen.shot === 'shatter' ? shotP : 0,
    chatStep: 7,
    rackFocusBlur,
    outroBlend: chosen.shot === 'neon-outro' ? easeOutCubic(clamp(shotP / 0.4, 0, 1)) : 0,
    wallAlpha:
      chosen.shot === 'card-lyrics'
        ? 1
        : chosen.shot === 'shatter'
          ? clamp(1 - (shotP - 0.35) / 0.65, 0, 1)
          : 0,
  };
}

export function formatCinematicLyric(
  text: string,
  seed: number,
  lineIndex: number
): FormattedCinemaLyric {
  const clean = text.trim();
  if (!clean) {
    return { kicker: '', main: '', scriptWord: '', scriptPosition: 'bottom' };
  }
  const words = clean.split(/\s+/).filter(Boolean);
  const posChoices: FormattedCinemaLyric['scriptPosition'][] = ['top', 'bottom', 'inline-end'];
  const scriptPosition = posChoices[(seed + lineIndex) % posChoices.length];

  if (words.length === 1) {
    return { kicker: '', main: words[0], scriptWord: '', scriptPosition: 'bottom' };
  }
  if (words.length === 2) {
    return {
      kicker: '',
      main: words[0],
      scriptWord: words[1],
      scriptPosition: lineIndex % 2 === 0 ? 'inline-end' : 'bottom',
    };
  }
  if (words.length === 3) {
    return {
      kicker: words[0],
      main: words[1],
      scriptWord: words[2],
      scriptPosition,
    };
  }
  // 4+ words: split cleanly into 2-word kicker / core / 1-word script anchor
  if (scriptPosition === 'top') {
    return {
      kicker: words.slice(2, Math.min(4, words.length - 1)).join(' '),
      main: words.slice(Math.min(4, words.length - 1)).join(' '),
      scriptWord: words.slice(0, 2).join(' '),
      scriptPosition: 'top',
    };
  }
  const scriptWord = words[words.length - 1];
  const remaining = words.slice(0, -1);
  const kickerCount = Math.min(2, Math.max(1, Math.floor(remaining.length * 0.45)));
  return {
    kicker: remaining.slice(0, kickerCount).join(' '),
    main: remaining.slice(kickerCount).join(' '),
    scriptWord,
    scriptPosition,
  };
}

export function generateShatterShards(
  seed: number,
  cols = 8,
  rows = 4
): ShatterShard[] {
  const rand = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const grid: Array<Array<{ x: number; y: number }>> = [];

  for (let r = 0; r <= rows; r++) {
    const rowPts: Array<{ x: number; y: number }> = [];
    for (let c = 0; c <= cols; c++) {
      let x = c / cols;
      let y = r / rows;
      if (c > 0 && c < cols) x += (rand() - 0.5) * (0.48 / cols);
      if (r > 0 && r < rows) y += (rand() - 0.5) * (0.48 / rows);
      rowPts.push({ x: clamp(x, 0, 1), y: clamp(y, 0, 1) });
    }
    grid.push(rowPts);
  }

  // Impact point slightly left-of-center like the reference video
  const impactX = 0.42 + (rand() - 0.5) * 0.14;
  const impactY = 0.46 + (rand() - 0.5) * 0.14;
  const shards: ShatterShard[] = [];

  const pushTri = (
    p0: { x: number; y: number },
    p1: { x: number; y: number },
    p2: { x: number; y: number }
  ) => {
    const cx = (p0.x + p1.x + p2.x) / 3;
    const cy = (p0.y + p1.y + p2.y) / 3;
    const dx = cx - impactX;
    const dy = cy - impactY;
    const dist = Math.hypot(dx, dy) || 0.01;
    const dirX = dx / dist;
    const dirY = dy / dist;
    const burst = 0.42 + rand() * 0.68 + (1 - clamp(dist, 0, 1)) * 0.25;

    shards.push({
      pts: [p0, p1, p2],
      cx,
      cy,
      vx: dirX * burst * (0.95 + rand() * 0.5),
      vy: dirY * burst * (0.85 + rand() * 0.45) - 0.08 + (rand() - 0.5) * 0.18,
      vr: (rand() > 0.5 ? 1 : -1) * (1.2 + rand() * 3.2),
      crackOrder: clamp(dist / 0.78 + (rand() - 0.5) * 0.12, 0, 0.92),
      alpha: 0.48 + rand() * 0.44,
      glint: 0.28 + rand() * 0.72,
      hasAlbumGlint: cx < 0.28 && cy < 0.42,
      tiltSpeed: (rand() > 0.5 ? 1 : -1) * (1.1 + rand() * 2.4),
    });
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tl = grid[r][c];
      const tr = grid[r][c + 1];
      const bl = grid[r + 1][c];
      const br = grid[r + 1][c + 1];
      if ((r + c) % 2 === 0) {
        pushTri(tl, tr, br);
        pushTri(tl, br, bl);
      } else {
        pushTri(tl, tr, bl);
        pushTri(tr, br, bl);
      }
    }
  }

  return shards;
}
