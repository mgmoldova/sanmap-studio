import { create } from 'zustand';
import { ObjectMaterialOverride } from '@sanmap/shared';
import { WorldStreamerMetrics } from '../utils/world-streamer';

export type GizmoMode = 'translate' | 'rotate' | 'duplicate';
export type GizmoSpace = 'world' | 'local';
export type CameraMode = 'orbit' | 'fly';
export type ViewportDisplayMode = 'shaded' | 'wireframe';

export interface ModelDiagnostic {
  modelId: number;
  modelName: string;
  vertexCount: number;
  triangleCount: number;
  materialCount: number;
  boundingBox: { x: number; y: number; z: number };
  loadTimeMs: number;
  sourceDff?: string;
  error?: string;
}

export interface MaterialEyedropperSample {
  sourceObjectId: string;
  sourceObjectName: string;
  sourceSlot: number;
  override: ObjectMaterialOverride;
}

export interface EditorState {
  gizmoMode: GizmoMode;
  gizmoSpace: GizmoSpace;
  snapToObject: boolean;
  cameraMode: CameraMode;
  cameraFov: number;
  viewportDisplayMode: ViewportDisplayMode;
  focusTriggerCount: number;
  debugMaterialSlots: boolean;
  selectedMaterialSlot: number | null;
  materialEyedropperActive: boolean;
  materialEyedropperSample: MaterialEyedropperSample | null;
  showWorldBackground: boolean;
  worldStreamRadius: number;
  worldMetrics: WorldStreamerMetrics | null;
  modelDiagnosticsMap: Record<number, ModelDiagnostic>;

  setGizmoMode: (mode: GizmoMode) => void;
  setGizmoSpace: (space: GizmoSpace) => void;
  toggleSnapToObject: () => void;
  setCameraMode: (mode: CameraMode) => void;
  setCameraFov: (fov: number) => void;
  setViewportDisplayMode: (mode: ViewportDisplayMode) => void;
  triggerFocus: () => void;
  toggleDebugMaterialSlots: () => void;
  setSelectedMaterialSlot: (slot: number | null) => void;
  toggleMaterialEyedropper: () => void;
  setMaterialEyedropperSample: (sample: MaterialEyedropperSample) => void;
  finishMaterialEyedropper: () => void;
  cancelMaterialEyedropper: () => void;
  toggleWorldBackground: () => void;
  setWorldStreamRadius: (radius: number) => void;
  setWorldMetrics: (metrics: WorldStreamerMetrics | null) => void;
  setModelDiagnostic: (modelId: number, diag: ModelDiagnostic) => void;
}

export const useEditorStore = create<EditorState>((set) => ({
  gizmoMode: 'translate',
  gizmoSpace: 'world',
  snapToObject: false,
  cameraMode: 'orbit',
  cameraFov: 60,
  viewportDisplayMode: 'shaded',
  focusTriggerCount: 0,
  debugMaterialSlots: false,
  selectedMaterialSlot: null,
  materialEyedropperActive: false,
  materialEyedropperSample: null,
  showWorldBackground: false,
  worldStreamRadius: 3000,
  worldMetrics: null,
  modelDiagnosticsMap: {},

  setGizmoMode: (gizmoMode) => set({ gizmoMode }),
  setGizmoSpace: (gizmoSpace) => set({ gizmoSpace }),
  toggleSnapToObject: () => set((state) => ({ snapToObject: !state.snapToObject })),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  setCameraFov: (cameraFov) => set({ cameraFov }),
  setViewportDisplayMode: (viewportDisplayMode) => set({ viewportDisplayMode }),
  triggerFocus: () => set((state) => ({ focusTriggerCount: state.focusTriggerCount + 1 })),
  toggleDebugMaterialSlots: () =>
    set((state) => ({ debugMaterialSlots: !state.debugMaterialSlots })),
  setSelectedMaterialSlot: (selectedMaterialSlot) => set({ selectedMaterialSlot }),
  toggleMaterialEyedropper: () =>
    set((state) => ({
      materialEyedropperActive: !state.materialEyedropperActive,
      materialEyedropperSample: null
    })),
  setMaterialEyedropperSample: (materialEyedropperSample) =>
    set({ materialEyedropperActive: true, materialEyedropperSample }),
  finishMaterialEyedropper: () =>
    set({ materialEyedropperActive: false, materialEyedropperSample: null }),
  cancelMaterialEyedropper: () =>
    set({ materialEyedropperActive: false, materialEyedropperSample: null }),
  toggleWorldBackground: () =>
    set((state) => ({ showWorldBackground: !state.showWorldBackground })),
  setWorldStreamRadius: (worldStreamRadius) => set({ worldStreamRadius }),
  setWorldMetrics: (worldMetrics) => set({ worldMetrics }),
  setModelDiagnostic: (modelId, diag) =>
    set((state) => ({
      modelDiagnosticsMap: { ...state.modelDiagnosticsMap, [modelId]: diag }
    }))
}));
