import { describe, it, expect } from 'vitest';
import { generatePawnCode, escapePawnString, formatFloat } from '../index';
import { createMapObjectData, ObjectMaterialOverride } from '@sanmap/shared';

describe('Deterministic Pawn Code Exporter Engine', () => {
  it('should escape Pawn strings safely', () => {
    expect(escapePawnString('normal_text')).toBe('normal_text');
    expect(escapePawnString('text "with" quotes')).toBe('text \\"with\\" quotes');
    expect(escapePawnString('path\\to\\texture')).toBe('path\\\\to\\\\texture');
  });

  it('should format float numbers with specified precision', () => {
    expect(formatFloat(1429.3170245, 5)).toBe('1429.31702');
    expect(formatFloat(0, 2)).toBe('0.00');
  });

  it('should generate deterministic Streamer plugin Pawn code (CreateDynamicObject & SetDynamicObjectMaterial)', () => {
    const obj1 = createMapObjectData('gta_model', 19450);
    obj1.uuid = 'uuid-001';
    obj1.name = 'Base Station';
    obj1.position = { x: 1429.31702, y: -1914.79102, z: 1228.50598 };
    obj1.rotation = { x: 0, y: 0, z: 0 };

    const override0: ObjectMaterialOverride = {
      slot: 0,
      sourceModelId: 16640,
      txdName: 'a51',
      textureName: 'ws_stationfloor',
      color: 0xffffffff
    };
    obj1.materials[0] = override0;

    const res = generatePawnCode([obj1], {
      mode: 'streamer',
      variableMode: 'array',
      arrayName: 'gMapObjects',
      floatPrecision: 5,
      lineEnding: 'LF'
    });

    expect(res.totalObjects).toBe(1);
    expect(res.totalMaterials).toBe(1);
    expect(res.warnings.length).toBe(0);

    // Snapshot check of generated code
    expect(res.code).toContain('new gMapObjects[1];');
    expect(res.code).toContain(
      'gMapObjects[0] = CreateDynamicObject(19450, 1429.31702, -1914.79102, 1228.50598, 0.00000, 0.00000, 0.00000, -1, -1, -1, 3000.00000, 300.00000);'
    );
    expect(res.code).toContain(
      'SetDynamicObjectMaterial(gMapObjects[0], 0, 16640, "a51", "ws_stationfloor", 0xFFFFFFFF);'
    );
  });

  it('should generate section headers for object groups in Pawn export', () => {
    const group1 = {
      uuid: 'grp-01',
      name: 'Control Tower',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      visible: true,
      locked: false
    };

    const obj1 = createMapObjectData('gta_model', 1337);
    obj1.uuid = 'uuid-010';
    obj1.name = 'Tower Roof';
    obj1.groupId = 'grp-01';

    const res = generatePawnCode([obj1], { lineEnding: 'LF' }, [], [group1]);
    expect(res.code).toContain('// Group: Control Tower');
    expect(res.code).toContain('// Object: Tower Roof (ID: 1337)');
  });

  it('should generate Native SA-MP Pawn code (CreateObject & SetObjectMaterial)', () => {
    const obj = createMapObjectData('gta_model', 1337);
    obj.uuid = 'uuid-002';
    obj.name = 'Test Fence';
    obj.position = { x: 100.5, y: 200.25, z: 10.0 };

    const res = generatePawnCode([obj], {
      mode: 'native',
      variableMode: 'individual',
      floatPrecision: 2,
      lineEnding: 'LF'
    });

    expect(res.code).toContain('new gObj_Test_Fence_0;');
    expect(res.code).toContain(
      'gObj_Test_Fence_0 = CreateObject(1337, 100.50, 200.25, 10.00, 0.00, 0.00, 0.00, 300.00);'
    );
  });

  it('should export hidden objects because visibility is preview-only', () => {
    const obj = createMapObjectData('gta_model', 1337);
    obj.visible = false;

    const res = generatePawnCode([obj], {
      mode: 'native',
      variableMode: 'none',
      lineEnding: 'LF'
    });

    expect(res.totalObjects).toBe(1);
    expect(res.code).toContain('CreateObject(1337,');
  });

  it('should sort material slots deterministically (0..15 ascending)', () => {
    const obj = createMapObjectData('gta_model', 1337);
    obj.uuid = 'uuid-003';

    obj.materials[3] = {
      slot: 3,
      sourceModelId: 100,
      txdName: 'txd3',
      textureName: 'tex3',
      color: 0xffffffff
    };
    obj.materials[0] = {
      slot: 0,
      sourceModelId: 100,
      txdName: 'txd0',
      textureName: 'tex0',
      color: 0xffffffff
    };
    obj.materials[1] = {
      slot: 1,
      sourceModelId: 100,
      txdName: 'txd1',
      textureName: 'tex1',
      color: 0xffffffff
    };

    const res = generatePawnCode([obj], { variableMode: 'array', lineEnding: 'LF' });
    const pos0 = res.code.indexOf('SetDynamicObjectMaterial(gMapObjects[0], 0');
    const pos1 = res.code.indexOf('SetDynamicObjectMaterial(gMapObjects[0], 1');
    const pos3 = res.code.indexOf('SetDynamicObjectMaterial(gMapObjects[0], 3');

    expect(pos0).toBeGreaterThan(-1);
    expect(pos1).toBeGreaterThan(pos0);
    expect(pos3).toBeGreaterThan(pos1);
  });

  it('should flag pre-export warnings for out-of-bounds positions or empty texture names', () => {
    const badObj = createMapObjectData('gta_model', 1337);
    badObj.position = { x: 99999, y: 0, z: 0 }; // Out of map bounds
    badObj.materials[0] = {
      slot: 0,
      sourceModelId: 100,
      txdName: '',
      textureName: 'tex',
      color: 0xffffffff
    };

    const res = generatePawnCode([badObj]);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.warnings.some((w) => w.includes('outside standard GTA SA map bounds'))).toBe(true);
    expect(res.warnings.some((w) => w.includes('empty TXD or texture name'))).toBe(true);
  });

  it('exports GTA world removals separately from created objects', () => {
    const res = generatePawnCode([], { lineEnding: 'LF', floatPrecision: 2 }, [
      {
        uuid: 'removed-1',
        modelId: 1290,
        position: { x: 100.5, y: -200.25, z: 12 },
        radius: 0.25
      }
    ]);

    expect(res.totalObjects).toBe(0);
    expect(res.totalRemovedBuildings).toBe(1);
    expect(res.code).toContain(
      'RemoveBuildingForPlayer(playerid, 1290, 100.50, -200.25, 12.00, 0.25);'
    );
    expect(res.code).not.toContain('CreateObject(');
  });

  it('should reuse a single variable across object creation and material overrides when variableMode is single', () => {
    const obj1 = createMapObjectData('gta_model', 19450);
    obj1.uuid = 'uuid-001';
    obj1.name = 'Base Station';
    obj1.position = { x: 10, y: 20, z: 30 };
    obj1.materials[0] = {
      slot: 0,
      sourceModelId: 16640,
      txdName: 'a51',
      textureName: 'ws_stationfloor',
      color: 0xffffffff
    };

    const obj2 = createMapObjectData('gta_model', 1337);
    obj2.uuid = 'uuid-002';
    obj2.name = 'Tower Roof';
    obj2.position = { x: 40, y: 50, z: 60 };

    const res = generatePawnCode([obj1, obj2], {
      mode: 'streamer',
      variableMode: 'single',
      singleVariableName: 'mapObj',
      lineEnding: 'LF'
    });

    expect(res.code).toContain('new mapObj;');
    expect(res.code).toContain('mapObj = CreateDynamicObject(');
    expect(res.code).toContain(
      'SetDynamicObjectMaterial(mapObj, 0, 16640, "a51", "ws_stationfloor", 0xFFFFFFFF);'
    );
  });

  it('exports eyedropper materials with Pawn-safe TXD and color-only values', () => {
    const object = createMapObjectData('gta_model', 19450);
    object.uuid = 'eyedropper-target';
    object.materials[2] = {
      slot: 2,
      sourceModelId: 2257,
      txdName: 'office.txd',
      textureName: 'office_wall',
      color: 0xffffffff
    };
    object.materials[4] = {
      slot: 4,
      sourceModelId: 19450,
      txdName: '',
      textureName: '',
      color: 0xff336699
    };

    const result = generatePawnCode([object], {
      mode: 'streamer',
      variableMode: 'single',
      singleVariableName: 'mapObj',
      lineEnding: 'LF'
    });

    expect(result.totalMaterials).toBe(2);
    expect(result.code).toContain(
      'SetDynamicObjectMaterial(mapObj, 2, 2257, "office", "office_wall", 0xFFFFFFFF);'
    );
    expect(result.code).toContain(
      'SetDynamicObjectMaterial(mapObj, 4, -1, "none", "none", 0xFF336699);'
    );
    expect(result.warnings).toContainEqual(
      expect.stringContaining('Slot 4 has an empty TXD or texture name')
    );
  });
});
