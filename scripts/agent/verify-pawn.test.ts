import { describe, it, expect } from 'vitest';
import { parsePawnCode, generatePawnCode, defaultPawnExportOptions } from '../../packages/samp-map/src';

describe('Agent Verification: Pawn Engine', () => {
  it('parses CreateDynamicObject, SetDynamicObjectMaterial, and RemoveBuildingForPlayer', () => {
    const samplePawn = `
      // Test pawn script
      RemoveBuildingForPlayer(playerid, 1234, 100.0, 200.0, 15.0, 50.0);
      new obj = CreateDynamicObject(1337, 100.0, 200.0, 15.0, 0.0, 0.0, 90.0, -1, -1, -1, 300.0, 300.0);
      SetDynamicObjectMaterial(obj, 0, 18631, "mat_txd", "mat_texture", 0xFFFFFFFF);
    `;

    const result = parsePawnCode(samplePawn);
    expect(result.diagnostics).toHaveLength(0);
    expect(result.objects).toHaveLength(1);
    expect(result.removedBuildings).toHaveLength(1);

    const obj = result.objects[0];
    expect(obj.modelId).toBe(1337);
    expect(obj.position).toEqual({ x: 100.0, y: 200.0, z: 15.0 });
    expect(obj.rotation).toEqual({ x: 0.0, y: 0.0, z: 90.0 });
    expect(obj.materials).toBeDefined();

    const rem = result.removedBuildings[0];
    expect(rem.modelId).toBe(1234);
    expect(rem.position).toEqual({ x: 100.0, y: 200.0, z: 15.0 });
    expect(rem.radius).toBe(50.0);
  });

  it('exports objects to Pawn streamer format accurately', () => {
    const objects = [
      {
        id: 'test-obj-1',
        uuid: 'test-uuid-1',
        modelId: 1337,
        name: 'Test Object',
        position: { x: 10.0, y: 20.0, z: 30.0 },
        rotation: { x: 0.0, y: 0.0, z: 0.0 },
        scale: { x: 1.0, y: 1.0, z: 1.0 },
        visible: true,
        selected: false,
        frozen: false,
        materials: []
      }
    ];

    const exportResult = generatePawnCode(objects, defaultPawnExportOptions, []);
    expect(exportResult.totalObjects).toBe(1);
    expect(exportResult.code).toContain('CreateDynamicObject');
    expect(exportResult.code).toContain('1337');
    expect(exportResult.code).toContain('10.00000, 20.00000, 30.00000');
  });
});
