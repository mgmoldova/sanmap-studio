import {
  GtaModelDefinition,
  GtaIndexProgress,
  IDEDiagnostic,
  IplInstanceData,
  IndexCatalogResult,
  markWorldLodInstances
} from '@sanmap/shared';
import { parseIDEContent } from './ide-parser';
import { parseGtaDatContent, parseGtaDatIplPaths } from './gta-dat-parser';
import { parseBinaryIplBuffer, parseIplContent } from './ipl-parser';
import { ImgArchiveManager } from './img-manager';

export class ModelCatalogManager {
  private modelsMap = new Map<number, GtaModelDefinition>();
  private txdSet = new Set<string>();
  private diagnostics: IDEDiagnostic[] = [];
  private worldInstances: IplInstanceData[] = [];
  private currentGtaPath: string | null = null;
  private isIndexed = false;
  private imgManager = new ImgArchiveManager();

  public get isReady(): boolean {
    return this.isIndexed;
  }

  public get gtaPath(): string | null {
    return this.currentGtaPath;
  }

  public get imgArchiveManager(): ImgArchiveManager {
    return this.imgManager;
  }

  public getWorldInstances(): IplInstanceData[] {
    return [...this.worldInstances];
  }

  public async clear(): Promise<void> {
    this.modelsMap.clear();
    this.txdSet.clear();
    this.diagnostics = [];
    this.worldInstances = [];
    this.currentGtaPath = null;
    this.isIndexed = false;
    await this.imgManager.closeAll();
  }

  public async loadImgArchives(
    fileExistsFn: (relativePath: string) => boolean,
    absolutePathResolverFn: (relativePath: string) => string,
    onProgress?: (current: number, total: number, detail: string) => void
  ): Promise<void> {
    await this.imgManager.closeAll();
    const targetImgs = [
      'models/gta3.img',
      'models/gta_int.img',
      'models/player.img',
      'models/cutscene.img',
      'SAMP/SAMP.img',
      'SAMP/custom.img',
      'samp.img',
      'SAMP/SAMPCOL.img'
    ];

    for (let index = 0; index < targetImgs.length; index++) {
      const relImg = targetImgs[index];
      if (fileExistsFn(relImg)) {
        await this.imgManager.loadArchive(absolutePathResolverFn(relImg));
      }
      onProgress?.(index + 1, targetImgs.length, relImg);
    }
  }

  public getByModelId(modelId: number): GtaModelDefinition | null {
    const model = this.modelsMap.get(modelId);
    if (!model) return null;

    // Attach current resource status
    const status = this.imgManager.getModelResourceStatus(model.modelName, model.txdName);
    return { ...model, resources: status };
  }

  public search(
    query: string,
    limit = 100,
    offset = 0
  ): { total: number; models: GtaModelDefinition[] } {
    const trimmed = query.trim().toLowerCase();
    const allModels = Array.from(this.modelsMap.values());

    let filtered = allModels;

    if (trimmed) {
      const isNumeric = /^\d+$/.test(trimmed);
      const targetId = isNumeric ? parseInt(trimmed, 10) : -1;

      filtered = allModels.filter((m) => {
        if (isNumeric && m.modelId === targetId) return true;
        if (m.modelId.toString().includes(trimmed)) return true;
        if (m.modelName.toLowerCase().includes(trimmed)) return true;
        if (m.txdName.toLowerCase().includes(trimmed)) return true;
        return false;
      });
    }

    const slice = filtered.slice(offset, offset + limit).map((m) => {
      const status = this.imgManager.getModelResourceStatus(m.modelName, m.txdName);
      return { ...m, resources: status };
    });

    return { total: filtered.length, models: slice };
  }

  public async indexDirectory(
    gtaPath: string,
    fileReaderFn: (relativePath: string) => string | null,
    fileExistsFn: (relativePath: string) => boolean,
    absolutePathResolverFn?: (relativePath: string) => string,
    onProgress?: (progress: GtaIndexProgress) => void
  ): Promise<IndexCatalogResult> {
    const report = (
      phase: GtaIndexProgress['phase'],
      percent: number,
      message: string,
      current?: number,
      total?: number
    ) => {
      onProgress?.({
        phase,
        percent: Math.max(0, Math.min(100, percent)),
        message,
        current,
        total
      });
    };

    report('starting', 0, 'Preparing GTA asset index');
    await this.clear();
    this.currentGtaPath = gtaPath;

    let ideFilesParsedCount = 0;
    let duplicatesCount = 0;

    // 1. Scan and load IMG archives if absolutePathResolverFn is provided
    if (absolutePathResolverFn) {
      await this.loadImgArchives(fileExistsFn, absolutePathResolverFn, (current, total, detail) => {
        report('archives', 3 + (current / total) * 12, 'Opening ' + detail, current, total);
      });
    }

    // 2. Read data/gta.dat
    const gtaDatContent = fileReaderFn('data/gta.dat');
    let relativeIdePaths: string[] = [];
    let relativeIplPaths: string[] = [];

    if (gtaDatContent) {
      relativeIdePaths = parseGtaDatContent(gtaDatContent);
      relativeIplPaths = parseGtaDatIplPaths(gtaDatContent);
    } else {
      this.diagnostics.push({
        filePath: 'data/gta.dat',
        lineNumber: 0,
        lineContent: '',
        message: 'Could not locate or read data/gta.dat in GTA directory',
        severity: 'warning'
      });
    }

    // Include data/default.dat if present
    if (fileExistsFn('data/default.dat')) {
      const defaultDatContent = fileReaderFn('data/default.dat');
      if (defaultDatContent) {
        const defaultIdePaths = parseGtaDatContent(defaultDatContent);
        relativeIdePaths.push(...defaultIdePaths);
        relativeIplPaths.push(...parseGtaDatIplPaths(defaultDatContent));
      }
    }

    // Fallback standard IDEs if gta.dat was empty or unreadable
    if (relativeIdePaths.length === 0) {
      const standardIDEs = [
        'data/default.ide',
        'data/vehicles.ide',
        'data/peds.ide',
        'data/maps/LA/LAe.IDE'
      ];
      for (const std of standardIDEs) {
        if (fileExistsFn(std)) {
          relativeIdePaths.push(std);
        }
      }
    }

    // SA-MP ships its object definitions outside data/gta.dat. Append them so
    // their reserved IDs intentionally override any legacy GTA definitions.
    for (const sampIdePath of ['SAMP/SAMP.ide', 'SAMP/CUSTOM.ide']) {
      if (fileExistsFn(sampIdePath)) {
        relativeIdePaths.push(sampIdePath);
      }
    }
    if (fileExistsFn('SAMP/SAMP.ipl')) {
      relativeIplPaths.push('SAMP/SAMP.ipl');
    }

    const uniqueIdePaths = Array.from(new Set(relativeIdePaths));
    report('models', 20, 'Reading model definitions', 0, uniqueIdePaths.length);

    // 3. Read and parse each IDE file
    for (const [ideIndex, relIdePath] of uniqueIdePaths.entries()) {
      report(
        'models',
        20 + (ideIndex / Math.max(uniqueIdePaths.length, 1)) * 30,
        'Reading ' + relIdePath,
        ideIndex + 1,
        uniqueIdePaths.length
      );
      const ideContent = fileReaderFn(relIdePath);
      if (ideContent === null) {
        this.diagnostics.push({
          filePath: relIdePath,
          lineNumber: 0,
          lineContent: '',
          message: `IDE file referenced in gta.dat not found on disk: ${relIdePath}`,
          severity: 'warning'
        });
        continue;
      }
      if (ideContent.trim().length === 0) continue;

      ideFilesParsedCount++;
      const result = parseIDEContent(ideContent, relIdePath);
      this.diagnostics.push(...result.diagnostics);

      for (const modelDef of result.models) {
        if (this.modelsMap.has(modelDef.modelId)) {
          duplicatesCount++;
          const existing = this.modelsMap.get(modelDef.modelId)!;
          this.diagnostics.push({
            filePath: relIdePath,
            lineNumber: 0,
            lineContent: `${modelDef.modelId} ${modelDef.modelName}`,
            message: `Duplicate Model ID ${modelDef.modelId} ("${modelDef.modelName}" in ${relIdePath} overrides "${existing.modelName}" in ${existing.sourceIdePath})`,
            severity: 'warning'
          });
        }

        this.modelsMap.set(modelDef.modelId, modelDef);
        this.txdSet.add(modelDef.txdName.toLowerCase());
      }
    }
    report('models', 50, 'Model definitions indexed', uniqueIdePaths.length, uniqueIdePaths.length);

    // Read the text IPL files referenced by gta.dat/default.dat.
    const uniqueIplPaths = Array.from(new Set(relativeIplPaths));
    const seenInstances = new Set<string>();
    report('placements', 50, 'Reading text map placements', 0, uniqueIplPaths.length);
    for (const [iplIndex, relIplPath] of uniqueIplPaths.entries()) {
      report(
        'placements',
        50 + (iplIndex / Math.max(uniqueIplPaths.length, 1)) * 10,
        'Reading ' + relIplPath,
        iplIndex + 1,
        uniqueIplPaths.length
      );
      const iplContent = fileReaderFn(relIplPath);
      if (!iplContent) {
        this.diagnostics.push({
          filePath: relIplPath,
          lineNumber: 0,
          lineContent: '',
          message: 'IPL file referenced in gta.dat not found on disk: ' + relIplPath,
          severity: 'warning'
        });
        continue;
      }

      const parsed = parseIplContent(iplContent, relIplPath);
      for (const instance of parsed.instances) {
        const key = [
          instance.id,
          instance.position.x,
          instance.position.y,
          instance.position.z,
          instance.interior
        ].join('|');
        if (!seenInstances.has(key)) {
          seenInstances.add(key);
          this.worldInstances.push(instance);
        }
      }
    }
    report('placements', 60, 'Text map placements indexed');

    // Stream IPLs in gta3.img hold most of the detailed San Andreas world.
    const binaryIplEntries = this.imgManager.listResources('ipl');
    report('placements', 60, 'Reading binary world placements', 0, binaryIplEntries.length);
    for (const [binaryIndex, entry] of binaryIplEntries.entries()) {
      report(
        'placements',
        60 + (binaryIndex / Math.max(binaryIplEntries.length, 1)) * 36,
        'Reading ' + entry.name,
        binaryIndex + 1,
        binaryIplEntries.length
      );
      try {
        const data = await this.imgManager.readResource(entry.name);
        if (!data) continue;
        const parsed = parseBinaryIplBuffer(new Uint8Array(data), entry.name);
        for (const instance of parsed.instances) {
          const model = this.modelsMap.get(instance.id);
          if (model) {
            instance.modelName = model.modelName;
          }
          const key = [
            instance.id,
            instance.position.x,
            instance.position.y,
            instance.position.z,
            instance.interior
          ].join('|');
          if (!seenInstances.has(key)) {
            seenInstances.add(key);
            this.worldInstances.push(instance);
          }
        }
      } catch {
        this.diagnostics.push({
          filePath: entry.name,
          lineNumber: 0,
          lineContent: '',
          message: 'Could not parse binary IPL from IMG archive: ' + entry.name,
          severity: 'warning'
        });
      }
    }
    this.worldInstances = markWorldLodInstances(this.worldInstances);

    report('placements', 96, 'World placements indexed');

    this.isIndexed = true;

    return {
      totalModels: this.modelsMap.size,
      totalTxdCount: this.txdSet.size,
      totalIplInstances: this.worldInstances.length,
      ideFilesParsed: ideFilesParsedCount,
      duplicatesFound: duplicatesCount,
      imgArchivesLoaded: this.imgManager.archiveCount,
      totalImgEntries: this.imgManager.totalEntriesCount,
      diagnostics: this.diagnostics
    };
  }

  public exportCacheJSON(): string {
    const list = Array.from(this.modelsMap.values());
    return JSON.stringify(
      {
        cacheVersion: 5,
        gtaPath: this.currentGtaPath,
        indexedAt: new Date().toISOString(),
        models: list,
        worldInstances: this.worldInstances
      },
      null,
      2
    );
  }

  public importCacheJSON(jsonString: string): boolean {
    try {
      const data = JSON.parse(jsonString);
      if (
        !data ||
        data.cacheVersion !== 5 ||
        !Array.isArray(data.models) ||
        !Array.isArray(data.worldInstances)
      ) {
        return false;
      }

      this.modelsMap.clear();
      this.txdSet.clear();
      this.currentGtaPath = data.gtaPath || null;
      this.worldInstances = data.worldInstances;

      for (const m of data.models) {
        if (typeof m.modelId === 'number' && m.modelName) {
          this.modelsMap.set(m.modelId, m);
          if (m.txdName) {
            this.txdSet.add(m.txdName.toLowerCase());
          }
        }
      }

      this.isIndexed = true;
      return true;
    } catch {
      return false;
    }
  }
}
