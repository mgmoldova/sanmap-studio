import * as THREE from 'three';
import { buildThreeGeometriesFromClump, createDffObject } from './dff-converter';
import { DffClumpData, GtaTextureDefinition } from '@sanmap/shared';

// Bounded LRU Cache for rendered model thumbnail DataURLs (max 300 entries)
class ThumbnailCache {
  private static MAX_ENTRIES = 300;
  private static cache = new Map<number, string>(); // modelId -> DataURL

  public static get(modelId: number): string | undefined {
    if (!this.cache.has(modelId)) return undefined;
    const val = this.cache.get(modelId)!;
    this.cache.delete(modelId);
    this.cache.set(modelId, val);
    return val;
  }

  public static set(modelId: number, dataUrl: string): void {
    if (this.cache.has(modelId)) {
      this.cache.delete(modelId);
    } else if (this.cache.size >= this.MAX_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) this.cache.delete(oldestKey);
    }
    this.cache.set(modelId, dataUrl);
  }

  public static has(modelId: number): boolean {
    return this.cache.has(modelId);
  }
}

export { ThumbnailCache };

export type ThumbnailCallback = (modelId: number, dataUrl: string | null) => void;

interface QueueItem {
  modelId: number;
  clumpData: DffClumpData;
  textures: GtaTextureDefinition[];
  callback: ThumbnailCallback;
}

class OffscreenThumbnailQueue {
  private queue: QueueItem[] = [];
  private isProcessing = false;
  private cancelledIds = new Set<number>();

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private canvas: HTMLCanvasElement | null = null;

  private initOffscreen(): void {
    if (this.renderer) return;

    this.canvas = document.createElement('canvas');
    this.canvas.width = 128;
    this.canvas.height = 128;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true
    });
    this.renderer.setSize(128, 128);
    this.renderer.setPixelRatio(1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x18181c);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    this.scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
    dirLight.position.set(10, 20, 15);
    this.scene.add(dirLight);
  }

  public enqueue(
    modelId: number,
    clumpData: DffClumpData,
    textures: GtaTextureDefinition[],
    callback: ThumbnailCallback
  ): void {
    if (ThumbnailCache.has(modelId)) {
      callback(modelId, ThumbnailCache.get(modelId)!);
      return;
    }

    this.cancelledIds.delete(modelId);
    this.queue.push({ modelId, clumpData, textures, callback });
    this.processNext();
  }

  public cancel(modelId: number): void {
    this.cancelledIds.add(modelId);
    this.queue = this.queue.filter((item) => item.modelId !== modelId);
  }

  private async processNext(): Promise<void> {
    if (this.isProcessing || this.queue.length === 0) return;
    this.isProcessing = true;

    this.initOffscreen();

    const item = this.queue.shift();
    if (!item) {
      this.isProcessing = false;
      return;
    }

    if (this.cancelledIds.has(item.modelId)) {
      this.isProcessing = false;
      this.processNext();
      return;
    }

    try {
      const dataUrl = this.renderThumbnail(item.modelId, item.clumpData, item.textures);
      if (dataUrl) {
        ThumbnailCache.set(item.modelId, dataUrl);
        item.callback(item.modelId, dataUrl);
      } else {
        item.callback(item.modelId, null);
      }
    } catch (err) {
      console.error(`Failed to generate thumbnail for model ${item.modelId}:`, err);
      item.callback(item.modelId, null);
    } finally {
      this.isProcessing = false;
      setTimeout(() => this.processNext(), 5);
    }
  }

  private renderThumbnail(
    modelId: number,
    clumpData: DffClumpData,
    textures: GtaTextureDefinition[]
  ): string | null {
    if (!this.renderer || !this.scene || !this.camera) return null;

    const geometries = buildThreeGeometriesFromClump(clumpData);
    if (geometries.length === 0) return null;

    const group = createDffObject({ modelId, clumpData, geometries, textures });

    this.scene.add(group);

    // 1. Calculate Bounding Box
    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    const maxDim = Math.max(size.x, size.y, size.z, 0.5);
    const fov = this.camera.fov * (Math.PI / 180);
    const distance = Math.abs(maxDim / Math.sin(fov / 2)) * 1.3;

    // 2. Position Camera Isometric Angle
    this.camera.position.set(
      center.x + distance * 0.7,
      center.y + distance * 0.7,
      center.z + distance * 0.7
    );
    this.camera.lookAt(center);
    this.camera.updateProjectionMatrix();

    // 3. Render Offscreen
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');

    // 4. Dispose Three.js Resources
    this.scene.remove(group);
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material.dispose();
        }
      }
    });

    return dataUrl;
  }
}

export const thumbnailQueue = new OffscreenThumbnailQueue();
