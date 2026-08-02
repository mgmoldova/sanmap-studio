export type PrimitiveType = 'cube' | 'plane' | 'cylinder' | 'gta_model';

export interface Vector3Data {
  x: number;
  y: number;
  z: number;
}

export interface ObjectMaterialOverride {
  slot: number; // 0..15
  sourceModelId: number;
  txdName: string;
  textureName: string;
  color: number; // ARGB / RGBA hex color
}

export interface ObjectMaterialText {
  slot: number; // 0..15
  text: string;
  materialSize: number; // SA-MP OBJECT_MATERIAL_SIZE value, 10..140
  fontFace: string;
  fontSize: number;
  bold: boolean;
  fontColor: number; // ARGB hex integer
  backgroundColor: number; // ARGB hex integer
  alignment: 0 | 1 | 2; // 0: Left, 1: Center, 2: Right
}

export interface ObjectGroupData {
  uuid: string;
  name: string;
  parentId?: string | null;
  position: Vector3Data;
  rotation: Vector3Data;
  visible: boolean;
  locked: boolean;
  collapsed?: boolean;
}

export interface MapObjectData {
  uuid: string;
  name: string;
  modelId: number;
  primitiveType?: PrimitiveType;
  groupId?: string | null;
  position: Vector3Data;
  rotation: Vector3Data;
  scale: Vector3Data;
  drawDistance: number;
  streamDistance: number;
  visible: boolean;
  locked: boolean;
  materials: Record<number, ObjectMaterialOverride>;
  materialTexts: Record<number, ObjectMaterialText>;
}

export interface RemovedBuildingData {
  uuid: string;
  modelId: number;
  position: Vector3Data;
  radius: number;
}

export interface ProjectSettings {
  settingsVersion?: number;
  gtaFolderPath: string | null;
  gtaPath?: string | null;
  defaultStreamDistance?: number;
  defaultDrawDistance?: number;
  viewportShadowsEnabled?: boolean;
  limitWorldMapRendering?: boolean;
  showWorldMapLods?: boolean;
  worldMapStreamRadius?: number;
  worldMapMaxActiveObjects?: number;
  pawnExportFormat: 'CreateDynamicObject' | 'CreateObject';
  theme: 'dark' | 'light';
  autosaveIntervalSeconds: number;
  recentProjects: string[];
  favoriteModelIds: number[];
  favoriteTextureKeys: string[];
}

export interface MapProject {
  formatVersion: number;
  name: string;
  created: string;
  updated: string;
  author?: string;
  settings?: ProjectSettings;
  groups?: ObjectGroupData[];
  objects: MapObjectData[];
  removedBuildings: RemovedBuildingData[];
}

export interface GTAFolderInfo {
  path: string;
  isValid: boolean;
  hasGta3Img: boolean;
  missingFiles: string[];
}

export interface RecoveryCheckResult {
  hasRecovery: boolean;
  recoveryProject?: MapProject;
  recoveryFilePath?: string;
  timestamp?: string;
}
