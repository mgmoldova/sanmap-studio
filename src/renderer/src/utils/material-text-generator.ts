import * as THREE from 'three';
import { argbToRgba, ObjectMaterialText, rgbaToArgb } from '@sanmap/shared';

export interface MaterialDimensions {
  width: number;
  height: number;
}

interface MaterialTextBaseState {
  color: number;
  opacity: number;
  transparent: boolean;
  alphaTest: number;
  vertexColors: boolean;
}

export interface SampMaterialSizeOption extends MaterialDimensions {
  value: number;
}

export const SAMP_MATERIAL_SIZE_OPTIONS: readonly SampMaterialSizeOption[] = [
  { value: 10, width: 32, height: 32 },
  { value: 20, width: 64, height: 32 },
  { value: 30, width: 64, height: 64 },
  { value: 40, width: 128, height: 32 },
  { value: 50, width: 128, height: 64 },
  { value: 60, width: 128, height: 128 },
  { value: 70, width: 256, height: 32 },
  { value: 80, width: 256, height: 64 },
  { value: 90, width: 256, height: 128 },
  { value: 100, width: 256, height: 256 },
  { value: 110, width: 512, height: 64 },
  { value: 120, width: 512, height: 128 },
  { value: 130, width: 512, height: 256 },
  { value: 140, width: 512, height: 512 }
];

/**
 * Maps SA-MP materialSize integer constants (10..140) to Canvas pixel dimensions (width x height).
 */
export function getSampMaterialDimensions(materialSize: number): MaterialDimensions {
  const option = SAMP_MATERIAL_SIZE_OPTIONS.find((candidate) => candidate.value === materialSize);
  return option
    ? { width: option.width, height: option.height }
    : { width: 256, height: 128 };
}

export function prepareMaterialForText(
  material: THREE.MeshStandardMaterial,
  matText: ObjectMaterialText
): void {
  const textBaseState = material.userData
    .materialTextBaseState as MaterialTextBaseState | undefined;

  if (!textBaseState) {
    material.userData.materialTextBaseState = {
      color: material.color.getHex(),
      opacity: material.opacity,
      transparent: material.transparent,
      alphaTest: material.alphaTest,
      vertexColors: material.vertexColors
    } satisfies MaterialTextBaseState;
  }

  // Material text wins over texture overrides, including an override still loading async.
  delete material.userData.overrideTextureSignature;
  material.color.setHex(0xffffff);
  material.opacity = 1;
  material.transparent = argbToRgba(matText.backgroundColor).a < 255;
  material.alphaTest = 0;
  material.vertexColors = false;
  material.needsUpdate = true;
}

export function restoreMaterialAfterText(material: THREE.MeshStandardMaterial): void {
  const textBaseState = material.userData
    .materialTextBaseState as MaterialTextBaseState | undefined;
  if (!textBaseState) return;

  material.color.setHex(textBaseState.color);
  material.opacity = textBaseState.opacity;
  material.transparent = textBaseState.transparent;
  material.alphaTest = textBaseState.alphaTest;
  material.vertexColors = textBaseState.vertexColors;
  delete material.userData.materialTextBaseState;
  material.needsUpdate = true;
}

export interface SampMaterialTextRun {
  text: string;
  color: number;
}

export interface SampMaterialTextLine {
  runs: SampMaterialTextRun[];
  width: number;
}

/**
 * Returns the vertical center of the first line. Subsequent line centers are
 * spaced by lineHeight, keeping the whole text block centered on the material.
 */
export function getSampMaterialTextStartY(
  canvasHeight: number,
  lineCount: number,
  lineHeight: number
): number {
  const lineGaps = Math.max(lineCount - 1, 0);
  return canvasHeight / 2 - (lineGaps * lineHeight) / 2;
}

interface StyledCharacter {
  value: string;
  color: number;
}

const SAMP_EMBEDDED_COLOR_PATTERN = /\{([0-9a-f]{6})\}/gi;

/**
 * Parses SA-MP/open.mp inline color tags. A tag changes the RGB color of all
 * following text while preserving the alpha channel from fontColor.
 */
export function parseSampColorEmbeddedText(
  text: string,
  fontColor: number
): SampMaterialTextRun[] {
  const baseColor = argbToRgba(fontColor);
  let activeColor = fontColor >>> 0;
  let sourceOffset = 0;
  const runs: SampMaterialTextRun[] = [];

  const appendRun = (value: string) => {
    if (!value) return;
    const previous = runs[runs.length - 1];
    if (previous?.color === activeColor) {
      previous.text += value;
    } else {
      runs.push({ text: value, color: activeColor });
    }
  };

  for (const match of text.matchAll(SAMP_EMBEDDED_COLOR_PATTERN)) {
    const matchOffset = match.index ?? 0;
    appendRun(text.slice(sourceOffset, matchOffset));

    const rgb = match[1];
    activeColor = rgbaToArgb(
      parseInt(rgb.slice(0, 2), 16),
      parseInt(rgb.slice(2, 4), 16),
      parseInt(rgb.slice(4, 6), 16),
      baseColor.a
    );
    sourceOffset = matchOffset + match[0].length;
  }

  appendRun(text.slice(sourceOffset));
  return runs;
}

function groupStyledCharacters(characters: StyledCharacter[]): SampMaterialTextRun[] {
  const runs: SampMaterialTextRun[] = [];

  for (const character of characters) {
    const previous = runs[runs.length - 1];
    if (previous?.color === character.color) {
      previous.text += character.value;
    } else {
      runs.push({ text: character.value, color: character.color });
    }
  }

  return runs;
}

/**
 * Wraps parsed color runs without counting color tags as visible text.
 */
export function layoutSampMaterialTextLines(
  runs: SampMaterialTextRun[],
  maxWidth: number,
  measureText: (text: string) => number
): SampMaterialTextLine[] {
  const paragraphs: StyledCharacter[][] = [[]];

  for (const run of runs) {
    for (const value of Array.from(run.text)) {
      if (value === '\n') {
        paragraphs.push([]);
      } else if (value !== '\r') {
        paragraphs[paragraphs.length - 1].push({ value, color: run.color });
      }
    }
  }

  const createLine = (characters: StyledCharacter[]): SampMaterialTextLine => {
    const text = characters.map((character) => character.value).join('');
    return {
      runs: groupStyledCharacters(characters),
      width: measureText(text)
    };
  };

  return paragraphs.flatMap((paragraph) => {
    const lines: SampMaterialTextLine[] = [];
    let current: StyledCharacter[] = [];
    let pendingWhitespace: StyledCharacter[] = [];
    let offset = 0;

    const pushCurrentLine = () => {
      lines.push(createLine(current));
      current = [];
    };

    while (offset < paragraph.length) {
      if (/\s/.test(paragraph[offset].value)) {
        pendingWhitespace.push(paragraph[offset]);
        offset++;
        continue;
      }

      const word: StyledCharacter[] = [];
      while (offset < paragraph.length && !/\s/.test(paragraph[offset].value)) {
        word.push(paragraph[offset]);
        offset++;
      }

      const candidate = current.length > 0 ? [...current, ...pendingWhitespace, ...word] : word;
      const candidateWidth = measureText(candidate.map((character) => character.value).join(''));

      if (current.length > 0 && candidateWidth > maxWidth) {
        pushCurrentLine();
      } else if (current.length > 0) {
        current.push(...pendingWhitespace);
      }

      pendingWhitespace = [];

      for (const character of word) {
        const next = [...current, character];
        const nextWidth = measureText(next.map((item) => item.value).join(''));
        if (current.length > 0 && nextWidth > maxWidth) {
          pushCurrentLine();
        }
        current.push(character);
      }
    }

    if (current.length > 0 || lines.length === 0) {
      pushCurrentLine();
    }

    return lines;
  });
}

function argbToCanvasStyle(argb: number): string {
  const { r, g, b, a } = argbToRgba(argb);
  return `rgba(${r}, ${g}, ${b}, ${a / 255})`;
}

/**
 * Renders an ObjectMaterialText configuration onto an HTML Canvas element.
 */
export function renderMaterialTextCanvas(matText: ObjectMaterialText): HTMLCanvasElement {
  const { width, height } = getSampMaterialDimensions(matText.materialSize);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // 1. Draw Background
  ctx.fillStyle = argbToCanvasStyle(matText.backgroundColor);
  ctx.fillRect(0, 0, width, height);

  // 2. Draw Text
  const fontWeight = matText.bold ? 'bold' : 'normal';
  const fontSizePx = Math.max(8, matText.fontSize || 24);
  const fontFace = matText.fontFace || 'Arial';
  ctx.font = `${fontWeight} ${fontSizePx}px "${fontFace}", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // 3. SA-MP color embedding, word wrapping, and multiline rendering
  const parsedRuns = parseSampColorEmbeddedText(matText.text || '', matText.fontColor);
  const lines = layoutSampMaterialTextLines(
    parsedRuns,
    Math.max(width - 20, 1),
    (text) => ctx.measureText(text).width
  );
  const lineHeight = fontSizePx * 1.2;
  let currentY = getSampMaterialTextStartY(height, lines.length, lineHeight);

  for (const line of lines) {
    let currentX = 10;
    if (matText.alignment === 1) {
      currentX = (width - line.width) / 2;
    } else if (matText.alignment === 2) {
      currentX = width - 10 - line.width;
    }

    for (const run of line.runs) {
      ctx.fillStyle = argbToCanvasStyle(run.color);
      ctx.fillText(run.text, currentX, currentY);
      currentX += ctx.measureText(run.text).width;
    }
    currentY += lineHeight;
  }

  return canvas;
}

/**
 * Creates a Three.js CanvasTexture for dynamic rendering in 3D Viewport.
 */
export function createMaterialCanvasTexture(matText: ObjectMaterialText): THREE.CanvasTexture {
  const canvas = renderMaterialTextCanvas(matText);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.flipY = true;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
