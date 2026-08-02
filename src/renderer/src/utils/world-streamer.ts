import * as THREE from 'three';
import { IplInstanceData, markWorldLodInstances, RemovedBuildingData } from '@sanmap/shared';
import { SpatialGrid } from './spatial-grid';
import { createDffObject, RenderableDffAsset, setObjectShadowsEnabled } from './dff-converter';
import { gtaPositionToThree, gtaQuaternionToThree, threePositionToGta } from './gta-transform';
import { applyViewportDisplayMode } from './viewport-display-mode';
import { ViewportDisplayMode } from '../store/useEditorStore';

export interface WorldStreamerMetrics {
  loadedInstanceCount: number;
  totalWorldInstanceCount: number;
  targetInstanceCount: number;
  pendingInstanceCount: number;
  failedInstanceCount: number;
  renderMode: 'full' | 'limited';
  streamRadius: number | null;
  maxActiveInstances: number | null;
  isStreamingActive: boolean;
}

type LoadDffFn = (modelId: number) => Promise<RenderableDffAsset | null>;

interface PendingWorldLoad {
  key: string;
  inst: IplInstanceData;
  loadDffFn: LoadDffFn;
  generation: number;
}

export class WorldStreamer {
  private spatialGrid: SpatialGrid;
  private allInstancesMap: Map<string, IplInstanceData>;
  private activeMeshes: Map<string, THREE.Object3D>;
  private pendingMeshes: Map<string, number>;
  private failedMeshes: Set<string>;
  private desiredKeys: Set<string>;
  private generation: number;
  private loadQueue: PendingWorldLoad[];
  private activeLoadCount: number;
  private readonly maxConcurrentLoads = 8;
  private worldGroup: THREE.Group;
  private defaultMaxActiveInstances: number;
  private renderMode: 'full' | 'limited';
  private streamRadius: number | null;
  private maxActiveInstances: number | null;
  private removedBuildings: RemovedBuildingData[];
  private shadowsEnabled: boolean;
  private viewportDisplayMode: ViewportDisplayMode;

  constructor(maxActiveInstances = 3000) {
    this.spatialGrid = new SpatialGrid(250);
    this.allInstancesMap = new Map();
    this.activeMeshes = new Map();
    this.pendingMeshes = new Map();
    this.failedMeshes = new Set();
    this.desiredKeys = new Set();
    this.generation = 0;
    this.loadQueue = [];
    this.activeLoadCount = 0;
    this.worldGroup = new THREE.Group();
    this.worldGroup.name = 'GTA_SA_World_Background';
    this.defaultMaxActiveInstances = maxActiveInstances;
    this.renderMode = 'full';
    this.streamRadius = null;
    this.maxActiveInstances = null;
    this.removedBuildings = [];
    this.shadowsEnabled = true;
    this.viewportDisplayMode = 'shaded';
  }

  public getWorldGroup(): THREE.Group {
    return this.worldGroup;
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.shadowsEnabled = enabled;
    setObjectShadowsEnabled(this.worldGroup, enabled);
  }

  public setViewportDisplayMode(mode: ViewportDisplayMode): void {
    this.viewportDisplayMode = mode;
    applyViewportDisplayMode(this.worldGroup, mode);
  }

  private getInstanceKey(inst: IplInstanceData): string {
    return [inst.sourceIplPath, inst.id, inst.position.x, inst.position.y, inst.position.z].join(
      '|'
    );
  }

  public setWorldInstances(instances: IplInstanceData[], includeLods = false): number {
    this.clear();

    // Recompute at runtime as well so old/in-memory catalogs have authoritative LOD flags.
    const markedInstances = markWorldLodInstances(instances);
    const visibleInstances = includeLods
      ? markedInstances
      : markedInstances.filter((instance) => !instance.isLod);
    for (const inst of visibleInstances) {
      const key = this.getInstanceKey(inst);
      if (this.allInstancesMap.has(key)) continue;
      this.allInstancesMap.set(key, inst);
      this.spatialGrid.insert(inst);
    }
    return this.allInstancesMap.size;
  }

  public setRemovedBuildings(removals: RemovedBuildingData[]): void {
    this.removedBuildings = removals;
    this.generation++;
    this.pendingMeshes.clear();
    this.failedMeshes.clear();
    this.desiredKeys.clear();
    this.loadQueue = [];

    this.activeMeshes.forEach((mesh, key) => {
      const instance = this.allInstancesMap.get(key);
      if (!instance || !this.isInstanceRemoved(instance)) return;
      this.disposeWorldObject(mesh);
      this.activeMeshes.delete(key);
    });
  }

  private isInstanceRemoved(instance: IplInstanceData): boolean {
    return this.removedBuildings.some(
      (removal) =>
        (removal.modelId === -1 || removal.modelId === instance.id) &&
        Math.hypot(
          removal.position.x - instance.position.x,
          removal.position.y - instance.position.y,
          removal.position.z - instance.position.z
        ) <= removal.radius
    );
  }

  private disposeWorldObject(object: THREE.Object3D): void {
    this.worldGroup.remove(object);
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => material.dispose());
    });
  }

  public clear(): void {
    this.generation++;
    this.pendingMeshes.clear();
    this.failedMeshes.clear();
    this.desiredKeys.clear();
    this.loadQueue = [];
    this.spatialGrid.clear();
    this.allInstancesMap.clear();

    this.activeMeshes.forEach((mesh) => this.disposeWorldObject(mesh));
    this.activeMeshes.clear();
    this.renderMode = 'full';
    this.streamRadius = null;
    this.maxActiveInstances = null;
  }

  public getMetrics(): WorldStreamerMetrics {
    let totalWorldInstanceCount = 0;
    this.allInstancesMap.forEach((instance) => {
      if (!this.isInstanceRemoved(instance)) totalWorldInstanceCount++;
    });

    return {
      loadedInstanceCount: this.activeMeshes.size,
      totalWorldInstanceCount,
      targetInstanceCount: this.desiredKeys.size,
      pendingInstanceCount: this.pendingMeshes.size,
      failedInstanceCount: this.failedMeshes.size,
      renderMode: this.renderMode,
      streamRadius: this.streamRadius,
      maxActiveInstances: this.maxActiveInstances,
      isStreamingActive: this.pendingMeshes.size > 0
    };
  }

  /**
   * Makes every detailed IPL instance part of the active world. Three.js keeps
   * per-object frustum culling enabled, so objects outside the camera do not draw.
   */
  public renderFullWorld(loadDffFn: LoadDffFn): WorldStreamerMetrics {
    this.renderMode = 'full';
    this.streamRadius = null;
    this.maxActiveInstances = null;
    this.updateDesiredInstances(
      Array.from(this.allInstancesMap.values()).filter(
        (instance) => !this.isInstanceRemoved(instance)
      ),
      loadDffFn
    );
    return this.getMetrics();
  }

  /**
   * Called on camera movement when the optional weak-PC limits are enabled.
   */
  public async updateStreaming(
    cameraPos: THREE.Vector3,
    streamRadiusMeters: number,
    loadDffFn: LoadDffFn,
    maxActiveInstances = this.defaultMaxActiveInstances
  ): Promise<WorldStreamerMetrics> {
    this.renderMode = 'limited';
    this.streamRadius = streamRadiusMeters;
    this.maxActiveInstances = maxActiveInstances;
    const gtaCameraPos = threePositionToGta(cameraPos);
    const nearby = this.spatialGrid
      .queryRadius(gtaCameraPos.x, gtaCameraPos.y, streamRadiusMeters)
      .filter((instance) => !this.isInstanceRemoved(instance));

    const budgetedNearby = nearby
      .sort((a, b) => {
        const aDistance = Math.hypot(a.position.x - gtaCameraPos.x, a.position.y - gtaCameraPos.y);
        const bDistance = Math.hypot(b.position.x - gtaCameraPos.x, b.position.y - gtaCameraPos.y);
        return aDistance - bDistance;
      })
      .slice(0, maxActiveInstances);

    this.updateDesiredInstances(budgetedNearby, loadDffFn);

    const keysToEvict: string[] = [];
    this.activeMeshes.forEach((_, key) => {
      if (!this.desiredKeys.has(key)) keysToEvict.push(key);
    });
    for (const key of keysToEvict) {
      const mesh = this.activeMeshes.get(key);
      if (!mesh) continue;
      this.disposeWorldObject(mesh);
      this.activeMeshes.delete(key);
    }

    return this.getMetrics();
  }

  private updateDesiredInstances(instances: IplInstanceData[], loadDffFn: LoadDffFn): void {
    const nextDesiredKeys = new Set(instances.map((instance) => this.getInstanceKey(instance)));
    this.desiredKeys = nextDesiredKeys;

    this.loadQueue = this.loadQueue.filter((task) => {
      if (nextDesiredKeys.has(task.key)) return true;
      if (this.pendingMeshes.get(task.key) === task.generation) {
        this.pendingMeshes.delete(task.key);
      }
      return false;
    });

    const generation = this.generation;
    for (const inst of instances) {
      const key = this.getInstanceKey(inst);
      if (this.activeMeshes.has(key) || this.pendingMeshes.has(key) || this.failedMeshes.has(key)) {
        continue;
      }
      this.pendingMeshes.set(key, generation);
      this.loadQueue.push({ key, inst, loadDffFn, generation });
    }
    this.pumpLoadQueue();
  }

  private pumpLoadQueue(): void {
    while (this.activeLoadCount < this.maxConcurrentLoads && this.loadQueue.length > 0) {
      const task = this.loadQueue.shift()!;
      if (task.generation !== this.generation) {
        if (this.pendingMeshes.get(task.key) === task.generation) {
          this.pendingMeshes.delete(task.key);
        }
        continue;
      }

      this.activeLoadCount++;
      void this.spawnWorldInstance(task.key, task.inst, task.loadDffFn, task.generation).finally(
        () => {
          this.activeLoadCount--;
          this.pumpLoadQueue();
        }
      );
    }
  }

  private async spawnWorldInstance(
    key: string,
    inst: IplInstanceData,
    loadDffFn: LoadDffFn,
    generation: number
  ): Promise<void> {
    let failed = false;
    try {
      if (this.isInstanceRemoved(inst)) return;
      const asset = await loadDffFn(inst.id);
      if (generation !== this.generation || !this.desiredKeys.has(key)) return;
      if (!asset || asset.geometries.length === 0 || this.isInstanceRemoved(inst)) {
        failed = true;
        return;
      }

      const container = createDffObject(asset, false, undefined, this.shadowsEnabled);
      container.name = `World_${inst.modelName}_${inst.id}`;
      container.userData = { isWorldBackground: true, selectable: false, worldInstance: inst };
      container.traverse((child) => {
        child.userData = {
          ...child.userData,
          isWorldBackground: true,
          selectable: false,
          worldInstance: inst
        };
      });

      container.position.copy(gtaPositionToThree(inst.position));
      container.quaternion.copy(gtaQuaternionToThree(inst.rotation));
      applyViewportDisplayMode(container, this.viewportDisplayMode);

      this.worldGroup.add(container);
      this.activeMeshes.set(key, container);
    } catch (err) {
      failed = generation === this.generation && this.desiredKeys.has(key);
      console.error('Failed to load world instance model ' + inst.id + ':', err);
    } finally {
      if (failed) this.failedMeshes.add(key);
      if (this.pendingMeshes.get(key) === generation) {
        this.pendingMeshes.delete(key);
      }
    }
  }
}

export const worldStreamer = new WorldStreamer();
