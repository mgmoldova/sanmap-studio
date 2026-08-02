# Workflow: Modifying Viewport 3D Transforms & Camera Controls

Follow this procedure when modifying Three.js scene transforms, object selection, camera hotkeys, or world streamer integration.

---

## Step 1: Check Coordinate Invariants

Remember: Three.js uses Y-up; GTA uses Z-up.

Use `src/renderer/src/utils/gta-transform.ts`:
- `(X, Y, Z)` GTA -> `(X, Z, -Y)` Three
- `(RX, RY, RZ)` GTA -> Three Euler `(RX, RZ, -RY)` YXZ

---

## Step 2: Respect Selection and Focus Invariants

- A click selects only. **It must never move the camera.**
- Camera focus is triggered ONLY by `F` key or explicit console command.
- Focus depends on `focusTriggerCount` in `useEditorStore`. **Do NOT add `selectedObjectId` to focus effect dependencies.**

---

## Step 3: Run Invariant Verification

```powershell
npm run agent:check-invariants
npx vitest run src/renderer/src/utils/gta-transform.test.ts
npx vitest run src/renderer/src/utils/camera-navigation.test.ts
```
