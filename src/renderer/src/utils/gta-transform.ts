import * as THREE from 'three';
import { Vector3Data } from '@sanmap/shared';

/**
 * GTA uses Z-up coordinates, while the Three.js viewport uses Y-up coordinates.
 * Rotating -90 degrees around X preserves handedness:
 * (X, Y, Z) -> (X, Z, -Y).
 */
export function gtaPositionToThree(position: Vector3Data): THREE.Vector3 {
  return new THREE.Vector3(position.x, position.z, -position.y);
}

export function threePositionToGta(position: THREE.Vector3): Vector3Data {
  return {
    x: position.x,
    y: -position.z,
    z: position.y
  };
}

export function gtaRotationToThreeEuler(rotation: Vector3Data): THREE.Euler {
  return new THREE.Euler(
    THREE.MathUtils.degToRad(rotation.x),
    THREE.MathUtils.degToRad(rotation.z),
    THREE.MathUtils.degToRad(-rotation.y),
    'YXZ'
  );
}

export function threeEulerToGtaRotation(rotation: THREE.Euler): Vector3Data {
  const euler = rotation.clone();
  if (euler.order !== 'YXZ') {
    euler.reorder('YXZ');
  }
  return {
    x: THREE.MathUtils.radToDeg(euler.x),
    y: -THREE.MathUtils.radToDeg(euler.z),
    z: THREE.MathUtils.radToDeg(euler.y)
  };
}

export function gtaQuaternionToThree(rotation: {
  x: number;
  y: number;
  z: number;
  w: number;
}): THREE.Quaternion {
  return new THREE.Quaternion(rotation.x, rotation.z, -rotation.y, rotation.w);
}
