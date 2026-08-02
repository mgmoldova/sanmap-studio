import * as THREE from 'three';
import {
  argbToThreeColor,
  DffClumpData,
  DffGeometryData,
  GtaTextureDefinition,
  IPCChannelMap,
  MapObjectData,
  normalizeMaterialOverrideForPawn,
  ObjectMaterialOverride,
  rgbaToArgb
} from '@sanmap/shared';

export interface RenderableDffAsset {
  modelId: number;
  txdName?: string;
  clumpData: DffClumpData;
  geometries: THREE.BufferGeometry[];
  textures: GtaTextureDefinition[];
}

export class DffAssetCache {
  private static assets = new Map<number, RenderableDffAsset>();
  private static pending = new Map<number, Promise<RenderableDffAsset | null>>();
  private static textures = new Map<string, THREE.DataTexture>();
  private static texturePromises = new Map<string, Promise<THREE.DataTexture | null>>();

  public static get(modelId: number): RenderableDffAsset | undefined {
    return this.assets.get(modelId);
  }

  public static async load(modelId: number): Promise<RenderableDffAsset | null> {
    const cached = this.assets.get(modelId);
    if (cached) return cached;

    const pending = this.pending.get(modelId);
    if (pending) return pending;

    const task = this.loadUncached(modelId).finally(() => {
      this.pending.delete(modelId);
    });
    this.pending.set(modelId, task);
    return task;
  }

  private static async loadUncached(modelId: number): Promise<RenderableDffAsset | null> {
    if (!window.sanMapApi) return null;

    const response = await window.sanMapApi.invoke('gta:loadDffModel', { modelId });
    if (!response.success || !response.clumpData) return null;

    const asset: RenderableDffAsset = {
      modelId,
      txdName: response.txdName,
      clumpData: response.clumpData,
      geometries: buildThreeGeometriesFromClump(response.clumpData),
      textures: response.textures ?? []
    };
    this.assets.set(modelId, asset);
    return asset;
  }

  public static getTextureByKey(
    txdName?: string,
    textureName?: string
  ): THREE.DataTexture | undefined {
    if (!txdName || !textureName) return undefined;
    const key = txdName.toLowerCase() + ':' + textureName.toLowerCase();
    return this.textures.get(key);
  }

  public static async loadCustomTexture(
    txdName: string,
    textureName: string
  ): Promise<THREE.DataTexture | null> {
    if (!txdName || !textureName) return null;
    const key = txdName.toLowerCase() + ':' + textureName.toLowerCase();
    const cached = this.textures.get(key);
    if (cached) return cached;

    const pending = this.texturePromises.get(key);
    if (pending) return pending;

    const task = (async () => {
      if (typeof window === 'undefined' || !window.sanMapApi) return null;
      try {
        const res = await window.sanMapApi.invoke('gta:loadTexturePreview', {
          txdName,
          textureName
        });
        if (res.success && res.rgbaPixels) {
          const texDef: GtaTextureDefinition = {
            txdName: res.txdName,
            textureName: res.textureName,
            width: res.width,
            height: res.height,
            depth: 32,
            format: (res.format as GtaTextureDefinition['format']) || 'UNKNOWN',
            hasAlpha: res.hasAlpha,
            rgbaPixels: new Uint8ClampedArray(res.rgbaPixels)
          };
          return this.getTexture(texDef);
        }
      } catch (err) {
        console.error('Failed to load custom texture:', err);
      }
      return null;
    })().finally(() => {
      this.texturePromises.delete(key);
    });

    this.texturePromises.set(key, task);
    return task;
  }

  public static getTexture(definition: GtaTextureDefinition): THREE.DataTexture {
    const key =
      (definition.txdName ?? '').toLowerCase() + ':' + definition.textureName.toLowerCase();
    const cached = this.textures.get(key);
    if (cached) return cached;

    const pixels = new Uint8Array(definition.rgbaPixels.length);
    pixels.set(definition.rgbaPixels);
    const texture = new THREE.DataTexture(
      pixels,
      definition.width,
      definition.height,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    texture.name = key;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.flipY = true;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;

    this.textures.set(key, texture);
    return texture;
  }

  public static clear(): void {
    for (const asset of this.assets.values()) {
      asset.geometries.forEach((geometry) => geometry.dispose());
    }
    for (const texture of this.textures.values()) {
      texture.dispose();
    }
    this.assets.clear();
    this.pending.clear();
    this.textures.clear();
    this.texturePromises.clear();
  }
}

export async function loadDffAsset(modelId: number): Promise<RenderableDffAsset | null> {
  return DffAssetCache.load(modelId);
}

export function getDefaultDffMaterialOverride(
  asset: RenderableDffAsset,
  slot: number
): ObjectMaterialOverride | undefined {
  const sourceMaterial = asset.clumpData.geometries
    .map((geometry) => geometry.materials[slot])
    .find((material) => material?.textureName?.trim());

  const textureName = sourceMaterial?.textureName?.trim();
  if (!sourceMaterial || !textureName) return undefined;

  const textureDefinition = asset.textures.find(
    (texture) => texture.textureName.toLowerCase() === textureName.toLowerCase()
  );
  const txdName = (textureDefinition?.txdName ?? asset.txdName ?? '').trim();
  if (!txdName) return undefined;

  return normalizeMaterialOverrideForPawn({
    slot,
    sourceModelId: asset.modelId,
    txdName,
    textureName,
    color: rgbaToArgb(
      sourceMaterial.color.r * 255,
      sourceMaterial.color.g * 255,
      sourceMaterial.color.b * 255,
      sourceMaterial.color.a * 255
    )
  });
}

export function buildThreeGeometriesFromClump(clump: DffClumpData): THREE.BufferGeometry[] {
  return clump.geometries.map((geometryData) => {
    const geometry = new THREE.BufferGeometry();
    const transformedPositions = new Float32Array(geometryData.vertexCount * 3);

    for (let index = 0; index < geometryData.vertexCount; index++) {
      transformedPositions[index * 3] = geometryData.vertices[index * 3];
      transformedPositions[index * 3 + 1] = geometryData.vertices[index * 3 + 2];
      transformedPositions[index * 3 + 2] = -geometryData.vertices[index * 3 + 1];
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(transformedPositions, 3));

    if (geometryData.normals && geometryData.normals.length === geometryData.vertexCount * 3) {
      const transformedNormals = new Float32Array(geometryData.vertexCount * 3);
      for (let index = 0; index < geometryData.vertexCount; index++) {
        transformedNormals[index * 3] = geometryData.normals[index * 3];
        transformedNormals[index * 3 + 1] = geometryData.normals[index * 3 + 2];
        transformedNormals[index * 3 + 2] = -geometryData.normals[index * 3 + 1];
      }
      geometry.setAttribute('normal', new THREE.BufferAttribute(transformedNormals, 3));
    } else {
      geometry.computeVertexNormals();
    }

    if (geometryData.uvs?.length === geometryData.vertexCount * 2) {
      geometry.setAttribute('uv', new THREE.BufferAttribute(geometryData.uvs, 2));
    }

    if (geometryData.colors?.length === geometryData.vertexCount * 4) {
      const colors = new Float32Array(geometryData.vertexCount * 3);
      for (let index = 0; index < geometryData.vertexCount; index++) {
        colors[index * 3] = geometryData.colors[index * 4];
        colors[index * 3 + 1] = geometryData.colors[index * 4 + 1];
        colors[index * 3 + 2] = geometryData.colors[index * 4 + 2];
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }

    geometry.setIndex(new THREE.BufferAttribute(geometryData.indices, 1));

    let groupOffset = 0;
    for (const group of geometryData.materialGroups) {
      geometry.addGroup(groupOffset, group.indices.length, group.materialIndex);
      groupOffset += group.indices.length;
    }

    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  });
}

function createMaterials(
  geometryData: DffGeometryData,
  textures: GtaTextureDefinition[],
  debugView: boolean,
  objectData: MapObjectData | undefined,
  sourceModelId: number,
  sourceTxdName?: string
): THREE.Material[] {
  const textureMap = new Map(
    textures.map((texture) => [texture.textureName.toLowerCase(), texture] as const)
  );
  const highestGroupIndex = geometryData.materialGroups.reduce(
    (highest, group) => Math.max(highest, group.materialIndex),
    0
  );
  const materialCount = Math.max(geometryData.materials.length, highestGroupIndex + 1, 1);
  const materials: THREE.Material[] = [];

  for (let slotIndex = 0; slotIndex < materialCount; slotIndex++) {
    const source = geometryData.materials[slotIndex];
    const textureDefinition = source?.textureName
      ? textureMap.get(source.textureName.toLowerCase())
      : undefined;
    const materialColor = source?.color ?? { r: 1, g: 1, b: 1, a: 1 };
    const baseMaterialOverride: ObjectMaterialOverride = normalizeMaterialOverrideForPawn({
      slot: slotIndex,
      sourceModelId,
      txdName: textureDefinition?.txdName ?? sourceTxdName ?? '',
      textureName: source?.textureName ?? textureDefinition?.textureName ?? '',
      color: rgbaToArgb(
        materialColor.r * 255,
        materialColor.g * 255,
        materialColor.b * 255,
        materialColor.a * 255
      )
    });

    if (debugView) {
      const debugMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setHSL((slotIndex * 0.11) % 1, 0.85, 0.5),
        side: THREE.DoubleSide
      });
      debugMaterial.userData.baseMaterialOverride = baseMaterialOverride;
      materials.push(debugMaterial);
      continue;
    }

    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(materialColor.r, materialColor.g, materialColor.b),
      map: textureDefinition ? DffAssetCache.getTexture(textureDefinition) : null,
      vertexColors: Boolean(geometryData.colors),
      roughness: 0.82,
      metalness: 0,
      side: THREE.FrontSide,
      transparent: materialColor.a < 0.99,
      opacity: materialColor.a,
      alphaTest: textureDefinition?.hasAlpha ? 0.08 : 0
    });

    material.userData = {
      baseMap: material.map,
      baseColor: material.color.getHex(),
      baseOpacity: material.opacity,
      baseTransparent: material.transparent,
      baseMaterialOverride
    };

    const override = objectData?.materials?.[slotIndex];
    if (override) {
      const { r, g, b, opacity, transparent } = argbToThreeColor(override.color);
      material.color.setRGB(r, g, b);
      material.opacity = opacity;
      material.transparent = transparent;

      if (override.txdName && override.textureName) {
        const sig = `${override.txdName.toLowerCase()}:${override.textureName.toLowerCase()}`;
        material.userData.overrideTextureSignature = sig;
        const cachedTex = DffAssetCache.getTextureByKey(override.txdName, override.textureName);
        if (cachedTex) {
          material.map = cachedTex;
        } else {
          DffAssetCache.loadCustomTexture(override.txdName, override.textureName).then(
            (loadedTex) => {
              if (loadedTex && material.userData.overrideTextureSignature === sig) {
                material.map = loadedTex;
                material.needsUpdate = true;
              }
            }
          );
        }
      }
    }

    materials.push(material);
  }

  return materials;
}

export function createDffObject(
  asset: RenderableDffAsset,
  debugView = false,
  objectData?: MapObjectData,
  shadowsEnabled = true
): THREE.Object3D {
  const atomicBindings = asset.clumpData.atomics?.filter(
    (atomic) => atomic.geometryIndex >= 0 && atomic.geometryIndex < asset.geometries.length
  );
  const bindings = atomicBindings?.length
    ? atomicBindings
    : asset.geometries.map((_, geometryIndex) => ({ geometryIndex, frameIndex: -1 }));
  const frameWorldMatrices = buildFrameWorldMatrices(asset.clumpData);

  const meshes = bindings.map(({ geometryIndex, frameIndex }) => {
    const geometry = asset.geometries[geometryIndex];
    const geometryData = asset.clumpData.geometries[geometryIndex];
    const materials = createMaterials(
      geometryData,
      asset.textures,
      debugView,
      objectData,
      asset.modelId,
      asset.txdName
    );
    const mesh = new THREE.Mesh(geometry, materials.length === 1 ? materials[0] : materials);
    const frameMatrix = frameWorldMatrices[frameIndex];
    if (frameMatrix) mesh.applyMatrix4(frameMatrix);
    mesh.castShadow = shadowsEnabled;
    mesh.receiveShadow = shadowsEnabled;
    return mesh;
  });

  const hasAtomicFrameTransform = bindings.some(
    ({ frameIndex }) => frameIndex >= 0 && frameIndex < frameWorldMatrices.length
  );
  if (meshes.length === 1 && !hasAtomicFrameTransform) return meshes[0];

  const group = new THREE.Group();
  meshes.forEach((mesh) => group.add(mesh));
  return group;
}

export function setObjectShadowsEnabled(object: THREE.Object3D, enabled: boolean): void {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = enabled;
    child.receiveShadow = enabled;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      material.needsUpdate = true;
    });
  });
}

function buildFrameWorldMatrices(clump: DffClumpData): THREE.Matrix4[] {
  const frames = clump.frames ?? [];
  if (frames.length === 0) return [];

  const gtaLocalMatrices = frames.map((frame) =>
    new THREE.Matrix4().set(
      frame.right.x,
      frame.up.x,
      frame.at.x,
      frame.position.x,
      frame.right.y,
      frame.up.y,
      frame.at.y,
      frame.position.y,
      frame.right.z,
      frame.up.z,
      frame.at.z,
      frame.position.z,
      0,
      0,
      0,
      1
    )
  );
  const gtaWorldMatrices: Array<THREE.Matrix4 | undefined> = new Array(frames.length);
  const resolving = new Set<number>();

  const resolveWorld = (index: number): THREE.Matrix4 => {
    const cached = gtaWorldMatrices[index];
    if (cached) return cached;
    const frame = frames[index];
    if (!frame || resolving.has(index)) return new THREE.Matrix4();
    resolving.add(index);
    const local = gtaLocalMatrices[index];
    const world =
      frame.parentIndex >= 0 && frame.parentIndex < frames.length
        ? resolveWorld(frame.parentIndex).clone().multiply(local)
        : local.clone();
    resolving.delete(index);
    gtaWorldMatrices[index] = world;
    return world;
  };

  const gtaToThree = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const threeToGta = gtaToThree.clone().invert();
  return frames.map((_, index) =>
    gtaToThree.clone().multiply(resolveWorld(index)).multiply(threeToGta)
  );
}

export type GtaModelAssetResponse = IPCChannelMap['gta:loadDffModel']['response'];
