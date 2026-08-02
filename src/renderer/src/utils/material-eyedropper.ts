import * as THREE from 'three';
import {
  MapObjectData,
  normalizeMaterialOverrideForPawn,
  ObjectMaterialOverride,
  rgbaToArgb
} from '@sanmap/shared';

interface ColorMaterial extends THREE.Material {
  color?: THREE.Color;
}

function isMaterialOverride(value: unknown): value is ObjectMaterialOverride {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ObjectMaterialOverride>;
  return (
    typeof candidate.sourceModelId === 'number' &&
    typeof candidate.txdName === 'string' &&
    typeof candidate.textureName === 'string' &&
    typeof candidate.color === 'number'
  );
}

export function copyMaterialOverrideToSlot(
  override: ObjectMaterialOverride,
  slot: number
): ObjectMaterialOverride {
  return normalizeMaterialOverrideForPawn(override, slot);
}

export function resolveViewportMaterial(
  mesh: THREE.Mesh,
  slot: number,
  objectData?: MapObjectData,
  fallbackModelId = 0
): ObjectMaterialOverride | null {
  const existingOverride = objectData?.materials?.[slot];
  if (existingOverride) return copyMaterialOverrideToSlot(existingOverride, slot);

  const material = Array.isArray(mesh.material)
    ? mesh.material[slot]
    : slot === 0
      ? mesh.material
      : undefined;
  if (!material) return null;

  const baseOverride = material.userData.baseMaterialOverride;
  if (isMaterialOverride(baseOverride)) {
    return copyMaterialOverrideToSlot(baseOverride, slot);
  }

  const color = (material as ColorMaterial).color;
  if (!(color instanceof THREE.Color)) return null;

  return {
    slot,
    sourceModelId: objectData?.modelId ?? fallbackModelId,
    txdName: '',
    textureName: '',
    color: rgbaToArgb(
      color.r * 255,
      color.g * 255,
      color.b * 255,
      ((material.opacity ?? 1) as number) * 255
    )
  };
}
