import type { AudioFrame } from '@/utils/audioAnalyser';
import {
  type CinemaShot,
  mulberry32,
  type ShatterShard,
  type SongCinemaProfile,
} from '@/utils/cinemaProfile';
import type { TimedLine } from '@/utils/lyricTimeline';

export interface CardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean;
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return [255, 60, 120];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hexAlpha(hex: string, a: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r},${g},${b},${clamp(a, 0, 1).toFixed(3)})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// =========================================================================
// ACT 1 & 2 — Giant Scrolling Lyric Marquee Wall
// =========================================================================

export function renderLyricWallBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  lines: readonly TimedLine[],
  profile: SongCinemaProfile,
  audio: AudioFrame,
  fadeAlpha: number,
  reducedMotion: boolean
): void {
  if (fadeAlpha <= 0.005) return;

  ctx.save();
  ctx.globalAlpha = clamp(fadeAlpha, 0, 1);

  const g = profile.cardGrade;
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.05, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62);
  bg.addColorStop(0, g.bgMid);
  bg.addColorStop(0.58, g.bgDeep);
  bg.addColorStop(1, '#040103');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Beat-reactive ambient backlit glow behind card
  const pulse = reducedMotion ? 0 : audio.beatPulse * 0.22;
  const halo = ctx.createRadialGradient(w * 0.5, h * 0.46, 0, w * 0.5, h * 0.46, Math.max(w, h) * (0.48 + pulse * 0.14));
  halo.addColorStop(0, g.wallGlow);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.globalAlpha = clamp(fadeAlpha * (0.42 + pulse), 0, 1);
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = clamp(fadeAlpha, 0, 1);

  const fallbackPhrases = [
    'ALWAYS HERE',
    'LOST IN TIME',
    'WAITING IN THE DARK',
    'HOLD ON TIGHT',
    'MEMORIES REMAIN',
  ];
  const rowPhrases: string[] =
    lines.length > 0
      ? lines.slice(0, 18).map((l) => l.text.toUpperCase())
      : fallbackPhrases;

  const rowCount = 9;
  const fontSize = Math.max(46, Math.round(h / (rowCount * 0.82)));
  const rowH = (h * 1.18) / rowCount;

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  const tilt =
    profile.marqueeVariant === 'angled-poster'
      ? -0.095
      : profile.marqueeVariant === 'stacked-tilt'
        ? -0.045
        : -0.015;
  ctx.rotate(tilt);

  ctx.font = `700 ${fontSize}px ${profile.fontPairing.marquee}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const spanW = Math.hypot(w, h) * 1.15;
  const spanH = h * 1.24;

  for (let r = 0; r < rowCount; r++) {
    const dir = r % 2 === 0 ? 1 : -1;
    const phrase = rowPhrases[(r + (profile.seed % Math.max(1, rowPhrases.length))) % rowPhrases.length];
    const unit = `${phrase}   `;
    const unitW = Math.max(180, ctx.measureText(unit).width);
    const speed = reducedMotion ? 0 : (18 + (r % 3) * 11) * (1 + audio.bass * 0.25);
    const rawOffset = (timeSec * speed * dir + r * 143) % unitW;
    const startX = -spanW * 0.5 - unitW + (rawOffset < 0 ? rawOffset + unitW : rawOffset);
    const y = -spanH * 0.5 + (r + 0.5) * rowH;

    // Depth dimming: center rows brighter, top/bottom softer
    const distFromCenter = Math.abs(r - (rowCount - 1) / 2) / ((rowCount - 1) / 2);
    const rowAlpha = 0.26 + (1 - distFromCenter) * 0.34 + pulse * 0.2;

    if (profile.marqueeVariant === 'pulse-columns' && r % 3 === 1) {
      ctx.strokeStyle = hexAlpha(g.wallText, clamp(rowAlpha * 0.9, 0.14, 0.72));
      ctx.lineWidth = 2;
      for (let x = startX; x < spanW * 0.5 + unitW; x += unitW) {
        ctx.strokeText(unit, x, y);
      }
    } else {
      ctx.fillStyle = hexAlpha(g.wallText, clamp(rowAlpha, 0.14, 0.72));
      for (let x = startX; x < spanW * 0.5 + unitW; x += unitW) {
        ctx.fillText(unit, x, y);
      }
    }
  }
  ctx.restore();

  // Deep radial vignette for cinematic edge darkness
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.48,
    Math.min(w, h) * 0.18,
    w * 0.5,
    h * 0.5,
    Math.hypot(w, h) * 0.58
  );
  vig.addColorStop(0, 'rgba(0,0,0,0.08)');
  vig.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  vig.addColorStop(1, 'rgba(0,0,0,0.82)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();
}

// =========================================================================
// Shared Silhouette Helpers
// =========================================================================

function drawStandingBackSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  height: number,
  fill: string,
  rimColor: string,
  rimWidth = 2.4,
  sway = 0
): void {
  const s = height / 280;
  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(s, s);
  ctx.rotate(sway * 0.012);

  const traceBody = () => {
    // Natural softly contoured head & hair
    ctx.beginPath();
    ctx.ellipse(0, -252, 16, 20, -0.04, 0, Math.PI * 2);
    ctx.closePath();

    // Organic neck -> relaxed jacket shoulders -> flowing coat hem -> stance
    ctx.moveTo(-8, -233);
    ctx.bezierCurveTo(-11, -222, -26, -214, -39, -203);
    ctx.bezierCurveTo(-51, -193, -53, -162, -49, -124);
    ctx.bezierCurveTo(-47, -104, -44, -84, -40, -76);
    ctx.lineTo(-30, -74);
    ctx.bezierCurveTo(-30, -96, -28, -112, -25, -126);
    ctx.lineTo(-24, -42);
    ctx.lineTo(-17, 0);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-3, -64);
    ctx.lineTo(3, -64);
    ctx.lineTo(5, 0);
    ctx.lineTo(17, 0);
    ctx.lineTo(24, -42);
    ctx.lineTo(25, -126);
    ctx.bezierCurveTo(28, -112, 30, -96, 30, -74);
    ctx.lineTo(40, -76);
    ctx.bezierCurveTo(44, -84, 47, -104, 49, -124);
    ctx.bezierCurveTo(53, -162, 51, -193, 39, -203);
    ctx.bezierCurveTo(26, -214, 11, -222, 8, -233);
    ctx.closePath();
  };

  // Soft atmospheric backlight aura (fast, zero shadowBlur stall)
  if (rimWidth > 0) {
    ctx.save();
    for (const [scaleOff, alpha] of [
      [1.06, 0.16],
      [1.03, 0.28],
    ] as const) {
      ctx.save();
      ctx.translate(0, 12);
      ctx.scale(scaleOff, scaleOff * 0.99);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = rimColor;
      traceBody();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.fillStyle = fill;
  traceBody();
  ctx.fill();

  ctx.restore();
}

function drawGlowingSpiritSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  footY: number,
  height: number,
  coreColor: string,
  glowColor: string,
  sway = 0,
  hairLong = true
): void {
  const s = height / 280;
  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(s, s);
  ctx.rotate(sway * 0.012);

  const trace = () => {
    ctx.beginPath();
    if (hairLong) {
      // Head + softly draped long hair & slender shoulder line
      ctx.moveTo(0, -268);
      ctx.bezierCurveTo(18, -268, 24, -248, 22, -226);
      ctx.bezierCurveTo(26, -212, 31, -202, 34, -186);
      ctx.bezierCurveTo(39, -162, 42, -138, 39, -106);
      ctx.bezierCurveTo(37, -76, 34, -36, 32, 0);
      ctx.lineTo(-32, 0);
      ctx.bezierCurveTo(-34, -36, -37, -76, -39, -106);
      ctx.bezierCurveTo(-42, -138, -39, -162, -34, -186);
      ctx.bezierCurveTo(-31, -202, -26, -212, -22, -226);
      ctx.bezierCurveTo(-24, -248, -18, -268, 0, -268);
    } else {
      ctx.ellipse(0, -252, 16, 20, 0, 0, Math.PI * 2);
      ctx.moveTo(-36, -192);
      ctx.bezierCurveTo(-18, -218, 18, -218, 36, -192);
      ctx.lineTo(30, 0);
      ctx.lineTo(-30, 0);
    }
    ctx.closePath();
  };

  // Fast radial ambient glow behind spirit figure (replaces expensive shadowBlur: 68)
  const aura = ctx.createRadialGradient(0, -140, 12, 0, -135, 165);
  aura.addColorStop(0, hexAlpha(glowColor, 0.65));
  aura.addColorStop(0.5, hexAlpha(glowColor, 0.24));
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, -138, 165, 0, Math.PI * 2);
  ctx.fill();

  for (const [scaleOff, alpha] of [
    [1.14, 0.22],
    [1.06, 0.38],
  ] as const) {
    ctx.save();
    ctx.scale(scaleOff, scaleOff);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = glowColor;
    trace();
    ctx.fill();
    ctx.restore();
  }

  const grad = ctx.createLinearGradient(0, -270, 0, 0);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.45, coreColor);
  grad.addColorStop(0.85, hexAlpha(glowColor, 0.58));
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  trace();
  ctx.fill();

  ctx.restore();
}

function drawSeatedChairSilhouette(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  fill: string,
  rimColor: string
): void {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(scale, scale);

  // Subtle ambient backlight shadow under chair & person
  ctx.save();
  ctx.shadowColor = rimColor;
  ctx.shadowBlur = 16;
  ctx.fillStyle = fill;

  // Slender wooden chair profile
  ctx.fillRect(-18, -42, 3, 44);
  ctx.fillRect(14, -26, 3, 28);
  ctx.fillRect(-20, -29, 38, 4);
  ctx.fillRect(-20, -68, 3.5, 42);

  // Relaxed seated human silhouette gazing at horizon
  ctx.beginPath();
  ctx.ellipse(-2, -91, 9.5, 11.5, 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-12, -79);
  ctx.bezierCurveTo(-5, -83, 6, -77, 9, -62);
  ctx.bezierCurveTo(11, -50, 11, -38, 12, -30);
  ctx.lineTo(27, -26);
  ctx.quadraticCurveTo(32, -25, 32, -18);
  ctx.lineTo(31, 0);
  ctx.lineTo(23, 0);
  ctx.lineTo(21, -20);
  ctx.lineTo(-9, -23);
  ctx.bezierCurveTo(-12, -38, -14, -60, -12, -79);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function drawSoftCloudPuff(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  innerColor: string,
  midColor: string,
  alpha: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const grad = ctx.createRadialGradient(0, -0.18, 0.05, 0, 0, 1);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.42, hexAlpha(midColor, alpha * 0.65));
  grad.addColorStop(0.75, hexAlpha(midColor, alpha * 0.18));
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSoftCloudBank(
  ctx: CanvasRenderingContext2D,
  w: number,
  baseY: number,
  timeSec: number,
  seed: number,
  topColor: string,
  bottomColor: string,
  count: number,
  driftSpeed: number,
  alpha = 0.85
): void {
  const rand = mulberry32(seed);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const rawX = rand() * (w + 540) - 270;
    const x = ((rawX + timeSec * driftSpeed * (0.4 + rand() * 0.6)) % (w + 560)) - 280;
    const y = baseY + (rand() - 0.5) * 120;
    const rx = 120 + rand() * 200;
    const ry = 48 + rand() * 88;
    const localA = alpha * (0.55 + rand() * 0.45);
    // Main soft body
    drawSoftCloudPuff(ctx, x, y, rx, ry, hexAlpha(topColor, localA), bottomColor, localA);
    // Secondary cumulus dome above for organic cloud billow
    drawSoftCloudPuff(
      ctx,
      x + (rand() - 0.5) * rx * 0.55,
      y - ry * 0.28,
      rx * 0.62,
      ry * 0.72,
      hexAlpha(topColor, localA * 0.9),
      topColor,
      localA * 0.6
    );
  }
  ctx.restore();
}

// =========================================================================
// ACT 3A — Horizon Twilight & Procedural Biome + Standing Silhouette
// =========================================================================

export function renderWorld3A(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  shotProgress: number,
  profile: SongCinemaProfile,
  audio: AudioFrame,
  isLowPower: boolean
): void {
  const pal = profile.world3A;
  const horizonY = h * 0.62;
  const zoom = 1 + shotProgress * 0.055;

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(zoom, zoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.56, pal.skyMid);
  sky.addColorStop(1, pal.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(-30, -30, w + 60, h + 60);

  // Twinkling stars
  const rand = mulberry32(profile.seed ^ 0x3a001);
  const starCount = isLowPower ? 55 : 120;
  for (let i = 0; i < starCount; i++) {
    const sx = rand() * w;
    const sy = rand() * horizonY * 0.82;
    const sr = 0.6 + rand() * 1.9;
    const tw = 0.35 + 0.65 * Math.sin(timeSec * (1.5 + rand() * 2.5) + i * 2.1);
    ctx.fillStyle = hexAlpha(pal.starColor, tw * (0.9 - sy / horizonY * 0.5));
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Horizon radiant bloom
  const bloom = ctx.createRadialGradient(w * 0.52, horizonY, 0, w * 0.52, horizonY, Math.max(w, h) * 0.55);
  bloom.addColorStop(0, hexAlpha(pal.glow, 0.72 + audio.beatPulse * 0.14));
  bloom.addColorStop(0.45, hexAlpha(pal.skyHorizon, 0.35));
  bloom.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, w, h);

  // Procedural Biome terrain
  const biome = profile.landscapeBiome;
  if (biome === 'flower-meadow' || biome === 'desert-dunes') {
    const land = ctx.createLinearGradient(0, horizonY - 10, 0, h);
    land.addColorStop(0, pal.terrainFar);
    land.addColorStop(1, pal.terrainNear);
    ctx.fillStyle = land;
    ctx.beginPath();
    ctx.moveTo(-20, h + 20);
    for (let x = -20; x <= w + 20; x += 28) {
      const ridge =
        Math.sin(x * 0.0045 + profile.seed * 0.01) * (biome === 'desert-dunes' ? 32 : 14) +
        Math.cos(x * 0.011) * (biome === 'desert-dunes' ? 14 : 6);
      ctx.lineTo(x, horizonY + ridge);
    }
    ctx.lineTo(w + 20, h + 20);
    ctx.closePath();
    ctx.fill();

    if (biome === 'flower-meadow') {
      const fRand = mulberry32(profile.seed ^ 0xf10e);
      const count = isLowPower ? 140 : 320;
      for (let i = 0; i < count; i++) {
        const fx = fRand() * w;
        const depth = fRand();
        const fy = horizonY + depth * (h - horizonY) * 1.02;
        const sway = Math.sin(timeSec * 1.4 + fx * 0.02 + i) * (2 + depth * 6);
        const r = 1.5 + depth * 5.2;
        ctx.fillStyle = hexAlpha(i % 3 === 0 ? pal.glow : pal.accent, 0.35 + depth * 0.55);
        ctx.beginPath();
        ctx.ellipse(fx + sway, fy, r * 1.2, r * 0.72, sway * 0.04, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (biome === 'mirror-ocean') {
    const sea = ctx.createLinearGradient(0, horizonY, 0, h);
    sea.addColorStop(0, pal.skyHorizon);
    sea.addColorStop(0.28, pal.terrainFar);
    sea.addColorStop(1, pal.terrainNear);
    ctx.fillStyle = sea;
    ctx.fillRect(-20, horizonY, w + 40, h - horizonY + 40);

    // Shimmering specular water ripples
    const count = isLowPower ? 30 : 65;
    for (let i = 0; i < count; i++) {
      const ry = horizonY + ((i / count) ** 1.4) * (h - horizonY);
      const rw = 28 + (i / count) * 180 + Math.sin(timeSec * 2 + i) * 16;
      const rx = w * 0.52 + Math.sin(timeSec * 0.8 + i * 1.7) * 44;
      ctx.fillStyle = hexAlpha(pal.glow, 0.14 + (1 - i / count) * 0.32);
      ctx.fillRect(rx - rw * 0.5, ry, rw, 1.5 + (i / count) * 2.5);
    }
  } else if (biome === 'alpine-ridge') {
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = layer === 0 ? hexAlpha(pal.terrainFar, 0.65) : layer === 1 ? hexAlpha(pal.terrainNear, 0.84) : '#0b040a';
      ctx.beginPath();
      ctx.moveTo(-20, h + 20);
      const base = horizonY + layer * 34;
      for (let x = -20; x <= w + 40; x += 36) {
        const peak =
          Math.abs(Math.sin(x * 0.004 + layer * 2.1 + profile.seed)) * (95 - layer * 22) +
          Math.abs(Math.cos(x * 0.011 + layer)) * 28;
        ctx.lineTo(x, base - peak);
      }
      ctx.lineTo(w + 20, h + 20);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // rain-rooftop skyline
    ctx.fillStyle = pal.terrainNear;
    ctx.fillRect(-20, horizonY, w + 40, h - horizonY + 40);
    const bRand = mulberry32(profile.seed ^ 0xb10c);
    let bx = -10;
    while (bx < w + 40) {
      const bw = 38 + bRand() * 68;
      const bh = 40 + bRand() * 145;
      ctx.fillStyle = hexAlpha('#09040c', 0.88);
      ctx.fillRect(bx, horizonY - bh + 25, bw, bh + 40);
      // Warm distant windows
      for (let wy = horizonY - bh + 38; wy < horizonY + 10; wy += 16) {
        for (let wx = bx + 8; wx < bx + bw - 10; wx += 14) {
          if (bRand() > 0.58) {
            ctx.fillStyle = hexAlpha(pal.glow, 0.45);
            ctx.fillRect(wx, wy, 5, 8);
          }
        }
      }
      bx += bw + 4;
    }
    // Rain streaks
    const rCount = isLowPower ? 30 : 75;
    ctx.strokeStyle = hexAlpha(pal.rimLight, 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < rCount; i++) {
      const rx = ((i * 73 + timeSec * 120) % (w + 100)) - 50;
      const ry = ((i * 97 + timeSec * 720) % (h + 100)) - 50;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 10, ry + 34);
    }
    ctx.stroke();
  }

  // Backlit standing silhouette on right third
  drawStandingBackSilhouette(
    ctx,
    w * 0.77,
    h * 0.94,
    h * 0.54,
    'rgba(235, 210, 215, 0.9)',
    pal.rimLight,
    3,
    Math.sin(timeSec * 0.8)
  );
  // Subtle dark coat shadow over backlit rim for video-accurate ethereal look
  drawStandingBackSilhouette(
    ctx,
    w * 0.77 + 2,
    h * 0.94,
    h * 0.53,
    hexAlpha(pal.terrainNear, 0.35),
    'rgba(0,0,0,0)',
    0,
    Math.sin(timeSec * 0.8)
  );

  // Floating glowing motes
  const mCount = isLowPower ? 18 : 42;
  for (let i = 0; i < mCount; i++) {
    const mx = (rand() * w + timeSec * (10 + rand() * 14)) % w;
    const my = h - ((rand() * h + timeSec * (18 + rand() * 24)) % h);
    const mr = 1 + rand() * 2.4;
    ctx.fillStyle = hexAlpha(pal.glow, 0.45 + Math.sin(timeSec * 3 + i) * 0.25);
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// =========================================================================
// ACT 3B — Luminous Dreamscape Hilltop & Clouds
// =========================================================================

export function renderWorld3B(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  shotProgress: number,
  profile: SongCinemaProfile,
  audio: AudioFrame,
  isLowPower: boolean
): void {
  const pal = profile.world3B;
  const zoom = 1 + shotProgress * 0.05;

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(zoom, zoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.86);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.55, pal.skyMid);
  sky.addColorStop(1, pal.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(-30, -30, w + 60, h + 60);

  // Soft diagonal god-rays
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 4; i++) {
    const rx = w * (0.18 + i * 0.2);
    const grad = ctx.createLinearGradient(rx, 0, rx + 120, h * 0.85);
    grad.addColorStop(0, hexAlpha(pal.glow, 0.14 + audio.beatPulse * 0.06));
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(rx - 40, 0);
    ctx.lineTo(rx + 65, 0);
    ctx.lineTo(rx + 260, h);
    ctx.lineTo(rx + 60, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Layered fluffy sunlit cumulus clouds
  drawSoftCloudBank(
    ctx,
    w,
    h * 0.28,
    timeSec,
    profile.seed ^ 0x3b11,
    'rgba(255,255,255,0.92)',
    pal.skyHorizon,
    isLowPower ? 10 : 20,
    12,
    0.72
  );
  drawSoftCloudBank(
    ctx,
    w,
    h * 0.45,
    timeSec,
    profile.seed ^ 0x3b22,
    '#ffffff',
    pal.skyMid,
    isLowPower ? 8 : 16,
    8,
    0.45
  );

  // Hilltop crest / sky pier / floating frame
  const hillTopY = h * 0.52;
  if (profile.dreamscapeVariant === 'sky-pier') {
    ctx.fillStyle = hexAlpha(pal.terrainNear, 0.72);
    ctx.fillRect(0, h * 0.72, w, h * 0.35);
    ctx.fillStyle = '#1b161e';
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h);
    ctx.lineTo(w * 0.48, h * 0.6);
    ctx.lineTo(w * 0.52, h * 0.6);
    ctx.lineTo(w * 0.64, h);
    ctx.closePath();
    ctx.fill();
    drawStandingBackSilhouette(
      ctx,
      w * 0.5,
      h * 0.62,
      h * 0.22,
      '#141016',
      pal.rimLight,
      2,
      Math.sin(timeSec)
    );
  } else {
    const hill = ctx.createLinearGradient(0, hillTopY, 0, h);
    hill.addColorStop(0, pal.terrainFar);
    hill.addColorStop(0.45, pal.terrainNear);
    hill.addColorStop(1, '#0d140a');
    ctx.fillStyle = hill;
    ctx.beginPath();
    ctx.moveTo(-30, h + 30);
    ctx.bezierCurveTo(w * 0.16, h * 0.66, w * 0.34, hillTopY + 12, w * 0.5, hillTopY);
    ctx.bezierCurveTo(w * 0.66, hillTopY + 10, w * 0.82, h * 0.65, w + 30, h * 0.84);
    ctx.lineTo(w + 30, h + 30);
    ctx.closePath();
    ctx.fill();

    // Soft grass tufts & crest glow along rolling hill
    const gRand = mulberry32(profile.seed ^ 0x3b55);
    ctx.fillStyle = hexAlpha(pal.glow, 0.18);
    for (let i = 0; i < (isLowPower ? 18 : 38); i++) {
      const gx = w * (0.28 + gRand() * 0.44);
      const dx = (gx - w * 0.5) / (w * 0.25);
      const gy = hillTopY + dx * dx * 24;
      ctx.beginPath();
      ctx.arc(gx, gy, 2 + gRand() * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (profile.dreamscapeVariant === 'floating-frame') {
      ctx.strokeStyle = hexAlpha(pal.rimLight, 0.85);
      ctx.lineWidth = 4;
      ctx.strokeRect(w * 0.41, hillTopY - h * 0.25, w * 0.18, h * 0.26);
    }

    drawSeatedChairSilhouette(
      ctx,
      w * 0.5,
      hillTopY + 18,
      Math.min(1.5, h / 560),
      '#1a1612',
      pal.rimLight
    );
  }

  // Soft foreground bokeh wildflowers / petals
  const fRand = mulberry32(profile.seed ^ 0x3b88);
  const fCount = isLowPower ? 18 : 42;
  for (let i = 0; i < fCount; i++) {
    const fx = fRand() * w;
    const fy = h * 0.68 + fRand() * h * 0.34;
    const r = 8 + fRand() * 24;
    const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, r);
    const col = i % 3 === 0 ? pal.accent : i % 3 === 1 ? '#ffd873' : '#fff0f6';
    g.addColorStop(0, hexAlpha(col, 0.72));
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// =========================================================================
// ACT 3C — Rack-Focus Backlit Close-Up Silhouette Against Golden Clouds
// =========================================================================

export function renderWorld3C(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  shotProgress: number,
  profile: SongCinemaProfile,
  audio: AudioFrame,
  isLowPower: boolean
): void {
  const pal = profile.world3C;
  const zoom = 1 + shotProgress * 0.06;

  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.scale(zoom, zoom);
  ctx.translate(-w * 0.5, -h * 0.5);

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.55, pal.skyMid);
  sky.addColorStop(1, pal.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(-30, -30, w + 60, h + 60);

  // Backlit sun bloom behind shoulders
  const sun = ctx.createRadialGradient(w * 0.56, h * 0.64, 10, w * 0.56, h * 0.64, Math.max(w, h) * 0.52);
  sun.addColorStop(0, hexAlpha(pal.glow, 0.85 + audio.beatPulse * 0.1));
  sun.addColorStop(0.45, hexAlpha(pal.accent, 0.35));
  sun.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Dramatic backlit clouds
  drawSoftCloudBank(
    ctx,
    w,
    h * 0.38,
    timeSec,
    profile.seed ^ 0x3c12,
    hexAlpha(pal.glow, 0.92),
    pal.skyTop,
    isLowPower ? 12 : 24,
    10,
    0.72
  );
  drawSoftCloudBank(
    ctx,
    w,
    h * 0.64,
    timeSec,
    profile.seed ^ 0x3c44,
    hexAlpha(pal.skyHorizon, 0.85),
    pal.terrainFar,
    isLowPower ? 10 : 18,
    6,
    0.58
  );

  // Centered medium close-up backlit head-and-shoulders silhouette
  const cx = w * 0.52;
  const baseY = h * 1.02;
  const scale = Math.min(w, h) / 480;
  const breath = Math.sin(timeSec * 1.1) * 4;

  ctx.save();
  ctx.translate(cx, baseY + breath);
  ctx.scale(scale, scale);

  const traceBust = () => {
    ctx.beginPath();
    // Shoulders & hoodie/collar
    ctx.moveTo(-165, 20);
    ctx.bezierCurveTo(-155, -80, -138, -142, -96, -162);
    ctx.bezierCurveTo(-68, -176, -42, -184, -34, -206);
    // Neck + head tilted slightly down/away
    ctx.bezierCurveTo(-48, -220, -56, -246, -54, -276);
    ctx.bezierCurveTo(-52, -310, -28, -334, 4, -332);
    ctx.bezierCurveTo(36, -330, 56, -304, 58, -272);
    ctx.bezierCurveTo(60, -244, 50, -218, 38, -202);
    ctx.bezierCurveTo(50, -182, 76, -172, 108, -158);
    ctx.bezierCurveTo(148, -138, 166, -78, 174, 20);
    ctx.closePath();
  };

  // Soft atmospheric rim glow behind silhouette (no hard white cartoon line)
  ctx.save();
  ctx.shadowColor = pal.rimLight;
  ctx.shadowBlur = 42;
  ctx.fillStyle = hexAlpha(pal.rimLight, 0.55);
  traceBust();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#090708';
  traceBust();
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

// =========================================================================
// ACT 4 — Climax Drop: Volumetric Flames/Lightning/Eclipse + Foreground Silhouette
// =========================================================================

export function renderAct4Backdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  shotProgress: number,
  profile: SongCinemaProfile,
  audio: AudioFrame,
  isLowPower: boolean
): void {
  const pal = profile.climax;
  const variant = profile.climaxVariant;
  const pulse = audio.beatPulse;

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.62, 10, w * 0.5, h * 0.55, Math.hypot(w, h) * 0.65);
  bg.addColorStop(0, pal.bgMid);
  bg.addColorStop(0.55, pal.bgDeep);
  bg.addColorStop(1, '#040101');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  if (variant === 'inferno-flames') {
    // Rising turbulent flame wall behind giant title
    const layers = isLowPower ? 2 : 3;
    for (let layer = 0; layer < layers; layer++) {
      const col = layer === 0 ? pal.outer : layer === 1 ? pal.core : '#fff1a8';
      const baseH = h * (0.64 - layer * 0.14 + pulse * 0.08);
      const grad = ctx.createLinearGradient(0, h, 0, h - baseH);
      grad.addColorStop(0, hexAlpha(col, layer === 2 ? 0.62 : 0.86));
      grad.addColorStop(0.65, hexAlpha(pal.outer, 0.35));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-20, h + 20);
      const step = isLowPower ? 26 : 16;
      for (let x = -20; x <= w + 40; x += step) {
        const wave =
          Math.sin(x * 0.012 + timeSec * (3.8 + layer) + layer * 2.1) * 38 +
          Math.sin(x * 0.028 - timeSec * (5.2 + layer)) * 22 +
          Math.cos(x * 0.055 + timeSec * 7) * 10;
        const tongue =
          Math.pow(Math.abs(Math.sin(x * 0.0085 + layer * 1.4 + timeSec * 1.1)), 2) *
          (baseH * 0.42);
        ctx.lineTo(x, h - baseH * 0.48 - tongue + wave);
      }
      ctx.lineTo(w + 20, h + 20);
      ctx.closePath();
      ctx.fill();
    }
  } else if (variant === 'lightning-storm') {
    // Storm cloud glow + crackling lightning bolts
    drawSoftCloudBank(
      ctx,
      w,
      h * 0.25,
      timeSec,
      profile.seed ^ 0x41a,
      hexAlpha(pal.outer, 0.42),
      pal.bgDeep,
      isLowPower ? 10 : 18,
      20,
      0.8
    );
    const boltPhase = Math.floor(timeSec * 3.2);
    const bRand = mulberry32(profile.seed ^ boltPhase);
    const boltCount = pulse > 0.2 ? 3 : 1;
    for (let b = 0; b < boltCount; b++) {
      let bx = w * (0.2 + bRand() * 0.6);
      let by = 0;
      ctx.save();
      ctx.strokeStyle = hexAlpha(pal.core, 0.85);
      ctx.shadowColor = pal.outer;
      ctx.shadowBlur = 24;
      ctx.lineWidth = 3 - b * 0.6;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      while (by < h * 0.9) {
        bx += (bRand() - 0.5) * 72;
        by += 26 + bRand() * 34;
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
      ctx.restore();
    }
  } else if (variant === 'solar-eclipse') {
    const cx = w * 0.5;
    const cy = h * 0.46;
    const rad = Math.min(w, h) * (0.24 + pulse * 0.02);
    const corona = ctx.createRadialGradient(cx, cy, rad * 0.85, cx, cy, rad * 2.5);
    corona.addColorStop(0, '#fff7cc');
    corona.addColorStop(0.22, pal.core);
    corona.addColorStop(0.55, hexAlpha(pal.outer, 0.45));
    corona.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = corona;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#050101';
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // neon-smoke plumes
    drawSoftCloudBank(
      ctx,
      w,
      h * 0.56,
      timeSec,
      profile.seed ^ 0x45a,
      hexAlpha(pal.core, 0.65),
      pal.outer,
      isLowPower ? 12 : 24,
      28,
      0.85
    );
    drawSoftCloudBank(
      ctx,
      w,
      h * 0.34,
      timeSec,
      profile.seed ^ 0x45b,
      hexAlpha(pal.ember, 0.38),
      pal.bgMid,
      isLowPower ? 8 : 16,
      -20,
      0.7
    );
  }

  // Rising glowing embers / sparks
  const eRand = mulberry32(profile.seed ^ 0xe4b);
  const eCount = isLowPower ? 24 : 58;
  for (let i = 0; i < eCount; i++) {
    const speed = 45 + eRand() * 110;
    const ex = (eRand() * w + Math.sin(timeSec * 2 + i) * 35 + w) % w;
    const ey = h - ((eRand() * h + timeSec * speed + shotProgress * 80) % (h + 40));
    const er = 1 + eRand() * 2.8;
    ctx.fillStyle = hexAlpha(pal.ember, 0.55 + Math.sin(timeSec * 6 + i) * 0.35);
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function renderAct4ForegroundSilhouette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  profile: SongCinemaProfile,
  audio: AudioFrame
): void {
  const pal = profile.climax;
  const cx = w * 0.54;
  const baseY = h * 1.02;
  const scale = Math.min(w, h) / 460;
  const flicker = 0.72 + Math.sin(timeSec * 11) * 0.14 + audio.beatPulse * 0.2;

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(scale, scale);

  if (profile.silhouettePose === 'armchair') {
    const trace = () => {
      ctx.beginPath();
      // Dramatic high-back armchair + seated silhouette facing slightly left
      ctx.moveTo(-120, 20);
      ctx.lineTo(-126, -120);
      ctx.bezierCurveTo(-126, -160, -88, -172, -56, -158);
      // Person head & back leaning in chair
      ctx.bezierCurveTo(-48, -186, -48, -220, -24, -236);
      ctx.bezierCurveTo(-10, -252, -4, -276, 16, -278);
      ctx.bezierCurveTo(38, -280, 48, -254, 46, -230);
      ctx.bezierCurveTo(64, -214, 78, -180, 82, -138);
      ctx.lineTo(106, -130);
      ctx.bezierCurveTo(126, -122, 128, -80, 122, 20);
      ctx.closePath();
    };
    ctx.save();
    ctx.shadowColor = pal.rim;
    ctx.shadowBlur = 32;
    ctx.fillStyle = hexAlpha(pal.rim, flicker * 0.62);
    trace();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#060101';
    trace();
    ctx.fill();
  } else {
    drawStandingBackSilhouette(
      ctx,
      0,
      0,
      290,
      '#060101',
      hexAlpha(pal.rim, flicker),
      3.5,
      Math.sin(timeSec * 0.9)
    );
  }

  ctx.restore();
}

// =========================================================================
// ACT 5 — Neon Monochrome Ethereal Finale (Dual, Eye, Reflect, Outro)
// =========================================================================

function drawVerticalStardust(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  seed: number,
  color: string,
  count: number
): void {
  const rand = mulberry32(seed);
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const speed = 22 + rand() * 55;
    const y = (rand() * h + timeSec * speed) % (h + 60) - 30;
    if (i % 4 === 0) {
      // Vertical rain streak
      const len = 18 + rand() * 44;
      const g = ctx.createLinearGradient(x, y, x, y + len);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, hexAlpha(color, 0.45));
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    } else {
      ctx.fillStyle = hexAlpha(color, 0.4 + rand() * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + rand() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function renderMacroEye(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  timeSec: number,
  shotProgress: number,
  profile: SongCinemaProfile,
  audio: AudioFrame,
  isLowPower: boolean
): void {
  const n = profile.neon;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const eyeW = Math.min(w * 0.92, h * 1.62);
  const eyeH = eyeW * 0.44;
  const zoom = 1 + shotProgress * 0.05 + audio.beatPulse * 0.025;

  // Background vivid neon skin-tone silhouette base
  const bg = ctx.createRadialGradient(cx, cy, eyeH * 0.2, cx, cy, Math.hypot(w, h) * 0.62);
  bg.addColorStop(0, n.primary);
  bg.addColorStop(0.55, n.mid);
  bg.addColorStop(1, n.bgDeep);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(zoom, zoom);
  ctx.translate(-cx, -cy);

  const traceAlmond = () => {
    ctx.beginPath();
    ctx.moveTo(cx - eyeW * 0.5, cy + eyeH * 0.04);
    ctx.bezierCurveTo(
      cx - eyeW * 0.24,
      cy - eyeH * 0.62,
      cx + eyeW * 0.24,
      cy - eyeH * 0.62,
      cx + eyeW * 0.5,
      cy + eyeH * 0.02
    );
    ctx.bezierCurveTo(
      cx + eyeW * 0.24,
      cy + eyeH * 0.56,
      cx - eyeW * 0.24,
      cy + eyeH * 0.56,
      cx - eyeW * 0.5,
      cy + eyeH * 0.04
    );
    ctx.closePath();
  };

  // Eye socket outer shadow crease
  ctx.save();
  ctx.strokeStyle = hexAlpha(n.bgDeep, 0.72);
  ctx.lineWidth = 18;
  ctx.shadowColor = n.bgDeep;
  ctx.shadowBlur = 24;
  ctx.beginPath();
  ctx.moveTo(cx - eyeW * 0.56, cy - eyeH * 0.06);
  ctx.bezierCurveTo(
    cx - eyeW * 0.22,
    cy - eyeH * 0.85,
    cx + eyeW * 0.24,
    cy - eyeH * 0.82,
    cx + eyeW * 0.56,
    cy - eyeH * 0.08
  );
  ctx.stroke();
  ctx.restore();

  // Clip inside eye aperture
  ctx.save();
  traceAlmond();
  ctx.clip();

  // Sclera gradient tinted vividly in neon monochrome
  const sclera = ctx.createRadialGradient(cx, cy, eyeH * 0.25, cx, cy, eyeW * 0.52);
  sclera.addColorStop(0, n.spiritCore);
  sclera.addColorStop(0.55, n.hot);
  sclera.addColorStop(0.85, n.primary);
  sclera.addColorStop(1, n.irisOuter);
  ctx.fillStyle = sclera;
  ctx.fillRect(cx - eyeW * 0.52, cy - eyeH * 0.6, eyeW * 1.04, eyeH * 1.2);

  // Iris
  const irisR = eyeH * 0.49;
  const irisGrad = ctx.createRadialGradient(cx, cy, irisR * 0.2, cx, cy, irisR);
  irisGrad.addColorStop(0, n.spiritCore);
  irisGrad.addColorStop(0.32, n.irisInner);
  irisGrad.addColorStop(0.76, n.irisOuter);
  irisGrad.addColorStop(1, '#080006');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  // Procedural radial iris fibers
  const iRand = mulberry32(profile.seed ^ 0x5be1);
  const fiberCount = isLowPower ? 72 : 148;
  for (let i = 0; i < fiberCount; i++) {
    const a = (i / fiberCount) * Math.PI * 2 + (iRand() - 0.5) * 0.04;
    const r0 = irisR * (0.34 + iRand() * 0.08);
    const r1 = irisR * (0.82 + iRand() * 0.16);
    ctx.strokeStyle =
      i % 2 === 0
        ? hexAlpha(n.spiritCore, 0.22 + iRand() * 0.34)
        : hexAlpha(n.bgDeep, 0.2 + iRand() * 0.32);
    ctx.lineWidth = 0.8 + iRand() * 1.6;
    ctx.beginPath();
    if (profile.eyeIrisVariant === 'nebula') {
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.quadraticCurveTo(
        cx + Math.cos(a + 0.18) * ((r0 + r1) * 0.5),
        cy + Math.sin(a + 0.18) * ((r0 + r1) * 0.5),
        cx + Math.cos(a + 0.06) * r1,
        cy + Math.sin(a + 0.06) * r1
      );
    } else {
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    }
    ctx.stroke();
  }

  // Pattern accent rings
  if (profile.eyeIrisVariant === 'concentric' || profile.eyeIrisVariant === 'starburst') {
    ctx.strokeStyle = hexAlpha(n.hot, 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, irisR * 0.58, 0, Math.PI * 2);
    ctx.stroke();
  } else if (profile.eyeIrisVariant === 'crescent') {
    ctx.strokeStyle = hexAlpha('#ffffff', 0.65);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, irisR * 0.68, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();
  }

  // Dark limbal ring
  ctx.strokeStyle = '#070005';
  ctx.lineWidth = Math.max(4, irisR * 0.08);
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.96, 0, Math.PI * 2);
  ctx.stroke();

  // Beat-reactive velvety black pupil
  const pupilR = irisR * (0.4 + audio.beatPulse * 0.055);
  ctx.fillStyle = '#040003';
  ctx.beginPath();
  ctx.arc(cx, cy, pupilR, 0, Math.PI * 2);
  ctx.fill();

  // Soft glowing corneal window catchlights (fast, zero shadowBlur stall)
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(cx - irisR * 0.25, cy - irisR * 0.24, irisR * 0.14, irisR * 0.09, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.beginPath();
  ctx.ellipse(cx - irisR * 0.25, cy - irisR * 0.24, irisR * 0.088, irisR * 0.055, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.27, cy + irisR * 0.17, irisR * 0.036, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Upper eyelid shadow cast over top of eyeball
  const lidShadow = ctx.createLinearGradient(0, cy - eyeH * 0.56, 0, cy - eyeH * 0.04);
  lidShadow.addColorStop(0, 'rgba(6,0,5,0.92)');
  lidShadow.addColorStop(0.55, 'rgba(6,0,5,0.35)');
  lidShadow.addColorStop(1, 'rgba(6,0,5,0)');
  ctx.fillStyle = lidShadow;
  ctx.fillRect(cx - eyeW * 0.52, cy - eyeH * 0.6, eyeW * 1.04, eyeH * 0.56);

  // Subtle corner shading inside sclera (realistic spherical depth)
  const cornerL = ctx.createRadialGradient(cx - eyeW * 0.44, cy, 4, cx - eyeW * 0.44, cy, eyeW * 0.18);
  cornerL.addColorStop(0, hexAlpha(n.bgDeep, 0.72));
  cornerL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = cornerL;
  ctx.fillRect(cx - eyeW * 0.52, cy - eyeH * 0.5, eyeW * 0.3, eyeH);
  const cornerR = ctx.createRadialGradient(cx + eyeW * 0.44, cy, 4, cx + eyeW * 0.44, cy, eyeW * 0.18);
  cornerR.addColorStop(0, hexAlpha(n.bgDeep, 0.72));
  cornerR.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = cornerR;
  ctx.fillRect(cx + eyeW * 0.22, cy - eyeH * 0.5, eyeW * 0.3, eyeH);

  ctx.restore(); // end clip

  // Soft layered upper & lower lash-line shading (replaces harsh outline & heavy shadowBlur)
  ctx.save();
  ctx.lineCap = 'round';
  for (const [lw, alpha] of [
    [22, 0.2],
    [13, 0.42],
    [7, 0.88],
  ] as const) {
    ctx.strokeStyle = `rgba(6,0,4,${alpha})`;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(cx - eyeW * 0.5, cy + eyeH * 0.04);
    ctx.bezierCurveTo(
      cx - eyeW * 0.24,
      cy - eyeH * 0.62,
      cx + eyeW * 0.24,
      cy - eyeH * 0.62,
      cx + eyeW * 0.5,
      cy + eyeH * 0.02
    );
    ctx.stroke();
  }

  for (const [lw, alpha] of [
    [12, 0.18],
    [5, 0.55],
  ] as const) {
    ctx.strokeStyle = `rgba(6,0,4,${alpha})`;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(cx - eyeW * 0.48, cy + eyeH * 0.04);
    ctx.bezierCurveTo(
      cx - eyeW * 0.24,
      cy + eyeH * 0.56,
      cx + eyeW * 0.24,
      cy + eyeH * 0.56,
      cx + eyeW * 0.48,
      cy + eyeH * 0.02
    );
    ctx.stroke();
  }
  ctx.restore();

  // Natural curved tapered eyelashes fanning UP and OUT from the exact upper Bezier lid curve
  const lashCount = isLowPower ? 22 : 44;
  ctx.fillStyle = 'rgba(6,0,4,0.88)';
  for (let i = 0; i < lashCount; i++) {
    const t = 0.06 + (i / (lashCount - 1)) * 0.88;
    const mt = 1 - t;
    // Exact cubic Bezier point on upper eyelid edge
    const p0x = cx - eyeW * 0.5;
    const p0y = cy + eyeH * 0.04;
    const p1x = cx - eyeW * 0.24;
    const p1y = cy - eyeH * 0.62;
    const p2x = cx + eyeW * 0.24;
    const p2y = cy - eyeH * 0.62;
    const p3x = cx + eyeW * 0.5;
    const p3y = cy + eyeH * 0.02;

    const lx = mt ** 3 * p0x + 3 * mt ** 2 * t * p1x + 3 * mt * t ** 2 * p2x + t ** 3 * p3x;
    const ly = mt ** 3 * p0y + 3 * mt ** 2 * t * p1y + 3 * mt * t ** 2 * p2y + t ** 3 * p3y;

    const arch = Math.sin(t * Math.PI);
    const len = (22 + arch * 44) * (0.78 + Math.sin(i * 5.7) * 0.22);
    const fan = (t - 0.48) * 1.45;
    const tipX = lx + fan * len * 0.95;
    const tipY = ly - len * (0.72 + arch * 0.28);
    const ctrlX = lx + fan * len * 0.28;
    const ctrlY = ly - len * 0.52;
    const baseHalf = 2.4 + arch * 1.4;

    ctx.beginPath();
    ctx.moveTo(lx - baseHalf, ly + 1);
    ctx.quadraticCurveTo(ctrlX - 0.4, ctrlY, tipX, tipY);
    ctx.quadraticCurveTo(ctrlX + 0.4, ctrlY, lx + baseHalf, ly + 1);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();

  // Deep atmospheric vignette around eye frame
  const eyeVig = ctx.createRadialGradient(cx, cy, eyeH * 0.48, cx, cy, Math.hypot(w, h) * 0.56);
  eyeVig.addColorStop(0, 'rgba(0,0,0,0)');
  eyeVig.addColorStop(0.68, hexAlpha(n.bgDeep, 0.35));
  eyeVig.addColorStop(1, hexAlpha(n.bgDeep, 0.9));
  ctx.fillStyle = eyeVig;
  ctx.fillRect(0, 0, w, h);

  // Floating monochrome stardust overlay
  drawVerticalStardust(ctx, w, h, timeSec, profile.seed ^ 0x5be9, n.spiritCore, isLowPower ? 24 : 58);
}

export function renderAct5Shot(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shot: CinemaShot,
  timeSec: number,
  shotProgress: number,
  profile: SongCinemaProfile,
  audio: AudioFrame,
  isLowPower: boolean
): void {
  const n = profile.neon;

  if (shot === 'neon-eye') {
    renderMacroEye(ctx, w, h, timeSec, shotProgress, profile, audio, isLowPower);
    return;
  }

  // Deep vivid neon backdrop
  const bg = ctx.createRadialGradient(
    w * (shot === 'neon-dual' ? 0.72 : 0.42),
    h * (shot === 'neon-outro' ? 0.35 : 0.48),
    10,
    w * 0.5,
    h * 0.5,
    Math.hypot(w, h) * 0.68
  );
  bg.addColorStop(0, n.hot);
  bg.addColorStop(0.32, n.primary);
  bg.addColorStop(0.7, n.mid);
  bg.addColorStop(1, n.bgDeep);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  if (shot === 'neon-dual') {
    // Soft vertical atmospheric bloom behind right spirit silhouette
    const halo = ctx.createRadialGradient(w * 0.72, h * 0.55, 10, w * 0.72, h * 0.55, Math.min(w, h) * 0.55);
    halo.addColorStop(0, hexAlpha(n.spiritCore, 0.75 + audio.beatPulse * 0.15));
    halo.addColorStop(0.55, hexAlpha(n.primary, 0.25));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, w, h);

    // Dark shadow silhouette on left
    drawStandingBackSilhouette(
      ctx,
      w * 0.22,
      h * 1.03,
      h * 0.88,
      'rgba(6, 0, 5, 0.94)',
      hexAlpha(n.primary, 0.5),
      2.5,
      Math.sin(timeSec * 0.7)
    );
    // Glowing radiant spirit silhouette on right
    drawGlowingSpiritSilhouette(
      ctx,
      w * 0.74,
      h * 0.98,
      h * 0.76,
      n.spiritCore,
      n.primary,
      Math.sin(timeSec * 0.9 + 1),
      true
    );
    drawVerticalStardust(ctx, w, h, timeSec, profile.seed ^ 0x5a01, n.spiritCore, isLowPower ? 30 : 75);
    return;
  }

  if (shot === 'neon-reflect') {
    // Ethereal mist & horizon glow
    drawSoftCloudBank(
      ctx,
      w,
      h * 0.62,
      timeSec,
      profile.seed ^ 0x5c1,
      hexAlpha(n.spiritCore, 0.48),
      n.primary,
      isLowPower ? 8 : 16,
      10,
      0.55
    );
    // Horizon bench rail
    ctx.fillStyle = hexAlpha('#180010', 0.68);
    ctx.fillRect(0, h * 0.78, w, h * 0.25);
    ctx.fillStyle = hexAlpha(n.spiritCore, 0.55);
    ctx.fillRect(0, h * 0.78, w, 2.5);

    // Glowing spirit silhouette on left-center + dark silhouette on right-center
    drawGlowingSpiritSilhouette(
      ctx,
      w * 0.36,
      h * 0.82,
      h * 0.64,
      n.spiritCore,
      n.primary,
      Math.sin(timeSec * 0.8),
      true
    );
    drawStandingBackSilhouette(
      ctx,
      w * 0.66,
      h * 0.84,
      h * 0.62,
      '#0b0007',
      hexAlpha(n.hot, 0.62),
      2.2,
      Math.sin(timeSec * 0.8 + 1.2)
    );

    drawVerticalStardust(ctx, w, h, timeSec, profile.seed ^ 0x5c09, n.spiritCore, isLowPower ? 28 : 68);
    return;
  }

  // neon-outro — swirling neon nebula clouds + diagonal shooting stars
  drawSoftCloudBank(
    ctx,
    w,
    h * 0.36,
    timeSec,
    profile.seed ^ 0x5d11,
    hexAlpha(n.spiritCore, 0.68),
    n.primary,
    isLowPower ? 12 : 24,
    24,
    0.78
  );
  drawSoftCloudBank(
    ctx,
    w,
    h * 0.68,
    timeSec,
    profile.seed ^ 0x5d22,
    hexAlpha(n.hot, 0.45),
    n.mid,
    isLowPower ? 10 : 18,
    -16,
    0.65
  );
  drawVerticalStardust(ctx, w, h, timeSec, profile.seed ^ 0x5d33, n.spiritCore, isLowPower ? 24 : 60);

  // Diagonal shooting stars
  const starCount = isLowPower ? 2 : 4;
  for (let i = 0; i < starCount; i++) {
    const cycle = (timeSec * 0.65 + i * 0.43) % 1;
    const sx = w * (0.2 + i * 0.22) + cycle * 260;
    const sy = h * (0.1 + (i % 2) * 0.22) + cycle * 110;
    const g = ctx.createLinearGradient(sx, sy, sx - 130, sy - 54);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, hexAlpha(n.spiritCore, 0.6));
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 130, sy - 54);
    ctx.stroke();
  }
}

// =========================================================================
// ACT 2 -> 3 SIGNATURE DELAUNAY TRIANGULAR GLASS SHATTER OVERLAY
// =========================================================================

export function renderGlassShatterOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cardRect: CardRect,
  shatterProgress: number,
  shards: readonly ShatterShard[],
  profile: SongCinemaProfile,
  albumImg: HTMLImageElement | null
): void {
  if (shatterProgress <= 0 || cardRect.w < 20 || cardRect.h < 20) return;

  const p = clamp(shatterProgress, 0, 1);
  const g = profile.cardGrade;

  ctx.save();

  // Phase 1 (0 .. 0.38): Glowing Delaunay triangular crack wireframe spreading across card
  if (p < 0.38) {
    const crackT = p / 0.38;
    const r = Math.min(28, cardRect.w * 0.06);
    ctx.save();
    drawRoundedRectPath(ctx, cardRect.x, cardRect.y, cardRect.w, cardRect.h, r);
    ctx.clip();

    // Subtle flash tint building right before burst
    if (crackT > 0.72) {
      const flash = ((crackT - 0.72) / 0.28) * 0.22;
      ctx.fillStyle = `rgba(255,255,255,${flash.toFixed(3)})`;
      ctx.fillRect(cardRect.x, cardRect.y, cardRect.w, cardRect.h);
    }

    ctx.lineJoin = 'round';
    for (const s of shards) {
      if (s.crackOrder > crackT * 1.15) continue;
      const localAlpha = clamp((crackT * 1.15 - s.crackOrder) / 0.25, 0, 1);
      const p0x = cardRect.x + s.pts[0].x * cardRect.w;
      const p0y = cardRect.y + s.pts[0].y * cardRect.h;
      const p1x = cardRect.x + s.pts[1].x * cardRect.w;
      const p1y = cardRect.y + s.pts[1].y * cardRect.h;
      const p2x = cardRect.x + s.pts[2].x * cardRect.w;
      const p2y = cardRect.y + s.pts[2].y * cardRect.h;

      // Subtle facet specular sheen
      ctx.fillStyle = `rgba(255,245,240,${(localAlpha * 0.09 * s.glint).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(p0x, p0y);
      ctx.lineTo(p1x, p1y);
      ctx.lineTo(p2x, p2y);
      ctx.closePath();
      ctx.fill();

      // Glowing crisp crack edge
      ctx.strokeStyle = hexAlpha(g.shardTint, localAlpha * 0.92);
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
    return;
  }

  // Phase 2 (0.38 .. 1.0): Full 2.5D triangular shard explosion across viewport
  const burstT = clamp((p - 0.38) / 0.62, 0, 1);
  const eased = 1 - (1 - burstT) ** 2.2;
  const fade = clamp(1 - Math.max(0, burstT - 0.45) / 0.55, 0, 1);
  const maxTravel = Math.hypot(w, h) * 0.55;

  for (const s of shards) {
    const cx0 = cardRect.x + s.cx * cardRect.w;
    const cy0 = cardRect.y + s.cy * cardRect.h;
    const tx = cx0 + s.vx * maxTravel * eased;
    const ty = cy0 + s.vy * maxTravel * eased + burstT * burstT * 140;
    const rot = s.vr * eased;
    const scaleX = Math.max(0.18, Math.abs(Math.cos(s.tiltSpeed * burstT * 1.4)));
    const scale = (1 - burstT * 0.28);

    ctx.save();
    ctx.globalAlpha = fade * s.alpha;
    ctx.translate(tx, ty);
    ctx.rotate(rot);
    ctx.scale(scale * scaleX, scale);

    ctx.beginPath();
    ctx.moveTo((s.pts[0].x - s.cx) * cardRect.w, (s.pts[0].y - s.cy) * cardRect.h);
    ctx.lineTo((s.pts[1].x - s.cx) * cardRect.w, (s.pts[1].y - s.cy) * cardRect.h);
    ctx.lineTo((s.pts[2].x - s.cx) * cardRect.w, (s.pts[2].y - s.cy) * cardRect.h);
    ctx.closePath();

    // Tinted dark frosted glass fill
    const fillGrad = ctx.createLinearGradient(-40, -40, 40, 40);
    fillGrad.addColorStop(0, g.cardTop);
    fillGrad.addColorStop(1, g.cardBottom);
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Subtle album art color glint on top-left corner shards
    if (s.hasAlbumGlint && albumImg && albumImg.complete && albumImg.naturalWidth > 0) {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = fade * 0.55;
      ctx.drawImage(
        albumImg,
        -s.cx * cardRect.w + 18,
        -s.cy * cardRect.h + 18,
        64,
        64
      );
      ctx.restore();
    }

    // Specular edge glint
    ctx.strokeStyle = hexAlpha(g.shardTint, 0.92 * fade);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();
  }

  // Trailing white fracture sparks near card center
  if (burstT < 0.7) {
    const sparkFade = clamp(1 - burstT / 0.7, 0, 1);
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${(sparkFade * 0.6).toFixed(3)})`;
    ctx.lineWidth = 1;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + profile.seed * 0.01;
      const r0 = 30 + burstT * 120;
      const r1 = r0 + 55 + (i % 3) * 35;
      ctx.beginPath();
      ctx.moveTo(cardRect.x + cardRect.w * 0.5 + Math.cos(a) * r0, cardRect.y + cardRect.h * 0.5 + Math.sin(a) * r0);
      ctx.lineTo(cardRect.x + cardRect.w * 0.5 + Math.cos(a + 0.08) * r1, cardRect.y + cardRect.h * 0.5 + Math.sin(a + 0.08) * r1);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}
