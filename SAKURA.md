# Sakura environment

## Phase 0 · architecture and baseline

Sonora is an Electron music player with a React and Vite renderer. VisualEngine owns one React Three Fiber canvas, the visibility gate, DPR, renderer quality, and shared camera. DynamicThemeHost imports the installed Sakura pack through cleflyric-theme. The installed pack and the public source assets are separate. SakuraScene resolves the store's time override and song mood, and SakuraEnvironment uses the wide Stillwater camera and one useFrame callback.

EnvironmentLoader uses GLTFLoader, metadata, a blossom atlas and binary transforms. The original nine GLBs contain static meshes and no animation clips. They include the tree, island, lantern, lake, four ridges, sedge, spray and two cedar prototypes sets. The 15,698 blossom transforms, 2,689 sedges and 9,304 cedars come from Stillwater.blend. The original cedar LOD is by distance belt and uses chunk bounds. No extra canvas is needed.

EnvironmentController drives the procedural sky, exp² fog, drifting fog planes, hemisphere, key, rim and lantern lights, wind shaders, falling and floating petals, optional imported clips and a half-float planar mirror pass. The app's shared audio analyser uses live FFT when connected and otherwise provides a playback-clock-based synthetic signal. AudioReactiveSystem smooths the bands. Quality settings already cap pixel ratio, shadows and reflections.

Before edits, the Sonora Vite app running in Chrome on the laptop RTX 5050 at 1280 × 720 high measured about 75 animation callbacks/s in short samples. The mirror pass alone submitted about 1.19M triangles across 42 draws. The existing frameMs timer measured JS submission time only. The night and day captures showed a dark wedge across the water, no tree reflection and stale night uniforms on the lake and mountains in day mode. The switch also raised WebGL sampler errors. The implementation mutated shared GLB meshes inside a render-time memo and changed the shadow sampler type on mode switches. Fix those first.


## Sakura 6.1.0 · changes and checks

The scene keeps Sonora's wide camera, original tree and island proportions, blossom transforms and atlas, sedge and cedar distributions, lantern, water mesh, lyrics overlay and time controls. The original GLBs remain in public/sakura/glb. The pack uses the detailed variants where available, so it does not ship both versions of a mesh.

| Phase | Result in the running application |
| --- | --- |
| 1 · Hero assets | Bound shared GLB materials only after React commits. A single PCF shadow mode avoids sampler changes. Switching time restored the tree reflection and day colors. Blender displaced bark and stone by millimeters, scattered 3D petal litter and baked local canopy normals and sky exposure. |
| 2 · Landscape | Subdivided and weathered the upper ridges, added four irregular cedar prototypes and tuned distance haze. Verified silhouettes at night. |
| 3 · Water | Used an island depth bake, refracted shallow-bed lookup, camera-dependent mirror orientation, constrained lantern ribbon and smaller ripples. Checked the moon and tree reflections. |
| 4 · Animation | Integrated falling trajectories from actual blossom locations. Four pooled ripple slots follow real water contacts. GPU rotation and flutter, gentle low-branch wind, surface drift, fog and lantern flicker run within the existing frame loop. |
| 5 · Night | Lifted indirect light on the trunk and shore, tightened moon glow and separated the ridges. |
| 6 · Morning | Balanced warm diffuse light with cooler mist and softened blossom highlights. Day and night share geometry. |
| 7 · Music | Measured a low tone and two FFT-aligned tones through a local Web Audio stream. The smoothed bass, mid and high sample values reached about 1.00, 0.89 and 0.65. Disabling beat sync returned wave boost to near zero. Live Spotify and YouTube Music sessions were not exercised. |
| 8 · Integration | Built the local pack and tested installation, module loading, GLBs and time changes with Sonora's Electron theme manager and custom protocol in an isolated profile. Test controls drove the store directly. Verified unmount on switching themes. |
| 9 · Performance | Added distance selection within the near forest, cheaper lake-normal derivatives, reduced foreground grass in lower quality and half-rate reflections in reduced motion. The camera anchor stays fixed for LOD. Physics uses capped delta, lighting uses elapsed time. |
| 10 · Acceptance | Captured the actual R3F canvas at 1920 × 1080 and reviewed night, morning and transitions. The silent preview is a recording of the real scene. |

### Measurements

Short 1280 × 720 Chrome WebGL samples on the RTX 5050 laptop GPU measured 75–76 animation callbacks per second in high and low, with a 95th percentile frame interval around 15–17 ms. These numbers cover the visualizer in a test session, not sustained desktop playback. Hidden Electron windows can be throttled to 1 Hz and were used for integration checks only. The main pass went from about 1.63M submitted triangles in high to 1.36M in low. Mirror frames add about 1.20M and 1.05M respectively. The mirror runs every other frame in low. The dominant extra work is the second scene render. See window.__sakuraPerf for separate main and reflection counters, frame interval, update time and time blend.

The real-time crown uses curved, textured spray meshes with per-instance shading. The Blender source retains the full petal geometry for close-up renders. The scene uses procedural mist layers and a shallow-bed approximation, with no static background. All motion is driven at runtime. Existing imported animation support is retained for future clips.

### Rebuild

From the Sonora directory, use the existing source GLBs with the matching Stillwater.blend. Run the Blender step only when regenerating derived assets. It writes detailed GLBs, crown.bin and shore.bin to the output directory.

```powershell
D:\blender\blender.exe -b "D:\coding\3d\Stillwater.blend" --python-exit-code 1 -P scripts/bake-sakura.py -- public/sakura/glb public/sakura/glb
npm run typecheck
npm run build:themes -- --only=sakura
```

Rebuilding updates the local archive and catalog. Installed copies are separate. Use Sonora's theme manager for subsequent updates. Restart the app if the former bundle is already cached in an open window.

Texture sources from Poly Haven under CC0 include [Sakura Bark](https://polyhaven.com/a/sakura_bark), [Rock Pitted Mossy](https://polyhaven.com/a/rock_pitted_mossy) and [Mossy Rock](https://polyhaven.com/a/mossy_rock).

