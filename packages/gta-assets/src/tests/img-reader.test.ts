import { describe, it, expect, afterEach } from 'vitest';
import { promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { ImgArchiveV2 } from '../img-reader';
import { ImgArchiveManager } from '../img-manager';
import { ModelCatalogManager } from '../catalog-manager';

const SECTOR_SIZE = 2048;

/**
 * Creates a valid synthetic GTA SA RenderWare IMG v2 binary archive buffer in memory.
 */
function createSyntheticImgBuffer(entries: { name: string; content: string }[]): Buffer {
  const numEntries = entries.length;
  const dirSizeBytes = numEntries * 32;
  const headerAndDirBytes = 8 + dirSizeBytes;
  const headerSectors = Math.ceil(headerAndDirBytes / SECTOR_SIZE);

  let totalSectors = headerSectors;
  const entryLayouts: {
    name: string;
    content: Buffer;
    sectorOffset: number;
    sectorSize: number;
  }[] = [];

  for (const item of entries) {
    const contentBuf = Buffer.from(item.content, 'utf-8');
    const sectorSize = Math.max(1, Math.ceil(contentBuf.length / SECTOR_SIZE));
    const sectorOffset = totalSectors;

    entryLayouts.push({
      name: item.name,
      content: contentBuf,
      sectorOffset,
      sectorSize
    });

    totalSectors += sectorSize;
  }

  const archiveBuffer = Buffer.alloc(totalSectors * SECTOR_SIZE);

  // Write Magic VER2
  archiveBuffer.write('VER2', 0, 4, 'ascii');
  archiveBuffer.writeUInt32LE(numEntries, 4);

  // Write Directory
  entryLayouts.forEach((e, idx) => {
    const dirOffset = 8 + idx * 32;
    archiveBuffer.writeUInt32LE(e.sectorOffset, dirOffset);
    archiveBuffer.writeUInt16LE(e.sectorSize, dirOffset + 4);
    archiveBuffer.writeUInt16LE(0, dirOffset + 6); // padding/size2

    // Write name (24 bytes)
    const nameBuf = Buffer.alloc(24);
    nameBuf.write(e.name, 0, 'ascii');
    nameBuf.copy(archiveBuffer, dirOffset + 8);

    // Write data payload into sector
    e.content.copy(archiveBuffer, e.sectorOffset * SECTOR_SIZE);
  });

  return archiveBuffer;
}

describe('GTA SA IMG Archive Reader & Manager', () => {
  const tempFiles: string[] = [];

  afterEach(async () => {
    for (const f of tempFiles) {
      try {
        await fs.unlink(f);
      } catch {
        // Ignore cleanup errors
      }
    }
    tempFiles.length = 0;
  });

  it('should parse synthetic IMG v2 header and directory list', async () => {
    const syntheticBuffer = createSyntheticImgBuffer([
      { name: 'trashcan01.dff', content: 'DFF_BINARY_DATA_PAYLOAD_1337' },
      { name: 'trash_txd.txd', content: 'TXD_TEXTURE_DATA_PAYLOAD_1337' },
      { name: 'san_map.col', content: 'COLLISION_MESH_DATA' }
    ]);

    const tempPath = join(tmpdir(), `test_archive_${Date.now()}.img`);
    await fs.writeFile(tempPath, syntheticBuffer);
    tempFiles.push(tempPath);

    const archive = await ImgArchiveV2.open(tempPath);

    expect(archive.archiveName).toContain('test_archive_');
    const entries = archive.listEntries();
    expect(entries.length).toBe(3);

    expect(archive.has('trashcan01.dff')).toBe(true);
    expect(archive.has('TRASH_TXD.TXD')).toBe(true); // Case-insensitive
    expect(archive.has('san_map.col')).toBe(true);

    const dffEntry = archive.getEntry('trashcan01.dff');
    expect(dffEntry).toBeDefined();
    expect(dffEntry?.extension).toBe('dff');

    await archive.close();
  });

  it('should read individual file entries directly into memory without unpacking all', async () => {
    const syntheticBuffer = createSyntheticImgBuffer([
      { name: 'model_box.dff', content: 'RW_3D_MESH_HEADER_BOX' },
      { name: 'model_box.txd', content: 'RW_TEXTURE_HEADER_BOX' }
    ]);

    const tempPath = join(tmpdir(), `test_read_${Date.now()}.img`);
    await fs.writeFile(tempPath, syntheticBuffer);
    tempFiles.push(tempPath);

    const archive = await ImgArchiveV2.open(tempPath);

    const dffArrayBuf = await archive.read('model_box.dff');
    const textDecoder = new TextDecoder('utf-8');
    const decodedText = textDecoder.decode(dffArrayBuf);

    expect(decodedText).toContain('RW_3D_MESH_HEADER_BOX');

    await archive.close();
  });

  it('should reject corrupted header or out-of-bounds requests safely', async () => {
    // 1. Corrupted magic header
    const badMagicBuffer = Buffer.alloc(2048);
    badMagicBuffer.write('BADM', 0, 4, 'ascii');
    badMagicBuffer.writeUInt32LE(1, 4);

    const tempPathBad = join(tmpdir(), `test_bad_${Date.now()}.img`);
    await fs.writeFile(tempPathBad, badMagicBuffer);
    tempFiles.push(tempPathBad);

    await expect(ImgArchiveV2.open(tempPathBad)).rejects.toThrow('Invalid IMG magic header');

    // 2. Reading missing entry
    const validBuf = createSyntheticImgBuffer([{ name: 'existing.dff', content: 'DATA' }]);
    const tempPathValid = join(tmpdir(), `test_missing_${Date.now()}.img`);
    await fs.writeFile(tempPathValid, validBuf);
    tempFiles.push(tempPathValid);

    const validArchive = await ImgArchiveV2.open(tempPathValid);
    await expect(validArchive.read('non_existent.dff')).rejects.toThrow('not found');
    await validArchive.close();
  });

  it('should support ImgArchiveManager with multi-archive resource lookup', async () => {
    const img1Buf = createSyntheticImgBuffer([{ name: 'house01.dff', content: 'HOUSE_DFF' }]);
    const img2Buf = createSyntheticImgBuffer([{ name: 'house01.txd', content: 'HOUSE_TXD' }]);

    const path1 = join(tmpdir(), `test_gta3_${Date.now()}.img`);
    const path2 = join(tmpdir(), `test_int_${Date.now()}.img`);

    await fs.writeFile(path1, img1Buf);
    await fs.writeFile(path2, img2Buf);
    tempFiles.push(path1, path2);

    const manager = new ImgArchiveManager();
    await manager.loadArchive(path1);
    await manager.loadArchive(path2);

    expect(manager.archiveCount).toBe(2);
    expect(manager.totalEntriesCount).toBe(2);

    const status = manager.getModelResourceStatus('house01', 'house01');
    expect(status.dffFound).toBe(true);
    expect(status.txdFound).toBe(true);
    expect(status.dffArchive).toContain('test_gta3_');
    expect(status.txdArchive).toContain('test_int_');

    await manager.closeAll();
  });

  it('should discover the standard SA-MP archive inside the SAMP directory', async () => {
    const basePath = join(tmpdir(), `test_catalog_gta3_${Date.now()}.img`);
    const sampPath = join(tmpdir(), `test_catalog_samp_${Date.now()}.img`);
    await fs.writeFile(
      basePath,
      createSyntheticImgBuffer([
        { name: 'base_object.dff', content: 'BASE_DFF' },
        { name: 'FishingRod.dff', content: 'BASE_FISHING_DFF' }
      ])
    );
    await fs.writeFile(
      sampPath,
      createSyntheticImgBuffer([
        { name: 'FishingRod.dff', content: 'SAMP_DFF' },
        { name: 'FishingRod.txd', content: 'SAMP_TXD' }
      ])
    );
    tempFiles.push(basePath, sampPath);

    const catalog = new ModelCatalogManager();
    const resolvedPaths: Record<string, string> = {
      'models/gta3.img': basePath,
      'SAMP/SAMP.img': sampPath
    };
    const checkedPaths: string[] = [];

    await catalog.loadImgArchives(
      (relativePath) => {
        checkedPaths.push(relativePath);
        return relativePath in resolvedPaths;
      },
      (relativePath) => resolvedPaths[relativePath]
    );

    expect(checkedPaths).toContain('SAMP/SAMP.img');
    expect(catalog.imgArchiveManager.archiveCount).toBe(2);
    expect(
      catalog.imgArchiveManager.getModelResourceStatus('FishingRod', 'FishingRod')
    ).toMatchObject({
      dffFound: true,
      txdFound: true
    });
    const overriddenDff = await catalog.imgArchiveManager.readResource('FishingRod.dff');
    expect(overriddenDff).not.toBeNull();
    expect(new TextDecoder('utf-8').decode(overriddenDff!)).toContain('SAMP_DFF');
    await catalog.clear();
  });
});
