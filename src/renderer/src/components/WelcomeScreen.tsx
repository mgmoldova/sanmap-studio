import React from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { useSettingsStore } from '../store/useSettingsStore';
import {
  FilePlus,
  Folder,
  Upload,
  FolderSearch,
  Clock,
  Sparkles,
  CheckCircle,
  AlertTriangle
} from 'lucide-react';

interface WelcomeScreenProps {
  onOpenImportModal: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onOpenImportModal }) => {
  const { createProject, openProject } = useProjectStore();
  const { settings, gtaFolderInfo, selectGtaFolder } = useSettingsStore();

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100%',
        width: '100%',
        background: 'radial-gradient(circle at center, #1a1a24 0%, #0d0d12 100%)',
        padding: '32px',
        boxSizing: 'border-box',
        userSelect: 'none'
      }}
    >
      <div
        style={{
          maxWidth: '680px',
          width: '100%',
          background: 'var(--bg-panel)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          padding: '32px',
          boxShadow: '0 12px 36px rgba(0,0,0,0.6)',
          display: 'flex',
          flexDirection: 'column',
          gap: '24px'
        }}
      >
        {/* Header Branding */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, var(--accent-cyan), var(--accent-blue))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(0,122,204,0.4)'
              }}
            >
              <Sparkles size={24} color="#fff" />
            </div>

            <div>
              <h1
                style={{
                  margin: 0,
                  fontSize: '20px',
                  fontWeight: 700,
                  color: 'var(--accent-cyan)'
                }}
              >
                SanMap Studio
              </h1>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                GTA SA & SA-MP Visual Map Editor & Retexturing Suite • v0.1.0
              </div>
            </div>
          </div>

          <span
            style={{
              fontSize: '11px',
              fontWeight: 600,
              background: 'rgba(0,122,204,0.15)',
              color: 'var(--accent-blue)',
              border: '1px solid var(--accent-blue)',
              padding: '2px 8px',
              borderRadius: '12px'
            }}
          >
            Release Candidate v0.1
          </span>
        </div>

        {/* Primary Action Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div
            onClick={() => createProject()}
            style={{
              background: 'var(--bg-dark)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              cursor: 'pointer',
              transition: 'border 0.2s'
            }}
            className="card-hover"
          >
            <FilePlus size={24} color="var(--accent-cyan)" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-main)' }}>
                Create New Project
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Start a fresh 3D map project
              </div>
            </div>
          </div>

          <div
            onClick={() => openProject()}
            style={{
              background: 'var(--bg-dark)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              cursor: 'pointer',
              transition: 'border 0.2s'
            }}
            className="card-hover"
          >
            <Folder size={24} color="var(--accent-green)" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-main)' }}>
                Open Project (.sanmap)
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Open an existing .sanmap project file
              </div>
            </div>
          </div>

          <div
            onClick={onOpenImportModal}
            style={{
              background: 'var(--bg-dark)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              cursor: 'pointer',
              transition: 'border 0.2s'
            }}
            className="card-hover"
          >
            <Upload size={24} color="var(--accent-amber)" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-main)' }}>
                Import Pawn Code
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Import CreateObject / Streamer .pwn code
              </div>
            </div>
          </div>

          <div
            onClick={selectGtaFolder}
            style={{
              background: 'var(--bg-dark)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              cursor: 'pointer',
              transition: 'border 0.2s'
            }}
            className="card-hover"
          >
            <FolderSearch size={24} color="var(--accent-red)" />
            <div>
              <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-main)' }}>
                GTA SA Path
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {gtaFolderInfo?.isValid ? 'Directory linked' : 'Select GTA SA folder'}
              </div>
            </div>
          </div>
        </div>

        {/* GTA SA Path Status Banner */}
        <div
          style={{
            background: 'var(--bg-dark)',
            border: `1px solid ${gtaFolderInfo?.isValid ? 'var(--accent-green)' : 'var(--accent-amber)'}`,
            borderRadius: '6px',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {gtaFolderInfo?.isValid ? (
              <CheckCircle size={16} color="var(--accent-green)" />
            ) : (
              <AlertTriangle size={16} color="var(--accent-amber)" />
            )}
            <div>
              <span style={{ fontWeight: 600 }}>GTA SA Directory: </span>
              <span style={{ color: 'var(--text-muted)' }}>
                {gtaFolderInfo?.isValid ? gtaFolderInfo.path : 'No valid directory selected'}
              </span>
            </div>
          </div>

          <button onClick={selectGtaFolder} style={{ padding: '2px 8px', fontSize: '11px' }}>
            Configure
          </button>
        </div>

        {/* Recent Projects List */}
        {settings.recentProjects.length > 0 && (
          <div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12px',
                color: 'var(--text-muted)',
                marginBottom: '8px'
              }}
            >
              <Clock size={14} /> Recent Projects
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {settings.recentProjects.slice(0, 5).map((filePath) => (
                <div
                  key={filePath}
                  onClick={() => openProject(filePath)}
                  style={{
                    background: 'var(--bg-dark)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    padding: '8px 12px',
                    fontSize: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer'
                  }}
                  className="card-hover"
                >
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {filePath}
                  </span>
                  <span style={{ color: 'var(--accent-blue)', fontSize: '11px' }}>Open →</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
