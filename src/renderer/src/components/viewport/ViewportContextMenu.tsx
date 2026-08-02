import React from 'react';
import { IplInstanceData, MapObjectData } from '@sanmap/shared';
import { Focus, Copy, Eye, EyeOff, Lock, Unlock, Trash2 } from 'lucide-react';

export type ObjectContextMenu =
  | { kind: 'object'; uuid: string; uuids: string[]; x: number; y: number }
  | { kind: 'world'; instance: IplInstanceData; x: number; y: number };

interface ViewportContextMenuProps {
  objectContextMenu: ObjectContextMenu;
  contextObject?: MapObjectData;
  contextObjects?: MapObjectData[];
  contextWorldInstance?: IplInstanceData;
  contextMenuRef: React.RefObject<HTMLDivElement>;
  triggerFocus: () => void;
  duplicateObject: (uuid: string) => void;
  toggleObjectVisibility: (uuid: string) => void;
  toggleObjectLock: (uuid: string) => void;
  removeObject: (uuid: string) => void;
  addRemovedBuilding: (building: {
    modelId: number;
    position: { x: number; y: number; z: number };
    radius: number;
  }) => void;
  closeMenu: () => void;
}

export const ViewportContextMenu: React.FC<ViewportContextMenuProps> = ({
  objectContextMenu,
  contextObject,
  contextObjects,
  contextWorldInstance,
  contextMenuRef,
  triggerFocus,
  duplicateObject,
  toggleObjectVisibility,
  toggleObjectLock,
  removeObject,
  addRemovedBuilding,
  closeMenu
}) => {
  if (objectContextMenu.kind === 'object' && contextObject) {
    const menuObjects =
      contextObjects && contextObjects.length > 0 ? contextObjects : [contextObject];
    const isMultiSelection = menuObjects.length > 1;
    const allVisible = menuObjects.every((object) => object.visible);
    const allLocked = menuObjects.every((object) => object.locked);

    return (
      <div
        ref={contextMenuRef}
        role="menu"
        aria-label={
          isMultiSelection
            ? `Actions for ${menuObjects.length} selected objects`
            : `Actions for ${contextObject.name}`
        }
        style={{
          position: 'absolute',
          left: objectContextMenu.x,
          top: objectContextMenu.y,
          width: '196px',
          zIndex: 1200,
          padding: '5px',
          borderRadius: '6px',
          border: '1px solid var(--border-highlight)',
          background: 'var(--bg-panel)',
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.48)'
        }}
      >
        <div className="viewport-context-menu__header">
          <span>
            {isMultiSelection ? `${menuObjects.length} objects selected` : contextObject.name}
          </span>
          <span>{isMultiSelection ? 'Multi-selection' : `ID ${contextObject.modelId}`}</span>
        </div>
        <button
          type="button"
          role="menuitem"
          className="viewport-context-menu__item"
          onClick={() => {
            closeMenu();
            triggerFocus();
          }}
        >
          <span>
            <Focus size={13} /> Focus
          </span>
          <kbd>F</kbd>
        </button>
        <button
          type="button"
          role="menuitem"
          className="viewport-context-menu__item"
          onClick={() => {
            duplicateObject(contextObject.uuid);
            closeMenu();
          }}
        >
          <span>
            <Copy size={13} /> Duplicate
          </span>
          <kbd>Ctrl+D</kbd>
        </button>
        <button
          type="button"
          role="menuitem"
          className="viewport-context-menu__item"
          onClick={() => {
            menuObjects.forEach((object) => {
              if (object.visible === allVisible) toggleObjectVisibility(object.uuid);
            });
            closeMenu();
          }}
        >
          <span>
            {allVisible ? <EyeOff size={13} /> : <Eye size={13} />} {allVisible ? 'Hide' : 'Show'}
            {isMultiSelection ? ` ${menuObjects.length} objects` : ''}
          </span>
        </button>
        <button
          type="button"
          role="menuitem"
          className="viewport-context-menu__item"
          onClick={() => {
            menuObjects.forEach((object) => {
              if (object.locked === allLocked) toggleObjectLock(object.uuid);
            });
            closeMenu();
          }}
        >
          <span>
            {allLocked ? <Unlock size={13} /> : <Lock size={13} />} {allLocked ? 'Unlock' : 'Lock'}
            {isMultiSelection ? ` ${menuObjects.length} objects` : ''}
          </span>
        </button>
        <div className="viewport-context-menu__separator" />
        <button
          type="button"
          role="menuitem"
          className="viewport-context-menu__item viewport-context-menu__item--danger"
          onClick={() => {
            menuObjects.forEach((object) => removeObject(object.uuid));
            closeMenu();
          }}
        >
          <span>
            <Trash2 size={13} /> Delete
            {isMultiSelection ? ` ${menuObjects.length} objects` : ''}
          </span>
          <kbd>Delete</kbd>
        </button>
      </div>
    );
  }

  if (objectContextMenu.kind === 'world' && contextWorldInstance) {
    return (
      <div
        ref={contextMenuRef}
        role="menu"
        aria-label={`GTA world object ${contextWorldInstance.id}`}
        style={{
          position: 'absolute',
          left: objectContextMenu.x,
          top: objectContextMenu.y,
          width: '224px',
          zIndex: 1200,
          padding: '5px',
          borderRadius: '6px',
          border: '1px solid var(--border-highlight)',
          background: 'var(--bg-panel)',
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.48)'
        }}
      >
        <div className="viewport-context-menu__header">
          <span>{contextWorldInstance.modelName || 'GTA World'}</span>
          <span>ID {contextWorldInstance.id}</span>
        </div>
        <button
          type="button"
          role="menuitem"
          className="viewport-context-menu__item viewport-context-menu__item--danger"
          onClick={() => {
            addRemovedBuilding({
              modelId: contextWorldInstance.id,
              position: { ...contextWorldInstance.position },
              radius: 0.25
            });
            closeMenu();
          }}
        >
          <span>
            <Trash2 size={13} /> Remove GTA building
          </span>
          <kbd>0.25m</kbd>
        </button>
      </div>
    );
  }

  return null;
};
