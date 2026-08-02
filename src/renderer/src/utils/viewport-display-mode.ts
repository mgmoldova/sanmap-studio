import * as THREE from 'three';
import { ViewportDisplayMode } from '../store/useEditorStore';

const BASE_WIREFRAME_KEY = 'viewportDisplayModeBaseWireframe';

type WireframeMaterial = THREE.Material & {
  wireframe: boolean;
};

const supportsWireframe = (material: THREE.Material): material is WireframeMaterial =>
  'wireframe' in material && typeof material.wireframe === 'boolean';

export const applyViewportDisplayMode = (
  object: THREE.Object3D,
  mode: ViewportDisplayMode
): void => {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;

    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      if (!supportsWireframe(material)) return;

      const storedBase = material.userData[BASE_WIREFRAME_KEY] as boolean | undefined;
      if (mode === 'wireframe') {
        if (storedBase === undefined) {
          material.userData[BASE_WIREFRAME_KEY] = material.wireframe;
        }
        if (!material.wireframe) {
          material.wireframe = true;
          material.needsUpdate = true;
        }
      } else if (storedBase !== undefined) {
        if (material.wireframe !== storedBase) {
          material.wireframe = storedBase;
          material.needsUpdate = true;
        }
        delete material.userData[BASE_WIREFRAME_KEY];
      }
    });
  });
};
