import { MapObjectData, ObjectMaterialOverride } from '@sanmap/shared';

export type DefaultMaterialResolver = (
  modelId: number,
  slot: number
) => ObjectMaterialOverride | undefined;

export function resolveDefaultMaterialTexturesForPawnExport(
  objects: MapObjectData[],
  resolveDefault: DefaultMaterialResolver
): MapObjectData[] {
  return objects.map((object) => {
    let resolvedMaterials: Record<number, ObjectMaterialOverride> | undefined;

    Object.entries(object.materials).forEach(([slotKey, materialOverride]) => {
      if (materialOverride.txdName.trim() && materialOverride.textureName.trim()) return;

      const slot = Number(slotKey);
      const defaultOverride = resolveDefault(object.modelId, slot);
      if (!defaultOverride?.txdName.trim() || !defaultOverride.textureName.trim()) return;

      resolvedMaterials ??= { ...object.materials };
      resolvedMaterials[slot] = {
        ...materialOverride,
        ...defaultOverride,
        slot,
        color: materialOverride.color
      };
    });

    return resolvedMaterials
      ? {
          ...object,
          materials: resolvedMaterials
        }
      : object;
  });
}
