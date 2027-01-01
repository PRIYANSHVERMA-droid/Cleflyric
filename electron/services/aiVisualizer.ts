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

const SYSTEM_PROMPT = `You are a music video director for a real-time 3D visualizer.
Direct a visual story that could only belong to this song.

WORLDS: obsidian-monolith, glass-gallery, celestial-orrery, cyber-grid-vault, cathedral-sanctum, monsoon-mirror, sakura-lanterns, liquid-mercury
CAMERAS: orbit-cinema, dolly-push, low-hero, fly-through, pendulum-sway, whip-cut
LYRIC ENGINES: z-tunnel, spatial-board, particle-forge, constellation-chart, editorial-collage
EFFECTS: shockwave, shatter-burst, camera-punch, golden-flare, chroma-glitch, slow-breath, bloom-surge
FONTS: syne, oswald, playfair, cormorant, cinzel, bricolage, jetbrains, dancing, caveat, jakarta, special-elite
MOTIONS: kinetic-slam, float-mist, editorial-rise, glitch-pulse, typewriter-echo, cinema-fade, wave-drift
LAYOUTS: center-hero, bottom-cinema, lower-third-left, editorial-split

RULES
- 4-7 acts covering the whole song, changing where the lyrics or mood turn.
- Neighbouring acts use a different world AND camera.
- Make contrast: quiet acts cameraSpeed 0.3, particleDensity 0.4, bloomStrength 0.5; peak acts 1.4, 1.5, 1.5.
- Chorus repeats reuse one world, more intense each time.
- 12-25 cues on key lyric moments. Save shatter-burst for the biggest 2.
- If lyrics are missing, direct from mood and energy. Invent no lyrics.
- Deep dark cinematic bg (#03040a to #14050c), rich saturated primary/secondary/accent, bright highlight.

Return ONLY valid JSON (no markdown outside JSON):
{"conceptTitle","visualStyle","songMeaning","emotionalArc","moodSummary","defaultKineticEngine",
 "palette":{"bg","primary","secondary","accent","highlight"},
 "typography":{"fontFamily","motionStyle","layout","uppercase":false,"italic":false,"letterSpacingEm":0.02,"accentColor","textColor","glowColor","beatScale":0.04},
 "acts":[{"id","actTitle","startSec","endSec","lyricQuote","emotionalTone","motifKeyword","world3d","cameraFlight","kineticEngine","bloomStrength","cameraSpeed","particleDensity","showAlbumMonolith":false,"palette":{"bg","primary","secondary","accent","highlight"}}],
 "lyricCues":[{"timeSec","lyricSnippet","effect","emphasisWords":[]}]}`;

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

export interface AiGenerateSceneImageParams {
  trackId: string;
  actId: string;
  prompt: string;
  forceRegenerate?: boolean;
}

export interface AiGenerateSceneImageResult {
  ok: boolean;
  dataUrl?: string;
  fromCache?: boolean;
  model?: string;
  error?: string;
  errorCode?: 'no-key' | 'rate-limit' | 'auth' | 'network' | 'unknown';
}

const inflightSceneImages = new Map<string, Promise<AiGenerateSceneImageResult>>();

function getSceneImagesDir(): string {
  const dir = path.join(getDataDir(), 'ai-scene-images');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function sceneImageCachePath(trackId: string, actId: string, prompt: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${trackId.trim().toLowerCase()}::${actId.trim()}::${prompt.trim()}`)
    .digest('hex')
    .slice(0, 32);
  return path.join(getSceneImagesDir(), `${hash}.png`);
}

function extractImageFromInteractionsPayload(data: unknown): { mimeType: string; base64: string } | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  const outputImage = obj.output_image as Record<string, unknown> | undefined;
  if (outputImage && typeof outputImage.data === 'string' && outputImage.data.length > 100) {
    const mimeType =
      typeof outputImage.mime_type === 'string' && outputImage.mime_type.startsWith('image/')
        ? outputImage.mime_type
        : 'image/png';
    return { mimeType, base64: outputImage.data };
  }
  const outputs = Array.isArray(obj.outputs) ? obj.outputs : [];
  for (const item of outputs) {
    if (!item || typeof item !== 'object') continue;
    const part = item as Record<string, unknown>;
    if (part.type === 'image' && typeof part.data === 'string' && part.data.length > 100) {
      const mimeType =
        typeof part.mime_type === 'string' && part.mime_type.startsWith('image/')
          ? part.mime_type
          : 'image/png';
      return { mimeType, base64: part.data };
    }
  }
  return null;
}

function extractImageFromGenerateContentPayload(data: unknown): { mimeType: string; base64: string } | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
          inline_data?: { mime_type?: string; data?: string };
        }>;
      };
    }>;
  };
  for (const cand of obj.candidates ?? []) {
    for (const part of cand.content?.parts ?? []) {
      const inline = part.inlineData;
      if (inline?.data && inline.data.length > 100) {
        return {
          mimeType: inline.mimeType?.startsWith('image/') ? inline.mimeType : 'image/png',
          base64: inline.data,
        };
      }
      const inlineSnake = part.inline_data;
      if (inlineSnake?.data && inlineSnake.data.length > 100) {
        return {
          mimeType: inlineSnake.mime_type?.startsWith('image/') ? inlineSnake.mime_type : 'image/png',
          base64: inlineSnake.data,
        };
      }
    }
  }
  return null;
}

async function callGoogleImageInteractions(
  apiKey: string,
  model: string,
  prompt: string
): Promise<{ ok: boolean; image?: { mimeType: string; base64: string }; status?: number; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55_000);
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
        'Api-Revision': '2026-05-20',
      },
      body: JSON.stringify({
        model,
        input: prompt,
        response_format: {
          type: 'image',
          aspect_ratio: '16:9',
          image_size: '1K',
        },
      }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, error: text.slice(0, 260) || `HTTP ${res.status}` };
    }
    const parsed: unknown = JSON.parse(text);
    const image = extractImageFromInteractionsPayload(parsed);
    if (!image) {
      return { ok: false, status: res.status, error: 'Google AI Studio returned no image payload.' };
    }
    return { ok: true, image };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
  } finally {
    clearTimeout(timeout);
  }
}

async function callGoogleImageGenerateContent(
  apiKey: string,
  model: string,
  prompt: string
): Promise<{ ok: boolean; image?: { mimeType: string; base64: string }; status?: number; error?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 55_000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: '16:9' },
        },
      }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, error: text.slice(0, 260) || `HTTP ${res.status}` };
    }
    const parsed: unknown = JSON.parse(text);
    const image = extractImageFromGenerateContentPayload(parsed);
    if (!image) {
      return { ok: false, status: res.status, error: 'No image returned by model.' };
    }
    return { ok: true, image };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateAiSceneImage(
  params: AiGenerateSceneImageParams
): Promise<AiGenerateSceneImageResult> {
  const apiKey = (loadRawKeys().google || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      errorCode: 'no-key',
      error: 'Add a Google AI Studio API key in Settings to generate real AI visuals.',
    };
  }

  const cacheFile = sceneImageCachePath(params.trackId, params.actId, params.prompt);
  if (!params.forceRegenerate && fs.existsSync(cacheFile)) {
    try {
      const buf = await fs.promises.readFile(cacheFile);
      if (buf.length > 100) {
        return {
          ok: true,
          dataUrl: `data:image/png;base64,${buf.toString('base64')}`,
          fromCache: true,
          model: 'cached',
        };
      }
    } catch {
      // Fall through to regenerate
    }
  }

  const dedupeKey = cacheFile;
  const existing = inflightSceneImages.get(dedupeKey);
  if (existing && !params.forceRegenerate) return existing;

  const task = (async (): Promise<AiGenerateSceneImageResult> => {
    const prompt = params.prompt.trim();
    const attempts: Array<{ model: string; run: () => ReturnType<typeof callGoogleImageInteractions> }> = [
      {
        model: 'gemini-nano-banana-2.1',
        run: () => callGoogleImageInteractions(apiKey, 'gemini-nano-banana-2.1', prompt),
      },
      {
        model: 'gemini-3.1-flash-image-preview',
        run: () => callGoogleImageGenerateContent(apiKey, 'gemini-3.1-flash-image-preview', prompt),
      },
      {
        model: 'gemini-2.5-flash-image',
        run: () => callGoogleImageGenerateContent(apiKey, 'gemini-2.5-flash-image', prompt),
      },
    ];

    let lastError = 'Could not generate image with Google AI Studio.';
    let lastStatus: number | undefined;

    for (const attempt of attempts) {
      const res = await attempt.run();
      if (res.ok && res.image) {
        const buf = Buffer.from(res.image.base64, 'base64');
        await fs.promises.writeFile(cacheFile, buf).catch(() => {});
        return {
          ok: true,
          dataUrl: `data:${res.image.mimeType};base64,${res.image.base64}`,
          fromCache: false,
          model: attempt.model,
        };
      }
      lastError = res.error || lastError;
      lastStatus = res.status;
      if (res.status === 401 || res.status === 403) {
        break;
      }
    }

    const errorCode =
      lastStatus === 401 || lastStatus === 403
        ? 'auth'
        : lastStatus === 429
          ? 'rate-limit'
          : lastStatus === undefined
            ? 'network'
            : 'unknown';

    const friendlyError =
      errorCode === 'rate-limit'
        ? 'Google AI Studio image generation quota exceeded (429). Free-tier keys do not include image quota — enable billing in Google AI Studio or switch to 3D.'
        : errorCode === 'auth'
          ? 'Google AI Studio rejected the API key for image generation. Check your key permissions in Settings.'
          : lastError;

    return {
      ok: false,
      errorCode,
      error: friendlyError,
    };
  })();

  inflightSceneImages.set(dedupeKey, task);
  try {
    return await task;
  } finally {
    inflightSceneImages.delete(dedupeKey);
  }
}

export interface AiGenerateShaderParams {
  trackId: string;
  actId: string;
  title: string;
  artist: string;
  actTitle: string;
  mood: string;
  motif: string;
  lyricQuote?: string;
  palette: AiActPalette;
  customPrompt?: string;
  forceRegenerate?: boolean;
}

export interface AiGenerateShaderResult {
  ok: boolean;
  fragmentShader?: string;
  fromCache?: boolean;
  model?: string;
  error?: string;
  errorCode?: 'no-key' | 'rate-limit' | 'auth' | 'network' | 'invalid-output' | 'unknown';
}

const inflightShaders = new Map<string, Promise<AiGenerateShaderResult>>();

const SHADER_SYSTEM_PROMPT = `You are a master Shadertoy / WebGL1 GLSL artist creating breathtaking, cinema-grade real-time music visualizers.
Return ONLY raw WebGL1 GLSL fragment shader code (no markdown fences, no explanations, no prose).

STRICT COMPATIBILITY RULES (WebGL1 / GLSL ES 1.00):
- Must begin with: precision highp float;
- Must declare these exact uniforms:
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uBass;
  uniform float uMid;
  uniform float uHigh;
  uniform float uBeat;
  uniform vec3 uBg;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uAccent;
  uniform vec3 uHighlight;
- NO WebGL2 syntax: no "in", no "out", no "texture(", no "uint", no bitwise ops, no non-constant array indexing, no dynamic loop bounds (all for-loop bounds must be small integer literals like 4..8).
- NO "#version" directive.
- Always guard denominators with max(x, 0.0001) and pow(max(x, 0.0), p).
- Must assign gl_FragColor = vec4(col, 1.0);
- Create rich, deep, non-generic 2D/3D raymarched or domain-warped fBM visuals matching the song's exact mood and motif: sweeping volumetric light, flowing silk/smoke/plasma/waves/geometry/stars/rain/aurora, dark negative space in the center so floating lyrics stay readable.
- Use uBg, uPrimary, uSecondary, uAccent, uHighlight harmoniously (no harsh blinding white-out glare).
- Apply smooth filmic tone-mapping: col = 1.0 - exp(-max(col, 0.0) * 1.15);`;

function getShadersDir(): string {
  const dir = path.join(getDataDir(), 'ai-shaders');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function shaderCachePath(trackId: string, actId: string, promptKey: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${trackId.trim().toLowerCase()}::${actId.trim()}::${promptKey.trim()}`)
    .digest('hex')
    .slice(0, 32);
  return path.join(getShadersDir(), `${hash}.glsl`);
}

function cleanGlslOutput(raw: string): string | null {
  let code = raw.trim();
  // Strip markdown code fences if the model wrapped the shader
  const fenceMatch = code.match(/```(?:glsl|frag|fragment|c)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    code = fenceMatch[1].trim();
  }
  // Remove stray #version lines
  code = code.replace(/^\s*#version[^\n]*\n/i, '');
  if (!/void\s+main\s*\(/.test(code) || !/gl_FragColor\s*=/.test(code)) {
    return null;
  }
  if (!/precision\s+(?:highp|mediump|lowp)\s+float\s*;/.test(code)) {
    code = `precision highp float;\n${code}`;
  }
  return code;
}

export async function generateAiShader(
  params: AiGenerateShaderParams
): Promise<AiGenerateShaderResult> {
  const apiKey = (loadRawKeys().google || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      errorCode: 'no-key',
      error: 'Add a Google AI Studio API key in Settings to generate live AI shaders.',
    };
  }

  const promptKey = `${params.title}|${params.actTitle}|${params.mood}|${params.motif}|${params.customPrompt ?? ''}`;
  const cacheFile = shaderCachePath(params.trackId, params.actId, promptKey);
  if (!params.forceRegenerate && fs.existsSync(cacheFile)) {
    try {
      const cached = await fs.promises.readFile(cacheFile, 'utf-8');
      if (cached.length > 80 && /gl_FragColor/.test(cached)) {
        return {
          ok: true,
          fragmentShader: cached,
          fromCache: true,
          model: 'cached',
        };
      }
    } catch {
      // Fall through to regenerate
    }
  }

  const existing = inflightShaders.get(cacheFile);
  if (existing && !params.forceRegenerate) return existing;

  const task = (async (): Promise<AiGenerateShaderResult> => {
    const userPrompt = [
      `Write a unique, mesmerizing WebGL1 fragment shader for:`,
      `Song: "${params.title}" by ${params.artist}`,
      `Act: "${params.actTitle}"`,
      `Mood: ${params.mood}`,
      `Visual motif: ${params.motif}`,
      params.lyricQuote ? `Anchor lyric: "${params.lyricQuote}"` : '',
      params.customPrompt ? `Director note: ${params.customPrompt}` : '',
      `React smoothly to uBass, uMid, uHigh, uBeat, and evolve continuously with uTime (never loop harshly).`,
      params.forceRegenerate ? `Create a fresh visual composition (variation ${Date.now() % 1000}).` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const settings = loadSettings();
    const initialModel = settings.aiModels?.google || DEFAULT_AI_MODELS.google;
    const candidates = [initialModel, ...GOOGLE_FALLBACK_MODELS.filter((m) => m !== initialModel)];

    let lastError = 'Could not generate AI shader.';
    let lastCode: AiGenerateShaderResult['errorCode'] = 'unknown';

    for (const model of candidates) {
      const res = await callGoogleGemini(apiKey, model, SHADER_SYSTEM_PROMPT, userPrompt, null, 4096);
      if (res.ok && res.text) {
        const cleaned = cleanGlslOutput(res.text);
        if (cleaned) {
          await fs.promises.writeFile(cacheFile, cleaned, 'utf-8').catch(() => {});
          return {
            ok: true,
            fragmentShader: cleaned,
            fromCache: false,
            model,
          };
        }
        lastError = 'AI returned invalid GLSL shader code.';
        lastCode = 'invalid-output';
        continue;
      }
      lastError = res.error || lastError;
      lastCode = res.errorCode || 'unknown';
      if (lastCode === 'auth') break;
    }

    return {
      ok: false,
      error: lastError,
      errorCode: lastCode,
    };
  })();

  inflightShaders.set(cacheFile, task);
  try {
    return await task;
  } finally {
    inflightShaders.delete(cacheFile);
  }
}
