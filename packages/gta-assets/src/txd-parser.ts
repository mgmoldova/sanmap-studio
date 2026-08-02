import { GtaTextureDefinition, GtaTextureReference, TxdDictionaryData } from '@sanmap/shared';

const CHUNK_STRUCT = 0x01;
const CHUNK_TEXTURE_NATIVE = 0x15;
const CHUNK_TEXDICTIONARY = 0x16;

const RASTER_FORMAT_MASK = 0x0f00;
const RASTER_FORMAT_1555 = 0x0100;
const RASTER_FORMAT_565 = 0x0200;
const RASTER_FORMAT_4444 = 0x0300;
const RASTER_FORMAT_8888 = 0x0500;
const RASTER_FORMAT_888 = 0x0600;
const RASTER_PAL8 = 0x2000;
const RASTER_PAL4 = 0x4000;

function readChunkHeader(
  buffer: Uint8Array,
  offset: number
): { type: number; size: number; version: number; payloadOffset: number } | null {
  if (offset < 0 || offset + 12 > buffer.byteLength) return null;

  const view = new DataView(buffer.buffer, buffer.byteOffset + offset, 12);
  const size = view.getUint32(4, true);
  const payloadOffset = offset + 12;
  if (payloadOffset + size > buffer.byteLength) return null;

  return {
    type: view.getUint32(0, true),
    size,
    version: view.getUint32(8, true),
    payloadOffset
  };
}

function readAscii(buffer: Uint8Array, offset: number, length: number): string {
  const raw = new TextDecoder('ascii').decode(buffer.subarray(offset, offset + length));
  return raw.split('\0', 1)[0].trim();
}

function fourCC(value: number): string {
  return String.fromCharCode(
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff
  ).toUpperCase();
}

function decodeRGB565(color: number): [number, number, number] {
  const red = (color >> 11) & 0x1f;
  const green = (color >> 5) & 0x3f;
  const blue = color & 0x1f;
  return [
    Math.round((red * 255) / 31),
    Math.round((green * 255) / 63),
    Math.round((blue * 255) / 31)
  ];
}

export function parseTxdBuffer(buffer: Uint8Array, txdName = 'archive.txd'): TxdDictionaryData {
  const rootHeader = readChunkHeader(buffer, 0);
  if (!rootHeader || rootHeader.type !== CHUNK_TEXDICTIONARY) {
    throw new Error(
      'Invalid TXD file: root chunk is not a RenderWare TextureDictionary (0x16) in "' +
        txdName +
        '"'
    );
  }

  const textures: GtaTextureDefinition[] = [];
  let currentOffset = rootHeader.payloadOffset;
  const rootEnd = rootHeader.payloadOffset + rootHeader.size;
  const structHeader = readChunkHeader(buffer, currentOffset);

  if (structHeader?.type === CHUNK_STRUCT) {
    currentOffset = structHeader.payloadOffset + structHeader.size;
  }

  while (currentOffset < rootEnd) {
    const chunk = readChunkHeader(buffer, currentOffset);
    if (!chunk) break;

    if (chunk.type === CHUNK_TEXTURE_NATIVE) {
      const texture = parseTextureNative(buffer, chunk.payloadOffset, txdName);
      if (texture) textures.push(texture);
    }

    currentOffset = chunk.payloadOffset + chunk.size;
  }

  return { textures, totalTextures: textures.length };
}

export function parseTxdTextureReferences(
  buffer: Uint8Array,
  txdName = 'archive'
): GtaTextureReference[] {
  const rootHeader = readChunkHeader(buffer, 0);
  if (!rootHeader || rootHeader.type !== CHUNK_TEXDICTIONARY) {
    throw new Error(
      'Invalid TXD file: root chunk is not a RenderWare TextureDictionary (0x16) in "' +
        txdName +
        '"'
    );
  }

  const textures: GtaTextureReference[] = [];
  let currentOffset = rootHeader.payloadOffset;
  const rootEnd = rootHeader.payloadOffset + rootHeader.size;
  const structHeader = readChunkHeader(buffer, currentOffset);

  if (structHeader?.type === CHUNK_STRUCT) {
    currentOffset = structHeader.payloadOffset + structHeader.size;
  }

  while (currentOffset < rootEnd) {
    const chunk = readChunkHeader(buffer, currentOffset);
    if (!chunk) break;

    if (chunk.type === CHUNK_TEXTURE_NATIVE) {
      const texture = parseTextureNativeReference(buffer, chunk.payloadOffset, txdName);
      if (texture) textures.push(texture);
    }

    currentOffset = chunk.payloadOffset + chunk.size;
  }

  return textures;
}

function parseTextureNativeReference(
  buffer: Uint8Array,
  offset: number,
  txdName: string
): GtaTextureReference | null {
  const structHeader = readChunkHeader(buffer, offset);
  if (!structHeader || structHeader.type !== CHUNK_STRUCT || structHeader.size < 92) return null;

  const view = new DataView(
    buffer.buffer,
    buffer.byteOffset + structHeader.payloadOffset,
    structHeader.size
  );
  const platformId = view.getUint32(0, true);
  if (platformId !== 8 && platformId !== 9) return null;

  const textureName = readAscii(buffer, structHeader.payloadOffset + 8, 32);
  if (!textureName) return null;

  const rasterFormat = view.getUint32(72, true);
  const platformFormat = view.getUint32(76, true);
  const width = view.getUint16(80, true);
  const height = view.getUint16(82, true);
  const depth = view.getUint8(84);
  const mipmapCount = view.getUint8(85);
  const platformFlags = view.getUint8(87);
  if (width === 0 || height === 0 || mipmapCount === 0) return null;

  const dxtName = platformId === 9 ? fourCC(platformFormat) : '';
  const d3d8Compression = platformId === 8 ? platformFlags : 0;
  let hasAlpha = platformId === 8 ? platformFormat !== 0 : (platformFlags & 0x01) !== 0;
  let format: GtaTextureDefinition['format'] = 'UNKNOWN';

  if (dxtName === 'DXT1' || d3d8Compression === 1) {
    format = 'DXT1';
  } else if (dxtName === 'DXT3' || d3d8Compression === 3) {
    format = 'DXT3';
    hasAlpha = true;
  } else if (dxtName === 'DXT5' || d3d8Compression === 5) {
    format = 'DXT5';
    hasAlpha = true;
  } else if ((rasterFormat & RASTER_PAL8) !== 0) {
    format = 'PAL8';
  } else if ((rasterFormat & RASTER_PAL4) !== 0) {
    format = 'PAL4';
  } else {
    const rasterType = rasterFormat & RASTER_FORMAT_MASK;
    if (rasterType === RASTER_FORMAT_1555) {
      format = 'RGBA1555';
      hasAlpha = true;
    } else if (rasterType === RASTER_FORMAT_565) {
      format = 'RGB565';
    } else if (rasterType === RASTER_FORMAT_4444) {
      format = 'RGBA4444';
      hasAlpha = true;
    } else if (rasterType === RASTER_FORMAT_888) {
      format = 'RGB24';
    } else if (rasterType === RASTER_FORMAT_8888 || depth === 32) {
      format = 'RGBA32';
      hasAlpha = true;
    } else {
      format = depth === 24 ? 'RGB24' : 'UNKNOWN';
    }
  }

  return { txdName, textureName, width, height, hasAlpha, format };
}

function parseTextureNative(
  buffer: Uint8Array,
  offset: number,
  txdName: string
): GtaTextureDefinition | null {
  const structHeader = readChunkHeader(buffer, offset);
  if (!structHeader || structHeader.type !== CHUNK_STRUCT || structHeader.size < 92) return null;

  const view = new DataView(
    buffer.buffer,
    buffer.byteOffset + structHeader.payloadOffset,
    structHeader.size
  );

  const platformId = view.getUint32(0, true);
  if (platformId !== 8 && platformId !== 9) return null;

  const textureName = readAscii(buffer, structHeader.payloadOffset + 8, 32);
  const maskName = readAscii(buffer, structHeader.payloadOffset + 40, 32);
  if (!textureName) return null;

  const rasterFormat = view.getUint32(72, true);
  const platformFormat = view.getUint32(76, true);
  const width = view.getUint16(80, true);
  const height = view.getUint16(82, true);
  const depth = view.getUint8(84);
  const mipmapCount = view.getUint8(85);
  const platformFlags = view.getUint8(87);

  if (width === 0 || height === 0 || mipmapCount === 0) return null;

  const dxtName = platformId === 9 ? fourCC(platformFormat) : '';
  const d3d8Compression = platformId === 8 ? platformFlags : 0;
  let hasAlpha = platformId === 8 ? platformFormat !== 0 : (platformFlags & 0x01) !== 0;
  let format: GtaTextureDefinition['format'] = 'UNKNOWN';

  if (dxtName === 'DXT1' || d3d8Compression === 1) {
    format = 'DXT1';
  } else if (dxtName === 'DXT3' || d3d8Compression === 3) {
    format = 'DXT3';
    hasAlpha = true;
  } else if (dxtName === 'DXT5' || d3d8Compression === 5) {
    format = 'DXT5';
    hasAlpha = true;
  } else if ((rasterFormat & RASTER_PAL8) !== 0) {
    format = 'PAL8';
  } else if ((rasterFormat & RASTER_PAL4) !== 0) {
    format = 'PAL4';
  } else {
    switch (rasterFormat & RASTER_FORMAT_MASK) {
      case RASTER_FORMAT_1555:
        format = 'RGBA1555';
        hasAlpha = true;
        break;
      case RASTER_FORMAT_565:
        format = 'RGB565';
        break;
      case RASTER_FORMAT_4444:
        format = 'RGBA4444';
        hasAlpha = true;
        break;
      case RASTER_FORMAT_888:
        format = 'RGB24';
        break;
      case RASTER_FORMAT_8888:
        format = 'RGBA32';
        hasAlpha = true;
        break;
      default:
        format = depth === 32 ? 'RGBA32' : depth === 24 ? 'RGB24' : 'UNKNOWN';
        break;
    }
  }

  let dataOffset = structHeader.payloadOffset + 88;
  let palette: Uint8Array | null = null;

  if (format === 'PAL8' || format === 'PAL4') {
    const paletteEntries = format === 'PAL8' ? 256 : 32;
    const paletteSize = paletteEntries * 4;
    if (dataOffset + paletteSize > structHeader.payloadOffset + structHeader.size) return null;
    palette = buffer.subarray(dataOffset, dataOffset + paletteSize);
    dataOffset += paletteSize;
  }

  if (dataOffset + 4 > structHeader.payloadOffset + structHeader.size) return null;
  const dataSize = new DataView(buffer.buffer, buffer.byteOffset + dataOffset, 4).getUint32(
    0,
    true
  );
  const pixelOffset = dataOffset + 4;
  const pixelEnd = pixelOffset + dataSize;

  if (dataSize === 0 || pixelEnd > structHeader.payloadOffset + structHeader.size) return null;

  const rgbaPixels = decodeTexturePixels(
    buffer.subarray(pixelOffset, pixelEnd),
    width,
    height,
    format,
    palette
  );

  return {
    textureName,
    maskName: maskName || undefined,
    width,
    height,
    depth,
    format,
    hasAlpha,
    rgbaPixels,
    txdName
  };
}

function decodeTexturePixels(
  data: Uint8Array,
  width: number,
  height: number,
  format: GtaTextureDefinition['format'],
  palette: Uint8Array | null
): Uint8ClampedArray {
  const output = new Uint8ClampedArray(width * height * 4);

  if (format === 'DXT1') {
    decodeDXT1(data, width, height, output);
    return output;
  }
  if (format === 'DXT3') {
    decodeDXT3(data, width, height, output);
    return output;
  }
  if (format === 'DXT5') {
    decodeDXT5(data, width, height, output);
    return output;
  }

  const pixelCount = width * height;
  for (let pixelIndex = 0; pixelIndex < pixelCount; pixelIndex++) {
    const outputOffset = pixelIndex * 4;

    if ((format === 'PAL8' || format === 'PAL4') && palette) {
      const paletteIndex =
        format === 'PAL8'
          ? data[pixelIndex]
          : (data[Math.floor(pixelIndex / 2)] >> ((pixelIndex % 2) * 4)) & 0x0f;
      const paletteOffset = paletteIndex * 4;
      output[outputOffset] = palette[paletteOffset + 2];
      output[outputOffset + 1] = palette[paletteOffset + 1];
      output[outputOffset + 2] = palette[paletteOffset];
      output[outputOffset + 3] = palette[paletteOffset + 3];
      continue;
    }

    if (format === 'RGB24') {
      const bytesPerPixel = data.length >= pixelCount * 4 ? 4 : 3;
      const inputOffset = pixelIndex * bytesPerPixel;
      output[outputOffset] = data[inputOffset + 2];
      output[outputOffset + 1] = data[inputOffset + 1];
      output[outputOffset + 2] = data[inputOffset];
      output[outputOffset + 3] = 255;
      continue;
    }

    if (format === 'RGBA32') {
      const inputOffset = pixelIndex * 4;
      output[outputOffset] = data[inputOffset + 2];
      output[outputOffset + 1] = data[inputOffset + 1];
      output[outputOffset + 2] = data[inputOffset];
      output[outputOffset + 3] = data[inputOffset + 3];
      continue;
    }

    if (format === 'RGB565' || format === 'RGBA1555' || format === 'RGBA4444') {
      const inputOffset = pixelIndex * 2;
      const value = data[inputOffset] | (data[inputOffset + 1] << 8);

      if (format === 'RGB565') {
        const [red, green, blue] = decodeRGB565(value);
        output.set([red, green, blue, 255], outputOffset);
      } else if (format === 'RGBA1555') {
        output[outputOffset] = Math.round((((value >> 10) & 0x1f) * 255) / 31);
        output[outputOffset + 1] = Math.round((((value >> 5) & 0x1f) * 255) / 31);
        output[outputOffset + 2] = Math.round(((value & 0x1f) * 255) / 31);
        output[outputOffset + 3] = (value & 0x8000) !== 0 ? 255 : 0;
      } else {
        output[outputOffset] = ((value >> 8) & 0x0f) * 17;
        output[outputOffset + 1] = ((value >> 4) & 0x0f) * 17;
        output[outputOffset + 2] = (value & 0x0f) * 17;
        output[outputOffset + 3] = ((value >> 12) & 0x0f) * 17;
      }
    }
  }

  return output;
}

function decodeDXT1(data: Uint8Array, width: number, height: number, out: Uint8ClampedArray): void {
  const blocksX = Math.ceil(width / 4);
  const blocksY = Math.ceil(height / 4);
  let offset = 0;

  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      if (offset + 8 > data.length) break;

      const c0 = data[offset] | (data[offset + 1] << 8);
      const c1 = data[offset + 2] | (data[offset + 3] << 8);
      const lookup =
        data[offset + 4] |
        (data[offset + 5] << 8) |
        (data[offset + 6] << 16) |
        (data[offset + 7] << 24);

      const [r0, g0, b0] = decodeRGB565(c0);
      const [r1, g1, b1] = decodeRGB565(c1);

      const colors: [number, number, number, number][] = [
        [r0, g0, b0, 255],
        [r1, g1, b1, 255],
        c0 > c1
          ? [
              Math.floor((2 * r0 + r1) / 3),
              Math.floor((2 * g0 + g1) / 3),
              Math.floor((2 * b0 + b1) / 3),
              255
            ]
          : [Math.floor((r0 + r1) / 2), Math.floor((g0 + g1) / 2), Math.floor((b0 + b1) / 2), 255],
        c0 > c1
          ? [
              Math.floor((r0 + 2 * r1) / 3),
              Math.floor((g0 + 2 * g1) / 3),
              Math.floor((b0 + 2 * b1) / 3),
              255
            ]
          : [0, 0, 0, 0]
      ];

      for (let py = 0; py < 4; py++) {
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          const y = by * 4 + py;

          if (x < width && y < height) {
            const shift = (py * 4 + px) * 2;
            const code = (lookup >> shift) & 0x03;
            const col = colors[code];

            const pixelIdx = (y * width + x) * 4;
            out[pixelIdx] = col[0];
            out[pixelIdx + 1] = col[1];
            out[pixelIdx + 2] = col[2];
            out[pixelIdx + 3] = col[3];
          }
        }
      }

      offset += 8;
    }
  }
}

function decodeDXT3(data: Uint8Array, width: number, height: number, out: Uint8ClampedArray): void {
  const blocksX = Math.ceil(width / 4);
  const blocksY = Math.ceil(height / 4);
  let offset = 0;

  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      if (offset + 16 > data.length) break;

      // First 8 bytes are 4-bit alphas
      const alphaOffset = offset;
      const colorOffset = offset + 8;

      const c0 = data[colorOffset] | (data[colorOffset + 1] << 8);
      const c1 = data[colorOffset + 2] | (data[colorOffset + 3] << 8);
      const lookup =
        data[colorOffset + 4] |
        (data[colorOffset + 5] << 8) |
        (data[colorOffset + 6] << 16) |
        (data[colorOffset + 7] << 24);

      const [r0, g0, b0] = decodeRGB565(c0);
      const [r1, g1, b1] = decodeRGB565(c1);

      const colors: [number, number, number][] = [
        [r0, g0, b0],
        [r1, g1, b1],
        [
          Math.floor((2 * r0 + r1) / 3),
          Math.floor((2 * g0 + g1) / 3),
          Math.floor((2 * b0 + b1) / 3)
        ],
        [
          Math.floor((r0 + 2 * r1) / 3),
          Math.floor((g0 + 2 * g1) / 3),
          Math.floor((b0 + 2 * b1) / 3)
        ]
      ];

      for (let py = 0; py < 4; py++) {
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          const y = by * 4 + py;

          if (x < width && y < height) {
            const pixelPos = py * 4 + px;
            const alphaByte = data[alphaOffset + Math.floor(pixelPos / 2)];
            const alpha4 = pixelPos % 2 === 0 ? alphaByte & 0x0f : (alphaByte >> 4) & 0x0f;
            const a = (alpha4 * 255) / 15;

            const shift = pixelPos * 2;
            const code = (lookup >> shift) & 0x03;
            const col = colors[code];

            const pixelIdx = (y * width + x) * 4;
            out[pixelIdx] = col[0];
            out[pixelIdx + 1] = col[1];
            out[pixelIdx + 2] = col[2];
            out[pixelIdx + 3] = a;
          }
        }
      }

      offset += 16;
    }
  }
}

function decodeDXT5(data: Uint8Array, width: number, height: number, out: Uint8ClampedArray): void {
  const blocksX = Math.ceil(width / 4);
  const blocksY = Math.ceil(height / 4);
  let offset = 0;

  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      if (offset + 16 > data.length) break;

      const a0 = data[offset];
      const a1 = data[offset + 1];

      const alphas = [
        a0,
        a1,
        a0 > a1 ? Math.floor((6 * a0 + 1 * a1) / 7) : Math.floor((4 * a0 + 1 * a1) / 5),
        a0 > a1 ? Math.floor((5 * a0 + 2 * a1) / 7) : Math.floor((3 * a0 + 2 * a1) / 5),
        a0 > a1 ? Math.floor((4 * a0 + 3 * a1) / 7) : Math.floor((2 * a0 + 3 * a1) / 5),
        a0 > a1 ? Math.floor((3 * a0 + 4 * a1) / 7) : Math.floor((1 * a0 + 4 * a1) / 5),
        a0 > a1 ? Math.floor((2 * a0 + 5 * a1) / 7) : 0,
        a0 > a1 ? Math.floor((1 * a0 + 6 * a1) / 7) : 255
      ];

      const alphaBits0 = data[offset + 2] | (data[offset + 3] << 8) | (data[offset + 4] << 16);
      const alphaBits1 = data[offset + 5] | (data[offset + 6] << 8) | (data[offset + 7] << 16);

      const colorOffset = offset + 8;
      const c0 = data[colorOffset] | (data[colorOffset + 1] << 8);
      const c1 = data[colorOffset + 2] | (data[colorOffset + 3] << 8);
      const lookup =
        data[colorOffset + 4] |
        (data[colorOffset + 5] << 8) |
        (data[colorOffset + 6] << 16) |
        (data[colorOffset + 7] << 24);

      const [r0, g0, b0] = decodeRGB565(c0);
      const [r1, g1, b1] = decodeRGB565(c1);

      const colors: [number, number, number][] = [
        [r0, g0, b0],
        [r1, g1, b1],
        [
          Math.floor((2 * r0 + r1) / 3),
          Math.floor((2 * g0 + g1) / 3),
          Math.floor((2 * b0 + b1) / 3)
        ],
        [
          Math.floor((r0 + 2 * r1) / 3),
          Math.floor((g0 + 2 * g1) / 3),
          Math.floor((b0 + 2 * b1) / 3)
        ]
      ];

      for (let py = 0; py < 4; py++) {
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          const y = by * 4 + py;

          if (x < width && y < height) {
            const pixelPos = py * 4 + px;
            let alphaCode = 0;
            if (pixelPos < 8) {
              alphaCode = (alphaBits0 >> (pixelPos * 3)) & 0x07;
            } else {
              alphaCode = (alphaBits1 >> ((pixelPos - 8) * 3)) & 0x07;
            }
            const a = alphas[alphaCode];

            const shift = pixelPos * 2;
            const code = (lookup >> shift) & 0x03;
            const col = colors[code];

            const pixelIdx = (y * width + x) * 4;
            out[pixelIdx] = col[0];
            out[pixelIdx + 1] = col[1];
            out[pixelIdx + 2] = col[2];
            out[pixelIdx + 3] = a;
          }
        }
      }

      offset += 16;
    }
  }
}
