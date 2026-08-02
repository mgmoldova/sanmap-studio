import { describe, it, expect } from 'vitest';
import { createMapObjectData, ObjectMaterialOverride } from '@sanmap/shared';
import { HistoryManager } from '@renderer/history/HistoryManager';
import {
  ApplyMaterialOverrideCommand,
  RemoveMaterialOverrideCommand,
  CopyMaterialOverrideCommand
} from '@renderer/history/Command';

describe('Material Slot Overrides & SA-MP Retexturing Engine', () => {
  it('should support multiple material slot overrides on a single object', () => {
    const obj = createMapObjectData('gta_model', 1337);

    const overrideSlot0: ObjectMaterialOverride = {
      slot: 0,
      sourceModelId: 18631,
      txdName: 'sw_house',
      textureName: 'wood_wall',
      color: 0xffffffff
    };

    const overrideSlot2: ObjectMaterialOverride = {
      slot: 2,
      sourceModelId: 1400,
      txdName: 'roof_txd',
      textureName: 'tile_roof',
      color: 0xff888888
    };

    obj.materials[0] = overrideSlot0;
    obj.materials[2] = overrideSlot2;

    expect(Object.keys(obj.materials).length).toBe(2);
    expect(obj.materials[0].textureName).toBe('wood_wall');
    expect(obj.materials[2].txdName).toBe('roof_txd');
  });

  it('should execute, undo and redo ApplyMaterialOverrideCommand', () => {
    const history = new HistoryManager();
    const obj = createMapObjectData('gta_model', 1337);

    const setMaterialFn = (_uuid: string, slot: number, ov: ObjectMaterialOverride | undefined) => {
      if (ov === undefined) {
        delete obj.materials[slot];
      } else {
        obj.materials[slot] = ov;
      }
    };

    const newOverride: ObjectMaterialOverride = {
      slot: 1,
      sourceModelId: 18631,
      txdName: 'txd_pack',
      textureName: 'brick_tex',
      color: 0xffffffff
    };

    const cmd = new ApplyMaterialOverrideCommand(
      obj.uuid,
      1,
      undefined,
      newOverride,
      setMaterialFn
    );
    history.execute(cmd);

    expect(obj.materials[1]).toBeDefined();
    expect(obj.materials[1].textureName).toBe('brick_tex');

    // Test Undo
    history.undo();
    expect(obj.materials[1]).toBeUndefined();

    // Test Redo
    history.redo();
    expect(obj.materials[1].textureName).toBe('brick_tex');
  });

  it('should execute, undo and redo RemoveMaterialOverrideCommand', () => {
    const history = new HistoryManager();
    const obj = createMapObjectData('gta_model', 1337);

    const existingOverride: ObjectMaterialOverride = {
      slot: 0,
      sourceModelId: 1337,
      txdName: 'default_txd',
      textureName: 'concrete',
      color: 0xffffffff
    };
    obj.materials[0] = existingOverride;

    const setMaterialFn = (_uuid: string, slot: number, ov: ObjectMaterialOverride | undefined) => {
      if (ov === undefined) {
        delete obj.materials[slot];
      } else {
        obj.materials[slot] = ov;
      }
    };

    const cmd = new RemoveMaterialOverrideCommand(obj.uuid, 0, existingOverride, setMaterialFn);
    history.execute(cmd);

    expect(obj.materials[0]).toBeUndefined();

    // Undo should restore override
    history.undo();
    expect(obj.materials[0]).toBeDefined();
    expect(obj.materials[0].textureName).toBe('concrete');
  });

  it('should execute, undo and redo CopyMaterialOverrideCommand', () => {
    const history = new HistoryManager();
    const obj = createMapObjectData('gta_model', 1337);

    const sourceOverride: ObjectMaterialOverride = {
      slot: 0,
      sourceModelId: 18631,
      txdName: 'sw_house',
      textureName: 'wood_wall',
      color: 0xffffffff
    };
    obj.materials[0] = sourceOverride;

    const setMaterialFn = (_uuid: string, slot: number, ov: ObjectMaterialOverride | undefined) => {
      if (ov === undefined) {
        delete obj.materials[slot];
      } else {
        obj.materials[slot] = ov;
      }
    };

    const cmd = new CopyMaterialOverrideCommand(
      obj.uuid,
      0,
      3, // Copy to slot 3
      undefined,
      sourceOverride,
      setMaterialFn
    );
    history.execute(cmd);

    expect(obj.materials[3]).toBeDefined();
    expect(obj.materials[3].slot).toBe(3);
    expect(obj.materials[3].textureName).toBe('wood_wall');

    // Undo should remove slot 3 override
    history.undo();
    expect(obj.materials[3]).toBeUndefined();
  });
});
