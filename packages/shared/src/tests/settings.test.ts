import { describe, it, expect } from 'vitest';
import { defaultSettings, validateSettings } from '../utils/settings';

describe('Settings Model & Validation', () => {
  it('should return default settings when input is empty or invalid', () => {
    expect(validateSettings({})).toEqual(defaultSettings);
    expect(validateSettings(null)).toEqual(defaultSettings);
    expect(validateSettings(undefined)).toEqual(defaultSettings);
    expect(defaultSettings.defaultStreamDistance).toBe(3000);
    expect(defaultSettings.viewportShadowsEnabled).toBe(true);
    expect(defaultSettings.limitWorldMapRendering).toBe(false);
    expect(defaultSettings.showWorldMapLods).toBe(false);
    expect(defaultSettings.worldMapStreamRadius).toBe(3000);
    expect(defaultSettings.worldMapMaxActiveObjects).toBe(3000);
    expect(defaultSettings.favoriteModelIds).toEqual([]);
    expect(defaultSettings.favoriteTextureKeys).toEqual([]);
  });

  it('should accept valid settings object', () => {
    const valid = {
      gtaPath: 'C:\\Games\\GTA San Andreas',
      theme: 'dark' as const,
      defaultStreamDistance: 500,
      defaultDrawDistance: 450,
      pawnExportFormat: 'CreateDynamicObject' as const
    };

    const validated = validateSettings(valid);
    expect(validated.gtaPath).toBe('C:\\Games\\GTA San Andreas');
    expect(validated.defaultStreamDistance).toBe(500);
    expect(validated.defaultDrawDistance).toBe(450);
    expect(validated.viewportShadowsEnabled).toBe(true);
  });

  it('persists disabled viewport shadows', () => {
    const validated = validateSettings({ viewportShadowsEnabled: false });
    expect(validated.viewportShadowsEnabled).toBe(false);
  });

  it('persists the GTA World Map LOD visibility setting', () => {
    const validated = validateSettings({ showWorldMapLods: true });
    expect(validated.showWorldMapLods).toBe(true);
  });

  it('persists and normalizes favorite models and textures', () => {
    const validated = validateSettings({
      favoriteModelIds: [1337, 411, 1337],
      favoriteTextureKeys: ['generic:vehiclegrunge256', 'wheels:wheel_gn1', 'wheels:wheel_gn1']
    });

    expect(validated.favoriteModelIds).toEqual([1337, 411]);
    expect(validated.favoriteTextureKeys).toEqual([
      'generic:vehiclegrunge256',
      'wheels:wheel_gn1'
    ]);
  });

  it('should fallback to defaults when properties out of bounds', () => {
    const invalidStreamDist = {
      defaultStreamDistance: -100 // invalid: min is 1
    };
    const validated = validateSettings(invalidStreamDist);
    expect(validated.defaultStreamDistance).toBe(defaultSettings.defaultStreamDistance);
  });

  it('migrates the old persisted 300 default to 3000 once', () => {
    const migrated = validateSettings({ defaultStreamDistance: 300 });
    expect(migrated.defaultStreamDistance).toBe(3000);
    expect(migrated.settingsVersion).toBe(4);

    const explicitVersionTwoValue = validateSettings({
      settingsVersion: 2,
      defaultStreamDistance: 300
    });
    expect(explicitVersionTwoValue.defaultStreamDistance).toBe(300);

    const explicitCurrentValue = validateSettings({
      settingsVersion: 4,
      defaultStreamDistance: 300
    });
    expect(explicitCurrentValue.defaultStreamDistance).toBe(300);
  });
});
