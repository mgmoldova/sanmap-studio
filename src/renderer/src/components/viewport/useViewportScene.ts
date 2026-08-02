import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { argbToThreeColor, IplInstanceData, MapObjectData, PrimitiveType } from '@sanmap/shared';
import { useProjectStore } from '../../store/useProjectStore';
import { ObjectTransformSnapshot } from '../../history/Command';
import { useEditorStore } from '../../store/useEditorStore';
import { useConsoleStore } from '../../store/useConsoleStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import {
  createMaterialCanvasTexture,
  prepareMaterialForText,
  restoreMaterialAfterText
} from '../../utils/material-text-generator';
import {
  createDffObject,
  DffAssetCache,
  loadDffAsset,
  setObjectShadowsEnabled
} from '../../utils/dff-converter';
import {
  copyMaterialOverrideToSlot,
  resolveViewportMaterial
} from '../../utils/material-eyedropper';
import { worldStreamer } from '../../utils/world-streamer';
import { viewportCameraController } from '../../utils/viewport-camera-controller';
import { calculateCameraTranslation, isCameraMovementCode } from '../../utils/camera-navigation';
import { applyViewportDisplayMode } from '../../utils/viewport-display-mode';
import {
  gtaPositionToThree,
  gtaRotationToThreeEuler,
  threeEulerToGtaRotation,
  threePositionToGta
} from '../../utils/gta-transform';
import { ObjectContextMenu } from './ViewportContextMenu';

const getObjectRenderKey = (object: MapObjectData, debugMaterialSlots: boolean): string =>
  `${object.primitiveType || 'cube'}:${object.modelId}:${debugMaterialSlots}`;

const disposeRenderedObject = (object: THREE.Object3D): void => {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;

    if (child.userData.ownsGeometry) child.geometry.dispose();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      const materialTextMap = material.userData.materialTextMap as THREE.Texture | undefined;
      materialTextMap?.dispose();
      material.dispose();
    });
  });
};

const applyObjectMaterials = (object: THREE.Object3D, objectData: MapObjectData): void => {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;

    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material, slotIndex) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;

      const materialText = objectData.materialTexts?.[slotIndex];
      const override = objectData.materials?.[slotIndex];
      const previousTextMap = material.userData.materialTextMap as THREE.Texture | undefined;

      if (materialText) {
        prepareMaterialForText(material, materialText);

        const signature = JSON.stringify(materialText);
        if (material.userData.materialTextSignature !== signature) {
          previousTextMap?.dispose();
          const nextTextMap = createMaterialCanvasTexture(materialText);
          material.map = nextTextMap;
          material.userData.materialTextMap = nextTextMap;
          material.userData.materialTextSignature = signature;
        }
        material.needsUpdate = true;
        return;
      }

      previousTextMap?.dispose();
      delete material.userData.materialTextMap;
      delete material.userData.materialTextSignature;
      restoreMaterialAfterText(material);

      const baseMap = material.userData.baseMap as THREE.Texture | null | undefined;

      if (override) {
        const { r, g, b, opacity, transparent } = argbToThreeColor(override.color);
        material.color.setRGB(r, g, b);
        material.opacity = opacity;
        material.transparent = transparent;

        if (override.txdName && override.textureName) {
          const sig = `${override.txdName.toLowerCase()}:${override.textureName.toLowerCase()}`;
          if (material.userData.overrideTextureSignature !== sig) {
            material.userData.overrideTextureSignature = sig;
            const cachedTex = DffAssetCache.getTextureByKey(override.txdName, override.textureName);
            if (cachedTex) {
              material.map = cachedTex;
              material.needsUpdate = true;
            } else {
              DffAssetCache.loadCustomTexture(override.txdName, override.textureName).then(
                (loadedTex) => {
                  if (loadedTex && material.userData.overrideTextureSignature === sig) {
                    material.map = loadedTex;
                    material.needsUpdate = true;
                  }
                }
              );
            }
          }
        } else {
          delete material.userData.overrideTextureSignature;
          material.map = baseMap ?? null;
          material.needsUpdate = true;
        }
      } else {
        delete material.userData.overrideTextureSignature;
        const baseColor = material.userData.baseColor as number | undefined;
        if (baseColor !== undefined) material.color.setHex(baseColor);
        material.opacity = (material.userData.baseOpacity as number | undefined) ?? 1;
        material.transparent = (material.userData.baseTransparent as boolean | undefined) ?? false;
        material.map = baseMap ?? null;
        material.needsUpdate = true;
      }
    });
  });
};

const SELECTION_GLOW_COLOR = 0x00b7ff;
const SELECTION_GLOW_INTENSITY = 0.18;

interface SelectionGlowBase {
  emissive: number;
  emissiveIntensity: number;
}

const applySelectionGlow = (object: THREE.Object3D, selected: boolean): void => {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;

    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;

      const storedBase = material.userData.selectionGlowBase as SelectionGlowBase | undefined;
      if (selected) {
        const base = storedBase ?? {
          emissive: material.emissive.getHex(),
          emissiveIntensity: material.emissiveIntensity
        };
        material.userData.selectionGlowBase = base;
        material.emissive.setHex(SELECTION_GLOW_COLOR);
        material.emissiveIntensity = SELECTION_GLOW_INTENSITY;
      } else if (storedBase) {
        material.emissive.setHex(storedBase.emissive);
        material.emissiveIntensity = storedBase.emissiveIntensity;
        delete material.userData.selectionGlowBase;
      }
    });
  });
};

interface MultiTransformState {
  pivotStart: THREE.Matrix4;
  objectMatrices: Map<string, THREE.Matrix4>;
}

type DuplicateAxis = 'X' | 'Y' | 'Z';

interface DuplicateTransformState {
  activeObject: THREE.Object3D;
  activeStartPosition: THREE.Vector3;
  sourceIds: string[];
  objectPositions: Map<string, THREE.Vector3>;
  axisDirections: Record<DuplicateAxis, THREE.Vector3>;
  stepLengths: Record<DuplicateAxis, number>;
  stepOffset: THREE.Vector3;
  copyCount: number;
}

const DUPLICATE_AXES: DuplicateAxis[] = ['X', 'Y', 'Z'];
const MIN_DUPLICATE_STEP = 0.001;

const getSelectionExtentAlongAxis = (objects: THREE.Object3D[], axis: THREE.Vector3): number => {
  const direction = axis.clone().normalize();
  const corner = new THREE.Vector3();
  let minProjection = Infinity;
  let maxProjection = -Infinity;

  objects.forEach((object) => {
    object.updateWorldMatrix(true, true);
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const geometry = child.geometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const bounds = geometry.boundingBox;
      if (!bounds) return;

      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) {
            corner.set(x, y, z).applyMatrix4(child.matrixWorld);
            const projection = corner.dot(direction);
            minProjection = Math.min(minProjection, projection);
            maxProjection = Math.max(maxProjection, projection);
          }
        }
      }
    });
  });

  return Number.isFinite(minProjection) ? maxProjection - minProjection : 0;
};

export function useViewportScene() {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const directionalLightRef = useRef<THREE.DirectionalLight | null>(null);
  const transformControlsRef = useRef<TransformControls | null>(null);
  const orbitControlsRef = useRef<OrbitControls | null>(null);
  const meshesRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const groupNodesRef = useRef<Map<string, THREE.Group>>(new Map());
  const loadingTasksRef = useRef<Set<string>>(new Set());
  const selectionPivotRef = useRef<THREE.Object3D | null>(null);
  const multiTransformStateRef = useRef<MultiTransformState | null>(null);
  const duplicateTransformStateRef = useRef<DuplicateTransformState | null>(null);
  const outlineBoundsRef = useRef(new THREE.Box3());
  const outlineBoxRef = useRef<THREE.Box3Helper | null>(null);
  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);

  const {
    project,
    selectedObjectId,
    selectedObjectIds,
    selectedGroupId,
    setSelectedObject,
    toggleSelectObject,
    updateObjectTransform,
    updateObjectsTransforms,
    addObject,
    duplicateObject,
    removeObject,
    toggleObjectVisibility,
    toggleObjectLock,
    addRemovedBuilding
  } = useProjectStore();

  const {
    gizmoMode,
    gizmoSpace,
    snapToObject,
    setGizmoMode,
    setGizmoSpace,
    toggleSnapToObject,
    focusTriggerCount,
    triggerFocus,
    viewportDisplayMode,
    setViewportDisplayMode,
    debugMaterialSlots,
    toggleDebugMaterialSlots,
    materialEyedropperActive,
    setSelectedMaterialSlot,
    setModelDiagnostic,
    showWorldBackground,
    toggleWorldBackground,
    worldStreamRadius,
    setWorldStreamRadius,
    worldMetrics,
    setWorldMetrics
  } = useEditorStore();

  const { addLog } = useConsoleStore();
  const gtaFolderInfo = useSettingsStore((state) => state.gtaFolderInfo);
  const viewportShadowsEnabled = useSettingsStore(
    (state) => state.settings.viewportShadowsEnabled ?? true
  );
  const limitWorldMapRendering = useSettingsStore(
    (state) => state.settings.limitWorldMapRendering ?? false
  );
  const showWorldMapLods = useSettingsStore((state) => state.settings.showWorldMapLods ?? false);
  const configuredWorldStreamRadius = useSettingsStore(
    (state) => state.settings.worldMapStreamRadius ?? 3000
  );
  const worldMapMaxActiveObjects = useSettingsStore(
    (state) => state.settings.worldMapMaxActiveObjects ?? 3000
  );

  const [worldInstancesVersion, setWorldInstancesVersion] = useState(0);
  const [isLoadingModel, setIsLoadingModel] = useState(false);
  const [hoverTooltip, setHoverTooltip] = useState<{ x: number; y: number; text: string } | null>(
    null
  );
  const [objectContextMenu, setObjectContextMenu] = useState<ObjectContextMenu | null>(null);

  const setSelectedObjectRef = useRef(setSelectedObject);
  useEffect(() => {
    setWorldStreamRadius(configuredWorldStreamRadius);
  }, [configuredWorldStreamRadius, setWorldStreamRadius]);

  useEffect(() => {
    setSelectedObjectRef.current = setSelectedObject;
  }, [setSelectedObject]);

  const toggleSelectObjectRef = useRef(toggleSelectObject);
  useEffect(() => {
    toggleSelectObjectRef.current = toggleSelectObject;
  }, [toggleSelectObject]);

  const updateObjectsTransformsRef = useRef(updateObjectsTransforms);
  useEffect(() => {
    updateObjectsTransformsRef.current = updateObjectsTransforms;
  }, [updateObjectsTransforms]);

  const setSelectedMaterialSlotRef = useRef(setSelectedMaterialSlot);
  useEffect(() => {
    setSelectedMaterialSlotRef.current = setSelectedMaterialSlot;
  }, [setSelectedMaterialSlot]);

  useEffect(() => {
    const canvas = rendererRef.current?.domElement;
    if (!canvas) return;
    canvas.style.cursor = materialEyedropperActive ? 'crosshair' : '';

    return () => {
      if (canvas.style.cursor === 'crosshair') canvas.style.cursor = '';
    };
  }, [materialEyedropperActive]);

  useEffect(() => {
    meshesRef.current.forEach((object) => applyViewportDisplayMode(object, viewportDisplayMode));
    worldStreamer.setViewportDisplayMode(viewportDisplayMode);
  }, [viewportDisplayMode]);

  const updateObjectTransformRef = useRef(updateObjectTransform);
  useEffect(() => {
    updateObjectTransformRef.current = updateObjectTransform;
  }, [updateObjectTransform]);

  useEffect(() => {
    if (!objectContextMenu) return;

    const focusFrame = window.requestAnimationFrame(() => {
      contextMenuRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    });
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (contextMenuRef.current?.contains(event.target as Node)) return;
      setObjectContextMenu(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setObjectContextMenu(null);
      rendererRef.current?.domElement.focus({ preventScroll: true });
    };
    const closeOnBlur = () => setObjectContextMenu(null);

    window.addEventListener('pointerdown', closeOnOutsidePointer);
    window.addEventListener('keydown', closeOnEscape);
    window.addEventListener('blur', closeOnBlur);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener('pointerdown', closeOnOutsidePointer);
      window.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('blur', closeOnBlur);
    };
  }, [objectContextMenu]);

  const createPlaceholderMesh = useCallback(
    (prim: PrimitiveType, isError = false): THREE.Mesh => {
      let geometry: THREE.BufferGeometry;
      if (prim === 'plane') {
        geometry = new THREE.PlaneGeometry(2, 2);
      } else if (prim === 'cylinder') {
        geometry = new THREE.CylinderGeometry(0.8, 0.8, 2, 24);
      } else {
        geometry = new THREE.BoxGeometry(1.2, 1.2, 1.2);
      }

      const material = new THREE.MeshStandardMaterial({
        color: isError
          ? 0xff453a
          : prim === 'plane'
            ? 0x30d158
            : prim === 'cylinder'
              ? 0xffd60a
              : 0x007acc,
        roughness: 0.4,
        metalness: 0.2,
        wireframe: isError
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.ownsGeometry = true;
      mesh.castShadow = viewportShadowsEnabled;
      mesh.receiveShadow = viewportShadowsEnabled;
      return mesh;
    },
    [viewportShadowsEnabled]
  );

  // Initialize Three.js Viewport Canvas
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x18181c);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 2000);
    camera.position.set(10, 15, 20);
    cameraRef.current = camera;

    const initialShadowsEnabled =
      useSettingsStore.getState().settings.viewportShadowsEnabled ?? true;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = initialShadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute('aria-label', '3D viewport camera controls');
    rendererRef.current = renderer;

    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.target.set(0, 0, 0);
    orbitControls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: -1 as unknown as THREE.MOUSE,
      RIGHT: THREE.MOUSE.PAN
    };
    orbitControlsRef.current = orbitControls;
    viewportCameraController.attach(camera, orbitControls);

    const pressedCameraKeys = new Set<string>();
    const isTypingTarget = (target: EventTarget | null): boolean =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable);

    const clearPressedCameraKeys = () => pressedCameraKeys.clear();
    const handleCameraKeyUp = (event: KeyboardEvent) => pressedCameraKeys.delete(event.code);
    const handleCameraKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (event.ctrlKey || event.metaKey) {
        pressedCameraKeys.clear();
        return;
      }

      const viewportFocused = document.activeElement === renderer.domElement;
      const isSpeedModifier =
        event.code === 'ShiftLeft' ||
        event.code === 'ShiftRight' ||
        event.code === 'AltLeft' ||
        event.code === 'AltRight';
      if (viewportFocused && (isCameraMovementCode(event.code) || isSpeedModifier)) {
        pressedCameraKeys.add(event.code);
        if (isCameraMovementCode(event.code)) event.preventDefault();
      }

      if (event.repeat || event.ctrlKey || event.metaKey) return;
      const editor = useEditorStore.getState();
      switch (event.code) {
        case 'Escape':
          if (editor.materialEyedropperActive) {
            event.preventDefault();
            editor.cancelMaterialEyedropper();
            useConsoleStore.getState().addLog('Material eyedropper cancelled', 'info');
          }
          break;
        case 'KeyF':
          event.preventDefault();
          editor.triggerFocus();
          break;
        case 'Home':
          event.preventDefault();
          viewportCameraController.reset();
          break;
        case 'Numpad1':
          event.preventDefault();
          viewportCameraController.setView('front');
          break;
        case 'Numpad3':
          event.preventDefault();
          viewportCameraController.setView('right');
          break;
        case 'Numpad7':
          event.preventDefault();
          viewportCameraController.setView('top');
          break;
        case 'Numpad0':
          event.preventDefault();
          viewportCameraController.setView('isometric');
          break;
        case 'Digit1':
          editor.setGizmoMode('translate');
          break;
        case 'Digit2':
          editor.setGizmoMode('rotate');
          break;
        case 'Digit3':
          editor.setGizmoMode('duplicate');
          break;
        case 'KeyL':
          editor.setGizmoSpace(editor.gizmoSpace === 'world' ? 'local' : 'world');
          break;
      }
    };

    window.addEventListener('keydown', handleCameraKeyDown);
    window.addEventListener('keyup', handleCameraKeyUp);
    window.addEventListener('blur', clearPressedCameraKeys);
    renderer.domElement.addEventListener('blur', clearPressedCameraKeys);

    const handleWheel = (event: WheelEvent) => {
      if (event.shiftKey || event.ctrlKey || event.altKey) {
        event.preventDefault();
        const delta = event.deltaY > 0 ? 3 : -3;
        const currentFov = viewportCameraController.getFov();
        const nextFov = viewportCameraController.setFov(currentFov + delta);
        useEditorStore.getState().setCameraFov(nextFov);
      }
    };
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });

    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.75);
    scene.add(transformControls);
    transformControlsRef.current = transformControls;

    const selectionPivot = new THREE.Object3D();
    selectionPivot.userData = { isMultiSelection: true };
    selectionPivot.visible = false;
    scene.add(selectionPivot);
    selectionPivotRef.current = selectionPivot;

    const recenterSelectionPivot = () => {
      const { selectedObjectIds: selectedIds, project: liveProject } = useProjectStore.getState();
      const movableIds = new Set(
        liveProject.objects
          .filter((object) => selectedIds.includes(object.uuid) && object.visible && !object.locked)
          .map((object) => object.uuid)
      );
      const bounds = new THREE.Box3();
      selectedIds.forEach((id) => {
        const mesh = meshesRef.current.get(id);
        if (mesh?.visible) bounds.expandByObject(mesh);
      });

      selectionPivot.visible = selectedIds.length > 1 && movableIds.size > 0;
      if (!bounds.isEmpty()) {
        selectionPivot.position.copy(bounds.getCenter(new THREE.Vector3()));
        outlineBoundsRef.current.copy(bounds);
      }
      selectionPivot.rotation.set(0, 0, 0, 'YXZ');
      selectionPivot.scale.set(1, 1, 1);
      selectionPivot.updateMatrixWorld(true);
      if (outlineBoxRef.current) {
        outlineBoxRef.current.visible = selectedIds.length > 0 && !bounds.isEmpty();
      }
    };

    const snapPointer = new THREE.Vector2();
    const snapRaycaster = new THREE.Raycaster();
    const snapBounds = new THREE.Box3();
    let hasSnapPointer = false;

    const updateSnapPointer = (event: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      snapPointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );
      hasSnapPointer = true;
    };
    renderer.domElement.addEventListener('pointermove', updateSnapPointer, true);

    transformControls.addEventListener('dragging-changed', (event) => {
      orbitControls.enabled = !event.value;

      if (useEditorStore.getState().gizmoMode === 'duplicate') {
        if (event.value) {
          const activeObject = transformControls.object;
          if (!activeObject) return;

          const projectState = useProjectStore.getState();
          const requestedIds = activeObject.userData.isMultiSelection
            ? projectState.selectedObjectIds
            : activeObject.userData.id
              ? [activeObject.userData.id as string]
              : [];
          const movableIds = new Set(
            projectState.project.objects
              .filter(
                (object) => requestedIds.includes(object.uuid) && object.visible && !object.locked
              )
              .map((object) => object.uuid)
          );
          const sourceIds = projectState.project.objects
            .filter((object) => movableIds.has(object.uuid))
            .map((object) => object.uuid);
          const objectPositions = new Map<string, THREE.Vector3>();
          const sourceObjects: THREE.Object3D[] = [];
          sourceIds.forEach((id) => {
            const object = meshesRef.current.get(id);
            if (!object) return;
            objectPositions.set(id, object.position.clone());
            sourceObjects.push(object);
          });

          const localQuaternion =
            useEditorStore.getState().gizmoSpace === 'local'
              ? activeObject.getWorldQuaternion(new THREE.Quaternion())
              : new THREE.Quaternion();
          const axisDirections: Record<DuplicateAxis, THREE.Vector3> = {
            X: new THREE.Vector3(1, 0, 0).applyQuaternion(localQuaternion).normalize(),
            Y: new THREE.Vector3(0, 1, 0).applyQuaternion(localQuaternion).normalize(),
            Z: new THREE.Vector3(0, 0, 1).applyQuaternion(localQuaternion).normalize()
          };
          const stepLengths: Record<DuplicateAxis, number> = {
            X: getSelectionExtentAlongAxis(sourceObjects, axisDirections.X),
            Y: getSelectionExtentAlongAxis(sourceObjects, axisDirections.Y),
            Z: getSelectionExtentAlongAxis(sourceObjects, axisDirections.Z)
          };

          duplicateTransformStateRef.current = {
            activeObject,
            activeStartPosition: activeObject.position.clone(),
            sourceIds,
            objectPositions,
            axisDirections,
            stepLengths,
            stepOffset: new THREE.Vector3(),
            copyCount: 0
          };
        } else {
          const duplicateState = duplicateTransformStateRef.current;
          if (duplicateState) {
            duplicateState.objectPositions.forEach((position, id) => {
              const object = meshesRef.current.get(id);
              if (object) object.position.copy(position);
            });
            duplicateState.activeObject.position.copy(duplicateState.activeStartPosition);
            duplicateState.activeObject.updateMatrixWorld(true);

            if (duplicateState.copyCount > 0 && duplicateState.sourceIds.length > 0) {
              const gtaOffset = threePositionToGta(duplicateState.stepOffset);
              useProjectStore.getState().duplicateObjectsByOffset(
                {
                  x: Number(gtaOffset.x.toFixed(4)),
                  y: Number(gtaOffset.y.toFixed(4)),
                  z: Number(gtaOffset.z.toFixed(4))
                },
                duplicateState.copyCount,
                duplicateState.sourceIds
              );
            }
          }
          duplicateTransformStateRef.current = null;
        }
        return;
      }

      if (event.value) {
        const activeObject = transformControls.object;
        if (activeObject?.userData.isMultiSelection) {
          activeObject.updateMatrixWorld(true);
          const objectMatrices = new Map<string, THREE.Matrix4>();
          const state = useProjectStore.getState();
          state.project.objects.forEach((object) => {
            if (
              !state.selectedObjectIds.includes(object.uuid) ||
              !object.visible ||
              object.locked
            ) {
              return;
            }
            const mesh = meshesRef.current.get(object.uuid);
            if (!mesh) return;
            mesh.updateMatrixWorld(true);
            objectMatrices.set(object.uuid, mesh.matrixWorld.clone());
          });
          multiTransformStateRef.current = {
            pivotStart: activeObject.matrixWorld.clone(),
            objectMatrices
          };
        }
        useProjectStore.getState().startTransformBatch();
      } else {
        useProjectStore.getState().endTransformBatch();
        multiTransformStateRef.current = null;
        if (transformControls.object?.userData.isMultiSelection) {
          recenterSelectionPivot();
        }
      }
    });

    transformControls.addEventListener('objectChange', () => {
      const activeObj = transformControls.object;
      if (!activeObj) return;

      if (useEditorStore.getState().gizmoMode === 'duplicate') {
        const duplicateState = duplicateTransformStateRef.current;
        if (!duplicateState) return;
        if (duplicateState.sourceIds.length === 0) {
          activeObj.position.copy(duplicateState.activeStartPosition);
          return;
        }

        const delta = activeObj.position.clone().sub(duplicateState.activeStartPosition);
        const activeAxes = DUPLICATE_AXES.filter((axis) =>
          (transformControls.axis || '').includes(axis)
        );
        const candidateAxes = activeAxes.length > 0 ? activeAxes : DUPLICATE_AXES;
        let selectedAxis = candidateAxes[0];
        let signedDistance = delta.dot(duplicateState.axisDirections[selectedAxis]);

        candidateAxes.slice(1).forEach((axis) => {
          const candidateDistance = delta.dot(duplicateState.axisDirections[axis]);
          if (Math.abs(candidateDistance) > Math.abs(signedDistance)) {
            selectedAxis = axis;
            signedDistance = candidateDistance;
          }
        });

        const stepLength = duplicateState.stepLengths[selectedAxis];
        if (stepLength < MIN_DUPLICATE_STEP || Math.abs(signedDistance) < 0.00001) return;

        const copyCount = Math.max(1, Math.round(Math.abs(signedDistance) / stepLength));
        const stepOffset = duplicateState.axisDirections[selectedAxis]
          .clone()
          .multiplyScalar(Math.sign(signedDistance) * stepLength);
        const totalOffset = stepOffset.clone().multiplyScalar(copyCount);
        duplicateState.stepOffset.copy(stepOffset);
        duplicateState.copyCount = copyCount;

        duplicateState.objectPositions.forEach((position, id) => {
          const object = meshesRef.current.get(id);
          if (!object) return;
          object.position.copy(position).add(totalOffset);
          object.updateMatrixWorld(true);
        });
        activeObj.position.copy(duplicateState.activeStartPosition).add(totalOffset);
        activeObj.updateMatrixWorld(true);

        const previewBounds = new THREE.Box3();
        duplicateState.sourceIds.forEach((id) => {
          const object = meshesRef.current.get(id);
          if (object) previewBounds.expandByObject(object);
        });
        if (!previewBounds.isEmpty()) outlineBoundsRef.current.copy(previewBounds);
        return;
      }

      if (activeObj.userData.isMultiSelection) {
        const transformState = multiTransformStateRef.current;
        if (!transformState) return;

        activeObj.updateMatrixWorld(true);
        const deltaMatrix = activeObj.matrixWorld
          .clone()
          .multiply(transformState.pivotStart.clone().invert());
        const transforms: Record<string, ObjectTransformSnapshot> = {};

        transformState.objectMatrices.forEach((originalMatrix, id) => {
          const position = new THREE.Vector3();
          const quaternion = new THREE.Quaternion();
          const scale = new THREE.Vector3();
          deltaMatrix.clone().multiply(originalMatrix).decompose(position, quaternion, scale);
          const gtaPosition = threePositionToGta(position);
          const gtaRotation = threeEulerToGtaRotation(
            new THREE.Euler().setFromQuaternion(quaternion, 'YXZ')
          );

          transforms[id] = {
            position: {
              x: Number(gtaPosition.x.toFixed(4)),
              y: Number(gtaPosition.y.toFixed(4)),
              z: Number(gtaPosition.z.toFixed(4))
            },
            rotation: {
              x: Number(gtaRotation.x.toFixed(2)),
              y: Number(gtaRotation.y.toFixed(2)),
              z: Number(gtaRotation.z.toFixed(2))
            },
            scale: {
              x: Number(scale.x.toFixed(3)),
              y: Number(scale.z.toFixed(3)),
              z: Number(scale.y.toFixed(3))
            }
          };
        });

        updateObjectsTransformsRef.current(transforms);
        return;
      }

      if (!activeObj.userData.id) return;
      const uuid = activeObj.userData.id as string;

      const editorState = useEditorStore.getState();
      if (
        editorState.snapToObject &&
        editorState.gizmoMode === 'translate' &&
        transformControls.dragging &&
        hasSnapPointer
      ) {
        const isMovingSubtree = (candidate: THREE.Object3D): boolean => {
          let current: THREE.Object3D | null = candidate;
          while (current) {
            if (current === activeObj) return true;
            current = current.parent;
          }
          return false;
        };

        const snapTargets = Array.from(meshesRef.current.values()).filter(
          (candidate) => candidate.visible && !isMovingSubtree(candidate)
        );
        const worldGroup = worldStreamer.getWorldGroup();
        if (worldGroup.visible && !isMovingSubtree(worldGroup)) snapTargets.push(worldGroup);

        snapRaycaster.setFromCamera(snapPointer, camera);
        const surfaceHit = snapRaycaster.intersectObjects(snapTargets, true)[0];
        if (surfaceHit) {
          activeObj.updateWorldMatrix(true, true);
          snapBounds.setFromObject(activeObj);
          if (!snapBounds.isEmpty()) {
            const pivotToBottom = activeObj.position.y - snapBounds.min.y;
            activeObj.position.set(
              surfaceHit.point.x,
              surfaceHit.point.y + pivotToBottom,
              surfaceHit.point.z
            );
            activeObj.updateWorldMatrix(true, true);
          }
        }
      }

      if (activeObj.userData.isGroup) {
        const gtaPosition = threePositionToGta(activeObj.position);
        const posX = Number(gtaPosition.x.toFixed(4));
        const posY = Number(gtaPosition.y.toFixed(4));
        const posZ = Number(gtaPosition.z.toFixed(4));

        const gtaRotation = threeEulerToGtaRotation(activeObj.rotation);
        const rx = Number(gtaRotation.x.toFixed(2));
        const ry = Number(gtaRotation.y.toFixed(2));
        const rz = Number(gtaRotation.z.toFixed(2));

        useProjectStore
          .getState()
          .updateGroupTransform(uuid, { x: posX, y: posY, z: posZ }, { x: rx, y: ry, z: rz }, true);
        return;
      }

      const gtaPosition = threePositionToGta(activeObj.position);
      const posX = Number(gtaPosition.x.toFixed(4));
      const posY = Number(gtaPosition.y.toFixed(4));
      const posZ = Number(gtaPosition.z.toFixed(4));

      const gtaRotation = threeEulerToGtaRotation(activeObj.rotation);
      const rx = Number(gtaRotation.x.toFixed(2));
      const ry = Number(gtaRotation.y.toFixed(2));
      const rz = Number(gtaRotation.z.toFixed(2));

      const scaleX = Number(activeObj.scale.x.toFixed(3));
      const scaleY = Number(activeObj.scale.z.toFixed(3));
      const scaleZ = Number(activeObj.scale.y.toFixed(3));

      updateObjectTransformRef.current(
        uuid,
        { x: posX, y: posY, z: posZ },
        { x: rx, y: ry, z: rz },
        { x: scaleX, y: scaleY, z: scaleZ },
        true
      );
    });

    const gridHelper = new THREE.GridHelper(60, 60, 0x007acc, 0x333344);
    gridHelper.position.y = 0;
    scene.add(gridHelper);
    gridHelperRef.current = gridHelper;

    scene.add(worldStreamer.getWorldGroup());

    const axesHelper = new THREE.AxesHelper(3);
    scene.add(axesHelper);

    const ambientLight = new THREE.AmbientLight(0xffffff, initialShadowsEnabled ? 0.75 : 1.25);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const dirLight = new THREE.DirectionalLight(0xffffff, initialShadowsEnabled ? 1.0 : 0);
    dirLight.position.set(20, 40, 25);
    dirLight.castShadow = initialShadowsEnabled;
    scene.add(dirLight);
    directionalLightRef.current = dirLight;

    const boxHelper = new THREE.Box3Helper(outlineBoundsRef.current, 0x00e5ff);
    boxHelper.visible = false;
    scene.add(boxHelper);
    outlineBoxRef.current = boxHelper;

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    let isMiddleDragging = false;
    let lastMiddleX = 0;
    let lastMiddleY = 0;

    const onPointerUp = (event: MouseEvent) => {
      if (event.button === 1 || isMiddleDragging) {
        isMiddleDragging = false;
        if (event instanceof PointerEvent) {
          try {
            renderer.domElement.releasePointerCapture(event.pointerId);
          } catch {
            // ignore
          }
        }
      }
    };

    const onPointerDown = (event: MouseEvent) => {
      renderer.domElement.focus({ preventScroll: true });
      setObjectContextMenu(null);

      if (event.button === 1) {
        event.preventDefault();
        isMiddleDragging = true;
        lastMiddleX = event.clientX;
        lastMiddleY = event.clientY;
        if (event instanceof PointerEvent) {
          try {
            renderer.domElement.setPointerCapture(event.pointerId);
          } catch {
            // ignore
          }
        }
        return;
      }

      if (transformControls.dragging || transformControls.axis !== null) return;
      if (event.button !== 0) return;

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);

      const editorState = useEditorStore.getState();
      const isMaterialEyedropper = editorState.materialEyedropperActive;
      const sampledMaterial = editorState.materialEyedropperSample;
      const selectableObjects: THREE.Object3D[] = [];
      meshesRef.current.forEach((obj3d) => {
        if (obj3d.visible) {
          selectableObjects.push(obj3d);
        }
      });
      const worldGroup = worldStreamer.getWorldGroup();
      if (isMaterialEyedropper && !sampledMaterial && worldGroup.visible) {
        selectableObjects.push(worldGroup);
      }

      const intersects = raycaster.intersectObjects(selectableObjects, true);

      if (intersects.length > 0) {
        const hit = intersects[0];
        let topObj: THREE.Object3D | null = hit.object;
        while (topObj && !topObj.userData.id && !topObj.userData.worldInstance && topObj.parent) {
          topObj = topObj.parent;
        }

        const uuid = topObj?.userData.id as string | undefined;
        const worldInstance = topObj?.userData.worldInstance as IplInstanceData | undefined;
        const slotIndex =
          hit.face && hit.face.materialIndex !== undefined ? hit.face.materialIndex : 0;

        if (isMaterialEyedropper) {
          const projectState = useProjectStore.getState();
          const editableObject = uuid
            ? projectState.project.objects.find((object) => object.uuid === uuid)
            : undefined;

          if (!sampledMaterial) {
            if (!(hit.object instanceof THREE.Mesh)) {
              useConsoleStore.getState().addLog('No copyable material under cursor', 'warn');
              return;
            }

            const resolvedMaterial = resolveViewportMaterial(
              hit.object,
              slotIndex,
              editableObject,
              worldInstance?.id ?? editableObject?.modelId ?? 0
            );
            if (!resolvedMaterial) {
              useConsoleStore.getState().addLog('No copyable material under cursor', 'warn');
              return;
            }

            const sourceName =
              editableObject?.name ?? worldInstance?.modelName ?? 'Viewport object';
            const sourceId = editableObject?.uuid ?? `world:${worldInstance?.id ?? 'unknown'}`;
            editorState.setMaterialEyedropperSample({
              sourceObjectId: sourceId,
              sourceObjectName: sourceName,
              sourceSlot: slotIndex,
              override: resolvedMaterial
            });
            if (editableObject) setSelectedObjectRef.current(editableObject.uuid);
            setSelectedMaterialSlotRef.current(slotIndex);
            useConsoleStore
              .getState()
              .addLog(
                `Picked material from ${sourceName} (Slot ${slotIndex}). Click a target slot to apply it.`,
                'success'
              );
            return;
          }

          if (!editableObject) {
            useConsoleStore
              .getState()
              .addLog('Material can only be applied to an editable project object', 'warn');
            return;
          }

          const targetOverride = copyMaterialOverrideToSlot(sampledMaterial.override, slotIndex);
          projectState.applyMaterialOverride(editableObject.uuid, slotIndex, targetOverride);
          setSelectedObjectRef.current(editableObject.uuid);
          setSelectedMaterialSlotRef.current(slotIndex);
          editorState.finishMaterialEyedropper();
          useConsoleStore
            .getState()
            .addLog(
              `Applied material from ${sampledMaterial.sourceObjectName} (Slot ${sampledMaterial.sourceSlot}) to ${editableObject.name} (Slot ${slotIndex})`,
              'success'
            );
          return;
        }

        if (uuid) {
          toggleSelectObjectRef.current(uuid, event.ctrlKey || event.metaKey);

          setSelectedMaterialSlotRef.current(slotIndex);
        }
      } else {
        if (isMaterialEyedropper) {
          useConsoleStore.getState().addLog('No material under cursor', 'warn');
          return;
        }
        setSelectedObjectRef.current(null);
        setSelectedMaterialSlotRef.current(null);
      }
    };

    const onContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      if (transformControls.dragging || transformControls.axis !== null) return;

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);

      const contextTargets = Array.from(meshesRef.current.values()).filter(
        (object) => object.visible
      );
      const worldGroup = worldStreamer.getWorldGroup();
      if (worldGroup.visible) contextTargets.push(worldGroup);

      const hit = raycaster.intersectObjects(contextTargets, true)[0];
      let topObject: THREE.Object3D | null = hit?.object ?? null;
      while (
        topObject &&
        !topObject.userData.id &&
        !topObject.userData.worldInstance &&
        topObject.parent
      ) {
        topObject = topObject.parent;
      }

      const menuWidth = 224;
      const x = Math.max(8, Math.min(event.clientX - rect.left, rect.width - menuWidth - 8));
      const y = Math.max(8, Math.min(event.clientY - rect.top, rect.height - 120));

      if (topObject?.userData.id) {
        const uuid = topObject.userData.id as string;
        const currentSelection = useProjectStore.getState().selectedObjectIds;
        const contextUuids = currentSelection.includes(uuid) ? currentSelection : [uuid];
        if (!currentSelection.includes(uuid)) {
          setSelectedObjectRef.current(uuid);
        }
        setObjectContextMenu({ kind: 'object', uuid, uuids: contextUuids, x, y });
        return;
      }

      const worldInstance = topObject?.userData.worldInstance as IplInstanceData | undefined;
      if (worldInstance) {
        setSelectedObjectRef.current(null);
        setObjectContextMenu({ kind: 'world', instance: worldInstance, x, y });
        return;
      }

      if (!topObject) {
        setObjectContextMenu(null);
      }
    };

    const onPointerMove = (event: MouseEvent) => {
      if (isMiddleDragging) {
        event.preventDefault();
        const deltaX = event.clientX - lastMiddleX;
        const deltaY = event.clientY - lastMiddleY;
        lastMiddleX = event.clientX;
        lastMiddleY = event.clientY;

        const look = orbitControls.target.clone().sub(camera.position);
        if (look.lengthSq() > 0.0001) {
          const yawRotation = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            -deltaX * 0.004
          );
          look.applyQuaternion(yawRotation);

          const right = new THREE.Vector3().crossVectors(look, camera.up).normalize();
          if (right.lengthSq() > 0.001) {
            const pitchRotation = new THREE.Quaternion().setFromAxisAngle(right, -deltaY * 0.004);
            const nextLook = look.clone().applyQuaternion(pitchRotation);

            const angleWithUp = nextLook.angleTo(new THREE.Vector3(0, 1, 0));
            if (angleWithUp > 0.05 && angleWithUp < Math.PI - 0.05) {
              look.copy(nextLook);
            }
          }

          orbitControls.target.copy(camera.position).add(look);
          orbitControls.update();
        }
        return;
      }

      const editorState = useEditorStore.getState();
      const isMaterialEyedropper = editorState.materialEyedropperActive;
      if (!editorState.debugMaterialSlots && !isMaterialEyedropper) {
        setHoverTooltip(null);
        return;
      }

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);

      const selectableObjects: THREE.Object3D[] = Array.from(meshesRef.current.values()).filter(
        (o) => o.visible
      );
      const worldGroup = worldStreamer.getWorldGroup();
      if (isMaterialEyedropper && !editorState.materialEyedropperSample && worldGroup.visible) {
        selectableObjects.push(worldGroup);
      }
      const intersects = raycaster.intersectObjects(selectableObjects, true);

      const hit = intersects[0];
      if (hit?.face && hit.face.materialIndex !== undefined) {
        const slot = hit.face.materialIndex;
        let text = `Slot ${slot}`;

        if (isMaterialEyedropper) {
          let topObject: THREE.Object3D | null = hit.object;
          while (
            topObject &&
            !topObject.userData.id &&
            !topObject.userData.worldInstance &&
            topObject.parent
          ) {
            topObject = topObject.parent;
          }
          const uuid = topObject?.userData.id as string | undefined;
          const worldInstance = topObject?.userData.worldInstance as IplInstanceData | undefined;
          const editableObject = uuid
            ? useProjectStore.getState().project.objects.find((object) => object.uuid === uuid)
            : undefined;
          const objectName = editableObject?.name ?? worldInstance?.modelName ?? 'Viewport object';
          text = editorState.materialEyedropperSample
            ? `Apply material to ${objectName} · Slot ${slot}`
            : `Pick material from ${objectName} · Slot ${slot}`;
        }

        setHoverTooltip({
          x: event.clientX - rect.left + 15,
          y: event.clientY - rect.top + 15,
          text
        });
      } else {
        setHoverTooltip(null);
      }
    };

    const onDragOver = (event: DragEvent) => {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);

      const selectableObjects: THREE.Object3D[] = Array.from(meshesRef.current.values()).filter(
        (o) => o.visible
      );
      const intersects = raycaster.intersectObjects(selectableObjects, true);

      if (intersects.length > 0) {
        const hit = intersects[0];
        let topObj: THREE.Object3D | null = hit.object;
        while (topObj && !topObj.userData.id && topObj.parent) {
          topObj = topObj.parent;
        }

        if (topObj && topObj.userData.id) {
          const uuid = topObj.userData.id as string;
          const targetObj = useProjectStore.getState().project.objects.find((o) => o.uuid === uuid);
          const slot =
            hit.face && hit.face.materialIndex !== undefined ? hit.face.materialIndex : 0;

          if (targetObj) {
            setHoverTooltip({
              x: event.clientX - rect.left + 15,
              y: event.clientY - rect.top + 15,
              text: `Apply to ${targetObj.name} (Slot ${slot})`
            });
            return;
          }
        }
      }
      setHoverTooltip(null);
    };

    const onDragLeave = () => {
      setHoverTooltip(null);
    };

    const onDrop = (event: DragEvent) => {
      event.preventDefault();
      setHoverTooltip(null);

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);

      const selectableObjects: THREE.Object3D[] = Array.from(meshesRef.current.values()).filter(
        (o) => o.visible
      );
      const intersects = raycaster.intersectObjects(selectableObjects, true);

      if (intersects.length > 0) {
        const hit = intersects[0];
        let topObj: THREE.Object3D | null = hit.object;
        while (topObj && !topObj.userData.id && topObj.parent) {
          topObj = topObj.parent;
        }

        if (topObj && topObj.userData.id) {
          const uuid = topObj.userData.id as string;
          const slotIndex =
            hit.face && hit.face.materialIndex !== undefined ? hit.face.materialIndex : 0;

          try {
            const rawData = event.dataTransfer?.getData('application/json');
            if (!rawData) return;
            const data = JSON.parse(rawData);

            setSelectedObjectRef.current(uuid);
            setSelectedMaterialSlotRef.current(slotIndex);

            const targetObj = useProjectStore
              .getState()
              .project.objects.find((o) => o.uuid === uuid);
            if (!targetObj) return;

            if (data.type === 'gta_texture' && data.txdName && data.textureName) {
              const override = {
                slot: slotIndex,
                sourceModelId: data.sourceModelId ?? targetObj.modelId,
                txdName: data.txdName,
                textureName: data.textureName,
                color: 0xffffffff
              };
              useProjectStore.getState().applyMaterialOverride(uuid, slotIndex, override);
              useConsoleStore
                .getState()
                .addLog(
                  `Applied texture "${data.textureName}" (${data.txdName}.txd) to ${targetObj.name} (Slot ${slotIndex})`,
                  'info'
                );
            } else if (data.type === 'material_slot' && data.override) {
              const override = {
                ...data.override,
                slot: slotIndex
              };
              useProjectStore.getState().applyMaterialOverride(uuid, slotIndex, override);
              useConsoleStore
                .getState()
                .addLog(
                  `Copied material override to ${targetObj.name} (Slot ${slotIndex})`,
                  'info'
                );
            }
          } catch (err) {
            console.error('Failed to handle drop on Viewport3D:', err);
          }
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    renderer.domElement.addEventListener('dragover', onDragOver);
    renderer.domElement.addEventListener('dragleave', onDragLeave);
    renderer.domElement.addEventListener('drop', onDrop);

    const resizeObserver = new ResizeObserver(() => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    });
    resizeObserver.observe(container);

    let animationFrameId: number;
    const animationClock = new THREE.Clock();
    const viewDirection = new THREE.Vector3();
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const deltaSeconds = Math.min(animationClock.getDelta(), 0.05);
      if (pressedCameraKeys.size > 0) {
        viewDirection.copy(orbitControls.target).sub(camera.position);
        const isBoosted = pressedCameraKeys.has('ShiftLeft') || pressedCameraKeys.has('ShiftRight');
        const isPrecise = pressedCameraKeys.has('AltLeft') || pressedCameraKeys.has('AltRight');
        const speed = isBoosted ? 160 : isPrecise ? 8 : 40;
        const translation = calculateCameraTranslation(
          viewDirection,
          pressedCameraKeys,
          speed * deltaSeconds
        );
        if (translation.lengthSq() > 0) {
          camera.position.add(translation);
          orbitControls.target.add(translation);
        }
      }
      orbitControls.update();
      // Move grid to follow the selected object
      if (gridHelperRef.current) {
        const selId = useProjectStore.getState().selectedObjectId;
        const selMesh = selId ? meshesRef.current.get(selId) : null;
        if (selMesh) {
          const box = new THREE.Box3().setFromObject(selMesh);
          const center = box.getCenter(new THREE.Vector3());
          const lerpSpeed = Math.min(1, deltaSeconds * 12);
          gridHelperRef.current.position.x +=
            (center.x - gridHelperRef.current.position.x) * lerpSpeed;
          gridHelperRef.current.position.y +=
            (box.min.y - gridHelperRef.current.position.y) * lerpSpeed;
          gridHelperRef.current.position.z +=
            (center.z - gridHelperRef.current.position.z) * lerpSpeed;
        } else {
          const lerpSpeed = Math.min(1, deltaSeconds * 8);
          gridHelperRef.current.position.x += (0 - gridHelperRef.current.position.x) * lerpSpeed;
          gridHelperRef.current.position.y += (0 - gridHelperRef.current.position.y) * lerpSpeed;
          gridHelperRef.current.position.z += (0 - gridHelperRef.current.position.z) * lerpSpeed;
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', updateSnapPointer, true);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('dragover', onDragOver);
      renderer.domElement.removeEventListener('dragleave', onDragLeave);
      renderer.domElement.removeEventListener('drop', onDrop);
      window.removeEventListener('keydown', handleCameraKeyDown);
      window.removeEventListener('keyup', handleCameraKeyUp);
      window.removeEventListener('blur', clearPressedCameraKeys);
      renderer.domElement.removeEventListener('blur', clearPressedCameraKeys);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      boxHelper.geometry.dispose();
      if (Array.isArray(boxHelper.material)) {
        boxHelper.material.forEach((material) => material.dispose());
      } else {
        boxHelper.material.dispose();
      }

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });

      viewportCameraController.detach(camera);
      transformControls.dispose();
      orbitControls.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      ambientLightRef.current = null;
      directionalLightRef.current = null;
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const renderer = rendererRef.current;
    const ambientLight = ambientLightRef.current;
    const directionalLight = directionalLightRef.current;
    if (!renderer || !ambientLight || !directionalLight) return;

    renderer.shadowMap.enabled = viewportShadowsEnabled;
    renderer.shadowMap.needsUpdate = true;
    ambientLight.intensity = viewportShadowsEnabled ? 0.75 : 1.25;
    directionalLight.intensity = viewportShadowsEnabled ? 1.0 : 0;
    directionalLight.castShadow = viewportShadowsEnabled;
    meshesRef.current.forEach((object) => setObjectShadowsEnabled(object, viewportShadowsEnabled));
    worldStreamer.setShadowsEnabled(viewportShadowsEnabled);
  }, [viewportShadowsEnabled]);

  // Update TransformControls mode & space
  useEffect(() => {
    if (transformControlsRef.current) {
      transformControlsRef.current.setMode(gizmoMode === 'duplicate' ? 'translate' : gizmoMode);
      transformControlsRef.current.setSpace(gizmoSpace);
    }
  }, [gizmoMode, gizmoSpace]);

  // Synchronize Three.js scene objects with Zustand store
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const currentMeshMap = meshesRef.current;
    const currentObjectUuids = new Set(project.objects.map((o) => o.uuid));

    for (const [uuid, mesh] of currentMeshMap.entries()) {
      if (!currentObjectUuids.has(uuid)) {
        if (transformControlsRef.current?.object === mesh) transformControlsRef.current.detach();
        scene.remove(mesh);
        disposeRenderedObject(mesh);
        currentMeshMap.delete(uuid);
      }
    }

    project.objects.forEach((obj: MapObjectData) => {
      let object3D = currentMeshMap.get(obj.uuid);
      const isSelected = selectedObjectIds.includes(obj.uuid);
      const prim = obj.primitiveType || 'cube';
      const renderKey = getObjectRenderKey(obj, debugMaterialSlots);

      if (object3D && object3D.userData.renderKey !== renderKey) {
        if (transformControlsRef.current?.object === object3D) {
          transformControlsRef.current.detach();
        }
        scene.remove(object3D);
        disposeRenderedObject(object3D);
        currentMeshMap.delete(obj.uuid);
        object3D = undefined;
      }

      if (!object3D) {
        if (prim === 'gta_model' || (obj.modelId && obj.modelId !== 1337)) {
          const cachedAsset = DffAssetCache.get(obj.modelId);
          if (cachedAsset) {
            object3D = createDffObject(
              cachedAsset,
              debugMaterialSlots,
              obj,
              viewportShadowsEnabled
            );
          } else {
            object3D = createPlaceholderMesh(prim);

            const loadingTaskKey = `${obj.uuid}-${renderKey}`;
            if (!loadingTasksRef.current.has(loadingTaskKey)) {
              loadingTasksRef.current.add(loadingTaskKey);
              setIsLoadingModel(true);
              const startTime = performance.now();

              loadDffAsset(obj.modelId)
                .then((asset) => {
                  loadingTasksRef.current.delete(loadingTaskKey);
                  setIsLoadingModel(loadingTasksRef.current.size > 0);
                  const loadTimeMs = Number((performance.now() - startTime).toFixed(1));

                  const liveObjectData = useProjectStore
                    .getState()
                    .project.objects.find((candidate) => candidate.uuid === obj.uuid);
                  if (
                    !liveObjectData ||
                    getObjectRenderKey(
                      liveObjectData,
                      useEditorStore.getState().debugMaterialSlots
                    ) !== renderKey
                  ) {
                    return;
                  }

                  if (!asset || asset.clumpData.geometries.length === 0) {
                    addLog('DFF model ID ' + obj.modelId + ' is unavailable', 'warn');
                    return;
                  }

                  const clump = asset.clumpData;
                  const firstGeometry = clump.geometries[0];
                  setModelDiagnostic(obj.modelId, {
                    modelId: obj.modelId,
                    modelName: obj.name,
                    vertexCount: clump.totalVertices,
                    triangleCount: clump.totalTriangles,
                    materialCount: clump.totalMaterials,
                    boundingBox: {
                      x: Number(
                        (firstGeometry.boundingBox.max.x - firstGeometry.boundingBox.min.x).toFixed(
                          2
                        )
                      ),
                      y: Number(
                        (firstGeometry.boundingBox.max.y - firstGeometry.boundingBox.min.y).toFixed(
                          2
                        )
                      ),
                      z: Number(
                        (firstGeometry.boundingBox.max.z - firstGeometry.boundingBox.min.z).toFixed(
                          2
                        )
                      )
                    },
                    loadTimeMs
                  });

                  const liveObject = currentMeshMap.get(obj.uuid);
                  if (
                    liveObject &&
                    liveObject.userData.renderKey === renderKey &&
                    sceneRef.current
                  ) {
                    if (transformControlsRef.current?.object === liveObject) {
                      transformControlsRef.current.detach();
                    }
                    sceneRef.current.remove(liveObject);
                    disposeRenderedObject(liveObject);
                    const shadowsEnabled =
                      useSettingsStore.getState().settings.viewportShadowsEnabled ?? true;
                    const dffObject = createDffObject(
                      asset,
                      debugMaterialSlots,
                      liveObjectData,
                      shadowsEnabled
                    );
                    dffObject.userData = {
                      ...dffObject.userData,
                      id: obj.uuid,
                      renderKey
                    };
                    dffObject.position.copy(liveObject.position);
                    dffObject.rotation.copy(liveObject.rotation);
                    dffObject.scale.copy(liveObject.scale);
                    applyObjectMaterials(dffObject, liveObjectData);
                    applyViewportDisplayMode(
                      dffObject,
                      useEditorStore.getState().viewportDisplayMode
                    );
                    applySelectionGlow(
                      dffObject,
                      useProjectStore.getState().selectedObjectIds.includes(obj.uuid)
                    );
                    sceneRef.current.add(dffObject);
                    currentMeshMap.set(obj.uuid, dffObject);

                    if (
                      useProjectStore.getState().selectedObjectIds.length === 1 &&
                      useProjectStore.getState().selectedObjectIds[0] === obj.uuid &&
                      transformControlsRef.current
                    ) {
                      transformControlsRef.current.attach(dffObject);
                    }
                  }

                  addLog(
                    'Loaded DFF model ID ' +
                      obj.modelId +
                      ' (' +
                      clump.totalTriangles +
                      ' tris, ' +
                      asset.textures.length +
                      ' textures, ' +
                      loadTimeMs +
                      'ms)',
                    'success'
                  );
                })
                .catch((error) => {
                  loadingTasksRef.current.delete(loadingTaskKey);
                  setIsLoadingModel(loadingTasksRef.current.size > 0);
                  const liveObjectData = useProjectStore
                    .getState()
                    .project.objects.find((candidate) => candidate.uuid === obj.uuid);
                  if (
                    !liveObjectData ||
                    getObjectRenderKey(
                      liveObjectData,
                      useEditorStore.getState().debugMaterialSlots
                    ) !== renderKey
                  ) {
                    return;
                  }
                  const message = error instanceof Error ? error.message : String(error);
                  addLog('Failed to load DFF model ID ' + obj.modelId + ': ' + message, 'error');
                });
            }
          }
        } else {
          object3D = createPlaceholderMesh(prim);
        }

        object3D.userData = { ...object3D.userData, id: obj.uuid, renderKey };
        scene.add(object3D);
        currentMeshMap.set(obj.uuid, object3D);
      }

      if (!debugMaterialSlots) applyObjectMaterials(object3D, obj);
      applyViewportDisplayMode(object3D, viewportDisplayMode);
      applySelectionGlow(object3D, isSelected);

      object3D.visible = obj.visible;
      object3D.position.copy(gtaPositionToThree(obj.position));
      object3D.rotation.copy(gtaRotationToThreeEuler(obj.rotation));

      const sc = obj.scale || { x: 1, y: 1, z: 1 };
      object3D.scale.set(sc.x, sc.z, sc.y);

      if (isSelected && selectedObjectIds.length === 1 && obj.visible && !obj.locked) {
        if (transformControlsRef.current && transformControlsRef.current.object !== object3D) {
          transformControlsRef.current.attach(object3D);
        }
        if (outlineBoxRef.current) {
          outlineBoundsRef.current.setFromObject(object3D);
          outlineBoxRef.current.visible = true;
        }
      }
    });

    if (selectedObjectIds.length > 1) {
      const selectedBounds = new THREE.Box3();
      const liveObjects = new Map(project.objects.map((object) => [object.uuid, object]));
      selectedObjectIds.forEach((id) => {
        const object = liveObjects.get(id);
        const mesh = currentMeshMap.get(id);
        if (object?.visible && mesh?.visible) selectedBounds.expandByObject(mesh);
      });

      if (!selectedBounds.isEmpty()) {
        outlineBoundsRef.current.copy(selectedBounds);
        if (outlineBoxRef.current) outlineBoxRef.current.visible = true;
      }

      const movableSelection = selectedObjectIds.some((id) => {
        const object = liveObjects.get(id);
        return object?.visible && !object.locked && currentMeshMap.has(id);
      });
      const selectionPivot = selectionPivotRef.current;
      if (selectionPivot && movableSelection && !transformControlsRef.current?.dragging) {
        selectionPivot.position.copy(selectedBounds.getCenter(new THREE.Vector3()));
        selectionPivot.rotation.set(0, 0, 0, 'YXZ');
        selectionPivot.scale.set(1, 1, 1);
        selectionPivot.visible = true;
        selectionPivot.updateMatrixWorld(true);
        if (transformControlsRef.current?.object !== selectionPivot) {
          transformControlsRef.current?.attach(selectionPivot);
        }
      }
    } else if (selectionPivotRef.current) {
      selectionPivotRef.current.visible = false;
    }

    const groupNodes = groupNodesRef.current;
    const currentGroupUuids = new Set((project.groups || []).map((g) => g.uuid));

    for (const [uuid, grpNode] of groupNodes.entries()) {
      if (!currentGroupUuids.has(uuid)) {
        if (transformControlsRef.current?.object === grpNode) {
          transformControlsRef.current.detach();
        }
        scene.remove(grpNode);
        groupNodes.delete(uuid);
      }
    }

    (project.groups || []).forEach((grp) => {
      let grpNode = groupNodes.get(grp.uuid);
      if (!grpNode) {
        grpNode = new THREE.Group();
        grpNode.userData = { id: grp.uuid, isGroup: true };
        scene.add(grpNode);
        groupNodes.set(grp.uuid, grpNode);
      }
      grpNode.position.copy(gtaPositionToThree(grp.position));
      grpNode.rotation.copy(gtaRotationToThreeEuler(grp.rotation));
      grpNode.visible = grp.visible;

      if (selectedGroupId === grp.uuid && grp.visible && !grp.locked) {
        if (transformControlsRef.current && transformControlsRef.current.object !== grpNode) {
          transformControlsRef.current.attach(grpNode);
        }
        if (outlineBoxRef.current) {
          outlineBoundsRef.current.setFromObject(grpNode);
          outlineBoxRef.current.visible = true;
        }
      }
    });

    if (selectedObjectIds.length === 0 && !selectedGroupId && transformControlsRef.current) {
      transformControlsRef.current.detach();
      if (outlineBoxRef.current) {
        outlineBoxRef.current.visible = false;
      }
    }
  }, [
    project.objects,
    project.groups,
    selectedObjectId,
    selectedObjectIds,
    selectedGroupId,
    debugMaterialSlots,
    viewportDisplayMode,
    viewportShadowsEnabled,
    createPlaceholderMesh,
    setSelectedObject,
    addLog,
    setModelDiagnostic
  ]);

  // Camera Focus Trigger ('F' hotkey)
  useEffect(() => {
    if (focusTriggerCount === 0) return;
    const selectedIds = useProjectStore.getState().selectedObjectIds;
    if (selectedIds.length === 0) return;
    const camera = cameraRef.current;
    const orbitControls = orbitControlsRef.current;

    if (camera && orbitControls) {
      const box = new THREE.Box3();
      selectedIds.forEach((id) => {
        const mesh = meshesRef.current.get(id);
        if (mesh?.visible) box.expandByObject(mesh);
      });
      if (box.isEmpty()) return;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());

      const maxDim = Math.max(size.x, size.y, size.z, 2);
      const fov = camera.fov * (Math.PI / 180);
      const cameraDistance = Math.abs(maxDim / Math.sin(fov / 2)) * 1.2;

      orbitControls.target.copy(center);
      camera.position.set(
        center.x + cameraDistance * 0.7,
        center.y + cameraDistance * 0.7,
        center.z + cameraDistance * 0.7
      );
      camera.lookAt(center);
      orbitControls.update();
    }
  }, [focusTriggerCount]);

  useEffect(() => {
    let cancelled = false;
    if (!gtaFolderInfo?.isValid || !showWorldBackground) {
      worldStreamer.clear();
      setWorldMetrics(null);
      setWorldInstancesVersion((version) => version + 1);
      return;
    }

    const loadWorldInstances = async () => {
      if (!window.sanMapApi) return;
      try {
        const response = await window.sanMapApi.invoke('gta:getWorldInstances');
        if (cancelled) return;
        const streamableTotal = worldStreamer.setWorldInstances(
          response.instances,
          showWorldMapLods
        );
        setWorldMetrics(worldStreamer.getMetrics());
        setWorldInstancesVersion((version) => version + 1);
        addLog(
          'Prepared ' +
            streamableTotal +
            ' GTA world objects (' +
            (showWorldMapLods ? 'LODs included' : 'LODs skipped') +
            ')',
          'success'
        );
      } catch (error) {
        if (cancelled) return;
        worldStreamer.clear();
        setWorldMetrics(null);
        setWorldInstancesVersion((version) => version + 1);
        const message = error instanceof Error ? error.message : String(error);
        addLog('Failed to load GTA world map: ' + message, 'error');
      }
    };

    void loadWorldInstances();
    return () => {
      cancelled = true;
    };
  }, [
    gtaFolderInfo?.path,
    gtaFolderInfo?.isValid,
    showWorldBackground,
    showWorldMapLods,
    addLog,
    setWorldMetrics
  ]);

  useEffect(() => {
    worldStreamer.setRemovedBuildings(project.removedBuildings);
    setWorldInstancesVersion((version) => version + 1);
  }, [project.removedBuildings]);

  useEffect(() => {
    worldStreamer.getWorldGroup().visible = showWorldBackground;
    if (!showWorldBackground) return;

    const camera = cameraRef.current;
    const orbitControls = orbitControlsRef.current;
    if (!camera || !orbitControls) return;

    let updateTimer: number | undefined;
    let disposed = false;

    const updateWorld = async () => {
      const loadFn = (modelId: number) => loadDffAsset(modelId);
      const metrics = limitWorldMapRendering
        ? await worldStreamer.updateStreaming(
            camera.position,
            worldStreamRadius,
            loadFn,
            worldMapMaxActiveObjects
          )
        : worldStreamer.renderFullWorld(loadFn);
      if (!disposed) {
        setWorldMetrics(metrics);
      }
    };

    const scheduleUpdate = () => {
      window.clearTimeout(updateTimer);
      updateTimer = window.setTimeout(() => {
        void updateWorld();
      }, 120);
    };

    if (limitWorldMapRendering) {
      orbitControls.addEventListener('change', scheduleUpdate);
    }
    void updateWorld();
    const metricsTimer = window.setInterval(() => {
      if (!disposed) setWorldMetrics(worldStreamer.getMetrics());
    }, 500);

    return () => {
      disposed = true;
      window.clearTimeout(updateTimer);
      window.clearInterval(metricsTimer);
      orbitControls.removeEventListener('change', scheduleUpdate);
    };
  }, [
    showWorldBackground,
    limitWorldMapRendering,
    worldStreamRadius,
    worldMapMaxActiveObjects,
    worldInstancesVersion,
    setWorldMetrics
  ]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dataStr = e.dataTransfer.getData('application/json');
    if (!dataStr) return;

    try {
      const parsed = JSON.parse(dataStr);
      if (parsed.type === 'gta_model' && parsed.modelId) {
        const renderer = rendererRef.current;
        const camera = cameraRef.current;
        const orbitControls = orbitControlsRef.current;
        if (!renderer || !camera || !orbitControls) return;

        const rect = renderer.domElement.getBoundingClientRect();
        const pointer = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(pointer, camera);

        const dropTargets = Array.from(meshesRef.current.values()).filter(
          (object) => object.visible
        );
        const worldGroup = worldStreamer.getWorldGroup();
        if (worldGroup.visible) dropTargets.push(worldGroup);

        const surfaceHit = raycaster.intersectObjects(dropTargets, true)[0];
        const dropPoint = new THREE.Vector3();
        if (surfaceHit) {
          dropPoint.copy(surfaceHit.point);
        } else if (
          !raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0)), dropPoint)
        ) {
          raycaster.ray.at(
            Math.max(camera.position.distanceTo(orbitControls.target), 1),
            dropPoint
          );
        }

        const gtaPosition = threePositionToGta(dropPoint);
        const position = {
          x: Number(gtaPosition.x.toFixed(4)),
          y: Number(gtaPosition.y.toFixed(4)),
          z: Number(gtaPosition.z.toFixed(4))
        };
        addObject('gta_model', parsed.modelId, position);
        addLog(
          `Dropped model ID ${parsed.modelId} at ${position.x}, ${position.y}, ${position.z}`,
          'info'
        );
      }
    } catch (err) {
      console.error('Failed to parse drag drop data:', err);
    }
  };

  const contextObject =
    objectContextMenu?.kind === 'object'
      ? project.objects.find((object) => object.uuid === objectContextMenu.uuid)
      : undefined;
  const contextObjects =
    objectContextMenu?.kind === 'object'
      ? project.objects.filter((object) => objectContextMenu.uuids.includes(object.uuid))
      : undefined;
  const contextWorldInstance =
    objectContextMenu?.kind === 'world' ? objectContextMenu.instance : undefined;

  return {
    containerRef,
    contextMenuRef,
    isLoadingModel,
    hoverTooltip,
    objectContextMenu,
    contextObject,
    contextObjects,
    contextWorldInstance,
    gizmoMode,
    gizmoSpace,
    snapToObject,
    viewportDisplayMode,
    debugMaterialSlots,
    showWorldBackground,
    limitWorldMapRendering,
    worldMetrics,
    setGizmoMode,
    setGizmoSpace,
    toggleSnapToObject,
    setViewportDisplayMode,
    toggleDebugMaterialSlots,
    toggleWorldBackground,
    triggerFocus,
    duplicateObject,
    toggleObjectVisibility,
    toggleObjectLock,
    removeObject,
    addRemovedBuilding,
    closeContextMenu: () => setObjectContextMenu(null),
    handleDrop
  };
}
