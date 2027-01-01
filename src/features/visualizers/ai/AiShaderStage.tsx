import { memo, useEffect, useRef } from 'react';
import type { AiActPalette, PerformanceMode } from '@/types/cleflyric';
import { audioEngine } from '@/utils/audioAnalyser';

const VERT_SRC = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return fallback;
  const n = Number.parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export interface AiShaderStageProps {
  fragmentShader: string;
  palette: AiActPalette;
  energy: number;
  trackId?: string;
  isPlaying: boolean;
  reducedMotion: boolean;
  performanceMode: PerformanceMode;
  onCompileError?: (reason: string) => void;
}

export const AiShaderStage = memo(function AiShaderStage({
  fragmentShader,
  palette,
  energy,
  trackId,
  isPlaying,
  reducedMotion,
  performanceMode,
  onCompileError,
}: AiShaderStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveRef = useRef({
    palette,
    energy,
    trackId,
    isPlaying,
    reducedMotion,
    performanceMode,
    onCompileError,
  });
  liveRef.current = {
    palette,
    energy,
    trackId,
    isPlaying,
    reducedMotion,
    performanceMode,
    onCompileError,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', {
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
    });
    if (!gl) {
      liveRef.current.onCompileError?.('WebGL context unavailable.');
      return;
    }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return { shader: null, log: 'Failed to allocate shader.' };
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(sh) || 'GLSL compile error.';
        gl.deleteShader(sh);
        return { shader: null, log };
      }
      return { shader: sh, log: '' };
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    if (!vs.shader) {
      liveRef.current.onCompileError?.(vs.log);
      return;
    }
    const fs = compile(gl.FRAGMENT_SHADER, fragmentShader);
    if (!fs.shader) {
      gl.deleteShader(vs.shader);
      liveRef.current.onCompileError?.(fs.log);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      gl.deleteShader(vs.shader);
      gl.deleteShader(fs.shader);
      liveRef.current.onCompileError?.('Failed to create WebGL program.');
      return;
    }
    gl.attachShader(prog, vs.shader);
    gl.attachShader(prog, fs.shader);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog) || 'GLSL link error.';
      gl.deleteProgram(prog);
      gl.deleteShader(vs.shader);
      gl.deleteShader(fs.shader);
      liveRef.current.onCompileError?.(log);
      return;
    }

    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(prog, 'aPos');
    if (aPos >= 0) {
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    }

    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uBass = gl.getUniformLocation(prog, 'uBass');
    const uMid = gl.getUniformLocation(prog, 'uMid');
    const uHigh = gl.getUniformLocation(prog, 'uHigh');
    const uBeat = gl.getUniformLocation(prog, 'uBeat');
    const uBg = gl.getUniformLocation(prog, 'uBg');
    const uPrimary = gl.getUniformLocation(prog, 'uPrimary');
    const uSecondary = gl.getUniformLocation(prog, 'uSecondary');
    const uAccent = gl.getUniformLocation(prog, 'uAccent');
    const uHighlight = gl.getUniformLocation(prog, 'uHighlight');

    const curBg = hexToRgb(liveRef.current.palette.bg, [0.02, 0.015, 0.04]);
    const curPrimary = hexToRgb(liveRef.current.palette.primary, [0.55, 0.36, 0.96]);
    const curSecondary = hexToRgb(liveRef.current.palette.secondary, [0.12, 0.1, 0.3]);
    const curAccent = hexToRgb(liveRef.current.palette.accent, [0.22, 0.74, 0.97]);
    const curHighlight = hexToRgb(liveRef.current.palette.highlight, [0.99, 0.95, 0.78]);

    const lerp3 = (c: [number, number, number], t: [number, number, number], k: number) => {
      c[0] += (t[0] - c[0]) * k;
      c[1] += (t[1] - c[1]) * k;
      c[2] += (t[2] - c[2]) * k;
    };

    const resize = () => {
      const mode = liveRef.current.performanceMode;
      const scale =
        mode === 'low' ? 0.65 : mode === 'balanced' ? 0.85 : Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.max(1, Math.floor(canvas.clientWidth * scale));
      const h = Math.max(1, Math.floor(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    let rafId = 0;
    let last = performance.now();
    let elapsed = 12.4 + Math.random() * 40;
    let smoothBass = 0.2;
    let smoothMid = 0.2;
    let smoothHigh = 0.2;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const cur = liveRef.current;

      if (document.visibilityState !== 'hidden') {
        elapsed += dt * (cur.reducedMotion ? 0.35 : cur.isPlaying ? 1.0 : 0.45);
        const audio = audioEngine.sample(dt, cur.energy, cur.trackId, cur.isPlaying);
        const sm = Math.min(1, dt * 8);
        smoothBass += (audio.bass - smoothBass) * sm;
        smoothMid += (audio.mid - smoothMid) * sm;
        smoothHigh += (audio.high - smoothHigh) * sm;

        const ck = Math.min(1, dt * 3);
        lerp3(curBg, hexToRgb(cur.palette.bg, curBg), ck);
        lerp3(curPrimary, hexToRgb(cur.palette.primary, curPrimary), ck);
        lerp3(curSecondary, hexToRgb(cur.palette.secondary, curSecondary), ck);
        lerp3(curAccent, hexToRgb(cur.palette.accent, curAccent), ck);
        lerp3(curHighlight, hexToRgb(cur.palette.highlight, curHighlight), ck);

        if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height);
        if (uTime) gl.uniform1f(uTime, elapsed);
        if (uBass) gl.uniform1f(uBass, cur.isPlaying ? smoothBass : 0.12);
        if (uMid) gl.uniform1f(uMid, cur.isPlaying ? smoothMid : 0.1);
        if (uHigh) gl.uniform1f(uHigh, cur.isPlaying ? smoothHigh : 0.08);
        if (uBeat) gl.uniform1f(uBeat, cur.isPlaying && !cur.reducedMotion ? audio.beatPulse : 0);
        if (uBg) gl.uniform3f(uBg, curBg[0], curBg[1], curBg[2]);
        if (uPrimary) gl.uniform3f(uPrimary, curPrimary[0], curPrimary[1], curPrimary[2]);
        if (uSecondary) gl.uniform3f(uSecondary, curSecondary[0], curSecondary[1], curSecondary[2]);
        if (uAccent) gl.uniform3f(uAccent, curAccent[0], curAccent[1], curAccent[2]);
        if (uHighlight) gl.uniform3f(uHighlight, curHighlight[0], curHighlight[1], curHighlight[2]);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      gl.deleteBuffer(buf);
      gl.deleteShader(vs.shader);
      gl.deleteShader(fs.shader);
      gl.deleteProgram(prog);
    };
  }, [fragmentShader]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Live AI Generated GLSL Shader"
      className="absolute inset-0 block h-full w-full"
    />
  );
});
