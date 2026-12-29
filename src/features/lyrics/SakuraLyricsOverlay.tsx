import { markRefrains } from '../visualizers/sakura/SongDirector';
import { SakuraPanel } from '../visualizers/sakura/SakuraPanel';
import { interaction, settings, subscribe } from '../visualizers/sakura/SakuraSettings';
import { memo, useMemo, useEffect, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import type { SakuraTimeOverride } from '@/types/cleflyric';
import { useSyncedLyricProgress } from '@/utils/lyricTimeline';
import { resolveSakuraTimeMode } from '@/utils/sakuraMood';

const MODE_OPTIONS: Array<{ value: SakuraTimeOverride; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'day', label: 'Day' },
  { value: 'night', label: 'Night' },
];

const SHIMMER_KEYFRAMES = `
@keyframes sakuraLakeShimmer {
  0%, 100% { transform: scaleY(-0.58) translateX(-1.5px) skewX(-2deg); opacity: 0.56; }
  33% { transform: scaleY(-0.60) translateX(2.5px) skewX(2.5deg); opacity: 0.42; }
  66% { transform: scaleY(-0.56) translateX(-2px) skewX(-1.5deg); opacity: 0.60; }
}
`;

export const SakuraLyricsOverlay = memo(function SakuraLyricsOverlay() {
  const { track, lines, isSynced, activeLineIndex, activeWordIndex, lineProgress, seekToLine } =
    useSyncedLyricProgress({ trackLineProgress: true });

  useEffect(() => {
    if (track && isSynced) return markRefrains(track.id, lines);
  }, [track, lines, isSynced]);

  const vibe = useCleflyricStore((s) => s.vibe);
  const palette = useCleflyricStore((s) => s.palette);
  const sakuraTimeOverride = useCleflyricStore((s) => s.sakuraTimeOverride);
  const setSakuraTimeOverride = useCleflyricStore((s) => s.setSakuraTimeOverride);
  const reducedMotion = useCleflyricStore((s) => s.settings.reducedMotion);

  const mode = useMemo(
    () => resolveSakuraTimeMode(track, vibe, palette, sakuraTimeOverride),
    [track, vibe, palette, sakuraTimeOverride]
  );

  const opt = useSyncExternalStore(subscribe, settings);
  useEffect(() => {
    if (activeLineIndex >= 0 && isSynced && opt.lyrics && !reducedMotion) interaction.lyric = 0.16;
  }, [activeLineIndex, isSynced, opt.lyrics, reducedMotion]);
  const activeLine = lines[activeLineIndex] ?? null;
  const prevLine = activeLineIndex > 0 ? lines[activeLineIndex - 1] : null;
  const nextLine = activeLineIndex + 1 < lines.length ? lines[activeLineIndex + 1] : null;
  const words = activeLine?.words ?? [];
  const clampedWordIdx = Math.min(Math.max(0, words.length - 1), Math.max(0, activeWordIndex));
  const clampedProgress = Math.max(0, Math.min(1, lineProgress || 0));
  const isDay = mode === 'day';

  const textColorActive = isDay ? '#122938' : '#fff7f2';
  const textColorCurrent = isDay ? '#9f1239' : '#fde68a';
  const textColorSung = isDay ? '#122938' : '#fbcfe8';
  const textColorUpcoming = isDay ? 'rgba(18, 41, 56, 0.56)' : 'rgba(241, 245, 249, 0.56)';
  const textColorMuted = isDay ? 'rgba(18, 41, 56, 0.72)' : 'rgba(226, 236, 248, 0.56)';

  const currentShadow = isDay
    ? '0 2px 20px rgba(242, 248, 252, 0.96), 0 0 34px rgba(255, 232, 242, 0.85)'
    : '0 0 24px rgba(251, 191, 36, 0.68), 0 0 46px rgba(244, 114, 182, 0.46), 0 2px 16px rgba(2, 8, 18, 0.96)';

  const defaultShadow = isDay
    ? '0 1px 14px rgba(242, 248, 252, 0.98), 0 0 24px rgba(242, 248, 252, 0.92), 0 0 38px rgba(242, 248, 252, 0.80)'
    : '0 2px 18px rgba(2, 8, 18, 0.98), 0 0 14px rgba(2, 8, 18, 0.88)';

  const reflectionColor = isDay ? 'rgba(18, 41, 56, 0.62)' : 'rgba(255, 242, 226, 0.72)';
  const reflectionShadow = isDay
    ? '0 0 12px rgba(238, 246, 250, 0.55)'
    : '0 0 16px rgba(251, 191, 36, 0.32)';

  const hairlineTrack = isDay
    ? 'linear-gradient(90deg, transparent 0%, rgba(18, 41, 56, 0.22) 20%, rgba(18, 41, 56, 0.22) 80%, transparent 100%)'
    : 'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.20) 20%, rgba(255, 255, 255, 0.20) 80%, transparent 100%)';

  const hairlineFill = isDay
    ? 'linear-gradient(90deg, transparent 0%, rgba(159, 18, 57, 0.78) 65%, rgba(190, 24, 93, 0.95) 100%)'
    : 'linear-gradient(90deg, transparent 0%, rgba(249, 168, 212, 0.78) 60%, rgba(253, 230, 138, 0.98) 100%)';

  return (
    <div className="pointer-events-none relative flex h-full w-full flex-col items-center justify-end pb-6 sm:pb-8 px-6 sm:px-14 text-center select-none overflow-hidden">
      <style>{SHIMMER_KEYFRAMES}</style>

      <SakuraPanel day={isDay} />
      {/* Poetic Lake-Reflected Lyrics Stage */}
      <div
        style={{ display: opt.lyrics ? undefined : 'none' }}
        className="relative flex w-full max-w-5xl flex-col items-center"
      >
        {track && lines.length > 0 && activeLine ? (
          <>
            {/* Whispered previous line */}
            <div className="mb-1 min-h-[1.35rem]">
              {prevLine && (
                <button
                  type="button"
                  onClick={() => seekToLine(prevLine.startMs)}
                  style={{
                    fontFamily: "'Cormorant Garamond', Georgia, serif",
                    color: textColorMuted,
                    textShadow: defaultShadow,
                  }}
                  className="pointer-events-auto max-w-2xl cursor-pointer border-0 bg-transparent text-sm sm:text-[1.12rem] italic tracking-[0.025em] transition-opacity duration-300 opacity-75 hover:opacity-100"
                >
                  {prevLine.text}
                </button>
              )}
            </div>

            {/* Active floating editorial serif line */}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`sakura-v4-line-${activeLineIndex}-${activeLine.text}`}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, filter: 'blur(5px)' }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={
                  reducedMotion
                    ? { opacity: 0, transition: { duration: 0.1 } }
                    : { opacity: 0, y: -10, filter: 'blur(4px)', transition: { duration: 0.2 } }
                }
                transition={{ duration: reducedMotion ? 0.1 : 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-col items-center w-full"
              >
                <div
                  style={{ fontFamily: "'Cormorant Garamond', 'Playfair Display', Georgia, serif" }}
                  className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[clamp(1.55rem,3.1vw,2.75rem)] font-medium leading-[1.16] tracking-[0.03em]"
                >
                  {words.map((word, wi) => {
                    const isCurrent = wi === clampedWordIdx;
                    const isSung = wi < clampedWordIdx;
                    return (
                      <span
                        key={`${wi}-${word}`}
                        className="inline-block transition-[color,text-shadow,transform] duration-200 ease-out"
                        style={{
                          color: isCurrent
                            ? textColorCurrent
                            : isSung
                              ? textColorSung
                              : textColorUpcoming,
                          textShadow: isCurrent ? currentShadow : defaultShadow,
                          transform:
                            isCurrent && !reducedMotion
                              ? 'translateY(-2px) scale(1.045)'
                              : 'translateY(0) scale(1)',
                        }}
                      >
                        {word}
                      </span>
                    );
                  })}
                </div>

                {/* Whisper-thin waterline progress filament & petal glow dot */}
                <div className="relative mt-2.5 h-px w-full max-w-md">
                  <div className="absolute inset-0" style={{ background: hairlineTrack }} />
                  <div
                    className="absolute left-0 top-0 h-full transition-[width] duration-75"
                    style={{
                      width: `${(clampedProgress * 100).toFixed(2)}%`,
                      background: hairlineFill,
                    }}
                  />
                  {clampedProgress > 0.02 && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-1.5 w-1.5 rounded-full"
                      style={{
                        left: `${(clampedProgress * 100).toFixed(2)}%`,
                        backgroundColor: isDay ? '#be185d' : '#fde68a',
                        boxShadow: isDay
                          ? '0 0 8px rgba(190, 24, 93, 0.7)'
                          : '0 0 10px rgba(253, 230, 138, 0.9), 0 0 18px rgba(244, 114, 182, 0.6)',
                      }}
                    />
                  )}
                </div>

                {/* Shimmering inverted lake reflection echo of the active lyric */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none mt-1 max-w-4xl overflow-hidden"
                  style={{
                    maskImage:
                      'linear-gradient(to bottom, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.22) 58%, transparent 100%)',
                    WebkitMaskImage:
                      'linear-gradient(to bottom, rgba(0,0,0,0.72) 0%, rgba(0,0,0,0.22) 58%, transparent 100%)',
                  }}
                >
                  <div
                    style={{
                      fontFamily: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
                      color: reflectionColor,
                      textShadow: reflectionShadow,
                      filter: 'blur(1.2px)',
                      transformOrigin: 'center center',
                      transform: 'scaleY(-0.58)',
                      animation: reducedMotion
                        ? undefined
                        : 'sakuraLakeShimmer ' +
                          (opt.weather === 'Rain' || opt.weather === 'Downpour' ? '3.2s' : '5.2s') +
                          ' ease-in-out infinite',
                    }}
                    className="whitespace-nowrap text-[clamp(1.7rem,3.6vw,3.15rem)] font-medium leading-[1.08] tracking-[0.03em]"
                  >
                    {activeLine.text}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Quiet upcoming lyric line */}
            {nextLine && (
              <button
                type="button"
                onClick={() => seekToLine(nextLine.startMs)}
                style={{
                  fontFamily: "'Cormorant Garamond', Georgia, serif",
                  color: textColorMuted,
                  textShadow: defaultShadow,
                }}
                className="pointer-events-auto -mt-2 max-w-2xl cursor-pointer border-0 bg-transparent text-sm sm:text-[1.12rem] italic tracking-[0.025em] transition-opacity duration-300 opacity-68 hover:opacity-100"
              >
                {nextLine.text}
              </button>
            )}
          </>
        ) : track ? (
          <div className="flex flex-col items-center">
            <h2
              style={{
                fontFamily: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
                color: textColorActive,
                textShadow: currentShadow,
              }}
              className="text-3xl sm:text-5xl font-medium tracking-[0.035em]"
            >
              {track.title}
            </h2>
            <div className="relative my-2 h-px w-48" style={{ background: hairlineTrack }} />
            <p
              style={{
                fontFamily: "'Cormorant Garamond', Georgia, serif",
                color: textColorMuted,
                textShadow: defaultShadow,
              }}
              className="text-base sm:text-xl italic tracking-[0.03em]"
            >
              {track.artist}
            </p>
            <div
              aria-hidden="true"
              className="pointer-events-none mt-1 overflow-hidden"
              style={{
                maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, transparent 90%)',
                WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, transparent 90%)',
              }}
            >
              <div
                style={{
                  fontFamily: "'Cormorant Garamond', 'Playfair Display', Georgia, serif",
                  color: reflectionColor,
                  filter: 'blur(1.2px)',
                  transformOrigin: 'center center',
                  transform: 'scaleY(-0.52)',
                  animation: reducedMotion
                    ? undefined
                    : 'sakuraLakeShimmer ' +
                      (opt.weather === 'Rain' || opt.weather === 'Downpour' ? '3.6s' : '5.6s') +
                      ' ease-in-out infinite',
                }}
                className="text-3xl sm:text-5xl font-medium tracking-[0.035em]"
              >
                {track.title}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Discreet corner ghost Day / Night / Auto toggle — unobstructed lyrics center! */}
      <div
        className="pointer-events-auto absolute bottom-3 right-5 inline-flex items-center gap-0.5 rounded-full border px-1 py-0.5 text-[10px] font-medium tracking-wider uppercase backdrop-blur-md opacity-65 transition-opacity duration-300 hover:opacity-95 focus-within:opacity-95"
        style={{
          borderColor: isDay ? 'rgba(18, 41, 56, 0.2)' : 'rgba(255, 255, 255, 0.16)',
          backgroundColor: isDay ? 'rgba(235, 244, 249, 0.56)' : 'rgba(5, 16, 34, 0.50)',
        }}
      >
        {MODE_OPTIONS.map((opt) => {
          const selected = sakuraTimeOverride === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setSakuraTimeOverride(opt.value)}
              className="cursor-pointer rounded-full border-0 px-2.5 py-0.5 transition-colors"
              style={{
                backgroundColor: selected
                  ? isDay
                    ? 'rgba(159, 18, 57, 0.16)'
                    : 'rgba(251, 191, 36, 0.24)'
                  : 'transparent',
                color: selected
                  ? isDay
                    ? '#9f1239'
                    : '#fde68a'
                  : isDay
                    ? 'rgba(18, 41, 56, 0.72)'
                    : 'rgba(236, 241, 245, 0.68)',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
});
