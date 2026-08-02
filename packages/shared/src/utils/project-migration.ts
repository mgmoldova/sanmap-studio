import { z } from 'zod';
import {
  MapObjectData,
  MapProject,
  ObjectGroupData,
  PrimitiveType,
  RemovedBuildingData,
  Vector3Data
} from '../types/project';

export const CURRENT_FORMAT_VERSION = 3;

export const vector3Schema = z.object({
  x: z.number().default(0),
  y: z.number().default(0),
  z: z.number().default(0)
});

export const mapObjectSchema = z.object({
  uuid: z.string(),
  name: z.string().default('Map Object'),
  modelId: z.number().default(1337),
  primitiveType: z.enum(['cube', 'plane', 'cylinder', 'gta_model']).optional(),
  groupId: z.string().nullable().optional(),
  position: vector3Schema,
  rotation: vector3Schema,
  scale: vector3Schema,
  drawDistance: z.number().default(300),
  streamDistance: z.number().default(3000),
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  materials: z.record(z.any()).default({}),
  materialTexts: z.record(z.any()).default({})
});

export const objectGroupSchema = z.object({
  uuid: z.string(),
  name: z.string().default('Group'),
  parentId: z.string().nullable().optional(),
  position: vector3Schema,
  rotation: vector3Schema,
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  collapsed: z.boolean().optional()
});

export const removedBuildingSchema = z.object({
  uuid: z.string(),
  modelId: z.number().int(),
  position: vector3Schema,
  radius: z.number().positive().default(0.25)
});

export const mapProjectSchema = z.object({
  formatVersion: z.literal(CURRENT_FORMAT_VERSION),
  name: z.string().default('Untitled Map'),
  created: z.string().default(() => new Date().toISOString()),
  updated: z.string().default(() => new Date().toISOString()),
  author: z.string().optional(),
  settings: z.any().optional(),
  groups: z.array(objectGroupSchema).optional(),
  objects: z.array(mapObjectSchema),
  removedBuildings: z.array(removedBuildingSchema).default([])
});

export function validateProjectStructure(data: unknown): { isValid: boolean; errors: string[] } {
  if (!data || typeof data !== 'object') {
    return { isValid: false, errors: ['Project data must be a valid JSON object'] };
  }

  const result = mapProjectSchema.safeParse(data);
  if (result.success) {
    return { isValid: true, errors: [] };
  }

  const errors = result.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`);
  return { isValid: false, errors };
}

function unwrapDegreesNear(value: number, reference: number): number {
  return value + 360 * Math.round((reference - value) / 360);
}

function cleanMigratedAngle(value: number): number {
  const cardinal = Math.round(value / 90) * 90;
  const cleaned = Math.abs(value - cardinal) < 0.01 ? cardinal : value;
  return Math.abs(cleaned) < 1e-10 ? 0 : cleaned;
}

/**
 * Version 2 used Three Euler ZYX for GTA object rotations. SA-MP's RenderWare
 * matrix maps to Three YXZ. Convert the stored triplet so a v2 project keeps
 * the same visible orientation while exporting the correct SA-MP angles.
 */
function migrateV2Rotation(rotation: Vector3Data): Vector3Data {
  const x = (rotation.x * Math.PI) / 180;
  const y = (rotation.z * Math.PI) / 180;
  const z = (-rotation.y * Math.PI) / 180;
  const c1 = Math.cos(x / 2);
  const c2 = Math.cos(y / 2);
  const c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2);
  const s2 = Math.sin(y / 2);
  const s3 = Math.sin(z / 2);

  // Quaternion from the legacy Three ZYX Euler.
  const qx = s1 * c2 * c3 - c1 * s2 * s3;
  const qy = c1 * s2 * c3 + s1 * c2 * s3;
  const qz = c1 * c2 * s3 - s1 * s2 * c3;
  const qw = c1 * c2 * c3 + s1 * s2 * s3;

  const m11 = 1 - 2 * (qy * qy + qz * qz);
  const m13 = 2 * (qx * qz + qy * qw);
  const m21 = 2 * (qx * qy + qz * qw);
  const m22 = 1 - 2 * (qx * qx + qz * qz);
  const m23 = 2 * (qy * qz - qx * qw);
  const m31 = 2 * (qx * qz - qy * qw);
  const m33 = 1 - 2 * (qx * qx + qy * qy);

  // Extract the equivalent Three YXZ Euler.
  const nextX = Math.asin(-Math.max(-1, Math.min(1, m23)));
  let nextY: number;
  let nextZ: number;
  if (Math.abs(m23) < 0.9999999) {
    nextY = Math.atan2(m13, m33);
    nextZ = Math.atan2(m21, m22);
  } else {
    nextY = Math.atan2(-m31, m11);
    nextZ = 0;
  }

  const migrated = {
    x: unwrapDegreesNear((nextX * 180) / Math.PI, rotation.x),
    y: unwrapDegreesNear((-nextZ * 180) / Math.PI, rotation.y),
    z: unwrapDegreesNear((nextY * 180) / Math.PI, rotation.z)
  };
  return {
    x: cleanMigratedAngle(migrated.x),
    y: cleanMigratedAngle(migrated.y),
    z: cleanMigratedAngle(migrated.z)
  };
}

export function migrateProject(data: unknown): MapProject {
  if (!data || typeof data !== 'object') {
    throw new Error('Cannot migrate invalid or non-object project data');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = data as Record<string, any>;
  const sourceVersion = Number(raw.formatVersion) || 0;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let rawObjects: any[] = [];

  // Migration from legacy map structure (objects dictionary -> objects array)
  if (raw.objects) {
    if (Array.isArray(raw.objects)) {
      rawObjects = raw.objects;
    } else if (typeof raw.objects === 'object') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rawObjects = Object.entries(raw.objects as Record<string, any>).map(([id, obj]) => ({
        uuid: obj.uuid || obj.id || id,
        name: obj.name || `Object ${obj.modelId || 1337}`,
        modelId: obj.modelId || 1337,
        primitiveType: obj.primitiveType as PrimitiveType,
        position: obj.position || { x: 0, y: 0, z: 0 },
        rotation: obj.rotation
          ? {
              x: obj.rotation.rx ?? obj.rotation.x ?? 0,
              y: obj.rotation.ry ?? obj.rotation.y ?? 0,
              z: obj.rotation.rz ?? obj.rotation.z ?? 0
            }
          : { x: 0, y: 0, z: 0 },
        scale: obj.scale || { x: 1, y: 1, z: 1 },
        drawDistance: obj.drawDistance ?? 300,
        streamDistance: obj.streamDistance ?? 3000,
        visible: obj.visible ?? true,
        locked: obj.locked ?? false,
        materials: obj.materials || {},
        materialTexts: obj.materialTexts || {}
      }));
    }
  }

  const migratedObjects: MapObjectData[] = rawObjects.map((obj, idx) => {
    const uuid = String(
      obj.uuid || obj.id || `obj_${idx}_${Math.random().toString(36).substring(2, 7)}`
    );
    return {
      uuid,
      name: String(obj.name || `Object ${obj.modelId || 1337}`),
      modelId: Number(obj.modelId) || 1337,
      primitiveType: (obj.primitiveType as PrimitiveType) || 'cube',
      groupId: obj.groupId === null || obj.groupId === undefined ? null : String(obj.groupId),
      position: {
        x: Number(obj.position?.x) || 0,
        y: Number(obj.position?.y) || 0,
        z: Number(obj.position?.z) || 0
      },
      rotation: (() => {
        const rotation = {
          x: Number(obj.rotation?.x ?? obj.rotation?.rx) || 0,
          y: Number(obj.rotation?.y ?? obj.rotation?.ry) || 0,
          z: Number(obj.rotation?.z ?? obj.rotation?.rz) || 0
        };
        return sourceVersion === 2 ? migrateV2Rotation(rotation) : rotation;
      })(),
      scale: {
        x: Number(obj.scale?.x) || 1,
        y: Number(obj.scale?.y) || 1,
        z: Number(obj.scale?.z) || 1
      },
      drawDistance: Number(obj.drawDistance) || 300,
      streamDistance: Number(obj.streamDistance) || 3000,
      visible: Boolean(obj.visible ?? true),
      locked: Boolean(obj.locked ?? false),
      materials: obj.materials || {},
      materialTexts: obj.materialTexts || {}
    };
  });

  const rawGroups = Array.isArray(raw.groups) ? raw.groups : [];
  const migratedGroups: ObjectGroupData[] = rawGroups.map((group, index) => {
    const rotation = {
      x: Number(group.rotation?.x) || 0,
      y: Number(group.rotation?.y) || 0,
      z: Number(group.rotation?.z) || 0
    };
    return {
      uuid: String(group.uuid || `group_${index}_${Math.random().toString(36).substring(2, 7)}`),
      name: String(group.name || 'Group'),
      parentId:
        group.parentId === null || group.parentId === undefined ? null : String(group.parentId),
      position: {
        x: Number(group.position?.x) || 0,
        y: Number(group.position?.y) || 0,
        z: Number(group.position?.z) || 0
      },
      rotation: sourceVersion === 2 ? migrateV2Rotation(rotation) : rotation,
      visible: Boolean(group.visible ?? true),
      locked: Boolean(group.locked ?? false),
      collapsed: Boolean(group.collapsed ?? false)
    };
  });

  const rawRemovedBuildings = Array.isArray(raw.removedBuildings) ? raw.removedBuildings : [];
  const removedBuildings: RemovedBuildingData[] = rawRemovedBuildings
    .map((removal, index) => ({
      uuid: String(
        removal.uuid || `removed_${index}_${Math.random().toString(36).substring(2, 7)}`
      ),
      modelId: Number(removal.modelId),
      position: {
        x: Number(removal.position?.x) || 0,
        y: Number(removal.position?.y) || 0,
        z: Number(removal.position?.z) || 0
      },
      radius: Number(removal.radius) > 0 ? Number(removal.radius) : 0.25
    }))
    .filter((removal) => Number.isInteger(removal.modelId));

  const migratedProject: MapProject = {
    formatVersion: CURRENT_FORMAT_VERSION,
    name: String(raw.name || raw.meta?.appName || 'Migrated Map'),
    created: String(raw.created || raw.meta?.created || new Date().toISOString()),
    updated: new Date().toISOString(),
    author: raw.author || raw.meta?.author,
    settings: raw.settings,
    groups: migratedGroups.length > 0 ? migratedGroups : undefined,
    objects: migratedObjects,
    removedBuildings
  };

  return migratedProject;
}

export function serializeMapProject(project: MapProject): string {
  return JSON.stringify(project, null, 2);
}

export function deserializeMapProject(jsonString: string): MapProject {
  const parsed = JSON.parse(jsonString);
  const validation = mapProjectSchema.safeParse(parsed);
  if (validation.success) {
    return validation.data as MapProject;
  }
  return migrateProject(parsed);
}
