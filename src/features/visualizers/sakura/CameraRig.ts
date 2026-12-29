import * as THREE from 'three';
import { settings, interaction, type Options } from './SakuraSettings';
import type { AudioReactiveState } from './AudioReactiveSystem';
import type { FramedCameraPose } from './EnvironmentController';

export class CameraRig {
  private eye = new THREE.Vector3();
  private focus = new THREE.Vector3();
  private aim = new THREE.Vector3();
  private time = 0;
  private last?: Options['camera'];
  update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    base: FramedCameraPose,
    audio: AudioReactiveState,
    reduced: boolean
  ) {
    const shot = settings().camera;
    const eye = this.eye.set(...base.position);
    const aim = this.aim.set(...base.target);
    const start = !this.last;
    if (shot !== this.last) {
      interaction.yaw = interaction.pitch = 0;
      this.last = shot;
    }
    if (!reduced) this.time += dt;
    const t = this.time;
    let fov = base.fov;
    const narrow = Math.max(1, Math.min(1.62, 1.65 / camera.aspect));
    switch (shot) {
      case 'Cinema': {
        const pull = audio.section === 'bridge' ? 3 : audio.section === 'chorus' ? -2 : 0;
        eye.set(
          Math.sin(t * 0.054) * 4,
          2.9 + Math.cos(t * 0.077) * 1.32,
          (26.5 + pull + Math.sin(t * 0.071) * 2) * narrow
        );
        aim.y = 2.8 + audio.swell * 0.26;
        break;
      }
      case 'Reflection':
        eye.set(1.2, 1.02, 26.5 * narrow);
        aim.y = 1.95;
        fov = 35;
        break;
      case 'Orbit':
        eye.set(11 * Math.sin(t * 0.041), 3.6 + 1.3 * Math.sin(t * 0.053), 26 * narrow);
        break;
      case 'Blossom':
        eye.set(-4.3, 4.2, 8.8 * narrow);
        aim.set(-3.3, 4.8, 2.4);
        fov = 27;
        break;
      case 'Through petals':
        eye.set(4.2 + Math.cos(0.12 * t), 3.7, 13.6 * narrow);
        aim.set(0.7, 3.55, 0);
        fov = 38;
        break;
      case 'Lantern':
        eye.set(4.7, 1.26, 8.4 * narrow);
        aim.set(1.54, 1.36, 0.7);
        fov = 32;
        break;
      case 'Under tree':
        eye.set(-2.25, 1.2, 6.9 * narrow);
        aim.set(0.18, 3.24, -0.4);
        fov = 56;
        break;
      case 'Aerial':
        eye.set(-6, 12, 20 * narrow);
        aim.y = 2.15;
        fov = 39;
        break;
      case 'Boat':
        eye.set(-4 + Math.sin(t * 0.09) * 0.68, 1.45 + Math.sin(t * 0.58) * 0.042, 23 * narrow);
        aim.y = 2.4;
        fov = 37;
        break;
    }
    eye.z = Math.min(33.9, eye.z);
    const angle = interaction.yaw;
    const x = eye.x;
    eye.x = x * Math.cos(angle) + eye.z * Math.sin(angle);
    eye.z = eye.z * Math.cos(angle) - x * Math.sin(angle);
    eye.y = Math.max(0.7, eye.y + interaction.pitch);
    const a = reduced || start ? 1 : 1 - Math.exp(-dt * 1.08);
    camera.position.lerp(eye, a);
    this.focus.lerp(aim, a);
    camera.lookAt(this.focus);
    if (Math.abs(fov - camera.fov) > 0.001) {
      camera.fov += (fov - camera.fov) * a;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }
}
