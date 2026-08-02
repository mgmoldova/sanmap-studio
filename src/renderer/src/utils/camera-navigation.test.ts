import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { calculateCameraTranslation, isCameraMovementCode } from './camera-navigation';

describe('camera navigation', () => {
  it('recognizes layout-independent movement codes', () => {
    expect(isCameraMovementCode('KeyW')).toBe(true);
    expect(isCameraMovementCode('ArrowLeft')).toBe(true);
    expect(isCameraMovementCode('KeyF')).toBe(false);
  });

  it('moves relative to view direction and preserves configured speed diagonally', () => {
    const movement = calculateCameraTranslation(
      new THREE.Vector3(0, 0, -1),
      new Set(['KeyW', 'KeyD']),
      12
    );

    expect(movement.x).toBeGreaterThan(0);
    expect(movement.z).toBeLessThan(0);
    expect(movement.length()).toBeCloseTo(12);
  });

  it('supports vertical movement independently of camera pitch', () => {
    const movement = calculateCameraTranslation(new THREE.Vector3(0, -1, 0), new Set(['KeyE']), 5);

    expect(movement.toArray()).toEqual([0, 5, 0]);
  });
});
