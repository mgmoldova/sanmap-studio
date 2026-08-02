import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  gtaPositionToThree,
  threePositionToGta,
  gtaRotationToThreeEuler,
  threeEulerToGtaRotation,
  gtaQuaternionToThree
} from '../../src/renderer/src/utils/gta-transform';

describe('Agent Verification: GTA Invariants', () => {
  it('preserves position coordinate mapping (X, Y, Z) -> (X, Z, -Y)', () => {
    const gtaPos = { x: 1234.5, y: -567.8, z: 25.0 };
    const threePos = gtaPositionToThree(gtaPos);

    expect(threePos.x).toBeCloseTo(1234.5);
    expect(threePos.y).toBeCloseTo(25.0);
    expect(threePos.z).toBeCloseTo(567.8);

    const roundTrip = threePositionToGta(threePos);
    expect(roundTrip.x).toBeCloseTo(gtaPos.x);
    expect(roundTrip.y).toBeCloseTo(gtaPos.y);
    expect(roundTrip.z).toBeCloseTo(gtaPos.z);
  });

  it('verifies coordinate transform basis matrix has determinant +1 (no mirroring)', () => {
    // Basis transform matrix for (X, Y, Z) -> (X, Z, -Y)
    const basisMatrix = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);

    expect(basisMatrix.determinant()).toBeCloseTo(1.0);
  });

  it('preserves rotation mapping (RX, RY, RZ) deg -> Three Euler (RX, RZ, -RY) YXZ', () => {
    const gtaRot = { x: 10, y: 20, z: 30 };
    const euler = gtaRotationToThreeEuler(gtaRot);

    expect(THREE.MathUtils.radToDeg(euler.x)).toBeCloseTo(10);
    expect(THREE.MathUtils.radToDeg(euler.y)).toBeCloseTo(30);
    expect(THREE.MathUtils.radToDeg(euler.z)).toBeCloseTo(-20);
    expect(euler.order).toBe('YXZ');

    const roundTrip = threeEulerToGtaRotation(euler);
    expect(roundTrip.x).toBeCloseTo(gtaRot.x);
    expect(roundTrip.y).toBeCloseTo(gtaRot.y);
    expect(roundTrip.z).toBeCloseTo(gtaRot.z);
  });

  it('maps IPL quaternions (x, y, z, w) -> (x, z, -y, w)', () => {
    const iplQuat = { x: 0.1, y: 0.2, z: 0.3, w: 0.9 };
    const threeQuat = gtaQuaternionToThree(iplQuat);

    expect(threeQuat.x).toBeCloseTo(0.1);
    expect(threeQuat.y).toBeCloseTo(0.3);
    expect(threeQuat.z).toBeCloseTo(-0.2);
    expect(threeQuat.w).toBeCloseTo(0.9);
  });
});
