import { ObjectMaterialOverride, ObjectMaterialText } from '@sanmap/shared';

export type SlotColorUpdate =
  | {
      kind: 'material-text';
      materialText: ObjectMaterialText;
    }
  | {
      kind: 'material-override';
      materialOverride: ObjectMaterialOverride;
    };

export function getEditableSlotColor(
  materialOverride: ObjectMaterialOverride | undefined,
  materialText: ObjectMaterialText | undefined
): number {
  return materialText?.backgroundColor ?? materialOverride?.color ?? 0xffffffff;
}

/**
 * Material Text replaces the material call for the same slot in SA-MP.
 * While it is active, the shared slot color controls therefore edit the
 * text background instead of creating an override that can never be visible.
 */
export function createSlotColorUpdate(
  slot: number,
  modelId: number,
  color: number,
  materialOverride: ObjectMaterialOverride | undefined,
  materialText: ObjectMaterialText | undefined,
  defaultMaterialOverride?: ObjectMaterialOverride
): SlotColorUpdate {
  if (materialText) {
    return {
      kind: 'material-text',
      materialText: {
        ...materialText,
        backgroundColor: color
      }
    };
  }

  const storedTextureIsComplete =
    materialOverride?.txdName.trim() && materialOverride.textureName.trim();
  const baseOverride = storedTextureIsComplete ? materialOverride : defaultMaterialOverride;

  return {
    kind: 'material-override',
    materialOverride: baseOverride
      ? { ...baseOverride, slot, color }
      : {
          slot,
          sourceModelId: modelId,
          txdName: '',
          textureName: '',
          color
        }
  };
}
