import type { ArtworkPalette } from '@/types/cleflyric';
import type { AudioFrame } from '@/utils/audioAnalyser';

interface AmbientParticle {
  angle: number;
  radius: number;
  speed: number;
  size: number;
  phase: number;
  hueSlot: 0 | 1 | 2;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const norm =
    clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(norm, 16);
  if (!Number.isFinite(n)) return [139, 92, 246];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbaOf(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/**
 * Instant 0ms audio-reactive procedural backdrop shown while Gemini generates a bespoke
 * visualizer, when no API key is configured, or if quota is temporarily paused.
 */
export class GenesisFallbackRenderer {
  private particles: AmbientParticle[] = [];
  private smoothBass = 0;
  private smoothEnergy = 0.25;

  constructor() {
    for (let i = 0; i < 84; i++) {
      const seed = (i * 2654435761) >>> 0;
      this.particles.push({
        angle: ((seed % 3600) / 3600) * Math.PI * 2,
        radius: 0.14 + (((seed >>> 8) % 1000) / 1000) * 0.44,
        speed: (0.08 + (((seed >>> 16) % 1000) / 1000) * 0.22) * (i % 2 === 0 ? 1 : -1),
        size: 1.1 + (((seed >>> 22) % 100) / 100) * 2.8,
        phase: ((seed >>> 4) % 628) / 100,
        hueSlot: (i % 3) as 0 | 1 | 2,
      });
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    dt: number,
    palette: ArtworkPalette,
    audio: AudioFrame,
    isGenerating: boolean,
    intensity: number
  ): void {
    const primary = hexToRgbTuple(palette.primary || '#8B5CF6');
    const secondary = hexToRgbTuple(palette.secondary || '#312E81');
    const accent = hexToRgbTuple(palette.accent || '#38BDF8');
    const bg = hexToRgbTuple(palette.background || '#05040A');

    this.smoothBass += (audio.bass - this.smoothBass) * Math.min(1, dt * 10);
    this.smoothEnergy += (audio.energy - this.smoothEnergy) * Math.min(1, dt * 6);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const minDim = Math.min(w, h);
    const pulse = (audio.beatPulse * 0.65 + this.smoothBass * 0.55) * intensity;

    // Deep tinted obsidian canvas
    ctx.fillStyle = `rgb(${Math.round(bg[0] * 0.65)},${Math.round(bg[1] * 0.65)},${Math.round(bg[2] * 0.72)})`;
    ctx.fillRect(0, 0, w, h);

    // Three orbiting atmospheric color clouds
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const clouds: Array<{ rgb: [number, number, number]; ox: number; oy: number; r: number; a: number }> = [
      {
        rgb: primary,
        ox: Math.cos(time * 0.24) * w * 0.18,
        oy: Math.sin(time * 0.19) * h * 0.16,
        r: minDim * (0.58 + pulse * 0.14),
        a: 0.24 + this.smoothEnergy * 0.12,
      },
      {
        rgb: accent,
        ox: Math.cos(time * 0.18 + 2.1) * w * 0.24,
        oy: Math.sin(time * 0.26 + 1.2) * h * 0.18,
        r: minDim * (0.5 + audio.high * 0.12),
        a: 0.18 + audio.mid * 0.1,
      },
      {
        rgb: secondary,
        ox: Math.cos(time * 0.15 + 4.3) * w * 0.2,
        oy: Math.sin(time * 0.21 + 3.5) * h * 0.2,
        r: minDim * 0.62,
        a: 0.2,
      },
    ];

    for (const c of clouds) {
      const grad = ctx.createRadialGradient(cx + c.ox, cy + c.oy, 0, cx + c.ox, cy + c.oy, c.r);
      grad.addColorStop(0, rgbaOf(c.rgb, c.a));
      grad.addColorStop(0.55, rgbaOf(c.rgb, c.a * 0.25));
      grad.addColorStop(1, rgbaOf(c.rgb, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Flowing harmonic ribbons reactive to the 64-band spectrum
    const ribbonCount = 3;
    for (let r = 0; r < ribbonCount; r++) {
      const rgb = r === 0 ? primary : r === 1 ? accent : [248, 250, 252] as [number, number, number];
      ctx.beginPath();
      const steps = 64;
      const baseY = cy + (r - 1) * minDim * 0.09;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = u * w;
        const bandVal = (audio.bands[Math.min(63, i)] || 0) / 255;
        const env = Math.sin(u * Math.PI);
        const wave =
          Math.sin(u * 5.2 + time * (0.85 + r * 0.28) + r * 1.4) * minDim * 0.045 +
          Math.cos(u * 10.4 - time * 1.3 + r) * minDim * 0.02 * (0.4 + audio.mid) +
          (bandVal - 0.25) * minDim * 0.14 * intensity;
        const y = baseY + wave * env;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rgbaOf(rgb, 0.22 + this.smoothEnergy * 0.26);
      ctx.lineWidth = r === 2 ? 1.15 : 2.1;
      ctx.stroke();
    }

    // Subtle generative scanning ring while AI is crafting a song's universe
    const ringRadius = minDim * (0.24 + pulse * 0.035);
    ctx.beginPath();
    ctx.arc(cx, cy, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = rgbaOf(accent, isGenerating ? 0.28 + Math.sin(time * 4) * 0.12 : 0.14);
    ctx.lineWidth = 1.25;
    ctx.stroke();

    if (isGenerating) {
      const arcStart = time * 1.75;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRadius + 8, arcStart, arcStart + Math.PI * 0.65);
      ctx.strokeStyle = rgbaOf(primary, 0.72);
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Orbital luminous motes
    const colors: Array<[number, number, number]> = [primary, accent, [255, 255, 255]];
    for (const p of this.particles) {
      p.angle += p.speed * dt * (0.45 + this.smoothEnergy * 1.1 + (isGenerating ? 0.5 : 0));
      const rad = minDim * p.radius * (1 + Math.sin(time * 0.8 + p.phase) * 0.08 + pulse * 0.07);
      const px = cx + Math.cos(p.angle) * rad * (w / Math.max(1, minDim) * 0.82);
      const py = cy + Math.sin(p.angle) * rad;
      const alpha = 0.22 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.8 + p.phase));
      ctx.fillStyle = rgbaOf(colors[p.hueSlot], alpha);
      ctx.beginPath();
      ctx.arc(px, py, p.size * (0.9 + pulse * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Cinematic vignette
    const vig = ctx.createRadialGradient(cx, cy, minDim * 0.22, cx, cy, Math.hypot(cx, cy) * 1.05);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(3,2,7,0.68)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}
