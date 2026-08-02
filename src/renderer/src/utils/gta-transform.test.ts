import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  gtaPositionToThree,
  gtaQuaternionToThree,
  gtaRotationToThreeEuler,
  threeEulerToGtaRotation,
  threePositionToGta
} from './gta-transform';

describe('GTA viewport transform', () => {
  it('maps positions with a proper rotation instead of a mirror reflection', () => {
    const source = { x: 12, y: -34, z: 56 };
    const mapped = gtaPositionToThree(source);

    expect(mapped.toArray()).toEqual([12, 56, 34]);
    expect(threePositionToGta(mapped)).toEqual(source);
  });

  it('maps imported GTA rotations to the Y-up viewport with the correct handedness', () => {
    const threeRotation = gtaRotationToThreeEuler({ x: 10, y: 20, z: 30 });

    expect((threeRotation.x * 180) / Math.PI).toBeCloseTo(10);
    expect((threeRotation.y * 180) / Math.PI).toBeCloseTo(30);
    expect((threeRotation.z * 180) / Math.PI).toBeCloseTo(-20);
    expect(threeRotation.order).toBe('YXZ');
  });

  it('preserves compound rotations after rotating the GTA coordinate basis', () => {
    const source = { x: 27, y: -41, z: 63 };
    const rxMat = new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(source.x));
    const ryMat = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(source.y));
    const rzMat = new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(source.z));
    const gtaMatrix = new THREE.Matrix4().multiplyMatrices(
      rzMat,
      new THREE.Matrix4().multiplyMatrices(rxMat, ryMat)
    );

    const basisRotation = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
    const expected = basisRotation
      .clone()
      .multiply(gtaMatrix)
      .multiply(basisRotation.clone().transpose());
    const actual = new THREE.Matrix4().makeRotationFromEuler(gtaRotationToThreeEuler(source));

    expect(basisRotation.determinant()).toBeCloseTo(1);
    actual.elements.forEach((value, index) => {
      expect(value).toBeCloseTo(expected.elements[index]);
    });
  });

  it('round-trips rotations edited by the transform gizmo', () => {
    const source = { x: -35.5, y: 90, z: 178.25 };
    const roundTrip = threeEulerToGtaRotation(gtaRotationToThreeEuler(source));

    expect(roundTrip.x).toBeCloseTo(source.x);
    expect(roundTrip.y).toBeCloseTo(source.y);
    expect(roundTrip.z).toBeCloseTo(source.z);
  });

  it('maps IPL quaternions through the same non-mirrored basis', () => {
    const source = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, -0.7, 1.1, 'XYZ'));
    const mapped = gtaQuaternionToThree(source);
    const expected = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)
      .multiply(source)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));

    expect(mapped.angleTo(expected)).toBeCloseTo(0);
  });
});
