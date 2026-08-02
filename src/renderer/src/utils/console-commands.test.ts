import { afterEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../store/useEditorStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { executeConsoleCommand } from './console-commands';

describe('console commands', () => {
  const initialRadius = useEditorStore.getState().worldStreamRadius;
  const initialMode = useEditorStore.getState().gizmoMode;
  const initialShadows = useSettingsStore.getState().settings.viewportShadowsEnabled ?? true;

  afterEach(() => {
    useEditorStore.getState().setWorldStreamRadius(initialRadius);
    useEditorStore.getState().setGizmoMode(initialMode);
    useSettingsStore.setState((state) => ({
      settings: { ...state.settings, viewportShadowsEnabled: initialShadows }
    }));
  });

  it('returns discoverable help text', async () => {
    const result = await executeConsoleCommand('help');

    expect(result[0].message).toContain('tp <x> <y> <z>');
    expect(result[0].message).toContain('spawn <modelId>');
    expect(result[0].message).toContain('shadows <on|off|toggle|status>');
  });

  it('validates camera commands when viewport is unavailable', async () => {
    const result = await executeConsoleCommand('tp 10 20 30');

    expect(result[0].type).toBe('error');
    expect(result[0].message).toContain('camera is not ready');
  });

  it('updates bounded editor settings', async () => {
    await executeConsoleCommand('radius 5000');
    await executeConsoleCommand('gizmo rotate');

    expect(useEditorStore.getState().worldStreamRadius).toBe(5000);
    expect(useEditorStore.getState().gizmoMode).toBe('rotate');
  });

  it('controls viewport shadows directly', async () => {
    const disabled = await executeConsoleCommand('shadows off');
    expect(disabled[0]).toMatchObject({
      message: 'Viewport shadows disabled',
      type: 'success'
    });
    expect(useSettingsStore.getState().settings.viewportShadowsEnabled).toBe(false);

    const status = await executeConsoleCommand('shadows status');
    expect(status[0].message).toBe('Viewport shadows are disabled');

    await executeConsoleCommand('shadow toggle');
    expect(useSettingsStore.getState().settings.viewportShadowsEnabled).toBe(true);
  });
});
