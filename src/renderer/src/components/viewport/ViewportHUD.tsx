import React from 'react';
import {
  GizmoMode,
  GizmoSpace,
  useEditorStore,
  ViewportDisplayMode
} from '../../store/useEditorStore';
import { WorldStreamerMetrics } from '../../utils/world-streamer';
import { viewportCameraController } from '../../utils/viewport-camera-controller';
import {
  Move,
  RotateCw,
  CopyPlus,
  Compass,
  Eye,
  Globe,
  Crosshair,
  RotateCcw,
  Box,
  Video,
  ZoomIn,
  ZoomOut,
  Magnet,
  Pipette,
  Grid3X3
} from 'lucide-react';

interface ViewportHUDProps {
  gizmoMode: GizmoMode;
  gizmoSpace: GizmoSpace;
  snapToObject: boolean;
  viewportDisplayMode: ViewportDisplayMode;
  debugMaterialSlots: boolean;
  showWorldBackground: boolean;
  limitWorldMapRendering: boolean;
  worldMetrics: WorldStreamerMetrics | null;
  setGizmoMode: (mode: GizmoMode) => void;
  setGizmoSpace: (space: GizmoSpace) => void;
  toggleSnapToObject: () => void;
  setViewportDisplayMode: (mode: ViewportDisplayMode) => void;
  toggleDebugMaterialSlots: () => void;
  toggleWorldBackground: () => void;
  triggerFocus: () => void;
}

interface ToolbarIconButtonProps {
  tooltip: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

const ToolbarIconButton: React.FC<ToolbarIconButtonProps> = ({
  tooltip,
  active,
  onClick,
  children
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`viewport-hud__icon-button viewport-hud__tooltip${active ? ' btn-primary' : ''}`}
    data-tooltip={tooltip}
    aria-label={tooltip}
    aria-pressed={active}
  >
    {children}
  </button>
);

export const ViewportHUD: React.FC<ViewportHUDProps> = ({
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
  triggerFocus
}) => {
  const cameraFov = useEditorStore((state) => state.cameraFov);
  const setCameraFov = useEditorStore((state) => state.setCameraFov);
  const materialEyedropperActive = useEditorStore((state) => state.materialEyedropperActive);
  const materialEyedropperSample = useEditorStore((state) => state.materialEyedropperSample);
  const toggleMaterialEyedropper = useEditorStore((state) => state.toggleMaterialEyedropper);

  const handleFovChange = (delta: number) => {
    const nextFov = viewportCameraController.setFov(cameraFov + delta);
    setCameraFov(nextFov);
  };

  const materialEyedropperTooltip = materialEyedropperActive
    ? materialEyedropperSample
      ? `Apply ${materialEyedropperSample.override.textureName || 'the sampled material'} to a target slot. Esc cancels.`
      : 'Pick a viewport material. Esc cancels.'
    : 'Material pipette: pick a material, then apply it to a target slot';

  const worldMapTooltip = limitWorldMapRendering
    ? `GTA world map: ${showWorldBackground ? 'on' : 'off'} (limited rendering)`
    : `GTA world map: ${showWorldBackground ? 'on' : 'off'} (complete detailed map)`;

  const worldMetricsTooltip =
    showWorldBackground && worldMetrics
      ? worldMetrics.renderMode === 'full'
        ? `${worldMetrics.loadedInstanceCount} of ${worldMetrics.totalWorldInstanceCount} world objects loaded${
            worldMetrics.isStreamingActive ? '. Loading is still in progress.' : '.'
          }${
            worldMetrics.failedInstanceCount > 0
              ? ` ${worldMetrics.failedInstanceCount} unavailable.`
              : ''
          }`
        : `${worldMetrics.loadedInstanceCount} of ${worldMetrics.targetInstanceCount} nearby objects loaded within ${worldMetrics.streamRadius}m (maximum ${worldMetrics.maxActiveInstances}).${
            worldMetrics.failedInstanceCount > 0
              ? ` ${worldMetrics.failedInstanceCount} unavailable.`
              : ''
          }`
      : '';

  return (
    <>
      {/* Viewport Floating Toolbar (Top-Left) */}
      <div
        role="toolbar"
        aria-label="Viewport tools"
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          display: 'flex',
          gap: '6px',
          background: 'var(--bg-panel)',
          border: '1px solid var(--border-color)',
          borderRadius: '6px',
          padding: '4px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
          zIndex: 100
        }}
      >
        <ToolbarIconButton
          onClick={() => setGizmoMode('translate')}
          active={gizmoMode === 'translate'}
          tooltip="Move mode (1)"
        >
          <Move size={15} />
        </ToolbarIconButton>
        <ToolbarIconButton
          onClick={() => setGizmoMode('rotate')}
          active={gizmoMode === 'rotate'}
          tooltip="Rotate mode (2)"
        >
          <RotateCw size={15} />
        </ToolbarIconButton>
        <ToolbarIconButton
          onClick={() => setGizmoMode('duplicate')}
          active={gizmoMode === 'duplicate'}
          tooltip="Transform: drag an axis to duplicate by the selection size (3)"
        >
          <CopyPlus size={15} />
        </ToolbarIconButton>

        <div style={{ width: '1px', background: 'var(--border-color)', margin: '0 2px' }} />

        <ToolbarIconButton
          onClick={() => setGizmoSpace(gizmoSpace === 'world' ? 'local' : 'world')}
          active={gizmoSpace === 'local'}
          tooltip={`Coordinate space: ${gizmoSpace}. Toggle with L`}
        >
          <Compass size={15} />
        </ToolbarIconButton>
        <ToolbarIconButton
          onClick={toggleSnapToObject}
          active={snapToObject}
          tooltip={`Snap to surface: ${snapToObject ? 'on' : 'off'}`}
        >
          <Magnet size={15} />
        </ToolbarIconButton>

        <ToolbarIconButton
          onClick={() =>
            setViewportDisplayMode(viewportDisplayMode === 'wireframe' ? 'shaded' : 'wireframe')
          }
          active={viewportDisplayMode === 'wireframe'}
          tooltip={`Wireframe view: ${viewportDisplayMode === 'wireframe' ? 'on' : 'off'}`}
        >
          <Grid3X3 size={15} />
        </ToolbarIconButton>

        <ToolbarIconButton
          onClick={toggleDebugMaterialSlots}
          active={debugMaterialSlots}
          tooltip={`Material slot debug view: ${debugMaterialSlots ? 'on' : 'off'}`}
        >
          <Eye size={15} />
        </ToolbarIconButton>

        <ToolbarIconButton
          onClick={toggleMaterialEyedropper}
          active={materialEyedropperActive}
          tooltip={materialEyedropperTooltip}
        >
          <Pipette size={15} />
        </ToolbarIconButton>

        <div style={{ width: '1px', background: 'var(--border-color)', margin: '0 2px' }} />

        <ToolbarIconButton
          onClick={toggleWorldBackground}
          active={showWorldBackground}
          tooltip={worldMapTooltip}
        >
          <Globe size={15} />
        </ToolbarIconButton>

        {showWorldBackground && worldMetrics && (
          <span
            className="viewport-hud__metrics viewport-hud__tooltip"
            data-tooltip={worldMetricsTooltip}
            aria-label={worldMetricsTooltip}
            style={{
              fontSize: '10px',
              color: 'var(--accent-green)',
              background: 'var(--bg-dark)',
              padding: '2px 6px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            {worldMetrics.loadedInstanceCount}/
            {worldMetrics.renderMode === 'full'
              ? worldMetrics.totalWorldInstanceCount
              : worldMetrics.targetInstanceCount}
            {worldMetrics.failedInstanceCount > 0 && ` · !${worldMetrics.failedInstanceCount}`}
          </span>
        )}
      </div>

      {/* 3D Editor Viewport Navigation Controls Overlay (Top-Right) */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 12,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: '6px',
          zIndex: 100
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            padding: '4px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
          }}
        >
          <button
            onClick={triggerFocus}
            style={{ padding: '4px 8px', fontSize: '11px' }}
            title="Focus Selected Object (F)"
          >
            <Crosshair size={13} color="var(--accent-blue)" /> Focus (F)
          </button>

          <div style={{ width: '1px', background: 'var(--border-color)', margin: '0 2px' }} />

          <button
            onClick={() => viewportCameraController.setView('top')}
            style={{ padding: '4px 7px', fontSize: '11px' }}
            title="Top View (Numpad 7)"
          >
            Top
          </button>
          <button
            onClick={() => viewportCameraController.setView('front')}
            style={{ padding: '4px 7px', fontSize: '11px' }}
            title="Front View (Numpad 1)"
          >
            Front
          </button>
          <button
            onClick={() => viewportCameraController.setView('right')}
            style={{ padding: '4px 7px', fontSize: '11px' }}
            title="Right View (Numpad 3)"
          >
            Right
          </button>
          <button
            onClick={() => viewportCameraController.setView('isometric')}
            style={{ padding: '4px 7px', fontSize: '11px' }}
            title="Isometric View (Numpad 0)"
          >
            <Box size={12} /> Iso
          </button>

          <div style={{ width: '1px', background: 'var(--border-color)', margin: '0 2px' }} />

          <button
            onClick={() => viewportCameraController.reset()}
            style={{ padding: '4px 8px', fontSize: '11px' }}
            title="Reset Camera View (Home)"
          >
            <RotateCcw size={12} /> Reset
          </button>
        </div>

        {/* Camera Angle / FOV Control Widget */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            background: 'rgba(20, 20, 26, 0.88)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            padding: '3px 6px',
            fontSize: '11px',
            color: 'var(--text-muted)'
          }}
          title="Camera Field of View Angle (FOV). Scroll mouse wheel + Shift/Ctrl over viewport or use +/- to adjust angle."
        >
          <Video size={12} color="var(--accent-green)" />
          <span style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '10px' }}>
            FOV: {cameraFov}°
          </span>
          <button
            onClick={() => handleFovChange(-5)}
            style={{ padding: '2px 5px', fontSize: '10px', lineHeight: 1 }}
            title="Decrease FOV Angle (-5°)"
          >
            <ZoomIn size={11} /> -
          </button>
          <button
            onClick={() => handleFovChange(5)}
            style={{ padding: '2px 5px', fontSize: '10px', lineHeight: 1 }}
            title="Increase FOV Angle (+5°)"
          >
            <ZoomOut size={11} /> +
          </button>
        </div>
      </div>

      {/* Camera Navigation Hint */}
      <div
        title="Click viewport first. Mouse: orbit/pan/zoom. Wheel + Shift/Ctrl: FOV angle. Numpad 1/3/7: front/right/top; Numpad 0: isometric; Home: reset."
        style={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          padding: '5px 8px',
          borderRadius: '5px',
          border: '1px solid var(--border-color)',
          background: 'rgba(24, 24, 28, 0.88)',
          color: 'var(--text-muted)',
          fontSize: '10px',
          letterSpacing: '0.2px',
          pointerEvents: 'none'
        }}
      >
        WASD move · Q/E height · Wheel+Shift FOV · Shift boost · Alt precise · F focus
      </div>
    </>
  );
};
