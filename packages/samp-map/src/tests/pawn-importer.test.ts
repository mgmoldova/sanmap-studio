import { describe, it, expect } from 'vitest';
import { parsePawnCode, tokenizePawnCode } from '../index';

describe('Pawn Code Importer Engine', () => {
  it('should tokenize Pawn source code stripping line and block comments', () => {
    const pawnCode = `
      // Single line comment
      new obj; /* block comment */
      obj = CreateDynamicObject(1337, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
    `;

    const tokens = tokenizePawnCode(pawnCode);
    const idTokens = tokens.filter((t) => t.type === 'IDENTIFIER').map((t) => t.value);

    expect(idTokens).toContain('new');
    expect(idTokens).toContain('obj');
    expect(idTokens).toContain('CreateDynamicObject');
    expect(idTokens).not.toContain('comment');
  });

  it('should parse multiline CreateDynamicObject and SetDynamicObjectMaterial with array variable indexing', () => {
    const pawnCode = `
      new gMapObjects[10];

      /* Base Station */
      gMapObjects[5] = CreateDynamicObject(
          19450,
          1429.31702,
          -1914.79102,
          1228.50598,
          0.00000,
          0.00000,
          0.00000,
          -1,
          -1,
          -1,
          300.0,
          300.0
      );

      SetDynamicObjectMaterial(
          gMapObjects[5],
          0,
          16640,
          "a51",
          "ws_stationfloor",
          0xFFFFFFFF
      );
    `;

    const res = parsePawnCode(pawnCode);

    expect(res.importedObjectCount).toBe(1);
    expect(res.importedMaterialCount).toBe(1);

    const obj = res.objects[0];
    expect(obj.modelId).toBe(19450);
    expect(obj.position.x).toBeCloseTo(1429.31702);
    expect(obj.position.y).toBeCloseTo(-1914.79102);
    expect(obj.position.z).toBeCloseTo(1228.50598);

    expect(obj.materials[0]).toBeDefined();
    expect(obj.materials[0].sourceModelId).toBe(16640);
    expect(obj.materials[0].txdName).toBe('a51');
    expect(obj.materials[0].textureName).toBe('ws_stationfloor');
    expect(obj.materials[0].color).toBe(0xffffffff);
  });

  it('should parse native CreateObject and SetObjectMaterial with single variable linkage', () => {
    const pawnCode = `
      new myFence;
      myFence = CreateObject(1337, 10.5, 20.25, 30.0, -15.0, 90.0, 180.0, 300.0);
      SetObjectMaterial(myFence, 2, 18631, "sw_house", "wood_wall", 0x80FF0000);
    `;

    const res = parsePawnCode(pawnCode);

    expect(res.importedObjectCount).toBe(1);
    expect(res.importedMaterialCount).toBe(1);

    const obj = res.objects[0];
    expect(obj.modelId).toBe(1337);
    expect(obj.position.x).toBeCloseTo(10.5);
    expect(obj.rotation.x).toBeCloseTo(-15.0);
    expect(obj.rotation.y).toBeCloseTo(90.0);
    expect(obj.rotation.z).toBeCloseTo(180.0);

    expect(obj.materials[2]).toBeDefined();
    expect(obj.materials[2].txdName).toBe('sw_house');
    expect(obj.materials[2].color).toBe(0x80ff0000);
  });

  it('should parse inline CreateDynamicObject without variable assignment and issue a warning', () => {
    const pawnCode = `
      CreateDynamicObject(19450, 100.0, 200.0, 300.0, 0.0, 0.0, 0.0);
    `;

    const res = parsePawnCode(pawnCode);

    expect(res.importedObjectCount).toBe(1);
    expect(res.diagnostics.length).toBeGreaterThan(0);
    expect(
      res.diagnostics.some((d) => d.message.includes('without a target variable assignment'))
    ).toBe(true);
  });

  it('should recover gracefully from unknown or malformed Pawn code statements', () => {
    const pawnCode = `
      public OnGameModeInit() {
          printf("Starting server...");
          UnknownFunctionCall(1, 2, 3);
          new validObj = CreateDynamicObject(1337, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
          return 1;
      }
    `;

    const res = parsePawnCode(pawnCode);

    expect(res.importedObjectCount).toBe(1);
    expect(res.objects[0].modelId).toBe(1337);
  });

  it('imports RemoveBuildingForPlayer without creating a user object', () => {
    const res = parsePawnCode(
      'RemoveBuildingForPlayer(playerid, 1290, 100.5, -200.25, 12.0, 0.25);'
    );

    expect(res.objects).toHaveLength(0);
    expect(res.removedBuildings).toHaveLength(1);
    expect(res.removedBuildings[0]).toMatchObject({
      modelId: 1290,
      position: { x: 100.5, y: -200.25, z: 12 },
      radius: 0.25
    });
  });
});
