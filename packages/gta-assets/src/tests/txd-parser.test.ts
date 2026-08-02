import { describe, it, expect } from 'vitest';
import { parseTxdBuffer, parseTxdTextureReferences } from '../txd-parser';

/**
 * Constructs a synthetic binary RenderWare TXD buffer in memory for unit testing TXD parsing and pixel decoding.
 */
function createSyntheticTxdBuffer(width = 4, height = 4): Uint8Array {
  const pixelCount = width * height;
  const rawPixelBytes = pixelCount * 4; // RGBA32
  const structPayloadSize = 88 + 4 + rawPixelBytes;
  const texNativeStructBytes = 12 + structPayloadSize;
  const texNativeChunkBytes = 12 + texNativeStructBytes;
  const txdStructBytes = 12 + 4;
  const txdChunkBytes = 12 + txdStructBytes + texNativeChunkBytes;

  const buf = new Uint8Array(txdChunkBytes);
  const view = new DataView(buf.buffer);

  let p = 0;

  const writeHeader = (type: number, size: number) => {
    view.setUint32(p, type, true);
    view.setUint32(p + 4, size, true);
    view.setUint32(p + 8, 0x1803ffff, true); // RW 3.6
    p += 12;
  };

  // 1. Root TextureDictionary Chunk (0x16)
  writeHeader(0x16, txdStructBytes + texNativeChunkBytes);

  // 2. Struct Chunk (0x00)
  writeHeader(0x01, 4);
  view.setUint16(p, 1, true); // 1 texture
  view.setUint16(p + 2, 9, true); // D3D9 device
  p += 4;

  // 3. TextureNative Chunk (0x15)
  writeHeader(0x15, texNativeStructBytes);

  // TextureNative Struct (0x00)
  writeHeader(0x01, structPayloadSize);

  // Platform ID (9 = D3D9)
  view.setUint32(p, 9, true);
  view.setUint32(p + 4, 0x1102, true); // filter flags
  p += 8;

  // Texture Name (32 bytes ASCII)
  const nameBuf = Buffer.alloc(32);
  nameBuf.write('test_brick', 0, 'ascii');
  nameBuf.copy(buf, p);
  p += 32;

  // Mask Name (32 bytes ASCII)
  p += 32;

  // Raster Format (offset 72)
  view.setUint32(p, 0x00000500, true); // RGBA8888 raster format
  view.setUint32(p + 4, 21, true); // D3DFMT_A8R8G8B8
  view.setUint16(p + 8, width, true);
  view.setUint16(p + 10, height, true);
  buf[p + 12] = 32; // depth
  buf[p + 13] = 1; // numMipmaps
  buf[p + 14] = 4; // raster type
  buf[p + 15] = 1; // has alpha
  p += 16;

  // Mipmap 0 Size
  view.setUint32(p, rawPixelBytes, true);
  p += 4;

  // Pixel Bytes (BGRA32 on D3D)
  for (let i = 0; i < pixelCount; i++) {
    buf[p] = 0; // B
    buf[p + 1] = 128; // G
    buf[p + 2] = 255; // R
    buf[p + 3] = 255; // A
    p += 4;
  }

  return buf;
}

describe('RenderWare TXD Parser & DXT Decompressor', () => {
  it('should parse synthetic TXD buffer and extract texture metadata and RGBA pixels', () => {
    const txdBuf = createSyntheticTxdBuffer(4, 4);
    const result = parseTxdBuffer(txdBuf, 'test_dictionary.txd');

    expect(result.totalTextures).toBe(1);
    expect(result.textures.length).toBe(1);

    const tex = result.textures[0];
    expect(tex.textureName).toBe('test_brick');
    expect(tex.width).toBe(4);
    expect(tex.height).toBe(4);
    expect(tex.depth).toBe(32);
    expect(tex.rgbaPixels.length).toBe(64); // 4 * 4 * 4
    expect(Array.from(tex.rgbaPixels.slice(0, 4))).toEqual([255, 128, 0, 255]);
  });

  it('extracts searchable texture metadata without decoding pixel data', () => {
    const txdBuf = createSyntheticTxdBuffer(8, 4);

    expect(parseTxdTextureReferences(txdBuf, 'test_dictionary')).toEqual([
      {
        txdName: 'test_dictionary',
        textureName: 'test_brick',
        width: 8,
        height: 4,
        hasAlpha: true,
        format: 'RGBA32'
      }
    ]);
  });

  it('should reject non-TXD binary buffer gracefully', () => {
    const invalidBuf = new Uint8Array([
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
    ]);
    expect(() => parseTxdBuffer(invalidBuf, 'bad.txd')).toThrow('Invalid TXD file');
  });
});
