import React, { useEffect, useRef } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { useEditorStore } from '../store/useEditorStore';
import { Box, Eye, EyeOff, Lock, Unlock, Copy, Trash2 } from 'lucide-react';
import { GroupInspector } from './inspector/GroupInspector';
import { ObjectTransformSection } from './inspector/ObjectTransformSection';
import { ObjectMaterialEditor } from './inspector/ObjectMaterialEditor';
import { ObjectDiagnosticsSection } from './inspector/ObjectDiagnosticsSection';

export const Inspector: React.FC = () => {
  const {
    project,
    selectedObjectId,
    selectedGroupId,
    updateObjectTransform,
    updateObjectName,
    updateObject,
    duplicateObject,
    removeObject,
    applyMaterialOverride,
    removeMaterialOverride,
    copyMaterialOverride,
    applyMaterialText,
    removeMaterialText,
    updateGroupTransform,
    updateGroupName,
    toggleGroupVisibility,
    toggleGroupLock,
    removeGroup
  } = useProjectStore();

  const {
    modelDiagnosticsMap,
    debugMaterialSlots,
    toggleDebugMaterialSlots,
    selectedMaterialSlot,
    setSelectedMaterialSlot
  } = useEditorStore();

  const inspectorScrollRef = useRef<HTMLDivElement | null>(null);

  const selectedObj = project.objects.find((o) => o.uuid === selectedObjectId);
  const selectedGrp = (project.groups || []).find((g) => g.uuid === selectedGroupId);

  useEffect(() => {
    inspectorScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [selectedObjectId, selectedGroupId]);

  if (selectedGrp) {
    const childObjs = project.objects.filter((o) => o.groupId === selectedGrp.uuid);
    return (
      <GroupInspector
        selectedGrp={selectedGrp}
        childCount={childObjs.length}
        updateGroupName={updateGroupName}
        updateGroupTransform={updateGroupTransform}
        toggleGroupVisibility={toggleGroupVisibility}
        toggleGroupLock={toggleGroupLock}
        removeGroup={removeGroup}
      />
    );
  }

  if (!selectedObj) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          background: 'var(--bg-panel)',
          borderLeft: '1px solid var(--border-color)',
          padding: '24px',
          color: 'var(--text-dim)',
          fontSize: '12px',
          textAlign: 'center'
        }}
      >
        <Box size={36} style={{ marginBottom: '12px', opacity: 0.4 }} />
        <div>No Object Selected</div>
        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
          Select an object in the Scene Hierarchy or 3D Viewport to inspect properties & material
          slots.
        </div>
      </div>
    );
  }

  const modelDiag = selectedObj.modelId ? modelDiagnosticsMap[selectedObj.modelId] : undefined;
  const numMaterialSlots = modelDiag ? Math.max(1, modelDiag.materialCount) : 4;
  const availableSlots = Array.from({ length: numMaterialSlots }, (_, i) => i);
  const activeSlot = selectedMaterialSlot !== null ? selectedMaterialSlot : 0;

  return (
    <div
      ref={inspectorScrollRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--bg-panel)',
        borderLeft: '1px solid var(--border-color)',
        overflowY: 'auto'
      }}
    >
      {/* Inspector Header */}
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <span
          style={{
            fontWeight: 600,
            fontSize: '12px',
            textTransform: 'uppercase',
            letterSpacing: '0.5px'
          }}
        >
          Inspector
        </span>

        <div style={{ display: 'flex', gap: '4px' }}>
          <button
            onClick={() => updateObject(selectedObj.uuid, { visible: !selectedObj.visible })}
            title="Toggle Visibility"
            style={{ padding: '4px' }}
          >
            {selectedObj.visible ? (
              <Eye size={13} />
            ) : (
              <EyeOff size={13} color="var(--accent-red)" />
            )}
          </button>
          <button
            onClick={() => updateObject(selectedObj.uuid, { locked: !selectedObj.locked })}
            title="Toggle Lock"
            style={{ padding: '4px' }}
          >
            {selectedObj.locked ? (
              <Lock size={13} color="var(--accent-amber)" />
            ) : (
              <Unlock size={13} />
            )}
          </button>
          <button
            onClick={() => duplicateObject(selectedObj.uuid)}
            title="Duplicate Object"
            style={{ padding: '4px' }}
          >
            <Copy size={13} />
          </button>
          <button
            onClick={() => removeObject(selectedObj.uuid)}
            title="Delete Object"
            style={{ padding: '4px', color: 'var(--accent-red)' }}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <ObjectTransformSection
          selectedObj={selectedObj}
          updateObjectName={updateObjectName}
          updateObject={updateObject}
          updateObjectTransform={updateObjectTransform}
        />

        <ObjectMaterialEditor
          selectedObj={selectedObj}
          availableSlots={availableSlots}
          activeSlot={activeSlot}
          debugMaterialSlots={debugMaterialSlots}
          toggleDebugMaterialSlots={toggleDebugMaterialSlots}
          setSelectedMaterialSlot={setSelectedMaterialSlot}
          applyMaterialOverride={applyMaterialOverride}
          removeMaterialOverride={removeMaterialOverride}
          copyMaterialOverride={copyMaterialOverride}
          applyMaterialText={applyMaterialText}
          removeMaterialText={removeMaterialText}
        />

        <ObjectDiagnosticsSection selectedObj={selectedObj} modelDiag={modelDiag} />
      </div>
    </div>
  );
};
