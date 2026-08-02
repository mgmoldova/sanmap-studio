export interface IplInstanceData {
  id: number;
  modelName: string;
  interior: number;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number; w: number };
  lodIndex: number;
  isLod?: boolean;
  sourceIplPath?: string;
}

export interface IplParseResult {
  instances: IplInstanceData[];
  totalParsed: number;
}

function markLodInstances(instances: IplInstanceData[]): IplInstanceData[] {
  const lodTargetIndexes = new Set(
    instances
      .map((instance) => instance.lodIndex)
      .filter((index) => index >= 0 && index < instances.length)
  );

  return instances.map((instance, index) => ({ ...instance, isLod: lodTargetIndexes.has(index) }));
}

/**
 * Parses GTA San Andreas text IPL file content (.ipl).
 * Reads the `inst` (Item Placement) section.
 */
export function parseIplContent(content: string, sourceIplPath = ''): IplParseResult {
  const instances: IplInstanceData[] = [];
  const lines = content.split(/\r?\n/);

  let inInstSection = false;

  for (let line of lines) {
    line = line.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    const lowerLine = line.toLowerCase();
    if (lowerLine === 'inst') {
      inInstSection = true;
      continue;
    }
    if (lowerLine === 'end') {
      inInstSection = false;
      continue;
    }

    if (inInstSection) {
      const parts = line.split(',').map((p) => p.trim());
      if (parts.length >= 10) {
        const id = parseInt(parts[0], 10);
        const modelName = parts[1];
        const interior = parseInt(parts[2], 10) || 0;
        const posX = parseFloat(parts[3]) || 0;
        const posY = parseFloat(parts[4]) || 0;
        const posZ = parseFloat(parts[5]) || 0;
        const rotX = parseFloat(parts[6]) || 0;
        const rotY = parseFloat(parts[7]) || 0;
        const rotZ = parseFloat(parts[8]) || 0;
        const rotW = parseFloat(parts[9]) || 1;
        const lodIndex = parts.length >= 11 ? parseInt(parts[10], 10) : -1;

        if (!isNaN(id)) {
          instances.push({
            id,
            modelName,
            interior,
            position: { x: posX, y: posY, z: posZ },
            rotation: { x: rotX, y: rotY, z: rotZ, w: rotW },
            lodIndex,
            sourceIplPath
          });
        }
      }
    }
  }

  return {
    instances: markLodInstances(instances),
    totalParsed: instances.length
  };
}

const BINARY_IPL_HEADER_SIZE = 64;
const BINARY_IPL_INSTANCE_SIZE = 40;

/**
 * Parses the GTA SA binary IPL format used by *_stream*.ipl entries in gta3.img.
 */
export function parseBinaryIplBuffer(buffer: Uint8Array, sourceIplPath = ''): IplParseResult {
  const instances: IplInstanceData[] = [];
  if (buffer.byteLength < BINARY_IPL_HEADER_SIZE) {
    return { instances, totalParsed: 0 };
  }

  if (buffer[0] !== 0x62 || buffer[1] !== 0x6e || buffer[2] !== 0x72 || buffer[3] !== 0x79) {
    return { instances, totalParsed: 0 };
  }

  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const declaredInstanceCount = view.getUint32(4, true);
  const instanceOffset = view.getUint32(28, true);

  if (instanceOffset < BINARY_IPL_HEADER_SIZE || instanceOffset > buffer.byteLength) {
    return { instances, totalParsed: 0 };
  }

  const availableInstanceCount = Math.floor(
    (buffer.byteLength - instanceOffset) / BINARY_IPL_INSTANCE_SIZE
  );
  const instanceCount = Math.min(declaredInstanceCount, availableInstanceCount);

  for (let index = 0; index < instanceCount; index++) {
    const offset = instanceOffset + index * BINARY_IPL_INSTANCE_SIZE;
    const id = view.getInt32(offset + 28, true);
    const interior = view.getInt32(offset + 32, true);
    const rawLodIndex = view.getUint32(offset + 36, true);

    instances.push({
      id,
      modelName: 'model_' + id,
      interior,
      position: {
        x: view.getFloat32(offset, true),
        y: view.getFloat32(offset + 4, true),
        z: view.getFloat32(offset + 8, true)
      },
      rotation: {
        x: view.getFloat32(offset + 12, true),
        y: view.getFloat32(offset + 16, true),
        z: view.getFloat32(offset + 20, true),
        w: view.getFloat32(offset + 24, true)
      },
      lodIndex: rawLodIndex === 0xffffffff ? -1 : rawLodIndex,
      sourceIplPath
    });
  }

  return {
    instances,
    totalParsed: instances.length
  };
}
