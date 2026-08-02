import { MapObjectData, MapProject, PrimitiveType, Vector3Data } from '../types/project';
import { CURRENT_FORMAT_VERSION } from './project-migration';

export function createMapObjectData(
  primitiveType: PrimitiveType = 'cube',
  modelId = 1337,
  overrideProps?: Partial<MapObjectData>
): MapObjectData {
  const uuid = `obj_${Math.random().toString(36).substring(2, 9)}`;
  const defaultNames: Record<PrimitiveType, string> = {
    cube: 'Cube Object',
    plane: 'Plane Object',
    cylinder: 'Cylinder Object',
    gta_model: `GTA Model (${modelId})`
  };

  return {
    uuid,
    primitiveType,
    modelId,
    name: overrideProps?.name || `${defaultNames[primitiveType]} [${uuid.slice(4, 8)}]`,
    position: overrideProps?.position || { x: 0, y: 0, z: 0.5 },
    rotation: overrideProps?.rotation || { x: 0, y: 0, z: 0 },
    scale: overrideProps?.scale || { x: 1, y: 1, z: 1 },
    drawDistance: overrideProps?.drawDistance ?? 300,
    streamDistance: overrideProps?.streamDistance ?? 3000,
    visible: overrideProps?.visible ?? true,
    locked: overrideProps?.locked ?? false,
    materials: overrideProps?.materials || {},
    materialTexts: overrideProps?.materialTexts || {},
    ...overrideProps
  };
}

export function duplicateMapObjectData(
  source: MapObjectData,
  positionOffset?: Partial<Vector3Data>
): MapObjectData {
  const newUuid = `obj_${Math.random().toString(36).substring(2, 9)}`;
  const baseName = (source.name || 'Object').replace(/(?: \(Copy\))+$/, '');
  return {
    ...JSON.parse(JSON.stringify(source)),
    uuid: newUuid,
    name: `${baseName} (Copy)`,
    position: {
      x: source.position.x + (positionOffset?.x ?? 0),
      y: source.position.y + (positionOffset?.y ?? 0),
      z: source.position.z + (positionOffset?.z ?? 0)
    }
  };
}

export function updateMapObjectTransform(
  obj: MapObjectData,
  position?: Partial<Vector3Data>,
  rotation?: Partial<Vector3Data>,
  scale?: Partial<Vector3Data>
): MapObjectData {
  return {
    ...obj,
    position: position ? { ...obj.position, ...position } : obj.position,
    rotation: rotation ? { ...obj.rotation, ...rotation } : obj.rotation,
    scale: scale ? { ...obj.scale, ...scale } : obj.scale
  };
}

export function createNewMapProject(name = 'New Map'): MapProject {
  const defaultObj = createMapObjectData('cube', 1337, {
    name: 'Sample Cube (1337)',
    position: { x: 0, y: 0, z: 0.5 }
  });

  const now = new Date().toISOString();
  return {
    formatVersion: CURRENT_FORMAT_VERSION,
    name,
    created: now,
    updated: now,
    objects: [defaultObj],
    removedBuildings: []
  };
}
