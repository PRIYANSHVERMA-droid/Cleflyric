import * as THREE from 'three';
import type { AudioReactiveState } from './AudioReactiveSystem';

function ellipsoid(
  parent: THREE.Object3D,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  a: number,
  b: number,
  c: number
) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), mat);
  m.scale.set(a, b, c);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function bird(swan: boolean, white: THREE.Material, ink: THREE.Material, orange: THREE.Material) {
  const g = new THREE.Group();
  ellipsoid(g, white, 0, 0, 0, 0.42, 0.16, 0.17);
  const path = new THREE.CatmullRomCurve3(
    (swan
      ? [
          [0.19, 0, 0],
          [0.36, 0.26, 0],
          [0.24, 0.5, 0],
          [0.29, 0.69, 0],
          [0.4, 0.71, 0],
        ]
      : [
          [0.22, 0, 0],
          [0.56, 0.06, 0],
          [0.86, 0.04, 0],
        ]
    ).map((v) => new THREE.Vector3(...v))
  );
  g.add(new THREE.Mesh(new THREE.TubeGeometry(path, 14, 0.049, 6), white));
  const x = swan ? 0.4 : 0.86,
    y = swan ? 0.71 : 0.04;
  ellipsoid(g, white, x, y, 0, 0.106, 0.078, 0.073);
  ellipsoid(g, orange, x + 0.13, y - 0.034, 0, swan ? 0.085 : 0.18, 0.032, 0.034).rotation.z = -0.22;
  for (const side of [-1, 1]) {
    if (!swan) ellipsoid(g, ink, -0.64, -0.016, side * 0.043, 0.48, 0.021, 0.017);
    const pivot = new THREE.Group();
    pivot.name = side === 1 ? 'near' : 'far';
    pivot.position.set(0, 0.05, side * 0.08);
    g.add(pivot);
    ellipsoid(pivot, white, -0.076, 0, side * 0.32, 0.305, 0.064, 0.43);
    ellipsoid(pivot, swan ? white : ink, -0.22, 0.015, side * 0.79, 0.247, 0.045, 0.38).rotation.y =
      -side * 0.3;
    if (swan) {
      pivot.scale.set(0.77, 0.88, 0.115);
      pivot.rotation.x = -side * 0.46;
    }
  }
  return g;
}

export class Wildlife {
  readonly group = new THREE.Group();
  private readonly swarm: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly cranes: THREE.Group[] = [];
  private readonly swans: THREE.Group[] = [];
  private readonly bugs: THREE.Group[] = [];
  private t = 0;
  constructor(low: boolean) {
    const white = new THREE.MeshStandardMaterial({ color: 0xede8da });
    const black = new THREE.MeshStandardMaterial({ color: 0x201d27 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xe69432 });
    for (let i = 0; i < (low ? 2 : 4); i++) this.cranes.push(bird(false, white, black, gold));
    for (let i = 0; i < 2; i++) this.swans.push(bird(true, white, black, gold));
    const blue = new THREE.MeshStandardMaterial({ color: 0x8cdbde, transparent: true, opacity: 0.68 });
    for (let i = 0; i < (low ? 3 : 9); i++) {
      const g = new THREE.Group(),
        dragon = i % 3 === 0;
      ellipsoid(g, black, 0, 0, 0, dragon ? 0.098 : 0.04, 0.009, 0.009);
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        g.add(pivot);
        ellipsoid(
          pivot,
          dragon ? blue : i % 2 ? gold : white,
          0,
          0,
          0.065 * side,
          dragon ? 0.021 : 0.058,
          0.008,
          0.072
        );
      }
      this.bugs.push(g);
    }
    const geo = new THREE.BufferGeometry();
    const pts = [];
    for (let i = 0; i < (low ? 54 : 145); i++) {
      const a = i * 2.39996,
        r = 2.4 + ((i * 1.639) % 7);
      pts.push(Math.cos(a) * r, 0.32 + 1.9 * ((i * 0.681) % 1) ** 2, Math.sin(a) * r * 0.56 + 1.8);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.swarm = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 }, power: { value: 0 } },
        depthWrite: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        vertexShader: `uniform float t,power; varying float light;
        void main(){
          float h=position.x*17.+position.z*5.;
          vec3 p=position+vec3(sin(.74*t+h)*.58,sin(t*1.18+h)*.16,cos(.52*t+h)*.72);
          vec4 v=modelViewMatrix*vec4(p,1.);
          light=power*pow(.5+.5*sin(t*(1.04+.46*sin(h))+h),3.);
          gl_Position=projectionMatrix*v;
          gl_PointSize=clamp((160.+130.*light)/max(1.,-v.z),2.,40.);
        }`,
        fragmentShader: `varying float light;
        void main(){
          float d=length(gl_PointCoord-.5);
          gl_FragColor=vec4(1.,.87,.33,light*(.9*exp(-d*d*260.)+.32*exp(-d*d*17.)));
        }`,
      })
    );
    this.swarm.renderOrder = 5;
    this.group.add(this.swarm, ...this.cranes, ...this.swans, ...this.bugs);
  }
  update(dt: number, night: number, wet: number, reduced: boolean, audio: AudioReactiveState) {
    if (!this.group.visible) return;
    this.t += dt * (reduced ? 0.13 : 1);
    const t = this.t;
    this.swarm.visible = night > 0.04;
    this.swarm.material.uniforms.t.value = t;
    this.swarm.material.uniforms.power.value =
      night * (0.78 + audio.petalShimmer * 3 + audio.pulse * 0.32) * Math.max(0, 1 - wet * 0.95);
    this.swans.forEach((g, i) => {
      const a = t * 0.021 + 0.24 * i + 2.3;
      g.position.set(Math.cos(a) * 12, 0.054 + 0.008 * Math.sin(t * 2 + i), Math.sin(a) * 4 - 5.9);
      g.rotation.y = Math.atan2(-4 * Math.cos(a), -12 * Math.sin(a));
      g.scale.setScalar(0.77 - i * 0.077);
      g.visible = night < 0.79;
    });
    this.cranes.forEach((g, i) => {
      const x = ((t * 2.5 + 14) % 240) - 56 - i * 2.35;
      g.visible = x > -42 && x < 45 && night < 0.64 && !reduced;
      if (!g.visible) return;
      g.scale.setScalar(0.66);
      g.position.set(x, 10.9 + i * 0.5 + Math.sin(t * 0.7 + i) * 0.18, -29 + Math.sin(i * 3.7) * 2);
      const a = 0.58 * Math.sin(t * 4.7 + i * 0.62);
      g.getObjectByName('near')!.rotation.x = a;
      g.getObjectByName('far')!.rotation.x = -a;
    });
    this.bugs.forEach((g, i) => {
      g.visible = night < 0.5 && wet < 0.42 && !reduced;
      if (!g.visible) return;
      const a = i * 2.4 + t * 0.36,
        h = i % 3 === 0 ? 0.42 : 1.58;
      g.position.set(5 * Math.cos(a), h + 0.24 * Math.sin(2 * a + t), 3.1 + 1.9 * Math.sin(a));
      g.rotation.y = -a - 1.57;
      g.children[1].rotation.x = Math.sin(t * (i % 3 ? 23 : 49)) * 0.94;
      g.children[2].rotation.x = -g.children[1].rotation.x;
    });
  }
  dispose() {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
  }
}
