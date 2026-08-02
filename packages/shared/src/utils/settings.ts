import { z } from 'zod';
import { ProjectSettings } from '../types/project';

export const CURRENT_SETTINGS_VERSION = 4;

export const defaultSettings: ProjectSettings = {
  settingsVersion: CURRENT_SETTINGS_VERSION,
  viewportShadowsEnabled: true,
  limitWorldMapRendering: false,
  showWorldMapLods: false,
  worldMapStreamRadius: 3000,
  worldMapMaxActiveObjects: 3000,
  gtaFolderPath: null,
  gtaPath: '',
  theme: 'dark',
  defaultStreamDistance: 3000,
  defaultDrawDistance: 300,
  pawnExportFormat: 'CreateDynamicObject',
  autosaveIntervalSeconds: 60,
  recentProjects: [],
  favoriteModelIds: [],
  favoriteTextureKeys: []
};

export const settingsSchema = z.object({
  gtaFolderPath: z.string().nullable().default(null),
  settingsVersion: z.number().int().default(CURRENT_SETTINGS_VERSION),
  gtaPath: z.string().optional().default(''),
  theme: z.enum(['dark', 'light']).default('dark'),
  viewportShadowsEnabled: z.boolean().default(true),
  limitWorldMapRendering: z.boolean().default(false),
  showWorldMapLods: z.boolean().default(false),
  worldMapStreamRadius: z.number().min(50).max(10000).default(3000),
  worldMapMaxActiveObjects: z.number().int().min(100).max(50000).default(3000),
  defaultStreamDistance: z.number().min(1).max(10000).default(3000),
  defaultDrawDistance: z.number().min(1).max(2000).default(300),
  pawnExportFormat: z.enum(['CreateDynamicObject', 'CreateObject']).default('CreateDynamicObject'),
  autosaveIntervalSeconds: z.number().min(10).max(3600).default(60),
  recentProjects: z.array(z.string()).default([]),
  favoriteModelIds: z
    .array(z.number().int().nonnegative())
    .default([])
    .transform((ids) => [...new Set(ids)]),
  favoriteTextureKeys: z
    .array(z.string().min(1))
    .default([])
    .transform((keys) => [...new Set(keys)])
});

export function validateSettings(input: unknown): ProjectSettings {
  const inputRecord = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const sourceVersion =
    typeof inputRecord.settingsVersion === 'number' ? inputRecord.settingsVersion : 1;
  const result = settingsSchema.safeParse(input);
  if (result.success) {
    const settings = result.data;
    if (sourceVersion < 2 && settings.defaultStreamDistance === 300) {
      settings.defaultStreamDistance = 3000;
    }
    settings.settingsVersion = CURRENT_SETTINGS_VERSION;
    return settings;
  }
  return { ...defaultSettings };
}
