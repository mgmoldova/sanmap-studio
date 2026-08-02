import { describe, expect, it } from 'vitest';
import { ObjectMaterialOverride, ObjectMaterialText } from '@sanmap/shared';
import { createSlotColorUpdate, getEditableSlotColor } from './material-color-update';

const materialText: ObjectMaterialText = {
  slot: 0,
  text: 'Blast {0094C8}Academy',
  materialSize: 130,
  fontFace: 'Arial',
  fontSize: 64,
  bold: false,
  fontColor: 0xffffffff,
  backgroundColor: 0x00000000,
  alignment: 1
};

const materialOverride: ObjectMaterialOverride = {
  slot: 0,
  sourceModelId: 19353,
  txdName: 'wall',
  textureName: 'plain',
  color: 0xff112233
};

describe('Inspector slot color target', () => {
  it('shows and updates Material Text background while text owns the slot', () => {
    expect(getEditableSlotColor(materialOverride, materialText)).toBe(0x00000000);

    expect(createSlotColorUpdate(0, 19353, 0xffff0000, materialOverride, materialText)).toEqual({
      kind: 'material-text',
      materialText: {
        ...materialText,
        backgroundColor: 0xffff0000
      }
    });
  });

  it('updates a normal material override when no Material Text is active', () => {
    expect(getEditableSlotColor(materialOverride, undefined)).toBe(0xff112233);

    expect(createSlotColorUpdate(0, 19353, 0xffabcdef, materialOverride, undefined)).toEqual({
      kind: 'material-override',
      materialOverride: {
        ...materialOverride,
        color: 0xffabcdef
      }
    });
  });

  it('creates a color override with the original DFF texture', () => {
    expect(
      createSlotColorUpdate(2, 19353, 0xff336699, undefined, undefined, {
        slot: 2,
        sourceModelId: 19353,
        txdName: 'walls',
        textureName: 'wall_default',
        color: 0xffffffff
      })
    ).toEqual({
      kind: 'material-override',
      materialOverride: {
        slot: 2,
        sourceModelId: 19353,
        txdName: 'walls',
        textureName: 'wall_default',
        color: 0xff336699
      }
    });
  });

  it('repairs a legacy empty override from the original DFF texture', () => {
    const legacyOverride = { ...materialOverride, txdName: '', textureName: '' };
    expect(
      createSlotColorUpdate(0, 19353, 0xffabcdef, legacyOverride, undefined, materialOverride)
    ).toEqual({
      kind: 'material-override',
      materialOverride: { ...materialOverride, color: 0xffabcdef }
    });
  });
});
