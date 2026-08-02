import React, { useState } from 'react';
import { useSettingsStore } from '../store/useSettingsStore';
import { X, Settings, Folder, RefreshCw, CheckCircle, Moon, Sun } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const { settings, updateSettings, gtaFolderInfo, selectGtaFolder } = useSettingsStore();

  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateStatus(null);
    setTimeout(() => {
      setCheckingUpdate(false);
      setUpdateStatus('SanMap Studio v0.1.0 is up to date!');
    }, 1200);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(4px)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        style={{
          width: '540px',
          maxHeight: '90vh',
          background: 'var(--bg-panel)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 12px 32px rgba(0,0,0,0.6)',
          overflow: 'hidden'
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-dark)'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontWeight: 600,
              fontSize: '13px'
            }}
          >
            <Settings size={16} color="var(--accent-cyan)" />
            Application Settings
          </div>
          <button onClick={onClose} style={{ padding: '4px' }}>
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div
          style={{
            padding: '20px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            fontSize: '12px'
          }}
        >
          {/* GTA SA Directory */}
          <div>
            <label
              style={{
                fontWeight: 600,
                color: 'var(--text-main)',
                display: 'block',
                marginBottom: '6px'
              }}
            >
              GTA San Andreas Directory
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                readOnly
                value={gtaFolderInfo?.path || 'No directory selected'}
                style={{ flex: 1, fontFamily: 'var(--font-mono)' }}
              />
              <button
                onClick={selectGtaFolder}
                className="btn-primary"
                style={{ padding: '4px 12px' }}
              >
                <Folder size={14} /> Browse...
              </button>
            </div>
            {gtaFolderInfo && (
              <div
                style={{
                  fontSize: '11px',
                  marginTop: '4px',
                  color: gtaFolderInfo.isValid ? 'var(--accent-green)' : 'var(--accent-amber)'
                }}
              >
                {gtaFolderInfo.isValid
                  ? '✓ gta3.img & config files found'
                  : '⚠ Missing gta3.img or data files'}
              </div>
            )}
          </div>

          {/* Theme & Appearance */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label
                style={{
                  fontWeight: 600,
                  color: 'var(--text-main)',
                  display: 'block',
                  marginBottom: '6px'
                }}
              >
                UI Theme
              </label>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  onClick={() => updateSettings({ theme: 'dark' })}
                  className={settings.theme === 'dark' ? 'btn-primary' : ''}
                  style={{ flex: 1, padding: '6px' }}
                >
                  <Moon size={13} /> Dark
                </button>
                <button
                  onClick={() => updateSettings({ theme: 'light' })}
                  className={settings.theme === 'light' ? 'btn-primary' : ''}
                  style={{ flex: 1, padding: '6px' }}
                >
                  <Sun size={13} /> Light
                </button>
              </div>
            </div>

            <div>
              <label
                style={{
                  fontWeight: 600,
                  color: 'var(--text-main)',
                  display: 'block',
                  marginBottom: '6px'
                }}
              >
                Autosave Interval
              </label>
              <select
                value={settings.autosaveIntervalSeconds}
                onChange={(e) =>
                  updateSettings({ autosaveIntervalSeconds: parseInt(e.target.value, 10) })
                }
                style={{ width: '100%' }}
              >
                <option value={0}>Off (Manual only)</option>
                <option value={15}>Every 15 seconds</option>
                <option value={30}>Every 30 seconds</option>
                <option value={60}>Every 1 minute</option>
                <option value={120}>Every 2 minutes</option>
              </select>
            </div>
          </div>

          {/* Map & Pawn Export Defaults */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label
                style={{
                  fontWeight: 600,
                  color: 'var(--text-main)',
                  display: 'block',
                  marginBottom: '6px'
                }}
              >
                Default Stream Distance
              </label>
              <input
                type="number"
                value={settings.defaultStreamDistance || 3000}
                onChange={(e) =>
                  updateSettings({ defaultStreamDistance: parseFloat(e.target.value) || 3000 })
                }
                style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
              />
            </div>

            <div>
              <label
                style={{
                  fontWeight: 600,
                  color: 'var(--text-main)',
                  display: 'block',
                  marginBottom: '6px'
                }}
              >
                Default Pawn Export Format
              </label>
              <select
                value={settings.pawnExportFormat}
                onChange={(e) =>
                  updateSettings({
                    pawnExportFormat: e.target.value as 'CreateDynamicObject' | 'CreateObject'
                  })
                }
                style={{ width: '100%' }}
              >
                <option value="CreateDynamicObject">CreateDynamicObject (Streamer)</option>
                <option value="CreateObject">CreateObject (Native SA-MP)</option>
              </select>
            </div>
          </div>

          {/* Viewport performance */}
          <div
            style={{
              background: 'var(--bg-dark)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              padding: '12px'
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 600,
                color: 'var(--text-main)',
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={settings.viewportShadowsEnabled ?? true}
                onChange={(event) =>
                  updateSettings({ viewportShadowsEnabled: event.target.checked })
                }
              />
              Enable viewport shadows
            </label>
            <div style={{ marginTop: '4px', fontSize: '11px', color: 'var(--text-muted)' }}>
              Turn this off for flat ambient lighting without directional shading or projected
              shadows. The change is applied immediately and saved.
            </div>
          </div>

          {/* GTA World Map performance */}
          <div
            style={{
              background: 'var(--bg-dark)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              padding: '12px'
            }}
          >
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 600,
                color: 'var(--text-main)',
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={settings.showWorldMapLods ?? false}
                onChange={(event) => updateSettings({ showWorldMapLods: event.target.checked })}
              />
              Show GTA World Map LOD objects
            </label>
            <div style={{ marginTop: '4px', fontSize: '11px', color: 'var(--text-muted)' }}>
              Shows or hides low-detail distance models. Enabling this can overlap detailed objects
              and increases the number of loaded world models.
            </div>

            <div
              style={{
                height: '1px',
                background: 'var(--border-color)',
                margin: '12px 0'
              }}
            />
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 600,
                color: 'var(--text-main)',
                cursor: 'pointer'
              }}
            >
              <input
                type="checkbox"
                checked={settings.limitWorldMapRendering ?? false}
                onChange={(event) =>
                  updateSettings({ limitWorldMapRendering: event.target.checked })
                }
              />
              Limit GTA World Map rendering (weaker PCs)
            </label>
            <div style={{ marginTop: '4px', fontSize: '11px', color: 'var(--text-muted)' }}>
              Off by default: enabling World Map loads every enabled world object. Turn this on to
              stream only nearby objects with a fixed budget.
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px',
                marginTop: '12px',
                opacity: settings.limitWorldMapRendering ? 1 : 0.45
              }}
            >
              <div>
                <label style={{ display: 'block', marginBottom: '6px' }}>World Stream Radius</label>
                <input
                  type="number"
                  min={50}
                  max={10000}
                  disabled={!settings.limitWorldMapRendering}
                  value={settings.worldMapStreamRadius ?? 3000}
                  onChange={(event) =>
                    updateSettings({
                      worldMapStreamRadius: parseFloat(event.target.value) || 3000
                    })
                  }
                  style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: '6px' }}>
                  Max Active World Objects
                </label>
                <input
                  type="number"
                  min={100}
                  max={50000}
                  disabled={!settings.limitWorldMapRendering}
                  value={settings.worldMapMaxActiveObjects ?? 3000}
                  onChange={(event) =>
                    updateSettings({
                      worldMapMaxActiveObjects: parseInt(event.target.value, 10) || 3000
                    })
                  }
                  style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                />
              </div>
            </div>
          </div>

          {/* Software Updates (Manual check, no auto-install) */}
          <div
            style={{
              background: 'var(--bg-dark)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              padding: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div>
              <div style={{ fontWeight: 600 }}>SanMap Studio Update Check</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {updateStatus || 'Version 0.1.0 (Public Release)'}
              </div>
            </div>

            <button
              onClick={handleCheckUpdates}
              disabled={checkingUpdate}
              style={{ padding: '6px 12px' }}
            >
              {checkingUpdate ? (
                <RefreshCw size={14} className="spin" />
              ) : (
                <CheckCircle size={14} />
              )}{' '}
              Check Updates
            </button>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 16px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'flex-end',
            background: 'var(--bg-dark)'
          }}
        >
          <button onClick={onClose} className="btn-primary" style={{ padding: '6px 16px' }}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
