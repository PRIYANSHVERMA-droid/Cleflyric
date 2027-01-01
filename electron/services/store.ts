import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scope: string;
}

export interface StoredSettings {
  themePreset:
    | 'auto'
    | 'dynamic'
    | 'red-black'
    | 'party-prism'
    | 'crimson-noir'
    | 'watercolor-classic'
    | 'midnight-violet'
    | 'deep-obsidian'
    | 'aurora-blue';
  defaultVisualizer: string;
  animationIntensity: number;
  performanceMode: 'high' | 'balanced' | 'low';
  reducedMotion: boolean;
  autoHideHudInFullscreen: boolean;
  hideControlsInFullscreen: boolean;
  spanAllMonitors: boolean;
  metadataReactivity: 'dynamic' | 'calm';
  spotifyClientId: string;
  autoManageSpotify: boolean;
  lyricsProviderUrl: string;
  enableLicensedLyrics: boolean;
  ambientLineVisibility: 'fullscreen' | 'always' | 'off';
  ambientLineStyle: 'mist' | 'led' | 'hybrid';
  ambientLineThickness: number;
  ambientLineIntensity: number;
  ambientLineGlow: number;
  ambientLineFlow: boolean;
  ambientLineColorMode: 'song' | 'theme' | 'white';
  ambientLineFlowSpeed: number;
  ambientLineBeatSync: boolean;
  showStartupAnimation: boolean;
  onboardingCompleted: boolean;
  themeCatalogUrl: string;
  aiProvider: 'google' | 'openai' | 'anthropic';
  aiModels: {
    google: string;
    openai: string;
    anthropic: string;
  };
  aiIncludeArtworkVision: boolean;
  aiShowLyricsOverlay: boolean;
}

export const DEFAULT_AI_MODELS = {
  google: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
};

const LEGACY_GOOGLE_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
]);

function normalizeGoogleModel(model: unknown): string {
  if (typeof model !== 'string' || !model.trim()) return DEFAULT_AI_MODELS.google;
  const trimmed = model.trim();
  if (LEGACY_GOOGLE_MODELS.has(trimmed)) return DEFAULT_AI_MODELS.google;
  return trimmed;
}

export const DEFAULT_SETTINGS: StoredSettings = {
  themePreset: 'auto',
  defaultVisualizer: 'universe',
  animationIntensity: 1.0,
  performanceMode: 'high',
  reducedMotion: false,
  autoHideHudInFullscreen: true,
  hideControlsInFullscreen: true,
  spanAllMonitors: false,
  metadataReactivity: 'dynamic',
  spotifyClientId: '',
  autoManageSpotify: true,
  lyricsProviderUrl: 'https://lrclib.net/api/get',
  enableLicensedLyrics: true,
  ambientLineVisibility: 'fullscreen',
  ambientLineStyle: 'hybrid',
  ambientLineThickness: 3,
  ambientLineIntensity: 1.0,
  ambientLineGlow: 0.8,
  ambientLineFlow: true,
  ambientLineColorMode: 'song',
  ambientLineFlowSpeed: 1.0,
  ambientLineBeatSync: true,
  showStartupAnimation: true,
  onboardingCompleted: false,
  themeCatalogUrl: '',
  aiProvider: 'google',
  aiModels: { ...DEFAULT_AI_MODELS },
  aiIncludeArtworkVision: true,
  aiShowLyricsOverlay: true,
};

let cachedSettings: StoredSettings | null = null;
let cachedTokens: StoredTokens | null | undefined = undefined;
let ensuredDataDir: string | null = null;

function getDataDir(): string {
  if (ensuredDataDir) return ensuredDataDir;
  const dir = path.join(app.getPath('userData'), 'cleflyric-data');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  ensuredDataDir = dir;
  return dir;
}

export function loadSettings(): StoredSettings {
  if (cachedSettings) {
    return { ...cachedSettings };
  }
  try {
    const file = path.join(getDataDir(), 'settings.json');
    if (!fs.existsSync(file)) {
      cachedSettings = { ...DEFAULT_SETTINGS };
      return { ...cachedSettings };
    }
    const raw = fs.readFileSync(file, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<Omit<StoredSettings, 'defaultVisualizer'>> & {
      defaultVisualizer?: string;
    };
    const normalizedDefault =
      parsed.defaultVisualizer === 'crt-code'
        ? 'code-ide'
        : parsed.defaultVisualizer;
    cachedSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      aiModels: {
        ...DEFAULT_AI_MODELS,
        ...(parsed.aiModels ?? {}),
        google: normalizeGoogleModel(parsed.aiModels?.google),
      },
      defaultVisualizer:
        (normalizedDefault as StoredSettings['defaultVisualizer']) ??
        DEFAULT_SETTINGS.defaultVisualizer,
    };
    return { ...cachedSettings };
  } catch {
    cachedSettings = { ...DEFAULT_SETTINGS };
    return { ...cachedSettings };
  }
}

export function saveSettings(partial: Partial<StoredSettings>): StoredSettings {
  const current = loadSettings();
  const next: StoredSettings = {
    ...current,
    ...partial,
    animationIntensity: Math.min(1.5, Math.max(0.25, partial.animationIntensity ?? current.animationIntensity)),
    ambientLineThickness: Math.min(
      24,
      Math.max(
        1,
        Math.round((partial.ambientLineThickness ?? current.ambientLineThickness) * 2) / 2
      )
    ),
    ambientLineIntensity: Math.min(
      1.5,
      Math.max(0.25, partial.ambientLineIntensity ?? current.ambientLineIntensity)
    ),
    ambientLineGlow: Math.min(1.5, Math.max(0, partial.ambientLineGlow ?? current.ambientLineGlow)),
    ambientLineColorMode:
      partial.ambientLineColorMode === 'song' ||
      partial.ambientLineColorMode === 'theme' ||
      partial.ambientLineColorMode === 'white'
        ? partial.ambientLineColorMode
        : current.ambientLineColorMode,
    ambientLineFlowSpeed: Math.min(
      2.5,
      Math.max(
        0.2,
        Math.round((partial.ambientLineFlowSpeed ?? current.ambientLineFlowSpeed) * 10) / 10
      )
    ),
    ambientLineBeatSync:
      typeof partial.ambientLineBeatSync === 'boolean'
        ? partial.ambientLineBeatSync
        : current.ambientLineBeatSync,
    ambientLineStyle:
      partial.ambientLineStyle === 'mist' ||
      partial.ambientLineStyle === 'led' ||
      partial.ambientLineStyle === 'hybrid'
        ? partial.ambientLineStyle
        : current.ambientLineStyle,
    showStartupAnimation:
      typeof partial.showStartupAnimation === 'boolean'
        ? partial.showStartupAnimation
        : current.showStartupAnimation,
    onboardingCompleted:
      typeof partial.onboardingCompleted === 'boolean'
        ? partial.onboardingCompleted
        : current.onboardingCompleted,
    themeCatalogUrl:
      typeof partial.themeCatalogUrl === 'string'
        ? partial.themeCatalogUrl.trim()
        : current.themeCatalogUrl,
    aiProvider:
      partial.aiProvider === 'google' ||
      partial.aiProvider === 'openai' ||
      partial.aiProvider === 'anthropic'
        ? partial.aiProvider
        : current.aiProvider,
    aiModels: {
      google:
        typeof partial.aiModels?.google === 'string' && partial.aiModels.google.trim()
          ? partial.aiModels.google.trim()
          : normalizeGoogleModel(current.aiModels.google),
      openai:
        typeof partial.aiModels?.openai === 'string' && partial.aiModels.openai.trim()
          ? partial.aiModels.openai.trim()
          : current.aiModels.openai,
      anthropic:
        typeof partial.aiModels?.anthropic === 'string' && partial.aiModels.anthropic.trim()
          ? partial.aiModels.anthropic.trim()
          : current.aiModels.anthropic,
    },
    aiIncludeArtworkVision:
      typeof partial.aiIncludeArtworkVision === 'boolean'
        ? partial.aiIncludeArtworkVision
        : current.aiIncludeArtworkVision,
    aiShowLyricsOverlay:
      typeof partial.aiShowLyricsOverlay === 'boolean'
        ? partial.aiShowLyricsOverlay
        : current.aiShowLyricsOverlay,
  };
  cachedSettings = next;
  const file = path.join(getDataDir(), 'settings.json');
  void fs.promises.writeFile(file, JSON.stringify(next, null, 2), 'utf-8').catch(() => {
    // Ignore transient disk write errors
  });
  return { ...next };
}

export function saveTokens(tokens: StoredTokens): void {
  cachedTokens = { ...tokens };
  const file = path.join(getDataDir(), 'spotify-tokens.bin');
  const payload = JSON.stringify(tokens);
  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(payload);
    fs.writeFileSync(file, encrypted);
  } else {
    // Fallback only if OS keyring/DPAPI is unavailable
    fs.writeFileSync(file, Buffer.from(payload, 'utf-8'));
  }
}

export function loadTokens(): StoredTokens | null {
  if (cachedTokens !== undefined) {
    return cachedTokens ? { ...cachedTokens } : null;
  }
  try {
    const file = path.join(getDataDir(), 'spotify-tokens.bin');
    if (!fs.existsSync(file)) {
      cachedTokens = null;
      return null;
    }
    const raw = fs.readFileSync(file);
    let jsonStr: string;
    if (safeStorage.isEncryptionAvailable()) {
      jsonStr = safeStorage.decryptString(raw);
    } else {
      jsonStr = raw.toString('utf-8');
    }
    cachedTokens = JSON.parse(jsonStr) as StoredTokens;
    return { ...cachedTokens };
  } catch {
    cachedTokens = null;
    return null;
  }
}

export function clearTokens(): void {
  cachedTokens = null;
  const file = path.join(getDataDir(), 'spotify-tokens.bin');
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
}
