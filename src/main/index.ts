import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { basename, join, resolve } from 'path';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'fs';
import {
  defaultSettings,
  GTAFolderInfo,
  GtaIndexProgress,
  GtaModelDefinition,
  GtaTextureDefinition,
  GtaTextureReference,
  IndexCatalogResult,
  IPCChannelMap,
  isSafePath,
  MapProject,
  ProjectSettings,
  RecoveryCheckResult,
  TxdDictionaryData,
  validateGTAFolder,
  validateSettings,
  deserializeMapProject,
  serializeMapProject,
  createNewMapProject
} from '@sanmap/shared';
import {
  IndexedTextureReference,
  indexTxdTextureReferences,
  ModelCatalogManager,
  parseDffBuffer,
  parseTxdBuffer,
  parseTxdTextureReferences,
  searchIndexedTextures
} from '@sanmap/gta-assets';

let mainWindow: BrowserWindow | null = null;
const catalogManager = new ModelCatalogManager();
const modelAssetCache = new Map<number, IPCChannelMap['gta:loadDffModel']['response']>();
const txdDictionaryCache = new Map<string, TxdDictionaryData>();
let textureSearchCatalogPromise: Promise<IndexedTextureReference[]> | null = null;
let assetCacheGtaPath = '';

async function readGtaAssetResource(fileName: string): Promise<ArrayBuffer | null> {
  const archived = await catalogManager.imgArchiveManager.readResource(fileName);
  if (archived) return archived;

  const gtaPath = catalogManager.gtaPath;
  if (!gtaPath || basename(fileName) !== fileName) return null;

  for (const relativePath of [`SAMP/${fileName}`, `models/${fileName}`, fileName]) {
    const fullPath = resolve(gtaPath, relativePath);
    if (!isSafePath(fullPath) || !existsSync(fullPath)) continue;
    try {
      return Uint8Array.from(readFileSync(fullPath)).buffer;
    } catch {
      // Continue to the next supported loose-resource location.
    }
  }
  return null;
}

async function buildTextureSearchCatalog(): Promise<IndexedTextureReference[]> {
  const models = catalogManager.search('', Number.MAX_SAFE_INTEGER, 0).models;
  const sourcesByTxd = new Map<string, { txdName: string; models: GtaModelDefinition[] }>();

  for (const model of models) {
    if (!model.txdName) continue;
    const key = model.txdName.toLowerCase();
    const source = sourcesByTxd.get(key);
    if (source) {
      source.models.push(model);
    } else {
      sourcesByTxd.set(key, { txdName: model.txdName, models: [model] });
    }
  }

  const sources = Array.from(sourcesByTxd.values());
  const indexedBySource: IndexedTextureReference[][] = new Array(sources.length);
  let nextSourceIndex = 0;

  const indexNextSource = async (): Promise<void> => {
    while (nextSourceIndex < sources.length) {
      const sourceIndex = nextSourceIndex++;
      const source = sources[sourceIndex];
      const txdKey = source.txdName.toLowerCase();

      try {
        const cachedDictionary = txdDictionaryCache.get(txdKey);
        let references: GtaTextureReference[];

        if (cachedDictionary) {
          references = cachedDictionary.textures.map((texture) => ({
            txdName: source.txdName,
            textureName: texture.textureName,
            width: texture.width,
            height: texture.height,
            hasAlpha: texture.hasAlpha,
            format: texture.format
          }));
        } else {
          const buffer = await readGtaAssetResource(`${source.txdName}.txd`);
          references = buffer
            ? parseTxdTextureReferences(new Uint8Array(buffer), source.txdName)
            : [];
        }

        indexedBySource[sourceIndex] = indexTxdTextureReferences(
          source.txdName,
          references,
          source.models
        );
      } catch (error) {
        console.warn(`Failed to index texture names from "${source.txdName}.txd":`, error);
        indexedBySource[sourceIndex] = [];
      }
    }
  };

  const workerCount = Math.min(4, sources.length);
  await Promise.all(Array.from({ length: workerCount }, () => indexNextSource()));
  return indexedBySource.flat();
}

function getTextureSearchCatalog(): Promise<IndexedTextureReference[]> {
  textureSearchCatalogPromise ??= buildTextureSearchCatalog().catch((error) => {
    textureSearchCatalogPromise = null;
    throw error;
  });
  return textureSearchCatalogPromise;
}

function getSettingsPath(): string {
  return join(app.getPath('userData'), 'sanmap-settings.json');
}

function getAutosaveRecoveryPath(): string {
  return join(app.getPath('userData'), 'autosave.sanmap.recovery');
}

function getCachePath(): string {
  return join(app.getPath('userData'), 'ide_catalog_cache.json');
}

function loadSettings(): ProjectSettings {
  try {
    const p = getSettingsPath();
    if (existsSync(p)) {
      const data = JSON.parse(readFileSync(p, 'utf-8'));
      return validateSettings(data);
    }
  } catch (err) {
    console.error('Failed to load settings:', err);
  }
  return { ...defaultSettings };
}

function saveSettings(settings: ProjectSettings): boolean {
  try {
    const p = getSettingsPath();
    writeFileSync(p, JSON.stringify(settings, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Failed to save settings:', err);
    return false;
  }
}

function addRecentProject(filePath: string): void {
  const current = loadSettings();
  const filtered = current.recentProjects.filter((p) => p !== filePath);
  filtered.unshift(filePath);
  saveSettings({ ...current, recentProjects: filtered.slice(0, 10) });
}

function createWindow(): void {
  const iconPath = join(__dirname, '../../resources/icon.png');
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: 'SanMap Studio',
    icon: existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#121214',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL']);
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

if (typeof globalThis.eval === 'function') {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (globalThis as any).eval = () => {
    throw new Error('eval() is prohibited for security reasons');
  };
}

function setupIPCHandlers(): void {
  ipcMain.handle('gta:selectFolder', async (): Promise<GTAFolderInfo | null> => {
    if (!mainWindow) return null;
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Select GTA San Andreas Folder',
      properties: ['openDirectory']
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }

    const folderPath = result.filePaths[0];
    if (!isSafePath(folderPath)) {
      throw new Error('Selected path failed security validation');
    }

    const folderInfo = validateGTAFolder(folderPath, existsSync);
    if (folderInfo.isValid) {
      // Auto-index GTA catalog
      try {
        await indexGTACatalog(folderPath, true, (progress) => {
          mainWindow?.webContents.send('gta:indexProgress', progress);
        });
      } catch (err) {
        console.error('Auto-indexing GTA catalog failed:', err);
        mainWindow?.webContents.send('gta:indexProgress', {
          phase: 'error',
          percent: 100,
          message: err instanceof Error ? err.message : 'GTA indexing failed'
        } satisfies GtaIndexProgress);
      }
    }

    return folderInfo;
  });

  ipcMain.handle(
    'gta:validateFolder',
    async (
      _event,
      payload: IPCChannelMap['gta:validateFolder']['request']
    ): Promise<GTAFolderInfo> => {
      if (!isSafePath(payload.folderPath)) {
        return {
          path: payload.folderPath,
          isValid: false,
          hasGta3Img: false,
          missingFiles: ['Invalid path format']
        };
      }
      return validateGTAFolder(payload.folderPath, existsSync);
    }
  );

  ipcMain.handle(
    'gta:indexCatalog',
    async (
      event,
      payload: IPCChannelMap['gta:indexCatalog']['request']
    ): Promise<IndexCatalogResult> => {
      try {
        return await indexGTACatalog(payload.gtaPath, payload.forceReindex, (progress) => {
          event.sender.send('gta:indexProgress', progress);
        });
      } catch (error) {
        event.sender.send('gta:indexProgress', {
          phase: 'error',
          percent: 100,
          message: error instanceof Error ? error.message : 'GTA indexing failed'
        } satisfies GtaIndexProgress);
        throw error;
      }
    }
  );

  ipcMain.handle(
    'gta:searchModels',
    async (
      _event,
      payload: IPCChannelMap['gta:searchModels']['request']
    ): Promise<{ total: number; models: GtaModelDefinition[] }> => {
      return catalogManager.search(payload.query || '', payload.limit || 100, payload.offset || 0);
    }
  );

  ipcMain.handle(
    'gta:getModel',
    async (
      _event,
      payload: IPCChannelMap['gta:getModel']['request']
    ): Promise<GtaModelDefinition | null> => {
      return catalogManager.getByModelId(payload.modelId);
    }
  );

  ipcMain.handle(
    'gta:loadDffModel',
    async (
      _event,
      payload: IPCChannelMap['gta:loadDffModel']['request']
    ): Promise<IPCChannelMap['gta:loadDffModel']['response']> => {
      const cached = modelAssetCache.get(payload.modelId);
      if (cached) return cached;

      const model = catalogManager.getByModelId(payload.modelId);
      if (!model) {
        return {
          success: false,
          modelId: payload.modelId,
          error: 'Model ID ' + payload.modelId + ' not found in catalog'
        };
      }

      const dffFileName = model.modelName + '.dff';
      try {
        const arrayBuffer = await readGtaAssetResource(dffFileName);
        if (!arrayBuffer) {
          return {
            success: false,
            modelId: payload.modelId,
            txdName: model.txdName,
            error: 'Resource "' + dffFileName + '" not found in GTA/SA-MP assets'
          };
        }

        const clumpData = parseDffBuffer(new Uint8Array(arrayBuffer));
        if (clumpData.geometries.length === 0) {
          return {
            success: false,
            modelId: payload.modelId,
            txdName: model.txdName,
            error: 'DFF "' + dffFileName + '" contains no renderable geometry'
          };
        }

        const requestedTextures = new Set(
          clumpData.geometries
            .flatMap((geometry) => geometry.materials)
            .map((material) => material.textureName?.toLowerCase())
            .filter((name): name is string => Boolean(name))
        );

        let textures: GtaTextureDefinition[] = [];
        if (requestedTextures.size > 0 && model.txdName) {
          const txdKey = model.txdName.toLowerCase();
          let dictionary = txdDictionaryCache.get(txdKey);

          if (!dictionary) {
            const txdBuffer = await readGtaAssetResource(model.txdName + '.txd');
            if (txdBuffer) {
              dictionary = parseTxdBuffer(new Uint8Array(txdBuffer), model.txdName + '.txd');
              txdDictionaryCache.set(txdKey, dictionary);
            }
          }

          if (dictionary) {
            textures = dictionary.textures.filter((texture) =>
              requestedTextures.has(texture.textureName.toLowerCase())
            );
          }
        }

        const response: IPCChannelMap['gta:loadDffModel']['response'] = {
          success: true,
          modelId: payload.modelId,
          txdName: model.txdName,
          clumpData,
          textures
        };
        modelAssetCache.set(payload.modelId, response);
        return response;
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          success: false,
          modelId: payload.modelId,
          txdName: model.txdName,
          error: 'Failed to parse DFF "' + dffFileName + '": ' + message
        };
      }
    }
  );

  ipcMain.handle(
    'gta:getWorldInstances',
    async (): Promise<IPCChannelMap['gta:getWorldInstances']['response']> => {
      const instances = catalogManager
        .getWorldInstances()
        .filter((instance) => instance.interior === 0);
      return { instances, total: instances.length };
    }
  );

  ipcMain.handle(
    'gta:searchTextures',
    async (
      _event,
      payload: IPCChannelMap['gta:searchTextures']['request']
    ): Promise<{ total: number; textures: GtaTextureReference[] }> => {
      const textureCatalog = await getTextureSearchCatalog();
      return searchIndexedTextures(
        textureCatalog,
        payload.query || '',
        payload.sourceModelId,
        payload.limit || 50,
        payload.offset || 0
      );
    }
  );

  ipcMain.handle(
    'gta:loadTexturePreview',
    async (
      _event,
      payload: IPCChannelMap['gta:loadTexturePreview']['request']
    ): Promise<IPCChannelMap['gta:loadTexturePreview']['response']> => {
      const txdFileName = `${payload.txdName}.txd`;
      try {
        const arrayBuf = await readGtaAssetResource(txdFileName);
        if (!arrayBuf) {
          return {
            success: false,
            txdName: payload.txdName,
            textureName: payload.textureName,
            width: 0,
            height: 0,
            hasAlpha: false,
            format: 'UNKNOWN',
            error: `TXD "${txdFileName}" not found in GTA/SA-MP assets`
          };
        }

        const txdKey = payload.txdName.toLowerCase();
        let txdDict = txdDictionaryCache.get(txdKey);
        if (!txdDict) {
          txdDict = parseTxdBuffer(new Uint8Array(arrayBuf), txdFileName);
          txdDictionaryCache.set(txdKey, txdDict);
        }
        if (txdDict.textures.length === 0) {
          return {
            success: false,
            txdName: payload.txdName,
            textureName: payload.textureName,
            width: 0,
            height: 0,
            hasAlpha: false,
            format: 'UNKNOWN',
            error: `No textures found in "${txdFileName}"`
          };
        }

        const targetTex = txdDict.textures.find(
          (t: { textureName: string }) =>
            t.textureName.toLowerCase() === payload.textureName.toLowerCase()
        );
        if (!targetTex) {
          return {
            success: false,
            txdName: payload.txdName,
            textureName: payload.textureName,
            width: 0,
            height: 0,
            hasAlpha: false,
            format: 'UNKNOWN',
            error:
              `Texture "${payload.textureName}" was not found in ` +
              `"${txdFileName}"`
          };
        }

        return {
          success: true,
          txdName: payload.txdName,
          textureName: targetTex.textureName,
          width: targetTex.width,
          height: targetTex.height,
          hasAlpha: targetTex.hasAlpha,
          format: targetTex.format,
          rgbaPixels: Array.from(targetTex.rgbaPixels)
        };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          success: false,
          txdName: payload.txdName,
          textureName: payload.textureName,
          width: 0,
          height: 0,
          hasAlpha: false,
          format: 'UNKNOWN',
          error: `Failed to load TXD preview "${txdFileName}": ${msg}`
        };
      }
    }
  );

  ipcMain.handle('settings:get', async (): Promise<ProjectSettings> => {
    return loadSettings();
  });

  ipcMain.handle(
    'settings:save',
    async (
      _event,
      payload: IPCChannelMap['settings:save']['request']
    ): Promise<IPCChannelMap['settings:save']['response']> => {
      const current = loadSettings();
      const updated = validateSettings({ ...current, ...payload });
      const success = saveSettings(updated);
      return { success, settings: updated };
    }
  );

  ipcMain.handle(
    'project:create',
    async (_event, payload: IPCChannelMap['project:create']['request']): Promise<MapProject> => {
      return createNewMapProject(payload.name || 'New Map');
    }
  );

  ipcMain.handle(
    'project:save',
    async (
      _event,
      payload: IPCChannelMap['project:save']['request']
    ): Promise<IPCChannelMap['project:save']['response']> => {
      let targetPath = payload.filePath;

      if (!targetPath) {
        if (!mainWindow) return { success: false, filePath: '', error: 'No main window' };
        const result = await dialog.showSaveDialog(mainWindow, {
          title: 'Save SanMap Project',
          defaultPath: 'map_project.sanmap',
          filters: [
            { name: 'SanMap Project File (*.sanmap)', extensions: ['sanmap'] },
            { name: 'JSON File (*.json)', extensions: ['json'] }
          ]
        });

        if (result.canceled || !result.filePath) {
          return { success: false, filePath: '' };
        }
        targetPath = result.filePath;
      }

      if (!isSafePath(targetPath)) {
        return {
          success: false,
          filePath: '',
          error: 'Security validation failed for target path'
        };
      }

      try {
        const jsonContent = serializeMapProject(payload.project);

        let backupPath: string | undefined = undefined;
        if (existsSync(targetPath)) {
          backupPath = `${targetPath}.bak`;
          try {
            writeFileSync(backupPath, readFileSync(targetPath, 'utf-8'), 'utf-8');
          } catch (bakErr) {
            console.warn('Failed to write backup file:', bakErr);
          }
        }

        writeFileSync(targetPath, jsonContent, 'utf-8');
        addRecentProject(targetPath);

        const recoveryPath = getAutosaveRecoveryPath();
        if (existsSync(recoveryPath)) {
          try {
            unlinkSync(recoveryPath);
          } catch (recErr) {
            console.warn('Failed to clear recovery file:', recErr);
          }
        }

        return { success: true, filePath: targetPath, backupPath };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        return { success: false, filePath: targetPath, error: msg };
      }
    }
  );

  ipcMain.handle(
    'project:open',
    async (
      _event,
      payload?: IPCChannelMap['project:open']['request']
    ): Promise<{ project: MapProject; filePath: string } | null> => {
      let filePath = payload && 'filePath' in payload ? payload.filePath : undefined;

      if (!filePath) {
        if (!mainWindow) return null;
        const result = await dialog.showOpenDialog(mainWindow, {
          title: 'Open SanMap Project',
          filters: [
            { name: 'SanMap Project Files (*.sanmap, *.json)', extensions: ['sanmap', 'json'] }
          ],
          properties: ['openFile']
        });

        if (result.canceled || result.filePaths.length === 0) {
          return null;
        }
        filePath = result.filePaths[0];
      }

      if (!isSafePath(filePath)) {
        throw new Error('Security validation failed for file path');
      }

      try {
        const raw = readFileSync(filePath, 'utf-8');
        const project = deserializeMapProject(raw);
        addRecentProject(filePath);
        return { project, filePath };
      } catch (err) {
        console.error('Failed to open project file:', err);
        return null;
      }
    }
  );

  ipcMain.handle(
    'project:autosave',
    async (
      _event,
      payload: IPCChannelMap['project:autosave']['request']
    ): Promise<IPCChannelMap['project:autosave']['response']> => {
      const recoveryPath = getAutosaveRecoveryPath();
      try {
        const content = serializeMapProject(payload.project);
        writeFileSync(recoveryPath, content, 'utf-8');
        return { success: true, recoveryPath };
      } catch (err) {
        console.error('Autosave failed:', err);
        return { success: false, recoveryPath };
      }
    }
  );

  ipcMain.handle('project:checkRecovery', async (): Promise<RecoveryCheckResult> => {
    const recoveryPath = getAutosaveRecoveryPath();
    if (existsSync(recoveryPath)) {
      try {
        const raw = readFileSync(recoveryPath, 'utf-8');
        const proj = deserializeMapProject(raw);
        return {
          hasRecovery: true,
          recoveryProject: proj,
          recoveryFilePath: recoveryPath,
          timestamp: proj.updated
        };
      } catch (err) {
        console.error('Failed to read recovery file:', err);
      }
    }
    return { hasRecovery: false };
  });

  ipcMain.handle('project:clearRecovery', async (): Promise<{ success: boolean }> => {
    const recoveryPath = getAutosaveRecoveryPath();
    if (existsSync(recoveryPath)) {
      try {
        unlinkSync(recoveryPath);
        return { success: true };
      } catch (err) {
        console.error('Failed to clear recovery file:', err);
      }
    }
    return { success: true };
  });

  ipcMain.handle('app:getVersion', async () => {
    return {
      name: app.getName(),
      version: app.getVersion()
    };
  });
}

async function indexGTACatalog(
  gtaPath: string,
  forceReindex = false,
  onProgress?: (progress: GtaIndexProgress) => void
): Promise<IndexCatalogResult> {
  if (forceReindex || assetCacheGtaPath !== gtaPath) {
    modelAssetCache.clear();
    txdDictionaryCache.clear();
    textureSearchCatalogPromise = null;
    assetCacheGtaPath = gtaPath;
  }

  onProgress?.({ phase: 'starting', percent: 0, message: 'Preparing GTA asset index' });
  const cacheFile = getCachePath();

  // Try reading index cache if not forcing reindex
  if (!forceReindex && existsSync(cacheFile)) {
    try {
      onProgress?.({ phase: 'cache', percent: 10, message: 'Loading cached GTA index' });
      const rawCache = readFileSync(cacheFile, 'utf-8');
      if (catalogManager.importCacheJSON(rawCache) && catalogManager.gtaPath === gtaPath) {
        await catalogManager.loadImgArchives(
          (relPath) => {
            const full = resolve(gtaPath, relPath);
            return isSafePath(full) && existsSync(full);
          },
          (relPath) => resolve(gtaPath, relPath),
          (current, total, detail) => {
            onProgress?.({
              phase: 'archives',
              percent: 15 + (current / total) * 70,
              message: 'Opening ' + detail,
              current,
              total
            });
          }
        );
        const list = catalogManager.search('', 999999, 0).models;
        onProgress?.({ phase: 'complete', percent: 100, message: 'GTA asset index ready' });
        return {
          totalModels: list.length,
          totalTxdCount: new Set(list.map((m) => m.txdName.toLowerCase())).size,
          totalIplInstances: catalogManager.getWorldInstances().length,
          ideFilesParsed: 0,
          duplicatesFound: 0,
          imgArchivesLoaded: catalogManager.imgArchiveManager.archiveCount,
          totalImgEntries: catalogManager.imgArchiveManager.totalEntriesCount,
          diagnostics: []
        };
      }
    } catch (err) {
      console.warn('Failed to load cache:', err);
    }
  }

  // Safe file reader & exists functions bounded inside GTA root folder
  const safeFileReader = (relPath: string): string | null => {
    const full = resolve(gtaPath, relPath);
    if (!isSafePath(full) || !existsSync(full)) return null;
    try {
      return readFileSync(full, 'utf-8');
    } catch {
      return null;
    }
  };

  const safeFileExists = (relPath: string): boolean => {
    const full = resolve(gtaPath, relPath);
    return isSafePath(full) && existsSync(full);
  };

  const indexResult = await catalogManager.indexDirectory(
    gtaPath,
    safeFileReader,
    safeFileExists,
    (relPath: string) => resolve(gtaPath, relPath),
    onProgress
  );

  // Write cache file
  onProgress?.({ phase: 'cache', percent: 98, message: 'Saving GTA asset index' });
  try {
    writeFileSync(cacheFile, catalogManager.exportCacheJSON(), 'utf-8');
  } catch (err) {
    console.warn('Failed to write index cache file:', err);
  }

  onProgress?.({ phase: 'complete', percent: 100, message: 'GTA asset index ready' });
  return indexResult;
}

app.whenReady().then(() => {
  setupIPCHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
