import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { applyViewportDisplayMode } from './viewport-display-mode';

describe('applyViewportDisplayMode', () => {
  it('shows polygon wireframes and restores the original material mode', () => {
    const solidMaterial = new THREE.MeshStandardMaterial({ wireframe: false });
    const originalWireframeMaterial = new THREE.MeshBasicMaterial({ wireframe: true });
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), solidMaterial));
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), originalWireframeMaterial));

    applyViewportDisplayMode(root, 'wireframe');
    expect(solidMaterial.wireframe).toBe(true);
    expect(originalWireframeMaterial.wireframe).toBe(true);

    applyViewportDisplayMode(root, 'shaded');
    expect(solidMaterial.wireframe).toBe(false);
    expect(originalWireframeMaterial.wireframe).toBe(true);
  });

  it('applies the active mode to materials added later', () => {
    const material = new THREE.MeshStandardMaterial();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);

    applyViewportDisplayMode(mesh, 'wireframe');

    expect(material.wireframe).toBe(true);
  });
});
