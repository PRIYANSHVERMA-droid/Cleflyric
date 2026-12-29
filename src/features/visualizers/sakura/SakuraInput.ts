import * as THREE from 'three';
import type { EnvironmentController } from './EnvironmentController';
import { interaction, settings } from './SakuraSettings';
import { useCleflyricStore } from '@/store/useCleflyricStore';

export const capture = { photo: false, recorder: null as MediaRecorder | null };

function download(blob: Blob, ext: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Sakura-' + Date.now() + '.' + ext;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function record(done: (ok: boolean) => void, ready: () => void) {
  const canvas = document.querySelector<HTMLCanvasElement>('.visual-engine-canvas canvas');
  if (!canvas || capture.recorder) return false;
  const stream = canvas.captureStream(30);
  try {
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : 'video/webm',
      videoBitsPerSecond: 12000000,
    });
    let bytes = 0;
    recorder.ondataavailable = (e) => {
      if (e.data.size) {
        chunks.push(e.data);
        if (bytes <= 512 && bytes + e.data.size > 512) ready();
        bytes += e.data.size;
      }
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      if (bytes > 512) download(new Blob(chunks, { type: 'video/webm' }), 'webm');
      capture.recorder = null;
      done(bytes > 512);
    };
    recorder.start(500);
    capture.recorder = recorder;
    window.setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop();
    }, 15000);
    return true;
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    return false;
  }
}

export function bindSakuraInput(
  canvas: HTMLCanvasElement,
  camera: THREE.Camera,
  scene: THREE.Scene,
  controller: EnvironmentController
) {
  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const point = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const canInteract = (event: PointerEvent) => {
    const state = useCleflyricStore.getState();
    return (
      settings().gestures &&
      state.route === 'now-playing' &&
      state.visualizer === 'sakura' &&
      !state.settings.reducedMotion &&
      event.target instanceof Element &&
      !event.target.closest(
        'button,input,select,textarea,a,nav,aside,[role="dialog"],[role="slider"],[data-sakura-panel]'
      )
    );
  };
  function down(e: PointerEvent) {
    if (e.button === 0 && canInteract(e))
      drag = { x: e.clientX, y: e.clientY, yaw: interaction.yaw, pitch: interaction.pitch };
  }
  function move(e: PointerEvent) {
    if (!canInteract(e)) return;
    if (drag && e.buttons & 1) {
      interaction.yaw = THREE.MathUtils.clamp(drag.yaw + (e.clientX - drag.x) * 0.0014, -0.48, 0.48);
      interaction.pitch = THREE.MathUtils.clamp(drag.pitch + (e.clientY - drag.y) * 0.012, -1.1, 4.5);
    } else interaction.gust = Math.min(0.68, interaction.gust + Math.abs(e.movementX) * 0.003);
  }
  function up(e: PointerEvent) {
    const start = drag;
    drag = null;
    if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5 || !canInteract(e)) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) * 2) / rect.width - 1,
      1 - ((e.clientY - rect.top) * 2) / rect.height
    );
    ray.setFromCamera(pointer, camera);
    if (ray.ray.distanceToPoint(point.set(2.11, 1.14, 1.04)) < 0.54) {
      interaction.light = 0.85;
      return;
    }
    if (
      ray.ray.intersectPlane(plane, point) &&
      point.z > -32 &&
      point.z < 36 &&
      Math.hypot(point.x / 4.1, point.z / 3.3) > 1
    ) {
      controller.petalSystem.splash(point.x, point.z, 1.55);
    }
  }
  function cancel() {
    drag = null;
  }
  function exit() {
    interaction.wallpaper = false;
    document.documentElement.removeAttribute('data-sakura-wallpaper');
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape' && interaction.wallpaper) {
      e.stopPropagation();
      exit();
    }
  }
  function unhide() {
    if (interaction.wallpaper) exit();
  }
  window.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('dblclick', unhide);
  window.addEventListener('keydown', key, true);
  const old = scene.onAfterRender;
  scene.onAfterRender = function (...args) {
    old.apply(this, args);
    if (capture.photo && !args[0].getRenderTarget()) {
      capture.photo = false;
      canvas.toBlob((blob) => {
        if (blob) download(blob, 'png');
      }, 'image/png');
    }
  };
  return () => {
    window.removeEventListener('pointerdown', down);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('dblclick', unhide);
    window.removeEventListener('keydown', key, true);
    scene.onAfterRender = old;
    capture.photo = false;
    if (capture.recorder?.state === 'recording') capture.recorder.stop();
    exit();
  };
}
