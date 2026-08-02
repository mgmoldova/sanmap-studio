import React from 'react';
import { ObjectGroupData } from '@sanmap/shared';
import { Eye, EyeOff, Lock, Unlock, Trash2 } from 'lucide-react';

interface GroupInspectorProps {
  selectedGrp: ObjectGroupData;
  childCount: number;
  updateGroupName: (id: string, name: string) => void;
  updateGroupTransform: (
    id: string,
    pos?: { x?: number; y?: number; z?: number },
    rot?: { x?: number; y?: number; z?: number }
  ) => void;
  toggleGroupVisibility: (id: string) => void;
  toggleGroupLock: (id: string) => void;
  removeGroup: (id: string) => void;
}

export const GroupInspector: React.FC<GroupInspectorProps> = ({
  selectedGrp,
  childCount,
  updateGroupName,
  updateGroupTransform,
  toggleGroupVisibility,
  toggleGroupLock,
  removeGroup
}) => {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--bg-panel)',
        borderLeft: '1px solid var(--border-color)',
        overflowY: 'auto',
        padding: '12px'
      }}
    >
      <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '8px', marginBottom: '12px' }}>
        <div style={{ fontSize: '11px', textTransform: 'uppercase', color: 'var(--accent-amber)', fontWeight: 700 }}>
          Object Group Inspector
        </div>
        <input
          type="text"
          value={selectedGrp.name}
          onChange={(e) => updateGroupName(selectedGrp.uuid, e.target.value)}
          style={{
            width: '100%',
            fontSize: '14px',
            fontWeight: 600,
            marginTop: '4px',
            padding: '4px 6px',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-main)',
            borderRadius: '4px'
          }}
        />
      </div>

      {/* Group Transform */}
      <div style={{ marginBottom: '16px' }}>
        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
          Group Pivot Position (World)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
          <div>
            <label style={{ fontSize: '10px', color: 'var(--accent-red)' }}>X</label>
            <input
              type="number"
              step="0.1"
              value={selectedGrp.position.x}
              onChange={(e) =>
                updateGroupTransform(selectedGrp.uuid, { x: parseFloat(e.target.value) || 0 })
              }
              style={{ width: '100%', fontSize: '11px' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '10px', color: 'var(--accent-green)' }}>Y</label>
            <input
              type="number"
              step="0.1"
              value={selectedGrp.position.y}
              onChange={(e) =>
                updateGroupTransform(selectedGrp.uuid, { y: parseFloat(e.target.value) || 0 })
              }
              style={{ width: '100%', fontSize: '11px' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '10px', color: 'var(--accent-blue)' }}>Z</label>
            <input
              type="number"
              step="0.1"
              value={selectedGrp.position.z}
              onChange={(e) =>
                updateGroupTransform(selectedGrp.uuid, { z: parseFloat(e.target.value) || 0 })
              }
              style={{ width: '100%', fontSize: '11px' }}
            />
          </div>
        </div>

        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', margin: '10px 0 6px' }}>
          Group Pivot Rotation (deg)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
          <div>
            <label style={{ fontSize: '10px', color: 'var(--accent-red)' }}>RX</label>
            <input
              type="number"
              step="1"
              value={selectedGrp.rotation.x}
              onChange={(e) =>
                updateGroupTransform(selectedGrp.uuid, undefined, {
                  x: parseFloat(e.target.value) || 0
                })
              }
              style={{ width: '100%', fontSize: '11px' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '10px', color: 'var(--accent-green)' }}>RY</label>
            <input
              type="number"
              step="1"
              value={selectedGrp.rotation.y}
              onChange={(e) =>
                updateGroupTransform(selectedGrp.uuid, undefined, {
                  y: parseFloat(e.target.value) || 0
                })
              }
              style={{ width: '100%', fontSize: '11px' }}
            />
          </div>
          <div>
            <label style={{ fontSize: '10px', color: 'var(--accent-blue)' }}>RZ</label>
            <input
              type="number"
              step="1"
              value={selectedGrp.rotation.z}
              onChange={(e) =>
                updateGroupTransform(selectedGrp.uuid, undefined, {
                  z: parseFloat(e.target.value) || 0
                })
              }
              style={{ width: '100%', fontSize: '11px' }}
            />
          </div>
        </div>
      </div>

      {/* Group Stats & Actions */}
      <div style={{ padding: '10px', background: 'rgba(255, 255, 255, 0.03)', borderRadius: '4px', marginBottom: '16px' }}>
        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          Children: <strong>{childCount} objects</strong>
        </div>
        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
          Visibility: <strong>{selectedGrp.visible ? 'Visible' : 'Hidden'}</strong>
        </div>
        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>
          Locked: <strong>{selectedGrp.locked ? 'Locked' : 'Unlocked'}</strong>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
        <button
          onClick={() => toggleGroupVisibility(selectedGrp.uuid)}
          className="btn-secondary"
          style={{ flex: 1, padding: '6px' }}
        >
          {selectedGrp.visible ? <EyeOff size={13} /> : <Eye size={13} />}
          {selectedGrp.visible ? ' Hide' : ' Show'}
        </button>

        <button
          onClick={() => toggleGroupLock(selectedGrp.uuid)}
          className="btn-secondary"
          style={{ flex: 1, padding: '6px' }}
        >
          {selectedGrp.locked ? <Unlock size={13} /> : <Lock size={13} />}
          {selectedGrp.locked ? ' Unlock' : ' Lock'}
        </button>
      </div>

      <button
        onClick={() => removeGroup(selectedGrp.uuid)}
        className="btn-secondary"
        style={{ width: '100%', marginTop: '8px', padding: '6px', color: 'var(--accent-red)' }}
      >
        <Trash2 size={13} /> Ungroup (Ctrl+Shift+G)
      </button>
    </div>
  );
};
