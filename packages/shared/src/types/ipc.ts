import { GTAFolderInfo, MapProject, ProjectSettings, RecoveryCheckResult } from './project';
import {
  DffClumpData,
  GtaModelDefinition,
  GtaTextureDefinition,
  GtaTextureReference,
  IplInstanceData,
  IndexCatalogResult
} from './gta-assets';

export interface IPCChannelMap {
  'gta:selectFolder': {
    request: void;
    response: GTAFolderInfo | null;
  };
  'gta:validateFolder': {
    request: { folderPath: string };
    response: GTAFolderInfo;
  };
  'gta:indexCatalog': {
    request: { gtaPath: string; forceReindex?: boolean };
    response: IndexCatalogResult;
  };
  'gta:searchModels': {
    request: { query: string; limit?: number; offset?: number };
    response: { total: number; models: GtaModelDefinition[] };
  };
  'gta:getModel': {
    request: { modelId: number };
    response: GtaModelDefinition | null;
  };
  'gta:loadDffModel': {
    request: { modelId: number };
    response: {
      success: boolean;
      modelId: number;
      txdName?: string;
      clumpData?: DffClumpData;
      textures?: GtaTextureDefinition[];
      error?: string;
    };
  };
  'gta:getWorldInstances': {
    request: void;
    response: { instances: IplInstanceData[]; total: number };
  };
  'gta:searchTextures': {
    request: { query: string; sourceModelId?: number; limit?: number; offset?: number };
    response: { total: number; textures: GtaTextureReference[] };
  };
  'gta:loadTexturePreview': {
    request: { txdName: string; textureName: string };
    response: {
      success: boolean;
      txdName: string;
      textureName: string;
      width: number;
      height: number;
      hasAlpha: boolean;
      format: string;
      rgbaPixels?: number[]; // Raw RGBA pixel array for IPC
      error?: string;
    };
  };
  'settings:get': {
    request: void;
    response: ProjectSettings;
  };
  'settings:save': {
    request: Partial<ProjectSettings>;
    response: { success: boolean; settings: ProjectSettings };
  };
  'project:create': {
    request: { name: string };
    response: MapProject;
  };
  'project:save': {
    request: { filePath?: string; project: MapProject };
    response: { success: boolean; filePath: string; backupPath?: string; error?: string };
  };
  'project:open': {
    request: { filePath?: string } | void;
    response: { project: MapProject; filePath: string } | null;
  };
  'project:autosave': {
    request: { project: MapProject };
    response: { success: boolean; recoveryPath: string };
  };
  'project:checkRecovery': {
    request: void;
    response: RecoveryCheckResult;
  };
  'project:clearRecovery': {
    request: void;
    response: { success: boolean };
  };
  'app:getVersion': {
    request: void;
    response: { version: string; name: string };
  };
}

export type IPCChannelName = keyof IPCChannelMap;
