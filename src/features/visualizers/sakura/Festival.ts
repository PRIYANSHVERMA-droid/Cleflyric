import * as THREE from 'three';
import { settings, interaction } from './SakuraSettings';
import type { AudioReactiveState } from './AudioReactiveSystem';
import type { PetalSystem } from './PetalSystem';

const sparkVertex = `
 uniform float age, meteor;
 varying float alpha;
 attribute float seed;
 void main(){
   vec3 p;
   if(meteor>.5){
     float a=age-seed*.43;
     p=vec3(-31.+a*18.,24.-a*5.3,-55.);
     alpha=(1.-seed)*smoothstep(.0,.28,a)*(1.-smoothstep(1.1,1.68,age));
   }else{
     vec3 c=vec3(-22.,14.,-32.);
     float speed=(1.-exp(-age*1.35))*4.2;
     p=c+position*speed;
     p.y-=age*age*.52;
     alpha=smoothstep(.0,.26,age)*(1.-smoothstep(1.+seed,2.65,age))*(.74+.26*sin(seed*50.+age*11.));
   }
   gl_PointSize=meteor>.5?2.5:2.+seed*2.;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 }
`;
export class Festival {
  readonly group = new THREE.Group();
  private readonly lanterns: THREE.InstancedMesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private readonly halos: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly stars: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly fish = new THREE.Mesh(
    new THREE.SphereGeometry(1, 16, 8),
    new THREE.MeshStandardMaterial({ color: 0xdb6324 })
  );
  private readonly obj = new THREE.Object3D();
  private time = 0;
  private timer = 32;
  private leap = 3;
  private rise = 0;
  private lastBloom = 0;
  private cycle = 0;

  constructor(low: boolean) {
    const n = low ? 21 : 44;
    const power = { value: 1 };
    this.lanterns = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.3, 0.43, 0.3),
      new THREE.ShaderMaterial({
        uniforms: { power },
        vertexShader: `varying vec2 v; varying float side;
        void main(){ v=uv;side=abs(normal.z)*.32+.68;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform float power; varying vec2 v; varying float side;
        void main(){
          vec2 p=abs(v-.5);
          float paper=1.-smoothstep(.431,.451,max(p.x,p.y));
          vec3 flame=mix(vec3(1.75,.34,.04),vec3(3.,1.62,.47),exp(-dot(p,p)*11.));
          gl_FragColor=vec4(mix(vec3(.044,.014,.007),flame*power*side,paper),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
      n
    );
    this.lanterns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.lanterns.frustumCulled = false;
    const halo = new THREE.BufferGeometry();
    halo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.halos = new THREE.Points(
      halo,
      new THREE.ShaderMaterial({
        uniforms: { power },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `void main(){vec4 p=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*p;gl_PointSize=clamp(1280./max(1.,-p.z),8.,120.);}`,
        fragmentShader: `uniform float power; void main(){vec2 p=gl_PointCoord-.5;
        gl_FragColor=vec4(1.,.45,.075,.43*power*exp(-dot(p,p)*21.));}`,
      })
    );
    this.halos.frustumCulled = false;
    this.halos.renderOrder = 5;
    const data = new THREE.BufferGeometry(),
      dir = [],
      seed = [];
    for (let i = 0; i < 288; i++) {
      const a = i * 2.39996,
        h = i / 144 - 1,
        r = Math.sqrt(1 - h * h) * (0.82 + 0.18 * Math.cos(i * 79));
      dir.push(Math.cos(a) * r, h, Math.sin(a) * r);
      seed.push((i * 0.754877) % 1);
    }
    data.setAttribute('position', new THREE.Float32BufferAttribute(dir, 3));
    data.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 1));
    this.stars = new THREE.Points(
      data,
      new THREE.ShaderMaterial({
        uniforms: { age: { value: 10 }, meteor: { value: 1 } },
        depthWrite: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        vertexShader: sparkVertex,
        fragmentShader: `uniform float meteor; varying float alpha;
        void main(){float d=length(gl_PointCoord-.5);
          gl_FragColor=vec4(mix(vec3(1.,.62,.28),vec3(.68,.82,1.),meteor),alpha*(1.-smoothstep(.1,.49,d))*(meteor>.5?.16:1.));}`,
      })
    );
    this.stars.frustumCulled = false;
    this.fish.scale.set(0.285, 0.082, 0.067);
    this.group.add(this.lanterns, this.halos, this.stars, this.fish);
  }

  update(dt: number, night: number, audio: AudioReactiveState, reduced: boolean, petals: PetalSystem) {
    const opt = settings();
    this.time += dt * (reduced ? 0.1 : 1);
    const t = this.time;
    const show = opt.festival;
    const trigger = audio.bloom > 0.9 && this.lastBloom < 0.9;
    this.lastBloom = audio.bloom;
    this.lanterns.visible = this.halos.visible = show;
    if (show) {
      if (trigger && !reduced) this.rise = 1;
      this.rise = Math.max(0, this.rise - dt * 0.08);
      this.lanterns.material.uniforms.power.value = 0.62 + 0.45 * night + audio.lanternBoost;
      const pts = this.halos.geometry.getAttribute('position');
      for (let i = 0; i < this.lanterns.count; i++) {
        const obj = this.obj;
        const phase = i * 74.38;
        const air = i % 4 === 1;
        const z = air ? -14 - (i % 7) : Math.sin(phase) * 10 - 1;
        let x = Math.cos(i * 2.4) * 14;
        if (Math.abs(x) < 5 && z < 5) x += x > 0 ? 5 : -5;
        const y = air ? 0.62 + ((t * 0.24 + i * 4.93) % 13) : 0.214 + 0.018 * Math.sin(t * 1.42 + phase);
        obj.position.set(x + 0.36 * Math.sin(0.26 * t + i), y, z + 0.43 * Math.sin(t * 0.17 + phase));
        obj.rotation.set(
          0.032 * Math.sin(t + i),
          phase + 0.16 * Math.sin(0.53 * t + i),
          0.053 * Math.cos(t + i)
        );
        obj.scale.setScalar((0.78 + 0.21 * Math.sin(i * 49)) * (air ? 1.1 : 1) + this.rise * 0.05);
        obj.updateMatrix();
        this.lanterns.setMatrixAt(i, obj.matrix);
        pts.setXYZ(i, obj.position.x, obj.position.y, obj.position.z + 0.08);
      }
      pts.needsUpdate = true;
      this.lanterns.instanceMatrix.needsUpdate = true;
    }
    const u = this.stars.material.uniforms;
    this.timer -= dt;
    const request = interaction.event;
    interaction.event = '';
    if (
      !reduced &&
      request !== 'Petal storm' &&
      (request || (opt.events && (this.timer < 0 || (trigger && this.timer < 16))))
    ) {
      const event =
        request ||
        (night < 0.5 ? 'Koi jump' : show && this.cycle % 2 === 0 ? 'Fireworks' : 'Shooting star');
      if (event === 'Koi jump') {
        if (!opt.wildlife) return;
        this.leap = 0;
        petals.splash(-6.1, 5.2, 0.73);
      } else {
        u.age.value = 0;
        u.meteor.value = event === 'Shooting star' ? 1 : 0;
      }
      this.timer = 44 + ((this.cycle++ * 23) % 41);
    }
    u.age.value += dt;
    this.stars.visible = !reduced && u.age.value < 2.76;
    this.leap += dt;
    this.fish.visible = !reduced && this.leap < 0.74 && opt.wildlife;
    if (this.fish.visible) {
      const a = this.leap / 0.74;
      this.fish.position.set(-6.1 + 1.57 * a, 2.04 * a * (1 - a) - 0.04, 5.2);
      this.fish.rotation.z = Math.atan2(2.04 * (1 - 2 * a), 1.57);
      if (this.leap + dt >= 0.74) petals.splash(-4.53, 5.2, 1.24);
    }
  }
  dispose() {
    for (const mesh of [this.lanterns, this.halos, this.stars, this.fish]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.lanterns.dispose();
  }
}
