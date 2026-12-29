import * as THREE from 'three';
import { settings } from './SakuraSettings';
import type { AudioReactiveState } from './AudioReactiveSystem';

// Integrate a thin illuminated fog bank behind the island. Project the samples
// along the light vector onto a moving, broken cloud shadow.
const volume = `
  uniform float t, night, mist, light;
  varying vec3 world;
  float stripe(float u) {
    return pow(.5+.5*sin(u*1.6+.65*sin(u*2.9)+.7*sin(u*.61)), 3.);
  }
  void main(){
    vec3 dir = normalize(world-cameraPosition);
    vec3 sun = mix(vec3(-.62,.36,-.7),vec3(.29,.21,-.93),night);
    float sum = 0.;
    for (int i=0; i<6; ++i) {
      vec3 p = world + dir * (float(i)*1.05);
      vec2 uv = p.xz - sun.xz*(p.y/sun.y);
      float x = uv.x + .24*uv.y + .09*t;
      sum += (.14 + stripe(x)*.45 + stripe(x*.48)*.65) *
             smoothstep(-1.,2.,p.y)*(1.-smoothstep(3.,13.,p.y));
    }
    float scatter = pow(max(0.,dot(dir,normalize(sun))),8.);
    float glow = sum/6.*(.19+.81*scatter)*light*(1.+.7*mist);
    gl_FragColor = vec4(mix(vec3(1.,.83,.58),vec3(.38,.64,1.),night),glow*.125);
  }
`;
const drops = `
  uniform float t, snow;
  attribute vec3 seed;
  varying float fade;
  varying vec2 coord;
  void main(){
    float v = fract(seed.y-t*mix(.52,.049,snow)*(.83+.32*seed.x));
    float w = seed.z*119.;
    vec3 p = vec3((seed.x-.5)*46.,v*17.,seed.z*51.-22.);
    p.x += .12*(12.-p.y)+snow*.64*sin(t*.8+w);
    p.z += snow*.37*sin(t+w);
    vec4 view = modelViewMatrix*vec4(p,1.);
    view.xy += (position.xy-vec2(position.y*.12,0.))*mix(vec2(.016,.29),vec2(.048),snow)* (.65+seed.x);
    fade = smoothstep(1.5,8.,-view.z)*(1.-smoothstep(24.,48.,-view.z))*smoothstep(0.,.02,v);
    coord = uv-.5;
    gl_Position = projectionMatrix*view;
  }
`;

export class Weather {
  readonly group = new THREE.Group();
  readonly u = {
    t: { value: 0 },
    night: { value: 1 },
    snow: { value: 0 },
    rain: { value: 0 },
    mist: { value: 0 },
    light: { value: 1 },
  };
  private readonly bank: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly spray: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly count: number;
  constructor(low: boolean) {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec3 world;
        void main(){vec4 p=modelMatrix*vec4(position,1.);world=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader: volume,
    });
    this.bank = new THREE.Mesh(new THREE.PlaneGeometry(100, 18), mat);
    this.bank.position.set(0, 9, -8);
    this.bank.renderOrder = 3;
    const geo = new THREE.PlaneGeometry();
    this.count = low ? 1750 : 5200;
    const seed = Float32Array.from({ length: this.count * 3 }, () => Math.random());
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 3));
    this.spray = new THREE.InstancedMesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        transparent: true,
        depthWrite: false,
        vertexShader: drops,
        fragmentShader: `uniform float night, rain, snow;
        varying float fade; varying vec2 coord;
        void main(){
          float mask=1.-smoothstep(.06,.51,length(coord));
          gl_FragColor=vec4(mix(vec3(.95,.97,1.),vec3(.69,.83,1.),night),
            fade*mask*(rain*.30+snow*.91));
        }`,
      }),
      this.count
    );
    this.spray.frustumCulled = false;
    this.spray.renderOrder = 8;
    this.group.add(this.bank, this.spray);
  }
  update(dt: number, night: number, reduced: boolean, audio: AudioReactiveState) {
    const { weather, shafts } = settings();
    const u = this.u;
    u.t.value += dt * (reduced ? 0.12 : 1);
    u.night.value = night;
    const rain = weather === 'Rain' ? 0.55 : weather === 'Downpour' ? 1 : 0;
    const snow = weather === 'Snow' ? 1 : 0;
    const ease = 1 - Math.exp(-dt * 1.6);
    u.rain.value += (rain - u.rain.value) * ease;
    u.mist.value += ((weather === 'Mist' ? 1 : rain * 0.78 + snow * 0.42) - u.mist.value) * ease;
    u.snow.value = snow;
    u.light.value = (1 + audio.swell * 0.45 + audio.atmosphereBoost) * (1 - u.rain.value * 0.78);
    this.bank.visible = shafts;
    this.spray.visible = snow > 0 || u.rain.value > 0.015;
    this.spray.count = Math.floor(this.count * (reduced ? 0.2 : 1) * (snow ? 0.4 : 0.56 + rain * 0.44));
  }
  dispose() {
    this.bank.geometry.dispose();
    this.bank.material.dispose();
    this.spray.geometry.dispose();
    this.spray.material.dispose();
    this.spray.dispose();
  }
}
