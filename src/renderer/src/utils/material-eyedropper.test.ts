import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createMapObjectData, ObjectMaterialOverride } from '@sanmap/shared';
import { copyMaterialOverrideToSlot, resolveViewportMaterial } from './material-eyedropper';

describe('material eyedropper', () => {
  it('prefers an existing project material override', () => {
    const object = createMapObjectData('gta_model', 1337);
    object.materials[2] = {
      slot: 2,
      sourceModelId: 100,
      txdName: 'office',
      textureName: 'wall',
      color: 0xffabcdef
    };
    const mesh = new THREE.Mesh(
      new THREE.BufferGeometry(),
      [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial()]
    );

    expect(resolveViewportMaterial(mesh, 2, object)).toEqual(object.materials[2]);
  });

  it('copies default DFF material metadata from the rendered material', () => {
    const defaultOverride: ObjectMaterialOverride = {
      slot: 0,
      sourceModelId: 2257,
      txdName: 'office',
      textureName: 'wall_default',
      color: 0xffffffff
    };
    const material = new THREE.MeshStandardMaterial();
    material.userData.baseMaterialOverride = defaultOverride;
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);

    expect(resolveViewportMaterial(mesh, 0)).toEqual(defaultOverride);
  });

  it('retargets a copied material without mutating the source', () => {
    const source: ObjectMaterialOverride = {
      slot: 1,
      sourceModelId: 2257,
      txdName: 'office',
      textureName: 'wall_default',
      color: 0xffffffff
    };

    expect(copyMaterialOverrideToSlot(source, 5)).toEqual({ ...source, slot: 5 });
    expect(source.slot).toBe(1);
  });

  it('normalizes copied viewport materials for Pawn export', () => {
    expect(
      copyMaterialOverrideToSlot(
        {
          slot: 0,
          sourceModelId: 2257,
          txdName: 'office.txd',
          textureName: 'office_wall',
          color: 0xffffffff
        },
        3
      )
    ).toEqual({
      slot: 3,
      sourceModelId: 2257,
      txdName: 'office',
      textureName: 'office_wall',
      color: 0xffffffff
    });
  });
});
