import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type {
  AiActPalette,
  AiKineticEngineId,
  AiTypographyFont,
  AiTypographySpec,
  LyricLine,
} from '@/types/cleflyric';
import { audioEngine } from '@/utils/audioAnalyser';
import { buildLineTimings, LYRIC_LOOKAHEAD_MS, type TimedLine } from '@/utils/lyricTimeline';
import { getLiveProgressMs } from '@/utils/playbackClock';

export const FONT_CSS_MAP: Record<AiTypographyFont, string> = {
  syne: "'Syne', sans-serif",
  oswald: "'Oswald', sans-serif",
  playfair: "'Playfair Display', serif",
  cormorant: "'Cormorant Garamond', serif",
  cinzel: "'Cinzel', serif",
  bricolage: "'Bricolage Grotesque', sans-serif",
  jetbrains: "'JetBrains Mono', monospace",
  dancing: "'Dancing Script', cursive",
  caveat: "'Caveat', cursive",
  jakarta: "'Plus Jakarta Sans', sans-serif",
  'special-elite': "'Special Elite', monospace",
};

// Curated crisp monochrome inline glyphs (English + Hindi/Urdu transliterations)
const SEMANTIC_GLYPHS: ReadonlyArray<{ words: readonly string[]; path: string }> = [
  {
    words: ['heart', 'love', 'kiss', 'aashiqui', 'dil', 'ishq', 'pyaar', 'mohabbat', 'beloved'],
    path: 'M12 21.4 3.5 13C-2 7.4 5.2-.4 12 5.9 18.8-.4 26 7.4 20.5 13Z',
  },
  {
    words: ['fire', 'heat', 'burn', 'flame', 'hell', 'demons', 'demon', 'hellbound', 'aag', 'inferno'],
    path: 'M13 1c1 6-4 7-3 12 2-1 4-3 5-6 4 4 6 7 5 10a8.3 8.3 0 0 1-16-1c0-5 4-8 5-11 0 3 0 4 1 5 2-3 3-6 3-9Z',
  },
  {
    words: ['moon', 'eclipse', 'night', 'midnight', 'chaand', 'raat', 'dark', 'shadow', 'shadows'],
    path: 'M20.9 15.2A9.9 9.9 0 0 1 8.6 2.4 10.2 10.2 0 1 0 21.6 15Z',
  },
  {
    words: ['star', 'stars', 'sky', 'taare', 'aasmaan', 'cosmos', 'universe', 'galaxy', 'myth', 'myths', 'legends'],
    path: 'm12 2 2.9 6.3L22 9.2l-5 4.8 1.2 7L12 17.6 5.8 21 7 14l-5-4.8 7.1-.9Z',
  },
  {
    words: ['rain', 'tears', 'cry', 'baarish', 'aansoo', 'cold', 'storm', 'thunder'],
    path: 'M12 1C9 6 4 11 4 15a8 8 0 0 0 16 0c0-4-5-9-8-14Z',
  },
  {
    words: ['gold', 'golden', 'crown', 'king', 'kingdom', 'saints', 'saint', 'achilles', 'diamond', 'ring'],
    path: 'M3 18h18l1.5-10.5L17 11.5 12 4.5 7 11.5 1.5 7.5 3 18Zm0 2.5h18v1.5H3v-1.5Z',
  },
  {
    words: ['eye', 'eyes', 'look', 'see', 'shine', 'bright', 'aankhein', 'nazar'],
    path: 'M.5 12S5 4 12 4s11.5 8 11.5 8S19 20 12 20 .5 12 .5 12Zm11.5-5a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
  },
  {
    words: ['fly', 'wings', 'superhero', 'hero', 'superman', 'batman', 'spiderman', 'angel', 'sky'],
    path: 'm2 10 20-8-6 20-5-7 7-9-9 7Z',
  },
  {
    words: ['time', 'forever', 'always', 'never', 'pal', 'waqt', 'zindagi', 'eternity'],
    path: 'M4 2h16v3h-1c0 3.5-2.4 5.5-5 7 2.6 1.5 5 3.5 5 7h1v3H4v-3h1c0-3.5 2.4-5.5 5-7-2.6-1.5-5-3.5-5-7H4Zm4 3c0 2.1 1.8 4 4 5.2C14.2 9 16 7.1 16 5Z',
  },
  {
    words: ['light', 'sun', 'roshni', 'dawn', 'sunrise', 'beam', 'glow'],
    path: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0-5 1.2 3h-2.4L12 2Zm0 20-1.2-3h2.4L12 22ZM2 12l3-1.2v2.4L2 12Zm20 0-3 1.2v-2.4L22 12Z',
  },
  {
    words: ['music', 'song', 'beat', 'melody', 'sing', 'dance', 'rhythm'],
    path: 'M9 5 21 2v14c0 4.4-7 5.4-7 1.4 0-2.2 2.4-3.6 4.5-3.4V7L11.5 9v10c0 4.4-7.5 5.4-7.5 1.4 0-2.3 2.7-3.8 5-3.4Z',
  },
  {
    words: ['book', 'books', 'story', 'old', 'truth', 'curtain', 'wajood', 'saans', 'soul'],
    path: 'M12 2c.35 3.45 2.55 5.65 6 6-3.45.35-5.65 2.55-6 6-.35-3.45-2.55-5.65-6-6 3.45-.35 5.65-2.55 6-6ZM6 14c.2 1.9 1.4 3.1 3.3 3.3-1.9.2-3.1 1.4-3.3 3.3-.2-1.9-1.4-3.1-3.3-3.3 1.9-.2 3.1-1.4 3.3-3.3Z',
  },
];

const GLYPH_MAP = new Map<string, string>(
  SEMANTIC_GLYPHS.flatMap((g) => g.words.map((w) => [w, g.path] as const))
);

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/gi, '');
}

function hexToRgbTuple(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = String(hex || '').replace('#', '').trim();
  const norm =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(norm, 16);
  if (!Number.isFinite(n)) return fallback;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

interface TimedWordSlot {
  text: string;
  clean: string;
  startMs: number;
  endMs: number;
  isPower: boolean;
  glyphPath?: string;
}

function buildTimedWordsForLine(
  line: TimedLine,
  emphasisSet: Set<string>
): TimedWordSlot[] {
  const words = line.words;
  if (words.length === 0) return [];

  const starts = line.wordTimings?.startsMs;
  if (starts && starts.length === words.length) {
    return words.map((text, i) => {
      const clean = normalizeToken(text);
      const startMs = starts[i];
      const endMs =
        i + 1 < starts.length
          ? starts[i + 1]
          : line.wordTimings?.endMs || line.endMs;
      return {
        text,
        clean,
        startMs,
        endMs: Math.max(startMs + 120, endMs),
        isPower: emphasisSet.has(clean),
        glyphPath: GLYPH_MAP.get(clean),
      };
    });
  }

  // Weighted character/syllable distribution across line duration
  const weights = words.map(
    (w) => Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, '').length) + (/[,.;:!?…।]$/.test(w) ? 1.5 : 0)
  );
  const totalW = Math.max(1, weights.reduce((a, b) => a + b, 0));
  const usableDur = Math.max(450, Math.min(line.durationMs * 0.92, 4600));
  let acc = 0;

  return words.map((text, i) => {
    const clean = normalizeToken(text);
    const startMs = line.startMs + (usableDur * acc) / totalW;
    acc += weights[i];
    const endMs = line.startMs + (usableDur * acc) / totalW;
    return {
      text,
      clean,
      startMs,
      endMs: Math.max(startMs + 110, endMs),
      isPower: emphasisSet.has(clean),
      glyphPath: GLYPH_MAP.get(clean),
    };
  });
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

// ============================================================================
// ENGINE 1: 3D Z-TUNNEL WORD FLY-THROUGH (Inspired by Kinetic Flow)
// ============================================================================
function ZTunnelEngine({
  words,
  progressMs,
  fontStack,
  typography,
  palette,
  reducedMotion,
}: {
  words: TimedWordSlot[];
  progressMs: number;
  fontStack: string;
  typography: AiTypographySpec;
  palette: AiActPalette;
  reducedMotion: boolean;
}) {
  if (words.length === 0) return null;

  // Determine active word index cleanly so words NEVER collide visually in Z-tunnel
  let activeIdx = 0;
  let activeFrac = 0;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (progressMs >= w.startMs) {
      activeIdx = i;
      const span = Math.max(120, w.endMs - w.startMs);
      activeFrac = Math.max(0, Math.min(1, (progressMs - w.startMs) / span));
    }
  }
  const camIdx = activeIdx + activeFrac * 0.35;

  const staggerX = [-22, 22, -18, 24, -20, 18, -16, 20];
  const staggerY = [-14, 12, -11, 14, -12, 11, -10, 13];

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden"
      style={{ perspective: '1100px' }}
    >
      <div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }}>
        {words.map((w, idx) => {
          const delta = idx - camIdx;
          if (delta < -0.85 || delta > 2.6) return null;

          const isCurrent = idx === activeIdx;
          const zPx = reducedMotion ? 0 : isCurrent ? activeFrac * 42 : -delta * 340;
          const xPct = reducedMotion || isCurrent ? 0 : staggerX[idx % staggerX.length] * Math.min(1.2, Math.abs(delta));
          const yPct = reducedMotion || isCurrent ? 0 : staggerY[idx % staggerY.length] * Math.min(1.2, Math.abs(delta));

          const opacity = isCurrent
            ? 1
            : delta < 0
              ? Math.max(0, 0.32 + delta * 0.4)
              : Math.max(0, 0.28 - (delta - 0.8) * 0.14);
          const blurPx = reducedMotion || isCurrent
            ? 0
            : delta < 0
              ? 8
              : Math.min(10, Math.max(2, delta * 3.6));
          const scale = isCurrent ? 1.05 + activeFrac * 0.06 : 0.78;
          const isFocus = isCurrent;

          const wordColor = w.isPower ? typography.accentColor : typography.textColor || '#FFFFFF';

          return (
            <div
              key={`${idx}:${w.text}`}
              className="pointer-events-none absolute inset-0 flex items-center justify-center will-change-transform"
              style={{
                opacity,
                filter: blurPx > 0.25 ? `blur(${blurPx.toFixed(1)}px)` : undefined,
                transform: `translate3d(${xPct.toFixed(1)}%, ${yPct.toFixed(1)}%, ${zPx.toFixed(0)}px) scale(${scale.toFixed(3)})`,
              }}
            >
              <div className="relative flex items-center gap-4 px-8 text-center">
                {/* Luminous motion echo trail behind focused word */}
                {isFocus && !reducedMotion && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center font-bold select-none"
                    style={{
                      fontFamily: fontStack,
                      fontSize: w.isPower ? 'clamp(3.6rem, 8.8vw, 7.6rem)' : 'clamp(2.9rem, 7.2vw, 6.2rem)',
                      fontStyle: typography.italic ? 'italic' : 'normal',
                      textTransform: typography.uppercase ? 'uppercase' : 'none',
                      letterSpacing: `${typography.letterSpacingEm}em`,
                      color: typography.glowColor,
                      opacity: 0.24,
                      filter: 'blur(18px)',
                      transform: 'scale(1.09)',
                    }}
                  >
                    {w.text}
                  </span>
                )}

                {w.glyphPath && (
                  <svg
                    viewBox="0 0 24 24"
                    className="shrink-0"
                    style={{
                      width: w.isPower ? 'clamp(2.4rem, 5vw, 4.2rem)' : 'clamp(1.9rem, 4vw, 3.2rem)',
                      height: w.isPower ? 'clamp(2.4rem, 5vw, 4.2rem)' : 'clamp(1.9rem, 4vw, 3.2rem)',
                      fill: palette.highlight || typography.accentColor,
                      filter: `drop-shadow(0 0 18px ${typography.glowColor})`,
                    }}
                  >
                    <path d={w.glyphPath} />
                  </svg>
                )}

                <span
                  className="font-bold leading-none tracking-tight"
                  style={{
                    fontFamily: fontStack,
                    fontSize: w.isPower ? 'clamp(3.6rem, 8.8vw, 7.6rem)' : 'clamp(2.9rem, 7.2vw, 6.2rem)',
                    fontStyle: typography.italic ? 'italic' : 'normal',
                    textTransform: typography.uppercase ? 'uppercase' : 'none',
                    letterSpacing: `${typography.letterSpacingEm}em`,
                    color: wordColor,
                    textShadow: w.isPower
                      ? `0 0 42px ${typography.glowColor}, 0 0 85px ${typography.accentColor}99, 0 12px 34px rgba(0,0,0,0.92)`
                      : `0 0 26px ${typography.glowColor}66, 0 10px 30px rgba(0,0,0,0.92)`,
                  }}
                >
                  {w.text}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtle phrase context strip near lower third */}
      <div className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 max-w-3xl px-6">
        {words.map((w, i) => {
          const sung = progressMs >= w.startMs;
          const active = progressMs >= w.startMs && progressMs <= w.endMs + 140;
          return (
            <span
              key={`strip-${i}`}
              className="text-sm sm:text-base font-medium transition-all duration-200"
              style={{
                fontFamily: fontStack,
                color: active ? typography.accentColor : '#FFFFFF',
                opacity: active ? 0.98 : sung ? 0.52 : 0.2,
                textShadow: active ? `0 0 18px ${typography.glowColor}` : '0 2px 10px rgba(0,0,0,0.9)',
              }}
            >
              {w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// ENGINE 2: SPATIAL WHIP-PAN ARTBOARD (Inspired by Spatial Type)
// ============================================================================
function SpatialBoardEngine({
  lineKey,
  words,
  nextLine,
  progressMs,
  fontStack,
  typography,
  palette,
  reducedMotion,
}: {
  lineKey: string;
  words: TimedWordSlot[];
  nextLine: string;
  progressMs: number;
  fontStack: string;
  typography: AiTypographySpec;
  palette: AiActPalette;
  reducedMotion: boolean;
}) {
  if (words.length === 0) return null;

  // Split phrase into dramatic Setup row + Giant Hero row (Spatial Type poster choreography)
  let activeWordIdx = 0;
  for (let i = 0; i < words.length; i++) {
    if (progressMs >= words[i].startMs) activeWordIdx = i;
  }

  const powerIdx = words.findIndex((w) => w.isPower);
  const splitIdx =
    words.length <= 3
      ? 0
      : powerIdx >= Math.floor(words.length / 2)
        ? powerIdx
        : Math.ceil(words.length * 0.52);

  const setupRow = splitIdx > 0 ? words.slice(0, splitIdx) : [];
  const heroRow = words.slice(splitIdx);

  // Subtle spatial camera pan tracking across word progression
  const normPos = words.length > 1 ? activeWordIdx / (words.length - 1) - 0.5 : 0;
  const camX = reducedMotion ? 0 : -normPos * 5.5;
  const camY = reducedMotion ? 0 : activeWordIdx >= splitIdx && setupRow.length > 0 ? -2.2 : 1.8;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-10 sm:px-16">
      <AnimatePresence mode="wait">
        <motion.div
          key={lineKey}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 56, y: 24, scale: 0.94 }}
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -56, y: -22, scale: 1.04 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-5xl"
        >
          <div
            className="flex flex-col items-center gap-3 sm:gap-5 text-center transition-transform duration-500 ease-out"
            style={{
              transform: `translate3d(${camX.toFixed(2)}%, ${camY.toFixed(2)}%, 0)`,
            }}
          >
            {/* Setup Row: Sleek frosted-glass kinetic words */}
            {setupRow.length > 0 && (
              <div className="flex flex-wrap items-baseline justify-center gap-x-4 gap-y-1.5">
                {setupRow.map((w, i) => {
                  const sung = progressMs >= w.startMs;
                  const active = i === activeWordIdx;
                  return (
                    <span
                      key={`s-${i}`}
                      className="font-semibold tracking-tight transition-all duration-300"
                      style={{
                        fontFamily: fontStack,
                        fontSize: 'clamp(1.65rem, 3.6vw, 3.1rem)',
                        fontStyle: typography.italic ? 'italic' : 'normal',
                        textTransform: typography.uppercase ? 'uppercase' : 'none',
                        letterSpacing: `${typography.letterSpacingEm}em`,
                        color: w.isPower && sung ? typography.accentColor : typography.textColor || '#FFFFFF',
                        opacity: active ? 1 : sung ? 0.84 : 0.24,
                        transform: active ? 'translateY(-3px) scale(1.04)' : 'translateY(0)',
                        textShadow: active
                          ? `0 0 32px ${typography.glowColor}, 0 6px 24px rgba(0,0,0,0.88)`
                          : '0 4px 18px rgba(0,0,0,0.82)',
                      }}
                    >
                      {w.text}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Giant Hero Row: Monumental poster typography with frosted outline -> luminous bloom */}
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              {heroRow.map((w, localIdx) => {
                const globalIdx = splitIdx + localIdx;
                const sung = progressMs >= w.startMs;
                const active = globalIdx === activeWordIdx;
                const isOutlinedUpcoming = !sung && w.isPower;

                return (
                  <span
                    key={`h-${globalIdx}`}
                    className="inline-flex items-center gap-3 font-bold leading-[1.06] tracking-tight transition-all duration-300"
                    style={{
                      fontFamily: fontStack,
                      fontSize: w.isPower
                        ? 'clamp(3.0rem, 7.6vw, 6.4rem)'
                        : 'clamp(2.4rem, 5.8vw, 4.9rem)',
                      fontStyle: typography.italic || w.isPower ? 'italic' : 'normal',
                      textTransform: typography.uppercase ? 'uppercase' : 'none',
                      letterSpacing: `${typography.letterSpacingEm}em`,
                      color: isOutlinedUpcoming
                        ? 'transparent'
                        : w.isPower && sung
                          ? typography.accentColor
                          : typography.textColor || '#FFFFFF',
                      WebkitTextStroke: isOutlinedUpcoming
                        ? `1.5px ${palette.highlight || '#FFFFFF'}88`
                        : undefined,
                      opacity: active ? 1 : sung ? 0.94 : isOutlinedUpcoming ? 0.52 : 0.22,
                      transform: active ? 'scale(1.05)' : 'scale(1)',
                      textShadow:
                        sung && w.isPower
                          ? `0 0 36px ${typography.glowColor}, 0 0 72px ${typography.accentColor}88, 0 10px 30px rgba(0,0,0,0.9)`
                          : active
                            ? `0 0 28px ${typography.glowColor}88, 0 8px 24px rgba(0,0,0,0.88)`
                            : '0 6px 20px rgba(0,0,0,0.85)',
                    }}
                  >
                    {w.glyphPath && sung && (
                      <svg
                        viewBox="0 0 24 24"
                        className="shrink-0"
                        style={{
                          width: '0.68em',
                          height: '0.68em',
                          fill: palette.highlight || typography.accentColor,
                          filter: `drop-shadow(0 0 14px ${typography.glowColor})`,
                        }}
                      >
                        <path d={w.glyphPath} />
                      </svg>
                    )}
                    {w.text}
                  </span>
                );
              })}
            </div>

            {/* Subtle kinetic accent divider + whisper preview of next line */}
            <div className="mt-3 flex flex-col items-center gap-2.5">
              <div
                className="h-[2px] w-28 rounded-full opacity-80"
                style={{
                  background: `linear-gradient(90deg, transparent, ${typography.accentColor}, transparent)`,
                  boxShadow: `0 0 16px ${typography.glowColor}`,
                }}
              />
              {nextLine && (
                <p
                  className="max-w-xl truncate text-xs sm:text-sm tracking-[0.12em] uppercase opacity-35"
                  style={{ fontFamily: fontStack, color: typography.textColor || '#FFFFFF' }}
                >
                  {nextLine}
                </p>
              )}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ============================================================================
// ENGINE 3: PARTICLE-FORGED LYRICS (Inspired by Particle Dissolve + Nucleo)
// ============================================================================
interface ForgeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  active: boolean;
  size: number;
  slot: 0 | 1 | 2;
  phase: number;
}

function sampleWordTargets(
  text: string,
  fontStack: string,
  uppercase: boolean,
  italic: boolean,
  w: number,
  h: number,
  maxCount: number
): Array<{ x: number; y: number }> {
  const clean = (uppercase ? text.toUpperCase() : text).trim();
  if (!clean || w < 120 || h < 120) return [];

  const off = document.createElement('canvas');
  const cw = Math.min(1100, Math.round(w * 0.84));
  const ch = Math.min(340, Math.round(h * 0.44));
  off.width = cw;
  off.height = ch;
  const ctx = off.getContext('2d');
  if (!ctx) return [];

  const words = clean.split(/\s+/);
  const lines =
    words.length >= 4 && clean.length > 18
      ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
      : [clean];
  // Compute exact same font size & vertical centering as DOM overlay so every particle locks 1:1 onto the letters!
  const longest = Math.max(8, ...lines.map((l) => l.length));
  const fontSize = Math.min(76, Math.max(38, Math.round(cw / (longest * 0.64))));

  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${italic ? 'italic ' : ''}700 ${fontSize}px ${fontStack}`;

  const lineH = fontSize * 1.15;
  const startY = ch * 0.5 - ((lines.length - 1) * lineH) * 0.5;
  lines.forEach((ln, idx) => ctx.fillText(ln, cw * 0.5, startY + idx * lineH));

  const img = ctx.getImageData(0, 0, cw, ch).data;
  const step = Math.max(3, Math.round(fontSize / 18));
  const pts: Array<{ x: number; y: number }> = [];
  const offX = (w - cw) * 0.5;
  const offY = (h - ch) * 0.5;

  for (let y = 0; y < ch; y += step) {
    for (let x = 0; x < cw; x += step) {
      if (img[(y * cw + x) * 4 + 3] > 140) {
        pts.push({ x: offX + x, y: offY + y });
      }
    }
  }

  if (pts.length <= maxCount) return pts;
  const stride = pts.length / maxCount;
  const sampled: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < maxCount; i++) {
    sampled.push(pts[Math.floor(i * stride)]);
  }
  return sampled;
}

function ParticleForgeEngine({
  lineText,
  words,
  progressMs,
  fontStack,
  typography,
  palette,
  reducedMotion,
}: {
  lineText: string;
  words: TimedWordSlot[];
  progressMs: number;
  fontStack: string;
  typography: AiTypographySpec;
  palette: AiActPalette;
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<ForgeParticle[]>([]);
  const paletteRef = useRef(palette);
  paletteRef.current = palette;
  const typographyRef = useRef(typography);
  typographyRef.current = typography;

  const [forgeLayout, setForgeLayout] = useState<{ lines: string[]; fontSize: number }>({
    lines: [lineText],
    fontSize: 64,
  });

  // Rebuild particle formation targets whenever the lyric line changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || 1280;
    const h = canvas.clientHeight || 720;
    const poolSize = 1100;

    const clean = (typography.uppercase ? lineText.toUpperCase() : lineText).trim();
    const rawWords = clean.split(/\s+/);
    const splitLines =
      rawWords.length >= 4 && clean.length > 18
        ? [
            rawWords.slice(0, Math.ceil(rawWords.length / 2)).join(' '),
            rawWords.slice(Math.ceil(rawWords.length / 2)).join(' '),
          ]
        : [clean];
    const cw = Math.min(1100, Math.round(w * 0.84));
    const longest = Math.max(8, ...splitLines.map((l) => l.length));
    const exactFontSize = Math.min(76, Math.max(38, Math.round(cw / (longest * 0.64))));
    setForgeLayout({ lines: splitLines, fontSize: exactFontSize });

    if (particlesRef.current.length === 0) {
      particlesRef.current = Array.from({ length: poolSize }, (_, i) => ({
        x: w * 0.5 + (Math.cos(i * 1.618) * w) * 0.4,
        y: h * 0.5 + (Math.sin(i * 2.399) * h) * 0.35,
        vx: 0,
        vy: 0,
        tx: w * 0.5,
        ty: h * 0.5,
        active: false,
        size: 1.4 + (i % 4) * 0.55,
        slot: (i % 3) as 0 | 1 | 2,
        phase: i * 0.37,
      }));
    }

    const targets = sampleWordTargets(
      lineText,
      fontStack,
      typography.uppercase,
      typography.italic,
      w,
      h,
      poolSize
    );

    const pool = particlesRef.current;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (i < targets.length) {
        const tgt = targets[i];
        // Scatter velocity burst on line switch so particles spiral into the new lyric!
        const ang = Math.atan2(p.y - h * 0.5, p.x - w * 0.5) + 0.65;
        p.vx += Math.cos(ang) * (reducedMotion ? 0 : 180 + (i % 5) * 45);
        p.vy += Math.sin(ang) * (reducedMotion ? 0 : 180 + (i % 5) * 45);
        p.tx = tgt.x;
        p.ty = tgt.y;
        p.active = true;
      } else {
        p.active = false;
      }
    }
  }, [fontStack, lineText, reducedMotion, typography.italic, typography.uppercase]);

  // 60fps Particle Forge animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.004, (now - last) / 1000));
      last = now;

      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = canvas.clientWidth || 1280;
      const h = canvas.clientHeight || 720;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const audio = audioEngine.sample(dt, 0.85, undefined, true);
      const pal = paletteRef.current;
      const typo = typographyRef.current;
      const c0 = hexToRgbTuple(pal.primary, [139, 92, 246]);
      const c1 = hexToRgbTuple(typo.accentColor || pal.accent, [244, 63, 94]);
      const c2 = hexToRgbTuple(pal.highlight, [254, 243, 199]);
      const cols = [c0, c1, c2];

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';

      const pool = particlesRef.current;
      const t = now * 0.001;
      const springK = reducedMotion ? 36 : 24 + audio.beatPulse * 8;
      const damping = Math.exp(-dt * 8.2);

      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.active) continue;
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        p.vx = (p.vx + dx * springK * dt) * damping;
        p.vy = (p.vy + dy * springK * dt) * damping;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const jitter = reducedMotion ? 0 : Math.sin(t * 3.8 + p.phase) * (0.45 + audio.bass * 0.8);
        const [r, g, b] = cols[p.slot];
        const rad = p.size * 0.85 * (1 + audio.beatPulse * 0.25);

        ctx.fillStyle = `rgba(${r},${g},${b},0.72)`;
        ctx.beginPath();
        ctx.arc(p.x + jitter, p.y - jitter * 0.5, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      {/* Live Particle-Forged Canvas */}
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* Translucent luminous readable typography locked 1:1 over the forged particle cloud */}
      <div className="pointer-events-none relative z-10 flex flex-col items-center justify-center text-center">
        {(() => {
          const splitAt = forgeLayout.lines.length > 1 ? Math.ceil(words.length / 2) : words.length;
          const rows =
            forgeLayout.lines.length > 1
              ? [words.slice(0, splitAt), words.slice(splitAt)]
              : [words];
          return rows.map((rowWords, rIdx) => (
            <p
              key={`pf-row-${rIdx}`}
              className="font-bold leading-[1.15] whitespace-nowrap"
              style={{
                fontFamily: fontStack,
                fontSize: `${forgeLayout.fontSize}px`,
                fontStyle: typography.italic ? 'italic' : 'normal',
                textTransform: typography.uppercase ? 'uppercase' : 'none',
              }}
            >
              {rowWords.map((w, localIdx) => {
                const sung = progressMs >= w.startMs;
                return (
                  <span key={`pf-${rIdx}-${localIdx}`}>
                    <span
                      className="inline-block transition-all duration-200"
                      style={{
                        color: w.isPower ? typography.accentColor : typography.textColor || '#FFFFFF',
                        opacity: sung ? 0.94 : 0.45,
                        textShadow: w.isPower
                          ? `0 0 32px ${typography.glowColor}, 0 0 64px ${typography.accentColor}, 0 6px 22px rgba(0,0,0,0.92)`
                          : `0 0 22px ${typography.glowColor}88, 0 6px 22px rgba(0,0,0,0.92)`,
                      }}
                    >
                      {w.text}
                    </span>
                    {localIdx < rowWords.length - 1 ? ' ' : ''}
                  </span>
                );
              })}
            </p>
          ));
        })()}
      </div>
    </div>
  );
}

// ============================================================================
// ENGINE 4: CONSTELLATION STAR-CHART NETWORK (Inspired by Constellation Wave)
// ============================================================================
const STAR_ARCHETYPES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  // Arc 1: Graceful ascending celestial wave
  [
    [-0.36, 0.14], [-0.24, -0.06], [-0.11, 0.08], [0.02, -0.11],
    [0.15, 0.06], [0.27, -0.08], [0.38, 0.09], [-0.04, 0.21],
  ],
  // Arc 2: Cassiopeia crown
  [
    [-0.37, -0.08], [-0.23, 0.12], [-0.08, -0.05], [0.07, 0.13],
    [0.22, -0.09], [0.36, 0.08], [0.0, -0.20], [-0.16, 0.22],
  ],
  // Arc 3: Orion diagonal arc
  [
    [-0.34, 0.16], [-0.20, 0.04], [-0.08, -0.04], [0.04, -0.02],
    [0.17, -0.12], [0.31, 0.05], [0.20, 0.18], [-0.14, -0.18],
  ],
];

function ConstellationChartEngine({
  lineIndex,
  words,
  progressMs,
  fontStack,
  typography,
  palette,
}: {
  lineIndex: number;
  words: TimedWordSlot[];
  progressMs: number;
  fontStack: string;
  typography: AiTypographySpec;
  palette: AiActPalette;
}) {
  if (words.length === 0) return null;

  const shape = STAR_ARCHETYPES[Math.abs(lineIndex) % STAR_ARCHETYPES.length];
  const visibleWords = words.slice(0, 8);

  let activeIdx = 0;
  let interpPos = 0;
  for (let i = 0; i < visibleWords.length; i++) {
    const w = visibleWords[i];
    if (progressMs >= w.startMs) {
      activeIdx = i;
      const span = Math.max(120, w.endMs - w.startMs);
      interpPos = i + Math.max(0, Math.min(1, (progressMs - w.startMs) / span));
    }
  }

  // Convert normalized coordinates [-0.4..0.4, -0.22..0.22] -> percentage [12..88, 22..72]
  const nodes = visibleWords.map((w, i) => {
    const pt = shape[i % shape.length];
    const xPct = 50 + pt[0] * 100;
    const yPct = 47 + pt[1] * 100;
    return { w, xPct, yPct };
  });

  // Gliding reticle smoothly tracks between current node and next node
  const i0 = Math.min(nodes.length - 1, Math.floor(interpPos));
  const i1 = Math.min(nodes.length - 1, i0 + 1);
  const f = interpPos - i0;
  const retX = nodes[i0].xPct + (nodes[i1].xPct - nodes[i0].xPct) * f * 0.35;
  const retY = nodes[i0].yPct + (nodes[i1].yPct - nodes[i0].yPct) * f * 0.35;

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Precision SVG Star-Chart Filaments & Gliding Optical Reticle */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        {/* Full subtle star chart preview lines */}
        {nodes.map((node, i) => {
          if (i === 0) return null;
          const prev = nodes[i - 1];
          const sung = i <= activeIdx;
          return (
            <line
              key={`edge-${i}`}
              x1={prev.xPct}
              y1={prev.yPct}
              x2={node.xPct}
              y2={node.yPct}
              stroke={sung ? palette.highlight || '#FFFFFF' : 'rgba(255,255,255,0.22)'}
              strokeWidth={sung ? '0.18' : '0.09'}
              strokeDasharray={sung ? undefined : '0.6 0.8'}
              opacity={sung ? 0.78 : 0.4}
            />
          );
        })}
      </svg>

      {/* Gliding Precision Optical Reticle */}
      <div
        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-300 ease-out"
        style={{ left: `${retX}%`, top: `${retY}%` }}
      >
        <div
          className="h-14 w-14 rounded-full border"
          style={{
            borderColor: `${palette.highlight || typography.accentColor}aa`,
            boxShadow: `0 0 24px ${typography.glowColor}`,
          }}
        />
        <div
          className="absolute inset-3 rounded-full border border-dashed opacity-70"
          style={{ borderColor: typography.accentColor }}
        />
      </div>

      {/* Illuminated Star Nodes + Sung Lyric Labels */}
      {nodes.map(({ w, xPct, yPct }, i) => {
        const sung = i <= activeIdx;
        const active = i === activeIdx;
        const labelAbove = i % 2 === 0;

        return (
          <div
            key={`node-${i}`}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
            style={{ left: `${xPct}%`, top: `${yPct}%` }}
          >
            {/* Glowing 4-point star node */}
            <div
              className="mx-auto rounded-full transition-all duration-300"
              style={{
                width: active ? 12 : sung ? 8 : 5,
                height: active ? 12 : sung ? 8 : 5,
                backgroundColor: w.isPower && sung ? typography.accentColor : '#FFFFFF',
                boxShadow: active
                  ? `0 0 22px ${typography.glowColor}, 0 0 42px ${typography.accentColor}`
                  : sung
                    ? `0 0 14px ${typography.glowColor}`
                    : '0 0 6px rgba(255,255,255,0.4)',
                opacity: sung ? 1 : 0.42,
              }}
            />

            {/* Floating Word Label */}
            <div
              className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-center transition-all duration-300 ${
                labelAbove ? 'bottom-5' : 'top-5'
              }`}
              style={{
                fontFamily: fontStack,
                fontSize:
                  active || w.isPower
                    ? 'clamp(1.5rem, 3.1vw, 2.55rem)'
                    : 'clamp(1.15rem, 2.2vw, 1.85rem)',
                fontStyle: typography.italic ? 'italic' : 'normal',
                fontWeight: active || w.isPower ? 700 : 500,
                textTransform: typography.uppercase ? 'uppercase' : 'none',
                letterSpacing: `${typography.letterSpacingEm}em`,
                color: w.isPower && sung ? typography.accentColor : typography.textColor || '#FFFFFF',
                opacity: active ? 1 : sung ? 0.82 : 0.28,
                transform: active ? 'translateX(-50%) scale(1.08)' : 'translateX(-50%)',
                textShadow: active
                  ? `0 0 28px ${typography.glowColor}, 0 4px 18px rgba(0,0,0,0.92)`
                  : '0 4px 14px rgba(0,0,0,0.9)',
              }}
            >
              {w.text}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================================
// ENGINE 5: EDITORIAL COLLAGE & KINETIC CALLOUTS (Inspired by Scrapbook/Glyph)
// ============================================================================
function EditorialCollageEngine({
  lineKey,
  actTitle,
  words,
  progressMs,
  lineStartMs,
  lineDurationMs,
  fontStack,
  typography,
  palette,
  reducedMotion,
}: {
  lineKey: string;
  actTitle: string;
  words: TimedWordSlot[];
  progressMs: number;
  lineStartMs: number;
  lineDurationMs: number;
  fontStack: string;
  typography: AiTypographySpec;
  palette: AiActPalette;
  reducedMotion: boolean;
}) {
  if (words.length === 0) return null;

  const linePct = Math.max(
    0,
    Math.min(100, ((progressMs - lineStartMs) / Math.max(400, lineDurationMs)) * 100)
  );

  return (
    <div className="relative flex h-full w-full items-center justify-center px-8 sm:px-16">
      <AnimatePresence mode="wait">
        <motion.div
          key={lineKey}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -20 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-4xl"
        >
          {/* Floating Editorial Telemetry Strip */}
          <div className="mb-5 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.24em] text-white/60">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: typography.accentColor,
                boxShadow: `0 0 10px ${typography.accentColor}`,
              }}
            />
            <span>{formatClock(progressMs)}</span>
            <span className="opacity-35">/</span>
            <span className="truncate">{actTitle}</span>
          </div>

          {/* Kinetic Word Collage with Tilted Frosted-Glass Callout Tiles for Power Words */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3.5">
            {words.map((w, idx) => {
              const sung = progressMs >= w.startMs;
              const active = progressMs >= w.startMs && progressMs <= w.endMs + 140;
              const tilt = idx % 2 === 0 ? -2.2 : 2.0;

              if (w.isPower) {
                return (
                  <span
                    key={`ec-${idx}`}
                    className="inline-flex items-center gap-2.5 rounded-2xl border px-4 py-1.5 backdrop-blur-md transition-all duration-300"
                    style={{
                      fontFamily: fontStack,
                      fontSize: 'clamp(2.2rem, 5.2vw, 4.3rem)',
                      fontWeight: 700,
                      fontStyle: typography.italic ? 'italic' : 'normal',
                      textTransform: typography.uppercase ? 'uppercase' : 'none',
                      letterSpacing: `${typography.letterSpacingEm}em`,
                      color: sung ? typography.accentColor : '#FFFFFF',
                      borderColor: sung ? `${typography.accentColor}88` : 'rgba(255,255,255,0.18)',
                      background: sung
                        ? `linear-gradient(135deg, ${palette.primary}33, rgba(6,6,14,0.68))`
                        : 'rgba(6,6,14,0.35)',
                      boxShadow: sung
                        ? `0 12px 36px rgba(0,0,0,0.55), 0 0 32px ${typography.glowColor}55`
                        : 'none',
                      opacity: sung ? 1 : 0.35,
                      transform: reducedMotion
                        ? undefined
                        : active
                          ? `rotate(${tilt}deg) scale(1.06)`
                          : `rotate(${tilt * 0.6}deg)`,
                    }}
                  >
                    {w.glyphPath && (
                      <svg
                        viewBox="0 0 24 24"
                        className="shrink-0"
                        style={{
                          width: '0.68em',
                          height: '0.68em',
                          fill: palette.highlight || typography.accentColor,
                        }}
                      >
                        <path d={w.glyphPath} />
                      </svg>
                    )}
                    {w.text}
                  </span>
                );
              }

              return (
                <span
                  key={`ec-${idx}`}
                  className="font-bold leading-[1.12] tracking-tight transition-all duration-250"
                  style={{
                    fontFamily: fontStack,
                    fontSize: 'clamp(2.0rem, 4.8vw, 3.9rem)',
                    fontStyle: typography.italic ? 'italic' : 'normal',
                    textTransform: typography.uppercase ? 'uppercase' : 'none',
                    letterSpacing: `${typography.letterSpacingEm}em`,
                    color: typography.textColor || '#FFFFFF',
                    opacity: active ? 1 : sung ? 0.92 : 0.24,
                    transform: active && !reducedMotion ? 'translateY(-3px)' : undefined,
                    textShadow: active
                      ? `0 0 28px ${typography.glowColor}, 0 8px 24px rgba(0,0,0,0.9)`
                      : '0 6px 20px rgba(0,0,0,0.88)',
                  }}
                >
                  {w.text}
                </span>
              );
            })}
          </div>

          {/* Kinetic Vocal Sweep Progress Underline */}
          <div className="mt-7 h-[2px] w-full max-w-md overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full rounded-full transition-[width] duration-100"
              style={{
                width: `${linePct.toFixed(1)}%`,
                background: `linear-gradient(90deg, ${palette.primary}, ${typography.accentColor}, ${palette.highlight})`,
                boxShadow: `0 0 14px ${typography.glowColor}`,
              }}
            />
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

// ============================================================================
// MAIN DISPATCHER: GENESIS KINETIC STAGE
// ============================================================================
export interface GenesisKineticStageProps {
  engine: AiKineticEngineId;
  lines: LyricLine[];
  isSynced: boolean;
  trackDurationMs: number;
  activeIndex: number;
  actTitle: string;
  motifKeyword?: string;
  emphasisWords?: string[];
  typography: AiTypographySpec;
  palette: AiActPalette;
  reducedMotion: boolean;
  contentLeftOffset: number;
  hudHidden: boolean;
  /** Optional explicit clock override for deterministic screenshot testing */
  overrideProgressMs?: number;
}

export const GenesisKineticStage = memo(function GenesisKineticStage({
  engine,
  lines,
  isSynced,
  trackDurationMs,
  activeIndex,
  actTitle,
  motifKeyword,
  emphasisWords,
  typography,
  palette,
  reducedMotion,
  contentLeftOffset,
  hudHidden,
  overrideProgressMs,
}: GenesisKineticStageProps) {
  const fontStack = FONT_CSS_MAP[typography.fontFamily] || FONT_CSS_MAP.playfair;

  const timedLines = useMemo(
    () => buildLineTimings(lines, isSynced, trackDurationMs),
    [lines, isSynced, trackDurationMs]
  );

  const emphasisSet = useMemo(() => {
    const set = new Set<string>();
    if (motifKeyword) {
      for (const tok of motifKeyword.split(/\s+/)) {
        const norm = normalizeToken(tok);
        if (norm.length >= 3) set.add(norm);
      }
    }
    if (emphasisWords) {
      for (const phrase of emphasisWords) {
        for (const tok of phrase.split(/\s+/)) {
          const norm = normalizeToken(tok);
          if (norm.length >= 3) set.add(norm);
        }
      }
    }
    return set;
  }, [emphasisWords, motifKeyword]);

  // Smooth 30fps live vocal clock for crisp word-by-word kinetic animation
  const [liveMs, setLiveMs] = useState<number>(() =>
    overrideProgressMs !== undefined ? overrideProgressMs : getLiveProgressMs() + LYRIC_LOOKAHEAD_MS
  );

  useEffect(() => {
    if (overrideProgressMs !== undefined) {
      setLiveMs(overrideProgressMs);
      return;
    }
    let raf = 0;
    let lastEmit = 0;
    const tick = (now: number) => {
      if (now - lastEmit >= 33) {
        lastEmit = now;
        setLiveMs(getLiveProgressMs() + LYRIC_LOOKAHEAD_MS);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [overrideProgressMs]);

  const activeLine =
    activeIndex >= 0 && activeIndex < timedLines.length ? timedLines[activeIndex] : null;
  const nextLineText =
    activeIndex >= 0 && activeIndex + 1 < timedLines.length
      ? timedLines[activeIndex + 1].text
      : '';

  const timedWords = useMemo(
    () => (activeLine ? buildTimedWordsForLine(activeLine, emphasisSet) : []),
    [activeLine, emphasisSet]
  );

  if (!activeLine || timedWords.length === 0) return null;

  const containerStyle: CSSProperties = {
    paddingLeft: contentLeftOffset > 0 ? contentLeftOffset : undefined,
    paddingBottom: hudHidden ? 24 : 96,
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center transition-[padding] duration-300"
      style={containerStyle}
    >
      {engine === 'z-tunnel' && (
        <ZTunnelEngine
          words={timedWords}
          progressMs={liveMs}
          fontStack={fontStack}
          typography={typography}
          palette={palette}
          reducedMotion={reducedMotion}
        />
      )}
      {engine === 'spatial-board' && (
        <SpatialBoardEngine
          lineKey={`${activeIndex}:${activeLine.text}`}
          words={timedWords}
          nextLine={nextLineText}
          progressMs={liveMs}
          fontStack={fontStack}
          typography={typography}
          palette={palette}
          reducedMotion={reducedMotion}
        />
      )}
      {engine === 'particle-forge' && (
        <ParticleForgeEngine
          lineText={activeLine.text}
          words={timedWords}
          progressMs={liveMs}
          fontStack={fontStack}
          typography={typography}
          palette={palette}
          reducedMotion={reducedMotion}
        />
      )}
      {engine === 'constellation-chart' && (
        <ConstellationChartEngine
          lineIndex={activeIndex}
          words={timedWords}
          progressMs={liveMs}
          fontStack={fontStack}
          typography={typography}
          palette={palette}
        />
      )}
      {engine === 'editorial-collage' && (
        <EditorialCollageEngine
          lineKey={`${activeIndex}:${activeLine.text}`}
          actTitle={actTitle}
          words={timedWords}
          progressMs={liveMs}
          lineStartMs={activeLine.startMs}
          lineDurationMs={activeLine.durationMs}
          fontStack={fontStack}
          typography={typography}
          palette={palette}
          reducedMotion={reducedMotion}
        />
      )}
    </div>
  );
});
