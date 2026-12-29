import { bindWaterfall } from './Waterfall';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { resolveThemeAsset } from '@/utils/themeAssets';

export interface SakuraCameraAnchor {
  position: [number, number, number];
  target?: [number, number, number];
  fov: number;
}

export interface SakuraEnvironmentMetadata {
  source: string;
  phase: number;
  counts: {
    blossoms: number;
    sedges: number;
    cedarsNear?: number;
    cedarsFar?: number;
  };
  lanternLightPos: [number, number, number];
  canopyCenter: [number, number, number];
  canopyRadius: number;
  canopyBounds: {
    min: [number, number, number];
    max: [number, number, number];
  };
  waterBounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  mountainBounds?: Record<
    string,
    {
      min: [number, number, number];
      max: [number, number, number];
    }
  >;
  cameras: {
    acrossWater: SakuraCameraAnchor;
    reflection: SakuraCameraAnchor;
    wide: SakuraCameraAnchor;
  };
}

export interface LoadedSakuraAssets {
  metadata: SakuraEnvironmentMetadata;
  treeWood: THREE.Group;
  island: THREE.Group;
  village: THREE.Group;
  waterfall: THREE.Vector3;
  windows: THREE.MeshStandardMaterial | null;
  lantern: THREE.Group;
  water: THREE.Group;
  mountains: THREE.Group;
  animations: Array<{ target: THREE.Object3D; clip: THREE.AnimationClip }>;
  sedgeGeometry: THREE.BufferGeometry;
  sedgeBaseMaterial: THREE.Material | null;
  sedgeInstances: Float32Array;
  blossomSprayGeometry: THREE.BufferGeometry;
  blossomAtlas: THREE.Texture;
  blossomInstances: Float32Array;
  crown: Float32Array;
  shore: THREE.DataTexture;
  shorePetals: THREE.Group;
  cedarNearGeometries: THREE.BufferGeometry[];
  cedarFarGeometries: THREE.BufferGeometry[];
  cedarNearInstances: Float32Array;
  cedarFarInstances: Float32Array;
}

const ASSET_BASE = 'sakura/glb';

function assetUrl(file: string): string {
  return resolveThemeAsset('sakura', `${ASSET_BASE}/${file}`);
}

function loadGLTF(loader: GLTFLoader, url: string): Promise<GLTF> {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
}

function loadTexture(url: string): Promise<THREE.Texture> {
  const texLoader = new THREE.TextureLoader();
  texLoader.setCrossOrigin('anonymous');
  return new Promise((resolve, reject) => {
    texLoader.load(url, resolve, undefined, reject);
  });
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

async function fetchBuffer(url: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  return res.arrayBuffer();
}

async function fetchFloat32(url: string, signal?: AbortSignal): Promise<Float32Array> {
  return new Float32Array(await fetchBuffer(url, signal));
}

function extractFirstMesh(root: THREE.Object3D): {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | null;
} {
  let found: THREE.Mesh | null = null;
  root.traverse((obj) => {
    if (!found && (obj as THREE.Mesh).isMesh) {
      found = obj as THREE.Mesh;
    }
  });
  if (!found) {
    throw new Error('No mesh found in GLB asset');
  }
  const mesh = found as THREE.Mesh;
  mesh.updateMatrixWorld(true);
  const geometry = mesh.geometry.clone();
  // Bake any node-level transform into the prototype geometry for InstancedMesh use
  if (!mesh.matrixWorld.equals(new THREE.Matrix4())) {
    geometry.applyMatrix4(mesh.matrixWorld);
  }
  const mat = Array.isArray(mesh.material) ? (mesh.material[0] ?? null) : (mesh.material ?? null);
  return {
    geometry,
    material: mat ? mat.clone() : null,
  };
}

function disposeObjectResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Points)) return;
    const mesh = obj as THREE.Mesh | THREE.Points;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat) continue;
      for (const value of Object.values(mat)) {
        if (value && (value as THREE.Texture).isTexture) {
          (value as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    }
  });
}

function extractNamedGeometries(root: THREE.Object3D): THREE.BufferGeometry[] {
  const found: Array<{ name: string; geo: THREE.BufferGeometry }> = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.updateMatrixWorld(true);
    const geo = mesh.geometry.clone();
    if (!mesh.matrixWorld.equals(new THREE.Matrix4())) {
      geo.applyMatrix4(mesh.matrixWorld);
    }
    found.push({ name: mesh.name || '', geo });
  });
  found.sort((a, b) => a.name.localeCompare(b.name));
  return found.map((entry) => entry.geo);
}

export async function loadSakuraAssets(signal?: AbortSignal): Promise<LoadedSakuraAssets> {
  const gltfLoader = new GLTFLoader();
  gltfLoader.setCrossOrigin('anonymous');

  const [
    metadata,
    treeGltf,
    islandGltf,
    villageGltf,
    lanternGltf,
    waterGltf,
    mountainsGltf,
    cedarNearGltf,
    cedarFarGltf,
    sedgeGltf,
    sprayGltf,
    blossomAtlas,
    blossomInstances,
    sedgeInstances,
    cedarNearInstances,
    cedarFarInstances,
    crown,
    litter,
    bed,
  ] = await Promise.all([
    fetchJson<SakuraEnvironmentMetadata>(assetUrl('metadata.json'), signal),
    loadGLTF(gltfLoader, assetUrl('tree_wood_detail.glb')),
    loadGLTF(gltfLoader, assetUrl('island_detail.glb')),
    loadGLTF(gltfLoader, assetUrl('architecture.glb')),
    loadGLTF(gltfLoader, assetUrl('lantern.glb')),
    loadGLTF(gltfLoader, assetUrl('water.glb')),
    loadGLTF(gltfLoader, assetUrl('ridges.glb')),
    loadGLTF(gltfLoader, assetUrl('cedars_lake.glb')),
    loadGLTF(gltfLoader, assetUrl('cedars_lod1.glb')),
    loadGLTF(gltfLoader, assetUrl('sedge.glb')),
    loadGLTF(gltfLoader, assetUrl('blossom_spray.glb')),
    loadTexture(assetUrl('blossom_atlas.webp')),
    fetchFloat32(assetUrl('blossom_instances.bin'), signal),
    fetchFloat32(assetUrl('sedge_instances.bin'), signal),
    fetchFloat32(assetUrl('cedar_near_instances.bin'), signal),
    fetchFloat32(assetUrl('cedar_far_instances.bin'), signal),
    fetchFloat32(assetUrl('crown.bin'), signal),
    loadGLTF(gltfLoader, assetUrl('shore_petals.glb')),
    fetchBuffer(assetUrl('shore.bin'), signal),
  ]);

  if (crown.length !== metadata.counts.blossoms * 4 || blossomInstances.length !== crown.length * 3) {
    throw new Error('Sakura canopy data and GLB placement counts disagree');
  }
  if (bed.byteLength !== 256 * 256) throw new Error('Invalid Sakura shoreline bake');
  const shore = new THREE.DataTexture(new Uint8Array(bed), 256, 256, THREE.RedFormat);
  shore.minFilter = shore.magFilter = THREE.LinearFilter;
  shore.needsUpdate = true;
  litter.scene.traverse((mesh) => {
    mesh.receiveShadow = true;
  });
  blossomAtlas.colorSpace = THREE.SRGBColorSpace;
  // glTF UVs assume top-left image origin (flipY = false)
  blossomAtlas.flipY = false;
  blossomAtlas.wrapS = THREE.ClampToEdgeWrapping;
  blossomAtlas.wrapT = THREE.ClampToEdgeWrapping;
  blossomAtlas.minFilter = THREE.LinearMipmapLinearFilter;
  blossomAtlas.magFilter = THREE.LinearFilter;
  blossomAtlas.anisotropy = 4;
  blossomAtlas.needsUpdate = true;

  const sedgeExtracted = extractFirstMesh(sedgeGltf.scene);
  const sprayExtracted = extractFirstMesh(sprayGltf.scene);
  const cedarNearGeometries = extractNamedGeometries(cedarNearGltf.scene);
  const cedarFarGeometries = extractNamedGeometries(cedarFarGltf.scene);

  // Dispose temporary prototype scene wrappers after cloning geometry
  disposeObjectResources(sedgeGltf.scene);
  disposeObjectResources(sprayGltf.scene);
  disposeObjectResources(cedarNearGltf.scene);
  disposeObjectResources(cedarFarGltf.scene);

  // A separate optical depth for the distant village preserves the clarity
  // of the foreground tree. Blend into the same mist color as the valley.
  villageGltf.scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.name === 'Falls') return;
    obj.material.onBeforeCompile = (shader: { fragmentShader: string }) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `
        #include <fog_fragment>
        #ifdef USE_FOG
          float veil = smoothstep(33.,69.,vFogDepth);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.39*veil);
        #endif
      `
      );
    };
  });
  // Preserve any imported Blender animation clips for EnvironmentController's AnimationMixer
  const animations: Array<{ target: THREE.Object3D; clip: THREE.AnimationClip }> = [];
  for (const gltf of [treeGltf, islandGltf, lanternGltf, waterGltf, mountainsGltf, litter]) {
    for (const clip of gltf.animations) {
      animations.push({ target: gltf.scene, clip });
    }
  }

  return {
    metadata,
    crown,
    shorePetals: litter.scene,
    shore,
    treeWood: treeGltf.scene,
    island: islandGltf.scene,
    village: villageGltf.scene,
    waterfall: bindWaterfall(villageGltf.scene),
    windows:
      (
        villageGltf.scene.getObjectByName('Shoji') as THREE.Mesh<
          THREE.BufferGeometry,
          THREE.MeshStandardMaterial
        >
      )?.material ?? null,
    lantern: lanternGltf.scene,
    water: waterGltf.scene,
    mountains: mountainsGltf.scene,
    animations,
    sedgeGeometry: sedgeExtracted.geometry,
    sedgeBaseMaterial: sedgeExtracted.material,
    sedgeInstances,
    blossomSprayGeometry: sprayExtracted.geometry,
    blossomAtlas,
    blossomInstances,
    cedarNearGeometries,
    cedarFarGeometries,
    cedarNearInstances,
    cedarFarInstances,
  };
}

export function disposeSakuraAssets(assets: LoadedSakuraAssets): void {
  disposeObjectResources(assets.treeWood);
  disposeObjectResources(assets.island);
  disposeObjectResources(assets.shorePetals);
  disposeObjectResources(assets.village);
  disposeObjectResources(assets.lantern);
  disposeObjectResources(assets.water);
  disposeObjectResources(assets.mountains);
  assets.sedgeGeometry.dispose();
  assets.sedgeBaseMaterial?.dispose();
  assets.blossomSprayGeometry.dispose();
  assets.blossomAtlas.dispose();
  assets.shore.dispose();
  for (const geo of assets.cedarNearGeometries) geo.dispose();
  for (const geo of assets.cedarFarGeometries) geo.dispose();
}
