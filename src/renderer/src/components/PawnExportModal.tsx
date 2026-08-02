import React, { useMemo, useState } from 'react';
import { generatePawnCode, PawnExportOptions, defaultPawnExportOptions } from '@sanmap/samp-map';
import { useProjectStore } from '../store/useProjectStore';
import { useConsoleStore } from '../store/useConsoleStore';
import { useEditorStore } from '../store/useEditorStore';
import { DffAssetCache, getDefaultDffMaterialOverride } from '../utils/dff-converter';
import { resolveDefaultMaterialTexturesForPawnExport } from '../utils/pawn-material-defaults';
import { X, Copy, Download, AlertTriangle, Check, Code } from 'lucide-react';

interface PawnExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PawnExportModal: React.FC<PawnExportModalProps> = ({ isOpen, onClose }) => {
  const { project } = useProjectStore();
  const { addLog } = useConsoleStore();
  const modelDiagnosticsMap = useEditorStore((state) => state.modelDiagnosticsMap);

  const [options, setOptions] = useState<PawnExportOptions>(defaultPawnExportOptions);
  const [copied, setCopied] = useState(false);

  const exportObjects = useMemo(() => {
    // Diagnostics updates are the renderer's signal that another DFF asset entered the cache.
    void modelDiagnosticsMap;

    return resolveDefaultMaterialTexturesForPawnExport(project.objects, (modelId, slot) => {
      const asset = DffAssetCache.get(modelId);
      return asset ? getDefaultDffMaterialOverride(asset, slot) : undefined;
    });
  }, [project.objects, modelDiagnosticsMap]);

  const exportResult = useMemo(() => {
    return generatePawnCode(exportObjects, options, project.removedBuildings, project.groups);
  }, [exportObjects, project.removedBuildings, project.groups, options]);

  if (!isOpen) return null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(exportResult.code);
      setCopied(true);
      addLog(`Copied Pawn code to clipboard (${exportResult.totalObjects} objects)`, 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy Pawn code:', err);
    }
  };

  const handleSaveFile = () => {
    const blob = new Blob([exportResult.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const ext = options.mode === 'streamer' ? 'inc' : 'pwn';
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}_map.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    addLog(`Saved Pawn file "${a.download}"`, 'success');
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
          width: '900px',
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
        {/* Modal Header */}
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
            <Code size={16} color="var(--accent-blue)" /> Export Map to Pawn Code
          </div>

          <button
            onClick={onClose}
            style={{ border: 'none', background: 'transparent', padding: 4 }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Main Split Layout: Options Panel (Left) & Preview Panel (Right) */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Options Panel */}
          <div
            style={{
              width: '320px',
              borderRight: '1px solid var(--border-color)',
              padding: '16px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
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
              Export Options
            </div>

            {/* Mode Select */}
            <div>
              <label style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Object Mode
              </label>
              <select
                value={options.mode}
                onChange={(e) =>
                  setOptions({ ...options, mode: e.target.value as 'streamer' | 'native' })
                }
                style={{ width: '100%' }}
              >
                <option value="streamer">Streamer Plugin (CreateDynamicObject)</option>
                <option value="native">Native SA-MP (CreateObject)</option>
              </select>
            </div>

            {/* Variable Mode */}
            <div>
              <label style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Variable Mode
              </label>
              <select
                value={options.variableMode}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    variableMode: e.target.value as 'array' | 'individual' | 'single' | 'none'
                  })
                }
                style={{ width: '100%' }}
              >
                <option value="single">Single Reusable Variable (new obj)</option>
                <option value="array">Global Array (gMapObjects[i])</option>
                <option value="individual">Individual Variables (new obj_xxx)</option>
                <option value="none">Inline (No Variable Assignments)</option>
              </select>
            </div>

            {options.variableMode === 'single' && (
              <div>
                <label
                  style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                >
                  Variable Name
                </label>
                <input
                  type="text"
                  value={options.singleVariableName || 'obj'}
                  onChange={(e) => setOptions({ ...options, singleVariableName: e.target.value })}
                  style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                />
              </div>
            )}

            {options.variableMode === 'array' && (
              <div>
                <label
                  style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                >
                  Array Name
                </label>
                <input
                  type="text"
                  value={options.arrayName}
                  onChange={(e) => setOptions({ ...options, arrayName: e.target.value })}
                  style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                />
              </div>
            )}

            {/* Float Precision */}
            <div>
              <label style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Float Precision (Decimals)
              </label>
              <input
                type="number"
                min="0"
                max="8"
                value={options.floatPrecision}
                onChange={(e) =>
                  setOptions({ ...options, floatPrecision: parseInt(e.target.value, 10) || 5 })
                }
                style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
              />
            </div>

            {/* Streamer Parameters */}
            {options.mode === 'streamer' && (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div>
                    <label
                      style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                    >
                      World ID
                    </label>
                    <input
                      type="number"
                      value={options.worldId}
                      onChange={(e) =>
                        setOptions({ ...options, worldId: parseInt(e.target.value, 10) || -1 })
                      }
                      style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                    />
                  </div>
                  <div>
                    <label
                      style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                    >
                      Interior ID
                    </label>
                    <input
                      type="number"
                      value={options.interiorId}
                      onChange={(e) =>
                        setOptions({ ...options, interiorId: parseInt(e.target.value, 10) || -1 })
                      }
                      style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                  <div>
                    <label
                      style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                    >
                      Player ID
                    </label>
                    <input
                      type="number"
                      value={options.playerId}
                      onChange={(e) =>
                        setOptions({ ...options, playerId: parseInt(e.target.value, 10) || -1 })
                      }
                      style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                    />
                  </div>
                  <div>
                    <label
                      style={{ color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}
                    >
                      Stream Distance
                    </label>
                    <input
                      type="number"
                      value={options.streamDistance}
                      onChange={(e) =>
                        setOptions({
                          ...options,
                          streamDistance: parseFloat(e.target.value) || 3000
                        })
                      }
                      style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                    />
                  </div>
                </div>
              </>
            )}

            {/* Checkbox Options */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
              <label
                style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
              >
                <input
                  type="checkbox"
                  checked={options.includeComments}
                  onChange={(e) => setOptions({ ...options, includeComments: e.target.checked })}
                />
                Include Object Name Comments
              </label>
            </div>
          </div>

          {/* Code Preview & Warnings Panel */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              background: 'var(--bg-dark)'
            }}
          >
            {/* Warnings Container */}
            {exportResult.warnings.length > 0 && (
              <div
                style={{
                  background: 'rgba(255, 159, 10, 0.15)',
                  borderBottom: '1px solid var(--accent-amber)',
                  padding: '8px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  fontSize: '11px',
                  color: 'var(--accent-amber)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                  <AlertTriangle size={14} /> Export Warnings ({exportResult.warnings.length}):
                </div>
                {exportResult.warnings.map((warn, i) => (
                  <div key={i} style={{ paddingLeft: '20px' }}>
                    • {warn}
                  </div>
                ))}
              </div>
            )}

            {/* Monospaced Code Box */}
            <div style={{ flex: 1, padding: '12px', overflowY: 'auto' }}>
              <pre
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-mono)',
                  fontSize: '12px',
                  lineHeight: '1.5',
                  color: 'var(--text-main)',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all'
                }}
              >
                {exportResult.code}
              </pre>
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
            Exporting {exportResult.totalObjects} objects & {exportResult.totalMaterials} material
            overrides
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={handleCopyCode}
              className={copied ? 'btn-primary' : ''}
              style={{ padding: '6px 12px' }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}{' '}
              {copied ? 'Copied!' : 'Copy to Clipboard'}
            </button>
            <button
              onClick={handleSaveFile}
              className="btn-primary"
              style={{ padding: '6px 12px' }}
            >
              <Download size={14} /> Save {options.mode === 'streamer' ? '.inc' : '.pwn'} File
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
