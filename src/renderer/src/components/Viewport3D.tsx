import React from 'react';
import { Layers } from 'lucide-react';
import { useViewportScene } from './viewport/useViewportScene';
import { ViewportHUD } from './viewport/ViewportHUD';
import { ViewportContextMenu } from './viewport/ViewportContextMenu';

export const Viewport3D: React.FC = () => {
  const {
    containerRef,
    contextMenuRef,
    isLoadingModel,
    hoverTooltip,
    objectContextMenu,
    contextObject,
    contextObjects,
    contextWorldInstance,
    gizmoMode,
    gizmoSpace,
    snapToObject,
    viewportDisplayMode,
    debugMaterialSlots,
    showWorldBackground,
    limitWorldMapRendering,
    worldMetrics,
    setGizmoMode,
    setGizmoSpace,
    toggleSnapToObject,
    setViewportDisplayMode,
    toggleDebugMaterialSlots,
    toggleWorldBackground,
    triggerFocus,
    duplicateObject,
    toggleObjectVisibility,
    toggleObjectLock,
    removeObject,
    addRemovedBuilding,
    closeContextMenu,
    handleDrop
  } = useViewportScene();

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      style={{ position: 'relative', width: '100%', height: '100%', userSelect: 'none' }}
    >
      <div ref={containerRef} style={{ width: '100%', height: '100%', outline: 'none' }} />

      {/* Loading Overlay */}
      {isLoadingModel && (
        <div
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
            background: 'rgba(18, 18, 20, 0.85)',
            border: '1px solid var(--accent-blue)',
            borderRadius: '6px',
            padding: '6px 12px',
            fontSize: '11px',
            color: 'var(--accent-blue)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
            pointerEvents: 'none'
          }}
        >
          <Layers size={13} className="spin" /> Loading DFF 3D Model...
        </div>
      )}

      {/* Material Debug Hover Tooltip */}
      {hoverTooltip && (
        <div
          style={{
            position: 'absolute',
            left: hoverTooltip.x,
            top: hoverTooltip.y,
            background: 'rgba(15, 15, 20, 0.92)',
            color: 'var(--accent-green)',
            border: '1px solid var(--accent-green)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.6)',
            padding: '4px 10px',
            borderRadius: '4px',
            fontSize: '11px',
            fontWeight: 600,
            pointerEvents: 'none',
            zIndex: 1000,
            whiteSpace: 'nowrap'
          }}
        >
          {hoverTooltip.text}
        </div>
      )}

      {objectContextMenu && (
        <ViewportContextMenu
          objectContextMenu={objectContextMenu}
          contextObject={contextObject}
          contextObjects={contextObjects}
          contextWorldInstance={contextWorldInstance}
          contextMenuRef={contextMenuRef}
          triggerFocus={triggerFocus}
          duplicateObject={duplicateObject}
          toggleObjectVisibility={toggleObjectVisibility}
          toggleObjectLock={toggleObjectLock}
          removeObject={removeObject}
          addRemovedBuilding={addRemovedBuilding}
          closeMenu={closeContextMenu}
        />
      )}

      <ViewportHUD
        gizmoMode={gizmoMode}
        gizmoSpace={gizmoSpace}
        snapToObject={snapToObject}
        viewportDisplayMode={viewportDisplayMode}
        debugMaterialSlots={debugMaterialSlots}
        showWorldBackground={showWorldBackground}
        limitWorldMapRendering={limitWorldMapRendering}
        worldMetrics={worldMetrics}
        setGizmoMode={setGizmoMode}
        setGizmoSpace={setGizmoSpace}
        toggleSnapToObject={toggleSnapToObject}
        setViewportDisplayMode={setViewportDisplayMode}
        toggleDebugMaterialSlots={toggleDebugMaterialSlots}
        toggleWorldBackground={toggleWorldBackground}
        triggerFocus={triggerFocus}
      />
    </div>
  );
};
