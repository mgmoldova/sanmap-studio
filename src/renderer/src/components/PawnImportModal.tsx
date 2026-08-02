import React, { useMemo, useState } from 'react';
import { parsePawnCode, PawnImportResult } from '@sanmap/samp-map';
import { useProjectStore } from '../store/useProjectStore';
import { useConsoleStore } from '../store/useConsoleStore';
import { X, Upload, AlertTriangle, FileCode, CheckCircle } from 'lucide-react';

interface PawnImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PawnImportModal: React.FC<PawnImportModalProps> = ({ isOpen, onClose }) => {
  const { importObjects } = useProjectStore();
  const { addLog } = useConsoleStore();

  const [pawnCode, setPawnCode] = useState<string>(
    `// Paste your Pawn map code here...\n` +
      `new gMapObjects[2];\n\n` +
      `/* Base Station Object */\n` +
      `gMapObjects[0] = CreateDynamicObject(\n` +
      `    19450,\n` +
      `    1429.31702, -1914.79102, 1228.50598,\n` +
      `    0.0, 0.0, 0.0,\n` +
      `    -1, -1, -1, 300.0, 300.0\n` +
      `);\n\n` +
      `SetDynamicObjectMaterial(\n` +
      `    gMapObjects[0],\n` +
      `    0,\n` +
      `    16640,\n` +
      `    "a51",\n` +
      `    "ws_stationfloor",\n` +
      `    0xFFFFFFFF\n` +
      `);\n`
  );

  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');

  const importResult: PawnImportResult = useMemo(() => {
    if (!pawnCode.trim()) {
      return {
        objects: [],
        removedBuildings: [],
        diagnostics: [],
        importedObjectCount: 0,
        importedMaterialCount: 0,
        skippedLineCount: 0
      };
    }
    return parsePawnCode(pawnCode);
  }, [pawnCode]);

  if (!isOpen) return null;

  const handleConfirmImport = () => {
    if (importResult.objects.length === 0 && importResult.removedBuildings.length === 0) return;
    importObjects(importResult.objects, importMode, importResult.removedBuildings);
    addLog(
      `Imported ${importResult.objects.length} Pawn objects and ${importResult.removedBuildings.length} world removals (${importMode === 'replace' ? 'replaced scene' : 'appended to scene'})`,
      'success'
    );
    onClose();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = evt.target?.result as string;
      if (content) {
        setPawnCode(content);
        addLog(`Loaded Pawn file "${file.name}"`, 'info');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 2000
      }}
    >
      <div
        style={{
          width: '950px',
          maxWidth: '92vw',
          height: '85vh',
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
            padding: '14px 20px',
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
              fontSize: '14px'
            }}
          >
            <FileCode size={16} color="var(--accent-green)" /> Import Map from Pawn Code
          </div>

          <button
            onClick={onClose}
            style={{ border: 'none', background: 'transparent', padding: 4 }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Content Split: Code Input (Left) & Parsed Preview Table / Diagnostics (Right) */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Code Input Panel */}
          <div
            style={{
              flex: 1,
              borderRight: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              padding: '12px',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase'
                }}
              >
                Pawn Source Code
              </span>

              <label
                style={{
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '11px',
                  color: 'var(--accent-blue)'
                }}
              >
                <Upload size={13} /> Load .pwn / .inc
                <input
                  type="file"
                  accept=".pwn,.inc,.txt"
                  onChange={handleFileUpload}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            <textarea
              value={pawnCode}
              onChange={(e) => setPawnCode(e.target.value)}
              placeholder="Paste CreateDynamicObject / SetDynamicObjectMaterial Pawn code here..."
              style={{
                flex: 1,
                width: '100%',
                background: 'var(--bg-dark)',
                color: 'var(--text-main)',
                fontFamily: 'var(--font-mono)',
                fontSize: '11px',
                lineHeight: '1.5',
                border: '1px solid var(--border-color)',
                borderRadius: '4px',
                padding: '10px',
                resize: 'none'
              }}
            />
          </div>

          {/* Parsed Preview Table & Diagnostics */}
          <div
            style={{
              width: '420px',
              display: 'flex',
              flexDirection: 'column',
              padding: '12px',
              gap: '10px',
              overflowY: 'auto',
              fontSize: '11px'
            }}
          >
            <div
              style={{
                fontWeight: 600,
                color: 'var(--text-main)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}
            >
              Import Summary & Preview
            </div>

            {/* Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div
                style={{
                  background: 'var(--bg-dark)',
                  padding: '8px',
                  borderRadius: '4px',
                  border: '1px solid var(--border-color)'
                }}
              >
                <div style={{ color: 'var(--text-dim)', fontSize: '10px' }}>Parsed Objects</div>
                <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--accent-green)' }}>
                  {importResult.importedObjectCount}
                </div>
              </div>
              <div
                style={{
                  background: 'var(--bg-dark)',
                  padding: '8px',
                  borderRadius: '4px',
                  border: '1px solid var(--border-color)'
                }}
              >
                <div style={{ color: 'var(--text-dim)', fontSize: '10px' }}>Material Overrides</div>
                <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                  {importResult.importedMaterialCount}
                </div>
              </div>
            </div>

            {/* Diagnostics & Warnings Panel */}
            {importResult.diagnostics.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span
                  style={{
                    fontWeight: 600,
                    color: 'var(--accent-amber)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <AlertTriangle size={13} /> Parser Diagnostics ({importResult.diagnostics.length})
                </span>

                <div
                  style={{
                    maxHeight: '130px',
                    overflowY: 'auto',
                    background: 'var(--bg-dark)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '4px',
                    padding: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}
                >
                  {importResult.diagnostics.map((diag, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        gap: '6px',
                        fontSize: '10px',
                        color:
                          diag.severity === 'error'
                            ? 'var(--accent-red)'
                            : diag.severity === 'warning'
                              ? 'var(--accent-amber)'
                              : 'var(--text-muted)'
                      }}
                    >
                      <span style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                        L{diag.lineNumber}:
                      </span>
                      <span>{diag.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Parsed Objects Preview Table */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}>
                Objects List Preview:
              </span>
              <div
                style={{
                  flex: 1,
                  maxHeight: '300px',
                  overflowY: 'auto',
                  border: '1px solid var(--border-color)',
                  borderRadius: '4px',
                  background: 'var(--bg-dark)'
                }}
              >
                {importResult.objects.length === 0 ? (
                  <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-dim)' }}>
                    No valid Pawn object calls detected yet.
                  </div>
                ) : (
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      textAlign: 'left',
                      fontSize: '10px'
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          background: 'var(--bg-panel)',
                          borderBottom: '1px solid var(--border-color)',
                          color: 'var(--text-muted)'
                        }}
                      >
                        <th style={{ padding: '6px' }}>#</th>
                        <th style={{ padding: '6px' }}>Model</th>
                        <th style={{ padding: '6px' }}>Pos (X, Y, Z)</th>
                        <th style={{ padding: '6px' }}>Mats</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importResult.objects.map((obj, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '6px', fontFamily: 'var(--font-mono)' }}>
                            {i + 1}
                          </td>
                          <td
                            style={{ padding: '6px', fontWeight: 600, color: 'var(--text-main)' }}
                          >
                            {obj.modelId}
                          </td>
                          <td
                            style={{
                              padding: '6px',
                              fontFamily: 'var(--font-mono)',
                              color: 'var(--text-dim)'
                            }}
                          >
                            {obj.position.x.toFixed(1)}, {obj.position.y.toFixed(1)},{' '}
                            {obj.position.z.toFixed(1)}
                          </td>
                          <td style={{ padding: '6px', color: 'var(--accent-green)' }}>
                            {Object.keys(obj.materials || {}).length}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Target Import Action Mode */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ color: 'var(--text-muted)' }}>Import Mode:</label>
              <div style={{ display: 'flex', gap: '12px' }}>
                <label
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                >
                  <input
                    type="radio"
                    name="importMode"
                    value="append"
                    checked={importMode === 'append'}
                    onChange={() => setImportMode('append')}
                  />
                  Append to Current Scene
                </label>
                <label
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                >
                  <input
                    type="radio"
                    name="importMode"
                    value="replace"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                  />
                  Replace Entire Scene
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-panel)'
          }}
        >
          <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Ready to import {importResult.importedObjectCount} objects into current workspace
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={onClose} style={{ padding: '6px 12px' }}>
              Cancel
            </button>
            <button
              disabled={
                importResult.importedObjectCount === 0 && importResult.removedBuildings.length === 0
              }
              onClick={handleConfirmImport}
              className="btn-primary"
              style={{ padding: '6px 16px' }}
            >
              <CheckCircle size={14} /> Confirm Import ({importResult.importedObjectCount})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
