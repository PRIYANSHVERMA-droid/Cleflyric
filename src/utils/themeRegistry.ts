import {
  AppWindow,
  Atom,
  BookOpen,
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
  },
  {
    id: 'particle-dissolve',
    label: 'Particle Dissolve',
    shortLabel: 'Dissolve',
    title: 'PARTICLE DISSOLVE',
    subtitle: 'Turbulent Stardust & Kinetic Typography',
    description:
      'Bold wide-tracked lyrics floating in a swirling cyan and violet particle field that dissolves on every line change.',
    tags: ['Kinetic Type', 'Particle Flow', 'Beat Sync'],
    tintClass: 'from-cyan-500/20 via-violet-800/15 to-transparent',
    iconName: 'Sparkles',
    icon: Sparkles,
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    isBuiltIn: true,
    renderKind: 'stage',
  },
  {
    id: 'lyric-cinema',
    label: 'Lyric Cinema',
    shortLabel: 'Cinema',
    title: 'LYRIC CINEMA',
    subtitle: '5-Act Story Card, Glass Shatter & Neon Finale',
    description:
      'A cinematic 5-act music film unique to every song: scrolling lyric wall with a frosted iMessage card, triangular glass shatter, procedural twilight worlds, fiery climax title, and a neon monochrome finale with a macro eye and reflected script outro.',
    tags: ['5-Act Film', 'Glass Shatter', 'Unique Per Song'],
    tintClass: 'from-rose-600/24 via-fuchsia-600/16 to-amber-500/10',
    iconName: 'Film',
    icon: Film,
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    isBuiltIn: true,
    renderKind: 'stage',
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
  };
}

export function getInstalledThemeDefinitions(
  installed: InstalledThemeRecord[]
): ThemeDefinition[] {
  const extras = installed
    .filter((entry) => !CORE_THEME_IDS.has(entry.id))
    .map((entry) => catalogEntryToThemeDefinition(entry, false));
  return [...CORE_THEME_REGISTRY, ...extras];
}

export function findThemeDefinition(
  id: string,
  installed: InstalledThemeRecord[] = [],
  catalog: ThemeCatalogEntry[] = []
): ThemeDefinition | undefined {
  const core = CORE_THEME_REGISTRY.find((t) => t.id === id);
  if (core) return core;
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
