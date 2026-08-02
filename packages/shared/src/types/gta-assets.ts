export interface ImgEntry {
  name: string; // e.g. "trashcan01.dff"
  offset: number; // Offset in bytes
  size: number; // Size in bytes
  archivePath: string;
  archiveName: string;
  extension: string; // 'dff' | 'txd' | 'col' | etc.
}

export interface ModelResourceStatus {
  dffFound: boolean;
  txdFound: boolean;
  dffArchive?: string;
  txdArchive?: string;
}

export interface GtaModelDefinition {
  modelId: number;
  modelName: string;
  txdName: string;
  drawDistance?: number;
  flags?: number;
  sourceIdePath: string;
  resources?: ModelResourceStatus;
}

export interface GtaTextureReference {
  sourceModelId?: number;
  txdName: string;
  textureName: string;
  width: number;
  height: number;
  hasAlpha: boolean;
  format?: string;
}

export interface GtaTextureDefinition {
  textureName: string;
  maskName?: string;
  width: number;
  height: number;
  depth: number;
  format:
    | 'DXT1'
    | 'DXT3'
    | 'DXT5'
    | 'RGBA32'
    | 'RGB24'
    | 'RGB565'
    | 'RGBA1555'
    | 'RGBA4444'
    | 'PAL8'
    | 'PAL4'
    | 'UNKNOWN';
  hasAlpha: boolean;
  rgbaPixels: Uint8ClampedArray;
  txdName?: string;
}

export interface TxdDictionaryData {
  textures: GtaTextureDefinition[];
  totalTextures: number;
}

export interface DffMaterial {
  index: number;
  color: { r: number; g: number; b: number; a: number };
  textureName?: string;
  maskName?: string;
}

export interface DffMaterialGroup {
  materialIndex: number;
  faceCount: number;
  indices: number[];
}

export interface DffGeometryData {
  vertices: Float32Array;
  normals?: Float32Array;
  uvs?: Float32Array;
  colors?: Float32Array;
  indices: Uint32Array;
  materials: DffMaterial[];
  materialGroups: DffMaterialGroup[];
  triangleCount: number;
  vertexCount: number;
  boundingBox: {
    min: { x: number; y: number; z: number };
    max: { x: number; y: number; z: number };
  };
}

export interface DffFrameData {
  right: { x: number; y: number; z: number };
  up: { x: number; y: number; z: number };
  at: { x: number; y: number; z: number };
  position: { x: number; y: number; z: number };
  parentIndex: number;
}

export interface DffAtomicData {
  frameIndex: number;
  geometryIndex: number;
}

export interface DffClumpData {
  geometries: DffGeometryData[];
  frames?: DffFrameData[];
  atomics?: DffAtomicData[];
  totalVertices: number;
  totalTriangles: number;
  totalMaterials: number;
}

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

export type GtaIndexPhase =
  'starting' | 'archives' | 'models' | 'placements' | 'cache' | 'complete' | 'error';

export interface GtaIndexProgress {
  phase: GtaIndexPhase;
  percent: number;
  message: string;
  current?: number;
  total?: number;
}

export interface IDEDiagnostic {
  filePath: string;
  lineNumber: number;
  lineContent: string;
  message: string;
  severity: 'warning' | 'error';
}

export interface IndexCatalogResult {
  totalModels: number;
  totalTxdCount: number;
  totalIplInstances: number;
  ideFilesParsed: number;
  duplicatesFound: number;
  imgArchivesLoaded: number;
  totalImgEntries: number;
  diagnostics: IDEDiagnostic[];
}
