import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Disc3, MoreHorizontal, Star } from 'lucide-react';
import { useStageSettings } from '@/hooks/useStageSettings';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import { audioEngine } from '@/utils/audioAnalyser';
import {
  buildSongCinemaProfile,
  type CinemaAct,
  type CinemaShot,
  type CinemaTimelineState,
  evaluateCinemaTimeline,
  formatCinematicLyric,
  generateShatterShards,
} from '@/utils/cinemaProfile';
import {
  computeExactLineProgress,
  useSyncedLyricProgress,
} from '@/utils/lyricTimeline';
import { getLiveProgressMs } from '@/utils/playbackClock';
import {
  type CardRect,
  renderAct4Backdrop,
  renderAct4ForegroundSilhouette,
  renderAct5Shot,
  renderGlassShatterOverlay,
  renderLyricWallBackground,
  renderWorld3A,
  renderWorld3B,
  renderWorld3C,
} from './cinemaCanvasRenderers';

interface DiscreteCinemaView {
  act: CinemaAct;
  shot: CinemaShot;
  chatStep: CinemaTimelineState['chatStep'];
  cardHidden: boolean;
}

const DEFAULT_FALLBACK_RECT: CardRect = { x: 240, y: 160, w: 480, h: 300 };

export const LyricCinemaStage = memo(function LyricCinemaStage() {
  const {
    lines,
    isSynced,
    lyricOffsetMs,
    track,
    activeLineIndex,
    isInstrumentalGapRef,
    seekToLine,
  } = useSyncedLyricProgress({ trackLineProgress: false, progressSteps: 1 });

  const {
    dprCap,
    reducedMotion,
    effectiveIntensity,
    beatSync,
    hideHud,
    isVisible,
    isLowPower,
  } = useStageSettings();

  const palette = useCleflyricStore((s) => s.palette);
  const vibe = useCleflyricStore((s) => s.vibe);
  const isPlaying = useCleflyricStore((s) => s.playback.isPlaying);
  const likedTrackIds = useCleflyricStore((s) => s.likedTrackIds);
  const toggleLikeTrack = useCleflyricStore((s) => s.toggleLikeTrack);

  const liked = track ? Boolean(likedTrackIds[track.id]) : false;

  const profile = useMemo(
    () => buildSongCinemaProfile(track, palette, vibe, lines),
    [track, palette, vibe, lines]
  );

  const shards = useMemo(
    () => generateShatterShards(profile.seed, isLowPower ? 6 : 8, isLowPower ? 3 : 4),
    [profile.seed, isLowPower]
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const activeWordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const editorialWrapRef = useRef<HTMLDivElement | null>(null);
  const outroWrapRef = useRef<HTMLDivElement | null>(null);
  const cardRectRef = useRef<CardRect>(DEFAULT_FALLBACK_RECT);
  const albumImgRef = useRef<HTMLImageElement | null>(null);
  const lastDiscreteRef = useRef<DiscreteCinemaView>({
    act: 1,
    shot: 'chat',
    chatStep: 0,
    cardHidden: false,
  });

  // Refs read inside rAF without restarting loop on every lyric/setting tick
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const activeLineIdxRef = useRef(activeLineIndex);
  activeLineIdxRef.current = activeLineIndex;
  const isSyncedRef = useRef(isSynced);
  isSyncedRef.current = isSynced;
  const lyricOffsetRef = useRef(lyricOffsetMs);
  lyricOffsetRef.current = lyricOffsetMs;
  const durationMsRef = useRef(track?.durationMs ?? 180_000);
  durationMsRef.current = track?.durationMs ?? 180_000;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const shardsRef = useRef(shards);
  shardsRef.current = shards;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const vibeEnergyRef = useRef(vibe.energy);
  vibeEnergyRef.current = vibe.energy;
  const trackIdRef = useRef(track?.id);
  trackIdRef.current = track?.id;
  const beatSyncRef = useRef(beatSync);
  beatSyncRef.current = beatSync;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const effectiveIntensityRef = useRef(effectiveIntensity);
  effectiveIntensityRef.current = effectiveIntensity;
  const isLowPowerRef = useRef(isLowPower);
  isLowPowerRef.current = isLowPower;
  const dprCapRef = useRef(dprCap);
  dprCapRef.current = dprCap;

  const [view, setView] = useState<DiscreteCinemaView>({
    act: 1,
    shot: 'chat',
    chatStep: 0,
    cardHidden: false,
  });

  // Preload album artwork into an HTMLImageElement for corner glass shards
  useEffect(() => {
    const url = track?.albumArtUrl;
    if (!url) {
      albumImgRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    albumImgRef.current = img;
    return () => {
      albumImgRef.current = null;
    };
  }, [track?.albumArtUrl]);

  // Keep canvas dimensions crisp and matched to container * dprCap
  useEffect(() => {
    const container = containerRef.current;
    const baseCanvas = baseCanvasRef.current;
    const fgCanvas = fgCanvasRef.current;
    if (!container || !baseCanvas || !fgCanvas) return;

    const measure = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, dprCapRef.current);

      for (const c of [baseCanvas, fgCanvas]) {
        if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
          c.width = Math.round(w * dpr);
          c.height = Math.round(h * dpr);
        }
      }

      if (cardRef.current) {
        const cr = cardRef.current.getBoundingClientRect();
        if (cr.width > 20 && cr.height > 20) {
          cardRectRef.current = {
            x: cr.left - rect.left,
            y: cr.top - rect.top,
            w: cr.width,
            h: cr.height,
          };
        }
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(container);
    return () => ro.disconnect();
  }, [dprCap, hideHud]);

  // Main 60fps render loop (pauses cleanly when tab/window is hidden)
  useEffect(() => {
    if (!isVisible) return;

    let rafId = 0;
    const startWall = performance.now();
    let lastNow = startWall;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const container = containerRef.current;
      const baseCanvas = baseCanvasRef.current;
      const fgCanvas = fgCanvasRef.current;

      if (container && baseCanvas && fgCanvas) {
        const cRect = container.getBoundingClientRect();
        const w = Math.max(1, cRect.width);
        const h = Math.max(1, cRect.height);
        const dpr = Math.min(window.devicePixelRatio || 1, dprCapRef.current);
        const bCtx = baseCanvas.getContext('2d');
        const fCtx = fgCanvas.getContext('2d');

        if (bCtx && fCtx) {
          bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          fCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          fCtx.clearRect(0, 0, w, h);

          const rawProgressMs = Math.max(0, getLiveProgressMs() + lyricOffsetRef.current);
          const durationMs = Math.max(12_000, durationMsRef.current);
          const activeLines = linesRef.current;
          const activeIdx = activeLineIdxRef.current;
          const curLine = activeLines[activeIdx] ?? null;
          const tl = evaluateCinemaTimeline(
            rawProgressMs,
            durationMs,
            activeLines.length > 0,
            isInstrumentalGapRef.current
          );

          // Update card rect before shatter starts so explosion aligns pixel-perfectly
          if (cardRef.current && tl.shatterProgress < 0.05) {
            const cr = cardRef.current.getBoundingClientRect();
            if (cr.width > 20 && cr.height > 20) {
              cardRectRef.current = {
                x: cr.left - cRect.left,
                y: cr.top - cRect.top,
                w: cr.width,
                h: cr.height,
              };
            }
          }

          // Commit discrete React view updates only on state change
          const cardHidden = tl.act !== 1 && tl.act !== 2 || tl.shatterProgress >= 0.38;
          const prev = lastDiscreteRef.current;
          if (
            prev.act !== tl.act ||
            prev.shot !== tl.shot ||
            prev.chatStep !== tl.chatStep ||
            prev.cardHidden !== cardHidden
          ) {
            const nextView: DiscreteCinemaView = {
              act: tl.act,
              shot: tl.shot,
              chatStep: tl.chatStep,
              cardHidden,
            };
            lastDiscreteRef.current = nextView;
            setView(nextView);
          }

          const wallSec = (now - startWall) / 1000;
          const timeSec = isPlayingRef.current ? rawProgressMs / 1000 : wallSec * 0.25;
          const intensityScale = reducedMotionRef.current ? 0 : effectiveIntensityRef.current;
          const rawAudio = audioEngine.sample(
            dt,
            Math.max(0.25, vibeEnergyRef.current * Math.max(0.2, intensityScale)),
            trackIdRef.current,
            isPlayingRef.current && beatSyncRef.current && !reducedMotionRef.current
          );
          const audio = reducedMotionRef.current
            ? { ...rawAudio, beatPulse: 0, bass: 0, beatHit: false }
            : rawAudio;
          const prof = profileRef.current;
          const low = isLowPowerRef.current;
          const reduced = reducedMotionRef.current;

          // Update base canvas CSS rack-focus blur cleanly without re-render
          const blurPx = reduced ? 0 : tl.rackFocusBlur;
          baseCanvas.style.filter = blurPx > 0.25 ? `blur(${blurPx.toFixed(1)}px)` : 'none';

          // Render base scene by current shot
          if (tl.shot === 'chat' || tl.shot === 'card-lyrics') {
            renderLyricWallBackground(bCtx, w, h, timeSec, activeLines, prof, audio, 1, reduced);
          } else if (tl.shot === 'shatter') {
            // Cross-reveal World 3A behind shattering glass wall
            renderWorld3A(bCtx, w, h, timeSec, 0, prof, audio, low);
            if (tl.wallAlpha > 0.01) {
              renderLyricWallBackground(bCtx, w, h, timeSec, activeLines, prof, audio, tl.wallAlpha, reduced);
            }
            renderGlassShatterOverlay(
              fCtx,
              w,
              h,
              cardRectRef.current,
              tl.shatterProgress,
              shardsRef.current,
              prof,
              albumImgRef.current
            );
          } else if (tl.shot === 'world-3a') {
            renderWorld3A(bCtx, w, h, timeSec, tl.shotProgress, prof, audio, low);
          } else if (tl.shot === 'world-3b') {
            renderWorld3B(bCtx, w, h, timeSec, tl.shotProgress, prof, audio, low);
          } else if (tl.shot === 'world-3c') {
            renderWorld3C(bCtx, w, h, timeSec, tl.shotProgress, prof, audio, low);
          } else if (tl.shot === 'climax') {
            renderAct4Backdrop(bCtx, w, h, timeSec, tl.shotProgress, prof, audio, low);
            renderAct4ForegroundSilhouette(fCtx, w, h, timeSec, prof, audio);
          } else {
            renderAct5Shot(bCtx, w, h, tl.shot, timeSec, tl.shotProgress, prof, audio, low);
          }

          // Direct 60fps word-by-word illumination inside Act 2 glass card
          const lineP = computeExactLineProgress(
            curLine,
            isSyncedRef.current,
            lyricOffsetRef.current,
            activeLines.length
          );

          if (tl.shot === 'card-lyrics' && activeWordRefs.current.length > 0) {
            const count = activeWordRefs.current.length;
            const span = Math.max(0.01, count * lineP * 1.12);
            for (let i = 0; i < count; i++) {
              const el = activeWordRefs.current[i];
              if (!el) continue;
              const lit = Math.max(0, Math.min(1, span - i));
              el.style.opacity = (0.36 + lit * 0.64).toFixed(3);
              el.style.textShadow =
                lit > 0.25 ? `0 0 ${(14 * lit).toFixed(1)}px rgba(255,255,255,${(0.55 * lit).toFixed(2)})` : 'none';
            }
          }

          // Direct 60fps entrance glow / opacity on editorial typography & outro card
          if (editorialWrapRef.current) {
            const reveal = reduced ? 1 : Math.min(1, tl.shotProgress / 0.14);
            const fadeOut = tl.shotProgress > 0.9 ? Math.max(0, (1 - tl.shotProgress) / 0.1) : 1;
            const op = Math.min(reveal, fadeOut);
            editorialWrapRef.current.style.opacity = op.toFixed(3);
            editorialWrapRef.current.style.transform = `translate3d(0, ${((1 - reveal) * 14).toFixed(1)}px, 0)`;
          }

          if (outroWrapRef.current) {
            outroWrapRef.current.style.opacity = tl.outroBlend.toFixed(3);
            outroWrapRef.current.style.transform = `scale(${(0.95 + tl.outroBlend * 0.05).toFixed(3)})`;
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [isVisible, isInstrumentalGapRef]);

  // Reset active word refs whenever line changes
  const activeLine = lines[activeLineIndex] ?? null;
  const activeWords = useMemo(
    () => (activeLine?.text ?? '').split(/\s+/).filter(Boolean),
    [activeLine?.text]
  );
  activeWordRefs.current = activeWordRefs.current.slice(0, activeWords.length);

  // Visible 4-line window for Act 2 glass card (scrolling smoothly as activeIndex advances)
  const cardWindowLines = useMemo(() => {
    if (lines.length === 0) return [];
    const start = Math.min(Math.max(0, activeLineIndex), Math.max(0, lines.length - 1));
    return lines.slice(start, start + 4);
  }, [lines, activeLineIndex]);

  const formattedLyric = useMemo(
    () => formatCinematicLyric(activeLine?.text ?? track?.title ?? '', profile.seed, activeLineIndex),
    [activeLine?.text, track?.title, profile.seed, activeLineIndex]
  );

  const cg = profile.cardGrade;
  const showGlassCard = (view.act === 1 || view.act === 2) && !view.cardHidden;
  const isAct3Editorial =
    view.shot === 'world-3a' || view.shot === 'world-3b' || view.shot === 'world-3c';
  const isAct5Editorial =
    view.shot === 'neon-dual' || view.shot === 'neon-eye' || view.shot === 'neon-reflect';

  const cardContainerPadding = hideHud ? 'py-10' : 'pt-14 pb-32';

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden select-none bg-[#050103]"
    >
      {/* Layer 1: Base Procedural Scene Canvas */}
      <canvas
        ref={baseCanvasRef}
        className="absolute inset-0 block h-full w-full"
        style={{ transform: 'translateZ(0)', willChange: 'filter' }}
      />

      {/* Layer 2: Act 4 Giant Climax Title (sits BETWEEN flame backdrop and foreground silhouette!) */}
      {view.shot === 'climax' && track && (
        <div
          className={`pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center pb-20 ${
            hideHud ? 'px-6' : 'px-6 md:pl-56 md:pr-8'
          }`}
        >
          <div
            className="mb-1 text-center font-semibold uppercase tracking-[0.38em] text-white/90"
            style={{
              fontFamily: profile.fontPairing.kicker,
              fontSize: 'clamp(0.75rem, 1.5vw, 1.2rem)',
              textShadow: `0 2px 24px ${profile.climax.titleGlow}`,
            }}
          >
            {track.artist}
          </div>
          <h1
            className={`w-full text-center font-extrabold uppercase leading-[0.86] tracking-[-0.02em] ${
              track.title.length <= 12 ? 'whitespace-nowrap' : ''
            }`}
            style={{
              fontFamily: profile.fontPairing.marquee,
              fontSize:
                track.title.length <= 10
                  ? 'clamp(3.2rem, 10.2vw, 9rem)'
                  : 'clamp(2.6rem, 7.6vw, 6.8rem)',
              backgroundImage: `linear-gradient(180deg, ${profile.climax.titleTop} 0%, ${profile.climax.titleBottom} 100%)`,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: `drop-shadow(0 0 32px ${profile.climax.titleGlow})`,
            }}
          >
            {track.title}
          </h1>
        </div>
      )}

      {/* Layer 3: Act 1 & Act 2 Floating Frosted Glass Card */}
      {showGlassCard && (
        <div
          className={`absolute inset-0 z-20 flex items-center justify-center px-5 sm:px-8 ${cardContainerPadding}`}
        >
          <div
            ref={cardRef}
            className="relative flex w-full max-w-[540px] flex-col overflow-hidden rounded-[28px] p-5 sm:p-6 shadow-[0_32px_90px_rgba(0,0,0,0.72)] backdrop-blur-2xl"
            style={{
              minHeight: '300px',
              background: `linear-gradient(148deg, ${cg.cardTop} 0%, ${cg.cardBottom} 100%)`,
              border: `1px solid ${cg.cardBorder}`,
              boxShadow: `0 30px 90px -12px rgba(0,0,0,0.82), inset 0 1px 0 rgba(255,255,255,0.42), 0 0 60px -18px ${cg.accentGlow}`,
            }}
          >
            {/* Subtle top-left diagonal frosted glass specular sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full opacity-35 blur-2xl"
              style={{
                background: 'radial-gradient(circle, rgba(255,255,255,0.85) 0%, transparent 70%)',
              }}
            />

            {/* Card Header: Album art + Title + Artist - Album + Star + More */}
            <div className="relative z-10 flex items-center justify-between gap-3 pb-4">
              <div className="flex min-w-0 items-center gap-3.5">
                {track?.albumArtUrl ? (
                  <img
                    src={track.albumArtUrl}
                    alt={track.album}
                    className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-md ring-1 ring-white/25"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
                    <Disc3 className="h-5 w-5 text-white/80" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate font-sans text-base sm:text-[17px] font-bold leading-tight text-white">
                    {track?.title ?? 'Lyric Cinema'}
                  </div>
                  <div className="truncate font-sans text-xs sm:text-[13px] font-medium text-white/80">
                    {track ? `${track.artist}${track.album ? ` · ${track.album}` : ''}` : 'CLEFLYRIC'}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 text-white/85">
                <button
                  type="button"
                  aria-label={liked ? 'Remove from favorites' : 'Add to favorites'}
                  onClick={() => track && toggleLikeTrack(track.id)}
                  className="rounded-full p-1.5 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <Star className={`h-4 w-4 ${liked ? 'fill-white text-white' : ''}`} />
                </button>
                <span className="rounded-full p-1.5 opacity-80">
                  <MoreHorizontal className="h-4 w-4" />
                </span>
              </div>
            </div>

            {/* Card Body: Act 1 iMessage Chat Prologue OR Act 2 Synced Card Lyrics */}
            {view.act === 1 ? (
              <div
                className={`relative z-10 flex flex-1 flex-col justify-start gap-2.5 pt-2 transition-opacity duration-500 ${
                  view.chatStep === 7 ? 'opacity-0' : 'opacity-100'
                }`}
              >
                {/* Outgoing message bubble (right-aligned) */}
                {view.chatStep >= 1 && (
                  <div className="flex flex-col items-end gap-1">
                    <div
                      className="max-w-[82%] rounded-[20px] rounded-br-[6px] px-4 py-2 text-[15px] font-medium text-white shadow-lg"
                      style={{
                        background: `linear-gradient(135deg, ${cg.bubbleSentStart}, ${cg.bubbleSentEnd})`,
                        boxShadow: `0 6px 20px -4px ${cg.accentGlow}`,
                      }}
                    >
                      {profile.chatScript.outgoing}
                    </div>
                    {view.chatStep >= 2 && (
                      <span className="pr-1 text-[10px] font-medium text-white/60">
                        {profile.chatScript.receipt}
                      </span>
                    )}
                  </div>
                )}

                {/* Incoming typing indicator 1 */}
                {view.chatStep === 3 && (
                  <div className="flex items-start">
                    <div
                      className="inline-flex items-center gap-1 rounded-[18px] rounded-bl-[6px] px-4 py-3"
                      style={{ backgroundColor: cg.bubbleRecvBg }}
                    >
                      <span className="cinema-typing-dot h-2 w-2 rounded-full bg-white/80" />
                      <span className="cinema-typing-dot h-2 w-2 rounded-full bg-white/80 [animation-delay:0.16s]" />
                      <span className="cinema-typing-dot h-2 w-2 rounded-full bg-white/80 [animation-delay:0.32s]" />
                    </div>
                  </div>
                )}

                {/* Incoming reply 1 */}
                {view.chatStep >= 4 && (
                  <div className="flex items-start">
                    <div
                      className="max-w-[78%] rounded-[20px] rounded-bl-[6px] px-4 py-2 text-[15px] font-semibold text-white shadow-md backdrop-blur-md"
                      style={{ backgroundColor: cg.bubbleRecvBg }}
                    >
                      {profile.chatScript.reply1}
                    </div>
                  </div>
                )}

                {/* Incoming typing indicator 2 */}
                {view.chatStep === 5 && (
                  <div className="flex items-start">
                    <div
                      className="inline-flex items-center gap-1 rounded-[18px] rounded-bl-[6px] px-4 py-3"
                      style={{ backgroundColor: cg.bubbleRecvBg }}
                    >
                      <span className="cinema-typing-dot h-2 w-2 rounded-full bg-white/80" />
                      <span className="cinema-typing-dot h-2 w-2 rounded-full bg-white/80 [animation-delay:0.16s]" />
                      <span className="cinema-typing-dot h-2 w-2 rounded-full bg-white/80 [animation-delay:0.32s]" />
                    </div>
                  </div>
                )}

                {/* Incoming reply 2 */}
                {view.chatStep >= 6 && (
                  <div className="flex items-start">
                    <div
                      className="max-w-[78%] rounded-[20px] rounded-bl-[6px] px-4 py-2 text-[15px] font-semibold text-white shadow-md backdrop-blur-md"
                      style={{ backgroundColor: cg.bubbleRecvBg }}
                    >
                      {profile.chatScript.reply2}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="relative z-10 flex flex-1 flex-col justify-center gap-2.5 pt-1">
                {cardWindowLines.length === 0 ? (
                  <div className="py-8 text-center font-sans text-xl font-bold text-white/85">
                    {track?.title ?? 'Instrumental'}
                  </div>
                ) : (
                  cardWindowLines.map((line, i) => {
                    const isActive = i === 0;
                    const opacity = isActive ? 1 : Math.max(0.28, 0.56 - i * 0.12);
                    return (
                      <button
                        key={`${line.lineIndex}-${line.startMs}`}
                        type="button"
                        onClick={() => seekToLine(isSynced ? line.startMs : null)}
                        className="text-left font-sans leading-[1.22] transition-all duration-300 hover:opacity-100"
                        style={{
                          opacity,
                          fontSize: isActive ? 'clamp(1.32rem, 2.35vw, 1.72rem)' : 'clamp(1.12rem, 1.9vw, 1.4rem)',
                          fontWeight: isActive ? 800 : 700,
                        }}
                      >
                        {isActive ? (
                          <span className="inline-flex flex-wrap gap-x-[0.28em]">
                            {activeWords.map((word, wi) => (
                              <span
                                key={`${wi}-${word}`}
                                ref={(el) => {
                                  activeWordRefs.current[wi] = el;
                                }}
                                className="inline-block text-white will-change-[opacity]"
                                style={{ opacity: 0.4 }}
                              >
                                {word}
                              </span>
                            ))}
                          </span>
                        ) : (
                          <span className="text-white/90">{line.text}</span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Layer 4: Foreground Overlay Canvas (Delaunay Glass Shatter + Act 4 Foreground Silhouette) */}
      <canvas
        ref={fgCanvasRef}
        className="pointer-events-none absolute inset-0 z-30 block h-full w-full"
      />

      {/* Layer 5: Act 3 & Act 5 Editorial Mixed-Typography Lyrics */}
      {(isAct3Editorial || isAct5Editorial) && (formattedLyric.main || formattedLyric.scriptWord) && (
        <div
          ref={editorialWrapRef}
          className={`pointer-events-none absolute inset-0 z-40 flex pr-6 sm:pr-12 will-change-[opacity,transform] ${
            view.shot === 'world-3a'
              ? hideHud
                ? 'items-start justify-start pt-[20vh] pl-[10vw]'
                : 'items-start justify-start pt-[18vh] pl-6 md:pl-[280px]'
              : view.shot === 'world-3b'
                ? hideHud
                  ? 'items-end justify-center pb-[26vh] pl-6 sm:pl-12'
                  : 'items-end justify-center pb-[24vh] pl-6 md:pl-56'
                : view.shot === 'world-3c'
                  ? hideHud
                    ? 'items-start justify-center pt-[16vh] pl-6 sm:pl-12'
                    : 'items-start justify-center pt-[14vh] pl-6 md:pl-56'
                  : view.shot === 'neon-dual'
                    ? hideHud
                      ? 'items-center justify-start pl-[10vw] pb-16'
                      : 'items-center justify-start pl-6 md:pl-[280px] pb-20'
                    : view.shot === 'neon-eye'
                      ? hideHud
                        ? 'items-center justify-center pb-4 pl-6 sm:pl-12'
                        : 'items-center justify-center pb-8 pl-6 md:pl-52'
                      : hideHud
                        ? 'items-center justify-center pt-[8vh] pl-6 sm:pl-12'
                        : 'items-center justify-center pb-[10vh] pl-6 md:pl-56'
          }`}
        >
          {view.shot === 'neon-eye' ? (
            <div className="max-w-xl text-center">
              <p
                className="font-bold uppercase tracking-[0.22em] text-white"
                style={{
                  fontFamily: profile.fontPairing.kicker,
                  fontSize: 'clamp(0.95rem, 1.9vw, 1.45rem)',
                  textShadow: `0 0 22px ${profile.neon.textGlow}, 0 2px 10px rgba(0,0,0,0.85)`,
                }}
              >
                {activeLine?.text ?? track?.title}
              </p>
            </div>
          ) : view.shot === 'neon-reflect' ? (
            <div className="flex flex-col items-center text-center">
              <EditorialLyricBlock
                lyric={formattedLyric}
                profile={profile}
                glow={profile.neon.textGlow}
                align="center"
              />
              {/* True vertical blurred reflection */}
              <div
                aria-hidden="true"
                className="cinema-reflect-mask -mt-1 origin-top opacity-45 blur-[1.4px]"
                style={{ transform: 'scaleY(-0.85)' }}
              >
                <EditorialLyricBlock
                  lyric={formattedLyric}
                  profile={profile}
                  glow={profile.neon.textGlow}
                  align="center"
                />
              </div>
            </div>
          ) : (
            <div className="relative">
              {/* Vertical subtle kinetic echo behind neon-dual */}
              {view.shot === 'neon-dual' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-9 left-0 opacity-20 blur-[1px]"
                >
                  <EditorialLyricBlock
                    lyric={formattedLyric}
                    profile={profile}
                    glow={profile.neon.textGlow}
                    align="left"
                  />
                </div>
              )}
              <EditorialLyricBlock
                lyric={formattedLyric}
                profile={profile}
                glow={isAct5Editorial ? profile.neon.textGlow : 'rgba(255,255,255,0.48)'}
                align={view.shot === 'world-3a' || view.shot === 'neon-dual' ? 'left' : 'center'}
              />
            </div>
          )}
        </div>
      )}

      {/* Layer 6: Act 5D Calligraphic Script Outro Title Card */}
      {view.shot === 'neon-outro' && track && (
        <div
          ref={outroWrapRef}
          className={`pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center px-6 pb-20 text-center will-change-[opacity,transform] ${
            hideHud ? '' : 'md:pl-52'
          }`}
        >
          <div
            className="font-bold leading-none text-white"
            style={{
              fontFamily: profile.fontPairing.script,
              fontSize: 'clamp(3.2rem, 8.8vw, 6.4rem)',
              textShadow: `0 0 36px ${profile.neon.textGlow}, 0 4px 20px rgba(0,0,0,0.45)`,
            }}
          >
            {track.title}
          </div>
          <div
            className="mt-3 font-medium uppercase tracking-[0.42em] text-white/90"
            style={{
              fontFamily: profile.fontPairing.kicker,
              fontSize: 'clamp(0.7rem, 1.35vw, 1.05rem)',
              textShadow: `0 0 20px ${profile.neon.textGlow}`,
            }}
          >
            {track.artist}
          </div>
        </div>
      )}

      {/* Subtle cinematic vignette & film grain */}
      <div className="pointer-events-none absolute inset-0 z-50 cinematic-vignette opacity-45" />
      <div className="pointer-events-none absolute inset-0 z-50 film-grain opacity-40" />
    </div>
  );
});

interface EditorialLyricBlockProps {
  lyric: ReturnType<typeof formatCinematicLyric>;
  profile: ReturnType<typeof buildSongCinemaProfile>;
  glow: string;
  align: 'left' | 'center';
}

function EditorialLyricBlock({ lyric, profile, glow, align }: EditorialLyricBlockProps) {
  const alignClass = align === 'left' ? 'items-start text-left' : 'items-center text-center';
  const scriptStyle = {
    fontFamily: profile.fontPairing.script,
    fontSize: 'clamp(2.2rem, 5.2vw, 4.1rem)',
    textShadow: `0 0 28px ${glow}, 0 3px 16px rgba(0,0,0,0.5)`,
  };
  const kickerStyle = {
    fontFamily: profile.fontPairing.kicker,
    fontSize: 'clamp(0.7rem, 1.25vw, 1rem)',
    textShadow: `0 2px 14px rgba(0,0,0,0.65)`,
  };
  const mainStyle = {
    fontFamily: profile.fontPairing.display,
    fontSize: 'clamp(1.75rem, 4vw, 3.2rem)',
    textShadow: `0 0 26px ${glow}, 0 4px 18px rgba(0,0,0,0.62)`,
  };

  return (
    <div className={`flex flex-col ${alignClass} max-w-[min(78vw,780px)]`}>
      {lyric.scriptPosition === 'top' && lyric.scriptWord && (
        <span className="leading-[0.9] text-white" style={scriptStyle}>
          {lyric.scriptWord}
        </span>
      )}
      {lyric.kicker && (
        <span
          className="mt-1 font-semibold uppercase tracking-[0.26em] text-white/90"
          style={kickerStyle}
        >
          {lyric.kicker}
        </span>
      )}
      <div className={`flex flex-wrap items-baseline gap-x-3 leading-[0.98] ${align === 'center' ? 'justify-center' : ''}`}>
        {lyric.main && (
          <span className="font-extrabold uppercase tracking-[-0.015em] text-white" style={mainStyle}>
            {lyric.main}
          </span>
        )}
        {lyric.scriptPosition === 'inline-end' && lyric.scriptWord && (
          <span className="leading-[0.88] text-white" style={scriptStyle}>
            {lyric.scriptWord}
          </span>
        )}
      </div>
      {lyric.scriptPosition === 'bottom' && lyric.scriptWord && (
        <span className="-mt-1 leading-[0.92] text-white" style={scriptStyle}>
          {lyric.scriptWord}
        </span>
      )}
    </div>
  );
}
