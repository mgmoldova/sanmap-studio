import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const EXPECTED_CHANNELS = [
  'gta:selectFolder',
  'gta:validateFolder',
  'gta:indexCatalog',
  'gta:searchModels',
  'gta:getModel',
  'gta:loadDffModel',
  'gta:getWorldInstances',
  'gta:searchTextures',
  'gta:loadTexturePreview',
  'settings:get',
  'settings:save',
  'project:create',
  'project:save',
  'project:open',
  'project:autosave',
  'project:checkRecovery',
  'project:clearRecovery',
  'app:getVersion'
];

describe('Agent Audit: IPC Schema and Handlers', () => {
  it('ensures all 18 IPC channels in shared types are registered in main process index.ts', () => {
    const mainIndexPath = path.resolve(__dirname, '../../src/main/index.ts');
    const mainContent = fs.readFileSync(mainIndexPath, 'utf-8');

    for (const channel of EXPECTED_CHANNELS) {
      const isRegistered = mainContent.includes(`'${channel}'`) || mainContent.includes(`"${channel}"`);
      expect(isRegistered, `IPC Channel '${channel}' is missing from src/main/index.ts`).toBe(true);
    }
  });

  it('ensures preload bridge supports generic typed invoke method', () => {
    const preloadPath = path.resolve(__dirname, '../../src/preload/index.ts');
    const preloadContent = fs.readFileSync(preloadPath, 'utf-8');

    expect(preloadContent.includes('invoke: <K extends keyof IPCChannelMap>')).toBe(true);
    expect(preloadContent.includes("exposeInMainWorld('sanMapApi'")).toBe(true);
  });
});
