import { promises as fs } from 'fs';
import type { FileHandle } from 'fs/promises';
import { basename } from 'path';
import { ImgEntry } from '@sanmap/shared';

const SECTOR_SIZE = 2048;

export interface ImgArchive {
  archivePath: string;
  archiveName: string;
  listEntries(): ImgEntry[];
  has(name: string): boolean;
  getEntry(name: string): ImgEntry | null;
  read(name: string): Promise<ArrayBuffer>;
  close(): Promise<void>;
}

export class ImgArchiveV2 implements ImgArchive {
  public archivePath: string;
  public archiveName: string;

  private fileHandle: FileHandle | null = null;
  private fileSize = 0;
  private entriesMap = new Map<string, ImgEntry>();
  private entriesList: ImgEntry[] = [];

  private constructor(filePath: string) {
    this.archivePath = filePath;
    this.archiveName = basename(filePath);
  }

  public static async open(filePath: string): Promise<ImgArchiveV2> {
    const archive = new ImgArchiveV2(filePath);
    await archive.init();
    return archive;
  }

  private async init(): Promise<void> {
    const handle = await fs.open(this.archivePath, 'r');
    this.fileHandle = handle;

    const stats = await handle.stat();
    this.fileSize = stats.size;

    if (this.fileSize < 8) {
      await this.close();
      throw new Error(
        `IMG archive file "${this.archiveName}" is corrupted or too small (${this.fileSize} bytes)`
      );
    }

    // Read header (8 bytes)
    const headerBuffer = Buffer.alloc(8);
    await handle.read(headerBuffer, 0, 8, 0);

    const magic = headerBuffer.toString('ascii', 0, 4);
    if (magic !== 'VER2') {
      await this.close();
      throw new Error(
        `Invalid IMG magic header "${magic}" in "${this.archiveName}". Expected "VER2"`
      );
    }

    const numEntries = headerBuffer.readUInt32LE(4);
    const dirSizeBytes = numEntries * 32;

    if (8 + dirSizeBytes > this.fileSize) {
      await this.close();
      throw new Error(
        `Directory size (${dirSizeBytes} bytes for ${numEntries} entries) exceeds file bounds in "${this.archiveName}"`
      );
    }

    // Read directory entries (numEntries * 32 bytes)
    const dirBuffer = Buffer.alloc(dirSizeBytes);
    await handle.read(dirBuffer, 0, dirSizeBytes, 8);

    for (let i = 0; i < numEntries; i++) {
      const entryOffsetInDir = i * 32;

      const sectorOffset = dirBuffer.readUInt32LE(entryOffsetInDir);
      const sectorSize = dirBuffer.readUInt16LE(entryOffsetInDir + 4);

      // Name is 24 bytes starting at offset 8
      let rawName = dirBuffer.toString('ascii', entryOffsetInDir + 8, entryOffsetInDir + 32);
      const nullIdx = rawName.indexOf('\0');
      if (nullIdx !== -1) {
        rawName = rawName.substring(0, nullIdx);
      }
      const fileName = rawName.trim();

      if (!fileName) continue;

      const byteOffset = sectorOffset * SECTOR_SIZE;
      const byteSize = sectorSize * SECTOR_SIZE;

      // Extract extension
      const extIdx = fileName.lastIndexOf('.');
      const extension = extIdx !== -1 ? fileName.substring(extIdx + 1).toLowerCase() : '';

      const entry: ImgEntry = {
        name: fileName,
        offset: byteOffset,
        size: byteSize,
        archivePath: this.archivePath,
        archiveName: this.archiveName,
        extension
      };

      const key = fileName.toLowerCase();
      this.entriesMap.set(key, entry);
      this.entriesList.push(entry);
    }
  }

  public listEntries(): ImgEntry[] {
    return [...this.entriesList];
  }

  public has(name: string): boolean {
    return this.entriesMap.has(name.toLowerCase());
  }

  public getEntry(name: string): ImgEntry | null {
    return this.entriesMap.get(name.toLowerCase()) || null;
  }

  public async read(name: string): Promise<ArrayBuffer> {
    if (!this.fileHandle) {
      throw new Error(`IMG Archive "${this.archiveName}" is closed`);
    }

    const entry = this.getEntry(name);
    if (!entry) {
      throw new Error(`File "${name}" not found in archive "${this.archiveName}"`);
    }

    // Validate bounds
    if (entry.offset + entry.size > this.fileSize) {
      throw new Error(
        `Entry "${entry.name}" byte range (${entry.offset}..${entry.offset + entry.size}) exceeds archive file size (${this.fileSize})`
      );
    }

    const buffer = Buffer.alloc(entry.size);
    const { bytesRead } = await this.fileHandle.read(buffer, 0, entry.size, entry.offset);

    if (bytesRead < entry.size) {
      // Return slice of actual bytes read
      return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + bytesRead);
    }

    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
  }

  public async close(): Promise<void> {
    if (this.fileHandle) {
      try {
        await this.fileHandle.close();
      } catch (err) {
        console.warn(`Error closing handle for "${this.archiveName}":`, err);
      }
      this.fileHandle = null;
    }
  }
}
