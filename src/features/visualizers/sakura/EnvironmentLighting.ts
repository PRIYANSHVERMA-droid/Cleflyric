import * as THREE from 'three';

/**
 * Shared physical moon direction aligned across SkyDome, directional moonlight,
 * FogSystem scatter, and WaterSystem's silver lake shimmer path.
 */
export const NIGHT_MOON_DIR = new THREE.Vector3(0.29, 0.21, -0.93).normalize();

/**
 * Shared diffused spring-morning sun direction aligned across SkyDome,
 * directional morning key light, FogSystem scatter, and WaterSystem sheen.
 */
export const DAY_SUN_DIR = new THREE.Vector3(-0.62, 0.36, -0.70).normalize();

export interface LightingColorTargets {
  skyZenith: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  mistColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  keyDir: THREE.Vector3;
  keyColor: THREE.Color;
  keyIntensity: number;
  rimColor: THREE.Color;
  rimIntensity: number;
  blossomKeyColor: THREE.Color;
  blossomFillColor: THREE.Color;
  blossomAmbientTop: THREE.Color;
  blossomAmbientBottom: THREE.Color;
  lanternIntensity: number;
  washiEmissive: number;
  waterDeep: THREE.Color;
  exposure: number;
}

export const NIGHT_LIGHTING: LightingColorTargets = {
  skyZenith: new THREE.Color('#030c20'),
  skyMid: new THREE.Color('#0b2752'),
  skyHorizon: new THREE.Color('#1b375a'),
  mistColor: new THREE.Color('#1d3857'),
  fogColor: new THREE.Color('#192f51'),
  fogDensity: 0.0012,
  hemiSky: new THREE.Color('#9aafd7'),
  hemiGround: new THREE.Color('#424452'),
  hemiIntensity: 1.24,
  keyDir: new THREE.Vector3(0.36, 0.42, -0.83).normalize(),
  keyColor: new THREE.Color('#c4daf7'),
  keyIntensity: 1.55,
  rimColor: new THREE.Color('#a7bce3'),
  rimIntensity: 1.47,
  blossomKeyColor: new THREE.Color('#cde1fa'),
  blossomFillColor: new THREE.Color('#395170'),
  blossomAmbientTop: new THREE.Color('#456491'),
  blossomAmbientBottom: new THREE.Color('#1c243d'),
  lanternIntensity: 4.3,
  washiEmissive: 3.3,
  waterDeep: new THREE.Color('#071d30'),
  exposure: 1.04,
};

export const DAY_LIGHTING: LightingColorTargets = {
  skyZenith: new THREE.Color('#83abca'),
  skyMid: new THREE.Color('#b2cee4'),
  skyHorizon: new THREE.Color('#efe3d8'),
  mistColor: new THREE.Color('#cedee5'),
  fogColor: new THREE.Color('#c8d8e2'),
  fogDensity: 0.0010,
  hemiSky: new THREE.Color('#e4eff7'),
  hemiGround: new THREE.Color('#899078'),
  hemiIntensity: 1.56,
  keyDir: new THREE.Vector3(-20.0, 15.0, 10.0).normalize(),
  keyColor: new THREE.Color('#ffe8cc'),
  keyIntensity: 2.18,
  rimColor: new THREE.Color('#d8dce6'),
  rimIntensity: 0.82,
  blossomKeyColor: new THREE.Color('#ffefe3'),
  blossomFillColor: new THREE.Color('#b8ccde'),
  blossomAmbientTop: new THREE.Color('#cfdbe6'),
  blossomAmbientBottom: new THREE.Color('#99858a'),
  lanternIntensity: 0.0,
  washiEmissive: 0.04,
  waterDeep: new THREE.Color('#365962'),
  exposure: 0.96,
};

export const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SKY_DOME_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uMoonDir;
  uniform vec3 uSunDir;
  uniform float uNightMix, uClock, uMoonPhase, uClouds, uAurora;
  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p *= 2.08;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y, -0.2, 1.0);
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
    col = mix(col, uZenith, smoothstep(0.18, 0.72, h));

    // Shared moon direction & local tangent basis for crisp lunar maria detail
    vec3 moonDir = normalize(uMoonDir);
    float mCos = dot(dir, moonDir);
    float moonDisc = smoothstep(0.999665, 0.999713, mCos);

    // Subtle atmospheric lunar aura (deep navy around it, zero washed-out grey corner)
    float mPos = max(0.0, mCos);
    float moonGlowTight = pow(mPos, 395.0) * 0.24;
    float moonGlowSoft = pow(mPos, 43.0) * 0.086;
    vec2 highCloud = dir.xz / max(0.14, dir.y + 0.21);
    float veil = smoothstep(0.32, 0.77, fbm2(highCloud * vec2(1.7, 4.8)+vec2(uClock*.009,0.)));
    col += vec3(0.35, 0.56, 0.93) * ((moonGlowTight + moonGlowSoft)*(.08+.92*uMoonPhase) + 0.036 * veil) * uNightMix;

    // Sparse delicate starfield dimmed naturally around horizon and moon aura
    float horizonMask = smoothstep(0.06, 0.34, dir.y);
    float moonMask = 1.0 - smoothstep(0.92, 0.996, mPos);
    vec2 skyUv = vec2(atan(dir.x, -dir.z), asin(clamp(dir.y, -1.0, 1.0))) * 58.0;
    vec2 cell = floor(skyUv);
    vec2 f = fract(skyUv) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.952) {
      vec2 starOff = (vec2(hash21(cell + 17.3), hash21(cell + 39.7)) - 0.5) * 0.62;
      float d = length(f - starOff);
      float bright = smoothstep(0.952, 0.998, rnd);
      float starDot = (1.0 - smoothstep(0.009, 0.068, d)) * bright;
      vec3 starCol = mix(vec3(0.80, 0.88, 1.0), vec3(1.0, 0.95, 0.88), hash21(cell + 71.1));
      col += starCol * starDot * horizonMask * moonMask * uNightMix * 0.62;
    }

    // Photorealistic full moon disc with gentle maria shading and limb darkening
    if (moonDisc > 0.001) {
      vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
      vec3 mUp = cross(moonDir, mRight);
      vec2 mUv = vec2(dot(dir - moonDir, mRight), dot(dir - moonDir, mUp)) / 0.025;
      float r2 = clamp(dot(mUv, mUv), 0.0, 1.0);
      float limb = sqrt(max(0.0, 1.0 - r2));
      float mare = fbm2(mUv * 2.4 + vec2(3.7, 1.9));
      float detail = fbm2(mUv * 5.8 - vec2(1.2, 4.3));
      float albedo = mix(0.46, 1.0, smoothstep(0.36, 0.66, mare * 0.72 + detail * 0.28));
      vec3 moonCol = mix(vec3(0.56, 0.66, 0.82), vec3(0.92, 0.95, 1.0), albedo);
      moonCol *= mix(0.72, 1.0, limb) * 1.86;
      float phase=(1.-uMoonPhase)*3.141593;
      float sunlit=smoothstep(-.028,.028,limb*cos(phase)+mUv.x*sin(phase));
      col = mix(col, mix(col*.84,moonCol,sunlit), moonDisc * uNightMix);
    }

    // Gentle misty Japanese spring clouds & warm horizon diffusion during day
    float dayMix = 1.0 - uNightMix;
    if (dayMix > 0.001) {
      float elev = max(0.0, dir.y);
      vec2 cloudUv = dir.xz / (elev + 0.28);
      float c1 = fbm2(cloudUv * vec2(1.15, 2.2) + vec2(1.4, 3.2));
      float c2 = fbm2(cloudUv * vec2(2.4, 4.1) - vec2(2.1, 0.8));
      float cloud = smoothstep(0.36, 0.78, c1 * 0.68 + c2 * 0.32);
      float cloudMask = smoothstep(0.05, 0.22, elev) * (1.0 - smoothstep(0.55, 0.92, elev));
      col = mix(col, vec3(0.93, 0.94, 0.95), cloud * cloudMask * 0.44 * dayMix);

      vec3 sunDir = normalize(uSunDir);
      float sCos = max(0.0, dot(dir, sunDir));
      vec3 sunWash = vec3(0.97, 0.92, 0.87) * (pow(sCos, 8.0) * 0.11 + pow(sCos, 2.5) * 0.04);
      col += sunWash * dayMix;
    }

    if(uAurora>.01){
      float x=dir.x*9.+uClock*.045;
      float y=dir.y-.21-.04*sin(x)-.023*sin(x*2.8);
      float curtain=exp(-abs(y)*18.)*(.32+.68*vnoise(vec2(x*16.,uClock*.23)));
      col+=mix(vec3(.03,.44,.28),vec3(.27,.09,.42),smoothstep(-.02,.07,y))*curtain*uAurora*uNightMix;
    }
    col = mix(col,mix(vec3(.31,.39,.45),vec3(.011,.026,.058),uNightMix)*(.62+.65*veil),
      clamp(uClouds*(.46+.48*veil),0.,.94));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SKY_DOME_VERT,
    fragmentShader: SKY_DOME_FRAG,
    uniforms: {
      uZenith: { value: NIGHT_LIGHTING.skyZenith.clone() },
      uMid: { value: NIGHT_LIGHTING.skyMid.clone() },
      uHorizon: { value: NIGHT_LIGHTING.skyHorizon.clone() },
      uMoonDir: { value: NIGHT_MOON_DIR.clone() },
      uSunDir: { value: DAY_SUN_DIR.clone() },
      uNightMix: { value: 1.0 }, uClock:{value:0}, uMoonPhase:{value:1}, uClouds:{value:0}, uAurora:{value:0},
    },
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: true,
  });
}

export function lerpColor(
  out: THREE.Color,
  dayColor: THREE.Color,
  nightColor: THREE.Color,
  nightMix: number
): THREE.Color {
  return out.copy(dayColor).lerp(nightColor, nightMix);
}
