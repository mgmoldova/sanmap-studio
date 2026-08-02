import React, { useEffect, useState, useRef } from 'react';
import { TopMenu } from './components/TopMenu';
import { SceneHierarchy } from './components/SceneHierarchy';
import { Viewport3D } from './components/Viewport3D';
import { Inspector } from './components/Inspector';
import { BottomPanel } from './components/BottomPanel';
import { useSettingsStore } from './store/useSettingsStore';
import { useProjectStore } from './store/useProjectStore';

export const App: React.FC = () => {
  const { loadSettings, settings, initializeIndexProgressListener } = useSettingsStore();
  const {
    project,
    saveProject,
    openProject,
    createProject,
    undo,
    redo,
    duplicateObjects,
    isDirty
  } = useProjectStore();

  // Resizable panel dimensions
  const [leftWidth, setLeftWidth] = useState(260);
  const [rightWidth, setRightWidth] = useState(300);
  const [bottomHeight, setBottomHeight] = useState(160);

  const isResizingLeft = useRef(false);
  const isResizingRight = useRef(false);
  const isResizingBottom = useRef(false);

  useEffect(() => {
    const unsubscribe = initializeIndexProgressListener();
    void loadSettings();
    return unsubscribe;
  }, [initializeIndexProgressListener, loadSettings]);

  // Periodic Autosave effect
  useEffect(() => {
    const intervalMs = (settings.autosaveIntervalSeconds || 60) * 1000;
    const autosaveTimer = setInterval(async () => {
      if (isDirty && window.sanMapApi) {
        await window.sanMapApi.invoke('project:autosave', { project });
      }
    }, intervalMs);

    return () => clearInterval(autosaveTimer);
  }, [project, isDirty, settings.autosaveIntervalSeconds]);

  // Global Keybindings Listener (Ctrl+S, Ctrl+Shift+S, Ctrl+O, Ctrl+Z, Ctrl+Y)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing inside an input or textarea
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      const isCtrl = e.ctrlKey || e.metaKey;

      // Ctrl+S / Ctrl+Shift+S -> Save / Save As
      if (isCtrl && (e.key === 's' || e.key === 'S' || e.key === 'ы' || e.key === 'Ы')) {
        e.preventDefault();
        saveProject(e.shiftKey);
      }

      // Ctrl+O -> Open
      if (
        isCtrl &&
        !e.shiftKey &&
        (e.key === 'o' || e.key === 'O' || e.key === 'щ' || e.key === 'Щ')
      ) {
        e.preventDefault();
        openProject();
      }

      // Ctrl+Z -> Undo
      if (
        isCtrl &&
        !e.shiftKey &&
        (e.key === 'z' || e.key === 'Z' || e.key === 'я' || e.key === 'Я')
      ) {
        e.preventDefault();
        undo();
      }

      // Ctrl+Y or Ctrl+Shift+Z -> Redo
      if (
        (isCtrl && (e.key === 'y' || e.key === 'Y' || e.key === 'н' || e.key === 'Н')) ||
        (isCtrl && e.shiftKey && (e.key === 'z' || e.key === 'Z' || e.key === 'я' || e.key === 'Я'))
      ) {
        e.preventDefault();
        redo();
      }

      // Ctrl+N -> New
      if (
        isCtrl &&
        !e.shiftKey &&
        (e.key === 'n' || e.key === 'N' || e.key === 'т' || e.key === 'Т')
      ) {
        e.preventDefault();
        createProject();
      }

      // Ctrl+D -> Duplicate the current selection in place
      if (isCtrl && !e.shiftKey && !e.repeat && e.code === 'KeyD') {
        e.preventDefault();
        duplicateObjects();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [saveProject, openProject, createProject, undo, redo, duplicateObjects]);

  // Handle panel resizing
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isResizingLeft.current) {
        setLeftWidth(Math.max(180, Math.min(450, e.clientX)));
      }
      if (isResizingRight.current) {
        setRightWidth(Math.max(220, Math.min(500, window.innerWidth - e.clientX)));
      }
      if (isResizingBottom.current) {
        setBottomHeight(Math.max(100, Math.min(450, window.innerHeight - e.clientY)));
      }
    };

    const handleMouseUp = () => {
      isResizingLeft.current = false;
      isResizingRight.current = false;
      isResizingBottom.current = false;
      document.body.style.cursor = 'default';
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden'
      }}
    >
      {/* Top Header */}
      <TopMenu />

      {/* Main Workspace Area */}
      <div style={{ display: 'flex', flex: 1, position: 'relative', overflow: 'hidden' }}>
        {/* Left Scene Hierarchy */}
        <div style={{ width: `${leftWidth}px`, height: '100%', flexShrink: 0 }}>
          <SceneHierarchy />
        </div>

        {/* Left Drag Splitter */}
        <div
          onMouseDown={() => {
            isResizingLeft.current = true;
            document.body.style.cursor = 'col-resize';
          }}
          style={{
            width: '4px',
            cursor: 'col-resize',
            background: 'var(--border-color)',
            zIndex: 5
          }}
        />

        {/* Center Area (Viewport + Bottom Panel) */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            height: '100%',
            overflow: 'hidden'
          }}
        >
          {/* 3D Viewport */}
          <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
            <Viewport3D />
          </div>

          {/* Bottom Drag Splitter */}
          <div
            onMouseDown={() => {
              isResizingBottom.current = true;
              document.body.style.cursor = 'row-resize';
            }}
            style={{
              height: '4px',
              cursor: 'row-resize',
              background: 'var(--border-color)',
              zIndex: 5
            }}
          />

          {/* Bottom Panel */}
          <div style={{ height: `${bottomHeight}px`, width: '100%', flexShrink: 0 }}>
            <BottomPanel />
          </div>
        </div>

        {/* Right Drag Splitter */}
        <div
          onMouseDown={() => {
            isResizingRight.current = true;
            document.body.style.cursor = 'col-resize';
          }}
          style={{
            width: '4px',
            cursor: 'col-resize',
            background: 'var(--border-color)',
            zIndex: 5
          }}
        />

        {/* Right Inspector */}
        <div style={{ width: `${rightWidth}px`, height: '100%', flexShrink: 0 }}>
          <Inspector />
        </div>
      </div>
    </div>
  );
};

export default App;
