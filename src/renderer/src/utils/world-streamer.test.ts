import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { IplInstanceData } from '@sanmap/shared';
import { WorldStreamer } from './world-streamer';

describe('WorldStreamer', () => {
  it('updates shadow flags on already loaded world meshes', () => {
    const streamer = new WorldStreamer();
    const mesh = new THREE.Mesh();
    streamer.getWorldGroup().add(mesh);

    streamer.setShadowsEnabled(false);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.receiveShadow).toBe(false);

    streamer.setShadowsEnabled(true);
    expect(mesh.castShadow).toBe(true);
    expect(mesh.receiveShadow).toBe(true);
    streamer.clear();
  });

  it('targets every detailed world instance when full rendering is enabled', () => {
    const streamer = new WorldStreamer();
    streamer.setWorldInstances([
      {
        id: 100,
        modelName: 'building_a',
        interior: 0,
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        lodIndex: -1,
        sourceIplPath: 'test.ipl'
      },
      {
        id: 101,
        modelName: 'building_b',
        interior: 0,
        position: { x: 5000, y: 5000, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        lodIndex: -1,
        sourceIplPath: 'test.ipl'
      }
    ]);
    const loadDff = vi.fn(async () => null);

    const metrics = streamer.renderFullWorld(loadDff);

    expect(metrics.renderMode).toBe('full');
    expect(metrics.targetInstanceCount).toBe(2);
    expect(metrics.streamRadius).toBeNull();
    expect(metrics.maxActiveInstances).toBeNull();
    expect(loadDff).toHaveBeenCalledTimes(2);
    expect(loadDff).toHaveBeenCalledWith(100);
    expect(loadDff).toHaveBeenCalledWith(101);
    streamer.clear();
  });

  it('excludes cross-file IPL LOD targets from the default world stream', async () => {
    const instances: IplInstanceData[] = [
      {
        id: 100,
        modelName: 'detail',
        interior: 0,
        position: { x: 100, y: 100, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        lodIndex: 0,
        isLod: false,
        sourceIplPath: 'test_stream0.ipl'
      },
      {
        id: 101,
        modelName: 'coarse_shell',
        interior: 0,
        position: { x: 100, y: 100, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        lodIndex: -1,
        isLod: false,
        sourceIplPath: 'test.ipl'
      }
    ];
    const streamer = new WorldStreamer();

    expect(streamer.setWorldInstances(instances)).toBe(1);
    const metrics = await streamer.updateStreaming(new THREE.Vector3(0, 0, 0), 1, async () => null);

    expect(metrics.totalWorldInstanceCount).toBe(1);
    streamer.clear();
  });

  it('includes LOD targets when explicitly enabled', () => {
    const instances: IplInstanceData[] = [
      {
        id: 100,
        modelName: 'detail',
        interior: 0,
        position: { x: 100, y: 100, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        lodIndex: 0,
        sourceIplPath: 'test_stream0.ipl'
      },
      {
        id: 101,
        modelName: 'coarse_shell',
        interior: 0,
        position: { x: 100, y: 100, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        lodIndex: -1,
        sourceIplPath: 'test.ipl'
      }
    ];
    const streamer = new WorldStreamer();

    expect(streamer.setWorldInstances(instances, true)).toBe(2);
    expect(streamer.getMetrics().totalWorldInstanceCount).toBe(2);
    streamer.clear();
  });

  it('filters only matching standard world instances through removal records', async () => {
    const streamer = new WorldStreamer();
    streamer.setWorldInstances([
      {
        id: 1290,
        modelName: 'standard_building',
        interior: 0,
        position: { x: 100, y: 200, z: 10 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        lodIndex: -1,
        sourceIplPath: 'test.ipl'
      },
      {
        id: 1291,
        modelName: 'nearby_building',
        interior: 0,
        position: { x: 101, y: 200, z: 10 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        lodIndex: -1,
        sourceIplPath: 'test.ipl'
      }
    ]);
    streamer.setRemovedBuildings([
      {
        uuid: 'removed-1',
        modelId: 1290,
        position: { x: 100, y: 200, z: 10 },
        radius: 0.25
      }
    ]);
    const loadDff = vi.fn(async () => null);

    await streamer.updateStreaming(new THREE.Vector3(100, 10, -200), 10, loadDff);
    await Promise.resolve();

    expect(loadDff).toHaveBeenCalledTimes(1);
    expect(loadDff).toHaveBeenCalledWith(1291);
    streamer.clear();
  });
});
