import * as THREE from 'three';

const MOVEMENT_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight'
]);

export function isCameraMovementCode(code: string): boolean {
  return MOVEMENT_CODES.has(code);
}

export function calculateCameraTranslation(
  viewDirection: THREE.Vector3,
  pressedCodes: ReadonlySet<string>,
  distance: number
): THREE.Vector3 {
  const forward = viewDirection.clone().normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0));
  if (right.lengthSq() < 0.000001) right.set(1, 0, 0);
  else right.normalize();

  const translation = new THREE.Vector3();
  if (pressedCodes.has('KeyW') || pressedCodes.has('ArrowUp')) translation.add(forward);
  if (pressedCodes.has('KeyS') || pressedCodes.has('ArrowDown')) translation.sub(forward);
  if (pressedCodes.has('KeyD') || pressedCodes.has('ArrowRight')) translation.add(right);
  if (pressedCodes.has('KeyA') || pressedCodes.has('ArrowLeft')) translation.sub(right);
  if (pressedCodes.has('KeyE')) translation.y += 1;
  if (pressedCodes.has('KeyQ')) translation.y -= 1;

  if (translation.lengthSq() > 0) translation.normalize().multiplyScalar(distance);
  return translation;
}
