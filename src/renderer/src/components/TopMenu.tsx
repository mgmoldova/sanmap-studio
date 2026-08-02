import React, { useEffect, useState } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { RecoveryCheckResult } from '@sanmap/shared';
import {
  Folder,
  Save,
  FilePlus,
  Undo2,
  Redo2,
  CheckCircle,
  AlertTriangle,
  History,
  Code,
  Upload,
  Settings
} from 'lucide-react';
import { PawnExportModal } from './PawnExportModal';
import { PawnImportModal } from './PawnImportModal';
import { SettingsModal } from './SettingsModal';

export const TopMenu: React.FC = () => {
  const {
    project,
    isDirty,
    currentFilePath,
    createProject,
    openProject,
    saveProject,
    canUndo,
    canRedo,
    undo,
    redo
  } = useProjectStore();

  const { settings, gtaFolderInfo, selectGtaFolder, indexProgress, isIndexing } =
    useSettingsStore();
  const indexPercent = Math.round(Math.max(0, Math.min(100, indexProgress?.percent ?? 0)));

  const [showPawnModal, setShowPawnModal] = useState(false);
  const [showImportPawnModal, setShowImportPawnModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showRecentMenu, setShowRecentMenu] = useState(false);
  const [recoveryData, setRecoveryData] = useState<RecoveryCheckResult | null>(null);

  // Check for crash recovery on mount
  useEffect(() => {
    const checkRecovery = async () => {
      if (window.sanMapApi) {
        const res = await window.sanMapApi.invoke('project:checkRecovery');
        if (res.hasRecovery && res.recoveryProject) {
          setRecoveryData(res);
        }
      }
    };
    checkRecovery();
  }, []);

  const handleRestoreRecovery = () => {
    if (recoveryData && recoveryData.recoveryProject) {
      useProjectStore.setState({
        project: recoveryData.recoveryProject,
        isDirty: true,
        currentFilePath: null
      });
      setRecoveryData(null);
    }
  };

  const handleDiscardRecovery = async () => {
    if (window.sanMapApi) {
      await window.sanMapApi.invoke('project:clearRecovery');
    }
    setRecoveryData(null);
  };

  return (
    <div
      style={{
        position: 'relative',
        zIndex: 1500,
        flexShrink: 0,
        overflow: 'visible',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: '42px',
        padding: '0 12px',
        background: 'var(--bg-panel)',
        borderBottom: '1px solid var(--border-color)',
        fontSize: '12px',
        userSelect: 'none'
      }}
    >
      {indexProgress && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: '48px',
            right: '12px',
            width: '340px',
            padding: '8px 10px',
            background: 'var(--bg-panel)',
            border:
              '1px solid ' +
              (indexProgress.phase === 'error'
                ? 'var(--accent-red)'
                : indexProgress.phase === 'complete'
                  ? 'var(--accent-green)'
                  : 'var(--border-highlight)'),
            borderRadius: '4px',
            boxShadow: '0 6px 18px rgba(0,0,0,0.35)',
            zIndex: 1001
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}
          >
            <span style={{ fontSize: '11px', fontWeight: 600 }}>
              {indexProgress.phase === 'error'
                ? 'Indexing failed'
                : indexProgress.phase === 'complete'
                  ? 'GTA index ready'
                  : 'Indexing GTA assets'}
            </span>
            <span
              style={{
                color: 'var(--text-muted)',
                fontFamily: 'var(--font-mono)',
                fontSize: '10px'
              }}
            >
              {indexPercent}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="GTA asset indexing progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={indexPercent}
            style={{
              height: '4px',
              marginTop: '7px',
              overflow: 'hidden',
              background: 'var(--bg-dark)',
              borderRadius: '2px'
            }}
          >
            <div
              className="index-progress__fill"
              style={{
                width: indexPercent + '%',
                height: '100%',
                background:
                  indexProgress.phase === 'error'
                    ? 'var(--accent-red)'
                    : indexProgress.phase === 'complete'
                      ? 'var(--accent-green)'
                      : 'var(--accent-blue)',
                borderRadius: 'inherit'
              }}
            />
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '12px',
              marginTop: '5px',
              color: 'var(--text-muted)',
              fontSize: '10px'
            }}
          >
            <span
              title={indexProgress.message}
              style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              {indexProgress.message}
            </span>
            {typeof indexProgress.current === 'number' &&
              typeof indexProgress.total === 'number' &&
              indexProgress.total > 0 && (
                <span style={{ flexShrink: 0, fontFamily: 'var(--font-mono)' }}>
                  {indexProgress.current}/{indexProgress.total}
                </span>
              )}
          </div>
        </div>
      )}

      {/* Crash Recovery Notification Banner */}
      {recoveryData && (
        <div
          style={{
            position: 'fixed',
            top: 48,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'var(--bg-panel)',
            border: '1px solid var(--accent-amber)',
            borderRadius: '6px',
            padding: '8px 16px',
            boxShadow: '0 6px 20px rgba(0,0,0,0.5)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            gap: '12px'
          }}
        >
          <AlertTriangle size={16} color="var(--accent-amber)" />
          <span>Unsaved changes recovered from previous crash.</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button onClick={handleDiscardRecovery} style={{ padding: '2px 8px' }}>
              Discard
            </button>
            <button
              onClick={handleRestoreRecovery}
              className="btn-primary"
              style={{ padding: '2px 8px' }}
            >
              Restore Project
            </button>
          </div>
        </div>
      )}

      {/* Brand & Main Commands */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--accent-cyan)' }}>
            SanMap Studio
          </span>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-main)' }}>
            {project.name} {isDirty ? '*' : ''}
          </span>
        </div>

        <div style={{ height: '16px', width: '1px', background: 'var(--border-color)' }} />

        {/* Undo & Redo Controls */}
        <button
          onClick={undo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          style={{ padding: '4px 6px' }}
        >
          <Undo2 size={14} color={canUndo ? 'var(--text-main)' : 'var(--text-dim)'} />
        </button>

        <button
          onClick={redo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
          style={{ padding: '4px 6px' }}
        >
          <Redo2 size={14} color={canRedo ? 'var(--text-main)' : 'var(--text-dim)'} />
        </button>

        <div style={{ height: '16px', width: '1px', background: 'var(--border-color)' }} />

        <button onClick={() => createProject()}>
          <FilePlus size={14} /> New
        </button>

        <div style={{ position: 'relative' }}>
          <button onClick={() => openProject()}>
            <Folder size={14} /> Open
          </button>
          {settings.recentProjects.length > 0 && (
            <button
              onClick={() => setShowRecentMenu(!showRecentMenu)}
              style={{ padding: '4px 5px', marginLeft: '2px' }}
              title="Recent Projects"
            >
              <History size={13} />
            </button>
          )}

          {showRecentMenu && settings.recentProjects.length > 0 && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                marginTop: '4px',
                background: 'var(--bg-panel)',
                border: '1px solid var(--border-color)',
                borderRadius: '4px',
                padding: '4px',
                minWidth: '240px',
                boxShadow: '0 6px 16px rgba(0,0,0,0.4)',
                zIndex: 10
              }}
            >
              <div style={{ fontSize: '10px', color: 'var(--text-dim)', padding: '4px 8px' }}>
                RECENT PROJECTS
              </div>
              {settings.recentProjects.map((p) => (
                <div
                  key={p}
                  onClick={() => {
                    setShowRecentMenu(false);
                    openProject(p);
                  }}
                  style={{
                    padding: '6px 8px',
                    fontSize: '11px',
                    cursor: 'pointer',
                    borderRadius: '3px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                  title={p}
                >
                  {p}
                </div>
              ))}
            </div>
          )}
        </div>

        <button onClick={() => saveProject(false)} className="btn-primary">
          <Save size={14} /> {currentFilePath ? (isDirty ? 'Save *' : 'Save') : 'Save As...'}
        </button>

        <button onClick={() => saveProject(true)}>Save As...</button>

        <div style={{ height: '16px', width: '1px', background: 'var(--border-color)' }} />

        <button onClick={() => setShowImportPawnModal(true)} title="Import Pawn Code (.pwn/.inc)">
          <Upload size={14} /> Import Pawn
        </button>

        <button onClick={() => setShowPawnModal(true)} title="Export Map to Pawn Code">
          <Code size={14} /> Export Pawn
        </button>
      </div>

      {/* GTA SA Folder Selector & Status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <button onClick={selectGtaFolder} disabled={isIndexing}>
          <Folder size={14} /> {isIndexing ? 'Indexing GTA...' : 'Select GTA SA Directory'}
        </button>

        {gtaFolderInfo ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11px',
              background: 'var(--bg-panel)',
              padding: '4px 8px',
              borderRadius: '4px',
              border: `1px solid ${gtaFolderInfo.isValid ? 'var(--accent-green)' : 'var(--accent-amber)'}`
            }}
          >
            {gtaFolderInfo.isValid ? (
              <CheckCircle size={13} color="var(--accent-green)" />
            ) : (
              <AlertTriangle size={13} color="var(--accent-amber)" />
            )}
            <span
              style={{
                maxWidth: '200px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                color: 'var(--text-muted)'
              }}
              title={gtaFolderInfo.path}
            >
              {gtaFolderInfo.path}
            </span>
          </div>
        ) : (
          <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>No GTA path selected</span>
        )}

        <button onClick={() => setShowSettingsModal(true)} title="Settings">
          <Settings size={14} />
        </button>
      </div>

      {showPawnModal && (
        <PawnExportModal isOpen={showPawnModal} onClose={() => setShowPawnModal(false)} />
      )}

      {showImportPawnModal && (
        <PawnImportModal
          isOpen={showImportPawnModal}
          onClose={() => setShowImportPawnModal(false)}
        />
      )}

      {showSettingsModal && (
        <SettingsModal isOpen={showSettingsModal} onClose={() => setShowSettingsModal(false)} />
      )}
    </div>
  );
};
