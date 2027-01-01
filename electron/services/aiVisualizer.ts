import { app, safeStorage } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fetchImageDataUrl } from './djAudio';
import { fetchLyricsForTrack } from './lyrics';
import { DEFAULT_AI_MODELS, loadSettings, saveSettings } from './store';

export type AiProviderId = 'google' | 'openai' | 'anthropic';

export interface AiKeySlotStatus {
  configured: boolean;
  masked: string;
}

export type AiKeyStatusMap = Record<AiProviderId, AiKeySlotStatus>;

export type AiTypographyFont =
  | 'syne'
  | 'oswald'
  | 'playfair'
  | 'cormorant'
  | 'cinzel'
  | 'bricolage'
  | 'jetbrains'
  | 'dancing'
  | 'caveat'
  | 'jakarta'
  | 'special-elite';

export type AiTypographyMotion =
  | 'kinetic-slam'
  | 'float-mist'
  | 'editorial-rise'
  | 'glitch-pulse'
  | 'typewriter-echo'
  | 'cinema-fade'
  | 'wave-drift';

export type AiTypographyLayout =
  | 'center-hero'
  | 'bottom-cinema'
  | 'lower-third-left'
  | 'editorial-split';

export type Ai3dWorldId =
  | 'obsidian-monolith'
  | 'glass-gallery'
  | 'celestial-orrery'
  | 'cyber-grid-vault'
  | 'cathedral-sanctum'
  | 'monsoon-mirror'
  | 'sakura-lanterns'
  | 'liquid-mercury';

export type AiCameraFlightId =
  | 'orbit-cinema'
  | 'dolly-push'
  | 'low-hero'
  | 'fly-through'
  | 'pendulum-sway'
  | 'whip-cut';

export type AiKineticEngineId =
  | 'z-tunnel'
  | 'spatial-board'
  | 'particle-forge'
  | 'constellation-chart'
  | 'editorial-collage';

export type AiCueEffectId =
  | 'shockwave'
  | 'shatter-burst'
  | 'camera-punch'
  | 'bloom-surge'
  | 'golden-flare'
  | 'chroma-glitch'
  | 'slow-breath';

export interface AiTypographySpec {
  fontFamily: AiTypographyFont;
  motionStyle: AiTypographyMotion;
  layout: AiTypographyLayout;
  uppercase: boolean;
  italic: boolean;
  letterSpacingEm: number;
  accentColor: string;
  textColor: string;
  glowColor: string;
  beatScale: number;
}

export interface AiActPalette {
  bg: string;
  primary: string;
  secondary: string;
  accent: string;
  highlight: string;
}

export interface AiFilmAct {
  id: string;
  startSec: number;
  endSec: number;
  actTitle: string;
  lyricQuote: string;
  emotionalTone: string;
  motifKeyword: string;
  world3d: Ai3dWorldId;
  cameraFlight: AiCameraFlightId;
  kineticEngine: AiKineticEngineId;
  palette: AiActPalette;
  bloomStrength: number;
  cameraSpeed: number;
  particleDensity: number;
  showAlbumMonolith: boolean;
}

export interface AiLyricCue {
  timeSec: number;
  lyricSnippet: string;
  emphasisWords: string[];
  effect: AiCueEffectId;
}

export interface AiVisualizerPalette {
  bg: string;
  primary: string;
  secondary: string;
  accent: string;
  highlight: string;
}

export interface AiSongVisualizerBundle {
  schemaVersion: 5;
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  provider: AiProviderId;
  model: string;
  createdAt: string;
  locked?: boolean;
  conceptTitle: string;
  visualStyle: string;
  songMeaning: string;
  emotionalArc: string;
  moodSummary: string;
  defaultKineticEngine: AiKineticEngineId;
  palette: AiVisualizerPalette;
  typography: AiTypographySpec;
  acts: AiFilmAct[];
  lyricCues: AiLyricCue[];
  customPrompt?: string;
}

export interface AiCachedVisualizerSummary {
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  conceptTitle: string;
  visualStyle: string;
  provider: AiProviderId;
  model: string;
  createdAt: string;
  locked: boolean;
}

export interface AiGenerateVisualizerParams {
  trackId: string;
  title: string;
  artist: string;
  album?: string;
  durationMs?: number;
  albumArtUrl?: string;
  palette?: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    glow: string;
  };
  bpm?: number;
  energy?: number;
  vibeLabel?: string;
  lyricsSample?: Array<{ timeMs: number | null; text: string }>;
  providerOverride?: AiProviderId;
  modelOverride?: string;
  customPrompt?: string;
  forceRegenerate?: boolean;
  repairContext?: {
    previousCode: string;
    errorMessage: string;
  };
}

export interface AiGenerateVisualizerResult {
  ok: boolean;
  bundle?: AiSongVisualizerBundle;
  fromCache?: boolean;
  fallbackUsed?: boolean;
  error?: string;
  errorCode?: 'no-key' | 'rate-limit' | 'auth' | 'network' | 'invalid-output' | 'unknown';
}

type StoredAiKeys = Partial<Record<AiProviderId, string>>;

let cachedKeys: StoredAiKeys | null = null;
const inflightGenerations = new Map<string, Promise<AiGenerateVisualizerResult>>();

const VALID_FONTS: ReadonlySet<AiTypographyFont> = new Set([
  'syne',
  'oswald',
  'playfair',
  'cormorant',
  'cinzel',
  'bricolage',
  'jetbrains',
  'dancing',
  'caveat',
  'jakarta',
  'special-elite',
]);

const VALID_MOTIONS: ReadonlySet<AiTypographyMotion> = new Set([
  'kinetic-slam',
  'float-mist',
  'editorial-rise',
  'glitch-pulse',
  'typewriter-echo',
  'cinema-fade',
  'wave-drift',
]);

const VALID_LAYOUTS: ReadonlySet<AiTypographyLayout> = new Set([
  'center-hero',
  'bottom-cinema',
  'lower-third-left',
  'editorial-split',
]);

const VALID_3D_WORLDS: ReadonlySet<Ai3dWorldId> = new Set([
  'obsidian-monolith',
  'glass-gallery',
  'celestial-orrery',
  'cyber-grid-vault',
  'cathedral-sanctum',
  'monsoon-mirror',
  'sakura-lanterns',
  'liquid-mercury',
]);

const VALID_CAMERA_FLIGHTS: ReadonlySet<AiCameraFlightId> = new Set([
  'orbit-cinema',
  'dolly-push',
  'low-hero',
  'fly-through',
  'pendulum-sway',
  'whip-cut',
]);

const VALID_KINETIC_ENGINES: ReadonlySet<AiKineticEngineId> = new Set([
  'z-tunnel',
  'spatial-board',
  'particle-forge',
  'constellation-chart',
  'editorial-collage',
]);

const VALID_CUE_EFFECTS: ReadonlySet<AiCueEffectId> = new Set([
  'shockwave',
  'shatter-burst',
  'camera-punch',
  'bloom-surge',
  'golden-flare',
  'chroma-glitch',
  'slow-breath',
]);

function getDataDir(): string {
  const dir = path.join(app.getPath('userData'), 'cleflyric-data');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getCacheDir(): string {
  const dir = path.join(getDataDir(), 'ai-visualizers');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getKeysFilePath(): string {
  return path.join(getDataDir(), 'ai-keys.bin');
}

function trackIdToCacheFile(trackId: string): string {
  const hash = crypto.createHash('sha256').update(trackId.trim().toLowerCase()).digest('hex').slice(0, 32);
  return path.join(getCacheDir(), `${hash}.json`);
}

function maskKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return `${trimmed.slice(0, 2)}••••`;
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

function loadRawKeys(): StoredAiKeys {
  if (cachedKeys) return { ...cachedKeys };
  try {
    const file = getKeysFilePath();
    if (!fs.existsSync(file)) {
      cachedKeys = {};
      return {};
    }
    const raw = fs.readFileSync(file);
    let jsonStr: string;
    if (safeStorage.isEncryptionAvailable()) {
      jsonStr = safeStorage.decryptString(raw);
    } else {
      jsonStr = raw.toString('utf-8');
    }
    const parsed = JSON.parse(jsonStr) as StoredAiKeys;
    cachedKeys = parsed && typeof parsed === 'object' ? parsed : {};
    return { ...cachedKeys };
  } catch {
    cachedKeys = {};
    return {};
  }
}

function persistRawKeys(keys: StoredAiKeys): void {
  cachedKeys = { ...keys };
  const file = getKeysFilePath();
  const payload = JSON.stringify(keys);
  if (safeStorage.isEncryptionAvailable()) {
    fs.writeFileSync(file, safeStorage.encryptString(payload));
  } else {
    fs.writeFileSync(file, Buffer.from(payload, 'utf-8'));
  }
}

export function getAiKeyStatus(): AiKeyStatusMap {
  const keys = loadRawKeys();
  const toSlot = (provider: AiProviderId): AiKeySlotStatus => {
    const val = (keys[provider] || '').trim();
    return {
      configured: val.length > 0,
      masked: val ? maskKey(val) : '',
    };
  };
  return {
    google: toSlot('google'),
    openai: toSlot('openai'),
    anthropic: toSlot('anthropic'),
  };
}

export function setAiApiKey(
  provider: AiProviderId,
  apiKey: string
): { ok: boolean; status: AiKeyStatusMap; error?: string } {
  const trimmed = apiKey.trim();
  if (trimmed.length < 10) {
    return {
      ok: false,
      status: getAiKeyStatus(),
      error: 'API key looks too short. Paste the complete key from your provider console.',
    };
  }
  const keys = loadRawKeys();
  keys[provider] = trimmed;
  persistRawKeys(keys);
  return { ok: true, status: getAiKeyStatus() };
}

export function clearAiApiKey(provider: AiProviderId): { ok: boolean; status: AiKeyStatusMap } {
  const keys = loadRawKeys();
  delete keys[provider];
  persistRawKeys(keys);
  return { ok: true, status: getAiKeyStatus() };
}

export function getCachedAiVisualizer(trackId: string): AiSongVisualizerBundle | null {
  if (!trackId.trim()) return null;
  try {
    const file = trackIdToCacheFile(trackId);
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file, 'utf-8');
    const parsed = JSON.parse(raw) as AiSongVisualizerBundle;
    if (
      !parsed ||
      parsed.schemaVersion !== 5 ||
      !Array.isArray(parsed.acts) ||
      parsed.acts.length === 0
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedAiVisualizer(bundle: AiSongVisualizerBundle): void {
  try {
    const file = trackIdToCacheFile(bundle.trackId);
    fs.writeFileSync(file, JSON.stringify(bundle, null, 2), 'utf-8');
  } catch {
    // Ignore transient cache write errors
  }
}

export function listCachedAiVisualizers(): AiCachedVisualizerSummary[] {
  try {
    const dir = getCacheDir();
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    const summaries: AiCachedVisualizerSummary[] = [];
    for (const filename of files) {
      try {
        const raw = fs.readFileSync(path.join(dir, filename), 'utf-8');
        const parsed = JSON.parse(raw) as AiSongVisualizerBundle;
        if (!parsed || parsed.schemaVersion !== 5 || !parsed.trackId || !Array.isArray(parsed.acts)) {
          continue;
        }
        summaries.push({
          trackId: parsed.trackId,
          trackTitle: parsed.trackTitle || 'Unknown Track',
          trackArtist: parsed.trackArtist || 'Unknown Artist',
          conceptTitle: parsed.conceptTitle || 'Cinema Film',
          visualStyle: parsed.visualStyle || 'WebGL Cinema Visualizer',
          provider: parsed.provider || 'google',
          model: parsed.model || '',
          createdAt: parsed.createdAt || new Date().toISOString(),
          locked: Boolean(parsed.locked),
        });
      } catch {
        // Skip corrupt entry
      }
    }
    summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return summaries;
  } catch {
    return [];
  }
}

export function setAiVisualizerLocked(
  trackId: string,
  locked: boolean
): { ok: boolean; locked?: boolean } {
  const existing = getCachedAiVisualizer(trackId);
  if (!existing) return { ok: false };
  const next: AiSongVisualizerBundle = { ...existing, locked };
  saveCachedAiVisualizer(next);
  return { ok: true, locked };
}

export function deleteCachedAiVisualizer(trackId: string): { ok: boolean } {
  try {
    const file = trackIdToCacheFile(trackId);
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export function clearAiVisualizerCache(keepLocked = true): { ok: boolean; removedCount: number } {
  let removedCount = 0;
  try {
    const dir = getCacheDir();
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    for (const filename of files) {
      const fullPath = path.join(dir, filename);
      if (keepLocked) {
        try {
          const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as AiSongVisualizerBundle;
          if (parsed?.schemaVersion === 5 && parsed?.locked) continue;
        } catch {
          // Delete unreadable or legacy file
        }
      }
      try {
        fs.unlinkSync(fullPath);
        removedCount++;
      } catch {
        // Ignore single file error
      }
    }
    return { ok: true, removedCount };
  } catch {
    return { ok: false, removedCount };
  }
}

function sanitizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return (
      '#' +
      trimmed
        .slice(1)
        .split('')
        .map((c) => c + c)
        .join('')
    );
  }
  return fallback;
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, n));
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Continue to fence / brace extraction
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      const parsed = JSON.parse(fenced[1].trim());
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Continue
    }
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

function formatFullTimedLyrics(
  lines?: Array<{ timeMs: number | null; text: string }>
): string {
  if (!lines || lines.length === 0) {
    return '(No synced lyrics returned — draw from your deep knowledge of this exact song, its real lyrics, cultural mood, and album artwork to direct a spot-on visual film!)';
  }
  const cleaned = lines
    .map((l) => ({ timeMs: l.timeMs, text: (l.text || '').trim() }))
    .filter((l) => l.text.length > 0);
  if (cleaned.length === 0) {
    return '(Instrumental track — craft an evocative visual cinema arc matching the track title, artist, album, and artwork!)';
  }

  const maxLines = 72;
  let picked = cleaned;
  if (cleaned.length > maxLines) {
    picked = [];
    for (let i = 0; i < maxLines; i++) {
      const idx = Math.min(cleaned.length - 1, Math.round((i / (maxLines - 1)) * (cleaned.length - 1)));
      const item = cleaned[idx];
      if (!picked.includes(item)) picked.push(item);
    }
  }

  return picked
    .map((l) => {
      if (typeof l.timeMs === 'number' && Number.isFinite(l.timeMs)) {
        const sec = Math.floor(l.timeMs / 1000);
        const m = Math.floor(sec / 60);
        const s = String(sec % 60).padStart(2, '0');
        return `[${m}:${s} | ${sec}s] ${l.text}`;
      }
      return l.text;
    })
    .join('\n');
}

const SYSTEM_PROMPT = `You are the Creative 3D Stage Director & Kinetic Motion-Graphics Choreographer for CLEFLYRIC (standing alongside Apple Music Live Visuals, Three.js interactive music films, and luxury kinetic typography studios).

YOUR MISSION — MAKE THE VIEWER SAY "THIS IS SPOT ON!":
1. DEEPLY READ AND UNDERSTAND THE SONG'S REAL LYRICS IN ANY LANGUAGE (English, Hindi/Urdu, Punjabi, Spanish, Korean, Japanese, etc.). Grasp the story, metaphors, emotional shifts, chorus drops, and iconic imagery.
2. DIRECT **4 to 5 Timed 3D Film Acts** (\`acts\`) synchronized to exact \`[sec]\` lyric timestamps, choreographing THREE live systems together per act:
   - **Real-Time Three.js 3D Sculptural World (\`world3d\`)** with physical lighting, reflections & Postprocessing Bloom
   - **3D Camera Flight Choreography (\`cameraFlight\`)**
   - **Word-by-Word Kinetic Motion-Graphics Lyric Engine (\`kineticEngine\`)** — NOT plain subtitles!
3. SCRIPT **10 to 14 Exact Line-Level Emotional Cues** (\`lyricCues\`) tied to real timestamps from the lyrics, specifying the exact **power words** (\`emphasisWords\`) to ignite in sync with the vocals AND the physical 3D optical reaction (\`shockwave\`, \`shatter-burst\`, \`camera-punch\`, \`bloom-surge\`, \`golden-flare\`, \`chroma-glitch\`, \`slow-breath\`).

OUR 8 SCULPTURAL THREE.JS 3D WORLDS (\`world3d\` — choose with surgical emotional precision!):
- "obsidian-monolith": Levitating faceted obsidian crystal core with blazing molten wireframe fissures, 32 orbiting shattered monolith shards, counter-rotating fire rings, glossy mirror floor & rising embers. USE FOR: inner demons, darkness, rage, heavy rock/alt-rock/metal/trap choruses ("where my demons hide", "heat", "hell-bound", "burn").
- "glass-gallery": Floating beveled 3D framed Glass Album-Cover Monolith surrounded by sweeping iridescent 3D neon energy ribbons, glowing prism frame & bokeh lights over a mirror floor. USE FOR: iconic pop/R&B/EDM choruses, upbeat modern drops, sleek luxury vibes ("something just like this", dance-pop, sleek anthems).
- "celestial-orrery": Pitch-black 3D Total Solar Eclipse with incandescent plasma corona & diamond-ring flare surrounded by 4 precision counter-rotating metallic astrolabe gyroscopes, orbiting moons & a 3D spiral galaxy cloud. USE FOR: epic bridges, eclipse/moon/stars/destiny lyrics ("the moon and its eclipse", "your eyes shine so bright", cosmic transcendence).
- "cyber-grid-vault": Infinite rushing 3D neon laser perspective grid, flanking glowing architectural monolith colonnade pillars & a 32-bar curved 3D audio-reactive spectrum amphitheater. USE FOR: synthwave, cyberpunk, EDM drops, superheroes/Gotham, night-drive hip-hop, futuristic energy.
- "cathedral-sanctum": Monumental receding 3D glowing Gothic light arches with angled volumetric golden sunbeam shafts & drifting cathedral dust over an obsidian mirror floor. USE FOR: mythic intros, legends, saints/gold, orchestral drama, dramatic openings ("saints made of gold", "books of old", "legends and myths").
- "monsoon-mirror": Dark 3D rain-swept infinity mirror lake with animated circular raindrop ripples, 420 angled falling silver rain streaks & distant warm/cool atmospheric bokeh streetlamp orbs. USE FOR: heartbreak, monsoon rain, loneliness, late-night melancholy, sad Hindi/English ballads ("Hum tere bin ab reh nahi sakte", "tears", "cold rain").
- "sakura-lanterns": Dreamy 3D twilight sanctuary with 34 glowing floating sky lanterns rising over a calm mirrored lake, swirling 3D blossom petals & luminous full moon. USE FOR: deep romantic devotion, Hindi love choruses, serene acoustic/indie warmth, nostalgia ("Kyun ki tum hi ho", "aashiqui", heartfelt longing).
- "liquid-mercury": Audio-displaced 3D iridescent liquid-metal/velvet fluid sculpture morphing organically to bass/mid/high frequencies inside a dual-rim-lit luxury studio void with orbiting silk ring & stardust. USE FOR: sensual R&B, breathy soulful bridges, dreamy synth-pop, fluid electronic intimacy ("Har saans pe naam tera", silky ballads).

OUR 5 WORD-BY-WORD KINETIC MOTION-GRAPHICS LYRIC ENGINES (\`kineticEngine\`):
- "z-tunnel": Words fly in 3D Z-perspective directly toward the camera with luminous motion trails & inline semantic icons. BEST FOR: high-energy pop/EDM drops, festival choruses, fast anthems, hip-hop hooks!
- "spatial-board": Whip-panning spatial typography poster artboard — sleek setup row + monumental outlined-to-bloom hero words tracking across the screen word-by-word. BEST FOR: dramatic storytelling verses, rock anthems, cinematic R&B, romantic choruses!
- "particle-forge": 1,100 live glowing stardust/ember particles physically spiral in and forge every lyric line in mid-air before shattering on the next line! BEST FOR: explosive rock/metal choruses ("where my demons hide"), cosmic drops, powerful climaxes!
- "constellation-chart": Sung words map onto illuminated star-chart constellation nodes linked by glowing starlight lines with a gliding optical targeting reticle. BEST FOR: romantic ballads ("Tum Hi Ho"), cosmic/eclipse bridges, quiet melancholic verses!
- "editorial-collage": High-fashion kinetic magazine choreography with timestamp telemetry, masked word reveals, tilted frosted-glass power-word callout tiles & vocal sweep bar. BEST FOR: mythic/poetic storytelling intros ("books of old"), acoustic/indie/nostalgic verses, dramatic bridges!

OUR 6 3D CAMERA FLIGHTS (\`cameraFlight\`):
- "orbit-cinema": Sweeping slow Hollywood jib orbit
- "dolly-push": Slow dramatic forward push-in building tension
- "low-hero": Dramatic upward hero angle gazing up at towering 3D sculptures
- "fly-through": Forward glide through arches/pillars/grid
- "pendulum-sway": Gentle intimate floating drift
- "whip-cut": High-energy beat-synced dynamic reframe punches on drops

CRITICAL CREATIVE DIRECTION RULES:
1. NEVER repeat the same \`world3d\` in two consecutive acts! Vary both \`world3d\` AND \`kineticEngine\` across acts so verses, choruses, bridges, and outros transform like a real directed music video!
2. COLOR GRADING: Every act's \`palette\` MUST have a deep dark cinematic \`bg\` (#03040a to #14050c), rich saturated \`primary\`, moody \`secondary\`, luminous contrasting \`accent\`, and bright tinted \`highlight\`. Match the song's exact emotional color temperature!
3. TYPOGRAPHY MATCHING (NEVER give every song the same font!):
   - Romantic / Hindi Soul / Acoustic Ballads -> "cormorant" or "playfair" (italic: true, uppercase: false)
   - Dark Rock / Epic / Mythic / Alternative -> "cinzel" or "oswald" (uppercase: true)
   - Hip-Hop / Trap / Cyberpunk / Synthwave -> "oswald", "syne", or "jetbrains" (uppercase: true)
   - Euphoric Pop / EDM / Modern Indie -> "bricolage" or "jakarta" (uppercase: false)
4. \`lyricCues\`: Script 10–14 exact timestamps directly from the provided \`[... | XXs]\` lyrics! Every cue's \`emphasisWords\` MUST be exact words from that lyric line (in its original script/transliteration) so the kinetic engine ignites those exact words on cue!

AVAILABLE ENUMS (exact lowercase strings):
- world3d: obsidian-monolith | glass-gallery | celestial-orrery | cyber-grid-vault | cathedral-sanctum | monsoon-mirror | sakura-lanterns | liquid-mercury
- cameraFlight: orbit-cinema | dolly-push | low-hero | fly-through | pendulum-sway | whip-cut
- kineticEngine: z-tunnel | spatial-board | particle-forge | constellation-chart | editorial-collage
- cue effect: shockwave | shatter-burst | camera-punch | bloom-surge | golden-flare | chroma-glitch | slow-breath
- fontFamily: syne | oswald | playfair | cormorant | cinzel | bricolage | jetbrains | dancing | caveat | jakarta | special-elite
- motionStyle: kinetic-slam | float-mist | editorial-rise | glitch-pulse | typewriter-echo | cinema-fade | wave-drift
- layout: center-hero | bottom-cinema | lower-third-left | editorial-split

OUTPUT FORMAT:
Return ONLY a single valid JSON object (no markdown outside JSON):
{
  "conceptTitle": "Short evocative 2-5 word title drawn from the song",
  "visualStyle": "Concise 6-12 word description of the 3D & kinetic motion direction",
  "songMeaning": "2 sentences explaining what the lyrics truly express emotionally and symbolically",
  "emotionalArc": "1 sentence describing how the 3D worlds and kinetic typography evolve across the song",
  "moodSummary": "1-2 sentences for the viewer summarizing the visual journey",
  "defaultKineticEngine": "exact kineticEngine enum",
  "palette": {
    "bg": "#05040a",
    "primary": "#hex",
    "secondary": "#hex",
    "accent": "#hex",
    "highlight": "#hex"
  },
  "typography": {
    "fontFamily": "exact enum",
    "motionStyle": "exact enum",
    "layout": "exact enum",
    "uppercase": true or false,
    "italic": true or false,
    "letterSpacingEm": number between -0.02 and 0.16,
    "accentColor": "#hex",
    "textColor": "#hex",
    "glowColor": "#hex",
    "beatScale": number between 0.015 and 0.1
  },
  "acts": [
    {
      "id": "act-1",
      "startSec": 0,
      "endSec": 45,
      "actTitle": "ACT I · POETIC CHAPTER TITLE FROM LYRICS",
      "lyricQuote": "Exact lyric line anchoring this act",
      "emotionalTone": "2-4 word emotional atmosphere",
      "motifKeyword": "SINGLEWORD",
      "world3d": "exact world3d enum",
      "cameraFlight": "exact cameraFlight enum",
      "kineticEngine": "exact kineticEngine enum",
      "palette": {
        "bg": "#hex",
        "primary": "#hex",
        "secondary": "#hex",
        "accent": "#hex",
        "highlight": "#hex"
      },
      "bloomStrength": 0.95,
      "cameraSpeed": 0.75,
      "particleDensity": 1.0,
      "showAlbumMonolith": false
    }
  ],
  "lyricCues": [
    {
      "timeSec": 45,
      "lyricSnippet": "Exact lyric line at this timestamp",
      "emphasisWords": ["DEMONS", "HIDE"],
      "effect": "shatter-burst"
    }
  ]
}`;

function buildUserPrompt(
  params: AiGenerateVisualizerParams,
  lyricsLines: Array<{ timeMs: number | null; text: string }>
): string {
  const durationSec = params.durationMs ? Math.max(30, Math.round(params.durationMs / 1000)) : 210;
  const durationFmt = `${Math.floor(durationSec / 60)}:${String(durationSec % 60).padStart(2, '0')} (${durationSec} seconds total)`;
  const lyricsBlock = formatFullTimedLyrics(lyricsLines);

  const sections: string[] = [
    `TRACK TO DIRECT:`,
    `- Title: ${params.title}`,
    `- Artist: ${params.artist}`,
    params.album ? `- Album: ${params.album}` : '',
    `- Duration: ${durationFmt}`,
    typeof params.bpm === 'number' ? `- Estimated BPM: ~${Math.round(params.bpm)}` : '',
    typeof params.energy === 'number' ? `- Energy: ${params.energy.toFixed(2)} (0.55 intimate -> 1.35 explosive)` : '',
    params.palette
      ? `- Album Artwork Palette Reference: primary=${params.palette.primary}, secondary=${params.palette.secondary}, accent=${params.palette.accent}`
      : '',
    '',
    `FULL TIMESTAMPED LYRICS (STUDY THE MEANING, METAPHORS & EXACT TIMESTAMPS):`,
    lyricsBlock,
  ].filter(Boolean);

  if (params.customPrompt && params.customPrompt.trim()) {
    sections.push(
      '',
      `USER CUSTOM DIRECTION / REMIX REQUEST (PRIORITIZE STRONGLY):`,
      params.customPrompt.trim()
    );
  }

  sections.push(
    '',
    `Direct 4–5 distinct cinema shader acts covering 0s to ${durationSec}s and 10–14 exact timestamped lyricCues so the visual experience feels 100% spot-on for "${params.title}" by ${params.artist}. Return ONLY the valid JSON object.`
  );

  return sections.join('\n');
}

async function fetchArtworkBase64(
  albumArtUrl?: string
): Promise<{ mimeType: string; base64: string } | null> {
  if (!albumArtUrl || !albumArtUrl.startsWith('http')) return null;
  try {
    const res = await fetchImageDataUrl(albumArtUrl);
    if (!res.ok || !res.dataUrl) return null;
    const match = res.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return null;
    if (match[2].length > 750_000) return null;
    return { mimeType: match[1], base64: match[2] };
  } catch {
    return null;
  }
}

interface ProviderCallResult {
  ok: boolean;
  text?: string;
  httpStatus?: number;
  error?: string;
  errorCode?: AiGenerateVisualizerResult['errorCode'];
}

function classifyHttpError(
  status: number,
  bodyMessage: string
): { errorCode: AiGenerateVisualizerResult['errorCode']; message: string } {
  const clean = bodyMessage.slice(0, 420).trim();
  if (status === 401 || status === 403) {
    return {
      errorCode: 'auth',
      message: clean || 'API key was rejected. Double-check your key in Settings.',
    };
  }
  if (status === 429) {
    return {
      errorCode: 'rate-limit',
      message:
        clean ||
        'Rate limit or free-tier daily quota reached. Wait a moment, switch to a lighter model, or try another provider.',
    };
  }
  return {
    errorCode: 'unknown',
    message: clean || `Provider returned HTTP ${status}.`,
  };
}

function isGoogleModelUnavailableError(res: ProviderCallResult): boolean {
  if (res.ok) return false;
  const msg = (res.error || '').toLowerCase();
  return (
    res.httpStatus === 404 ||
    msg.includes('no longer available') ||
    msg.includes('not found') ||
    msg.includes('is not supported for generatecontent') ||
    msg.includes('deprecated')
  );
}

function isTransientOverloadError(res: ProviderCallResult): boolean {
  if (res.ok) return false;
  const msg = (res.error || '').toLowerCase();
  return (
    res.httpStatus === 503 ||
    res.httpStatus === 502 ||
    res.httpStatus === 500 ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('try again later')
  );
}

const GOOGLE_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-3-flash-preview',
];

async function discoverActiveGoogleFlashModel(apiKey: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
        { signal: controller.signal }
      );
      if (!response.ok) return null;
      const data = (await response.json().catch(() => null)) as {
        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
      } | null;
      const models = data?.models || [];
      const candidates = models
        .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && m.name)
        .map((m) => String(m.name).replace(/^models\//, ''))
        .filter(
          (name) =>
            name.includes('gemini') &&
            name.includes('flash') &&
            !name.includes('tts') &&
            !name.includes('audio') &&
            !name.includes('image')
        );
      if (candidates.length === 0) return null;
      candidates.sort((a, b) => b.localeCompare(a));
      return candidates[0] || null;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return null;
  }
}

async function callGoogleGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  artwork: { mimeType: string; base64: string } | null,
  maxOutputTokens = 16384
): Promise<ProviderCallResult> {
  const cleanModel = model.replace(/^models\//, '').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const parts: Array<Record<string, unknown>> = [{ text: userPrompt }];
  if (artwork) {
    parts.push({
      inline_data: {
        mime_type: artwork.mimeType,
        data: artwork.base64,
      },
    });
  }

  const generationConfig: Record<string, unknown> = {
    maxOutputTokens,
    responseMimeType: 'application/json',
  };
  if (!/^gemini-3(?:\.\d+)?/i.test(cleanModel)) {
    generationConfig.temperature = 0.85;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 75_000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts }],
        generationConfig,
      }),
    });

    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok) {
      const errObj = data?.error as { message?: string } | undefined;
      const classified = classifyHttpError(response.status, errObj?.message || response.statusText);
      return {
        ok: false,
        httpStatus: response.status,
        error: classified.message,
        errorCode: classified.errorCode,
      };
    }

    const candidates = data?.candidates as
      | Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>
      | undefined;
    const allParts = candidates?.[0]?.content?.parts || [];
    const outputParts = allParts.filter((p) => !p.thought && typeof p.text === 'string');
    const text = (outputParts.length > 0 ? outputParts : allParts)
      .map((p) => p.text || '')
      .join('');
    if (!text.trim()) {
      return {
        ok: false,
        error: 'Gemini returned an empty response.',
        errorCode: 'invalid-output',
      };
    }
    return { ok: true, text };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Request to Google AI Studio timed out.'
        : err instanceof Error
          ? err.message
          : 'Network error contacting Google AI Studio.';
    return { ok: false, error: msg, errorCode: 'network' };
  } finally {
    clearTimeout(timeout);
  }
}

async function callOpenAi(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  artwork: { mimeType: string; base64: string } | null,
  maxTokens = 6500
): Promise<ProviderCallResult> {
  const userContent: Array<Record<string, unknown>> = [{ type: 'text', text: userPrompt }];
  if (artwork) {
    userContent.push({
      type: 'image_url',
      image_url: {
        url: `data:${artwork.mimeType};base64,${artwork.base64}`,
        detail: 'low',
      },
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 75_000);
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.85,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: artwork ? userContent : userPrompt },
        ],
      }),
    });

    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok) {
      const errObj = data?.error as { message?: string } | undefined;
      const classified = classifyHttpError(response.status, errObj?.message || response.statusText);
      return {
        ok: false,
        httpStatus: response.status,
        error: classified.message,
        errorCode: classified.errorCode,
      };
    }

    const choices = data?.choices as Array<{ message?: { content?: string } }> | undefined;
    const text = choices?.[0]?.message?.content || '';
    if (!text.trim()) {
      return {
        ok: false,
        error: 'OpenAI returned an empty response.',
        errorCode: 'invalid-output',
      };
    }
    return { ok: true, text };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Request to OpenAI timed out.'
        : err instanceof Error
          ? err.message
          : 'Network error contacting OpenAI.';
    return { ok: false, error: msg, errorCode: 'network' };
  } finally {
    clearTimeout(timeout);
  }
}

async function callAnthropic(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  artwork: { mimeType: string; base64: string } | null,
  maxTokens = 6500
): Promise<ProviderCallResult> {
  const userContent: Array<Record<string, unknown>> = [];
  if (artwork) {
    userContent.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: artwork.mimeType,
        data: artwork.base64,
      },
    });
  }
  userContent.push({ type: 'text', text: userPrompt });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 75_000);
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature: 0.85,
        system: systemPrompt,
        messages: [{ role: 'user', content: userContent }],
      }),
    });

    const data = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok) {
      const errObj = data?.error as { message?: string } | undefined;
      const classified = classifyHttpError(response.status, errObj?.message || response.statusText);
      return {
        ok: false,
        httpStatus: response.status,
        error: classified.message,
        errorCode: classified.errorCode,
      };
    }

    const content = data?.content as Array<{ type?: string; text?: string }> | undefined;
    const text = content?.filter((c) => c.type === 'text').map((c) => c.text || '').join('') || '';
    if (!text.trim()) {
      return {
        ok: false,
        error: 'Anthropic returned an empty response.',
        errorCode: 'invalid-output',
      };
    }
    return { ok: true, text };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Request to Anthropic timed out.'
        : err instanceof Error
          ? err.message
          : 'Network error contacting Anthropic.';
    return { ok: false, error: msg, errorCode: 'network' };
  } finally {
    clearTimeout(timeout);
  }
}

export async function testAiConnection(
  provider: AiProviderId,
  modelOverride?: string
): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
  const keys = loadRawKeys();
  const apiKey = (keys[provider] || '').trim();
  if (!apiKey) {
    return { ok: false, message: `No ${provider} API key saved yet.` };
  }
  const settings = loadSettings();
  const initialModel = (modelOverride || settings.aiModels[provider] || DEFAULT_AI_MODELS[provider]).trim();
  let model = initialModel;
  const start = Date.now();

  const pingSystem = 'Respond with valid JSON: {"status":"ok"}';
  const pingUser = 'Ping';

  let res: ProviderCallResult;
  if (provider === 'google') {
    res = await callGoogleGemini(apiKey, model, pingSystem, pingUser, null, 512);
    if (!res.ok && isGoogleModelUnavailableError(res)) {
      const tried = new Set([model]);
      for (const fallback of GOOGLE_FALLBACK_MODELS) {
        if (tried.has(fallback)) continue;
        tried.add(fallback);
        const attempt = await callGoogleGemini(apiKey, fallback, pingSystem, pingUser, null, 512);
        if (attempt.ok) {
          res = attempt;
          model = fallback;
          break;
        }
      }
      if (!res.ok) {
        const discovered = await discoverActiveGoogleFlashModel(apiKey);
        if (discovered && !tried.has(discovered)) {
          const attempt = await callGoogleGemini(apiKey, discovered, pingSystem, pingUser, null, 512);
          if (attempt.ok) {
            res = attempt;
            model = discovered;
          }
        }
      }
      if (res.ok && model !== initialModel) {
        saveSettings({ aiModels: { ...settings.aiModels, google: model } });
      }
    }
  } else if (provider === 'openai') {
    res = await callOpenAi(apiKey, model, pingSystem, pingUser, null, 64);
  } else {
    res = await callAnthropic(apiKey, model, pingSystem, pingUser, null, 64);
  }

  const latencyMs = Date.now() - start;
  if (!res.ok) {
    return { ok: false, message: res.error || 'Connection test failed.', latencyMs };
  }
  return {
    ok: true,
    message: `Connected to ${model} (${latencyMs}ms)`,
    latencyMs,
  };
}

function normalizeBundle(
  parsed: Record<string, unknown>,
  params: AiGenerateVisualizerParams,
  provider: AiProviderId,
  model: string,
  previousLocked: boolean
): { ok: true; bundle: AiSongVisualizerBundle } | { ok: false; error: string } {
  const durationSec = params.durationMs ? Math.max(30, Math.round(params.durationMs / 1000)) : 210;

  const rawPalette = (parsed.palette && typeof parsed.palette === 'object'
    ? parsed.palette
    : {}) as Record<string, unknown>;
  const fallbackPrimary = params.palette?.primary || '#8B5CF6';
  const fallbackSecondary = params.palette?.secondary || '#1E1B4B';
  const fallbackAccent = params.palette?.accent || '#38BDF8';
  const fallbackBg = params.palette?.background || '#05040A';

  const palette: AiVisualizerPalette = {
    bg: sanitizeHex(rawPalette.bg, fallbackBg),
    primary: sanitizeHex(rawPalette.primary, fallbackPrimary),
    secondary: sanitizeHex(rawPalette.secondary, fallbackSecondary),
    accent: sanitizeHex(rawPalette.accent, fallbackAccent),
    highlight: sanitizeHex(rawPalette.highlight, '#F8FAFC'),
  };

  const rawTypo = (parsed.typography && typeof parsed.typography === 'object'
    ? parsed.typography
    : {}) as Record<string, unknown>;
  const fontCandidate = String(rawTypo.fontFamily || 'playfair').trim().toLowerCase() as AiTypographyFont;
  const motionCandidate = String(rawTypo.motionStyle || 'editorial-rise').trim().toLowerCase() as AiTypographyMotion;
  const layoutCandidate = String(rawTypo.layout || 'center-hero').trim().toLowerCase() as AiTypographyLayout;

  const typography: AiTypographySpec = {
    fontFamily: VALID_FONTS.has(fontCandidate) ? fontCandidate : 'playfair',
    motionStyle: VALID_MOTIONS.has(motionCandidate) ? motionCandidate : 'editorial-rise',
    layout: VALID_LAYOUTS.has(layoutCandidate) ? layoutCandidate : 'center-hero',
    uppercase: Boolean(rawTypo.uppercase),
    italic: Boolean(rawTypo.italic),
    letterSpacingEm: clampNum(rawTypo.letterSpacingEm, -0.02, 0.22, 0.03),
    accentColor: sanitizeHex(rawTypo.accentColor, palette.accent),
    textColor: sanitizeHex(rawTypo.textColor, '#FFFFFF'),
    glowColor: sanitizeHex(rawTypo.glowColor, palette.primary),
    beatScale: clampNum(rawTypo.beatScale, 0.01, 0.12, 0.04),
  };

  const rawDefaultKinetic = String(parsed.defaultKineticEngine || 'spatial-board').trim().toLowerCase() as AiKineticEngineId;
  const defaultKineticEngine: AiKineticEngineId = VALID_KINETIC_ENGINES.has(rawDefaultKinetic)
    ? rawDefaultKinetic
    : 'spatial-board';

  const rawActs = Array.isArray(parsed.acts) ? parsed.acts : [];
  const validActs: AiFilmAct[] = [];

  for (let i = 0; i < rawActs.length && validActs.length < 6; i++) {
    const item = rawActs[i];
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const aPal = (a.palette && typeof a.palette === 'object' ? a.palette : {}) as Record<string, unknown>;
    const world3d = String(a.world3d || 'glass-gallery').trim().toLowerCase() as Ai3dWorldId;
    const cameraFlight = String(a.cameraFlight || 'orbit-cinema').trim().toLowerCase() as AiCameraFlightId;
    const kineticEngine = String(a.kineticEngine || defaultKineticEngine).trim().toLowerCase() as AiKineticEngineId;

    const rawStart = typeof a.startSec === 'number' && Number.isFinite(a.startSec) ? a.startSec : -1;
    const rawEnd = typeof a.endSec === 'number' && Number.isFinite(a.endSec) ? a.endSec : -1;
    const rawMotif = typeof a.motifKeyword === 'string' ? a.motifKeyword.trim().split(/\s+/)[0] || '' : '';

    validActs.push({
      id: `act-${validActs.length + 1}`,
      startSec: rawStart,
      endSec: rawEnd,
      actTitle:
        typeof a.actTitle === 'string' && a.actTitle.trim()
          ? a.actTitle.trim().slice(0, 64)
          : `ACT ${validActs.length + 1}`,
      lyricQuote:
        typeof a.lyricQuote === 'string' && a.lyricQuote.trim()
          ? a.lyricQuote.trim().slice(0, 140)
          : params.title,
      emotionalTone:
        typeof a.emotionalTone === 'string' && a.emotionalTone.trim()
          ? a.emotionalTone.trim().slice(0, 48)
          : 'Cinematic atmosphere',
      motifKeyword: rawMotif.slice(0, 16).toUpperCase(),
      world3d: VALID_3D_WORLDS.has(world3d) ? world3d : 'glass-gallery',
      cameraFlight: VALID_CAMERA_FLIGHTS.has(cameraFlight) ? cameraFlight : 'orbit-cinema',
      kineticEngine: VALID_KINETIC_ENGINES.has(kineticEngine) ? kineticEngine : defaultKineticEngine,
      palette: {
        bg: sanitizeHex(aPal.bg, palette.bg),
        primary: sanitizeHex(aPal.primary, palette.primary),
        secondary: sanitizeHex(aPal.secondary, palette.secondary),
        accent: sanitizeHex(aPal.accent, palette.accent),
        highlight: sanitizeHex(aPal.highlight, palette.highlight),
      },
      bloomStrength: clampNum(a.bloomStrength, 0.45, 1.65, 0.95),
      cameraSpeed: clampNum(a.cameraSpeed, 0.3, 1.4, 0.75),
      particleDensity: clampNum(a.particleDensity, 0.4, 1.4, 1.0),
      showAlbumMonolith: Boolean(a.showAlbumMonolith),
    });
  }

  if (validActs.length === 0) {
    return {
      ok: false,
      error: 'AI did not return valid film acts. Click Remix to try again.',
    };
  }

  // Ensure contiguous non-overlapping coverage from 0s to durationSec
  const count = validActs.length;
  const hasMonotonic = validActs.every(
    (s, idx) =>
      s.startSec >= 0 &&
      s.endSec > s.startSec &&
      (idx === 0 || s.startSec >= validActs[idx - 1].startSec)
  );
  if (hasMonotonic) {
    validActs[0].startSec = 0;
    for (let i = 1; i < count; i++) {
      validActs[i].startSec = Math.max(validActs[i - 1].startSec + 5, validActs[i].startSec);
      validActs[i - 1].endSec = validActs[i].startSec;
    }
    validActs[count - 1].endSec = Math.max(validActs[count - 1].startSec + 10, durationSec);
  } else {
    const slice = durationSec / count;
    for (let i = 0; i < count; i++) {
      validActs[i].startSec = Math.round(i * slice);
      validActs[i].endSec = i === count - 1 ? durationSec : Math.round((i + 1) * slice);
    }
  }

  // Normalize line-level emotional lyric cues
  const rawCues = Array.isArray(parsed.lyricCues) ? parsed.lyricCues : [];
  const lyricCues: AiLyricCue[] = [];
  for (const item of rawCues) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const timeSec = typeof c.timeSec === 'number' && Number.isFinite(c.timeSec) ? Math.max(0, c.timeSec) : -1;
    if (timeSec < 0) continue;
    const effect = String(c.effect || 'bloom-surge').trim().toLowerCase() as AiCueEffectId;
    const words = Array.isArray(c.emphasisWords)
      ? c.emphasisWords
          .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
          .map((w) => w.trim().slice(0, 28))
          .slice(0, 4)
      : [];
    lyricCues.push({
      timeSec,
      lyricSnippet: typeof c.lyricSnippet === 'string' ? c.lyricSnippet.trim().slice(0, 120) : '',
      emphasisWords: words,
      effect: VALID_CUE_EFFECTS.has(effect) ? effect : 'bloom-surge',
    });
  }
  lyricCues.sort((a, b) => a.timeSec - b.timeSec);

  const conceptTitle =
    typeof parsed.conceptTitle === 'string' && parsed.conceptTitle.trim()
      ? parsed.conceptTitle.trim().slice(0, 80)
      : `${params.title} — Cinema Film`;
  const visualStyle =
    typeof parsed.visualStyle === 'string' && parsed.visualStyle.trim()
      ? parsed.visualStyle.trim().slice(0, 120)
      : 'WebGL Lyric Cinematography';
  const songMeaning =
    typeof parsed.songMeaning === 'string' && parsed.songMeaning.trim()
      ? parsed.songMeaning.trim().slice(0, 320)
      : `Visual interpretation of ${params.title} by ${params.artist}.`;
  const emotionalArc =
    typeof parsed.emotionalArc === 'string' && parsed.emotionalArc.trim()
      ? parsed.emotionalArc.trim().slice(0, 240)
      : 'Evolves across verses, chorus peaks, and closing resolution.';
  const moodSummary =
    typeof parsed.moodSummary === 'string' && parsed.moodSummary.trim()
      ? parsed.moodSummary.trim().slice(0, 320)
      : songMeaning;

  return {
    ok: true,
    bundle: {
      schemaVersion: 5,
      trackId: params.trackId,
      trackTitle: params.title,
      trackArtist: params.artist,
      provider,
      model,
      createdAt: new Date().toISOString(),
      locked: previousLocked,
      conceptTitle,
      visualStyle,
      songMeaning,
      emotionalArc,
      moodSummary,
      defaultKineticEngine,
      palette,
      typography,
      acts: validActs,
      lyricCues,
      customPrompt: params.customPrompt?.trim() || undefined,
    },
  };
}

export async function generateAiVisualizer(
  params: AiGenerateVisualizerParams
): Promise<AiGenerateVisualizerResult> {
  if (!params.trackId || !params.title) {
    return { ok: false, error: 'Missing track metadata.', errorCode: 'unknown' };
  }

  const existing = getCachedAiVisualizer(params.trackId);
  if (existing && !params.forceRegenerate && !params.repairContext) {
    return { ok: true, bundle: existing, fromCache: true };
  }

  const dedupeKey = `${params.trackId}::${params.forceRegenerate ? 'regen' : 'gen'}::${params.customPrompt || ''}`;
  const inflight = inflightGenerations.get(dedupeKey);
  if (inflight) return inflight;

  const task = (async (): Promise<AiGenerateVisualizerResult> => {
    const settings = loadSettings();
    const provider: AiProviderId = params.providerOverride || settings.aiProvider || 'google';
    const keys = loadRawKeys();
    const apiKey = (keys[provider] || '').trim();

    if (!apiKey) {
      return {
        ok: false,
        error: `No API key configured for ${provider}. Add your free Google AI Studio key (or OpenAI / Anthropic key) to activate Genesis AI.`,
        errorCode: 'no-key',
      };
    }

    let model = (params.modelOverride || settings.aiModels[provider] || DEFAULT_AI_MODELS[provider]).trim();

    // Always guarantee the AI receives real synced lyrics
    let lyricsLines = (params.lyricsSample || []).filter((l) => (l.text || '').trim().length > 0);
    if (lyricsLines.length === 0) {
      try {
        const fetched = await fetchLyricsForTrack({
          trackId: params.trackId,
          title: params.title,
          artist: params.artist,
          album: params.album,
          durationMs: params.durationMs || 0,
          isDemo: false,
        });
        if (fetched.lines.length > 0) {
          lyricsLines = fetched.lines.map((l) => ({ timeMs: l.timeMs, text: l.text }));
        }
      } catch {
        // Proceed gracefully with metadata + artwork
      }
    }

    const artwork = settings.aiIncludeArtworkVision
      ? await fetchArtworkBase64(params.albumArtUrl)
      : null;
    const userPrompt = buildUserPrompt(params, lyricsLines);

    const invoke = async (activeModel: string): Promise<ProviderCallResult> => {
      if (provider === 'google') {
        return callGoogleGemini(apiKey, activeModel, SYSTEM_PROMPT, userPrompt, artwork);
      }
      if (provider === 'openai') {
        return callOpenAi(apiKey, activeModel, SYSTEM_PROMPT, userPrompt, artwork);
      }
      return callAnthropic(apiKey, activeModel, SYSTEM_PROMPT, userPrompt, artwork);
    };

    let res = await invoke(model);
    let fallbackUsed = false;

    // Quick retry once on transient 503 / high-demand spikes before falling back
    if (!res.ok && isTransientOverloadError(res)) {
      await new Promise((r) => setTimeout(r, 900));
      res = await invoke(model);
    }

    if (
      !res.ok &&
      provider === 'google' &&
      (res.errorCode === 'rate-limit' ||
        isGoogleModelUnavailableError(res) ||
        isTransientOverloadError(res))
    ) {
      const tried = new Set([model]);
      for (const fallback of GOOGLE_FALLBACK_MODELS) {
        if (tried.has(fallback)) continue;
        tried.add(fallback);
        const attempt = await invoke(fallback);
        if (attempt.ok) {
          res = attempt;
          model = fallback;
          fallbackUsed = true;
          break;
        }
      }
      if (!res.ok && (isGoogleModelUnavailableError(res) || isTransientOverloadError(res))) {
        const discovered = await discoverActiveGoogleFlashModel(apiKey);
        if (discovered && !tried.has(discovered)) {
          const attempt = await invoke(discovered);
          if (attempt.ok) {
            res = attempt;
            model = discovered;
            fallbackUsed = true;
          }
        }
      }
    }

    if (!res.ok || !res.text) {
      return {
        ok: false,
        error: res.error || 'AI generation failed.',
        errorCode: res.errorCode || 'unknown',
      };
    }

    const parsed = extractJsonObject(res.text);
    if (!parsed) {
      return {
        ok: false,
        error: 'AI response could not be parsed as a valid film script. Click Remix to try again.',
        errorCode: 'invalid-output',
      };
    }

    const normalized = normalizeBundle(parsed, params, provider, model, Boolean(existing?.locked));
    if (!normalized.ok) {
      return {
        ok: false,
        error: normalized.error,
        errorCode: 'invalid-output',
      };
    }

    saveCachedAiVisualizer(normalized.bundle);
    return {
      ok: true,
      bundle: normalized.bundle,
      fromCache: false,
      fallbackUsed,
    };
  })();

  inflightGenerations.set(dedupeKey, task);
  try {
    return await task;
  } finally {
    inflightGenerations.delete(dedupeKey);
  }
}
