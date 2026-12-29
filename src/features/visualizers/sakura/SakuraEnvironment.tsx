import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { bindSakuraInput } from './SakuraInput';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { SakuraTimeMode } from '@/types/cleflyric';
import type { AudioReactiveState } from './AudioReactiveSystem';
import {
  EnvironmentController,
  computeResponsiveCamera,
  dampMix,
} from './EnvironmentController';
import {
  DAY_LIGHTING,
  NIGHT_LIGHTING,
  createSkyDomeMaterial,
} from './EnvironmentLighting';
import {
  type LoadedSakuraAssets,
  disposeSakuraAssets,
  loadSakuraAssets,
} from './EnvironmentLoader';
import {
  type LandscapeLayerHandle,
  createBlossomMaterial,
  createCedarLayerMaterial,
  createMountainLayerMaterial,
  createSedgeMaterial,
  refineIslandMaterials,
  refineLanternMaterials,
  refineWoodMaterials,
} from './EnvironmentMaterials';

interface SakuraEnvironmentProps {
  sakuraMode: SakuraTimeMode;
  reducedMotion: boolean;
  lowPerformance: boolean;
  particleDensity?: number;
  intensity?: number;
  isPlaying?: boolean;
  beatSync?: boolean;
  energyHint?: number;
  trackId?: string;
}

interface SakuraPerfSnapshot {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  frameMs: number;
  updateMs: number;
  nightMix: number;
  reflectionCalls: number;
  reflectionTriangles: number;
  lowPerformance: boolean;
}

interface CedarChunk {
  key: string;
  layer: 0 | 1;
  geometry: THREE.BufferGeometry;
  matrices: Float32Array;
  tints: Float32Array;
  count: number;
  boundingSphere: THREE.Sphere;
}

declare global {
  interface Window {
    __sakuraPhase1Loaded?: boolean;
    __sakuraAudioSample?: AudioReactiveState;
    __sakuraPerf?: SakuraPerfSnapshot;
  }
}

function buildCedarChunks(
  geometries: THREE.BufferGeometry[],
  data: Float32Array,
  layer: 0 | 1,
  splitX: number,
  distant?: THREE.BufferGeometry[],
  cutoff = 110
): CedarChunk[] {
  const stride = 12;
  const total = Math.floor(data.length / stride);
  const buckets = new Map<string, { variant: number; lod: boolean; rows: number[] }>();

  for (let i = 0; i < total; i++) {
    const o = i * stride;
    const x = data[o];
    const variant = Math.max(0, Math.min(geometries.length - 1, Math.round(data[o + 10])));
    const zone = x < -splitX ? 0 : x > splitX ? 2 : 1;
    // Fixed wide shot. Select by camera distance at load, without a per-frame scan.
    const lod = !!distant && Math.hypot(x - 0.4, data[o + 2] - 29) > cutoff;
    const key = `c${layer}_v${variant}_z${zone}_l${Number(lod)}`;
    let b = buckets.get(key);
    if (!b) {
      b = { variant, lod, rows: [] };
      buckets.set(key, b);
    }
    b.rows.push(i);
  }

  const chunks: CedarChunk[] = [];
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const minV = new THREE.Vector3();
  const maxV = new THREE.Vector3();
  const box = new THREE.Box3();

  for (const [key, bucket] of buckets) {
    const baseGeo = (bucket.lod && distant ? distant : geometries)[bucket.variant];
    if (!baseGeo || bucket.rows.length === 0) continue;

    // Lightweight wrapper sharing vertex buffers while owning per-chunk aTint
    const geo = new THREE.BufferGeometry();
    if (baseGeo.index) geo.setIndex(baseGeo.index);
    if (baseGeo.attributes.position) geo.setAttribute('position', baseGeo.attributes.position);
    if (baseGeo.attributes.normal) geo.setAttribute('normal', baseGeo.attributes.normal);

    const count = bucket.rows.length;
    const matrices = new Float32Array(count * 16);
    const tints = new Float32Array(count);

    minV.set(Infinity, Infinity, Infinity);
    maxV.set(-Infinity, -Infinity, -Infinity);

    for (let j = 0; j < count; j++) {
      const o = bucket.rows[j] * stride;
      const px = data[o];
      const py = data[o + 1];
      const pz = data[o + 2];
      pos.set(px, py, pz);
      quat.set(data[o + 3], data[o + 4], data[o + 5], data[o + 6]);
      scale.set(data[o + 7], data[o + 8], data[o + 9]);
      mat4.compose(pos, quat, scale);
      mat4.toArray(matrices, j * 16);
      tints[j] = data[o + 11];

      minV.x = Math.min(minV.x, px - 2.0);
      minV.y = Math.min(minV.y, py - 1.0);
      minV.z = Math.min(minV.z, pz - 2.0);
      maxV.x = Math.max(maxV.x, px + 2.0);
      maxV.y = Math.max(maxV.y, py + scale.y * 1.4 + 1.0);
      maxV.z = Math.max(maxV.z, pz + 2.0);
    }

    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tints, 1));
    box.set(minV, maxV);
    const boundingSphere = new THREE.Sphere();
    box.getBoundingSphere(boundingSphere);

    chunks.push({ key, layer, geometry: geo, matrices, tints, count, boundingSphere });
  }
  return chunks;
}

function CedarChunkMesh({
  chunk,
  material,
}: {
  chunk: CedarChunk;
  material: THREE.ShaderMaterial;
}) {
  const ref = useRef<THREE.InstancedMesh | null>(null);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.instanceMatrix.array.set(chunk.matrices);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = chunk.boundingSphere.clone();
  }, [chunk]);

  return (
    <instancedMesh
      ref={ref}
      name={chunk.key}
      args={[chunk.geometry, material, chunk.count]}
      frustumCulled={true}
    />
  );
}

export function SakuraEnvironment({
  sakuraMode,
  reducedMotion,
  lowPerformance,
  particleDensity = 1,
  intensity = 1,
  isPlaying = false,
  beatSync = true,
  energyHint = 0.72,
  trackId,
}: SakuraEnvironmentProps) {
  const { camera, gl, scene, size } = useThree();
  const [assets, setAssets] = useState<LoadedSakuraAssets | null>(null);

  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const keyRef = useRef<THREE.DirectionalLight | null>(null);
  const rimRef = useRef<THREE.DirectionalLight | null>(null);
  const lanternLightRef = useRef<THREE.PointLight | null>(null);
  const blossomMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const sedgeMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const targetNight = sakuraMode === 'night' ? 1 : 0;
  const nightMixRef = useRef<number>(targetNight);
  const tmpColor = useMemo(() => new THREE.Color(), []);

  // Configure ACESFilmic tone mapping and soft shadows cleanly; restore on unmount
  useEffect(() => {
    const prevTone = gl.toneMapping;
    const prevExp = gl.toneMappingExposure;
    const prevShadow = gl.shadowMap.enabled;
    const prevShadowType = gl.shadowMap.type;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = nightMixRef.current === 1 ? NIGHT_LIGHTING.exposure : DAY_LIGHTING.exposure;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    return () => {
      gl.toneMapping = prevTone;
      gl.toneMappingExposure = prevExp;
      gl.shadowMap.enabled = prevShadow;
      gl.shadowMap.type = prevShadowType;
    };
  }, [gl]);

  // Load real Blender GLB assets + binary instance buffers once
  useEffect(() => {
    const ctrl = new AbortController();
    window.__sakuraPhase1Loaded = false;
    let activeAssets: LoadedSakuraAssets | null = null;

    loadSakuraAssets(ctrl.signal)
      .then((loaded) => {
        if (ctrl.signal.aborted) {
          disposeSakuraAssets(loaded);
          return;
        }
        activeAssets = loaded;
        setAssets(loaded);
      })
      .catch((err) => {
        if (!ctrl.signal.aborted) {
          console.error('[SakuraEnvironment] Failed to load 3D assets:', err);
        }
      });

    return () => {
      ctrl.abort();
      window.__sakuraPhase1Loaded = false;
      delete window.__sakuraAudioSample;
      delete window.__sakuraPerf;
      if (activeAssets) {
        disposeSakuraAssets(activeAssets);
      }
    };
  }, []);

  const skyMaterial = useMemo(() => createSkyDomeMaterial(), []);
  const fog = useMemo(
    () => new THREE.FogExp2(NIGHT_LIGHTING.fogColor.getHex(), NIGHT_LIGHTING.fogDensity),
    []
  );

  useEffect(() => {
    const prevFog = scene.fog;
    const prevBg = scene.background;
    scene.fog = fog;
    scene.background = tmpColor.copy(NIGHT_LIGHTING.skyHorizon);
    return () => {
      scene.fog = prevFog;
      scene.background = prevBg;
      skyMaterial.dispose();
    };
  }, [fog, scene, skyMaterial, tmpColor]);

  // Build controller, refined materials, and frustum-culled cedar chunks once assets load
  const handles = useMemo(() => {
    if (!assets) return null;

    const controller = new EnvironmentController(
      assets,
      lowPerformance,
      gl.capabilities.isWebGL2,
      particleDensity
    );

    const sedgeMaterial = createSedgeMaterial(
      assets.sedgeBaseMaterial,
      controller.windSystem.uniforms
    );
    const blossomHandle = createBlossomMaterial(
      assets.blossomAtlas,
      assets.metadata.canopyCenter,
      assets.metadata.canopyRadius,
      assets.metadata.lanternLightPos,
      controller.windSystem.uniforms
    );
    const mountainHandles: LandscapeLayerHandle[] = [
      createMountainLayerMaterial(0),
      createMountainLayerMaterial(1),
      createMountainLayerMaterial(2),
      createMountainLayerMaterial(3),
    ];
    const cedarHandles: [LandscapeLayerHandle, LandscapeLayerHandle] = [
      createCedarLayerMaterial(0),
      createCedarLayerMaterial(1),
    ];

    const cedarNearChunks = buildCedarChunks(
      assets.cedarNearGeometries,
      assets.cedarNearInstances,
      0,
      26,
      assets.cedarFarGeometries,
      lowPerformance ? 78 : 109
    );
    const cedarFarChunks = buildCedarChunks(
      assets.cedarFarGeometries,
      assets.cedarFarInstances,
      1,
      54
    );

    return {
      controller,
      lanternHandle: { washiMaterial: null } as ReturnType<typeof refineLanternMaterials>,
      sedgeMaterial,
      blossomHandle,
      mountainHandles,
      cedarHandles,
      cedarNearChunks,
      cedarFarChunks,
    };
  }, [assets, gl.capabilities.isWebGL2, lowPerformance, particleDensity]);

  // Only the committed controller may bind materials to shared GLB nodes.
  // A discarded StrictMode render must never own the active water uniforms.
  useLayoutEffect(() => {
    if (!assets || !handles) return;
    const { controller, mountainHandles } = handles;
    const previous = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    refineWoodMaterials(assets.treeWood, controller.windSystem.uniforms);
    refineIslandMaterials(assets.island);
    handles.lanternHandle = refineLanternMaterials(assets.lantern);
    assets.water.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      previous.set(mesh, mesh.material);
      mesh.material = controller.waterSystem.material;
      mesh.receiveShadow = false;
      mesh.castShadow = false;
    });

    assets.mountains.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const match = mesh.name.match(/(\d+)/);
      const idx = match ? Math.max(0, Math.min(3, Number.parseInt(match[1], 10))) : 0;
      previous.set(mesh, mesh.material);
      mesh.material = mountainHandles[idx].material;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = true;
    });

    return () => {
      previous.forEach((material, mesh) => { mesh.material = material; });
    };
  }, [assets, handles]);

  useEffect(() => {
    if (!handles) return;
    return () => {
      handles.controller.dispose();
      handles.sedgeMaterial.dispose();
      handles.blossomHandle.material.dispose();
      for (const mh of handles.mountainHandles) mh.material.dispose();
      for (const ch of handles.cedarHandles) ch.material.dispose();
      for (const c of handles.cedarNearChunks) c.geometry.dispose();
      for (const c of handles.cedarFarChunks) c.geometry.dispose();
    };
  }, [handles]);

  // Populate blossom & sedge InstancedMesh transforms + accurate culling bounds
  useEffect(() => {
    if (!assets || !blossomMeshRef.current || !sedgeMeshRef.current) return;

    const blossomMesh = blossomMeshRef.current;
    const blossomData = assets.blossomInstances;
    const blossomStride = 12;
    const blossomCount = Math.floor(blossomData.length / blossomStride);

    const cellArr = new Float32Array(blossomCount);
    const tintArr = new Float32Array(blossomCount);
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    for (let i = 0; i < blossomCount; i++) {
      const o = i * blossomStride;
      pos.set(blossomData[o], blossomData[o + 1], blossomData[o + 2]);
      quat.set(blossomData[o + 3], blossomData[o + 4], blossomData[o + 5], blossomData[o + 6]);
      scale.set(blossomData[o + 7], blossomData[o + 8], blossomData[o + 9]);
      mat4.compose(pos, quat, scale);
      blossomMesh.setMatrixAt(i, mat4);
      cellArr[i] = blossomData[o + 10];
      tintArr[i] = blossomData[o + 11];
    }
    blossomMesh.instanceMatrix.needsUpdate = true;
    blossomMesh.geometry.setAttribute('aCrown', new THREE.InstancedBufferAttribute(assets.crown, 4));
    blossomMesh.geometry.setAttribute('aAtlasCell', new THREE.InstancedBufferAttribute(cellArr, 1));
    blossomMesh.geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(tintArr, 1));
    blossomMesh.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(...assets.metadata.canopyCenter),
      assets.metadata.canopyRadius + 1.5
    );

    const sedgeMesh = sedgeMeshRef.current;
    const sedgeData = assets.sedgeInstances;
    const sedgeStride = 10;
    const sedgeCount = Math.floor(sedgeData.length / sedgeStride);
    for (let i = 0; i < sedgeCount; i++) {
      const o = i * sedgeStride;
      pos.set(sedgeData[o], sedgeData[o + 1], sedgeData[o + 2]);
      quat.set(sedgeData[o + 3], sedgeData[o + 4], sedgeData[o + 5], sedgeData[o + 6]);
      scale.set(sedgeData[o + 7], sedgeData[o + 8], sedgeData[o + 9]);
      mat4.compose(pos, quat, scale);
      sedgeMesh.setMatrixAt(i, mat4);
    }
    // Retain the original instance distribution, thinning only in the lower tier.
    sedgeMesh.count = lowPerformance ? Math.floor(sedgeCount * 0.62) : sedgeCount;
    sedgeMesh.instanceMatrix.needsUpdate = true;
    sedgeMesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 8.0);

    window.__sakuraPhase1Loaded = true;
  }, [assets, handles, lowPerformance]);

  useEffect(()=>{
    if(handles) return bindSakuraInput(gl.domElement,camera,scene,handles.controller);
  },[gl,camera,scene,handles]);

  // Responsive camera matching Stillwater wide reflection framing
  useEffect(() => {
    if (!assets) return;
    const persp = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const pose = computeResponsiveCamera(assets.metadata.cameras.wide, aspect);
    persp.position.set(...pose.position);
    persp.fov = pose.fov;
    persp.near = 0.25;
    persp.far = 1400;
    persp.updateProjectionMatrix();
    persp.lookAt(...pose.target);
  }, [assets, camera, size.width, size.height]);

  // Single unified render-loop step delegated to EnvironmentController
  useFrame((_state, delta) => {
    if (!assets || !handles) return;
    // R3F has not drawn this frame yet. Sample the last main pass before
    // WebGLRenderer resets its counters for the offscreen mirror.
    const { calls, triangles } = gl.info.render;
    const t0 = performance.now();
    const dt = Math.min(0.05, delta);
    const speed = reducedMotion ? 10 : 2.6;
    // A hidden Electron window can tick only once per second. Crossfades
    // follow elapsed time while physics keeps its capped integration step.
    nightMixRef.current = dampMix(nightMixRef.current, targetNight, delta, speed);

    const audio = handles.controller.update({
      dt,
      nightMix: nightMixRef.current,
      gl,
      scene,
      camera: camera as THREE.PerspectiveCamera,
      assets,
      skyMaterial,
      fog,
      hemiLight: hemiRef.current,
      keyLight: keyRef.current,
      rimLight: rimRef.current,
      lanternLight: lanternLightRef.current,
      lanternHandle: handles.lanternHandle,
      blossomHandle: handles.blossomHandle,
      mountainHandles: handles.mountainHandles,
      cedarHandles: handles.cedarHandles,
      sedgeMesh: sedgeMeshRef.current,
      reducedMotion,
      isPlaying,
      beatSync,
      intensity,
      energyHint,
      trackId,
    });

    window.__sakuraAudioSample = audio;
    window.__sakuraPerf = {
      calls,
      triangles,
      reflectionCalls: handles.controller.waterSystem.mirrorDrawn ? gl.info.render.calls : 0,
      reflectionTriangles: handles.controller.waterSystem.mirrorDrawn ? gl.info.render.triangles : 0,
      nightMix: nightMixRef.current,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
      frameMs: Math.round(delta * 10000) / 10,
      updateMs: Math.round((performance.now() - t0) * 100) / 100,
      lowPerformance,
    };
  });

  if (!assets || !handles) {
    return (
      <mesh>
        <sphereGeometry args={[950, 24, 16]} />
        <primitive object={skyMaterial} attach="material" />
      </mesh>
    );
  }

  const blossomCount = Math.floor(assets.blossomInstances.length / 12);
  const sedgeCount = Math.floor(assets.sedgeInstances.length / 10);
  const shadowSize: [number, number] = lowPerformance ? [512, 512] : [1024, 1024];

  return (
    <group name="SakuraEnvironment">
      {/* Sky dome */}
      <mesh name="SkyDome">
        <sphereGeometry args={[950, 32, 20]} />
        <primitive object={skyMaterial} attach="material" />
      </mesh>

      {/* Primary Day/Night lighting rig */}
      <hemisphereLight ref={hemiRef} intensity={NIGHT_LIGHTING.hemiIntensity} />
      <directionalLight
        ref={keyRef}
        position={[10, 12, -10]}
        intensity={NIGHT_LIGHTING.keyIntensity}
        castShadow
        shadow-mapSize={shadowSize}
        shadow-radius={4}
        shadow-camera-left={-9.5}
        shadow-camera-right={9.5}
        shadow-camera-top={9.5}
        shadow-camera-bottom={-3.5}
        shadow-camera-near={4}
        shadow-camera-far={60}
        shadow-bias={-0.0005}
        shadow-normalBias={0.025}
      />
      <directionalLight ref={rimRef} position={[-12, 6, 14]} intensity={NIGHT_LIGHTING.rimIntensity} />
      <pointLight
        ref={lanternLightRef}
        position={assets.metadata.lanternLightPos}
        color="#ffad4a"
        intensity={NIGHT_LIGHTING.lanternIntensity}
        distance={14}
        decay={1.65}
      />

      {/* Preserved Blender hero assets */}
      <primitive object={assets.treeWood} name="TreeWood_GLB" />
      <primitive object={assets.shorePetals} name="PetalsOnShore" />
      <primitive object={assets.island} name="Island_GLB" />
      <primitive object={assets.village} />
      <primitive object={assets.lantern} name="Lantern_GLB" />
      <primitive object={assets.water} name="Water_GLB" />

      {/* 4 layered geological mountain ridges */}
      <primitive object={assets.mountains} name="Mountains_GLB" />

      {/* Frustum-culled LOD instanced Japanese cedar forests (9,304 trees) */}
      {handles.cedarNearChunks.map((chunk) => (
        <CedarChunkMesh
          key={chunk.key}
          chunk={chunk}
          material={handles.cedarHandles[0].material}
        />
      ))}
      {handles.cedarFarChunks.map((chunk) => (
        <CedarChunkMesh
          key={chunk.key}
          chunk={chunk}
          material={handles.cedarHandles[1].material}
        />
      ))}

      {/* 15,698 exact Geometry Nodes blossom sprays (frustum-culled) */}
      <instancedMesh
        ref={blossomMeshRef}
        name="BlossomSprays_Instanced"
        args={[assets.blossomSprayGeometry, handles.blossomHandle.material, blossomCount]}
        frustumCulled={true}
      />

      {/* 2,689 exact woodland sedge clumps (frustum-culled, skipped in reflection pass) */}
      <instancedMesh
        ref={sedgeMeshRef}
        name="WoodlandSedges_Instanced"
        args={[assets.sedgeGeometry, handles.sedgeMaterial, sedgeCount]}
        receiveShadow
        frustumCulled={true}
      />

      {/* Subtle warm firebox halo, drifting valley mist, and GPU cherry blossom petals */}
      <primitive object={handles.controller.lanternSystem.haloSprite} />
      <primitive object={handles.controller.festival.group} />
      <primitive object={handles.controller.wildlife.group} />
      <primitive object={handles.controller.weather.group} />
      <primitive object={handles.controller.fogSystem.group} />
      <primitive object={handles.controller.petalSystem.group} />
    </group>
  );
}
