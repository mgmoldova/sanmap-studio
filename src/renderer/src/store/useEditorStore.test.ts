import { afterEach, describe, expect, it } from 'vitest';
import { useEditorStore } from './useEditorStore';

describe('editor material eyedropper state', () => {
  afterEach(() => {
    useEditorStore.getState().cancelMaterialEyedropper();
  });

  it('moves from picking to sampled material and finishes after application', () => {
    const store = useEditorStore.getState();
    store.toggleMaterialEyedropper();
    expect(useEditorStore.getState().materialEyedropperActive).toBe(true);

    useEditorStore.getState().setMaterialEyedropperSample({
      sourceObjectId: 'source-object',
      sourceObjectName: 'Office',
      sourceSlot: 2,
      override: {
        slot: 2,
        sourceModelId: 2257,
        txdName: 'office',
        textureName: 'office_wall',
        color: 0xffffffff
      }
    });

    expect(useEditorStore.getState().materialEyedropperSample?.override.textureName).toBe(
      'office_wall'
    );

    useEditorStore.getState().finishMaterialEyedropper();
    expect(useEditorStore.getState().materialEyedropperActive).toBe(false);
    expect(useEditorStore.getState().materialEyedropperSample).toBeNull();
  });
});
