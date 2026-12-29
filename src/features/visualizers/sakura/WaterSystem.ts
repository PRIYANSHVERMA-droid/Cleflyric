import * as THREE from 'three';
import { NIGHT_MOON_DIR } from './EnvironmentLighting';

const WATER_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uMotionScale;
  uniform float uAudioBass;
  uniform mat4 uReflMatrix;

  varying vec3 vWorldPos;
  varying vec4 vReflClip;
  varying float vFogDepth;
  varying float vWaveH;

  void main() {
    vec4 baseWp = modelMatrix * vec4(position, 1.0);
    // Project reflection UVs from the undisturbed y=0 plane for exact planar alignment
    vReflClip = uReflMatrix * vec4(baseWp.x, 0.0, baseWp.z, 1.0);

    // Smoothly attenuate vertex swell near the rocky island and far foothills
    float islandNorm = length((baseWp.xz - vec2(0.15, -0.05)) / vec2(5.45, 3.8));
    float shoreMask = smoothstep(0.95, 1.9, islandNorm);
    float farMask = 1.0 - smoothstep(32.0, 108.0, length(baseWp.xz));

    float t = uTime;
    float h = 0.0;
    h += sin(dot(baseWp.xz, vec2(0.38, 0.92)) * 0.48 + t * 0.85) * 0.0046;
    h += sin(dot(baseWp.xz, vec2(-0.74, 0.67)) * 0.72 - t * 1.08) * 0.0031;
    h += sin(dot(baseWp.xz, vec2(0.19, 0.98)) * 1.15 + t * 1.42) * 0.0020;
    h += sin(dot(baseWp.xz, vec2(-0.91, -0.41)) * 0.95 + t * 0.74) * 0.0016;

    float disp = h * shoreMask * farMask * uMotionScale * (1.0 + uAudioBass * 0.75);
    baseWp.y += disp;
    vWaveH = disp;
    vWorldPos = baseWp.xyz;

    vec4 mv = viewMatrix * baseWp;
    vFogDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const WATER_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uReflTex;
  uniform sampler2D uShore;
  uniform float uTime;
  uniform float uMotionScale;
  uniform float uAudioBass;
  uniform float uNightMix, uRain, uMoonStrength, uFish, uCascade;
  uniform vec3 uKeyDir;
  uniform vec3 uKeyColor;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyZenith;
  uniform vec3 uDeepColor;
  uniform vec3 uMistColor;
  uniform vec3 uLanternPos;
  uniform vec3 uLanternColor;
  uniform float uLanternIntensity;
  uniform vec3 uMoonDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec4 uRipples[4]; // x=worldX, y=worldZ, z=age01, w=strength

  varying vec3 vWorldPos;
  varying vec4 vReflClip;
  varying float vFogDepth;
  varying float vWaveH;

  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.06;
      a *= 0.5;
    }
    return v;
  }

  // Multi-scale domain-warped organic lake height (zero circular ring patterns)
  float waveHeight(vec2 xz, float t) {
    // Broad slow directional swells drifting gently across the lake
    float w1 = sin(dot(xz, vec2(0.14, 0.56)) + t * 0.58) * 0.36;
    float w2 = sin(dot(xz, vec2(-0.34, 0.42)) - t * 0.46) * 0.28;
    // Domain-warped organic capillary ripples
    vec2 warp = vec2(
      fbm2(xz * 0.24 + vec2(t * 0.16, -t * 0.09)),
      fbm2(xz * 0.24 + vec2(-t * 0.12 + 4.2, t * 0.15 + 1.9))
    ) - 0.5;
    vec2 pA = xz * vec2(0.42, 1.12) + warp * 0.65 + vec2(t * 0.34, -t * 0.18);
    vec2 pB = xz * vec2(0.85, 2.25) - warp * 0.45 + vec2(-t * 0.28, t * 0.22);
    float c1 = (fbm2(pA) - 0.5) * 0.72;
    float c2 = (fbm2(pB) - 0.5) * 0.38;
    return w1 * 0.14 + w2 * 0.12 + c1 + c2;
  }

  vec3 computeWaveNormal(vec2 xz, float t, float distFade, float motionAmp, float audioBass) {
    float hC = waveHeight(xz, t);
    // Project screen derivatives into lake space. Far-field minification
    // naturally filters tiny ripples without evaluating the noise three times.
    vec2 dx = dFdx(xz), dy = dFdy(xz);
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 grad = vec2(dFdx(hC)*dy.y - dFdy(hC)*dx.y,
                     dFdy(hC)*dx.x - dFdx(hC)*dy.x) * sign(det) / max(abs(det), 1e-7);
    grad = clamp(grad, vec2(-1.5), vec2(1.5));
    // Anisotropic lake capillary ratio: gentler in X, crisp horizontal bands in Z
    float strength = (0.042 + 0.022 * motionAmp) * distFade * (1.0 + audioBass * 0.65);
    vec3 n = vec3(-grad.x * strength * 0.71, 1.0, -grad.y * strength * 0.93);
    return normalize(n);
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    float camDist = length(cameraPosition - vWorldPos);
    float distFade = mix(1.0, 0.34, smoothstep(18.0, 92.0, camDist));
    float t = uTime * mix(0.28, 1.0, uMotionScale);

    vec3 N = computeWaveNormal(vWorldPos.xz, t, distFade, uMotionScale, uAudioBass);

    // Orthographic depth bake of the actual island. Trace the transmitted
    // view through the shallow shelf, keeping contact fixed at zero depth.
    vec2 shelfUv = vWorldPos.xz / 16.0 + 0.5;
    float depth = 1.45 * (1.0 - texture2D(uShore, shelfUv).r);
    vec3 ray = refract(-V, N, 1.0 / 1.333);
    vec2 bedOffset = ray.xz * min(0.9, depth / max(0.2, -ray.y));
    float shelf = texture2D(uShore, shelfUv + bedOffset / 16.0).r;
    float depthFactor = smoothstep(0.0, 1.4, mix(depth, 1.45 * (1.0 - shelf), 0.42));
    float shoreCalm = smoothstep(0.01, 0.52, depth);
    N = normalize(mix(vec3(0.0, 1.0, 0.0), N, mix(0.32, 1.0, shoreCalm)));

    // Delicate expanding ripples from occasional falling cherry petals touching the lake
    float rippleGlint = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 rp = uRipples[i];
      if (rp.z > 0.0 && rp.z < 1.0) {
        vec2 dp = vWorldPos.xz - rp.xy;
        float dist = length(dp);
        float rad = 0.015 + rp.z * 0.94;
        float delta = dist - rad;
        float env = sin(rp.z * 3.14159) * (1.0 - rp.z) * rp.w * shoreCalm;
        float packet = exp(-(delta * delta) / 0.018);
        float slope = cos(delta * 32.0) * packet * env * 0.055;
        vec2 rDir = dp / max(0.01, dist);
        N = normalize(N + vec3(-rDir.x * slope, 0.0, -rDir.y * slope));
        rippleGlint += max(0.0, sin(delta * 32.0)) * packet * env;
      }
    }

    if (uRain>.012 && camDist<44.) {
      vec2 grid=vWorldPos.xz*2.6;
      vec2 id=floor(grid);
      float seed=fract(sin(dot(id,vec2(47.2,93.1)))*1735.);
      float age=fract(t*1.65+seed*15.);
      vec2 delta=fract(grid)-.5+.24*(vec2(seed,fract(seed*47.))-.5);
      float r=length(delta);
      float d=r-age*.39;
      float ring=exp(-d*d*580.)*(1.-age)*uRain*shoreCalm*(1.-smoothstep(8.,44.,camDist));
      N.xz+=delta/max(r,.012)*ring*cos(d*63.)*.065;
      N=normalize(N);
      rippleGlint+=ring*.7;
    }
    // Churn and outward travelling ripples around the two lower jets.
    float aeration = 0.;
    vec2 pool = vWorldPos.xz - vec2(14.54,-36.68);
    if (uCascade >= 0. && abs(pool.x)<5. && abs(pool.y)<5.) {
      vec2 delta=pool-vec2(pool.x<.16?-.6:.76,pool.x<.16?.08:-.18);
      float r=length(delta*vec2(.89,1.22));
      float eddy=vnoise(delta*3.8+vec2(.36,-1.08)*uCascade);
      float fleck=vnoise(pool*13.-vec2(.62,1.15)*uCascade);
      float front=r+.38*eddy+.13*fleck;
      float envelope=(1.-smoothstep(.68,4.,r))*smoothstep(-1.4,.0,pool.y);
      float wave=sin(front*11.-uCascade*8.)*envelope;
      N=normalize(N+vec3(delta.x,0.,delta.y)*wave*.088/max(.1,r));
      aeration=(1.-smoothstep(.38,1.78,front))*(.44+.41*fleck+.16*eddy);
      aeration+=.095*envelope*max(0.,wave)*fleck;
    }
    // Schlick Fresnel
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.0204 + 0.9796 * pow(1.0 - ndv, 5.0);

    // Base projective planar reflection UV (upright — do NOT flip Y)
    vec2 baseUv = (vReflClip.xy / max(0.0001, vReflClip.w)) * 0.5 + 0.5;
    // Perspective-aware capillary distortion: breaks reflections into soft horizontal ribbons
    float distortScale = mix(0.087, 0.038, clamp(ndv * 2.2, 0.0, 1.0)) * distFade;
    float nearWater = 1.0 - smoothstep(11.0, 26.0, camDist);
    vec2 reflOffset = vec2(N.x * distortScale * 0.95, N.z * distortScale * (1.68 + 2.5 * nearWater));
    vec2 reflUv = clamp(baseUv + reflOffset, vec2(0.004), vec2(0.996));

    // Subtle 3-tap horizontal smoothing proportional to wave scatter
    float blurPx = 0.0018 * mix(1.0, 0.35, shoreCalm);
    vec3 reflSample =
      texture2D(uReflTex, reflUv).rgb * 0.52 +
      texture2D(uReflTex, clamp(reflUv + vec2(blurPx, 0.0), vec2(0.004), vec2(0.996))).rgb * 0.24 +
      texture2D(uReflTex, clamp(reflUv - vec2(blurPx, 0.0), vec2(0.004), vec2(0.996))).rgb * 0.24;

    // Gentle sky fallback near reflection frustum boundaries
    float edgeX = smoothstep(0.0, 0.04, baseUv.x) * (1.0 - smoothstep(0.96, 1.0, baseUv.x));
    float edgeY = smoothstep(0.0, 0.04, baseUv.y) * (1.0 - smoothstep(0.96, 1.0, baseUv.y));
    float edgeMask = edgeX * edgeY;
    vec3 skyFallback = mix(uSkyHorizon, uSkyZenith, clamp(V.y * 1.6, 0.0, 1.0));
    vec3 reflCol = mix(skyFallback, reflSample, edgeMask);

    // Depth-based water body color + subtle refracted shallow shelf near boulders
    vec2 refrOff = bedOffset + N.xz * 0.55;
    float shelfNoise = fbm2(vWorldPos.xz * 0.9 + refrOff + vec2(t * 0.14, 0.0));
    vec3 shallowDay = vec3(0.095, 0.165, 0.185) * mix(0.84, 1.16, shelfNoise);
    vec3 shallowNight = vec3(0.006, 0.018, 0.032) * mix(0.82, 1.18, shelfNoise);
    vec3 shallowCol = mix(shallowDay, shallowNight, uNightMix);
    vec3 deepCol = uDeepColor * mix(0.92, 1.08, vWaveH * 14.0 + 0.5);
    vec3 waterBody = mix(shallowCol, deepCol, depthFactor);

    // Three shallow-water koi. Trace the refracted surface ray down to each
    // swimming depth, in a moving tangent frame along an elliptical path.
    if (uFish>.5 && abs(vWorldPos.x)<10. && abs(vWorldPos.z)<11. && depth>.26) {
      for(int i=0;i<3;i++){
        float j=float(i), a=t*(.106-.009*j)+.69+j*.31;
        vec2 axes=vec2(6.7+j,5.4+.93*j);
        vec2 centre=axes*vec2(cos(a),sin(a));
        float sub=.19+.056*j+.055*sin(t*.86+j);
        vec2 offset=vWorldPos.xz+ray.xz*sub/max(.15,-ray.y)-centre;
        if(dot(offset,offset)>.57) continue;
        vec2 forward=normalize(axes*vec2(-sin(a),cos(a)));
        vec2 p=vec2(dot(offset,forward),dot(offset,vec2(-forward.y,forward.x)));
        p.y+=sin(t*6.+6.*p.x+j)*.097*max(.0,.25-p.x);
        float body=length((p-vec2(.05,0.))/vec2(.425,.11+.094*p.x));
        float tail=length((p+vec2(.419,0.))/vec2(.144,max(.023,.073-.56*(p.x+.45))));
        float fins=length((vec2(p.x,abs(p.y))-vec2(.12,.112))/vec2(.102,.072));
        float mask=1.-smoothstep(.84,1.11,min(body,min(fins,tail)));
        float spots=smoothstep(.42,.59,vnoise(p*9.+j*2.));
        vec3 scales=mix(vec3(.85,.64,.42), vec3(.95,.12,.024),spots);
        if(i==1)scales=mix(vec3(.052,.055,.063),vec3(.91,.52,.15),spots);
        float visibility=mask*mix(.75,.19,uNightMix)*exp(-2.6*sub)*(1.-.5*uRain);
        waterBody=mix(waterBody,scales,visibility*(.9-.46*smoothstep(.28,1.,body)));
      }
    }
    // Combine water body & planar Fresnel reflection
    float reflStrength = clamp(fresnel * mix(0.90, 0.95, uNightMix), 0.16, 0.94);
    vec3 col = mix(waterBody, reflCol, reflStrength);

    // Subtle waterline contact AO darkening + delicate meniscus ripple glint
    float shoreAO = smoothstep(0.0, 0.38, depth);
    col *= mix(0.50, 1.0, shoreAO);
    float meniscus = exp(-depth * 37.0);
    col += mix(vec3(0.16, 0.20, 0.22), vec3(0.045, 0.07, 0.11), uNightMix) * meniscus * 0.35;
    // Soft physical highlight on petal-touchdown capillary rings
    col += mix(vec3(0.28, 0.32, 0.36), vec3(0.14, 0.21, 0.32), uNightMix) * rippleGlint * 0.22;

    // Night moonlight specular shimmer path aligned 1:1 with SkyDome's moon disc
    vec3 moonDir = normalize(uMoonDir);
    vec3 Hmoon = normalize(moonDir + V);
    float moonSpecTight = pow(max(0.0, dot(N, Hmoon)), 470.0);
    float moonSpecBroad = pow(max(0.0, dot(N, Hmoon)), 34.0);
    col += vec3(0.84, 0.91, 1.0) * (moonSpecTight * 0.31 + moonSpecBroad * 0.018) * uNightMix * uMoonStrength * (1.-uRain*.8);

    // Day soft spring directional sheen
    vec3 Hsun = normalize(normalize(uKeyDir) + V);
    float sunSpec = pow(max(0.0, dot(N, Hsun)), 48.0);
    col += uKeyColor * sunSpec * 0.09 * (1.0 - uNightMix);

    // Focused anisotropic warm stone-lantern shimmer ribbon directly beneath the lantern
    vec2 dLantern = vWorldPos.xz - uLanternPos.xz;
    float inFront = smoothstep(-1.5, 1.5, dLantern.y);
    float colWidth = mix(0.115, 0.38, clamp(dLantern.y / 10.0, 0.0, 1.0));
    float axis = dLantern.x - (cameraPosition.x - uLanternPos.x) * dLantern.y / max(1.0, cameraPosition.z - uLanternPos.z);
    float lateral = (axis + N.x * 3.0) / colWidth;
    float ribbon = exp(-lateral * lateral) * exp(-max(0.0, dLantern.y) * 0.265) * inFront * (1.-smoothstep(.15,.4,V.y));
    float rippleBreak = mix(0.58, 1.48, clamp(0.5 + (N.z * 9.0) + (fbm2(vec2(dLantern.x * 1.4, dLantern.y * 0.9 - t * 0.6)) - 0.5) * 0.9, 0.0, 1.0));
    col += uLanternColor * ribbon * rippleBreak * uLanternIntensity * uNightMix * 0.070;

    col=mix(col,mix(vec3(.79,.91,.92),vec3(.106,.207,.35),uNightMix),clamp(aeration,0.,1.));
    // Seamless transition where distant lake meets misty mountain foothills
    float farLakeMist = (1.0 - smoothstep(-90.0, -12.0, vWorldPos.z));
    col = mix(col, uMistColor, farLakeMist * mix(0.72, 0.55, uNightMix));

    // Gentle global atmospheric fog
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.88));

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const WATER_CLIP_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.025);

export interface WaterSystemUpdateParams {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  waterObject: THREE.Object3D;
  dt: number;
  nightMix: number;
  reducedMotion: boolean;
  keyDir: THREE.Vector3;
  keyColor: THREE.Color;
  skyHorizon: THREE.Color;
  skyZenith: THREE.Color;
  waterDeep: THREE.Color;
  mistColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  lanternIntensity: number;
  lanternColor?: THREE.Color;
  audioWaveBoost?: number;
  ripples?: THREE.Vector4[];
  hideDuringReflection?: THREE.Object3D[];
  setClipBelowWater: (clip: boolean) => void;
}

export class WaterSystem {
  public readonly material: THREE.ShaderMaterial;
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private readonly mirrorCam: THREE.PerspectiveCamera;
  private readonly reflectedDirection = new THREE.Vector3();
  private readonly reflMatrix = new THREE.Matrix4();
  private readonly clipPlanes = [WATER_CLIP_PLANE];
  private readonly lowPerformance: boolean;
  public mirrorDrawn = false;
  private frameCounter = 0;
  private time = 0;

  constructor(
    lanternPos: [number, number, number],
    lowPerformance: boolean,
    isWebGL2: boolean,
    shore: THREE.DataTexture
  ) {
    this.lowPerformance = lowPerformance;
    const rtWidth = lowPerformance ? 512 : 1024;
    const rtHeight = lowPerformance ? 256 : 512;

    this.renderTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      type: isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    this.renderTarget.texture.colorSpace = THREE.NoColorSpace;

    this.mirrorCam = new THREE.PerspectiveCamera();

    this.material = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      uniforms: {
        uShore: { value: shore },
        uReflTex: { value: this.renderTarget.texture },
        uReflMatrix: { value: this.reflMatrix },
        uTime: { value: 0 },
        uMotionScale: { value: 1.0 },
        uAudioBass: { value: 0.0 },
        uNightMix: { value: 1.0 }, uRain:{value:0}, uMoonStrength:{value:1}, uFish:{value:1}, uCascade:{value:-1},
        uKeyDir: { value: new THREE.Vector3(0.45, 0.55, -0.65).normalize() },
        uKeyColor: { value: new THREE.Color('#bfd6f6') },
        uSkyHorizon: { value: new THREE.Color('#0c1e3b') },
        uSkyZenith: { value: new THREE.Color('#020814') },
        uDeepColor: { value: new THREE.Color('#030914') },
        uMistColor: { value: new THREE.Color('#0a1b36') },
        uLanternPos: { value: new THREE.Vector3(...lanternPos) },
        uLanternColor: { value: new THREE.Color('#ffaa46') },
        uLanternIntensity: { value: 4.3 },
        uMoonDir: { value: NIGHT_MOON_DIR.clone() },
        uFogColor: { value: new THREE.Color('#0a1b38') },
        uFogDensity: { value: 0.0012 },
        uRipples: {
          value: [
            new THREE.Vector4(0, 0, 2, 0),
            new THREE.Vector4(0, 0, 2, 0),
            new THREE.Vector4(0, 0, 2, 0),
            new THREE.Vector4(0, 0, 2, 0),
          ],
        },
      },
      toneMapped: true,
    });
  }

  public update(params: WaterSystemUpdateParams): void {
    const {
      gl,
      scene,
      camera,
      waterObject,
      dt,
      nightMix,
      reducedMotion,
      keyDir,
      keyColor,
      skyHorizon,
      skyZenith,
      waterDeep,
      mistColor,
      fogColor,
      fogDensity,
      lanternIntensity,
      lanternColor,
      audioWaveBoost = 0,
      ripples,
      hideDuringReflection,
      setClipBelowWater,
    } = params;

    this.time += Math.min(0.05, Math.max(0, dt));
    const u = this.material.uniforms;
    u.uTime.value = this.time;
    u.uMotionScale.value = reducedMotion ? 0.18 : 1.0;
    u.uAudioBass.value = audioWaveBoost;
    u.uNightMix.value = nightMix;
    (u.uKeyDir.value as THREE.Vector3).copy(keyDir);
    (u.uKeyColor.value as THREE.Color).copy(keyColor);
    (u.uSkyHorizon.value as THREE.Color).copy(skyHorizon);
    (u.uSkyZenith.value as THREE.Color).copy(skyZenith);
    (u.uDeepColor.value as THREE.Color).copy(waterDeep);
    (u.uMistColor.value as THREE.Color).copy(mistColor);
    (u.uFogColor.value as THREE.Color).copy(fogColor);
    u.uFogDensity.value = fogDensity;
    u.uLanternIntensity.value = lanternIntensity;
    if (lanternColor) {
      (u.uLanternColor.value as THREE.Color).copy(lanternColor);
    }
    if (ripples) {
      const targetRipples = u.uRipples.value as THREE.Vector4[];
      for (let i = 0; i < 4; i++) {
        if (ripples[i]) targetRipples[i].copy(ripples[i]);
        else targetRipples[i].set(0, 0, 2, 0);
      }
    }

    // Position mirrored camera directly beneath water plane looking UPWARD across y=0
    this.mirrorCam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    this.mirrorCam.up.set(0, 1, 0);
    // Slightly wider vertical FOV gives distortion margin so ripples never hit target borders
    this.mirrorCam.fov = Math.min(60, camera.fov * 1.28);
    this.mirrorCam.aspect = camera.aspect;
    this.mirrorCam.near = camera.near;
    this.mirrorCam.far = camera.far;
    camera.getWorldDirection(this.reflectedDirection);
    this.reflectedDirection.y *= -1;
    this.mirrorCam.lookAt(this.reflectedDirection.add(this.mirrorCam.position));
    this.mirrorCam.updateMatrixWorld();
    this.mirrorCam.updateProjectionMatrix();

    this.reflMatrix.multiplyMatrices(
      this.mirrorCam.projectionMatrix,
      this.mirrorCam.matrixWorldInverse
    );

    // Half-rate reflection cadence on lowPerformance (always renders frame 0)
    const shouldRenderReflection = (!this.lowPerformance && !reducedMotion) || this.frameCounter % 2 === 0;
    this.mirrorDrawn = shouldRenderReflection;
    this.frameCounter++;
    if (!shouldRenderReflection) {
      return;
    }

    // Save renderer state cleanly so main pass & other themes are unaffected
    const prevTarget = gl.getRenderTarget();
    const prevToneMapping = gl.toneMapping;
    const prevShadowAuto = gl.shadowMap.autoUpdate;
    const prevClipping = gl.clippingPlanes;
    const prevLocalClip = gl.localClippingEnabled;
    const prevWaterVisible = waterObject.visible;
    const prevHiddenVis = (hideDuringReflection ?? []).map((o) => o.visible);

    try {
      waterObject.visible = false;
      if (hideDuringReflection) {
        for (const o of hideDuringReflection) o.visible = false;
      }
      setClipBelowWater(true);
      gl.clippingPlanes = this.clipPlanes;
      gl.localClippingEnabled = true;
      gl.shadowMap.autoUpdate = false;
      // Render linear HDR into HalfFloatType target; water fragment shader applies tone mapping once
      gl.toneMapping = THREE.NoToneMapping;

      gl.setRenderTarget(this.renderTarget);
      gl.clear();
      gl.render(scene, this.mirrorCam);
    } finally {
      gl.setRenderTarget(prevTarget);
      gl.toneMapping = prevToneMapping;
      gl.shadowMap.autoUpdate = prevShadowAuto;
      gl.clippingPlanes = prevClipping;
      gl.localClippingEnabled = prevLocalClip;
      setClipBelowWater(false);
      waterObject.visible = prevWaterVisible;
      if (hideDuringReflection) {
        for (let i = 0; i < hideDuringReflection.length; i++) {
          hideDuringReflection[i].visible = prevHiddenVis[i];
        }
      }
    }
  }

  public dispose(): void {
    this.renderTarget.dispose();
    this.material.dispose();
  }
}
