import type {
  ArtworkPalette,
  SakuraTimeMode,
  SakuraTimeOverride,
  TrackMetadata,
} from '@/types/cleflyric';
import type { SongVibeProfile } from '@/utils/songVibe';

export type { SakuraTimeMode, SakuraTimeOverride };

export interface SakuraAtmosphereProfile {
  mode: SakuraTimeMode;
  badgeLabel: string;
  backdropGradient: string;
  edgePrimary: string;
  edgeAccent: string;
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  skyGround: string;
  fogColor: string;
  fogDensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  rimIntensity: number;
  blossomTint: string;
  blossomGlow: string;
  waterDeep: string;
  waterShallow: string;
  rippleColor: string;
  activeText: string;
  currentWord: string;
  sungWord: string;
  upcomingWord: string;
  textShadowCurrent: string;
  textShadowDefault: string;
  scrimBg: string;
  mutedText: string;
  accentLine: string;
  sealColor: string;
}

export const SAKURA_PROFILES: Record<SakuraTimeMode, SakuraAtmosphereProfile> = {
  day: {
    mode: 'day',
    badgeLabel: 'Stillwater • Day',
    backdropGradient:
      'linear-gradient(180deg, #d7e4ec 0%, #c6d7e2 48%, #7fa5be 100%)',
    edgePrimary: '#ec7a9c',
    edgeAccent: '#a5c8dc',
    skyZenith: '#c9dbe6',
    skyMid: '#dbe6ec',
    skyHorizon: '#e5edf0',
    skyGround: '#82a6be',
    fogColor: '#d7e3ea',
    fogDensity: 0.006,
    hemiSky: '#f0f6fa',
    hemiGround: '#8daec2',
    hemiIntensity: 1.0,
    keyColor: '#f8fafc',
    keyIntensity: 1.8,
    rimColor: '#f3bfd0',
    rimIntensity: 0.7,
    blossomTint: '#f7bfd0',
    blossomGlow: '#ffe9f0',
    waterDeep: '#4c7390',
    waterShallow: '#9bb5c7',
    rippleColor: '#f2f7fa',
    activeText: '#162c3b',
    currentWord: '#9d174d',
    sungWord: '#162c3b',
    upcomingWord: 'rgba(22, 44, 59, 0.56)',
    textShadowCurrent:
      '0 1px 18px rgba(235, 244, 249, 0.96), 0 0 28px rgba(255, 240, 246, 0.85)',
    textShadowDefault: '0 1px 16px rgba(235, 244, 249, 0.92)',
    scrimBg:
      'radial-gradient(ellipse at 50% 58%, rgba(235, 244, 249, 0.44) 0%, rgba(214, 229, 238, 0.18) 64%, transparent 100%)',
    mutedText: 'rgba(22, 44, 59, 0.62)',
    accentLine: 'rgba(157, 23, 77, 0.4)',
    sealColor: '#9d174d',
  },
  night: {
    mode: 'night',
    badgeLabel: 'Stillwater • Night',
    backdropGradient:
      'radial-gradient(ellipse at 78% 18%, #163963 0%, #0a1f3d 45%, #040d1b 100%)',
    edgePrimary: '#f9a8d4',
    edgeAccent: '#f59e0b',
    skyZenith: '#061529',
    skyMid: '#0f2b50',
    skyHorizon: '#1c406b',
    skyGround: '#040d1b',
    fogColor: '#0e2849',
    fogDensity: 0.007,
    hemiSky: '#a8cbf5',
    hemiGround: '#1a2740',
    hemiIntensity: 0.55,
    keyColor: '#dbeafe',
    keyIntensity: 1.2,
    rimColor: '#f59e0b',
    rimIntensity: 0.95,
    blossomTint: '#e99eb6',
    blossomGlow: '#ffd3e4',
    waterDeep: '#040d1b',
    waterShallow: '#0e2849',
    rippleColor: '#c4d8f2',
    activeText: '#fff7f2',
    currentWord: '#fde68a',
    sungWord: '#fbcfe8',
    upcomingWord: 'rgba(244, 247, 252, 0.56)',
    textShadowCurrent:
      '0 0 22px rgba(251, 191, 36, 0.68), 0 0 40px rgba(244, 114, 182, 0.48), 0 2px 14px rgba(2, 8, 18, 0.92)',
    textShadowDefault: '0 2px 14px rgba(2, 8, 18, 0.92)',
    scrimBg:
      'radial-gradient(ellipse at 50% 58%, rgba(4, 13, 27, 0.52) 0%, rgba(10, 31, 61, 0.22) 64%, transparent 100%)',
    mutedText: 'rgba(226, 236, 247, 0.60)',
    accentLine: 'rgba(251, 191, 36, 0.52)',
    sealColor: '#fde68a',
  },
};

const NIGHT_KEYWORDS =
  /\b(night|midnight|moon|moonlight|star|stars|starlight|dark|shadow|dream|dreams|sleep|lullaby|dusk|twilight|nocturne|evening|sunset|raat|chaand|chand|taare|khwab|neend|shaam|andhera|sad|tears|lonely|alone|rain|cry|melancholy|slow|unplugged|acoustic|ballad|after\s*hours|3am|2am|late)\b/;

const DAY_KEYWORDS =
  /\b(sun|sunshine|sunlight|morning|day|daylight|spring|bloom|blossom|sakura|flower|bright|happy|golden|summer|sky|breeze|dawn|sunrise|subah|savera|dhoop|khushi|smile|shine|glow|warm|alive|fresh|dance|party|pop|upbeat|joy)\b/;

function hashFnv1a(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hexLuminance(hex: string): number {
  const clean = (hex || '').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean.replace(/(.)/g, '$1$1')
      : clean.length >= 6
        ? clean.slice(0, 6)
        : '';
  if (full.length !== 6) return 0.5;
  const r = Number.parseInt(full.slice(0, 2), 16) / 255;
  const g = Number.parseInt(full.slice(2, 4), 16) / 255;
  const b = Number.parseInt(full.slice(4, 6), 16) / 255;
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return 0.5;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function resolveSakuraTimeMode(
  track: TrackMetadata | null,
  vibe: Pick<SongVibeProfile, 'mood' | 'energy'>,
  palette: ArtworkPalette,
  override: SakuraTimeOverride = 'auto'
): SakuraTimeMode {
  if (override === 'day' || override === 'night') {
    return override;
  }
  if (!track) {
    return 'night';
  }

  const text = `${track.title} ${track.album} ${track.artist}`.toLowerCase();
  // Night is the primary default mood unless song metadata/energy clearly points to Day
  let score = -0.35;

  if (NIGHT_KEYWORDS.test(text)) score -= 2.2;
  if (DAY_KEYWORDS.test(text)) score += 2.2;

  if (vibe.mood === 'sad') score -= 1.4;
  else if (vibe.mood === 'romantic') score -= 0.45;
  else if (vibe.mood === 'pop-party') score += 1.0;

  if (vibe.energy >= 1.0) score += 0.9;
  else if (vibe.energy <= 0.78) score -= 0.9;

  const avgLum = (hexLuminance(palette.primary) + hexLuminance(palette.accent)) * 0.5;
  if (avgLum > 0.62) score += 0.65;
  else if (avgLum < 0.34) score -= 0.65;

  if (Math.abs(score) < 0.15) {
    const h = hashFnv1a(`${track.id}|${track.title}|${track.artist}`);
    return h % 3 === 0 ? 'day' : 'night';
  }

  return score > 0 ? 'day' : 'night';
}
