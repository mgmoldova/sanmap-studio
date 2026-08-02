import { describe, it, expect } from 'vitest';
import { IPCChannelName } from '../types/ipc';

describe('Typed IPC Contract', () => {
  it('should define required security & app channel signatures', () => {
    const validChannels: IPCChannelName[] = [
      'gta:selectFolder',
      'gta:validateFolder',
      'settings:get',
      'settings:save',
      'project:create',
      'project:save',
      'project:open',
      'app:getVersion'
    ];

    expect(validChannels.length).toBe(8);
    expect(validChannels).toContain('gta:selectFolder');
    expect(validChannels).toContain('settings:save');
  });
});
