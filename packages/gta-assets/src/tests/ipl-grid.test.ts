import { describe, it, expect } from 'vitest';
import { parseBinaryIplBuffer, parseIplContent } from '../ipl-parser';
import { SpatialGrid } from '../spatial-grid';

describe('IPL File Parser & Spatial Grid Partitioning Engine', () => {
  it('should parse inst section from IPL content with position and quaternions', () => {
    const rawIpl = `
# IPL File Header
inst
1337, sw_house, 0, 1429.3, -1914.7, 1228.5, 0.0, 0.0, 0.7071, 0.7071, -1
19450, a51_base, 0, 100.0, 200.0, 15.0, 0.0, 0.0, 0.0, 1.0, 5
end
`;

    const res = parseIplContent(rawIpl, 'gta3.ipl');
    expect(res.totalParsed).toBe(2);

    const inst1 = res.instances[0];
    expect(inst1.id).toBe(1337);
    expect(inst1.modelName).toBe('sw_house');
    expect(inst1.position.x).toBeCloseTo(1429.3);
    expect(inst1.position.y).toBeCloseTo(-1914.7);
    expect(inst1.rotation.z).toBeCloseTo(0.7071);

    const inst2 = res.instances[1];
    expect(inst2.id).toBe(19450);
    expect(inst2.lodIndex).toBe(5);
  });

  it('marks IPL instances referenced as LOD targets', () => {
    const result = parseIplContent(`
inst
100, detail_a, 0, 0, 0, 0, 0, 0, 0, 1, 2
101, detail_b, 0, 1, 0, 0, 0, 0, 0, 1, -1
102, lod_shell, 0, 0, 0, 0, 0, 0, 0, 1, -1
end
`);

    expect(result.instances).toHaveLength(3);
    expect(result.instances[0].isLod).toBe(false);
    expect(result.instances[1].isLod).toBe(false);
    expect(result.instances[2].isLod).toBe(true);
  });

  it('should parse binary bnry stream IPL instances', () => {
    const buffer = new Uint8Array(64 + 40);
    buffer.set([0x62, 0x6e, 0x72, 0x79]);
    const view = new DataView(buffer.buffer);
    view.setUint32(4, 1, true);
    view.setUint32(28, 64, true);

    const entryOffset = 64;
    view.setFloat32(entryOffset, 1429.3, true);
    view.setFloat32(entryOffset + 4, -1914.7, true);
    view.setFloat32(entryOffset + 8, 20.5, true);
    view.setFloat32(entryOffset + 24, 1, true);
    view.setInt32(entryOffset + 28, 1337, true);
    view.setInt32(entryOffset + 32, 0, true);
    view.setUint32(entryOffset + 36, 0xffffffff, true);

    const result = parseBinaryIplBuffer(buffer, 'lae_stream0.ipl');
    expect(result.totalParsed).toBe(1);
    const instance = result.instances[0];
    expect(instance.id).toBe(1337);
    expect(instance.position.x).toBeCloseTo(1429.3);
    expect(instance.position.y).toBeCloseTo(-1914.7);
    expect(instance.rotation.w).toBe(1);
    expect(instance.lodIndex).toBe(-1);
  });

  it('should partition instances into spatial grid and query by radius', () => {
    const grid = new SpatialGrid(250);
    const iplResult = parseIplContent(`
inst
1, obj_near, 0, 100.0, 100.0, 10.0, 0,0,0,1, -1
2, obj_far, 0, 2000.0, 2000.0, 10.0, 0,0,0,1, -1
end
`);

    grid.insertBatch(iplResult.instances);

    const nearQuery = grid.queryRadius(100, 100, 300);
    expect(nearQuery.length).toBe(1);
    expect(nearQuery[0].id).toBe(1);

    const wideQuery = grid.queryRadius(0, 0, 3000);
    expect(wideQuery.length).toBe(2);
  });
});
