import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useCleflyricStore } from '@/store/useCleflyricStore';
import type { ArtworkPalette, SakuraTimeMode } from '@/types/cleflyric';
import { audioEngine } from '@/utils/audioAnalyser';
import { resolveSakuraTimeMode } from '@/utils/sakuraMood';
import { resolveThemeAsset } from '@/utils/themeAssets';
import {
  createSinglePetalTexture,
  createSoftBokehPetalTexture,
} from '../sakura/sakuraTextures';

interface SakuraSceneProps {
  palette: ArtworkPalette;
  intensity: number;
  isPlaying: boolean;
  reducedMotion: boolean;
  lowPerformance: boolean;
  beatSync?: boolean;
  energy?: number;
  trackId?: string;
  particleDensity?: number;
  sakuraMode?: SakuraTimeMode;
}

const IMAGE_ASPECT = 16 / 9;

// Exact camera-projected coordinates from Blender 5.3.0 (Stillwater.blend, 30mm @ (0,-34,2.05))
const HERO_WATERLINE_V = 0.451;
const BG_HORIZON_V = 0.482;
const LANTERN_UV: [number, number] = [0.55333, 0.50246];
const MOON_UV: [number, number] = [0.75923, 0.85989];
const CANOPY_CENTER_UV: [number, number] = [0.5, 0.642];
const TRUNK_BASE_UV: [number, number] = [0.5, 0.489];

const STILLWATER_VERT = /* glsl */ `
  varying vec2 vScreenUv;
  void main() {
    vScreenUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

const STILLWATER_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uBgDay;
  uniform sampler2D uBgNight;
  uniform sampler2D uHeroDay;
  uniform sampler2D uHeroNight;
  uniform vec2 uResolution;
  uniform float uImageAspect;
  uniform float uTime;
  uniform float uNightMix;
  uniform float uBeat;
  uniform float uBass;
  uniform float uWind;
  uniform float uMotion;
  uniform float uZoom;
  uniform vec2 uPan;
  varying vec2 vScreenUv;

  const float HERO_WATERLINE_V = ${HERO_WATERLINE_V.toFixed(4)};
  const float BG_HORIZON_V = ${BG_HORIZON_V.toFixed(4)};
  const vec2 LANTERN_UV = vec2(${LANTERN_UV[0].toFixed(5)}, ${LANTERN_UV[1].toFixed(5)});
  const vec2 MOON_UV = vec2(${MOON_UV[0].toFixed(5)}, ${MOON_UV[1].toFixed(5)});
  const vec2 CANOPY_CENTER = vec2(${CANOPY_CENTER_UV[0].toFixed(4)}, ${CANOPY_CENTER_UV[1].toFixed(4)});
  const vec2 TRUNK_BASE = vec2(${TRUNK_BASE_UV[0].toFixed(4)}, ${TRUNK_BASE_UV[1].toFixed(4)});

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.06;
      a *= 0.5;
    }
    return v;
  }

  vec2 coverUv(vec2 screenUv, vec2 res, float imgAspect) {
    float screenAspect = res.x / max(1.0, res.y);
    vec2 uv = screenUv - 0.5;
    if (screenAspect > imgAspect) {
      uv.y *= imgAspect / screenAspect;
    } else {
      uv.x *= screenAspect / imgAspect;
    }
    return uv + 0.5;
  }

  float ellipseMask(vec2 uv, vec2 center, vec2 radii, float feather) {
    vec2 d = (uv - center) / radii;
    return 1.0 - smoothstep(1.0 - feather, 1.0 + feather, length(d));
  }

  float rippleRing(vec2 uv, vec2 center, float t, float speed, float maxR, float width) {
    vec2 d = (uv - center) * vec2(1.0, 3.8);
    float dist = length(d);
    float ph = fract(t * speed);
    float r = ph * maxR;
    float band = exp(-pow((dist - r) / width, 2.0));
    return band * (1.0 - ph) * smoothstep(0.0, 0.14, ph);
  }

  // Perspective-projected traveling wave heightfield for genuinely flowing mountain-lake water
  float waveHeight(vec2 uv, float depth, float t, float wind) {
    float perspY = pow(max(0.001, depth), 0.72) * 26.0;
    float flowX = uv.x * 9.0;
    // Rolling swells flowing steadily toward viewer + gentle cross-breeze drift
    float w1 = sin(perspY * 1.45 - t * 1.55 + flowX * 0.65);
    float w2 = sin(perspY * 2.4 - t * 2.25 - flowX * 1.15 + 1.4);
    float w3 = sin(perspY * 4.6 - t * 3.1 + sin(flowX * 2.3 + t * 0.45) * 1.6);
    float w4 = cos(perspY * 8.2 - t * 3.9 + flowX * 3.6);
    // Traveling wind-gust bands gliding left-to-right across the lake
    float gust = 0.58 + 0.52 * fbm(vec2(uv.x * 4.2 - t * 0.22, perspY * 0.55 - t * 0.36));
    return (w1 * 0.42 + w2 * 0.28 + w3 * 0.19 + w4 * 0.11) * gust * wind;
  }

  float starSparkle(vec2 uv, float scale, float threshold, float t) {
    vec2 g = uv * scale;
    vec2 id = floor(g);
    vec2 gv = fract(g) - 0.5;
    float r = hash(id);
    if (r < threshold) return 0.0;
    vec2 off = vec2(hash(id + 7.3), hash(id + 19.1)) - 0.5;
    float d = length(gv - off * 0.45);
    float tw = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * (1.3 + r * 2.6) + r * 43.0), 2.0);
    return exp(-d * 18.0) * tw;
  }

  vec3 sampleBg(vec2 uv) {
    vec2 cUv = clamp(uv, vec2(0.001), vec2(0.999));
    vec3 dayBg = texture2D(uBgDay, cUv).rgb;
    vec3 nightBg = texture2D(uBgNight, cUv).rgb;
    vec3 bg = mix(dayBg, nightBg, uNightMix);
    // Soft warm dusk glow mid-transition
    float dusk = sin(uNightMix * 3.14159265);
    float band = exp(-pow((uv.y - (BG_HORIZON_V + 0.06)) * 4.8, 2.0));
    bg += vec3(0.28, 0.11, 0.09) * dusk * band * 0.65;
    return bg;
  }

  vec4 sampleHero(vec2 uv, float swayAmp) {
    // Organic breeze sway applied only to outer blossom canopy (trunk & island stay solid!)
    float canopyMask = ellipseMask(uv, CANOPY_CENTER, vec2(0.21, 0.16), 0.36);
    float trunkLock = ellipseMask(uv, TRUNK_BASE, vec2(0.065, 0.09), 0.5);
    float shoreLock = smoothstep(HERO_WATERLINE_V + 0.03, HERO_WATERLINE_V + 0.12, uv.y);
    float swayW = canopyMask * (1.0 - trunkLock) * shoreLock * swayAmp;
    vec2 sway = vec2(
      sin(uTime * 0.92 + uv.y * 12.0 + uv.x * 8.0) * 0.0018 + sin(uTime * 1.55 + uv.x * 16.0) * 0.0006,
      cos(uTime * 0.72 + uv.x * 9.0) * 0.0007
    ) * swayW;
    vec2 hUv = clamp(uv + sway, vec2(0.001), vec2(0.999));
    vec4 hDay = texture2D(uHeroDay, hUv);
    vec4 hNight = texture2D(uHeroNight, hUv);
    return mix(hDay, hNight, uNightMix);
  }

  void main() {
    vec2 baseUv = coverUv(vScreenUv, uResolution, uImageAspect);
    vec2 uv = (baseUv - 0.5) / uZoom + 0.5;

    // 2.5D depth-separated parallax UVs (bg drifts slower than hero tree island)
    vec2 bgUv = uv + uPan * 0.42;
    vec2 heroUv = uv + uPan;

    float t = uTime * uMotion;
    float swayAmp = uWind * uMotion;

    // ---- 1. Above-water Background Sky, Moon, Mountains & Cedar Forest ----
    vec3 skyAndMountains = sampleBg(bgUv);

    // Subtle twinkling stars in clear upper dark night sky
    if (uNightMix > 0.01 && bgUv.y > BG_HORIZON_V + 0.14) {
      vec2 mDiff = (bgUv - MOON_UV) * vec2(1.77, 1.0);
      float notMoon = smoothstep(0.07, 0.22, length(mDiff));
      float darkOnly = 1.0 - smoothstep(0.28, 0.52, max(skyAndMountains.r, skyAndMountains.g));
      float st = starSparkle(bgUv, 48.0, 0.93, uTime) + starSparkle(bgUv, 86.0, 0.96, uTime * 1.2 + 2.7) * 0.65;
      skyAndMountains += vec3(0.92, 0.96, 1.0) * st * notMoon * darkOnly * 0.58 * uNightMix;
    }

    // Soft breathing moon halo in night sky
    if (uNightMix > 0.01) {
      vec2 mDiff = (bgUv - MOON_UV) * vec2(1.77, 1.0);
      skyAndMountains += vec3(0.62, 0.78, 1.0) * exp(-dot(mDiff, mDiff) * 20.0) * (0.14 + uBeat * 0.08) * uNightMix;
    }

    // Drifting volumetric FBM mist ribbon gliding behind the hero tree along cedar shoreline
    float mistBand = exp(-pow((bgUv.y - (BG_HORIZON_V + 0.018)) * 12.0, 2.0));
    float mistFbm = fbm(vec2(bgUv.x * 4.5 + t * 0.028, bgUv.y * 10.0));
    float mistAlpha = mistBand * smoothstep(0.25, 0.82, mistFbm) * mix(0.32, 0.18, uNightMix);
    vec3 mistCol = mix(vec3(0.92, 0.95, 0.97), vec3(0.20, 0.34, 0.56), uNightMix);
    skyAndMountains = mix(skyAndMountains, mistCol, mistAlpha);

    // ---- 2. Genuinely Moving, Flowing Mountain-Lake Water (below BG_HORIZON_V!) ----
    vec3 outCol = skyAndMountains;
    if (uv.y < BG_HORIZON_V + 0.015) {
      float depth = clamp((BG_HORIZON_V - uv.y) / BG_HORIZON_V, 0.0, 1.0);
      float waterEdgeBlend = 1.0 - smoothstep(BG_HORIZON_V - 0.025, BG_HORIZON_V + 0.012, uv.y);

      float hCenter = waveHeight(uv, depth, t, 0.85 + uWind * 0.35);
      float hDx = waveHeight(uv + vec2(0.004, 0.0), depth, t, 0.85 + uWind * 0.35) - hCenter;
      float hDy = waveHeight(uv + vec2(0.0, 0.004), depth, t, 0.85 + uWind * 0.35) - hCenter;

      // Flowing perspective-scaled refraction distortion (clearly visible living motion!)
      float distX = hDx * (0.14 + 0.52 * depth) * (0.85 + uBeat * 0.3) + sin(depth * 24.0 - t * 1.9 + uv.x * 11.0) * (0.0012 + 0.0048 * depth);
      float distY = hDy * (0.07 + 0.24 * depth);

      // Expanding perspective-foreshortened petal-drop ripples flowing across the lake
      vec2 rc0 = vec2(0.24, 0.26);
      vec2 rc1 = vec2(0.76, 0.30);
      vec2 rc2 = vec2(0.37, 0.14);
      vec2 rc3 = vec2(0.62, 0.19);
      float r0 = rippleRing(uv, rc0, t + 0.3, 0.22, 0.14, 0.007);
      float r1 = rippleRing(uv, rc1, t + 1.5, 0.19, 0.15, 0.007);
      float r2 = rippleRing(uv, rc2, t + 2.9, 0.18, 0.16, 0.008);
      float r3 = rippleRing(uv, rc3, t + 4.1, 0.24, 0.12, 0.006);
      float rip = r0 + r1 + r2 + r3;
      vec2 ripOff =
        normalize(uv - rc0 + 1e-4) * r0 * 0.0055 +
        normalize(uv - rc1 + 1e-4) * r1 * 0.0055 +
        normalize(uv - rc2 + 1e-4) * r2 * 0.006 +
        normalize(uv - rc3 + 1e-4) * r3 * 0.0045;

      vec2 refractOffset = vec2(distX, distY) + ripOff;

      // Mirror background sky, moon & mountains across BG_HORIZON_V
      vec2 reflBgUv = vec2(bgUv.x + refractOffset.x, 2.0 * BG_HORIZON_V - bgUv.y + refractOffset.y);
      vec3 reflCol = sampleBg(reflBgUv);

      // Mirror hero cherry blossom tree, island rocks & glowing stone lantern across HERO_WATERLINE_V
      vec2 reflHeroUv = vec2(heroUv.x + refractOffset.x * 1.15, 2.0 * HERO_WATERLINE_V - heroUv.y + refractOffset.y * 1.05);
      if (reflHeroUv.y > HERO_WATERLINE_V && reflHeroUv.y < 0.85) {
        vec4 reflHero = sampleHero(reflHeroUv, swayAmp);
        // Subtle softening fade on deep distant crown tip reflection
        float reflFade = smoothstep(0.82, 0.50, reflHeroUv.y);
        reflCol = mix(reflCol, reflHero.rgb, reflHero.a * reflFade * 0.92);

        // Dancing warm golden stone lantern reflection column at night!
        if (uNightMix > 0.01) {
          float lx = (heroUv.x - LANTERN_UV.x + refractOffset.x * 1.6);
          float ly = max(0.0, HERO_WATERLINE_V - uv.y);
          float lColumn = exp(-pow(lx / (0.018 + ly * 0.045), 2.0)) * exp(-ly * 5.2);
          float lSpark = 0.65 + 0.35 * sin(ly * 190.0 - t * 3.8 + hCenter * 4.0);
          float lFlicker = 0.88 + 0.12 * sin(uTime * 5.6) * cos(uTime * 3.3);
          reflCol += vec3(1.0, 0.62, 0.22) * lColumn * lSpark * lFlicker * (0.68 + uBeat * 0.32) * uNightMix;
        }
      }

      // Rich Schlick Fresnel & glassy water absorption tint
      float fresnel = mix(0.86, 0.48, pow(depth, 0.82));
      vec3 dayWaterTint = vec3(0.30, 0.49, 0.63);
      vec3 nightWaterTint = vec3(0.025, 0.072, 0.165);
      vec3 waterBody = mix(dayWaterTint, nightWaterTint, uNightMix);
      vec3 waterCol = mix(waterBody, reflCol, fresnel);

      // Moving specular glints catching wave slopes (sunlight by Day, silver moonpath by Night)
      float slopeSpec = pow(max(0.0, (hDy * 14.0 + hDx * 6.0)), 4.0);
      float daySunBand = 0.45 + 0.55 * exp(-pow((uv.x - 0.38) / 0.36, 2.0));
      waterCol += vec3(0.95, 0.98, 1.0) * slopeSpec * daySunBand * (1.0 - uNightMix) * (0.34 + uBeat * 0.12);

      float nightMoonBand = 0.16 + 0.84 * exp(-pow((uv.x - MOON_UV.x) / 0.11, 2.0));
      waterCol += vec3(0.84, 0.92, 1.0) * slopeSpec * nightMoonBand * uNightMix * (0.72 + uBeat * 0.24);

      // Luminous ripple ring crest highlights
      vec3 ripCol = mix(vec3(0.94, 0.97, 1.0), vec3(0.72, 0.84, 1.0), uNightMix);
      waterCol += ripCol * rip * (0.16 + uBeat * 0.10);

      // Subtle atmospheric contact mist fading water into the distant cedar shore
      float shoreMist = exp(-pow(depth / 0.09, 1.5)) * mix(0.55, 0.38, uNightMix);
      waterCol = mix(waterCol, mistCol, shoreMist);

      outCol = mix(outCol, waterCol, waterEdgeBlend);
    }

    // ---- 3. Crisp Alpha-Cutout Hero Cherry Blossom Tree, Island & Stone Lantern ----
    vec4 hero = sampleHero(heroUv, swayAmp);
    outCol = mix(outCol, hero.rgb, hero.a);

    // Subtle delicate animated shoreline lapping foam shimmer right along island rocks base
    float nearWaterline = exp(-pow((heroUv.y - HERO_WATERLINE_V) / 0.008, 2.0));
    float underIslandX = ellipseMask(heroUv, vec2(0.5, HERO_WATERLINE_V), vec2(0.165, 0.06), 0.22);
    float lap = 0.5 + 0.5 * sin(heroUv.x * 75.0 - t * 2.4 + sin(t * 1.1) * 1.5);
    vec3 foamCol = mix(vec3(0.92, 0.96, 0.99), vec3(0.45, 0.62, 0.82), uNightMix);
    outCol += foamCol * nearWaterline * underIslandX * lap * (0.22 + uBeat * 0.08) * (1.0 - hero.a * 0.45);

    // Night-only warm flickering stone lantern aura directly over hero stone lantern
    if (uNightMix > 0.01) {
      float lFlicker = 0.88 + 0.12 * sin(uTime * 5.8) * cos(uTime * 3.1);
      vec2 lDiff = (heroUv - LANTERN_UV) * vec2(1.77, 1.0);
      outCol += vec3(1.0, 0.62, 0.22) * exp(-dot(lDiff, lDiff) * 72.0) * (0.34 + uBeat * 0.2) * lFlicker * uNightMix;
      outCol += vec3(1.0, 0.90, 0.65) * exp(-dot(lDiff, lDiff) * 480.0) * (0.24 + uBeat * 0.12) * lFlicker * uNightMix;
    }

    // Subtle beat breathing warmth & cinematic framing vignette
    outCol *= 1.0 + uBeat * 0.025 + uBass * 0.018;
    vec2 vig = vScreenUv - 0.5;
    outCol *= clamp(1.0 - dot(vig, vig) * mix(0.16, 0.36, uNightMix), 0.72, 1.0);

    gl_FragColor = vec4(outCol, 1.0);
  }
`;

// 3D curved tumbling sakura petals drifting across the pulled-back mountain lake
const PETAL_VERT = /* glsl */ `
  attribute vec4 aSeed;
  attribute vec4 aMotion;
  uniform float uTime;
  uniform float uWind;
  uniform float uMotion;
  varying vec2 vUv;
  varying float vFade;
  varying float vLight;
  varying float vWarmProximity;

  void main() {
    vUv = uv;
    float t = uTime * uMotion;
    float y = mod(aSeed.y - t * (0.4 + aSeed.w * 0.52) + 4.8, 9.6) - 4.8;
    float gust = sin(t * 0.38 + aMotion.x) * 1.15 * uWind;
    float x = mod(aSeed.x + t * (0.34 + aSeed.w * 0.42) * uWind + gust * 0.24 + 9.4, 18.8) - 9.4;
    float z = aSeed.z + cos(t * 0.45 + aMotion.x * 1.3) * aMotion.y * 0.5;

    float rx = t * aMotion.z + aMotion.x;
    float ry = t * aMotion.z * 0.68 + aMotion.x * 1.7;
    float rz = sin(t * 1.3 + aMotion.x) * 0.85;

    vec3 p = position * aMotion.w;
    float cx = cos(rx), sx = sin(rx);
    p = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
    float cy = cos(ry), sy = sin(ry);
    p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
    float cz = cos(rz), sz = sin(rz);
    p = vec3(p.x * cz - p.y * sz, p.x * sz + p.y * cz, p.z);

    vec3 worldPos = p + vec3(x, y, z);
    float dLantern = length(worldPos.xy - vec2(0.85, 0.05));
    vWarmProximity = exp(-dLantern * dLantern * 0.45);

    vFade = smoothstep(-4.8, -3.4, y) * smoothstep(4.8, 3.3, y);
    vLight = 0.6 + 0.4 * sin(rx + ry);

    gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
  }
`;

const PETAL_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uNightMix;
  uniform float uBeat;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vFade;
  varying float vLight;
  varying float vWarmProximity;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.22) discard;

    vec3 dayCol = tex.rgb * (0.9 + vLight * 0.14);
    vec3 nightBase = mix(vec3(0.45, 0.36, 0.50), vec3(0.88, 0.66, 0.78), vLight);
    vec3 nightWarm = vec3(1.0, 0.76, 0.46) * vWarmProximity * 0.48;
    vec3 nightCol = (nightBase + nightWarm) * (0.9 + uBeat * 0.15);

    gl_FragColor = vec4(mix(dayCol, nightCol, uNightMix), tex.a * vFade * uOpacity);
  }
`;

// Golden night fireflies & subtle daytime motes clustered around the island
const MOTE_VERT = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  uniform float uTime;
  uniform float uBeat;
  uniform float uMotion;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float t = uTime * uMotion;
    p.y += sin(t * 0.55 + aPhase) * 0.38;
    p.x += cos(t * 0.38 + aPhase * 1.4) * 0.58;
    p.z += sin(t * 0.42 + aPhase * 0.9) * 0.3;

    float pulse = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 1.8 + aPhase * 3.7), 2.0);
    vAlpha = pulse * (0.72 + uBeat * 0.45);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = clamp((12.0 * aScale * (1.0 + uBeat * 0.22)) * (10.0 / max(2.5, -mv.z)), 2.0, 11.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const MOTE_FRAG = /* glsl */ `
  precision highp float;
  uniform float uNightMix;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    if (r > 0.5) discard;
    float core = exp(-r * 10.5);
    float halo = smoothstep(0.5, 0.0, r) * 0.48;
    vec3 dayCol = vec3(1.0, 0.96, 0.90);
    vec3 nightCol = vec3(1.0, 0.78, 0.34);
    gl_FragColor = vec4(mix(dayCol, nightCol, uNightMix), (core + halo) * vAlpha * mix(0.20, 0.88, uNightMix));
  }
`;

function createPetalGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.1, 0.13, 2, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, Math.sin(x * 18.0) * 0.012 + y * y * 0.75);
  }
  geo.computeVertexNormals();
  return geo;
}

function loadLayerTexture(relativePath: string): THREE.Texture {
  const loader = new THREE.TextureLoader();
  const tex = loader.load(resolveThemeAsset('sakura', relativePath));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  return tex;
}

export default function SakuraScene({
  palette,
  intensity,
  isPlaying,
  reducedMotion,
  lowPerformance,
  beatSync = true,
  energy = 0.85,
  trackId,
  particleDensity = 1,
  sakuraMode,
}: SakuraSceneProps) {
  const { camera, size, scene } = useThree();
  const track = useCleflyricStore((s) => s.playback.track);
  const vibe = useCleflyricStore((s) => s.vibe);
  const sakuraTimeOverride = useCleflyricStore((s) => s.sakuraTimeOverride);

  const activeMode: SakuraTimeMode =
    sakuraMode ?? resolveSakuraTimeMode(track, vibe, palette, sakuraTimeOverride);

  const textures = useMemo(() => {
    return {
      bgDay: loadLayerTexture('sakura/stillwater-bg-day.webp'),
      bgNight: loadLayerTexture('sakura/stillwater-bg-night.webp'),
      heroDay: loadLayerTexture('sakura/stillwater-hero-day.webp'),
      heroNight: loadLayerTexture('sakura/stillwater-hero-night.webp'),
    };
  }, []);

  const petalTex = useMemo(() => createSinglePetalTexture(), []);
  const bokehTex = useMemo(() => createSoftBokehPetalTexture(), []);

  const elapsedRef = useRef(0);
  const nightMixRef = useRef(activeMode === 'night' ? 1 : 0);
  const windGustRef = useRef(0);
  const lastDownbeatRef = useRef(-1);

  const backdropMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uBgDay: { value: textures.bgDay },
          uBgNight: { value: textures.bgNight },
          uHeroDay: { value: textures.heroDay },
          uHeroNight: { value: textures.heroNight },
          uResolution: { value: new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)) },
          uImageAspect: { value: IMAGE_ASPECT },
          uTime: { value: 0 },
          uNightMix: { value: activeMode === 'night' ? 1 : 0 },
          uBeat: { value: 0 },
          uBass: { value: 0 },
          uWind: { value: 1 },
          uMotion: { value: 1 },
          uZoom: { value: 1.005 },
          uPan: { value: new THREE.Vector2(0, 0) },
        },
        vertexShader: STILLWATER_VERT,
        fragmentShader: STILLWATER_FRAG,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [textures]
  );

  const petalCount = useMemo(() => {
    const base = lowPerformance ? 220 : 380;
    return Math.max(140, Math.round(base * Math.min(1.4, Math.max(0.5, particleDensity))));
  }, [lowPerformance, particleDensity]);

  const petalGeo = useMemo(() => {
    const base = createPetalGeometry();
    const inst = new THREE.InstancedBufferGeometry();
    inst.index = base.index;
    inst.attributes.position = base.attributes.position;
    inst.attributes.normal = base.attributes.normal;
    inst.attributes.uv = base.attributes.uv;
    inst.instanceCount = petalCount;

    const seeds = new Float32Array(petalCount * 4);
    const motion = new Float32Array(petalCount * 4);
    for (let i = 0; i < petalCount; i++) {
      const s1 = Math.sin(i * 12.9898 + 1.1) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 2.3) * 43758.5453;
      const s3 = Math.sin(i * 45.164 + 3.7) * 43758.5453;
      const s4 = Math.sin(i * 93.989 + 4.9) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);
      const r4 = s4 - Math.floor(s4);

      seeds[i * 4] = (r1 - 0.5) * 18.4;
      seeds[i * 4 + 1] = (r2 - 0.5) * 9.4;
      seeds[i * 4 + 2] = -2.2 + r3 * 3.8;
      seeds[i * 4 + 3] = r4;

      motion[i * 4] = r1 * Math.PI * 2;
      motion[i * 4 + 1] = 0.5 + r3 * 1.1;
      motion[i * 4 + 2] = 0.75 + r4 * 1.7;
      motion[i * 4 + 3] = 0.42 + r2 * 0.62;
    }
    inst.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    inst.setAttribute('aMotion', new THREE.InstancedBufferAttribute(motion, 4));
    base.dispose();
    return inst;
  }, [petalCount]);

  const petalMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: petalTex },
          uTime: { value: 0 },
          uWind: { value: 1 },
          uMotion: { value: 1 },
          uNightMix: { value: activeMode === 'night' ? 1 : 0 },
          uBeat: { value: 0 },
          uOpacity: { value: 0.74 },
        },
        vertexShader: PETAL_VERT,
        fragmentShader: PETAL_FRAG,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [petalTex]
  );

  const bokehCount = lowPerformance ? 6 : 12;
  const bokehGeo = useMemo(() => {
    const base = new THREE.PlaneGeometry(0.42, 0.42);
    const inst = new THREE.InstancedBufferGeometry();
    inst.index = base.index;
    inst.attributes.position = base.attributes.position;
    inst.attributes.uv = base.attributes.uv;
    inst.instanceCount = bokehCount;

    const seeds = new Float32Array(bokehCount * 4);
    const motion = new Float32Array(bokehCount * 4);
    for (let i = 0; i < bokehCount; i++) {
      const s1 = Math.sin(i * 41.3 + 2.1) * 43758.5453;
      const s2 = Math.sin(i * 91.7 + 5.3) * 29483.1241;
      const s3 = Math.sin(i * 17.9 + 8.7) * 19283.4821;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);

      seeds[i * 4] = (r1 - 0.5) * 16.0;
      seeds[i * 4 + 1] = (r2 - 0.5) * 8.6;
      seeds[i * 4 + 2] = 2.0 + r3 * 1.4;
      seeds[i * 4 + 3] = 0.25 + r3 * 0.32;

      motion[i * 4] = r1 * Math.PI * 2;
      motion[i * 4 + 1] = 0.4 + r2 * 0.7;
      motion[i * 4 + 2] = 0.25 + r3 * 0.35;
      motion[i * 4 + 3] = 0.62 + r1 * 0.78;
    }
    inst.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    inst.setAttribute('aMotion', new THREE.InstancedBufferAttribute(motion, 4));
    base.dispose();
    return inst;
  }, [bokehCount]);

  const bokehMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uMap: { value: bokehTex },
          uTime: { value: 0 },
          uWind: { value: 0.72 },
          uMotion: { value: 1 },
          uNightMix: { value: activeMode === 'night' ? 1 : 0 },
          uBeat: { value: 0 },
          uOpacity: { value: 0.22 },
        },
        vertexShader: PETAL_VERT,
        fragmentShader: PETAL_FRAG,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bokehTex]
  );

  const moteCount = lowPerformance ? 24 : 44;
  const moteGeo = useMemo(() => {
    const pos = new Float32Array(moteCount * 3);
    const scales = new Float32Array(moteCount);
    const phases = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      const s1 = Math.sin(i * 31.7 + 0.5) * 19413.13;
      const s2 = Math.sin(i * 57.3 + 1.9) * 32917.71;
      const s3 = Math.sin(i * 19.1 + 4.2) * 11731.97;
      const r1 = s1 - Math.floor(s1);
      const r2 = s2 - Math.floor(s2);
      const r3 = s3 - Math.floor(s3);
      pos[i * 3] = (r1 - 0.45) * 8.2;
      pos[i * 3 + 1] = -0.3 + r2 * 2.8;
      pos[i * 3 + 2] = -0.6 + r3 * 2.0;
      scales[i] = 0.48 + r1 * 0.85;
      phases[i] = r2 * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    return geo;
  }, [moteCount]);

  const moteMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uBeat: { value: 0 },
          uMotion: { value: 1 },
          uNightMix: { value: activeMode === 'night' ? 1 : 0 },
        },
        vertexShader: MOTE_VERT,
        fragmentShader: MOTE_FRAG,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const prevFog = scene.fog;
    scene.fog = null;

    if (persp.isPerspectiveCamera) {
      persp.fov = 45;
      persp.near = 0.1;
      persp.far = 100;
      persp.updateProjectionMatrix();
    }
    persp.position.set(0, 0, 7.5);
    persp.lookAt(0, 0, 0);

    return () => {
      scene.fog = prevFog;
    };
  }, [camera, scene]);

  useEffect(() => {
    backdropMat.uniforms.uResolution.value.set(Math.max(1, size.width), Math.max(1, size.height));
  }, [size.width, size.height, backdropMat]);

  useEffect(() => {
    return () => {
      textures.bgDay.dispose();
      textures.bgNight.dispose();
      textures.heroDay.dispose();
      textures.heroNight.dispose();
      backdropMat.dispose();
      petalGeo.dispose();
      petalMat.dispose();
      petalTex.dispose();
      bokehGeo.dispose();
      bokehMat.dispose();
      bokehTex.dispose();
      moteGeo.dispose();
      moteMat.dispose();
    };
  }, [
    textures,
    backdropMat,
    petalGeo,
    petalMat,
    petalTex,
    bokehGeo,
    bokehMat,
    bokehTex,
    moteGeo,
    moteMat,
  ]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = (elapsedRef.current += dt);

    const frame = audioEngine.sample(dt, energy, trackId ?? track?.id, isPlaying);
    const reactive = beatSync && !reducedMotion;
    const intensityScale = Math.min(1.35, Math.max(0.35, intensity));
    const beatPulse = reactive ? frame.beatPulse * intensityScale : 0;
    const bassLevel = reactive ? frame.bass * intensityScale : 0;

    const targetNight = activeMode === 'night' ? 1 : 0;
    nightMixRef.current += (targetNight - nightMixRef.current) * (1 - Math.exp(-1.9 * dt));
    const nm = nightMixRef.current;

    if (reactive && isPlaying && frame.isBarDownbeat && frame.beatIndex !== lastDownbeatRef.current) {
      lastDownbeatRef.current = frame.beatIndex;
      windGustRef.current = 0.9;
    }
    windGustRef.current *= Math.exp(-1.8 * dt);
    const windStrength = (isPlaying ? 1.0 : 0.45) + (reactive ? windGustRef.current * 1.15 : 0);

    // Un-zoomed baseline framing with ultra-gentle 2.5D parallax drift
    const zoom = reducedMotion
      ? 1.0
      : 1.018 + Math.sin(t * 0.14) * 0.008 + beatPulse * 0.004;
    const panX = reducedMotion ? 0 : Math.sin(t * 0.11) * 0.008;
    const panY = reducedMotion ? 0 : Math.cos(t * 0.08) * 0.003;

    const u = backdropMat.uniforms;
    u.uTime.value = t;
    u.uNightMix.value = nm;
    u.uBeat.value = beatPulse;
    u.uBass.value = bassLevel;
    u.uWind.value = windStrength;
    u.uMotion.value = reducedMotion ? 0.15 : 1.0;
    u.uZoom.value = zoom;
    u.uPan.value.set(panX, panY);

    petalMat.uniforms.uTime.value = t;
    petalMat.uniforms.uWind.value = windStrength;
    petalMat.uniforms.uMotion.value = reducedMotion ? 0.08 : 1.0;
    petalMat.uniforms.uNightMix.value = nm;
    petalMat.uniforms.uBeat.value = beatPulse;

    bokehMat.uniforms.uTime.value = t;
    bokehMat.uniforms.uWind.value = windStrength * 0.72;
    bokehMat.uniforms.uMotion.value = reducedMotion ? 0.08 : 1.0;
    bokehMat.uniforms.uNightMix.value = nm;
    bokehMat.uniforms.uBeat.value = beatPulse;

    moteMat.uniforms.uTime.value = t;
    moteMat.uniforms.uBeat.value = beatPulse;
    moteMat.uniforms.uMotion.value = reducedMotion ? 0.12 : 1.0;
    moteMat.uniforms.uNightMix.value = nm;
  });

  return (
    <group>
      <mesh renderOrder={-10} frustumCulled={false} material={backdropMat}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <mesh renderOrder={2} geometry={petalGeo} material={petalMat} frustumCulled={false} />
      <mesh renderOrder={3} geometry={bokehGeo} material={bokehMat} frustumCulled={false} />
      <points renderOrder={4} geometry={moteGeo} material={moteMat} frustumCulled={false} />
    </group>
  );
}
