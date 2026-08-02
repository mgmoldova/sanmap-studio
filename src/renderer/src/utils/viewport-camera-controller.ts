import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { gtaPositionToThree, threePositionToGta } from './gta-transform';

export interface GtaCameraPose {
  position: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
}

export type CameraViewPreset = 'front' | 'right' | 'top' | 'isometric';

function gtaToThree(x: number, y: number, z: number): THREE.Vector3 {
  return gtaPositionToThree({ x, y, z });
}

function threeToGta(vector: THREE.Vector3): { x: number; y: number; z: number } {
  const position = threePositionToGta(vector);
  return {
    x: Number(position.x.toFixed(3)),
    y: Number(position.y.toFixed(3)),
    z: Number(position.z.toFixed(3))
  };
}

class ViewportCameraController {
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;

  public attach(camera: THREE.PerspectiveCamera, controls: OrbitControls): void {
    this.camera = camera;
    this.controls = controls;
  }

  public detach(camera: THREE.PerspectiveCamera): void {
    if (this.camera !== camera) return;
    this.camera = null;
    this.controls = null;
  }

  public isReady(): boolean {
    return Boolean(this.camera && this.controls);
  }

  public teleport(
    x: number,
    y: number,
    z: number,
    lookAt?: { x: number; y: number; z: number }
  ): GtaCameraPose {
    if (!this.camera || !this.controls) {
      throw new Error('3D viewport camera is not ready');
    }

    const previousOffset = this.controls.target.clone().sub(this.camera.position);
    this.camera.position.copy(gtaToThree(x, y, z));

    if (lookAt) {
      this.controls.target.copy(gtaToThree(lookAt.x, lookAt.y, lookAt.z));
    } else {
      this.controls.target.copy(this.camera.position).add(previousOffset);
    }

    this.camera.lookAt(this.controls.target);
    this.controls.update();
    return this.getPose();
  }

  public lookAt(x: number, y: number, z: number): GtaCameraPose {
    if (!this.camera || !this.controls) {
      throw new Error('3D viewport camera is not ready');
    }

    this.controls.target.copy(gtaToThree(x, y, z));
    this.camera.lookAt(this.controls.target);
    this.controls.update();
    return this.getPose();
  }

  public reset(): GtaCameraPose {
    if (!this.camera || !this.controls) {
      throw new Error('3D viewport camera is not ready');
    }

    this.camera.up.set(0, 1, 0);
    this.camera.position.set(10, 15, 20);
    this.controls.target.set(0, 0, 0);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
    return this.getPose();
  }

  public setView(view: CameraViewPreset): GtaCameraPose {
    if (!this.camera || !this.controls) {
      throw new Error('3D viewport camera is not ready');
    }

    const distance = Math.max(this.camera.position.distanceTo(this.controls.target), 10);
    const offset = new THREE.Vector3();
    this.camera.up.set(0, 1, 0);

    switch (view) {
      case 'front':
        offset.set(0, 0, distance);
        break;
      case 'right':
        offset.set(distance, 0, 0);
        break;
      case 'top':
        offset.set(0, distance, 0.001);
        this.camera.up.set(0, 0, -1);
        break;
      case 'isometric':
        offset.set(1, 0.8, 1).normalize().multiplyScalar(distance);
        break;
    }

    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
    return this.getPose();
  }

  public getPose(): GtaCameraPose {
    if (!this.camera || !this.controls) {
      throw new Error('3D viewport camera is not ready');
    }

    return {
      position: threeToGta(this.camera.position),
      target: threeToGta(this.controls.target)
    };
  }

  public setFov(fov: number): number {
    if (!this.camera) return 60;
    const clampedFov = Math.max(15, Math.min(120, Math.round(fov)));
    this.camera.fov = clampedFov;
    this.camera.updateProjectionMatrix();
    return clampedFov;
  }

  public getFov(): number {
    return this.camera ? this.camera.fov : 60;
  }
}

export const viewportCameraController = new ViewportCameraController();
