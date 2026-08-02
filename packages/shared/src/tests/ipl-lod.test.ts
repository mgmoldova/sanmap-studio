import { describe, expect, it } from 'vitest';
import { IplInstanceData, markWorldLodInstances } from '@sanmap/shared';

const instance = (
  id: number,
  modelName: string,
  sourceIplPath: string,
  lodIndex = -1
): IplInstanceData => ({
  id,
  modelName,
  interior: 0,
  position: { x: id, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0, w: 1 },
  lodIndex,
  sourceIplPath
});

describe('GTA world LOD family resolution', () => {
  it('resolves stream lodIndex against the matching base text IPL', () => {
    const baseDetail = instance(100, 'base_detail', 'DATA\\MAPS\\country\\countN2.IPL');
    const baseLod = instance(101, 'coarse_shell', 'DATA\\MAPS\\country\\countN2.IPL');
    const streamDetail = instance(200, 'stream_detail', 'countn2_stream1.ipl', 1);
    // Cache v4 incorrectly marked stream-local indexes. Recompute instead of
    // preserving that stale flag.
    streamDetail.isLod = true;

    const marked = markWorldLodInstances([baseDetail, baseLod, streamDetail]);

    expect(marked.find((entry) => entry.id === 100)?.isLod).toBe(false);
    expect(marked.find((entry) => entry.id === 101)?.isLod).toBe(true);
    expect(marked.find((entry) => entry.id === 200)?.isLod).toBe(false);
  });

  it('keeps text IPL references local to their own source array', () => {
    const detail = instance(300, 'detail', 'DATA\\MAPS\\LA\\LAn.IPL', 1);
    const lod = instance(301, 'coarse_shell', 'DATA\\MAPS\\LA\\LAn.IPL');

    const marked = markWorldLodInstances([detail, lod]);

    expect(marked[0].isLod).toBe(false);
    expect(marked[1].isLod).toBe(true);
  });

  it('also rejects explicit GTA LOD model names without a surviving reference', () => {
    const marked = markWorldLodInstances([
      instance(400, 'des_damlodbit04', 'DATA\\MAPS\\country\\countN2.IPL'),
      instance(401, 'LODroads01', 'DATA\\MAPS\\LA\\LAn.IPL'),
      instance(402, 'regular_road', 'DATA\\MAPS\\LA\\LAn.IPL')
    ]);

    expect(marked.map((entry) => entry.isLod)).toEqual([true, true, false]);
  });
});
