import { describe, it, expect } from 'vitest';
import { createMapObjectData, ObjectMaterialText } from '@sanmap/shared';
import { generatePawnCode, parsePawnCode } from '@sanmap/samp-map';

describe('SA-MP Material Text Engine (SetDynamicObjectMaterialText)', () => {
  it('should generate Pawn code for SetDynamicObjectMaterialText with proper escaping', () => {
    const obj = createMapObjectData('gta_model', 19450);
    obj.uuid = 'uuid-text-01';
    obj.name = 'Signboard';

    const matText: ObjectMaterialText = {
      slot: 0,
      text: 'Welcome to "SanMap Studio"!\nLine 2',
      materialSize: 40,
      fontFace: 'Arial',
      fontSize: 32,
      bold: true,
      fontColor: 0xffffffff,
      backgroundColor: 0xff000000,
      alignment: 1
    };

    obj.materialTexts[0] = matText;

    const res = generatePawnCode([obj], { mode: 'streamer', lineEnding: 'LF' });

    expect(res.code).toContain('SetDynamicObjectMaterialText(');
    expect(res.code).toContain('"Welcome to \\"SanMap Studio\\"!\\nLine 2"');
    expect(res.code).toContain('40');
    expect(res.code).toContain('"Arial"');
    expect(res.code).toContain('32');
    expect(res.code).toContain('1'); // bold = true
    expect(res.code).toContain('0xFFFFFFFF');
    expect(res.code).toContain('0xFF000000');
  });

  it('should parse SetDynamicObjectMaterialText from Pawn code into MapObjectData', () => {
    const pawnCode = `
      new signObj = CreateDynamicObject(19450, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
      SetDynamicObjectMaterialText(signObj, 0, "Hello World!", 30, "Impact", 24, 1, 0xFFFF0000, 0xFF000000, 1);
    `;

    const res = parsePawnCode(pawnCode);

    expect(res.importedObjectCount).toBe(1);
    const obj = res.objects[0];
    expect(obj.materialTexts[0]).toBeDefined();

    const matText = obj.materialTexts[0];
    expect(matText.text).toBe('Hello World!');
    expect(matText.materialSize).toBe(30);
    expect(matText.fontFace).toBe('Impact');
    expect(matText.fontSize).toBe(24);
    expect(matText.bold).toBe(true);
    expect(matText.fontColor).toBe(0xffff0000);
    expect(matText.backgroundColor).toBe(0xff000000);
    expect(matText.alignment).toBe(1);
  });

  it('preserves open.mp inline color tags through Pawn export and import', () => {
    const object = createMapObjectData('gta_model', 19353);
    object.uuid = 'color-embedded-sign';
    object.materialTexts[0] = {
      slot: 0,
      text: 'Blast {0094C8}Academy',
      materialSize: 90,
      fontFace: 'Arial',
      fontSize: 28,
      bold: true,
      fontColor: 0xffffffff,
      backgroundColor: 0xff000000,
      alignment: 1
    };

    const exported = generatePawnCode([object], {
      mode: 'streamer',
      variableMode: 'array',
      lineEnding: 'LF'
    });

    expect(exported.code).toContain('"Blast {0094C8}Academy"');

    const imported = parsePawnCode(exported.code);
    expect(imported.objects[0].materialTexts[0].text).toBe('Blast {0094C8}Academy');
  });
});
