import { describe, it, expect } from 'vitest';
import { parseDffBuffer } from '../dff-parser';

/**
 * Constructs a synthetic binary RenderWare DFF buffer in memory for testing low-level DFF parser structure.
 */
function createSyntheticDffBuffer(): Uint8Array {
  // We will construct:
  // Clump (0x10) -> GeometryList (0x1A) -> Geometry (0x0F) -> Struct (0x00)

  const numVertices = 3;
  const numTriangles = 1;

  // Geometry Struct Data layout
  // 16-byte GeoStreamData header (format, triangles, vertices, morph targets)
  // Prelit colors: 3 * 4 = 12 bytes
  // UVs: 3 * 8 = 24 bytes
  // Triangles: 1 * 8 = 8 bytes (v2, v1, matIdx, v3)
  // Morph target: sphere (16) + hasVertices/hasNormals (8)
  // Vertices: 3 * 12 = 36 bytes
  // Normals: 3 * 12 = 36 bytes
  const structPayloadBytes = 16 + 12 + 24 + 8 + 24 + 36 + 36;
  const structChunkBytes = 12 + structPayloadBytes;

  // Material List Chunk (0x08) -> Struct (0x00) -> Material (0x07)
  const matStructBytes = 12 + 16;
  const matChunkBytes = 12 + matStructBytes;
  const matListStructBytes = 12 + 8;
  const matListChunkBytes = 12 + matListStructBytes + matChunkBytes;

  const geometryChunkBytes = 12 + structChunkBytes + matListChunkBytes;
  const geoListStructBytes = 12 + 4;
  const geoListChunkBytes = 12 + geoListStructBytes + geometryChunkBytes;
  const clumpChunkBytes = 12 + geoListChunkBytes;

  const buf = new Uint8Array(clumpChunkBytes);
  const view = new DataView(buf.buffer);

  let p = 0;

  // Helper to write RW Chunk Header (12 bytes)
  const writeHeader = (type: number, size: number) => {
    view.setUint32(p, type, true);
    view.setUint32(p + 4, size, true);
    view.setUint32(p + 8, 0x1803ffff, true); // RW version 3.6
    p += 12;
  };

  // 1. Root Clump Chunk (0x10)
  writeHeader(0x10, geoListChunkBytes);

  // 2. GeometryList Chunk (0x1A)
  writeHeader(0x1a, geoListStructBytes + geometryChunkBytes);

  // GeometryList Struct (0x00)
  writeHeader(0x01, 4);
  view.setUint32(p, 1, true); // 1 geometry
  p += 4;

  // 3. Geometry Chunk (0x0F)
  writeHeader(0x0f, structChunkBytes + matListChunkBytes);

  // Geometry Struct (0x00)
  writeHeader(0x01, structPayloadBytes);

  // Flags: POSITIONS (0x02) | TEXTURED (0x04) | PRELIT (0x08) | NORMALS (0x10) = 0x001E
  view.setUint32(p, 0x0001001e, true); // one UV set in bits 16-23
  view.setInt32(p + 4, numTriangles, true);
  view.setInt32(p + 8, numVertices, true);
  view.setInt32(p + 12, 1, true); // numMorphTargets
  p += 16;

  // Prelit colors (3 vertices * 4 bytes RGBA)
  for (let i = 0; i < 3; i++) {
    buf[p] = 255;
    buf[p + 1] = 128;
    buf[p + 2] = 64;
    buf[p + 3] = 255;
    p += 4;
  }

  // UVs (3 vertices * 8 bytes u,v)
  for (let i = 0; i < 3; i++) {
    view.setFloat32(p, 0.5, true);
    view.setFloat32(p + 4, 0.5, true);
    p += 8;
  }

  // Triangles (1 triangle * 8 bytes: v2, v1, matIdx, v3)
  view.setUint16(p, 1, true); // v2
  view.setUint16(p + 2, 0, true); // v1
  view.setUint16(p + 4, 0, true); // matIdx
  view.setUint16(p + 6, 2, true); // v3
  p += 8;

  // Bounding Sphere (16 bytes)
  view.setFloat32(p, 0, true);
  view.setFloat32(p + 4, 0, true);
  view.setFloat32(p + 8, 0, true);
  view.setFloat32(p + 12, 1.0, true);
  p += 16;
  view.setInt32(p, 1, true); // has vertices
  view.setInt32(p + 4, 1, true); // has normals
  p += 8;

  // Vertices (3 * 12 bytes x, y, z)
  // Vertex 0 (0, 0, 0)
  view.setFloat32(p, 0, true);
  view.setFloat32(p + 4, 0, true);
  view.setFloat32(p + 8, 0, true);
  p += 12;

  // Vertex 1 (1, 0, 0)
  view.setFloat32(p, 1.0, true);
  view.setFloat32(p + 4, 0, true);
  view.setFloat32(p + 8, 0, true);
  p += 12;

  // Vertex 2 (0, 1, 0)
  view.setFloat32(p, 0, true);
  view.setFloat32(p + 4, 1.0, true);
  view.setFloat32(p + 8, 0, true);
  p += 12;

  // Normals (3 * 12 bytes nx, ny, nz)
  for (let i = 0; i < 3; i++) {
    view.setFloat32(p, 0, true);
    view.setFloat32(p + 4, 0, true);
    view.setFloat32(p + 8, 1.0, true);
    p += 12;
  }

  // 4. Material List Chunk (0x08)
  writeHeader(0x08, matListStructBytes + matChunkBytes);

  // Material List Struct (0x00)
  writeHeader(0x01, 8);
  view.setUint32(p, 1, true); // 1 material
  view.setInt32(p + 4, -1, true); // material is stored inline
  p += 8;

  // Material Chunk (0x07)
  writeHeader(0x07, matStructBytes);

  // Material Struct (0x00)
  writeHeader(0x01, 16);
  view.setUint32(p, 0, true); // flags
  buf[p + 4] = 255; // R
  buf[p + 5] = 0; // G
  buf[p + 6] = 0; // B
  buf[p + 7] = 255; // A
  view.setUint32(p + 8, 0, true); // unused
  view.setUint32(p + 12, 0, true); // textured
  p += 16;

  return buf;
}

function createFrameAtomicDffBuffer(): Uint8Array {
  const frameStructPayloadSize = 60;
  const frameListPayloadSize = 12 + frameStructPayloadSize;
  const atomicPayloadSize = 12 + 16;
  const rootPayloadSize = 12 + frameListPayloadSize + 12 + atomicPayloadSize;
  const buffer = new Uint8Array(12 + rootPayloadSize);
  const view = new DataView(buffer.buffer);
  let offset = 0;

  const writeHeader = (type: number, size: number) => {
    view.setUint32(offset, type, true);
    view.setUint32(offset + 4, size, true);
    view.setUint32(offset + 8, 0x1803ffff, true);
    offset += 12;
  };

  writeHeader(0x10, rootPayloadSize);
  writeHeader(0x0e, frameListPayloadSize);
  writeHeader(0x01, frameStructPayloadSize);
  view.setInt32(offset, 1, true);
  offset += 4;

  const matrixValues = [
    1,
    0,
    0, // right
    0,
    1,
    0, // up
    0,
    0,
    1, // at
    10,
    20,
    30 // position
  ];
  matrixValues.forEach((value) => {
    view.setFloat32(offset, value, true);
    offset += 4;
  });
  view.setInt32(offset, -1, true);
  view.setUint32(offset + 4, 0, true);
  offset += 8;

  writeHeader(0x14, atomicPayloadSize);
  writeHeader(0x01, 16);
  view.setInt32(offset, 0, true);
  view.setInt32(offset + 4, 0, true);
  view.setUint32(offset + 8, 5, true);
  view.setUint32(offset + 12, 0, true);

  return buffer;
}

describe('RenderWare DFF Binary Parser', () => {
  it('parses frame matrices and atomic geometry bindings', () => {
    const clumpData = parseDffBuffer(createFrameAtomicDffBuffer());

    expect(clumpData.frames).toHaveLength(1);
    expect(clumpData.frames?.[0].position).toEqual({ x: 10, y: 20, z: 30 });
    expect(clumpData.frames?.[0].parentIndex).toBe(-1);
    expect(clumpData.atomics).toEqual([{ frameIndex: 0, geometryIndex: 0 }]);
  });

  it('should parse synthetic DFF buffer into DffClumpData structure', () => {
    const dffBuffer = createSyntheticDffBuffer();
    const clumpData = parseDffBuffer(dffBuffer);

    expect(clumpData.geometries.length).toBe(1);
    expect(clumpData.totalVertices).toBe(3);
    expect(clumpData.totalTriangles).toBe(1);
    expect(clumpData.totalMaterials).toBe(1);

    const geo = clumpData.geometries[0];
    expect(geo.vertexCount).toBe(3);
    expect(geo.triangleCount).toBe(1);
    expect(geo.vertices.length).toBe(9); // 3 * 3
    expect(geo.normals?.length).toBe(9);
    expect(geo.uvs?.length).toBe(6); // 3 * 2
    expect(geo.colors?.length).toBe(12); // 3 * 4

    expect(geo.materialGroups.length).toBe(1);
    expect(geo.materialGroups[0].materialIndex).toBe(0);
    expect(geo.materialGroups[0].faceCount).toBe(1);
    expect(geo.materials[0].color.r).toBe(1.0); // Red
  });

  it('should throw error for non-Clump binary data', () => {
    const invalidBuf = new Uint8Array([
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00
    ]);
    expect(() => parseDffBuffer(invalidBuf)).toThrow('Invalid DFF file');
  });
});
