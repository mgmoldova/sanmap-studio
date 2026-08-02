import { create } from 'zustand';
import {
  createNewMapProject,
  createMapObjectData,
  duplicateMapObjectData,
  MapObjectData,
  MapProject,
  ObjectGroupData,
  ObjectMaterialOverride,
  ObjectMaterialText,
  PrimitiveType,
  RemovedBuildingData,
  Vector3Data
} from '@sanmap/shared';
import { HistoryManager } from '../history/HistoryManager';
import {
  ApplyMaterialOverrideCommand,
  ApplyMaterialTextCommand,
  CopyMaterialOverrideCommand,
  CreateGroupCommand,
  CreateObjectCommand,
  CreateRemovedBuildingCommand,
  DeleteGroupCommand,
  DeleteObjectCommand,
  DeleteRemovedBuildingCommand,
  DuplicateObjectsCommand,
  ObjectTransformSnapshot,
  MoveObjectsToGroupCommand,
  RemoveMaterialOverrideCommand,
  RemoveMaterialTextCommand,
  RenameObjectCommand,
  ToggleLockCommand,
  ToggleVisibilityCommand,
  TransformGroupCommand,
  TransformObjectCommand,
  TransformObjectsCommand
} from '../history/Command';
import { useConsoleStore } from './useConsoleStore';
import { useSettingsStore } from './useSettingsStore';

const historyManager = new HistoryManager();

interface ProjectState {
  project: MapProject;
  currentFilePath: string | null;
  selectedObjectId: string | null;
  selectedObjectIds: string[];
  selectedGroupId: string | null;
  isDirty: boolean;
  canUndo: boolean;
  canRedo: boolean;

  // History Actions
  undo: () => void;
  redo: () => void;
  startTransformBatch: () => void;
  endTransformBatch: () => void;

  // Project I/O Actions
  createProject: (name?: string) => Promise<void>;
  openProject: (filePath?: string) => Promise<void>;
  saveProject: (saveAs?: boolean) => Promise<{ success: boolean; filePath?: string }>;
  markDirty: (dirty?: boolean) => void;

  // Group Actions
  createGroup: (name?: string, objectIds?: string[]) => void;
  removeGroup: (groupId: string) => void;
  moveObjectsToGroup: (objectIds: string[], groupId: string | null) => void;
  updateGroupTransform: (
    groupId: string,
    position?: Partial<Vector3Data>,
    rotation?: Partial<Vector3Data>,
    isDrag?: boolean
  ) => void;
  updateGroupName: (groupId: string, name: string) => void;
  toggleGroupVisibility: (groupId: string) => void;
  toggleGroupLock: (groupId: string) => void;
  toggleGroupCollapsed: (groupId: string) => void;
  setSelectedGroup: (groupId: string | null) => void;

  // Object Commands
  addObject: (primitiveType?: PrimitiveType, modelId?: number, position?: Vector3Data) => void;
  duplicateObject: (uuid: string) => void;
  duplicateObjects: (uuids?: string[]) => void;
  duplicateObjectsByOffset: (
    positionOffset: Vector3Data,
    copyCount?: number,
    uuids?: string[]
  ) => void;
  removeObject: (uuid: string) => void;
  updateObjectName: (uuid: string, name: string) => void;
  updateObject: (uuid: string, partial: Partial<MapObjectData>) => void;
  updateObjectTransform: (
    uuid: string,
    position?: Partial<Vector3Data>,
    rotation?: Partial<Vector3Data>,
    scale?: Partial<Vector3Data>,
    isDrag?: boolean
  ) => void;
  updateObjectsTransforms: (transforms: Record<string, ObjectTransformSnapshot>) => void;
  toggleObjectVisibility: (uuid: string) => void;
  toggleObjectLock: (uuid: string) => void;
  applyMaterialOverride: (uuid: string, slot: number, override: ObjectMaterialOverride) => void;
  removeMaterialOverride: (uuid: string, slot: number) => void;
  copyMaterialOverride: (uuid: string, sourceSlot: number, targetSlot: number) => void;
  applyMaterialText: (uuid: string, slot: number, matText: ObjectMaterialText) => void;
  removeMaterialText: (uuid: string, slot: number) => void;
  addRemovedBuilding: (removal: Omit<RemovedBuildingData, 'uuid'>) => void;
  removeRemovedBuilding: (uuid: string) => void;
  importObjects: (
    objects: MapObjectData[],
    mode: 'append' | 'replace',
    removedBuildings?: RemovedBuildingData[]
  ) => void;
  setSelectedObject: (uuid: string | null) => void;
  setSelectedObjects: (uuids: string[]) => void;
  toggleSelectObject: (uuid: string, multiSelect?: boolean) => void;
}

const defaultProject = createNewMapProject('Untitled Map');

export const useProjectStore = create<ProjectState>((set, get) => {
  const syncHistoryState = () => {
    set({
      canUndo: historyManager.canUndo,
      canRedo: historyManager.canRedo,
      isDirty: true
    });
  };

  return {
    project: defaultProject,
    currentFilePath: null,
    selectedObjectId: defaultProject.objects[0]?.uuid || null,
    selectedObjectIds: defaultProject.objects[0]?.uuid ? [defaultProject.objects[0].uuid] : [],
    selectedGroupId: null,
    isDirty: false,
    canUndo: false,
    canRedo: false,

    markDirty: (dirty = true) => set({ isDirty: dirty }),

    undo: () => {
      if (historyManager.undo()) {
        syncHistoryState();
        useConsoleStore.getState().addLog('Undo performed', 'info');
      }
    },

    redo: () => {
      if (historyManager.redo()) {
        syncHistoryState();
        useConsoleStore.getState().addLog('Redo performed', 'info');
      }
    },

    startTransformBatch: () => {
      historyManager.startBatch();
    },

    endTransformBatch: () => {
      historyManager.endBatch();
    },

    createProject: async (name) => {
      try {
        if (window.sanMapApi) {
          const newProj = await window.sanMapApi.invoke('project:create', {
            name: name || 'New Map'
          });
          historyManager.clear();
          set({
            project: newProj,
            currentFilePath: null,
            selectedObjectId: newProj.objects[0]?.uuid || null,
            selectedObjectIds: newProj.objects[0]?.uuid ? [newProj.objects[0].uuid] : [],
            selectedGroupId: null,
            isDirty: false,
            canUndo: false,
            canRedo: false
          });
          useConsoleStore.getState().addLog('Created new project', 'info');
        }
      } catch (err) {
        console.error('Failed to create project:', err);
      }
    },

    openProject: async (targetPath) => {
      try {
        if (window.sanMapApi) {
          const result = await window.sanMapApi.invoke(
            'project:open',
            targetPath ? { filePath: targetPath } : undefined
          );
          if (result) {
            historyManager.clear();
            set({
              project: result.project,
              currentFilePath: result.filePath,
              selectedObjectId: result.project.objects[0]?.uuid || null,
              selectedObjectIds: result.project.objects[0]?.uuid
                ? [result.project.objects[0].uuid]
                : [],
              selectedGroupId: null,
              isDirty: false,
              canUndo: false,
              canRedo: false
            });
            useConsoleStore.getState().addLog(`Opened project: ${result.filePath}`, 'success');
          }
        }
      } catch (err) {
        console.error('Failed to open project:', err);
        useConsoleStore.getState().addLog('Failed to open project file', 'error');
      }
    },

    saveProject: async (saveAs = false) => {
      try {
        if (window.sanMapApi) {
          const state = get();
          const targetPath = saveAs ? undefined : state.currentFilePath || undefined;

          const res = await window.sanMapApi.invoke('project:save', {
            filePath: targetPath,
            project: state.project
          });

          if (res.success) {
            set({ currentFilePath: res.filePath, isDirty: false });
            useConsoleStore
              .getState()
              .addLog(
                `Project saved to ${res.filePath}${res.backupPath ? ' (Backup created)' : ''}`,
                'success'
              );
            return { success: true, filePath: res.filePath };
          } else if (res.error) {
            useConsoleStore.getState().addLog(`Save failed: ${res.error}`, 'error');
          }
        }
      } catch (err) {
        console.error('Failed to save project:', err);
        useConsoleStore.getState().addLog('Error saving project file', 'error');
      }
      return { success: false };
    },

    addObject: (primitiveType = 'cube', modelId = 1337, position) => {
      const newObj = createMapObjectData(primitiveType, modelId, {
        position: position ?? {
          x: Number((Math.random() * 6 - 3).toFixed(2)),
          y: Number((Math.random() * 6 - 3).toFixed(2)),
          z: 0.5
        },
        streamDistance: useSettingsStore.getState().settings.defaultStreamDistance ?? 3000,
        drawDistance: useSettingsStore.getState().settings.defaultDrawDistance ?? 300
      });

      const addFn = (objData: MapObjectData) => {
        set((state) => ({
          project: { ...state.project, objects: [...state.project.objects, objData] },
          selectedObjectId: objData.uuid,
          selectedObjectIds: [objData.uuid],
          selectedGroupId: null
        }));
      };

      const removeFn = (uuid: string) => {
        set((state) => {
          const selectedObjectIds = state.selectedObjectIds.filter((id) => id !== uuid);
          return {
            project: {
              ...state.project,
              objects: state.project.objects.filter((o) => o.uuid !== uuid)
            },
            selectedObjectIds,
            selectedObjectId:
              state.selectedObjectId === uuid
                ? selectedObjectIds[0] || null
                : state.selectedObjectId
          };
        });
      };

      const cmd = new CreateObjectCommand(newObj, addFn, removeFn);
      historyManager.execute(cmd);
      syncHistoryState();
      useConsoleStore.getState().addLog(`Added ${primitiveType} (${newObj.uuid})`, 'info');
    },

    duplicateObject: (uuid: string) => {
      const selectedIds = get().selectedObjectIds;
      get().duplicateObjects(
        selectedIds.length > 1 && selectedIds.includes(uuid) ? selectedIds : [uuid]
      );
    },

    duplicateObjects: (uuids) => {
      const state = get();
      const requestedIds = uuids?.length ? uuids : state.selectedObjectIds;
      const requestedIdSet = new Set(requestedIds);
      const sources = state.project.objects.filter((object) => requestedIdSet.has(object.uuid));
      if (sources.length === 0) return;

      const duplicates = sources.map((source) => duplicateMapObjectData(source));
      const originalIds = sources.map((object) => object.uuid);
      const duplicateIds = duplicates.map((object) => object.uuid);

      const addFn = (objects: MapObjectData[]) => {
        set((st) => ({
          project: { ...st.project, objects: [...st.project.objects, ...objects] },
          selectedObjectId: duplicateIds[0] || null,
          selectedObjectIds: duplicateIds,
          selectedGroupId: null
        }));
      };

      const removeFn = (targetUuids: string[]) => {
        const targetUuidSet = new Set(targetUuids);
        set((st) => ({
          project: {
            ...st.project,
            objects: st.project.objects.filter((object) => !targetUuidSet.has(object.uuid))
          },
          selectedObjectId: originalIds[0] || null,
          selectedObjectIds: originalIds,
          selectedGroupId: null
        }));
      };

      const cmd = new DuplicateObjectsCommand(sources, duplicates, addFn, removeFn);
      historyManager.execute(cmd);
      syncHistoryState();
      useConsoleStore
        .getState()
        .addLog(
          sources.length === 1
            ? `Duplicated object ${originalIds[0]} -> ${duplicateIds[0]}`
            : `Duplicated ${sources.length} selected objects`,
          'info'
        );
    },

    duplicateObjectsByOffset: (positionOffset, copyCount = 1, uuids) => {
      const state = get();
      const requestedIds = uuids?.length ? uuids : state.selectedObjectIds;
      const requestedIdSet = new Set(requestedIds);
      const sources = state.project.objects.filter(
        (object) => requestedIdSet.has(object.uuid) && object.visible && !object.locked
      );
      const safeCopyCount = Math.max(1, Math.floor(copyCount));
      if (sources.length === 0) return;

      const duplicates = Array.from({ length: safeCopyCount }, (_, copyIndex) => {
        const multiplier = copyIndex + 1;
        return sources.map((source) =>
          duplicateMapObjectData(source, {
            x: positionOffset.x * multiplier,
            y: positionOffset.y * multiplier,
            z: positionOffset.z * multiplier
          })
        );
      }).flat();
      const originalIds = sources.map((object) => object.uuid);
      const duplicateIds = duplicates.map((object) => object.uuid);

      const addFn = (objects: MapObjectData[]) => {
        set((st) => ({
          project: { ...st.project, objects: [...st.project.objects, ...objects] },
          selectedObjectId: duplicateIds[0] || null,
          selectedObjectIds: duplicateIds,
          selectedGroupId: null
        }));
      };

      const removeFn = (targetUuids: string[]) => {
        const targetUuidSet = new Set(targetUuids);
        set((st) => ({
          project: {
            ...st.project,
            objects: st.project.objects.filter((object) => !targetUuidSet.has(object.uuid))
          },
          selectedObjectId: originalIds[0] || null,
          selectedObjectIds: originalIds,
          selectedGroupId: null
        }));
      };

      const command = new DuplicateObjectsCommand(sources, duplicates, addFn, removeFn);
      historyManager.execute(command);
      syncHistoryState();
      useConsoleStore
        .getState()
        .addLog(
          `Transform created ${duplicates.length} object${duplicates.length === 1 ? '' : 's'} in ${safeCopyCount} step${safeCopyCount === 1 ? '' : 's'}`,
          'info'
        );
    },

    removeObject: (uuid: string) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target) return;

      const removeFn = (targetUuid: string) => {
        set((st) => {
          const selectedObjectIds = st.selectedObjectIds.filter((id) => id !== targetUuid);
          return {
            project: {
              ...st.project,
              objects: st.project.objects.filter((o) => o.uuid !== targetUuid)
            },
            selectedObjectIds,
            selectedObjectId:
              st.selectedObjectId === targetUuid
                ? selectedObjectIds[0] || null
                : st.selectedObjectId
          };
        });
      };

      const restoreFn = (objData: MapObjectData) => {
        set((st) => ({
          project: { ...st.project, objects: [...st.project.objects, objData] },
          selectedObjectId: objData.uuid,
          selectedObjectIds: [objData.uuid],
          selectedGroupId: null
        }));
      };

      const cmd = new DeleteObjectCommand(target, restoreFn, removeFn);
      historyManager.execute(cmd);
      syncHistoryState();
      useConsoleStore.getState().addLog(`Removed object ${uuid}`, 'warn');
    },

    updateObjectName: (uuid: string, newName: string) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target || target.name === newName) return;

      const updateNameFn = (id: string, name: string) => {
        set((st) => ({
          project: {
            ...st.project,
            objects: st.project.objects.map((o) => (o.uuid === id ? { ...o, name } : o))
          }
        }));
      };

      const cmd = new RenameObjectCommand(uuid, target.name, newName, updateNameFn);
      historyManager.execute(cmd);
      syncHistoryState();
    },

    toggleObjectLock: (uuid: string) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target) return;

      const setLockFn = (id: string, locked: boolean) => {
        set((st) => ({
          isDirty: true,
          project: {
            ...st.project,
            objects: st.project.objects.map((o) => (o.uuid === id ? { ...o, locked } : o))
          }
        }));
      };

      const cmd = new ToggleLockCommand(uuid, target.locked, !target.locked, setLockFn);
      historyManager.execute(cmd);
      syncHistoryState();
    },

    applyMaterialOverride: (uuid: string, slot: number, override: ObjectMaterialOverride) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target) return;

      const oldOverride = target.materials ? target.materials[slot] : undefined;

      const setMaterialFn = (id: string, s: number, ov: ObjectMaterialOverride | undefined) => {
        set((st) => ({
          isDirty: true,
          project: {
            ...st.project,
            objects: st.project.objects.map((o) => {
              if (o.uuid !== id) return o;
              const nextMats = { ...o.materials };
              if (ov === undefined) {
                delete nextMats[s];
              } else {
                nextMats[s] = ov;
              }
              return { ...o, materials: nextMats };
            })
          }
        }));
      };

      const cmd = new ApplyMaterialOverrideCommand(
        uuid,
        slot,
        oldOverride,
        override,
        setMaterialFn
      );
      historyManager.execute(cmd);
      syncHistoryState();
    },

    removeMaterialOverride: (uuid: string, slot: number) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target || !target.materials || !target.materials[slot]) return;

      const oldOverride = target.materials[slot];

      const setMaterialFn = (id: string, s: number, ov: ObjectMaterialOverride | undefined) => {
        set((st) => ({
          isDirty: true,
          project: {
            ...st.project,
            objects: st.project.objects.map((o) => {
              if (o.uuid !== id) return o;
              const nextMats = { ...o.materials };
              if (ov === undefined) {
                delete nextMats[s];
              } else {
                nextMats[s] = ov;
              }
              return { ...o, materials: nextMats };
            })
          }
        }));
      };

      const cmd = new RemoveMaterialOverrideCommand(uuid, slot, oldOverride, setMaterialFn);
      historyManager.execute(cmd);
      syncHistoryState();
    },

    copyMaterialOverride: (uuid, sourceSlot, targetSlot) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target || !target.materials || !target.materials[sourceSlot]) return;

      const sourceOverride = target.materials[sourceSlot];
      const oldTargetOverride = target.materials[targetSlot];

      const setMaterialFn = (id: string, s: number, ov: ObjectMaterialOverride | undefined) => {
        set((st) => ({
          isDirty: true,
          project: {
            ...st.project,
            objects: st.project.objects.map((o) => {
              if (o.uuid !== id) return o;
              const nextMats = { ...o.materials };
              if (ov === undefined) {
                delete nextMats[s];
              } else {
                nextMats[s] = ov;
              }
              return { ...o, materials: nextMats };
            })
          }
        }));
      };

      const cmd = new CopyMaterialOverrideCommand(
        uuid,
        sourceSlot,
        targetSlot,
        oldTargetOverride,
        sourceOverride,
        setMaterialFn
      );
      historyManager.execute(cmd);
      syncHistoryState();
    },

    applyMaterialText: (uuid: string, slot: number, matText: ObjectMaterialText) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target) return;

      const oldText = target.materialTexts ? target.materialTexts[slot] : undefined;

      const setMaterialTextFn = (
        id: string,
        s: number,
        textObj: ObjectMaterialText | undefined
      ) => {
        set((st) => ({
          isDirty: true,
          project: {
            ...st.project,
            objects: st.project.objects.map((o) => {
              if (o.uuid !== id) return o;
              const nextTexts = { ...o.materialTexts };
              if (textObj === undefined) {
                delete nextTexts[s];
              } else {
                nextTexts[s] = textObj;
              }
              return { ...o, materialTexts: nextTexts };
            })
          }
        }));
      };

      const cmd = new ApplyMaterialTextCommand(uuid, slot, oldText, matText, setMaterialTextFn);
      historyManager.execute(cmd);
      syncHistoryState();
    },

    removeMaterialText: (uuid: string, slot: number) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target || !target.materialTexts || !target.materialTexts[slot]) return;

      const oldText = target.materialTexts[slot];

      const setMaterialTextFn = (
        id: string,
        s: number,
        textObj: ObjectMaterialText | undefined
      ) => {
        set((st) => ({
          isDirty: true,
          project: {
            ...st.project,
            objects: st.project.objects.map((o) => {
              if (o.uuid !== id) return o;
              const nextTexts = { ...o.materialTexts };
              if (textObj === undefined) {
                delete nextTexts[s];
              } else {
                nextTexts[s] = textObj;
              }
              return { ...o, materialTexts: nextTexts };
            })
          }
        }));
      };

      const cmd = new RemoveMaterialTextCommand(uuid, slot, oldText, setMaterialTextFn);
      historyManager.execute(cmd);
      syncHistoryState();
    },

    updateObject: (uuid: string, partial: Partial<MapObjectData>) => {
      set((st) => ({
        isDirty: true,
        project: {
          ...st.project,
          objects: st.project.objects.map((o) => (o.uuid === uuid ? { ...o, ...partial } : o))
        }
      }));
    },

    updateObjectTransform: (uuid, position, rotation, scale, _isDrag = false) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target) return;

      const newPos = position ? { ...target.position, ...position } : target.position;
      const newRot = rotation ? { ...target.rotation, ...rotation } : target.rotation;
      const newScale = scale ? { ...target.scale, ...scale } : target.scale;

      const applyFn = (id: string, pos: Vector3Data, rot: Vector3Data, sc: Vector3Data) => {
        set((st) => ({
          project: {
            ...st.project,
            objects: st.project.objects.map((o) =>
              o.uuid === id ? { ...o, position: pos, rotation: rot, scale: sc } : o
            )
          }
        }));
      };

      const cmd = new TransformObjectCommand(
        uuid,
        target.position,
        newPos,
        target.rotation,
        newRot,
        target.scale,
        newScale,
        applyFn
      );

      historyManager.execute(cmd);
      syncHistoryState();
    },

    updateObjectsTransforms: (transforms) => {
      const state = get();
      const ids = Object.keys(transforms);
      if (ids.length === 0) return;

      const oldTransforms: Record<string, ObjectTransformSnapshot> = {};
      const newTransforms: Record<string, ObjectTransformSnapshot> = {};

      state.project.objects.forEach((object) => {
        const next = transforms[object.uuid];
        if (!next) return;
        oldTransforms[object.uuid] = {
          position: object.position,
          rotation: object.rotation,
          scale: object.scale
        };
        newTransforms[object.uuid] = next;
      });

      if (Object.keys(newTransforms).length === 0) return;

      const applyFn = (nextTransforms: Record<string, ObjectTransformSnapshot>) => {
        set((st) => ({
          project: {
            ...st.project,
            objects: st.project.objects.map((object) => {
              const transform = nextTransforms[object.uuid];
              return transform ? { ...object, ...transform } : object;
            })
          }
        }));
      };

      historyManager.execute(new TransformObjectsCommand(oldTransforms, newTransforms, applyFn));
      syncHistoryState();
    },

    toggleObjectVisibility: (uuid: string) => {
      const state = get();
      const target = state.project.objects.find((o) => o.uuid === uuid);
      if (!target) return;

      const setVisibilityFn = (id: string, visible: boolean) => {
        set((st) => ({
          isDirty: true,
          project: {
            ...st.project,
            objects: st.project.objects.map((o) => (o.uuid === id ? { ...o, visible } : o))
          }
        }));
      };

      const cmd = new ToggleVisibilityCommand(
        uuid,
        target.visible,
        !target.visible,
        setVisibilityFn
      );
      historyManager.execute(cmd);
      syncHistoryState();
    },

    addRemovedBuilding: (input) => {
      const duplicate = get().project.removedBuildings.some(
        (removal) =>
          removal.modelId === input.modelId &&
          removal.position.x === input.position.x &&
          removal.position.y === input.position.y &&
          removal.position.z === input.position.z
      );
      if (duplicate) return;

      const removal: RemovedBuildingData = {
        ...input,
        uuid: `removed_${Math.random().toString(36).substring(2, 9)}`
      };
      const addFn = (entry: RemovedBuildingData) => {
        set((state) => ({
          project: {
            ...state.project,
            removedBuildings: [...state.project.removedBuildings, entry]
          }
        }));
      };
      const removeFn = (uuid: string) => {
        set((state) => ({
          project: {
            ...state.project,
            removedBuildings: state.project.removedBuildings.filter((entry) => entry.uuid !== uuid)
          }
        }));
      };

      historyManager.execute(new CreateRemovedBuildingCommand(removal, addFn, removeFn));
      syncHistoryState();
      useConsoleStore
        .getState()
        .addLog(`Removed GTA world building ${removal.modelId} from preview`, 'warn');
    },

    removeRemovedBuilding: (uuid) => {
      const removal = get().project.removedBuildings.find((entry) => entry.uuid === uuid);
      if (!removal) return;
      const addFn = (entry: RemovedBuildingData) => {
        set((state) => ({
          project: {
            ...state.project,
            removedBuildings: [...state.project.removedBuildings, entry]
          }
        }));
      };
      const removeFn = (targetUuid: string) => {
        set((state) => ({
          project: {
            ...state.project,
            removedBuildings: state.project.removedBuildings.filter(
              (entry) => entry.uuid !== targetUuid
            )
          }
        }));
      };

      historyManager.execute(new DeleteRemovedBuildingCommand(removal, addFn, removeFn));
      syncHistoryState();
      useConsoleStore.getState().addLog(`Restored GTA world building ${removal.modelId}`, 'info');
    },

    importObjects: (importedObjs, mode, importedRemovedBuildings = []) => {
      set((st) => ({
        isDirty: true,
        project: {
          ...st.project,
          objects: mode === 'replace' ? importedObjs : [...st.project.objects, ...importedObjs],
          removedBuildings:
            mode === 'replace'
              ? importedRemovedBuildings
              : [...st.project.removedBuildings, ...importedRemovedBuildings]
        },
        selectedObjectId: importedObjs.length > 0 ? importedObjs[0].uuid : null,
        selectedObjectIds: importedObjs.length > 0 ? [importedObjs[0].uuid] : [],
        selectedGroupId: null
      }));
      syncHistoryState();
    },

    setSelectedObject: (uuid) =>
      set({
        selectedObjectId: uuid,
        selectedObjectIds: uuid ? [uuid] : [],
        selectedGroupId: null
      }),

    setSelectedObjects: (uuids) =>
      set({
        selectedObjectIds: uuids,
        selectedObjectId: uuids[0] || null,
        selectedGroupId: null
      }),

    toggleSelectObject: (uuid, multiSelect = false) => {
      if (!multiSelect) {
        set({
          selectedObjectId: uuid,
          selectedObjectIds: [uuid],
          selectedGroupId: null
        });
        return;
      }
      set((st) => {
        const exists = st.selectedObjectIds.includes(uuid);
        const newIds = exists
          ? st.selectedObjectIds.filter((id) => id !== uuid)
          : [...st.selectedObjectIds, uuid];
        return {
          selectedObjectIds: newIds,
          selectedObjectId: newIds[0] || null,
          selectedGroupId: null
        };
      });
    },

    setSelectedGroup: (groupId) =>
      set({
        selectedGroupId: groupId,
        selectedObjectId: null,
        selectedObjectIds: []
      }),

    createGroup: (name, targetObjectIds) => {
      const state = get();
      const idsToGroup = targetObjectIds || state.selectedObjectIds;
      const targetObjs = state.project.objects.filter((obj) => idsToGroup.includes(obj.uuid));

      // Calculate centroid of target objects
      let center = { x: 0, y: 0, z: 0 };
      if (targetObjs.length > 0) {
        let sumX = 0,
          sumY = 0,
          sumZ = 0;
        targetObjs.forEach((o) => {
          sumX += o.position.x;
          sumY += o.position.y;
          sumZ += o.position.z;
        });
        center = {
          x: Number((sumX / targetObjs.length).toFixed(2)),
          y: Number((sumY / targetObjs.length).toFixed(2)),
          z: Number((sumZ / targetObjs.length).toFixed(2))
        };
      }

      const existingGroupsCount = state.project.groups?.length || 0;
      const newGroup: ObjectGroupData = {
        uuid: `group_${Math.random().toString(36).substring(2, 9)}`,
        name: name || `Group ${existingGroupsCount + 1}`,
        position: center,
        rotation: { x: 0, y: 0, z: 0 },
        visible: true,
        locked: false,
        collapsed: false
      };

      const prevGroupIds: Record<string, string | null | undefined> = {};
      targetObjs.forEach((o) => {
        prevGroupIds[o.uuid] = o.groupId || null;
      });

      const addGroupFn = (grp: ObjectGroupData) => {
        set((st) => ({
          project: {
            ...st.project,
            groups: [...(st.project.groups || []), grp]
          },
          selectedGroupId: grp.uuid,
          selectedObjectId: null,
          selectedObjectIds: []
        }));
      };

      const removeGroupFn = (grpUuid: string) => {
        set((st) => ({
          project: {
            ...st.project,
            groups: (st.project.groups || []).filter((g) => g.uuid !== grpUuid)
          },
          selectedGroupId: st.selectedGroupId === grpUuid ? null : st.selectedGroupId
        }));
      };

      const setGroupIdsFn = (mapping: Record<string, string | null | undefined>) => {
        set((st) => ({
          project: {
            ...st.project,
            objects: st.project.objects.map((obj) => {
              if (obj.uuid in mapping) {
                return { ...obj, groupId: mapping[obj.uuid] || null };
              }
              return obj;
            })
          }
        }));
      };

      const cmd = new CreateGroupCommand(
        newGroup,
        prevGroupIds,
        addGroupFn,
        removeGroupFn,
        setGroupIdsFn
      );
      historyManager.execute(cmd);
      syncHistoryState();
      useConsoleStore.getState().addLog(`Created group "${newGroup.name}"`, 'success');
    },

    removeGroup: (groupId) => {
      const state = get();
      const grp = (state.project.groups || []).find((g) => g.uuid === groupId);
      if (!grp) return;

      const childObjs = state.project.objects.filter((o) => o.groupId === groupId);
      const prevGroupIds: Record<string, string | null | undefined> = {};
      childObjs.forEach((o) => {
        prevGroupIds[o.uuid] = groupId;
      });

      const addGroupFn = (g: ObjectGroupData) => {
        set((st) => ({
          project: {
            ...st.project,
            groups: [...(st.project.groups || []), g]
          }
        }));
      };

      const removeGroupFn = (grpUuid: string) => {
        set((st) => ({
          project: {
            ...st.project,
            groups: (st.project.groups || []).filter((g) => g.uuid !== grpUuid)
          },
          selectedGroupId: st.selectedGroupId === grpUuid ? null : st.selectedGroupId
        }));
      };

      const setGroupIdsFn = (mapping: Record<string, string | null | undefined>) => {
        set((st) => ({
          project: {
            ...st.project,
            objects: st.project.objects.map((obj) => {
              if (obj.uuid in mapping) {
                return { ...obj, groupId: mapping[obj.uuid] || null };
              }
              return obj;
            })
          }
        }));
      };

      const cmd = new DeleteGroupCommand(
        grp,
        prevGroupIds,
        addGroupFn,
        removeGroupFn,
        setGroupIdsFn
      );
      historyManager.execute(cmd);
      syncHistoryState();
      useConsoleStore.getState().addLog(`Ungrouped "${grp.name}"`, 'info');
    },

    moveObjectsToGroup: (objectIds, targetGroupId) => {
      const state = get();
      const targetObjs = state.project.objects.filter((obj) => objectIds.includes(obj.uuid));
      if (targetObjs.length === 0) return;

      const prevGroupIds: Record<string, string | null | undefined> = {};
      targetObjs.forEach((o) => {
        prevGroupIds[o.uuid] = o.groupId || null;
      });

      const setGroupIdsFn = (mapping: Record<string, string | null | undefined>) => {
        set((st) => ({
          project: {
            ...st.project,
            objects: st.project.objects.map((obj) => {
              if (obj.uuid in mapping) {
                return { ...obj, groupId: mapping[obj.uuid] || null };
              }
              return obj;
            })
          }
        }));
      };

      const cmd = new MoveObjectsToGroupCommand(prevGroupIds, targetGroupId, setGroupIdsFn);
      historyManager.execute(cmd);
      syncHistoryState();
    },

    updateGroupTransform: (groupId, position, rotation, isDrag = false) => {
      const state = get();
      const grp = (state.project.groups || []).find((g) => g.uuid === groupId);
      if (!grp) return;

      const oldPos = { ...grp.position };
      const oldRot = { ...grp.rotation };

      const newPos = position ? { ...oldPos, ...position } : oldPos;
      const newRot = rotation ? { ...oldRot, ...rotation } : oldRot;

      const updateFn = (gId: string, pos: Vector3Data, rot: Vector3Data) => {
        set((st) => ({
          project: {
            ...st.project,
            groups: (st.project.groups || []).map((g) => {
              if (g.uuid === gId) {
                return { ...g, position: pos, rotation: rot };
              }
              return g;
            })
          }
        }));
      };

      if (isDrag) {
        updateFn(groupId, newPos, newRot);
        set({ isDirty: true });
        return;
      }

      const cmd = new TransformGroupCommand(
        groupId,
        grp.name,
        oldPos,
        oldRot,
        newPos,
        newRot,
        updateFn
      );
      historyManager.execute(cmd);
      syncHistoryState();
    },

    updateGroupName: (groupId, name) => {
      set((st) => ({
        isDirty: true,
        project: {
          ...st.project,
          groups: (st.project.groups || []).map((g) => (g.uuid === groupId ? { ...g, name } : g))
        }
      }));
    },

    toggleGroupVisibility: (groupId) => {
      set((st) => ({
        isDirty: true,
        project: {
          ...st.project,
          groups: (st.project.groups || []).map((g) =>
            g.uuid === groupId ? { ...g, visible: !g.visible } : g
          )
        }
      }));
    },

    toggleGroupLock: (groupId) => {
      set((st) => ({
        isDirty: true,
        project: {
          ...st.project,
          groups: (st.project.groups || []).map((g) =>
            g.uuid === groupId ? { ...g, locked: !g.locked } : g
          )
        }
      }));
    },

    toggleGroupCollapsed: (groupId) => {
      set((st) => ({
        project: {
          ...st.project,
          groups: (st.project.groups || []).map((g) =>
            g.uuid === groupId ? { ...g, collapsed: !g.collapsed } : g
          )
        }
      }));
    }
  };
});
