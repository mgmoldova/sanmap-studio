import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ObjectMaterialText } from '@sanmap/shared';
import {
  getSampMaterialDimensions,
  getSampMaterialTextStartY,
  layoutSampMaterialTextLines,
  parseSampColorEmbeddedText,
  prepareMaterialForText,
  renderMaterialTextCanvas,
  restoreMaterialAfterText,
  SAMP_MATERIAL_SIZE_OPTIONS
} from './material-text-generator';

describe('SA-MP material text dimensions', () => {
  it('maps every OBJECT_MATERIAL_SIZE value to its native canvas dimensions', () => {
    for (const { value, width, height } of SAMP_MATERIAL_SIZE_OPTIONS) {
      expect(getSampMaterialDimensions(value)).toEqual({ width, height });
    }
  });

  it('falls back to the SA-MP default 256x128 size for invalid values', () => {
    expect(getSampMaterialDimensions(0)).toEqual({ width: 256, height: 128 });
    expect(getSampMaterialDimensions(160)).toEqual({ width: 256, height: 128 });
  });
});

describe('SA-MP material text vertical alignment', () => {
  it('centers a single line and the full multiline block', () => {
    expect(getSampMaterialTextStartY(128, 1, 33.6)).toBe(64);

    const firstLineY = getSampMaterialTextStartY(128, 2, 33.6);
    const secondLineY = firstLineY + 33.6;
    expect(firstLineY).toBeCloseTo(47.2);
    expect((firstLineY + secondLineY) / 2).toBe(64);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SA-MP material text color embedding', () => {
  it('parses {RRGGBB} tags without rendering the tag itself', () => {
    expect(parseSampColorEmbeddedText('Blast {0094C8}Academy', 0xffffffff)).toEqual([
      { text: 'Blast ', color: 0xffffffff },
      { text: 'Academy', color: 0xff0094c8 }
    ]);
  });

  it('preserves the base font alpha and renders invalid tags literally', () => {
    expect(
      parseSampColorEmbeddedText('{00ff00}Green {oops}literal', 0x800000ff)
    ).toEqual([
      { text: 'Green {oops}literal', color: 0x8000ff00 }
    ]);
  });

  it('wraps visible text without counting color tags and keeps run colors', () => {
    const lines = layoutSampMaterialTextLines(
      parseSampColorEmbeddedText('Blast {0094C8}Academy', 0xffffffff),
      10,
      (text) => text.length
    );

    expect(lines).toEqual([
      {
        runs: [{ text: 'Blast', color: 0xffffffff }],
        width: 5
      },
      {
        runs: [{ text: 'Academy', color: 0xff0094c8 }],
        width: 7
      }
    ]);
  });

  it('preserves spaces between differently colored runs when no wrap is needed', () => {
    const lines = layoutSampMaterialTextLines(
      parseSampColorEmbeddedText('Blast {0094C8}Academy', 0xffffffff),
      20,
      (text) => text.length
    );

    expect(lines).toEqual([
      {
        runs: [
          { text: 'Blast ', color: 0xffffffff },
          { text: 'Academy', color: 0xff0094c8 }
        ],
        width: 13
      }
    ]);
  });

  it('supports several color changes inside the same word', () => {
    expect(parseSampColorEmbeddedText('A{FF0000}B{00FF00}C', 0xff112233)).toEqual([
      { text: 'A', color: 0xff112233 },
      { text: 'B', color: 0xffff0000 },
      { text: 'C', color: 0xff00ff00 }
    ]);
  });

  it('draws each visible run with its resolved color on the material canvas', () => {
    const drawCalls: Array<{ text: string; fillStyle: string; x: number; y: number }> = [];
    const context = {
      fillStyle: '',
      font: '',
      textAlign: 'left',
      textBaseline: 'top',
      fillRect: vi.fn(),
      fillText(text: string, x: number, y: number) {
        drawCalls.push({ text, fillStyle: this.fillStyle, x, y });
      },
      measureText(text: string) {
        return { width: text.length };
      }
    };
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => context
    };
    vi.stubGlobal('document', {
      createElement: () => canvas
    });

    const matText: ObjectMaterialText = {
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

    renderMaterialTextCanvas(matText);

    expect(drawCalls).toEqual([
      {
        text: 'Blast ',
        fillStyle: 'rgba(255, 255, 255, 1)',
        x: 121.5,
        y: 64
      },
      {
        text: 'Academy',
        fillStyle: 'rgba(0, 148, 200, 1)',
        x: 127.5,
        y: 64
      }
    ]);
    expect(context.textBaseline).toBe('middle');
    expect(drawCalls.some((call) => call.text.includes('{0094C8}'))).toBe(false);
  });
});

describe('viewport material text state', () => {
  const matText: ObjectMaterialText = {
    slot: 0,
    text: 'SanMap Studio',
    materialSize: 90,
    fontFace: 'Arial',
    fontSize: 24,
    bold: true,
    fontColor: 0xffffffff,
    backgroundColor: 0x00000000,
    alignment: 1
  };

  it('shows text with its own colors and cancels a pending texture override', () => {
    const material = new THREE.MeshStandardMaterial({
      color: 0x102030,
      opacity: 0.25,
      transparent: true,
      alphaTest: 0.5,
      vertexColors: true
    });
    material.userData.overrideTextureSignature = 'library:texture';

    prepareMaterialForText(material, matText);

    expect(material.color.getHex()).toBe(0xffffff);
    expect(material.opacity).toBe(1);
    expect(material.transparent).toBe(true);
    expect(material.alphaTest).toBe(0);
    expect(material.vertexColors).toBe(false);
    expect(material.userData.overrideTextureSignature).toBeUndefined();
  });

  it('restores the previous DFF material state when text is removed', () => {
    const material = new THREE.MeshStandardMaterial({
      color: 0x102030,
      opacity: 0.25,
      transparent: true,
      alphaTest: 0.5,
      vertexColors: true
    });

    prepareMaterialForText(material, matText);
    restoreMaterialAfterText(material);

    expect(material.color.getHex()).toBe(0x102030);
    expect(material.opacity).toBe(0.25);
    expect(material.transparent).toBe(true);
    expect(material.alphaTest).toBe(0.5);
    expect(material.vertexColors).toBe(true);
  });
});
