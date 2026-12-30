/**
 * Lightweight WebGL1 volumetric fluid-light renderer for Spatial Type.
 * Renders at 0.55x resolution with bilinear upscale + hash dithering so
 * dark gradients stay completely banding-free at 60/120Hz with <0.2ms/frame cost.
 * Automatically falls back to smooth Canvas2D if WebGL is unavailable.
 */

export interface AuraFrameUniforms {
  timeSec: number;
  width: number;
  height: number;
  panX: number;
  panY: number;
  focusX: number; // normalized 0..1 screen coords
  focusY: number; // normalized 0..1 screen coords
  bg1: [number, number, number]; // 0..1 RGB
  bg2: [number, number, number]; // 0..1 RGB
  colorA: [number, number, number]; // 0..1 RGB (primary aura)
  colorB: [number, number, number]; // 0..1 RGB (secondary counter-aura)
  colorC: [number, number, number]; // 0..1 RGB (chorus/downbeat bloom)
  bass: number;
  mid: number;
  high: number;
  beat: number;
  downbeat: number;
  chorus: number;
  gap: number;
  swirl: number;
  moteStyle: number; // 0 none, 1 dust, 2 embers, 3 bokeh, 4 rain shimmer
  lowPerf: boolean;
}

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
varying vec2 vUv;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uPan;
uniform vec2 uFocus;
uniform vec3 uBg1;
uniform vec3 uBg2;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform float uBass;
uniform float uMid;
uniform float uHigh;
uniform float uBeat;
uniform float uDownbeat;
uniform float uChorus;
uniform float uGap;
uniform float uSwirl;
uniform float uMoteStyle;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    v += amp * noise(p);
    p = rot * p * 2.02 + vec2(13.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

void main() {
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  vec2 focus = (vec2(uFocus.x, 1.0 - uFocus.y) - 0.5) * vec2(aspect, 1.0);

  // Smooth domain-warped volumetric drift following camera parallax
  vec2 panUv = uPan * 0.00034;
  float t = uTime * (0.085 + uSwirl * 0.045);
  vec2 warpCoord = p * (1.25 + uSwirl * 0.25) + panUv;
  float n1 = fbm(warpCoord + vec2(t * 0.9, -t * 0.5));
  float n2 = fbm(warpCoord * 1.15 - vec2(t * 0.65, t * 0.45) + n1 * (0.85 + uMid * 0.55));
  float cloud = smoothstep(0.12, 0.88, n2);

  // Deep song-tinted atmospheric base
  vec3 col = mix(uBg2, uBg1, clamp(uv.y * 0.85 + n1 * 0.22, 0.0, 1.0));

  // Primary orbiting warm/cool volumetric wash (broad organic velvet mist)
  vec2 lobeA = vec2(
    sin(uTime * 0.21) * 0.26 * aspect,
    cos(uTime * 0.17) * 0.18
  ) - panUv * 0.55;
  float dA = length((p - lobeA) * vec2(0.82, 1.02));
  float washA = exp(-dA * dA * (1.75 - uBass * 0.28)) * (0.34 + cloud * 0.44);

  // Secondary counter-glow lobe
  vec2 lobeB = vec2(
    0.28 * aspect + cos(uTime * 0.16 + 1.5) * 0.22,
    -0.08 + sin(uTime * 0.14 + 0.8) * 0.16
  ) + panUv * 0.35;
  float dB = length((p - lobeB) * vec2(0.88, 1.02));
  float washB = exp(-dB * dB * (1.9 - uMid * 0.26)) * (0.28 + (1.0 - cloud) * 0.38);

  // Dynamic chorus bloom color smoothly morphs spotlight from primary -> vivid chorus accent
  vec3 activeSpotColor = mix(uColorA, uColorC, clamp(uChorus * 0.82 + uDownbeat * 0.42, 0.0, 1.0));

  // Backlit vocal projector: moody velvet halo + rich saturated inner glow shining through frosted glass
  vec2 fDelta = (p - focus) * vec2(0.88, 1.18);
  float dF = length(fDelta);
  float spotRadius = 2.65 - uBass * 0.48 - uBeat * 0.32 - uChorus * 0.26;
  float vocalSpot = exp(-dF * dF * max(1.35, spotRadius));
  float vocalCore = exp(-dF * dF * max(3.8, 5.8 - uBeat * 1.4 - uBass * 1.0));
  float spotEnergy = (0.30 + uBass * 0.21 + uBeat * 0.15 + uDownbeat * 0.13 + uChorus * 0.12)
                   * (1.0 - uGap * 0.26);

  col += uColorA * washA * (0.14 + uMid * 0.07 + uBass * 0.05);
  col += uColorB * washB * (0.10 + uMid * 0.06);
  col += activeSpotColor * vocalSpot * spotEnergy;
  col += activeSpotColor * vocalCore * (0.09 + uBeat * 0.11 + uBass * 0.08);

  // Silky bar-downbeat radial light wave expanding from the vocal focus
  float waveR = (1.0 - uDownbeat) * 1.05;
  float waveRing = exp(-pow((dF - waveR) * 4.8, 2.0)) * uDownbeat * (0.09 + uChorus * 0.06);
  col += uColorC * waveRing;

  // Dramatic chorus downbeat edge glow
  float downGlow = (uDownbeat * 0.08 + uChorus * 0.045) * exp(-length(p * vec2(0.75, 1.1)) * 1.65);
  col += uColorC * downGlow;

  // Subtle GPU procedural atmospheric motes (skipped if moteStyle < 0.5)
  if (uMoteStyle > 0.5) {
    float shimmer = 0.0;
    if (uMoteStyle < 1.5) {
      // Fine starlight dust
      vec2 gv = uv * vec2(26.0 * aspect, 18.0) + vec2(uTime * 0.18, -uTime * 0.12);
      vec2 cell = floor(gv);
      vec2 f = fract(gv) - 0.5;
      float r = hash21(cell);
      if (r > 0.76) {
        vec2 off = vec2(hash21(cell + 1.3), hash21(cell + 7.1)) - 0.5;
        float dist = length(f - off * 0.6);
        float tw = 0.5 + 0.5 * sin(uTime * (1.8 + r * 2.4) + r * 40.0);
        shimmer = smoothstep(0.09, 0.0, dist) * tw * (0.08 + uHigh * 0.14);
      }
      col += mix(vec3(1.0), uColorC, 0.35) * shimmer;
    } else if (uMoteStyle < 2.5) {
      // Rising warm embers
      vec2 gv = uv * vec2(18.0 * aspect, 12.0) + vec2(sin(uTime * 0.5) * 0.25, -uTime * 0.75);
      vec2 cell = floor(gv);
      vec2 f = fract(gv) - 0.5;
      float r = hash21(cell);
      if (r > 0.72) {
        vec2 off = vec2(hash21(cell + 3.1), hash21(cell + 5.4)) - 0.5;
        float dist = length(f - off * 0.55);
        shimmer = smoothstep(0.11, 0.0, dist) * (0.14 + uHigh * 0.18 + uBeat * 0.08);
      }
      col += uColorC * shimmer;
    } else if (uMoteStyle < 3.5) {
      // Soft atmospheric bokeh orbs
      vec2 gv = uv * vec2(7.0 * aspect, 4.5) + vec2(uTime * 0.04, -uTime * 0.03);
      vec2 cell = floor(gv);
      vec2 f = fract(gv) - 0.5;
      float r = hash21(cell);
      if (r > 0.55) {
        vec2 off = vec2(hash21(cell + 2.7), hash21(cell + 9.2)) - 0.5;
        float dist = length(f - off * 0.45);
        float tw = 0.6 + 0.4 * sin(uTime * 0.8 + r * 19.0);
        shimmer = smoothstep(0.42, 0.05, dist) * tw * (0.035 + uMid * 0.04);
      }
      col += mix(uColorB, uColorC, 0.5) * shimmer;
    } else {
      // Soft rain shimmer streaks
      vec2 gv = uv * vec2(44.0 * aspect, 8.0) + vec2(uv.y * 1.4 + uTime * 0.25, uTime * 2.4);
      vec2 cell = floor(gv);
      vec2 f = fract(gv);
      float r = hash21(cell);
      if (r > 0.78) {
        float streak = smoothstep(0.12, 0.0, abs(f.x - 0.5)) * smoothstep(0.0, 0.35, f.y) * smoothstep(1.0, 0.55, f.y);
        shimmer = streak * (0.045 + uHigh * 0.075);
      }
      col += vec3(0.82, 0.90, 1.0) * shimmer;
    }
  }

  // Deep OLED cinema edge vignette for high-contrast frosted-glass typography
  float vig = smoothstep(1.16, 0.14, length(p * vec2(0.84, 1.08)));
  col *= mix(0.08, 1.0, vig);

  // Luminance-preserving soft filmic roll-off: preserves deep velvet saturation,
  // eliminates pastel whiteout and flat clipped spotlight edges across every palette
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float softLum = (lum * 0.92) / (1.0 + lum * 0.58);
  col *= softLum / max(0.0001, lum);
  col = col / (1.0 + col * 0.28);

  // Subtle hash dither eliminates 8-bit dark gradient banding
  col += (hash21(gl_FragCoord.xy + uTime * 0.13) - 0.5) * (1.5 / 255.0);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export class SpatialAuraRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private locs: Record<string, WebGLUniformLocation | null> = {};
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.initWebGL();
    if (!this.gl) {
      this.ctx2d = canvas.getContext('2d', { alpha: false });
    }
  }

  private initWebGL(): void {
    try {
      const gl = this.canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      if (!gl) return;

      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        return;
      }

      const program = gl.createProgram();
      if (!program) return;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        return;
      }

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, 'aPos');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      gl.useProgram(program);

      const names = [
        'uTime',
        'uResolution',
        'uPan',
        'uFocus',
        'uBg1',
        'uBg2',
        'uColorA',
        'uColorB',
        'uColorC',
        'uBass',
        'uMid',
        'uHigh',
        'uBeat',
        'uDownbeat',
        'uChorus',
        'uGap',
        'uSwirl',
        'uMoteStyle',
      ];
      for (const name of names) {
        this.locs[name] = gl.getUniformLocation(program, name);
      }

      this.gl = gl;
      this.program = program;
      this.buffer = buffer;
    } catch {
      this.gl = null;
    }
  }

  render(u: AuraFrameUniforms): void {
    if (this.disposed) return;
    const scale = u.lowPerf ? 0.4 : 0.55;
    const tw = Math.max(2, Math.round(u.width * scale));
    const th = Math.max(2, Math.round(u.height * scale));
    if (this.canvas.width !== tw || this.canvas.height !== th) {
      this.canvas.width = tw;
      this.canvas.height = th;
    }

    const gl = this.gl;
    if (gl && this.program) {
      gl.viewport(0, 0, tw, th);
      gl.uniform1f(this.locs.uTime, u.timeSec);
      gl.uniform2f(this.locs.uResolution, tw, th);
      gl.uniform2f(this.locs.uPan, u.panX, u.panY);
      gl.uniform2f(this.locs.uFocus, u.focusX, u.focusY);
      gl.uniform3f(this.locs.uBg1, u.bg1[0], u.bg1[1], u.bg1[2]);
      gl.uniform3f(this.locs.uBg2, u.bg2[0], u.bg2[1], u.bg2[2]);
      gl.uniform3f(this.locs.uColorA, u.colorA[0], u.colorA[1], u.colorA[2]);
      gl.uniform3f(this.locs.uColorB, u.colorB[0], u.colorB[1], u.colorB[2]);
      gl.uniform3f(this.locs.uColorC, u.colorC[0], u.colorC[1], u.colorC[2]);
      gl.uniform1f(this.locs.uBass, u.bass);
      gl.uniform1f(this.locs.uMid, u.mid);
      gl.uniform1f(this.locs.uHigh, u.high);
      gl.uniform1f(this.locs.uBeat, u.beat);
      gl.uniform1f(this.locs.uDownbeat, u.downbeat);
      gl.uniform1f(this.locs.uChorus, u.chorus);
      gl.uniform1f(this.locs.uGap, u.gap);
      gl.uniform1f(this.locs.uSwirl, u.swirl);
      gl.uniform1f(this.locs.uMoteStyle, u.lowPerf ? 0 : u.moteStyle);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    // Minimal Canvas2D fallback if WebGL is unavailable
    const ctx = this.ctx2d;
    if (!ctx) return;
    const toByte = (c: [number, number, number]) =>
      `${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}`;
    const bg = ctx.createLinearGradient(0, 0, tw, th);
    bg.addColorStop(0, `rgb(${toByte(u.bg1)})`);
    bg.addColorStop(1, `rgb(${toByte(u.bg2)})`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, tw, th);

    const fx = u.focusX * tw;
    const fy = u.focusY * th;
    const r = Math.max(tw, th) * (0.48 + u.bass * 0.08);
    const spot = ctx.createRadialGradient(fx, fy, 0, fx, fy, r);
    const mixCol: [number, number, number] = [
      u.colorA[0] * (1 - u.chorus * 0.7) + u.colorC[0] * (u.chorus * 0.7),
      u.colorA[1] * (1 - u.chorus * 0.7) + u.colorC[1] * (u.chorus * 0.7),
      u.colorA[2] * (1 - u.chorus * 0.7) + u.colorC[2] * (u.chorus * 0.7),
    ];
    spot.addColorStop(0, `rgba(${toByte(mixCol)}, ${(0.22 + u.bass * 0.12).toFixed(3)})`);
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, tw, th);
  }

  dispose(): void {
    this.disposed = true;
    const gl = this.gl;
    if (gl) {
      if (this.buffer) gl.deleteBuffer(this.buffer);
      if (this.program) gl.deleteProgram(this.program);
      this.buffer = null;
      this.program = null;
      this.gl = null;
    }
    this.ctx2d = null;
  }
}
