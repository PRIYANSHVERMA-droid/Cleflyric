import * as THREE from 'three';

// Blender's Flow UVs are (cross-stream, elapsed flight fraction). Linear
// motion along v accelerates in world space on each parabolic drop.
const noise = /* glsl */ `
  float cascadeHash(vec2 p){
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float cascadeNoise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(cascadeHash(i),cascadeHash(i+vec2(1.,0.)),f.x),
               mix(cascadeHash(i+vec2(0.,1.)),cascadeHash(i+1.),f.x),f.y);
  }
`;
const fallsVert = /* glsl */ `
  uniform vec3 state;
  varying vec2 vFlow;
  varying vec3 vPos;
  void main(){
    vFlow=uv;
    vec3 p=position;
    float t=state.x;
    float fall=uv.y;
    float wobble=sin(p.x*8.5+fall*6.-t*5.)+.51*sin(p.x*19.+fall*8.-t*7.5);
    p.x+=wobble*.035*fall;
    p.z+=.054*wobble*fall;
    vPos=(modelMatrix*vec4(p,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
  }
`;
const fallsFrag = /* glsl */ `
  varying vec2 vFlow;
  varying vec3 vPos;
  uniform vec3 state;
  ${noise}
  void main(){
    float v=vFlow.y;
    float lower=1.-smoothstep(2.10,2.58,vPos.y);
    float t=state.x;
    float u=vFlow.x;
    float sheet=vPos.x*.5+u*2.6;
    // Two independent stream scales separate the glassy lip from aerated
    // water and ragged individual threads lower down the fall.
    float drift=cascadeNoise(vec2(sheet*1.7,v*2.5-t*.84))-.5;
    float crossFlow=sheet+drift*(.12+.26*v);
    float clock=v-t*mix(1.14,1.37,lower);
    float ribs=cascadeNoise(vec2(crossFlow*4.,clock*2.7));
    float strands=cascadeNoise(vec2(crossFlow*11.,clock*5.4+1.71));
    float lace=cascadeNoise(vec2(crossFlow*7.,clock*17.));
    float body=.52*ribs+.31*strands+.17*lace;
    float edge=min(u,1.-u);
    float opacity=smoothstep(.0,.12,edge+.094*drift*v);
    opacity*=mix(.38,.97,smoothstep(.19,.71,body+.2*v));
    float foam=smoothstep(.26,.84,body+.085*v+.10*pow(v,5.));
    vec3 shadow=mix(vec3(.125,.233,.241),vec3(.009,.028,.064),state.y);
    vec3 white=mix(vec3(.90,1.02,1.08),vec3(.165,.275,.445),state.y);
    vec3 col=mix(shadow,white,foam);
    col*=.91+.18*lace;
    col=mix(col,mix(vec3(.60,.68,.70),vec3(.018,.045,.092),state.y),.16+state.z*.32);
    gl_FragColor=vec4(col,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Sprites are placed only around the two impact zones. Small fast drops
// follow ballistic arcs. The wider suspended mist spreads and fades slowly.
function makeSpray(state: THREE.Vector3) {
  const positions: number[] = [],
    seeds: number[] = [];
  for (let i = 0; i < 260; i++) {
    const upper = i % 3 === 0;
    const f = (i * 0.61803399) % 1;
    const mist = i % 5 === 0;
    const x = upper
      ? 15.4 + (f - 0.5) * 1.64
      : f < 0.64
        ? 14.72 + (f - 0.32) * 1.91
        : 16.08 + (f - 0.82) * 2.07;
    positions.push(x - 0.78, upper ? 2.28 : 0.028, upper ? -38.37 : -36.52 - (x > 15.5 ? 0.26 : 0));
    seeds.push((i * 0.47362) % 1, (i * 0.878031) % 1, mist ? 1 : 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { state: { value: state } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 seed;
      uniform vec3 state;
      varying float vAlpha;
      void main(){
        float mist=seed.z;
        float f=fract(seed.x+state.x*mix(1.45,.48,mist)*(.79+seed.y*.61));
        vec3 p=position;
        float s=position.y>1.? .63:1.;
        float height=(.13+.53*seed.y)*s;
        p.y+=mix(4.*height*f*(1.-f),f*(.62+height),mist);
        p.x+=s*(seed.x-.5)*f*(1.55+mist*1.41);
        p.z+=s*(.05+f*(.28+.88*seed.y));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((mix(131.,1760.,mist)*s*(.65+seed.y*.55))/max(1.,-eye.z),1.,46.);
        vAlpha=sin(f*3.14159)*mix(.71,.24,mist);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 state;
      varying float vAlpha;
      void main(){
        float radius=length(gl_PointCoord-.5);
        float a=1.-smoothstep(.02,.5,radius);
        gl_FragColor=vec4(mix(vec3(.96,.99,1.),vec3(.44,.65,.89),state.y),a*a*vAlpha);
      }
    `,
  });
  const spray = new THREE.Points(geo, mat);
  spray.renderOrder = 4;
  spray.name = 'CascadeSpray';
  return spray;
}

// The same stone color attribute is available in Blender. In the player,
// break up broad faces with beds of shale and dark water stains.
function weatherLedges(cliff: THREE.Mesh) {
  const material = cliff.material as THREE.MeshStandardMaterial;
  const fogHook = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'sakura-cascade-rocks';
  material.onBeforeCompile = (shader, gl) => {
    fogHook.call(material, shader, gl);
    shader.vertexShader =
      'varying vec3 vCliff;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vCliff=position;'
      );
    shader.fragmentShader =
      'varying vec3 vCliff;\n' +
      noise +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 face=vCliff.xy+vec2(.37,.19)*vCliff.z;
      float veins=cascadeNoise(face*vec2(1.6,5.3)+cascadeNoise(face*2.4));
      float grain=cascadeNoise(face*12.4);
      float wet=1.-smoothstep(1.1,2.75,abs(vCliff.x-14.56)+.4*veins);
      float moss=smoothstep(.45,.79,veins*.62+grain*.38)*(1.-wet);
      diffuseColor.rgb*=mix(.55,1.43,.58*veins+.42*grain)*(1.-.37*wet);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.106,.034),moss*.62);`
      );
  };
}

export function bindWaterfall(village: THREE.Group) {
  const cliff = village.getObjectByName('Cliff');
  if (cliff instanceof THREE.Mesh) weatherLedges(cliff);
  const state = new THREE.Vector3(0, 1, 0);
  const sheet = village.getObjectByName('Falls');
  if (sheet instanceof THREE.Mesh) {
    sheet.material.dispose();
    sheet.material = new THREE.ShaderMaterial({
      uniforms: { state: { value: state } },
      vertexShader: fallsVert,
      fragmentShader: fallsFrag,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    sheet.renderOrder = 1;
    sheet.add(makeSpray(state));
  }
  return state;
}
