import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import react from '@vitejs/plugin-react';
import { build as viteBuild } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'theme-packs');
const PUBLIC_DIR = path.join(ROOT, 'public');

const THEME_VERSION = '1.0.0';
const MIN_APP_VERSION = '1.0.0';

const SHARED_PACKAGES = new Set([
  'react',
  'react/jsx-runtime',
  'react-dom',
  'framer-motion',
  'three',
  '@react-three/fiber',
  '@react-three/postprocessing',
]);

const APP_SINGLETONS = new Map([
  ['@/store/useCleflyricStore', path.join(ROOT, 'src/store/useCleflyricStore.ts')],
  ['@/services/electronBridge', path.join(ROOT, 'src/services/electronBridge.ts')],
  ['@/hooks/useSyncedLyricIndex', path.join(ROOT, 'src/hooks/useSyncedLyricIndex.ts')],
  ['@/hooks/useLyricsQuery', path.join(ROOT, 'src/hooks/useLyricsQuery.ts')],
  ['@/hooks/useStageSettings', path.join(ROOT, 'src/hooks/useStageSettings.ts')],
  ['@/utils/audioAnalyser', path.join(ROOT, 'src/utils/audioAnalyser.ts')],
  ['@/utils/playbackClock', path.join(ROOT, 'src/utils/playbackClock.ts')],
  ['@/utils/lyricTimeline', path.join(ROOT, 'src/utils/lyricTimeline.ts')],
  ['@/utils/starBeat', path.join(ROOT, 'src/utils/starBeat.ts')],
  ['@/utils/djAudioEngine', path.join(ROOT, 'src/utils/djAudioEngine.ts')],
  ['@/features/lyrics/glyphViewport', path.join(ROOT, 'src/features/lyrics/glyphViewport.ts')],
  ['@/components/liquid-glass/glass-toast', path.join(ROOT, 'src/components/liquid-glass/glass-toast.tsx')],
  ['@/utils/themeAssets', path.join(ROOT, 'src/utils/themeAssets.ts')],
]);

const APP_SINGLETON_BY_PATH = new Map(
  Array.from(APP_SINGLETONS.entries()).map(([key, absPath]) => [path.resolve(absPath).toLowerCase(), key])
);

const ALL_RUNTIME_KEYS = new Set([...SHARED_PACKAGES, ...APP_SINGLETONS.keys()]);

/**
 * Core Built-in Theme Pack Definitions (6 themes).
 * Built alongside downloadable packs so built-in themes can receive theme-only OTA updates
 * without requiring a full app update.
 */
const CORE_THEME_PACKS = [
  {
    id: 'ambient',
    version: '1.0.0',
    label: 'Ambient',
    shortLabel: 'Ambient',
    title: 'AMBIENT',
    subtitle: 'Organic Aurora Mist & Silk Ribbons',
    description:
      'A calming, weightless atmosphere of flowing aurora curtains, translucent silk ribbons, and bioluminescent bokeh orbs.',
    tags: ['Aurora Shader', 'Silk Ribbons', 'Meditative'],
    tintClass: 'from-violet-600/18 via-indigo-900/10 to-transparent',
    iconName: 'Leaf',
    supportsLyricsOverlay: false,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'core-scene',
    sourceFile: 'src/features/visualizers/scenes/AmbientScene.tsx',
    exportName: 'default',
  },
  {
    id: 'party',
    version: '1.0.0',
    label: 'Party',
    shortLabel: 'Party',
    title: 'PARTY',
    subtitle: 'Neon Particle Vortex & Dynamic Lighting',
    description:
      'High-energy geometric torus knots, orbiting neon point lights, and a luminous particle vortex built for vibrant motion.',
    tags: ['Neon Vortex', 'Dynamic Lights', 'High Energy'],
    tintClass: 'from-fuchsia-600/18 via-blue-700/10 to-transparent',
    iconName: 'Zap',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'high',
    renderKind: 'core-scene',
    customCamera: true,
    hasLyricsOverlayComponent: true,
    sourceFile: 'src/features/visualizers/scenes/PartyScene.tsx',
    exportName: 'default',
    lyricsOverlayFile: 'src/features/lyrics/PartyLyricsStage.tsx',
    lyricsOverlayExport: 'PartyLyricsStage',
  },
  {
    id: 'lyrics',
    version: '1.0.0',
    label: 'Lyrics',
    shortLabel: 'Lyrics',
    title: 'LYRICS',
    subtitle: 'Cinematic Typography & Nebula Backdrop',
    description:
      'Large, centered expressive typography set against a slow-moving GLSL nebula ribbon with synced highlighting.',
    tags: ['Editorial Type', 'Nebula Shader', 'Focused'],
    tintClass: 'from-sky-500/16 via-indigo-900/10 to-transparent',
    iconName: 'MicVocal',
    supportsLyricsOverlay: false,
    supportsAudioReactivity: true,
    performanceCost: 'low',
    renderKind: 'core-scene',
    sourceFile: 'src/features/visualizers/scenes/LyricsBackdropScene.tsx',
    exportName: 'default',
  },
  {
    id: 'star',
    version: '1.0.0',
    label: 'Star',
    shortLabel: 'Star',
    title: 'STAR',
    subtitle: 'Spiral Galaxy, Shooting Stars & Constellations',
    description:
      'A deep-space spiral galaxy where shooting stars fall on song beats and constellation lyrics adapt to each track.',
    tags: ['Galaxy', 'Shooting Stars', 'Constellations'],
    tintClass: 'from-rose-500/16 via-indigo-900/10 to-transparent',
    iconName: 'Star',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'core-scene',
    hasLyricsOverlayComponent: true,
    sourceFile: 'src/features/visualizers/scenes/StarScene.tsx',
    exportName: 'default',
    lyricsOverlayFile: 'src/features/lyrics/StarLyricsStage.tsx',
    lyricsOverlayExport: 'StarLyricsStage',
  },
  {
    id: 'universe',
    version: '1.0.0',
    label: '3D Universe',
    shortLabel: '3D',
    title: '3D UNIVERSE',
    subtitle: 'Iridescent Ribbons & Glowing Atmosphere',
    description:
      'An atmospheric 3D space featuring sweeping iridescent light ribbons, an eclipsed planet orb, and luminous motes.',
    tags: ['Iridescent GLSL', '3D Ribbons', 'Cinematic Camera'],
    tintClass: 'from-cyan-500/16 via-violet-800/10 to-transparent',
    iconName: 'Globe2',
    supportsLyricsOverlay: false,
    supportsAudioReactivity: true,
    performanceCost: 'high',
    renderKind: 'core-scene',
    isInteractive: true,
    sourceFile: 'src/features/visualizers/scenes/UniverseScene.tsx',
    exportName: 'default',
  },
  {
    id: 'kinetic-flow',
    version: '1.1.0',
    label: 'Kinetic Flow',
    shortLabel: 'Kinetic',
    title: 'KINETIC FLOW',
    subtitle: 'Crystal Flowing Glass, HD Album Art & 3D Z-Tunnel',
    description:
      'Crystal-clear HD album artwork behind sweeping WebGL optical glass waves, paired with critically-damped 3D Z-tunnel lyrics, monochrome glyphs, in-between emojis, and beat-flowing edge light.',
    tags: ['Flowing Glass', 'HD Cover', '3D Z-Tunnel'],
    tintClass: 'from-rose-500/20 via-amber-500/12 to-transparent',
    iconName: 'Flame',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'stage',
    sourceFile: 'src/features/lyrics/KineticFlowStage.tsx',
    exportName: 'KineticFlowStage',
  },
];

/**
 * Downloadable Theme Pack Definitions (20 themes).
 */
const DOWNLOADABLE_THEMES = [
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
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'stage',
    sourceFile: 'src/features/lyrics/ParticleDissolveStage.tsx',
    exportName: 'ParticleDissolveStage',
  },
  {
    id: 'lyric-cinema',
    inDevelopment: true,
    label: 'Lyric Cinema',
    shortLabel: 'Cinema',
    title: 'LYRIC CINEMA',
    subtitle: '5-Act Story Card, Glass Shatter & Neon Finale',
    description:
      'A cinematic 5-act music film unique to every song: scrolling lyric wall with a frosted iMessage card, triangular glass shatter, procedural twilight worlds, fiery climax title, and a neon monochrome finale with a macro eye and reflected script outro.',
    tags: ['5-Act Film', 'Glass Shatter', 'Unique Per Song'],
    tintClass: 'from-rose-600/24 via-fuchsia-600/16 to-amber-500/10',
    iconName: 'Film',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'stage',
    sourceFile: 'src/features/lyrics/LyricCinemaStage.tsx',
    exportName: 'LyricCinemaStage',
  },
  {
    id: 'watercolor',
    label: 'Watercolor',
    shortLabel: 'Watercolor',
    title: 'WATERCOLOR SPLASH',
    subtitle: 'Painterly Pigment Blooms & Brush Script',
    description:
      'Organic violet, magenta, and teal watercolor washes blooming across textured paper with expressive script lyrics.',
    tags: ['Pigment Bloom', 'Brush Script', 'Artistic'],
    tintClass: 'from-fuchsia-500/20 via-sky-500/12 to-transparent',
    iconName: 'Droplets',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'low',
    renderKind: 'stage',
    isLightTheme: true,
    sourceFile: 'src/features/lyrics/WatercolorSplashStage.tsx',
    exportName: 'WatercolorSplashStage',
  },
  {
    id: 'scrapbook',
    label: 'Scrapbook',
    shortLabel: 'Scrapbook',
    title: 'VINTAGE SCRAPBOOK',
    subtitle: 'Journal Paper & Cut-Out Word Tiles',
    description:
      'Warm ruled journal pages, washi tape accents, and cut-out magazine word tiles that pop in with each synced lyric.',
    tags: ['Collage Type', 'Vintage Journal', 'Nostalgic'],
    tintClass: 'from-amber-500/20 via-rose-500/10 to-transparent',
    iconName: 'BookOpen',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'low',
    renderKind: 'stage',
    isLightTheme: true,
    sourceFile: 'src/features/lyrics/ScrapbookStage.tsx',
    exportName: 'ScrapbookStage',
  },
  {
    id: 'glyph-motion',
    label: 'Glyph Motion',
    shortLabel: 'Glyph',
    title: 'GLYPH MOTION',
    subtitle: 'Neon Lyrics & Solid Inline Glyphs',
    description:
      'Artwork-tinted words and silhouettes reveal together on OLED black, then sweep away on the next phrase.',
    tags: ['Kinetic Type', 'Inline Glyphs', 'Beat Sync'],
    tintClass: 'from-rose-500/20 via-red-900/10 to-transparent',
    iconName: 'Type',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'low',
    renderKind: 'stage',
    usesGlyphViewport: true,
    sourceFile: 'src/features/lyrics/GlyphMotionStage.tsx',
    exportName: 'default',
  },
  {
    id: 'neon-cards',
    inDevelopment: true,
    label: 'Neon Cards',
    shortLabel: 'Neon Cards',
    title: 'NEON CARDS',
    subtitle: 'OLED Perimeter Bezel & Dark iOS Lyric Cards',
    description:
      'Pitch-black OLED void framed by a beat-reactive neon bezel, cycling lyrics through glowing Apple Pay, iMessage, and reaction cards.',
    tags: ['OLED Neon', 'iOS Cards', 'Beat Bezel'],
    tintClass: 'from-violet-600/24 via-fuchsia-600/14 to-transparent',
    iconName: 'CreditCard',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'stage',
    sourceFile: 'src/features/lyrics/NeonCardsStage.tsx',
    exportName: 'NeonCardsStage',
  },
  {
    id: 'dj',
    label: 'DJ Mode',
    shortLabel: 'DJ',
    title: 'DJ MODE',
    subtitle: 'Dual Turntable Decks, Live Mixer & VU Meters',
    description:
      'Flagship club DJ console with spinning vinyl platters, interactive waveform scrubbing, 3-band EQ knobs, LED VU meters, crossfader, and live FX pads.',
    tags: ['Turntables', 'Live Mixer', 'FX Pads'],
    tintClass: 'from-fuchsia-600/24 via-cyan-500/16 to-transparent',
    iconName: 'Disc3',
    supportsLyricsOverlay: false,
    supportsAudioReactivity: true,
    performanceCost: 'high',
    renderKind: 'stage',
    isInteractive: true,
    sourceFile: 'src/features/visualizers/DJModeStage.tsx',
    exportName: 'DJModeStage',
  },
  {
    id: 'constellation-wave',
    label: 'Constellation Wave',
    shortLabel: 'Wave Atlas',
    title: 'CONSTELLATION WAVE',
    subtitle: 'Glassy Water Album Art & Lyric Star Chart',
    description:
      'Your live album cover ripples behind frosted wet glass while each sung word forms a glowing star-chart constellation beneath the gliding reticle.',
    tags: ['Glass Water', 'Album Cover', 'Star Chart'],
    tintClass: 'from-stone-300/24 via-slate-400/14 to-transparent',
    iconName: 'Waves',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'stage',
    usesGlyphViewport: true,
    sourceFile: 'src/features/visualizers/ConstellationWaveStage.tsx',
    exportName: 'default',
  },
  {
    id: 'plasma-wave',
    inDevelopment: true,
    label: 'Plasma Wave',
    shortLabel: 'Plasma',
    title: 'PLASMA WAVE',
    subtitle: 'Cyan-to-Magenta Audio Smoke Shader',
    description:
      'Real-time domain-warped GLSL plasma smoke wave with an incandescent cyan core blooming into royal violet and neon magenta edges on every beat.',
    tags: ['WebGL Shader', 'Smoke Wave', 'Audio Reactive'],
    tintClass: 'from-cyan-500/24 via-fuchsia-500/18 to-transparent',
    iconName: 'Waves',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'stage',
    sourceFile: 'src/features/visualizers/PlasmaWaveStage.tsx',
    exportName: 'PlasmaWaveStage',
  },
  {
    id: 'doom',
    inDevelopment: true,
    label: 'Doom',
    shortLabel: 'Doom',
    title: 'DOOM',
    subtitle: 'Armored Emerald Mist, Hex Lattice & Arcane Rings',
    description:
      'Latverian emerald-and-obsidian WebGL mist with a shimmering armored hex grid, counter-rotating arcane rings, rising lime-gold embers, and synced lyrics.',
    tags: ['Emerald Shader', 'Arcane Rings', 'Synced Lyrics'],
    tintClass: 'from-emerald-500/24 via-lime-500/14 to-transparent',
    iconName: 'Shield',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'stage',
    sourceFile: 'src/features/visualizers/DoomStage.tsx',
    exportName: 'DoomStage',
    publicAssets: [
      'images/doom-eye.png',
      'images/doom-hero.png',
      'images/doom-monolith.png',
      'images/doom-profile.png',
    ],
  },
  {
    id: 'lyric-cover',
    label: 'Lyric Cover',
    shortLabel: 'Lyric Art',
    title: 'LYRIC COVER',
    subtitle: 'Floating Album Cover Formed by Flying Lyrics',
    description:
      'A levitating album cover in deep space assembled live as lyrics fly in from every direction and lock into the artwork from 0% to 100%.',
    tags: ['360° Fly-In', 'Floating Cover', 'Lyric Mosaic'],
    tintClass: 'from-amber-500/20 via-fuchsia-600/16 to-cyan-500/12',
    iconName: 'Image',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'stage',
    sourceFile: 'src/features/visualizers/LyricCoverStage.tsx',
    exportName: 'LyricCoverStage',
  },
  {
    id: 'desktop-editorial',
    inDevelopment: true,
    label: 'Editorial OS',
    shortLabel: 'Editorial OS',
    title: 'EDITORIAL OS',
    subtitle: '3D Desktop Windows, Broadsheet & Route Maps',
    description:
      'Fast-cutting 3D camera gliding through calendar popups, browser lyrics, social notes, newsprint spreads, and live street maps.',
    tags: ['Desktop UI', 'Daily Drop', '3D Camera'],
    tintClass: 'from-sky-500/20 via-amber-500/12 to-transparent',
    iconName: 'Newspaper',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: false,
    performanceCost: 'high',
    renderKind: 'stage',
    isLightTheme: true,
    sourceFile: 'src/features/lyrics/EditorialOSStage.tsx',
    exportName: 'EditorialOSStage',
  },
  {
    id: 'studio-ui',
    inDevelopment: true,
    label: 'Studio UI',
    shortLabel: 'Studio UI',
    title: 'STUDIO UI',
    subtitle: 'Figma Selection, Freeform Canvas & Kinetic Montages',
    description:
      'High-contrast studio light and obsidian UI scenes featuring Figma bounding boxes, GPS navigation, camera viewfinders, and word drums.',
    tags: ['Figma Kinetic', 'Freeform', 'Apple UI'],
    tintClass: 'from-indigo-500/20 via-violet-500/15 to-transparent',
    iconName: 'AppWindow',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: false,
    performanceCost: 'low',
    renderKind: 'stage',
    isLightTheme: true,
    sourceFile: 'src/features/lyrics/StudioUIStage.tsx',
    exportName: 'StudioUIStage',
  },
  {
    id: 'code-ide',
    label: 'Code Terminal',
    shortLabel: 'Code Term',
    title: 'CODE TERMINAL',
    subtitle: 'Cyberpunk IDE, CRT Matrix Rain & Beat-Reactive Live Shell',
    description:
      'Fuses a 3D-tilted phosphor code editor with a live CRT terminal, falling song-lyric matrix rain, real-time audio oscilloscope, syntax autocomplete, and interactive crash alerts.',
    tags: ['Cyber IDE + Shell', 'CRT Matrix', 'Live Oscilloscope'],
    tintClass: 'from-emerald-500/22 via-violet-600/18 to-cyan-500/14',
    iconName: 'Terminal',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'stage',
    sourceFile: 'src/features/lyrics/CodeIDEStage.tsx',
    exportName: 'CodeIDEStage',
  },
  {
    id: 'orbit-kinetic',
    inDevelopment: true,
    label: 'Orbit Kinetic',
    shortLabel: 'Orbit',
    title: 'ORBIT KINETIC',
    subtitle: '3D Orbital Rings, Poster Type & Metro Track',
    description:
      'Full-bleed atmospheric artwork behind oversized condensed poster lyrics, rotating 3D elliptical word rings, and horizontal station tracks.',
    tags: ['Orbital Rings', 'Metro Track', 'Poster Type'],
    tintClass: 'from-red-600/22 via-rose-500/12 to-transparent',
    iconName: 'Orbit',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: false,
    performanceCost: 'medium',
    renderKind: 'stage',
    sourceFile: 'src/features/lyrics/OrbitKineticStage.tsx',
    exportName: 'OrbitKineticStage',
  },
  {
    id: 'hogwarts',
    inDevelopment: true,
    label: 'Hogwarts',
    shortLabel: 'Hogwarts',
    title: 'HOGWARTS',
    subtitle: '3D Hogwarts Castle, House Crests & Spellcraft',
    description:
      'A living 3D Hogwarts Castle with Hedwig, floating candles, and flowing spell energy — randomly sorting each song into Gryffindor, Slytherin, Ravenclaw, or Hufflepuff with authentic crests.',
    tags: ['3D Castle', '4 Houses', 'Spell Energy'],
    tintClass: 'from-amber-500/22 via-red-800/14 to-emerald-900/10',
    iconName: 'WandSparkles',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'high',
    renderKind: 'r3f-scene',
    customCamera: true,
    hasLyricsOverlayComponent: true,
    sourceFile: 'src/features/visualizers/scenes/HogwartsScene.tsx',
    exportName: 'default',
    lyricsOverlayFile: 'src/features/lyrics/HogwartsLyricsOverlay.tsx',
    lyricsOverlayExport: 'HogwartsLyricsOverlay',
    publicAssets: [
      'hogwarts/gryffindor.png',
      'hogwarts/hogwarts-crest.png',
      'hogwarts/hufflepuff.png',
      'hogwarts/ravenclaw.png',
      'hogwarts/slytherin.png',
    ],
  },
  {
    id: 'sakura',
    version: '7.1.0',
    label: 'Sakura',
    shortLabel: 'Sakura',
    title: 'SAKURA',
    subtitle: 'Audio-Reactive 3D Stillwater Scene, Planar-Reflection Lake & Falling Petals',
    description:
      'A cherry tree reflected in a mountain lake. Follow the beat through drifting petals, rainfall and lantern light, or choose a quiet view from ten camera angles.',
    tags: ['3D GLB Scene', 'Planar Water', 'Music Reactive'],
    tintClass: 'from-pink-400/24 via-sky-500/14 to-amber-300/10',
    iconName: 'Flower2',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'medium',
    renderKind: 'r3f-scene',
    customCamera: true,
    hasLyricsOverlayComponent: true,
    sourceFile: 'src/features/visualizers/scenes/SakuraScene.tsx',
    exportName: 'default',
    lyricsOverlayFile: 'src/features/lyrics/SakuraLyricsOverlay.tsx',
    lyricsOverlayExport: 'SakuraLyricsOverlay',
    publicAssets: [
      'sakura/glb/metadata.json',
      'sakura/glb/tree_wood_detail.glb',
      'sakura/glb/island_detail.glb',
      'sakura/glb/crown.bin',
      'sakura/glb/shore.bin',
      'sakura/glb/shore_petals.glb',
      'sakura/glb/architecture.glb',
      'sakura/glb/lantern.glb',
      'sakura/glb/water.glb',
      'sakura/glb/ridges.glb',
      'sakura/glb/cedars_lake.glb',
      'sakura/glb/cedars_lod1.glb',
      'sakura/glb/cedar_near_instances.bin',
      'sakura/glb/cedar_far_instances.bin',
      'sakura/glb/sedge.glb',
      'sakura/glb/sedge_instances.bin',
      'sakura/glb/blossom_spray.glb',
      'sakura/glb/blossom_atlas.webp',
      'sakura/glb/blossom_instances.bin',
    ],
  },
  {
    id: 'periodic-table',
    label: 'Periodic Table',
    shortLabel: 'Elements',
    title: 'ELEMENTAL',
    subtitle: 'Atomic Orbitals, Audio Spectrum Matrix & Element-Fused Lyrics',
    description:
      'A live 118-element audio-reactive matrix and 3D Bohr orbital visualizer where the playing lyric fuses with real periodic table tiles.',
    tags: ['Element Lyrics', '118-Tile Matrix', 'Bohr Orbitals'],
    tintClass: 'from-cyan-400/20 via-emerald-500/10 to-transparent',
    iconName: 'Atom',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'high',
    renderKind: 'stage',
    sourceFile: 'src/features/visualizers/PeriodicTableStage.tsx',
    exportName: 'PeriodicTableStage',
  },
  {
    id: 'nucleosynthesis',
    label: 'Nucleosynthesis',
    shortLabel: 'Nucleo',
    title: 'NUCLEOSYNTHESIS',
    subtitle: 'Stellar Forge, Real-Shell 3D Atoms & Conservation of Matter',
    description:
      'Deep inside a star where lyrics are forged from spiraling stardust, surrounded by real-shell 3D electron orbitals and space-bending shockwaves.',
    tags: ['Stellar Forge', '3D GPU Particles', 'Real Shells'],
    tintClass: 'from-amber-400/20 via-cyan-500/14 to-transparent',
    iconName: 'Sparkles',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'high',
    renderKind: 'stage',
    sourceFile: 'src/features/visualizers/NucleosynthesisStage.tsx',
    exportName: 'NucleosynthesisStage',
  },
  {
    id: 'spatial-type',
    version: '1.6.1',
    label: 'Spatial Type',
    shortLabel: 'Spatial',
    title: 'SPATIAL TYPE',
    subtitle: 'Frosted-Glass 2D Kinetic Artboard & Fluid Light Shader',
    description:
      'A cinema-grade infinite 2D lyric artboard with permanent layout anchoring, single-spring whip-glides, frosted-glass backlit word bloom, WebGL volumetric aura, and 6 song personalities.',
    tags: ['Spatial Camera', 'Kinetic Type', 'Song-Reactive'],
    tintClass: 'from-rose-500/20 via-amber-500/14 to-transparent',
    iconName: 'Type',
    supportsLyricsOverlay: true,
    supportsAudioReactivity: true,
    performanceCost: 'low',
    renderKind: 'stage',
    isInteractive: true,
    sourceFile: 'src/features/lyrics/SpatialTypeStage.tsx',
    exportName: 'SpatialTypeStage',
  },
];

// -------- CRC32 & Pure-Node PKZIP Writer --------

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZipBuffer(entries) {
  // entries: Array<{ name: string, data: Buffer }>
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf-8');
    const uncompressed = entry.data;
    const crc = crc32(uncompressed);
    const compressed = zlib.deflateRawSync(uncompressed, { level: 9 });
    const useStore = compressed.length >= uncompressed.length;
    const method = useStore ? 0 : 8;
    const payload = useStore ? uncompressed : compressed;

    // Local File Header (30 bytes + name)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10); // mod time
    lfh.writeUInt16LE(0, 12); // mod date
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(uncompressed.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // extra length

    localParts.push(lfh, nameBuf, payload);

    // Central Directory Header (46 bytes + name)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4); // version made by
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(0x0800, 8); // UTF-8 flag
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(uncompressed.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30); // extra length
    cdh.writeUInt16LE(0, 32); // comment length
    cdh.writeUInt16LE(0, 34); // disk start
    cdh.writeUInt16LE(0, 36); // internal attrs
    cdh.writeUInt32LE(0, 38); // external attrs
    cdh.writeUInt32LE(offset, 42);

    centralParts.push(cdh, nameBuf);
    offset += lfh.length + nameBuf.length + payload.length;
  }

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

// -------- Rollup Runtime Singleton Resolver & AST Import Rewriter --------

function resolveCandidateFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.jsx`,
    path.join(basePath, 'index.ts'),
    path.join(basePath, 'index.tsx'),
  ];
  for (const cand of candidates) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
      return path.resolve(cand).toLowerCase();
    }
  }
  return null;
}

function getImportedName(imported) {
  if (imported.type === 'Identifier') return imported.name;
  if (imported.type === 'Literal') return String(imported.value);
  throw new Error(`Unsupported import specifier node: ${imported.type}`);
}

function rewriteImportsToRuntime(code, parseFn, themeId) {
  const ast = parseFn(code);
  const replacements = [];
  let rtCounter = 0;

  for (const node of ast.body) {
    if (node.type === 'ImportDeclaration') {
      const source = node.source?.value;
      if (typeof source !== 'string' || !ALL_RUNTIME_KEYS.has(source)) {
        throw new Error(
          `[${themeId}] Unexpected external import remained after bundling: "${String(source)}"`
        );
      }

      if (!node.specifiers || node.specifiers.length === 0) {
        replacements.push({ start: node.start, end: node.end, text: '' });
        continue;
      }

      const rtVar = `__clrt${rtCounter++}`;
      const stmts = [`const ${rtVar}=globalThis.__CLEFLYRIC_RUNTIME__[${JSON.stringify(source)}];`];
      const namedProps = [];

      for (const spec of node.specifiers) {
        if (spec.type === 'ImportNamespaceSpecifier') {
          stmts.push(`const ${spec.local.name}=${rtVar};`);
        } else if (spec.type === 'ImportDefaultSpecifier') {
          stmts.push(
            `const ${spec.local.name}=(${rtVar}&&typeof ${rtVar}==="object"&&"default"in ${rtVar}?${rtVar}.default:${rtVar});`
          );
        } else if (spec.type === 'ImportSpecifier') {
          const importedName = getImportedName(spec.imported);
          const localName = spec.local.name;
          if (importedName === 'default') {
            stmts.push(
              `const ${localName}=(${rtVar}&&typeof ${rtVar}==="object"&&"default"in ${rtVar}?${rtVar}.default:${rtVar});`
            );
          } else {
            const keyLit = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(importedName)
              ? importedName
              : JSON.stringify(importedName);
            namedProps.push(
              keyLit === localName ? localName : `${keyLit}:${localName}`
            );
          }
        }
      }

      if (namedProps.length > 0) {
        stmts.push(`const{${namedProps.join(',')}}=${rtVar};`);
      }

      replacements.push({
        start: node.start,
        end: node.end,
        text: stmts.join(''),
      });
    } else if (
      (node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') &&
      node.source
    ) {
      throw new Error(
        `[${themeId}] Unexpected external re-export remained: "${String(node.source.value)}"`
      );
    }
  }

  // Apply replacements from end to start so character offsets stay exact
  replacements.sort((a, b) => b.start - a.start);
  let output = code;
  for (const r of replacements) {
    output = output.slice(0, r.start) + r.text + output.slice(r.end);
  }

  // Final sanity verification: zero ImportDeclaration nodes left
  const verifiedAst = parseFn(output);
  for (const node of verifiedAst.body) {
    if (node.type === 'ImportDeclaration') {
      throw new Error(
        `[${themeId}] Bare import survived AST rewrite: "${String(node.source?.value)}"`
      );
    }
  }

  return output;
}

function createThemeRuntimePlugin(theme) {
  return {
    name: `cleflyric-theme-runtime-${theme.id}`,
    enforce: 'pre',
    resolveId(source, importer) {
      if (SHARED_PACKAGES.has(source) || APP_SINGLETONS.has(source)) {
        return { id: source, external: true };
      }
      if (importer && (source.startsWith('./') || source.startsWith('../'))) {
        const cleanImporter = importer.split('?')[0];
        const candidate = resolveCandidateFile(path.resolve(path.dirname(cleanImporter), source));
        if (candidate && APP_SINGLETON_BY_PATH.has(candidate)) {
          return { id: APP_SINGLETON_BY_PATH.get(candidate), external: true };
        }
      }
      if (importer && source.startsWith('@/')) {
        const mapped = path.join(ROOT, 'src', source.slice(2));
        const candidate = resolveCandidateFile(mapped);
        if (candidate && APP_SINGLETON_BY_PATH.has(candidate)) {
          return { id: APP_SINGLETON_BY_PATH.get(candidate), external: true };
        }
      }
      return null;
    },
    renderChunk(code) {
      const transformed = rewriteImportsToRuntime(code, this.parse.bind(this), theme.id);
      return { code: transformed, map: null };
    },
  };
}

async function buildSingleTheme(theme) {
  const stageDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), `cleflyric-theme-${theme.id}-`));
  const outSubDir = path.join(stageDir, 'out');
  const entryFile = path.join(stageDir, '__theme_entry__.mjs');
  const mainAbs = path.join(ROOT, theme.sourceFile).replace(/\\/g, '/');
  const overlayAbs = theme.lyricsOverlayFile
    ? path.join(ROOT, theme.lyricsOverlayFile).replace(/\\/g, '/')
    : null;
  const entrySource = [
    theme.exportName === 'default'
      ? `import MainComponent from ${JSON.stringify(mainAbs)};`
      : `import { ${theme.exportName} as MainComponent } from ${JSON.stringify(mainAbs)};`,
    ...(overlayAbs
      ? [
          theme.lyricsOverlayExport === 'default'
            ? `import LyricsOverlay from ${JSON.stringify(overlayAbs)};`
            : `import { ${theme.lyricsOverlayExport} as LyricsOverlay } from ${JSON.stringify(overlayAbs)};`,
          'export { LyricsOverlay };',
        ]
      : []),
    'export default MainComponent;',
  ].join('\n');
  await fs.promises.writeFile(entryFile, entrySource, 'utf-8');

  try {
    await viteBuild({
      root: ROOT,
      configFile: false,
      logLevel: 'warn',
      plugins: [createThemeRuntimePlugin(theme), react()],
      resolve: {
        alias: {
          '@': path.join(ROOT, 'src'),
        },
      },
      publicDir: false,
      build: {
        outDir: outSubDir,
        emptyOutDir: true,
        target: 'es2022',
        minify: 'esbuild',
        sourcemap: false,
        cssCodeSplit: false,
        lib: {
          entry: entryFile,
          formats: ['es'],
          fileName: () => 'theme.mjs',
        },
        rollupOptions: {
          external: (id) => ALL_RUNTIME_KEYS.has(id),
          output: {
            inlineDynamicImports: true,
            assetFileNames: (assetInfo) => {
              if (assetInfo.names?.some((n) => n.endsWith('.css'))) return 'theme.css';
              return 'assets/[name][extname]';
            },
          },
        },
      },
    });

    const jsPath = path.join(outSubDir, 'theme.mjs');
    if (!fs.existsSync(jsPath)) {
      throw new Error(`[${theme.id}] Vite did not emit theme.mjs`);
    }

    const zipEntries = [
      { name: 'theme.mjs', data: await fs.promises.readFile(jsPath) },
    ];

    let emittedCss = null;
    const filesInStage = await fs.promises.readdir(outSubDir);
    for (const file of filesInStage) {
      if (file.endsWith('.css')) {
        emittedCss = 'theme.css';
        zipEntries.push({
          name: 'theme.css',
          data: await fs.promises.readFile(path.join(outSubDir, file)),
        });
        break;
      }
    }

    const packedAssets = [];
    for (const relAsset of theme.publicAssets || []) {
      const srcAsset = path.join(PUBLIC_DIR, relAsset);
      if (!fs.existsSync(srcAsset)) {
        throw new Error(`[${theme.id}] Missing public asset: ${srcAsset}`);
      }
      const normalizedRel = relAsset.replace(/\\/g, '/').replace(/^\/+/, '');
      packedAssets.push(normalizedRel);
      zipEntries.push({
        name: `assets/${normalizedRel}`,
        data: await fs.promises.readFile(srcAsset),
      });
    }

    const manifest = {
      id: theme.id,
      version: theme.version ?? THEME_VERSION,
      minAppVersion: MIN_APP_VERSION,
      label: theme.label,
      shortLabel: theme.shortLabel,
      title: theme.title,
      subtitle: theme.subtitle,
      description: theme.description,
      tags: theme.tags,
      tintClass: theme.tintClass,
      iconName: theme.iconName,
      supportsLyricsOverlay: theme.supportsLyricsOverlay,
      supportsAudioReactivity: theme.supportsAudioReactivity,
      performanceCost: theme.performanceCost,
      renderKind: theme.renderKind,
      ...(theme.isLightTheme ? { isLightTheme: true } : {}),
      ...(theme.isInteractive ? { isInteractive: true } : {}),
      ...(theme.usesGlyphViewport ? { usesGlyphViewport: true } : {}),
      ...(theme.customCamera ? { customCamera: true } : {}),
      ...(theme.hasLyricsOverlayComponent ? { hasLyricsOverlayComponent: true } : {}),
      ...(theme.inDevelopment ? { inDevelopment: true } : {}),
      entry: 'theme.mjs',
      css: emittedCss,
      assets: packedAssets,
    };

    zipEntries.push({
      name: 'manifest.json',
      data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf-8'),
    });

    const zipBuffer = createZipBuffer(zipEntries);
    const zipFilename = `${theme.id}.zip`;
    const zipOutPath = path.join(OUT_DIR, zipFilename);
    await fs.promises.writeFile(zipOutPath, zipBuffer);

    const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');

    console.log(
      `  ✓ ${theme.id.padEnd(20)} ${(zipBuffer.length / 1024).toFixed(1).padStart(8)} KB${emittedCss ? '  [+css]' : ''}${packedAssets.length ? `  [+${packedAssets.length} assets]` : ''}`
    );

    return {
      ...manifest,
      sizeBytes: zipBuffer.length,
      sha256,
      downloadUrl: zipFilename,
    };
  } finally {
    await fs.promises.rm(stageDir, { recursive: true, force: true }).catch(() => {});
  }
}

const ALL_THEMES = [...CORE_THEME_PACKS, ...DOWNLOADABLE_THEMES];

async function main() {
  // Rebuilding one installed theme must not remove other local packs.
  const single = process.argv.find((arg) => arg.startsWith('--only='));
  if (single) {
    const theme = ALL_THEMES.find((item) => item.id === single.slice(7));
    if (!theme) throw new Error('Unknown theme ' + single);
    const file = path.join(OUT_DIR, 'catalog.json');
    await fs.promises.mkdir(OUT_DIR, { recursive: true });
    const catalog = fs.existsSync(file)
      ? JSON.parse(await fs.promises.readFile(file, 'utf8'))
      : { schemaVersion: 1, themes: [] };
    const entry = await buildSingleTheme(theme);
    const index = catalog.themes.findIndex((item) => item.id === theme.id);
    if (index >= 0) catalog.themes[index] = entry;
    else catalog.themes.push(entry);
    catalog.generatedAt = new Date().toISOString();
    await fs.promises.writeFile(file, JSON.stringify(catalog, null, 2) + '\n', 'utf8');
    return;
  }
  await fs.promises.rm(OUT_DIR, { recursive: true, force: true });
  await fs.promises.mkdir(OUT_DIR, { recursive: true });

  console.log(`Building ${ALL_THEMES.length} CLEFLYRIC theme packs (${CORE_THEME_PACKS.length} core + ${DOWNLOADABLE_THEMES.length} downloadable)...\n`);
  const catalogEntries = [];
  for (const theme of ALL_THEMES) {
    catalogEntries.push(await buildSingleTheme(theme));
  }

  const catalog = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    themes: catalogEntries,
  };

  await fs.promises.writeFile(
    path.join(OUT_DIR, 'catalog.json'),
    JSON.stringify(catalog, null, 2),
    'utf-8'
  );

  const totalBytes = catalogEntries.reduce((sum, t) => sum + t.sizeBytes, 0);
  console.log(
    `\nDone! Wrote theme-packs/catalog.json and ${catalogEntries.length} .zip packs (${(totalBytes / (1024 * 1024)).toFixed(2)} MB total).`
  );
}

main().catch((err) => {
  console.error('Theme build failed:', err);
  process.exit(1);
});
