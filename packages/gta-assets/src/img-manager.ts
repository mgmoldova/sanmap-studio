import { ImgEntry, ModelResourceStatus } from '@sanmap/shared';
import { ImgArchive, ImgArchiveV2 } from './img-reader';

export class ImgArchiveManager {
  private archives: ImgArchive[] = [];
  private globalIndex = new Map<string, ImgEntry>();

  public get archiveCount(): number {
    return this.archives.length;
  }

  public get totalEntriesCount(): number {
    return this.globalIndex.size;
  }

  public async loadArchive(filePath: string): Promise<ImgArchive | null> {
    try {
      const archive = await ImgArchiveV2.open(filePath);
      this.archives.push(archive);

      for (const entry of archive.listEntries()) {
        const key = entry.name.toLowerCase();
        // GTA applies later archives as overrides (SA-MP patches load after base IMG files).
        this.globalIndex.set(key, entry);
      }

      return archive;
    } catch (err) {
      console.warn(`Failed to open IMG archive "${filePath}":`, err);
      return null;
    }
  }

  public findResource(name: string): ImgEntry | null {
    if (!name) return null;
    return this.globalIndex.get(name.toLowerCase()) || null;
  }

  public listResources(extension?: string): ImgEntry[] {
    const entries = Array.from(this.globalIndex.values());
    if (!extension) return entries;

    const normalizedExtension = extension.toLowerCase().replace(/^\./, '');
    return entries.filter((entry) => entry.extension === normalizedExtension);
  }

  public async readResource(name: string): Promise<ArrayBuffer | null> {
    const entry = this.findResource(name);
    if (!entry) return null;

    const archive = this.archives.find((a) => a.archivePath === entry.archivePath);
    if (!archive) return null;

    return archive.read(entry.name);
  }

  public getModelResourceStatus(modelName: string, txdName: string): ModelResourceStatus {
    const dffName = `${modelName}.dff`;
    const txdFileName = `${txdName}.txd`;

    const dffEntry = this.findResource(dffName);
    const txdEntry = this.findResource(txdFileName);

    return {
      dffFound: Boolean(dffEntry),
      txdFound: Boolean(txdEntry),
      dffArchive: dffEntry?.archiveName,
      txdArchive: txdEntry?.archiveName
    };
  }

  public async closeAll(): Promise<void> {
    for (const archive of this.archives) {
      try {
        await archive.close();
      } catch (err) {
        console.warn(`Error closing archive "${archive.archiveName}":`, err);
      }
    }
    this.archives = [];
    this.globalIndex.clear();
  }
}
