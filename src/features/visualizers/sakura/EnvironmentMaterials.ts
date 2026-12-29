import * as THREE from 'three';
import { BRANCH_SWAY_GLSL, type WindUniforms } from './WindSystem';

export interface BlossomMaterialUniforms {
  [uniform: string]: THREE.IUniform;
  uAtlas: THREE.IUniform<THREE.Texture>;
  uCanopyCenter: THREE.IUniform<THREE.Vector3>;
  uCanopyRadius: THREE.IUniform<number>;
  uKeyDir: THREE.IUniform<THREE.Vector3>;
  uKeyColor: THREE.IUniform<THREE.Color>;
  uFillColor: THREE.IUniform<THREE.Color>;
  uAmbientTop: THREE.IUniform<THREE.Color>;
  uAmbientBottom: THREE.IUniform<THREE.Color>;
  uLanternPos: THREE.IUniform<THREE.Vector3>;
  uLanternColor: THREE.IUniform<THREE.Color>;
  uLanternIntensity: THREE.IUniform<number>;
  uNightMix: THREE.IUniform<number>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uFogDensity: THREE.IUniform<number>;
  uWindTime: THREE.IUniform<number>;
  uWindStrength: THREE.IUniform<number>;
  uWindDir: THREE.IUniform<THREE.Vector2>;
}

export interface BlossomShaderHandle {
  material: THREE.ShaderMaterial;
  uniforms: BlossomMaterialUniforms;
}

export interface LanternMaterialHandle {
  washiMaterial: THREE.MeshStandardMaterial | null;
}

function configurePbrMaterial(
  mat: THREE.Material,
  opts: {
    normalScale?: number;
    roughnessScale?: number;
    envMapIntensity?: number;
    side?: THREE.Side;
  }
): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.isMeshStandardMaterial) return;
  std.metalness = 0.0;
  if (std.normalMap && opts.normalScale !== undefined) {
    std.normalScale.set(opts.normalScale, opts.normalScale);
  }
  if (opts.roughnessScale !== undefined) {
    std.userData.sakuraRoughness ??= std.roughness;
    std.roughness = THREE.MathUtils.clamp(std.userData.sakuraRoughness * opts.roughnessScale, 0.2, 1.0);
  }
  if (opts.envMapIntensity !== undefined) {
    std.envMapIntensity = opts.envMapIntensity;
  }
  if (opts.side !== undefined) {
    std.side = opts.side;
  }
  if (std.map) {
    std.map.anisotropy = 4;
  }
  std.needsUpdate = true;
}

export function refineWoodMaterials(treeGroup: THREE.Group, windUniforms?: WindUniforms): void {
  treeGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const isSpurs = mesh.name.toLowerCase().includes('spur');
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      configurePbrMaterial(mat, {
        normalScale: isSpurs ? 1.0 : 1.25,
        roughnessScale: isSpurs ? 1.05 : 1.0,
        envMapIntensity: 0.75,
      });
      if (windUniforms) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          std.onBeforeCompile = (shader) => {
            shader.uniforms.uWindTime = windUniforms.uWindTime;
            shader.uniforms.uWindStrength = windUniforms.uWindStrength;
            shader.uniforms.uWindDir = windUniforms.uWindDir;
            shader.vertexShader = shader.vertexShader
              .replace(
                '#include <common>',
                `#include <common>
                uniform float uWindTime;
                uniform float uWindStrength;
                uniform vec2 uWindDir;
                ${BRANCH_SWAY_GLSL}`
              )
              .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                vec3 _windWp = (modelMatrix * vec4(transformed, 1.0)).xyz;
                transformed += computeBranchSway(_windWp, uWindTime, uWindStrength, uWindDir);`
              );
          };
          std.customProgramCacheKey = () => `sakura-wood-wind-v1-${isSpurs ? 'spurs' : 'bark'}`;
          std.needsUpdate = true;
        }
      }
    }
  });
}

export function refineIslandMaterials(islandGroup: THREE.Group): void {
  islandGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const isFloor = mesh.name.toLowerCase().includes('floor');
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      configurePbrMaterial(mat, {
        normalScale: isFloor ? 1.0 : 1.2,
        roughnessScale: isFloor ? 1.15 : 1.0,
        envMapIntensity: 0.65,
      });
      if (!isFloor) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          std.onBeforeCompile = (shader) => {
            shader.vertexShader = shader.vertexShader
              .replace(
                '#include <common>',
                `#include <common>
                varying float vShoreWorldY;`
              )
              .replace(
                '#include <worldpos_vertex>',
                `#include <worldpos_vertex>
                vShoreWorldY = (modelMatrix * vec4(transformed, 1.0)).y;`
              );
            shader.fragmentShader = shader.fragmentShader
              .replace(
                '#include <common>',
                `#include <common>
                varying float vShoreWorldY;`
              )
              .replace(
                '#include <color_fragment>',
                `#include <color_fragment>
                float shoreWet = 1.0 - smoothstep(0.0, 0.30, vShoreWorldY);
                diffuseColor.rgb *= mix(1.0, 0.56, shoreWet);`
              )
              .replace(
                '#include <roughnessmap_fragment>',
                `#include <roughnessmap_fragment>
                float shoreWetR = 1.0 - smoothstep(0.0, 0.28, vShoreWorldY);
                roughnessFactor = mix(roughnessFactor, 0.22, shoreWetR * 0.85);`
              );
          };
          std.customProgramCacheKey = () => 'sakura-island-wet-shore-v1';
          std.needsUpdate = true;
        }
      }
    }
  });
}

export function refineLanternMaterials(lanternGroup: THREE.Group): LanternMaterialHandle {
  let washiMaterial: THREE.MeshStandardMaterial | null = null;
  lanternGroup.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const mname = (mat.name || '').toLowerCase();
      if (mname.includes('washi')) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          std.color.set('#ffd28a');
          std.emissive.set('#ff9e36');
          std.emissiveIntensity = 3.2;
          std.roughness = 0.65;
          std.metalness = 0.0;
          std.needsUpdate = true;
          washiMaterial = std;
        }
      } else {
        configurePbrMaterial(mat, {
          normalScale: 1.15,
          roughnessScale: 1.0,
          envMapIntensity: 0.65,
        });
      }
    }
  });
  return { washiMaterial };
}

export function createSedgeMaterial(
  baseMaterial: THREE.Material | null,
  windUniforms?: WindUniforms
): THREE.MeshStandardMaterial {
  const mat =
    baseMaterial && (baseMaterial as THREE.MeshStandardMaterial).isMeshStandardMaterial
      ? (baseMaterial as THREE.MeshStandardMaterial).clone()
      : new THREE.MeshStandardMaterial({
          color: new THREE.Color('#2d4a1b'),
          roughness: 0.74,
          metalness: 0.0,
          side: THREE.DoubleSide,
        });
  mat.side = THREE.DoubleSide;
  mat.roughness = 0.72;
  mat.metalness = 0.0;
  if (windUniforms) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniforms.uWindTime;
      shader.uniforms.uWindStrength = windUniforms.uWindStrength;
      shader.uniforms.uWindDir = windUniforms.uWindDir;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWindTime;
          uniform float uWindStrength;
          uniform vec2 uWindDir;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float _tipMask = smoothstep(0.02, 0.14, transformed.y);
          float _instPhase = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z * 1.7;
          float _sway = sin(uWindTime * 1.9 + _instPhase) * 0.65 + sin(uWindTime * 3.1 + _instPhase * 1.3) * 0.35;
          transformed.x += uWindDir.x * _sway * 0.018 * uWindStrength * _tipMask;
          transformed.z += uWindDir.y * _sway * 0.018 * uWindStrength * _tipMask;`
        );
    };
    mat.customProgramCacheKey = () => 'sakura-sedge-wind-v1';
  }
  mat.needsUpdate = true;
  return mat;
}

const BLOSSOM_VERT = /* glsl */ `
  attribute float aAtlasCell;
  attribute vec4 aCrown; // Blender density gradient and sky visibility per spray
  attribute float aTint;

  uniform vec3 uCanopyCenter;
  uniform float uWindTime;
  uniform float uWindStrength;
  uniform vec2 uWindDir;

  varying vec2 vAtlasUv;
  varying vec3 vWorldPos;
  varying vec3 vLocalNormal;
  varying vec3 vDomeNormal;
  varying float vExposure;
  varying float vTint;
  varying float vFogDepth;

  ${BRANCH_SWAY_GLSL}

  void main() {
    float cell = floor(aAtlasCell + 0.5);
    float cx = mod(cell, 2.0);
    float cy = floor(cell / 2.0);
    // Inset slightly inside each 0.5x0.5 quadrant to avoid neighbor sampling under mipmaps
    vec2 cellUv = uv * 0.492 + vec2(cx * 0.5 + 0.004, cy * 0.5 + 0.004);
    vAtlasUv = cellUv;
    vTint = aTint;

    vec4 localPos = vec4(position, 1.0);
    vec4 instWorld = instanceMatrix * localPos;
    vec4 worldPos = modelMatrix * instWorld;

    // Exact shared macro-sway + tiny delicate spray flutter
    vec3 instOrigin = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
    vec3 macroSway = computeBranchSway(instOrigin, uWindTime, uWindStrength, uWindDir);
    float flutterPhase = uWindTime * 2.6 + aTint * 6.2831 + instOrigin.x * 1.3;
    vec3 microFlutter = vec3(
      sin(flutterPhase) * uWindDir.x,
      cos(flutterPhase * 1.15) * 0.45,
      sin(flutterPhase * 0.85) * uWindDir.y
    ) * (0.009 * uWindStrength);
    worldPos.xyz += macroSway + microFlutter;
    vWorldPos = worldPos.xyz;

    mat3 instRot = mat3(modelMatrix) * mat3(instanceMatrix);
    vLocalNormal = normalize(instRot * normal);

    vec3 toCenter = worldPos.xyz - uCanopyCenter;
    // Slight upward bias creates a natural domed sakura crown silhouette
    toCenter.y *= 1.15;
    toCenter.y += 0.35;
    vec3 crown = normalize(toCenter + vec3(0.0, 1e-4, 0.0));
    vDomeNormal = normalize(mix(crown, aCrown.xyz, 0.61));
    vExposure = aCrown.w;

    vec4 mvPosition = viewMatrix * worldPos;
    vFogDepth = -mvPosition.z;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const BLOSSOM_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uAtlas;
  uniform vec3 uCanopyCenter;
  uniform float uCanopyRadius;
  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uFillColor;
  uniform vec3 uAmbientTop;
  uniform vec3 uAmbientBottom;
  uniform vec3 uLanternPos;
  uniform vec3 uLanternColor;
  uniform float uLanternIntensity;
  uniform float uNightMix;
  uniform vec3 uFogColor;
  uniform float uFogDensity;

  varying vec2 vAtlasUv;
  varying vec3 vWorldPos;
  varying vec3 vLocalNormal;
  varying vec3 vDomeNormal;
  varying float vExposure;
  varying float vTint;
  varying float vFogDepth;

  void main() {
    vec4 tex = texture2D(uAtlas, vAtlasUv);
    if (tex.a < 0.34) discard;

    // Subtle botanical hue variance from pure blush-white to soft rose-pink
    vec3 tintPalette = mix(
      vec3(1.03, 0.96, 0.98),
      vec3(0.99, 0.84, 0.91),
      vTint
    );
    // The atlas includes dark petal edges. Soften microcontrast at lake distance.
    vec3 albedo = pow(tex.rgb, vec3(0.80)) * tintPalette;
    albedo = mix(albedo, vec3(1.0, 0.41, 0.56) * max(0.11, albedo.r), 0.23);
    // Soft Somei Yoshino pastel grading during Day (keeps Night velvety pink untouched)
    float dayMix = 1.0 - uNightMix;
    float lum = dot(albedo, vec3(0.299, 0.587, 0.114));
    vec3 pastelAlbedo = mix(vec3(lum), albedo, 0.81) * vec3(1.02, 1.0, 0.985);
    albedo = mix(albedo, pastelAlbedo, dayMix * 0.85);

    // Blend canopy-dome normal with per-cluster normal so foliage reads as velvety volume
    vec3 N = normalize(mix(vLocalNormal, vDomeNormal, 0.79));
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uKeyDir);

    // Canopy interior AO: outer crown is luminous, underside/core softly shaded
    float distFromCenter = length(vWorldPos - uCanopyCenter);
    float radialFactor = clamp(distFromCenter / max(1.0, uCanopyRadius * 0.85), 0.0, 1.0);
    float crownHeight = clamp((vWorldPos.y - (uCanopyCenter.y - 2.4)) / 4.8, 0.0, 1.0);
    float aoFloor = mix(0.42, 0.46, uNightMix);
    float ao = mix(aoFloor, 1.0, clamp(radialFactor * 0.65 + crownHeight * 0.55, 0.0, 1.0));
    float visibility = 0.42 + 0.81 * vExposure;

    // Soft wrap Lambert diffuse for translucent cherry petals
    float ndl = max(0.0, (dot(N, L) + 0.52) / 1.52);
    float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 ambient = mix(uAmbientBottom, uAmbientTop, hemi) * ao;

    // Backlit subsurface petal transmission (soft rosy velvet at night, airy glow by day)
    float backLit = pow(max(0.0, dot(-V, L)), 2.4) * mix(0.45, 0.95, radialFactor);
    vec3 sssColor = mix(vec3(1.0, 0.72, 0.82), vec3(0.95, 0.56, 0.72), uNightMix);
    vec3 sss = sssColor * uKeyColor * backLit * mix(0.50, 0.24, uNightMix);

    // Soft fill rim opposite key light
    vec3 fillDir = normalize(vec3(-L.x * 0.7, 0.45, -L.z * 0.6 + 0.5));
    float fillTerm = max(0.0, (dot(N, fillDir) + 0.35) / 1.35) * 0.48 * ao;

    // Warm stone-lantern bounce onto lower right canopy at night (softened for natural balance)
    vec3 toLantern = uLanternPos - vWorldPos;
    float lanternDist = length(toLantern);
    float lanternAtten = 1.0 / (1.0 + 0.22 * lanternDist + 0.085 * lanternDist * lanternDist);
    float lanternWrap = max(0.0, (dot(N, normalize(toLantern)) + 0.55) / 1.55);
    vec3 lanternLight = mix(uLanternColor, vec3(1.0, 0.78, 0.52), 0.35)
      * uLanternIntensity * lanternAtten * lanternWrap * 0.076;

    // Delicate moonlight crown rim separating the canopy from dark midnight mountains
    float crownRim = pow(clamp(1.0 - max(0.0, dot(N, V)), 0.0, 1.0), 3.0)
      * smoothstep(0.30, 0.92, crownHeight) * uNightMix;
    vec3 moonRimLight = vec3(0.92, 0.80, 0.94) * crownRim * 0.10;

    // Very soft edge tint preservation + slight twilight velvet shift
    vec3 lit = albedo * (ambient + uKeyColor * ndl * 0.92 + uFillColor * fillTerm + lanternLight)
      + sss * albedo + moonRimLight;
    lit = lit * visibility + albedo * vec3(0.058, 0.042, 0.061) * uNightMix;

    // Exponential squared distance fog (gentle horizon blending)
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    lit = mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(lit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createBlossomMaterial(
  atlasTexture: THREE.Texture,
  canopyCenter: [number, number, number],
  canopyRadius: number,
  lanternPos: [number, number, number],
  windUniforms?: WindUniforms
): BlossomShaderHandle {
  const uniforms: BlossomMaterialUniforms = {
    uAtlas: { value: atlasTexture },
    uCanopyCenter: { value: new THREE.Vector3(...canopyCenter) },
    uCanopyRadius: { value: canopyRadius },
    uKeyDir: { value: new THREE.Vector3(0.45, 0.55, 0.7).normalize() },
    uKeyColor: { value: new THREE.Color('#c8ddf5') },
    uFillColor: { value: new THREE.Color('#27436b') },
    uAmbientTop: { value: new THREE.Color('#4b678f') },
    uAmbientBottom: { value: new THREE.Color('#1d2740') },
    uLanternPos: { value: new THREE.Vector3(...lanternPos) },
    uLanternColor: { value: new THREE.Color('#ffad4d') },
    uLanternIntensity: { value: 2.2 },
    uNightMix: { value: 1.0 },
    uFogColor: { value: new THREE.Color('#0c1e38') },
    uFogDensity: { value: 0.008 },
    uWindTime: windUniforms ? windUniforms.uWindTime : { value: 0 },
    uWindStrength: windUniforms ? windUniforms.uWindStrength : { value: 0 },
    uWindDir: windUniforms ? windUniforms.uWindDir : { value: new THREE.Vector2(1, 0) },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: BLOSSOM_VERT,
    fragmentShader: BLOSSOM_FRAG,
    uniforms,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    toneMapped: true,
  });

  return { material, uniforms };
}

// ============================================================
// Phase 2 — Layered Geological Mountain & Cedar Forest Shaders
// Matches Stillwater.blend's exact world-space noise & mist ramp
// ============================================================

export interface LandscapeLayerHandle {
  material: THREE.ShaderMaterial;
  uniforms: {
    [uniform: string]: THREE.IUniform;
    uKeyDir: THREE.IUniform<THREE.Vector3>;
    uKeyColor: THREE.IUniform<THREE.Color>;
    uAmbientTop: THREE.IUniform<THREE.Color>;
    uAmbientBottom: THREE.IUniform<THREE.Color>;
    uMistColor: THREE.IUniform<THREE.Color>;
    uMistStops: THREE.IUniform<THREE.Vector3>;
    uNightMix: THREE.IUniform<number>;
    uLayerScale: THREE.IUniform<number>;
    uClipBelowWater: THREE.IUniform<number>;
    uFogTime: THREE.IUniform<number>;
    uWindTime: THREE.IUniform<number>;
    uWindStrength: THREE.IUniform<number>;
  };
}

const WORLD_NOISE_GLSL = /* glsl */ `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.07 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return v;
  }

  float mistRamp(float hCoord, vec3 stops) {
    // Exact 2-segment piecewise linear ColorRamp matching Stillwater.blend:
    // t=0.15 -> stops.x (0.96 shoreline mist)
    // t=0.31 -> stops.y (mid ridge haze)
    // t=0.71 -> stops.z (high ridge atmospheric veil)
    if (hCoord <= 0.15) return stops.x;
    if (hCoord <= 0.31) return mix(stops.x, stops.y, (hCoord - 0.15) / 0.16);
    if (hCoord <= 0.71) return mix(stops.y, stops.z, (hCoord - 0.31) / 0.40);
    return stops.z;
  }
`;

// Stillwater.blend verified per-layer ColorRamp stops (x @ 0.15, y @ 0.31, z @ 0.71)
const MOUNTAIN_MIST_STOPS: Array<[number, number, number]> = [
  [0.96, 0.358, 0.099],
  [0.96, 0.447, 0.275],
  [0.96, 0.551, 0.48],
  [0.96, 0.641, 0.66],
];

const MOUNTAIN_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MOUNTAIN_FRAG = /* glsl */ `
  precision highp float;

  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uAmbientTop;
  uniform vec3 uAmbientBottom;
  uniform vec3 uMistColor;
  uniform vec3 uMistStops;
  uniform float uNightMix;
  uniform float uLayerScale;
  uniform float uClipBelowWater;
  uniform float uFogTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  ${WORLD_NOISE_GLSL}

  void main() {
    if (uClipBelowWater > 0.5 && vWorldPos.y < -0.025) discard;
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uKeyDir);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Geological strata & weathered rock fBm scaled proportionally per ridge layer
    vec3 np = vWorldPos * uLayerScale;
    float geo = fbm3(np);
    float ridgeDetail = fbm3(np * 3.4 + vec3(0.0, vWorldPos.y * 0.25, 0.0));
    float crag = fbm3(np * 8.2);
    float mistNoise = fbm3(vWorldPos * 0.075 + vec3(uFogTime * 0.30, 0.0, uFogTime * 0.09));

    // Subtle rock-strata normal perturbation so peaks read as rugged stone, not clay
    float dxN = fbm3(np * 4.0 + vec3(0.35, 0.0, 0.0)) - ridgeDetail;
    float dyN = fbm3(np * 4.0 + vec3(0.0, 0.35, 0.0)) - ridgeDetail;
    N = normalize(N + vec3(dxN, dyN, (crag - 0.5) * 0.4) * 0.55);

    // Stillwater.blend Ridgeline color stops tuned for rich moody rock contrast
    vec3 cDark = vec3(0.014, 0.028, 0.032);
    vec3 cMid = vec3(0.056, 0.088, 0.084);
    vec3 cRock = vec3(0.185, 0.178, 0.152);

    vec3 rockAlbedo = mix(cDark, cMid, smoothstep(0.28, 0.55, geo));
    rockAlbedo = mix(rockAlbedo, cRock, smoothstep(0.56, 0.80, geo + (1.0 - N.y) * 0.22));
    rockAlbedo *= mix(0.72, 1.24, ridgeDetail) * mix(0.88, 1.12, crag);

    // Accumulation follows altitude, local slope and the existing rock noise.
    float snowLine = vWorldPos.y + (ridgeDetail-.5)*24. + (crag-.5)*9.;
    float frost = smoothstep(49.,72.,snowLine) * smoothstep(-.07,.71,N.y+.2);
    rockAlbedo = mix(rockAlbedo, vec3(.84,.87,.91), frost);
    // Restrained moonlight at night (deep midnight indigo silhouettes) vs soft spring sun by day
    float ndl = max(0.0, dot(N, L) * 0.72 + 0.28);
    float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 ambient = mix(uAmbientBottom, uAmbientTop, hemi);
    float rim = pow(clamp(1.0 - max(0.0, dot(N, V)), 0.0, 1.0), 3.4) * smoothstep(0.42, 0.92, N.y + 0.22);

    float lightScale = mix(0.72, 0.33, uNightMix);
    vec3 lit = rockAlbedo * (ambient * 0.72 + uKeyColor * ndl * 0.55) * lightScale
      + uKeyColor * rim * mix(0.043, 0.038, uNightMix);

    // Subtle elevation-scaled aerial mist (tight misty ribbon at waterline, soft blue-slate depth on far ridges)
    float hNorm = vWorldPos.y * max(0.015, uLayerScale * 1.45) + (mistNoise - 0.36) * 0.32;
    float mist = mistRamp(hNorm, uMistStops);
    // Keep night upper ridges dark silhouettes with mist hugging the lake valley
    mist *= mix(0.86, 0.72 + 0.24 * (1.0 - smoothstep(0.0, 16.0, vWorldPos.y)), uNightMix);
    float shoreBlend = smoothstep(-0.6, 2.0, vWorldPos.y);
    mist = mix(mix(0.94, 0.72, uNightMix), mist, shoreBlend);

    // Day gets subtle warm/cool ridge sculpting + gentle blue-lavender atmospheric depth on far ridges
    float dayMix = 1.0 - uNightMix;
    // Aerial perspective between ridges, distinct from the low valley mist.
    float air = smoothstep(65.0, 430.0, length(vWorldPos - cameraPosition));
    lit = mix(lit, vec3(0.039, 0.08, 0.156), air * 0.65 * uNightMix);
    vec3 daySlopeTint = mix(vec3(0.92, 0.96, 1.03), vec3(1.05, 1.01, 0.95), ndl);
    lit *= mix(vec3(1.0), daySlopeTint, dayMix * 0.65);

    vec3 farDayMist = mix(uMistColor, uMistColor * vec3(0.92, 0.93, 1.04), uMistStops.z);
    vec3 layerMist = mix(farDayMist, uMistColor * vec3(1.57, 1.37, 1.26), uNightMix);
    vec3 col = mix(lit, layerMist, clamp(mist, 0.0, 0.94));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createMountainLayerMaterial(layerIndex: 0 | 1 | 2 | 3): LandscapeLayerHandle {
  const layerScales = [0.068, 0.036, 0.019, 0.010];
  const stops = MOUNTAIN_MIST_STOPS[layerIndex] ?? MOUNTAIN_MIST_STOPS[0];
  const uniforms = {
    uKeyDir: { value: new THREE.Vector3(0.45, 0.55, -0.65).normalize() },
    uKeyColor: { value: new THREE.Color('#bfd6f6') },
    uAmbientTop: { value: new THREE.Color('#304c75') },
    uAmbientBottom: { value: new THREE.Color('#0c172b') },
    uMistColor: { value: new THREE.Color('#142d56') },
    uMistStops: { value: new THREE.Vector3(stops[0], stops[1], stops[2]) },
    uNightMix: { value: 1.0 },
    uLayerScale: { value: layerScales[layerIndex] ?? 0.03 },
    uClipBelowWater: { value: 0.0 },
    uFogTime: { value: 0.0 },
    uWindTime: { value: 0.0 },
    uWindStrength: { value: 0.0 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: MOUNTAIN_VERT,
    fragmentShader: MOUNTAIN_FRAG,
    uniforms,
    toneMapped: true,
  });
  return { material, uniforms };
}

const CEDAR_VERT = /* glsl */ `
  attribute float aTint;

  uniform float uWindTime;
  uniform float uWindStrength;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vLocalY;
  varying float vTint;

  void main() {
    vLocalY = position.y;
    vTint = aTint;
    vec3 pos = position;
    // Ultra-subtle spire sway on distant Japanese cedars
    float spireMask = smoothstep(0.32, 1.0, position.y);
    float phase = uWindTime * 0.9 + aTint * 6.2831 + instanceMatrix[3].x * 0.14;
    pos.x += sin(phase) * 0.045 * uWindStrength * spireMask;
    vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CEDAR_FRAG = /* glsl */ `
  precision highp float;

  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uAmbientTop;
  uniform vec3 uAmbientBottom;
  uniform vec3 uMistColor;
  uniform vec3 uMistStops;
  uniform float uNightMix;
  uniform float uLayerScale;
  uniform float uClipBelowWater;
  uniform float uFogTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vLocalY;
  varying float vTint;

  ${WORLD_NOISE_GLSL}

  void main() {
    if (uClipBelowWater > 0.5 && vWorldPos.y < -0.025) discard;
    vec3 N = normalize(vWorldNormal);
    vec3 L = normalize(uKeyDir);

    // Exact Stillwater.blend Cryptomeria color stops (linear)
    vec3 cDeep = vec3(0.017, 0.045, 0.029);
    vec3 cMid = vec3(0.041, 0.106, 0.064);
    vec3 cTip = vec3(0.097, 0.160, 0.070);

    float crownGrad = clamp(vLocalY, 0.0, 1.0);
    float patchNoise = noise3(vWorldPos * uLayerScale);
    float hueMix = clamp(vTint * 0.55 + crownGrad * 0.35 + (patchNoise - 0.5) * 0.35, 0.0, 1.0);
    vec3 albedo = mix(cDeep, cMid, smoothstep(0.05, 0.55, hueMix));
    albedo = mix(albedo, cTip, smoothstep(0.55, 0.95, hueMix));

    // Slightly darken tree lower skirt for grounded crown separation
    albedo *= mix(0.62, 1.08, crownGrad);

    float ndl = max(0.0, dot(N, L) * 0.65 + 0.35);
    float hemi = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 ambient = mix(uAmbientBottom, uAmbientTop, hemi);
    float lightScale = mix(0.76, 0.34, uNightMix);
    vec3 lit = albedo * (ambient * 0.78 + uKeyColor * ndl * 0.58) * lightScale;

    // Match Stillwater.blend per-belt height-dependent mist veil with gentle drift
    float mistNoise = fbm3(vWorldPos * 0.075 + vec3(uFogTime * 0.30, 0.0, uFogTime * 0.09));
    float hCoord = vWorldPos.y * uLayerScale * 1.14 + (mistNoise - 0.36) * 0.32;
    float mist = mistRamp(hCoord, uMistStops);
    mist *= mix(0.82, 0.72 + 0.24 * (1.0 - smoothstep(0.0, 10.0, vWorldPos.y)), uNightMix);
    vec3 col = mix(lit, uMistColor * mix(vec3(1.0), vec3(1.57, 1.37, 1.26), uNightMix), clamp(mist, 0.0, 0.94));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCedarLayerMaterial(layerIndex: 0 | 1): LandscapeLayerHandle {
  const stops = MOUNTAIN_MIST_STOPS[layerIndex] ?? MOUNTAIN_MIST_STOPS[0];
  const uniforms = {
    uKeyDir: { value: new THREE.Vector3(0.45, 0.55, -0.65).normalize() },
    uKeyColor: { value: new THREE.Color('#bfd6f6') },
    uAmbientTop: { value: new THREE.Color('#304c75') },
    uAmbientBottom: { value: new THREE.Color('#0c172b') },
    uMistColor: { value: new THREE.Color('#142d56') },
    uMistStops: { value: new THREE.Vector3(stops[0], stops[1], stops[2]) },
    uNightMix: { value: 1.0 },
    uLayerScale: { value: layerIndex === 0 ? 0.09 : 0.05 },
    uClipBelowWater: { value: 0.0 },
    uFogTime: { value: 0.0 },
    uWindTime: { value: 0.0 },
    uWindStrength: { value: 0.0 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: CEDAR_VERT,
    fragmentShader: CEDAR_FRAG,
    uniforms,
    toneMapped: true,
  });
  return { material, uniforms };
}
