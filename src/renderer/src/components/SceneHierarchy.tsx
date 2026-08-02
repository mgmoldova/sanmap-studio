import React, { useEffect, useRef, useState } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { ObjectGroupData, PrimitiveType } from '@sanmap/shared';
import {
  Plus,
  Trash2,
  Box,
  Search,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Disc,
  Square,
  RotateCcw,
  Folder,
  FolderOpen,
  FolderPlus,
  ChevronRight,
  ChevronDown
} from 'lucide-react';

export const SceneHierarchy: React.FC = () => {
  const {
    project,
    selectedObjectId,
    selectedObjectIds,
    selectedGroupId,
    toggleSelectObject,
    setSelectedGroup,
    createGroup,
    removeGroup,
    moveObjectsToGroup,
    toggleGroupVisibility,
    toggleGroupLock,
    toggleGroupCollapsed,
    addObject,
    duplicateObject,
    removeObject,
    toggleObjectVisibility,
    toggleObjectLock,
    removeRemovedBuilding
  } = useProjectStore();

  const [filter, setFilter] = useState('');
  const [selectedPrimitive, setSelectedPrimitive] = useState<PrimitiveType>('cube');
  const [draggedObjectId, setDraggedObjectId] = useState<string | null>(null);
  const selectedRowRef = useRef<HTMLDivElement | null>(null);

  // Global hotkeys for Grouping (Ctrl+G, Ctrl+Shift+G)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyG') {
        e.preventDefault();
        if (e.shiftKey) {
          if (selectedGroupId) {
            removeGroup(selectedGroupId);
          }
        } else {
          if (selectedObjectIds.length > 0 || selectedObjectId) {
            createGroup();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedObjectId, selectedObjectIds, selectedGroupId, createGroup, removeGroup]);

  const groups = project.groups || [];
  const objects = project.objects.filter(
    (obj) =>
      obj.uuid.toLowerCase().includes(filter.toLowerCase()) ||
      (obj.name && obj.name.toLowerCase().includes(filter.toLowerCase())) ||
      obj.modelId.toString().includes(filter)
  );

  const getPrimitiveIcon = (type?: PrimitiveType) => {
    if (type === 'plane') return <Square size={13} color="var(--accent-green)" />;
    if (type === 'cylinder') return <Disc size={13} color="var(--accent-amber)" />;
    return <Box size={13} color="var(--accent-cyan)" />;
  };

  const handleDragStart = (e: React.DragEvent, objUuid: string) => {
    e.dataTransfer.setData('text/plain', objUuid);
    setDraggedObjectId(objUuid);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDropOnGroup = (e: React.DragEvent, targetGroupId: string) => {
    e.preventDefault();
    const objUuid = e.dataTransfer.getData('text/plain') || draggedObjectId;
    if (objUuid) {
      const idsToMove = selectedObjectIds.includes(objUuid) ? selectedObjectIds : [objUuid];
      moveObjectsToGroup(idsToMove, targetGroupId);
    }
    setDraggedObjectId(null);
  };

  const handleDropOnRoot = (e: React.DragEvent) => {
    e.preventDefault();
    const objUuid = e.dataTransfer.getData('text/plain') || draggedObjectId;
    if (objUuid) {
      const idsToMove = selectedObjectIds.includes(objUuid) ? selectedObjectIds : [objUuid];
      moveObjectsToGroup(idsToMove, null);
    }
    setDraggedObjectId(null);
  };

  const renderObjectRow = (obj: (typeof objects)[0], isIndented = false) => {
    const isSelected = selectedObjectIds.includes(obj.uuid) || selectedObjectId === obj.uuid;
    return (
      <div
        key={obj.uuid}
        ref={isSelected ? selectedRowRef : undefined}
        draggable
        onDragStart={(e) => handleDragStart(e, obj.uuid)}
        onClick={(e) => toggleSelectObject(obj.uuid, e.ctrlKey || e.metaKey || e.shiftKey)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '5px 8px',
          paddingLeft: isIndented ? '24px' : '8px',
          margin: '2px 0',
          borderRadius: '4px',
          background: isSelected ? 'var(--bg-active)' : 'transparent',
          border: isSelected ? '1px solid var(--accent-blue)' : '1px solid transparent',
          opacity: obj.visible ? 1 : 0.5,
          cursor: 'pointer'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flex: 1,
            overflow: 'hidden'
          }}
        >
          {getPrimitiveIcon(obj.primitiveType)}
          <span
            style={{
              fontSize: '12px',
              fontWeight: isSelected ? 600 : 400,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}
          >
            {obj.name || `Object ${obj.modelId}`}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleObjectVisibility(obj.uuid);
            }}
            style={{ background: 'transparent', border: 'none', padding: '2px' }}
            title={obj.visible ? 'Hide' : 'Show'}
          >
            {obj.visible ? (
              <Eye size={12} color="var(--text-dim)" />
            ) : (
              <EyeOff size={12} color="var(--accent-amber)" />
            )}
          </button>

          <button
            onClick={(e) => {
              e.stopPropagation();
              toggleObjectLock(obj.uuid);
            }}
            style={{ background: 'transparent', border: 'none', padding: '2px' }}
            title={obj.locked ? 'Unlock' : 'Lock'}
          >
            {obj.locked ? (
              <Lock size={12} color="var(--accent-red)" />
            ) : (
              <Unlock size={12} color="var(--text-dim)" />
            )}
          </button>

          {isSelected && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  duplicateObject(obj.uuid);
                }}
                style={{ background: 'transparent', border: 'none', padding: '2px' }}
                title="Duplicate (Ctrl+D)"
              >
                <Copy size={12} />
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeObject(obj.uuid);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '2px',
                  color: 'var(--accent-red)'
                }}
                title="Delete"
              >
                <Trash2 size={12} />
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderGroupRow = (grp: ObjectGroupData) => {
    const isSelected = selectedGroupId === grp.uuid;
    const childObjs = objects.filter((o) => o.groupId === grp.uuid);
    const isCollapsed = grp.collapsed ?? false;

    return (
      <div key={grp.uuid} style={{ margin: '2px 0' }}>
        <div
          onDragOver={handleDragOver}
          onDrop={(e) => handleDropOnGroup(e, grp.uuid)}
          onClick={() => setSelectedGroup(grp.uuid)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '5px 8px',
            borderRadius: '4px',
            background: isSelected ? 'var(--bg-active)' : 'rgba(255, 255, 255, 0.03)',
            border: isSelected ? '1px solid var(--accent-amber)' : '1px solid var(--border-color)',
            opacity: grp.visible ? 1 : 0.5,
            cursor: 'pointer'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              flex: 1,
              overflow: 'hidden'
            }}
          >
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleGroupCollapsed(grp.uuid);
              }}
              style={{ background: 'transparent', border: 'none', padding: 0 }}
            >
              {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            </button>

            {isCollapsed ? (
              <Folder size={14} color="var(--accent-amber)" />
            ) : (
              <FolderOpen size={14} color="var(--accent-amber)" />
            )}

            <span
              style={{
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--accent-amber)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {grp.name} ({childObjs.length})
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleGroupVisibility(grp.uuid);
              }}
              style={{ background: 'transparent', border: 'none', padding: '2px' }}
              title={grp.visible ? 'Hide Group' : 'Show Group'}
            >
              {grp.visible ? (
                <Eye size={12} color="var(--text-dim)" />
              ) : (
                <EyeOff size={12} color="var(--accent-amber)" />
              )}
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleGroupLock(grp.uuid);
              }}
              style={{ background: 'transparent', border: 'none', padding: '2px' }}
              title={grp.locked ? 'Unlock Group' : 'Lock Group'}
            >
              {grp.locked ? (
                <Lock size={12} color="var(--accent-red)" />
              ) : (
                <Unlock size={12} color="var(--text-dim)" />
              )}
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                removeGroup(grp.uuid);
              }}
              style={{
                background: 'transparent',
                border: 'none',
                padding: '2px',
                color: 'var(--accent-red)'
              }}
              title="Ungroup (Ctrl+Shift+G)"
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>

        {/* Group Children */}
        {!isCollapsed && (
          <div style={{ marginLeft: '4px' }}>
            {childObjs.length === 0 ? (
              <div
                style={{
                  padding: '4px 24px',
                  fontSize: '10px',
                  color: 'var(--text-dim)',
                  fontStyle: 'italic'
                }}
              >
                Drop objects here
              </div>
            ) : (
              childObjs.map((obj) => renderObjectRow(obj, true))
            )}
          </div>
        )}
      </div>
    );
  };

  const rootObjects = objects.filter((o) => !o.groupId);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--bg-panel)',
        borderRight: '1px solid var(--border-color)'
      }}
    >
      {/* Panel Header */}
      <div
        style={{
          padding: '8px 12px',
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
          Scene ({project.objects.length})
        </span>

        <div style={{ display: 'flex', gap: '4px' }}>
          <button
            onClick={() => createGroup()}
            className="btn-secondary"
            style={{ padding: '3px 6px' }}
            title="Create Group (Ctrl+G)"
          >
            <FolderPlus size={13} color="var(--accent-amber)" /> Group
          </button>
          <select
            value={selectedPrimitive}
            onChange={(e) => setSelectedPrimitive(e.target.value as PrimitiveType)}
            style={{ fontSize: '11px', padding: '2px 4px' }}
          >
            <option value="cube">Cube</option>
            <option value="plane">Plane</option>
            <option value="cylinder">Cylinder</option>
          </select>
          <button
            onClick={() => addObject(selectedPrimitive)}
            className="btn-primary"
            style={{ padding: '3px 6px' }}
            title="Add Primitive Object"
          >
            <Plus size={13} /> Add
          </button>
        </div>
      </div>

      {/* Search Input */}
      <div
        style={{
          padding: '8px',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}
      >
        <Search size={14} color="var(--text-muted)" />
        <input
          type="text"
          placeholder="Filter objects..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          style={{ width: '100%' }}
        />
      </div>

      {/* Tree Content */}
      <div
        onDragOver={handleDragOver}
        onDrop={handleDropOnRoot}
        style={{ flex: 1, overflowY: 'auto', padding: '4px' }}
      >
        {groups.length === 0 && objects.length === 0 ? (
          <div
            style={{
              padding: '16px',
              textAlign: 'center',
              color: 'var(--text-dim)',
              fontSize: '11px'
            }}
          >
            No objects found.
          </div>
        ) : (
          <>
            {/* Render Groups */}
            {groups.map((grp) => renderGroupRow(grp))}

            {/* Render Root Objects (not in any group) */}
            {rootObjects.map((obj) => renderObjectRow(obj, false))}
          </>
        )}

        {project.removedBuildings.length > 0 && (
          <div style={{ marginTop: '10px', borderTop: '1px solid var(--border-color)' }}>
            <div
              style={{
                padding: '8px 8px 4px',
                color: 'var(--text-muted)',
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.5px',
                textTransform: 'uppercase'
              }}
            >
              Removed GTA World ({project.removedBuildings.length})
            </div>
            {project.removedBuildings.map((removal) => (
              <div
                key={removal.uuid}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '6px 8px',
                  margin: '2px 0',
                  borderRadius: '4px',
                  background: 'rgba(255, 69, 58, 0.06)',
                  border: '1px solid rgba(255, 69, 58, 0.18)'
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '11px', fontWeight: 600 }}>
                    GTA model {removal.modelId}
                  </div>
                  <div
                    style={{
                      color: 'var(--text-dim)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '9px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {removal.position.x.toFixed(2)}, {removal.position.y.toFixed(2)},{' '}
                    {removal.position.z.toFixed(2)} · r {removal.radius.toFixed(2)}
                  </div>
                </div>
                <button
                  onClick={() => removeRemovedBuilding(removal.uuid)}
                  style={{ background: 'transparent', border: 'none', padding: '3px' }}
                  title="Restore standard GTA building"
                >
                  <RotateCcw size={12} color="var(--accent-green)" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
