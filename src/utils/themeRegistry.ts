import {
  AppWindow,
  Atom,
  BookOpen,
  CloudRain,
  CreditCard,
  Disc3,
  Droplets,
  Film,
  Flame,
  Flower2,
  Globe2,
  Image,
  Leaf,
  MicVocal,
  Newspaper,
  Orbit,
  Shield,
  Sparkles,
  Star,
  Terminal,
  Type,
  WandSparkles,
  Waves,
  Zap,
} from 'lucide-react';
import type {
  InstalledThemeRecord,
  ThemeCatalogEntry,
  ThemeRenderKind,
  VisualizerMode,
} from '@/types/cleflyric';

export const THEME_ICON_MAP: Record<string, typeof Sparkles> = {
  AppWindow,
  Atom,
  BookOpen,
  CloudRain,
  CreditCard,
  Disc3,
  Droplets,
  Film,
  Flame,
  Flower2,
  Globe2,
  Image,
  Leaf,
  MicVocal,
  Newspaper,
  Orbit,
  Shield,
  Sparkles,
  Star,
  Terminal,
  Type,
  WandSparkles,
  Waves,
  Zap,
};

export function resolveThemeIcon(iconName?: string): typeof Sparkles {
  if (!iconName) return Sparkles;
  return THEME_ICON_MAP[iconName] ?? Sparkles;
}

export interface ThemeDefinition {
  id: VisualizerMode;
  label: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  description: string;
  tags: string[];
  tintClass: string;
  iconName: string;
  icon: typeof Sparkles;
  supportsLyricsOverlay: boolean;
  supportsAudioReactivity: boolean;
  performanceCost: 'low' | 'medium' | 'high';
  isBuiltIn: boolean;
  renderKind: ThemeRenderKind;
  isLightTheme?: boolean;
  isInteractive?: boolean;
  usesGlyphViewport?: boolean;
  customCamera?: boolean;
  hasLyricsOverlayComponent?: boolean;
  version?: string;
  sizeBytes?: number;
  inDevelopment?: boolean;
}

export const CORE_THEME_REGISTRY: ThemeDefinition[] = [
  {
    id: 'ambient',
    label: 'Ambient',
    shortLabel: 'Ambient',
    title: 'AMBIENT',
    subtitle: 'Organic Aurora Mist & Silk Ribbons',
    description:
      'A calming, weightless atmosphere of flowing aurora curtains, translucent silk ribbons, and bioluminescent bokeh orbs.',
    tags: ['Aurora Shader', 'Silk Ribbons', 'Meditative'],
    tintClass: 'from-violet-600/18 via-indigo-900/10 to-transparent',
    iconName: 'Leaf',
    icon: Leaf,
    supportsLyricsOverlay: false,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    isBuiltIn: true,
    renderKind: 'core-scene',
    version: '1.0.0',
  },
  {
    id: 'party',
    label: 'Party',
    shortLabel: 'Party',
    title: 'PARTY',
    subtitle: 'Neon Particle Vortex & Dynamic Lighting',
    description:
      'High-energy geometric torus knots, orbiting neon point lights, and a luminous particle vortex built for vibrant motion.',
    tags: ['Neon Vortex', 'Dynamic Lights', 'High Energy'],
    tintClass: 'from-fuchsia-600/18 via-blue-700/10 to-transparent',
    iconName: 'Zap',
    icon: Zap,
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'high',
    isBuiltIn: true,
    renderKind: 'core-scene',
    customCamera: true,
    version: '1.0.0',
  },
  {
    id: 'lyrics',
    label: 'Lyrics',
    shortLabel: 'Lyrics',
    title: 'LYRICS',
    subtitle: 'Cinematic Typography & Nebula Backdrop',
    description:
      'Large, centered expressive typography set against a slow-moving GLSL nebula ribbon with synced highlighting.',
    tags: ['Editorial Type', 'Nebula Shader', 'Focused'],
    tintClass: 'from-sky-500/16 via-indigo-900/10 to-transparent',
    iconName: 'MicVocal',
    icon: MicVocal,
    supportsLyricsOverlay: false,
    supportsAudioReactivity: true,
    performanceCost: 'low',
    isBuiltIn: true,
    renderKind: 'core-scene',
    version: '1.0.0',
  },
  {
    id: 'star',
    label: 'Star',
    shortLabel: 'Star',
    title: 'STAR',
    subtitle: 'Spiral Galaxy, Shooting Stars & Constellations',
    description:
      'A deep-space spiral galaxy where shooting stars fall on song beats and constellation lyrics adapt to each track.',
    tags: ['Galaxy', 'Shooting Stars', 'Constellations'],
    tintClass: 'from-rose-500/16 via-indigo-900/10 to-transparent',
    iconName: 'Star',
    icon: Star,
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    isBuiltIn: true,
    renderKind: 'core-scene',
    version: '1.0.0',
  },
  {
    id: 'universe',
    label: '3D Universe',
    shortLabel: '3D',
    title: '3D UNIVERSE',
    subtitle: 'Iridescent Ribbons & Glowing Atmosphere',
    description:
      'An atmospheric 3D space featuring sweeping iridescent light ribbons, an eclipsed planet orb, and luminous motes.',
    tags: ['Iridescent GLSL', '3D Ribbons', 'Cinematic Camera'],
    tintClass: 'from-cyan-500/16 via-violet-800/10 to-transparent',
    iconName: 'Globe2',
    icon: Globe2,
    supportsLyricsOverlay: false,
    supportsAudioReactivity: true,
    performanceCost: 'high',
    isBuiltIn: true,
    renderKind: 'core-scene',
    isInteractive: true,
    version: '1.0.0',
  },
  {
    id: 'plasma-wave',
    label: 'Waves',
    shortLabel: 'Waves',
    title: 'SECTION WAVES',
    subtitle: 'Beat-Synced Particle Seas & Cinematic Camera',
    description:
      'A field of luminous particles bends into rolling waves as the arrangement builds, settles, and surges through the song.',
    tags: ['Particle Waves', 'Beat Synced', 'Cinematic'],
    tintClass: 'from-cyan-500/18 via-violet-700/12 to-transparent',
    iconName: 'Waves',
    icon: Waves,
    supportsLyricsOverlay: false,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    isBuiltIn: true,
    renderKind: 'stage',
    customCamera: true,
    version: '1.0.0',
  },
  {
    id: 'kinetic-flow',
    label: 'Kinetic Flow',
    shortLabel: 'Kinetic',
    title: 'KINETIC FLOW',
    subtitle: 'Crystal Flowing Glass, HD Album Art & 3D Z-Tunnel',
    description:
      'Crystal-clear HD album artwork behind sweeping WebGL optical glass waves, paired with critically-damped 3D Z-tunnel lyrics, monochrome glyphs, in-between emojis, and beat-flowing edge light.',
    tags: ['Flowing Glass', 'HD Cover', '3D Z-Tunnel'],
    tintClass: 'from-rose-500/20 via-amber-500/12 to-transparent',
    iconName: 'Flame',
    icon: Flame,
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    isBuiltIn: true,
    renderKind: 'stage',
    version: '1.1.0',
  },
  {
    id: 'ai-genesis',
    label: 'Genesis AI',
    shortLabel: 'AI',
    title: 'GENESIS AI',
    subtitle: 'Bespoke AI-Generated Motion Graphics For Every Song',
    description:
      'Brings your own free Google AI Studio, OpenAI, or Anthropic API key to craft unique, audio-reactive motion graphics, GPU shaders, and kinetic lyric direction for every single track — cached locally forever.',
    tags: ['Per-Song AI', 'Motion Graphics', 'BYOK Free Tier'],
    tintClass: 'from-violet-600/24 via-fuchsia-500/14 to-cyan-500/10',
    iconName: 'WandSparkles',
    icon: WandSparkles,
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    isBuiltIn: true,
    renderKind: 'stage',
    isInteractive: true,
    version: '1.0.0',
  },
];

export const CORE_THEME_IDS: ReadonlySet<string> = new Set(
  CORE_THEME_REGISTRY.map((t) => t.id)
);

export function isCoreTheme(id: string): boolean {
  return CORE_THEME_IDS.has(id);
}

export function catalogEntryToThemeDefinition(
  entry: ThemeCatalogEntry,
  isBuiltIn = false
): ThemeDefinition {
  return {
    id: entry.id,
    label: entry.label,
    shortLabel: entry.shortLabel,
    title: entry.title,
    subtitle: entry.subtitle,
    description: entry.description,
    tags: entry.tags,
    tintClass: entry.tintClass,
    iconName: entry.iconName,
    icon: resolveThemeIcon(entry.iconName),
    supportsLyricsOverlay: entry.supportsLyricsOverlay,
    supportsAudioReactivity: entry.supportsAudioReactivity,
    performanceCost: entry.performanceCost,
    isBuiltIn,
    renderKind: entry.renderKind,
    isLightTheme: entry.isLightTheme,
    isInteractive: entry.isInteractive,
    usesGlyphViewport: entry.usesGlyphViewport,
    customCamera: entry.customCamera,
    hasLyricsOverlayComponent: entry.hasLyricsOverlayComponent,
    version: entry.version,
    sizeBytes: entry.sizeBytes,
    inDevelopment: entry.inDevelopment,
  };
}

export function getBundledCoreThemeVersion(id: string): string | undefined {
  return CORE_THEME_REGISTRY.find((t) => t.id === id)?.version;
}

export function getEffectiveCoreThemeOverride(
  id: string,
  installed: InstalledThemeRecord[]
): InstalledThemeRecord | undefined {
  if (!CORE_THEME_IDS.has(id)) return undefined;
  const override = installed.find((t) => t.id === id);
  if (!override) return undefined;
  const bundledVersion = getBundledCoreThemeVersion(id) ?? '1.0.0';
  return compareSemver(override.version, bundledVersion) > 0 ? override : undefined;
}

function mergeCoreThemeOverride(
  core: ThemeDefinition,
  override: InstalledThemeRecord
): ThemeDefinition {
  return {
    ...core,
    label: override.label,
    shortLabel: override.shortLabel,
    title: override.title,
    subtitle: override.subtitle,
    description: override.description,
    tags: override.tags,
    tintClass: override.tintClass,
    iconName: override.iconName,
    icon: resolveThemeIcon(override.iconName),
    supportsLyricsOverlay: override.supportsLyricsOverlay,
    supportsAudioReactivity: override.supportsAudioReactivity,
    performanceCost: override.performanceCost,
    isBuiltIn: true,
    renderKind: core.renderKind,
    isLightTheme: override.isLightTheme,
    isInteractive: override.isInteractive,
    usesGlyphViewport: override.usesGlyphViewport,
    customCamera: override.customCamera,
    hasLyricsOverlayComponent: override.hasLyricsOverlayComponent,
    version: override.version,
    sizeBytes: override.sizeBytes,
    inDevelopment: override.inDevelopment,
  };
}

export function getInstalledThemeDefinitions(
  installed: InstalledThemeRecord[]
): ThemeDefinition[] {
  const cores = CORE_THEME_REGISTRY.map((core) => {
    const override = getEffectiveCoreThemeOverride(core.id, installed);
    return override ? mergeCoreThemeOverride(core, override) : core;
  });
  const extras = installed
    .filter((entry) => !CORE_THEME_IDS.has(entry.id))
    .map((entry) => catalogEntryToThemeDefinition(entry, false));
  return [...cores, ...extras];
}

export function findThemeDefinition(
  id: string,
  installed: InstalledThemeRecord[] = [],
  catalog: ThemeCatalogEntry[] = []
): ThemeDefinition | undefined {
  const core = CORE_THEME_REGISTRY.find((t) => t.id === id);
  if (core) {
    const override = getEffectiveCoreThemeOverride(id, installed);
    return override ? mergeCoreThemeOverride(core, override) : core;
  }
  const inst = installed.find((t) => t.id === id);
  if (inst) return catalogEntryToThemeDefinition(inst, false);
  const cat = catalog.find((t) => t.id === id);
  if (cat) return catalogEntryToThemeDefinition(cat, false);
  return undefined;
}

export function formatThemeBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export const THEME_REGISTRY: ThemeDefinition[] = CORE_THEME_REGISTRY;

export const THEME_BY_ID: Record<string, ThemeDefinition> = Object.fromEntries(
  CORE_THEME_REGISTRY.map((t) => [t.id, t])
);
