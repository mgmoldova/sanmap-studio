import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createMapObjectData, DffClumpData, DffGeometryData } from '@sanmap/shared';
import {
  buildThreeGeometriesFromClump,
  createDffObject,
  getDefaultDffMaterialOverride
} from './dff-converter';

const geometryData: DffGeometryData = {
  vertices: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  indices: new Uint32Array([0, 1, 2]),
  materials: [],
  materialGroups: [{ materialIndex: 0, faceCount: 1, indices: [0, 1, 2] }],
  triangleCount: 1,
  vertexCount: 3,
  boundingBox: {
    min: { x: 0, y: 0, z: 0 },
    max: { x: 1, y: 1, z: 0 }
  }
};

describe('DFF converter frame transforms', () => {
  it('applies parented RenderWare frames in the GTA-to-Three basis', () => {
    const clumpData: DffClumpData = {
      geometries: [geometryData],
      frames: [
        {
          right: { x: 1, y: 0, z: 0 },
          up: { x: 0, y: 1, z: 0 },
          at: { x: 0, y: 0, z: 1 },
          position: { x: 10, y: 0, z: 0 },
          parentIndex: -1
        },
        {
          right: { x: 1, y: 0, z: 0 },
          up: { x: 0, y: 1, z: 0 },
          at: { x: 0, y: 0, z: 1 },
          position: { x: 0, y: 20, z: 30 },
          parentIndex: 0
        }
      ],
      atomics: [{ frameIndex: 1, geometryIndex: 0 }],
      totalVertices: 3,
      totalTriangles: 1,
      totalMaterials: 0
    };
    const asset = {
      modelId: 1,
      clumpData,
      geometries: buildThreeGeometriesFromClump(clumpData),
      textures: []
    };

    const object = createDffObject(asset, false, undefined, false);
    object.updateMatrixWorld(true);
    let atomicMesh: THREE.Mesh | undefined;
    object.traverse((child) => {
      if (!atomicMesh && child instanceof THREE.Mesh) atomicMesh = child;
    });
    expect(atomicMesh).toBeDefined();
    expect(atomicMesh!.castShadow).toBe(false);
    expect(atomicMesh!.receiveShadow).toBe(false);
    const worldPosition = new THREE.Vector3();
    atomicMesh!.getWorldPosition(worldPosition);

    expect(worldPosition.x).toBeCloseTo(10);
    expect(worldPosition.y).toBeCloseTo(30);
    expect(worldPosition.z).toBeCloseTo(-20);
  });

  it('applies material overrides to created DFF objects', () => {
    const clumpData: DffClumpData = {
      geometries: [geometryData],
      frames: [],
      atomics: [],
      totalVertices: 3,
      totalTriangles: 1,
      totalMaterials: 1
    };
    const asset = {
      modelId: 1337,
      clumpData,
      geometries: buildThreeGeometriesFromClump(clumpData),
      textures: []
    };

    const mockObjectData = createMapObjectData('gta_model', 1337);
    mockObjectData.uuid = 'test-obj-1';
    mockObjectData.materials[0] = {
      slot: 0,
      sourceModelId: 100,
      txdName: 'a51',
      textureName: 'ws_stationfloor',
      color: 0xff00ff00 // Green opacity 1
    };

    const object = createDffObject(asset, false, mockObjectData);
    let atomicMesh: THREE.Mesh | undefined;
    object.traverse((child) => {
      if (!atomicMesh && child instanceof THREE.Mesh) atomicMesh = child;
    });

    expect(atomicMesh).toBeDefined();
    expect(atomicMesh!.castShadow).toBe(true);
    expect(atomicMesh!.receiveShadow).toBe(true);
    const mat = atomicMesh!.material as THREE.MeshStandardMaterial;
    expect(mat.color.r).toBeCloseTo(0);
    expect(mat.color.g).toBeCloseTo(1);
    expect(mat.color.b).toBeCloseTo(0);
    expect(mat.side).toBe(THREE.FrontSide);
  });

  it('keeps slot-debug materials double-sided while normal DFF materials are front-sided', () => {
    const clumpData: DffClumpData = {
      geometries: [geometryData],
      frames: [],
      atomics: [],
      totalVertices: 3,
      totalTriangles: 1,
      totalMaterials: 1
    };
    const asset = {
      modelId: 1337,
      clumpData,
      geometries: buildThreeGeometriesFromClump(clumpData),
      textures: []
    };

    const object = createDffObject(asset, true);
    let atomicMesh: THREE.Mesh | undefined;
    object.traverse((child) => {
      if (!atomicMesh && child instanceof THREE.Mesh) atomicMesh = child;
    });

    expect(atomicMesh).toBeDefined();
    expect((atomicMesh!.material as THREE.MeshBasicMaterial).side).toBe(THREE.DoubleSide);
  });

  it('stores copyable metadata for default DFF textures', () => {
    const texturedGeometry: DffGeometryData = {
      ...geometryData,
      materials: [
        {
          index: 0,
          color: { r: 1, g: 1, b: 1, a: 1 },
          textureName: 'office_wall'
        }
      ]
    };
    const clumpData: DffClumpData = {
      geometries: [texturedGeometry],
      frames: [],
      atomics: [],
      totalVertices: 3,
      totalTriangles: 1,
      totalMaterials: 1
    };
    const asset = {
      modelId: 2257,
      txdName: 'office',
      clumpData,
      geometries: buildThreeGeometriesFromClump(clumpData),
      textures: [
        {
          textureName: 'office_wall',
          txdName: 'office',
          width: 1,
          height: 1,
          depth: 32,
          format: 'RGBA32' as const,
          hasAlpha: false,
          rgbaPixels: new Uint8ClampedArray([255, 255, 255, 255])
        }
      ]
    };

    const object = createDffObject(asset);
    const mesh = object as THREE.Mesh;
    const material = mesh.material as THREE.MeshStandardMaterial;

    expect(material.userData.baseMaterialOverride).toEqual({
      slot: 0,
      sourceModelId: 2257,
      txdName: 'office',
      textureName: 'office_wall',
      color: 0xffffffff
    });
    expect(getDefaultDffMaterialOverride(asset, 0)).toEqual({
      slot: 0,
      sourceModelId: 2257,
      txdName: 'office',
      textureName: 'office_wall',
      color: 0xffffffff
    });
  });
});
