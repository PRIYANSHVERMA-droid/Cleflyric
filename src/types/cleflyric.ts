export type CoreVisualizerMode =
  | 'ambient'
  | 'party'
  | 'lyrics'
  | 'universe'
  | 'star'
  | 'kinetic-flow'
  | 'ai-genesis';

export type KnownVisualizerMode =
  | CoreVisualizerMode
  | 'particle-dissolve'
  | 'lyric-cinema'
  | 'watercolor'
  | 'scrapbook'
  | 'glyph-motion'
  | 'neon-cards'
  | 'desktop-editorial'
  | 'studio-ui'
  | 'code-ide'
  | 'orbit-kinetic'
  | 'dj'
  | 'constellation-wave'
  | 'plasma-wave'
  | 'doom'
  | 'lyric-cover'
  | 'hogwarts'
  | 'sakura'
  | 'periodic-table'
  | 'nucleosynthesis'
  | 'spatial-type';

export type VisualizerMode = KnownVisualizerMode | (string & {});

export type ThemeRenderKind = 'core-scene' | 'r3f-scene' | 'stage';

export interface ThemeCatalogEntry {
  id: string;
  version: string;
  minAppVersion: string;
  label: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  description: string;
  tags: string[];
  tintClass: string;
  iconName: string;
  supportsLyricsOverlay: boolean;
  supportsAudioReactivity: boolean;
  performanceCost: 'low' | 'medium' | 'high';
  renderKind: ThemeRenderKind;
  isLightTheme?: boolean;
  isInteractive?: boolean;
  usesGlyphViewport?: boolean;
  customCamera?: boolean;
  hasLyricsOverlayComponent?: boolean;
  sizeBytes: number;
  sha256: string;
  downloadUrl: string;
  entry?: string;
  css?: string | null;
  assets?: string[];
  inDevelopment?: boolean;
}

export interface ThemeCatalog {
  schemaVersion: 1;
  generatedAt: string;
  baseUrl?: string;
  themes: ThemeCatalogEntry[];
}

export interface InstalledThemeRecord extends ThemeCatalogEntry {
  installedAt: string;
  installedSizeBytes: number;
  sourceUrl?: string;
}

export interface ThemeDownloadProgress {
  themeId: string;
  status: 'downloading' | 'verifying' | 'extracting' | 'installed' | 'error';
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  error?: string;
}

export interface ThemeCatalogResponse {
  ok: boolean;
  source: 'remote' | 'local' | 'empty';
  catalogUrl: string | null;
  themes: ThemeCatalogEntry[];
  error?: string;
}

export type HogwartsHouseId = 'gryffindor' | 'slytherin' | 'ravenclaw' | 'hufflepuff';
export type HogwartsHouseOverride = 'auto' | HogwartsHouseId;
export type SakuraTimeMode = 'day' | 'night';
export type SakuraTimeOverride = 'auto' | SakuraTimeMode;
export type SakuraViewMode = 'wide' | 'island';
export type ElementsSubMode = 'quantum-reactor' | 'constellation-bond';

export type MusicProvider = 'spotify' | 'ytmusic';

export type ScreenRoute =
  | 'welcome'
  | 'connect'
  | 'now-playing'
  | 'visualizers'
  | 'lyrics'
  | 'playlists'
  | 'recently-played'
  | 'settings';

export interface SpotifyPlaylistSummary {
  id: string;
  name: string;
  description: string;
  uri: string;
  imageUrl: string;
  totalTracks: number;
  ownerName: string;
}

export interface CleflyricPlaylist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  isCustom?: boolean;
  spotifyUri?: string;
  imageUrl?: string;
  ownerName?: string;
  totalTracks?: number;
}

export type ThemePreset =
  | 'auto'
  | 'dynamic'
  | 'red-black'
  | 'party-prism'
  | 'crimson-noir'
  | 'watercolor-classic'
  | 'midnight-violet'
  | 'deep-obsidian'
  | 'aurora-blue';

export type StarFormationOverride = 'auto' | 'cascade' | 'orbit' | 'ascent' | 'spiral';

export interface VisualizerPreset {
  id: string;
  name: string;
  mode: VisualizerMode;
  starFormation: StarFormationOverride;
  particleDensity: number;
  colorLock: boolean;
  themePreset: ThemePreset;
  animationIntensity: number;
  hogwartsHouse?: HogwartsHouseOverride;
  sakuraTime?: SakuraTimeOverride;
}

export type PerformanceMode = 'high' | 'balanced' | 'low';

export type AmbientLineStyle = 'mist' | 'led' | 'hybrid';
export type AmbientLineVisibility = 'fullscreen' | 'always' | 'off';
export type AmbientLineColorMode = 'song' | 'theme' | 'white';

export interface ArtworkPalette {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  glow: string;
}

export interface TrackMetadata {
  id: string;
  uri: string;
  title: string;
  artist: string;
  artists: string[];
  album: string;
  albumArtUrl: string;
  durationMs: number;
  explicit: boolean;
  popularity?: number;
  releaseDate?: string;
  externalUrl?: string;
  /** Optional tempo/energy hint used only for mock/demo or licensed metadata */
  visualEnergyHint?: number;
}

export interface PlaybackDevice {
  id: string | null;
  name: string;
  type: string;
  isActive: boolean;
  volumePercent: number | null;
}

export interface PlaybackState {
  isPlaying: boolean;
  progressMs: number;
  timestamp: number;
  track: TrackMetadata | null;
  device: PlaybackDevice | null;
  hasActiveDevice: boolean;
  isDemoMode: boolean;
  shuffleState?: boolean;
  repeatState?: 'off' | 'track' | 'context';
  error?: string | null;
}

export interface RecentlyPlayedItem {
  id: string;
  playedAt: string;
  track: TrackMetadata;
}

export interface SpotifyUserProfile {
  id: string;
  displayName: string;
  email?: string;
  product?: string;
  avatarUrl?: string;
}

export interface SpotifyConnectionStatus {
  connected: boolean;
  hasClientId: boolean;
  clientIdSource: 'env' | 'settings' | 'none';
  user: SpotifyUserProfile | null;
  expiresAt: number | null;
  error: string | null;
}

export interface YtMusicConnectionStatus {
  connected: boolean;
  isOpen: boolean;
  signedIn: boolean;
  accountName: string | null;
  avatarUrl: string | null;
  error: string | null;
}

export interface LyricLine {
  timeMs: number | null;
  text: string;
  wordTimings?: { startsMs: number[]; endMs?: number };
}

export interface LyricsResult {
  trackId: string;
  title: string;
  artist: string;
  source: 'licensed-api' | 'mock-demo' | 'unavailable';
  providerName: string;
  isSynced: boolean;
  lines: LyricLine[];
  notice?: string;
}

export type AiProviderId = 'google' | 'openai' | 'anthropic';

export interface AiProviderModels {
  google: string;
  openai: string;
  anthropic: string;
}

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
  bloomStrength: number; // 0.45..1.65
  cameraSpeed: number; // 0.3..1.4
  particleDensity: number; // 0.4..1.4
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
  palette?: ArtworkPalette;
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

export interface CleflyricSettings {
  themePreset: ThemePreset;
  defaultVisualizer: VisualizerMode;
  animationIntensity: number; // 0.25 to 1.5
  performanceMode: PerformanceMode;
  reducedMotion: boolean;
  autoHideHudInFullscreen: boolean;
  hideControlsInFullscreen: boolean;
  spanAllMonitors: boolean;
  metadataReactivity: 'dynamic' | 'calm';
  spotifyClientId: string;
  autoManageSpotify: boolean;
  lyricsProviderUrl: string;
  enableLicensedLyrics: boolean;
  ambientLineVisibility: AmbientLineVisibility;
  ambientLineStyle: AmbientLineStyle;
  ambientLineThickness: number; // 1 to 24 px
  ambientLineIntensity: number; // 0.25 to 1.5
  ambientLineGlow: number; // 0 to 1.5
  ambientLineFlow: boolean;
  ambientLineColorMode: AmbientLineColorMode;
  ambientLineFlowSpeed: number; // 0.2 to 2.5
  ambientLineBeatSync: boolean;
  showStartupAnimation: boolean;
  onboardingCompleted?: boolean;
  themeCatalogUrl: string;
  aiProvider: AiProviderId;
  aiModels: AiProviderModels;
  aiIncludeArtworkVision: boolean;
  aiShowLyricsOverlay: boolean;
}

export interface WindowStateInfo {
  isMaximized: boolean;
  isFullScreen: boolean;
  isSpanningMonitors?: boolean;
  displayCount?: number;
  primaryDisplayInset?: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
  platform: 'darwin' | 'win32' | 'linux' | string;
  appVersion: string;
}

export interface DjTrackCandidate {
  id: string;
  title: string;
  artist: string;
  album: string;
  albumArtUrl: string;
  durationMs: number;
  previewUrl: string;
  source: 'itunes' | 'deezer';
}

export interface UpdateCheckResult {
  available: boolean;
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  publishedAt?: string;
  message: string;
  error?: string;
}

export interface CleflyricElectronAPI {
  window: {
    minimize: () => Promise<void>;
    maximizeToggle: () => Promise<void>;
    close: () => Promise<void>;
    setFullScreen: (flag: boolean) => Promise<boolean>;
    getState: () => Promise<WindowStateInfo>;
    onStateChange: (callback: (state: WindowStateInfo) => void) => () => void;
    onShortcutAction: (callback: (action: string) => void) => () => void;
  };
  spotify: {
    getStatus: () => Promise<SpotifyConnectionStatus>;
    connect: (customClientId?: string) => Promise<SpotifyConnectionStatus>;
    disconnect: () => Promise<SpotifyConnectionStatus>;
    getCurrentPlayback: () => Promise<PlaybackState>;
    getRecentlyPlayed: (limit?: number) => Promise<RecentlyPlayedItem[]>;
    getPlaylists: (limit?: number) => Promise<SpotifyPlaylistSummary[]>;
    getPlaylistTracks: (playlistId: string, limit?: number) => Promise<TrackMetadata[]>;
    controlPlayback: (
      action: 'play' | 'pause' | 'next' | 'previous' | 'seek' | 'volume' | 'shuffle' | 'repeat',
      value?: number,
      uri?: string
    ) => Promise<{ ok: boolean; error?: string }>;
  };
  ytmusic: {
    getStatus: () => Promise<YtMusicConnectionStatus>;
    connect: () => Promise<YtMusicConnectionStatus>;
    openPlayer: () => Promise<YtMusicConnectionStatus>;
    hidePlayer: () => Promise<YtMusicConnectionStatus>;
    disconnect: () => Promise<YtMusicConnectionStatus>;
    getCurrentPlayback: () => Promise<PlaybackState>;
    getRecentlyPlayed: (limit?: number) => Promise<RecentlyPlayedItem[]>;
    getPlaylists: (limit?: number) => Promise<SpotifyPlaylistSummary[]>;
    getPlaylistTracks: (playlistId: string, limit?: number) => Promise<TrackMetadata[]>;
    controlPlayback: (
      action: 'play' | 'pause' | 'next' | 'previous' | 'seek' | 'volume' | 'shuffle' | 'repeat',
      value?: number,
      uri?: string
    ) => Promise<{ ok: boolean; error?: string }>;
  };
  lyrics: {
    fetchForTrack: (params: {
      trackId: string;
      title: string;
      artist: string;
      album?: string;
      durationMs: number;
      isDemo?: boolean;
    }) => Promise<LyricsResult>;
  };
  settings: {
    get: () => Promise<CleflyricSettings>;
    update: (partial: Partial<CleflyricSettings>) => Promise<CleflyricSettings>;
  };
  dj: {
    searchTracks: (query: string) => Promise<DjTrackCandidate[]>;
    resolveTrackAudio: (title: string, artist: string) => Promise<DjTrackCandidate | null>;
    fetchAudioBytes: (
      url: string
    ) => Promise<{ ok: boolean; bytes?: Uint8Array; mimeType?: string; error?: string }>;
  };
  themes: {
    fetchCatalog: () => Promise<ThemeCatalogResponse>;
    listInstalled: () => Promise<InstalledThemeRecord[]>;
    install: (
      themeId: string
    ) => Promise<{ ok: boolean; installed?: InstalledThemeRecord; error?: string }>;
    uninstall: (themeId: string) => Promise<{ ok: boolean; error?: string }>;
    openThemesFolder: () => Promise<void>;
    onProgress: (callback: (progress: ThemeDownloadProgress) => void) => () => void;
  };
  ai: {
    getKeyStatus: () => Promise<AiKeyStatusMap>;
    setApiKey: (
      provider: AiProviderId,
      apiKey: string
    ) => Promise<{ ok: boolean; status: AiKeyStatusMap; error?: string }>;
    clearApiKey: (
      provider: AiProviderId
    ) => Promise<{ ok: boolean; status: AiKeyStatusMap }>;
    testConnection: (
      provider: AiProviderId,
      model?: string
    ) => Promise<{ ok: boolean; message: string; latencyMs?: number }>;
    getCachedVisualizer: (trackId: string) => Promise<AiSongVisualizerBundle | null>;
    generateVisualizer: (
      params: AiGenerateVisualizerParams
    ) => Promise<AiGenerateVisualizerResult>;
    generateSceneImage: (params: {
      trackId: string;
      actId: string;
      prompt: string;
      forceRegenerate?: boolean;
    }) => Promise<{
      ok: boolean;
      dataUrl?: string;
      fromCache?: boolean;
      model?: string;
      error?: string;
      errorCode?: 'no-key' | 'rate-limit' | 'auth' | 'network' | 'unknown';
    }>;
    generateShader: (params: {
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
    }) => Promise<{
      ok: boolean;
      fragmentShader?: string;
      fromCache?: boolean;
      model?: string;
      error?: string;
      errorCode?: 'no-key' | 'rate-limit' | 'auth' | 'network' | 'invalid-output' | 'unknown';
    }>;
    listCachedVisualizers: () => Promise<AiCachedVisualizerSummary[]>;
    setVisualizerLocked: (
      trackId: string,
      locked: boolean
    ) => Promise<{ ok: boolean; locked?: boolean }>;
    deleteCachedVisualizer: (trackId: string) => Promise<{ ok: boolean }>;
    clearCache: (keepLocked?: boolean) => Promise<{ ok: boolean; removedCount: number }>;
  };
  system: {
    fetchImageDataUrl: (url: string) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
    openExternal: (url: string) => Promise<void>;
    checkForUpdates: () => Promise<UpdateCheckResult>;
  };
}
