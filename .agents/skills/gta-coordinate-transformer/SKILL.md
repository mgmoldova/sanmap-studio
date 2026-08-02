---
name: gta-coordinate-transformer
description: Authoritative GTA Z-up <-> Three.js Y-up coordinate conversion, SA-MP / Three YXZ Euler order, quaternion translation, and basis matrix invariants for SanMap Studio.
---

# GTA Coordinate Transformer Skill

## Critical Coordinate Invariant

Project/Pawn/IPL data stays in native GTA coordinates: **right-handed, Z-up**. Three.js is **Y-up**.

The **only** correct boundary transform is a proper **-90° X rotation**:

```text
GTA position (X, Y, Z)  -> Three position (X, Z, -Y)
Three position (X, Y, Z) -> GTA position (X, -Z, Y)
```

> [!CAUTION]
> **Never use `(X, Z, Y)`**. It has a matrix determinant of `-1` and mirrors the entire 3D world and model geometries!

## Authoritative Code Helpers

Always use helpers from `src/renderer/src/utils/gta-transform.ts`:

- `gtaPositionToThree(pos: Vector3Data): THREE.Vector3`
- `threePositionToGta(pos: THREE.Vector3): Vector3Data`
- `gtaRotationToThreeEuler(rot: Vector3Data): THREE.Euler`
- `threeEulerToGtaRotation(euler: THREE.Euler): Vector3Data`
- `gtaQuaternionToThree(quat: {x, y, z, w}): THREE.Quaternion`

## Euler & Quaternion Mapping Rules

1. **Euler rotation mapping**: GTA degrees `(RX, RY, RZ)` -> Three Euler `(RX, RZ, -RY)` with order `'YXZ'`. This matches SA-MP's RenderWare matrix; do not use `ZYX` for compound rotations.
2. **Quaternion mapping**: IPL quaternion vector part `(x, y, z, w)` -> Three Quaternion `(x, z, -y, w)`.
3. **Scale mapping**: Three scale `(SX, SZ, SY)` (no sign flip required).

## Verification Command

Before handing off code changes to viewport, streamer, camera controller, or DFF converter:

```powershell
npm run agent:check-invariants
```
