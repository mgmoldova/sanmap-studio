import {
  DffAtomicData,
  DffClumpData,
  DffFrameData,
  DffGeometryData,
  DffMaterial,
  DffMaterialGroup
} from '@sanmap/shared';

const CHUNK_STRUCT = 0x01;
const CHUNK_STRING = 0x02;
const CHUNK_TEXTURE = 0x06;
const CHUNK_MATERIAL = 0x07;
const CHUNK_MATLIST = 0x08;
const CHUNK_FRAME_LIST = 0x0e;
const CHUNK_GEOMETRY = 0x0f;
const CHUNK_CLUMP = 0x10;
const CHUNK_ATOMIC = 0x14;
const CHUNK_GEOMETRY_LIST = 0x1a;

const FLAG_TEXTURED = 0x0004;
const FLAG_PRELIT = 0x0008;
const FLAG_NORMALS = 0x0010;
const FLAG_TEXTURED2 = 0x0080;
const FLAG_NATIVE = 0x01000000;

interface RwChunkHeader {
  type: number;
  size: number;
  version: number;
  offset: number;
}

function readChunkHeader(buffer: Uint8Array, offset: number): RwChunkHeader | null {
  if (offset < 0 || offset + 12 > buffer.byteLength) return null;

  const view = new DataView(buffer.buffer, buffer.byteOffset + offset, 12);
  const size = view.getUint32(4, true);
  const payloadOffset = offset + 12;
  if (payloadOffset + size > buffer.byteLength) return null;

  return {
    type: view.getUint32(0, true),
    size,
    version: view.getUint32(8, true),
    offset: payloadOffset
  };
}

function requireBytes(view: DataView, offset: number, length: number, label: string): void {
  if (offset < 0 || offset + length > view.byteLength) {
    throw new Error('Invalid DFF geometry: truncated ' + label);
  }
}

export function parseDffBuffer(buffer: Uint8Array): DffClumpData {
  const rootHeader = readChunkHeader(buffer, 0);
  if (!rootHeader || rootHeader.type !== CHUNK_CLUMP) {
    throw new Error('Invalid DFF file: root chunk is not a RenderWare Clump (0x10)');
  }

  const geometries: DffGeometryData[] = [];
  const frames: DffFrameData[] = [];
  const atomics: DffAtomicData[] = [];
  let currentOffset = rootHeader.offset;
  const clumpEnd = rootHeader.offset + rootHeader.size;

  while (currentOffset < clumpEnd) {
    const chunk = readChunkHeader(buffer, currentOffset);
    if (!chunk) break;

    if (chunk.type === CHUNK_FRAME_LIST) {
      frames.push(...parseFrameList(buffer, chunk.offset, chunk.size));
    } else if (chunk.type === CHUNK_GEOMETRY_LIST) {
      parseGeometryList(buffer, chunk.offset, chunk.size, geometries);
    } else if (chunk.type === CHUNK_ATOMIC) {
      const atomic = parseAtomic(buffer, chunk.offset, chunk.size);
      if (atomic) atomics.push(atomic);
    } else if (chunk.type === CHUNK_GEOMETRY) {
      const geometry = parseGeometryChunk(buffer, chunk.offset, chunk.size);
      if (geometry) geometries.push(geometry);
    }

    currentOffset = chunk.offset + chunk.size;
  }

  return {
    geometries,
    frames,
    atomics,
    totalVertices: geometries.reduce((sum, geometry) => sum + geometry.vertexCount, 0),
    totalTriangles: geometries.reduce((sum, geometry) => sum + geometry.triangleCount, 0),
    totalMaterials: geometries.reduce((sum, geometry) => sum + geometry.materials.length, 0)
  };
}

function parseFrameList(buffer: Uint8Array, offset: number, _size: number): DffFrameData[] {
  const structHeader = readChunkHeader(buffer, offset);
  if (!structHeader || structHeader.type !== CHUNK_STRUCT || structHeader.size < 4) return [];

  const view = new DataView(
    buffer.buffer,
    buffer.byteOffset + structHeader.offset,
    structHeader.size
  );
  const frameCount = view.getInt32(0, true);
  if (frameCount < 0 || frameCount > 1_000_000 || structHeader.size < 4 + frameCount * 56) {
    throw new Error('Invalid DFF frame list');
  }

  const frames: DffFrameData[] = [];
  let cursor = 4;
  for (let index = 0; index < frameCount; index++) {
    frames.push({
      right: {
        x: view.getFloat32(cursor, true),
        y: view.getFloat32(cursor + 4, true),
        z: view.getFloat32(cursor + 8, true)
      },
      up: {
        x: view.getFloat32(cursor + 12, true),
        y: view.getFloat32(cursor + 16, true),
        z: view.getFloat32(cursor + 20, true)
      },
      at: {
        x: view.getFloat32(cursor + 24, true),
        y: view.getFloat32(cursor + 28, true),
        z: view.getFloat32(cursor + 32, true)
      },
      position: {
        x: view.getFloat32(cursor + 36, true),
        y: view.getFloat32(cursor + 40, true),
        z: view.getFloat32(cursor + 44, true)
      },
      parentIndex: view.getInt32(cursor + 48, true)
    });
    cursor += 56;
  }
  return frames;
}

function parseAtomic(buffer: Uint8Array, offset: number, _size: number): DffAtomicData | null {
  const structHeader = readChunkHeader(buffer, offset);
  if (!structHeader || structHeader.type !== CHUNK_STRUCT || structHeader.size < 16) return null;

  const view = new DataView(buffer.buffer, buffer.byteOffset + structHeader.offset, 16);
  return {
    frameIndex: view.getInt32(0, true),
    geometryIndex: view.getInt32(4, true)
  };
}

function parseGeometryList(
  buffer: Uint8Array,
  offset: number,
  size: number,
  outGeometries: DffGeometryData[]
): void {
  let currentOffset = offset;
  const end = offset + size;
  const structHeader = readChunkHeader(buffer, currentOffset);

  if (structHeader?.type === CHUNK_STRUCT) {
    currentOffset = structHeader.offset + structHeader.size;
  }

  while (currentOffset < end) {
    const chunk = readChunkHeader(buffer, currentOffset);
    if (!chunk) break;

    if (chunk.type === CHUNK_GEOMETRY) {
      const geometry = parseGeometryChunk(buffer, chunk.offset, chunk.size);
      if (geometry) outGeometries.push(geometry);
    }

    currentOffset = chunk.offset + chunk.size;
  }
}

function parseGeometryChunk(
  buffer: Uint8Array,
  offset: number,
  size: number
): DffGeometryData | null {
  const end = offset + size;
  const structHeader = readChunkHeader(buffer, offset);
  if (!structHeader || structHeader.type !== CHUNK_STRUCT || structHeader.size < 16) return null;

  const view = new DataView(
    buffer.buffer,
    buffer.byteOffset + structHeader.offset,
    structHeader.size
  );

  const format = view.getUint32(0, true);
  const flags = format & 0xffff;
  const numTriangles = view.getInt32(4, true);
  const numVertices = view.getInt32(8, true);
  const numMorphTargets = view.getInt32(12, true);

  if (numVertices <= 0 || numTriangles <= 0 || numMorphTargets <= 0) return null;
  if (numVertices > 5_000_000 || numTriangles > 5_000_000 || numMorphTargets > 128) {
    throw new Error('Invalid DFF geometry counts');
  }
  if ((format & FLAG_NATIVE) !== 0) {
    throw new Error('Native platform DFF geometry is not supported');
  }

  let payloadOffset = 16;
  const hasPrelit = (flags & FLAG_PRELIT) !== 0;
  const hasNormalsFlag = (flags & FLAG_NORMALS) !== 0;
  let textureCoordinateSets = (format >>> 16) & 0xff;

  if (textureCoordinateSets === 0) {
    textureCoordinateSets =
      (flags & FLAG_TEXTURED2) !== 0 ? 2 : (flags & FLAG_TEXTURED) !== 0 ? 1 : 0;
  }

  let colors: Float32Array | undefined;
  if (hasPrelit) {
    requireBytes(view, payloadOffset, numVertices * 4, 'prelit colors');
    colors = new Float32Array(numVertices * 4);

    for (let index = 0; index < numVertices; index++) {
      colors[index * 4] = view.getUint8(payloadOffset) / 255;
      colors[index * 4 + 1] = view.getUint8(payloadOffset + 1) / 255;
      colors[index * 4 + 2] = view.getUint8(payloadOffset + 2) / 255;
      colors[index * 4 + 3] = view.getUint8(payloadOffset + 3) / 255;
      payloadOffset += 4;
    }
  }

  let uvs: Float32Array | undefined;
  for (let setIndex = 0; setIndex < textureCoordinateSets; setIndex++) {
    requireBytes(view, payloadOffset, numVertices * 8, 'texture coordinates');
    const target = setIndex === 0 ? new Float32Array(numVertices * 2) : undefined;

    for (let vertexIndex = 0; vertexIndex < numVertices; vertexIndex++) {
      const u = view.getFloat32(payloadOffset, true);
      const v = view.getFloat32(payloadOffset + 4, true);
      if (target) {
        target[vertexIndex * 2] = u;
        target[vertexIndex * 2 + 1] = 1 - v;
      }
      payloadOffset += 8;
    }

    if (target) uvs = target;
  }

  requireBytes(view, payloadOffset, numTriangles * 8, 'triangle list');
  const materialIndices = new Map<number, number[]>();

  for (let triangleIndex = 0; triangleIndex < numTriangles; triangleIndex++) {
    const vertex1 = view.getUint16(payloadOffset + 2, true);
    const vertex2 = view.getUint16(payloadOffset, true);
    const materialIndex = view.getUint16(payloadOffset + 4, true);
    const vertex3 = view.getUint16(payloadOffset + 6, true);

    if (vertex1 >= numVertices || vertex2 >= numVertices || vertex3 >= numVertices) {
      throw new Error('Invalid DFF geometry: triangle vertex index is out of range');
    }

    const group = materialIndices.get(materialIndex) ?? [];
    group.push(vertex1, vertex2, vertex3);
    materialIndices.set(materialIndex, group);
    payloadOffset += 8;
  }

  let vertices: Float32Array | undefined;
  let normals: Float32Array | undefined;

  for (let morphIndex = 0; morphIndex < numMorphTargets; morphIndex++) {
    requireBytes(view, payloadOffset, 24, 'morph target header');
    payloadOffset += 16;

    const hasVertices = view.getInt32(payloadOffset, true) !== 0;
    const hasNormals = view.getInt32(payloadOffset + 4, true) !== 0;
    payloadOffset += 8;

    if (hasVertices) {
      requireBytes(view, payloadOffset, numVertices * 12, 'morph target vertices');
      if (morphIndex === 0) {
        vertices = new Float32Array(numVertices * 3);
        for (let vertexIndex = 0; vertexIndex < numVertices; vertexIndex++) {
          vertices[vertexIndex * 3] = view.getFloat32(payloadOffset, true);
          vertices[vertexIndex * 3 + 1] = view.getFloat32(payloadOffset + 4, true);
          vertices[vertexIndex * 3 + 2] = view.getFloat32(payloadOffset + 8, true);
          payloadOffset += 12;
        }
      } else {
        payloadOffset += numVertices * 12;
      }
    }

    if (hasNormals) {
      requireBytes(view, payloadOffset, numVertices * 12, 'morph target normals');
      if (morphIndex === 0) {
        normals = new Float32Array(numVertices * 3);
        for (let vertexIndex = 0; vertexIndex < numVertices; vertexIndex++) {
          normals[vertexIndex * 3] = view.getFloat32(payloadOffset, true);
          normals[vertexIndex * 3 + 1] = view.getFloat32(payloadOffset + 4, true);
          normals[vertexIndex * 3 + 2] = view.getFloat32(payloadOffset + 8, true);
          payloadOffset += 12;
        }
      } else {
        payloadOffset += numVertices * 12;
      }
    }
  }

  if (!vertices) {
    throw new Error('Invalid DFF geometry: primary morph target has no vertices');
  }
  if (!hasNormalsFlag) normals = undefined;

  const allIndices: number[] = [];
  const materialGroups: DffMaterialGroup[] = [];

  for (const [materialIndex, groupIndices] of Array.from(materialIndices.entries()).sort(
    (left, right) => left[0] - right[0]
  )) {
    allIndices.push(...groupIndices);
    materialGroups.push({
      materialIndex,
      faceCount: groupIndices.length / 3,
      indices: groupIndices
    });
  }

  const materials: DffMaterial[] = [];
  let currentOffset = structHeader.offset + structHeader.size;

  while (currentOffset < end) {
    const subChunk = readChunkHeader(buffer, currentOffset);
    if (!subChunk) break;

    if (subChunk.type === CHUNK_MATLIST) {
      parseMaterialList(buffer, subChunk.offset, subChunk.size, materials);
    }

    currentOffset = subChunk.offset + subChunk.size;
  }

  const boundingBox = calculateBoundingBox(vertices);

  return {
    vertices,
    normals,
    uvs,
    colors,
    indices: new Uint32Array(allIndices),
    materials,
    materialGroups,
    triangleCount: numTriangles,
    vertexCount: numVertices,
    boundingBox
  };
}

function calculateBoundingBox(vertices: Float32Array): DffGeometryData['boundingBox'] {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };

  for (let index = 0; index < vertices.length; index += 3) {
    const x = vertices[index];
    const y = vertices[index + 1];
    const z = vertices[index + 2];

    min.x = Math.min(min.x, x);
    min.y = Math.min(min.y, y);
    min.z = Math.min(min.z, z);
    max.x = Math.max(max.x, x);
    max.y = Math.max(max.y, y);
    max.z = Math.max(max.z, z);
  }

  return { min, max };
}

function parseMaterialList(
  buffer: Uint8Array,
  offset: number,
  size: number,
  outMaterials: DffMaterial[]
): void {
  const end = offset + size;
  const structHeader = readChunkHeader(buffer, offset);
  if (!structHeader || structHeader.type !== CHUNK_STRUCT || structHeader.size < 4) return;

  const structView = new DataView(
    buffer.buffer,
    buffer.byteOffset + structHeader.offset,
    structHeader.size
  );
  const materialCount = structView.getInt32(0, true);
  if (materialCount < 0 || materialCount > 65_536 || structHeader.size < 4 + materialCount * 4) {
    throw new Error('Invalid DFF material list');
  }

  const references: number[] = [];
  for (let index = 0; index < materialCount; index++) {
    references.push(structView.getInt32(4 + index * 4, true));
  }

  let currentOffset = structHeader.offset + structHeader.size;

  for (let index = 0; index < materialCount; index++) {
    const reference = references[index];
    if (reference >= 0 && reference < outMaterials.length) {
      outMaterials.push({ ...outMaterials[reference], index });
      continue;
    }

    let materialChunk: RwChunkHeader | null = null;
    while (currentOffset < end) {
      const chunk = readChunkHeader(buffer, currentOffset);
      if (!chunk) break;
      currentOffset = chunk.offset + chunk.size;
      if (chunk.type === CHUNK_MATERIAL) {
        materialChunk = chunk;
        break;
      }
    }

    if (!materialChunk) break;
    const material = parseMaterialChunk(buffer, materialChunk.offset, materialChunk.size, index);
    if (material) outMaterials.push(material);
  }
}

function parseMaterialChunk(
  buffer: Uint8Array,
  offset: number,
  size: number,
  index: number
): DffMaterial | null {
  const end = offset + size;
  const structHeader = readChunkHeader(buffer, offset);
  if (!structHeader || structHeader.type !== CHUNK_STRUCT || structHeader.size < 16) return null;

  const view = new DataView(
    buffer.buffer,
    buffer.byteOffset + structHeader.offset,
    structHeader.size
  );

  const material: DffMaterial = {
    index,
    color: {
      r: view.getUint8(4) / 255,
      g: view.getUint8(5) / 255,
      b: view.getUint8(6) / 255,
      a: view.getUint8(7) / 255
    }
  };

  if (view.getInt32(12, true) === 0) return material;

  let currentOffset = structHeader.offset + structHeader.size;
  while (currentOffset < end) {
    const subChunk = readChunkHeader(buffer, currentOffset);
    if (!subChunk) break;

    if (subChunk.type === CHUNK_TEXTURE) {
      const texture = parseTextureChunk(buffer, subChunk.offset, subChunk.size);
      material.textureName = texture.textureName;
      material.maskName = texture.maskName;
      break;
    }

    currentOffset = subChunk.offset + subChunk.size;
  }

  return material;
}

function parseTextureChunk(
  buffer: Uint8Array,
  offset: number,
  size: number
): { textureName?: string; maskName?: string } {
  const names: string[] = [];
  let currentOffset = offset;
  const end = offset + size;
  const structHeader = readChunkHeader(buffer, currentOffset);

  if (structHeader?.type === CHUNK_STRUCT) {
    currentOffset = structHeader.offset + structHeader.size;
  }

  while (currentOffset < end) {
    const chunk = readChunkHeader(buffer, currentOffset);
    if (!chunk) break;

    if (chunk.type === CHUNK_STRING) {
      const raw = new TextDecoder('ascii').decode(
        buffer.subarray(chunk.offset, chunk.offset + chunk.size)
      );
      names.push(raw.split('\0', 1)[0].trim());
    }

    currentOffset = chunk.offset + chunk.size;
  }

  return {
    textureName: names[0] || undefined,
    maskName: names[1] || undefined
  };
}
