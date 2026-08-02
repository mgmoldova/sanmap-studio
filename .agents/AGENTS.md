# SanMap Studio — Agent Context

Read this before exploring the repository. Keep it current when architecture or invariants change.

## What this project is

Electron + React + TypeScript + Three.js desktop editor for GTA San Andreas / SA-MP maps. It reads GTA DFF/TXD/IMG/IDE/IPL assets, streams the GTA world, edits objects/materials, and imports/exports Pawn.

Do not inspect `node_modules/`, `out/`, or `dist/` unless debugging generated output. They are dependencies/build artifacts.

## Fast map of the codebase

- `src/main/index.ts` — Electron main process, file dialogs, project/settings IPC, GTA catalog and asset IPC.
- `src/preload/index.ts` + `src/preload/index.d.ts` — safe renderer bridge (`window.sanMapApi`).
- `src/renderer/src/App.tsx` — workspace layout and global app shortcuts.
- `src/renderer/src/components/Viewport3D.tsx` — Three.js scene, selection, gizmo, camera hotkeys, focus, world streaming.
- `src/renderer/src/components/SceneHierarchy.tsx` — left object list and selected-row autoscroll.
- `src/renderer/src/components/Inspector.tsx` — selected-object properties/materials; scrolls to top on selection change.
- `src/renderer/src/components/GtaAssetBrowser.tsx` / `TextureBrowser.tsx` — model/texture search and previews.
- `src/renderer/src/components/CommandConsole.tsx` + `utils/console-commands.ts` — developer/user console.
- `src/renderer/src/store/useProjectStore.ts` — project data, selection, mutations, undo/redo integration.
- `src/renderer/src/store/useEditorStore.ts` — viewport/editor-only state and `focusTriggerCount`.
- `src/renderer/src/store/useSettingsStore.ts` — GTA directory/index state and progress listener.
- `src/renderer/src/utils/gta-transform.ts` — authoritative GTA ↔ Three coordinate/rotation conversion.
- `src/renderer/src/utils/dff-converter.ts` — DFF geometry/material/texture → Three.js.
- `src/renderer/src/utils/world-streamer.ts` — nearby IPL instance streaming.
- `src/renderer/src/utils/viewport-camera-controller.ts` — console camera teleport/look/reset/view presets.
- `packages/shared/src/` — shared domain types, IPC contracts, project migrations/utilities.
- `packages/gta-assets/src/` — IMG/DFF/TXD/IDE/IPL parsers and catalog manager.
- `packages/samp-map/src/` — Pawn lexer/parser/exporter.
- `scripts/agent/` — agent CLI validation scripts (`check-invariants.test.ts`, `audit-ipc.test.ts`, `verify-pawn.test.ts`).
- `.gemini/skills/` & `.agents/skills/` — project AI agent skills (`gta-coordinate-transformer`, `pawn-code-engine`, `ipc-audit-and-schema`, `gta-asset-and-world-streamer`).
- `.agents/workflows/` — step-by-step agent procedural guides (`add-ipc-channel.md`, `modify-pawn-parser.md`, `modify-viewport-transforms.md`, `verify-agent-changes.md`).
- `docs/agent-architecture.md` — LLM-optimized deep architecture map.
- `docs/architecture.md` — background design; code is authoritative if docs disagree.

## Critical coordinate invariant (do not re-derive)

Project/Pawn/IPL data stays in native GTA coordinates: right-handed, Z-up. Three.js is Y-up.

The only correct boundary transform is a proper -90° X rotation:

```text
GTA position (X, Y, Z) -> Three (X, Z, -Y)
Three position (X, Y, Z) -> GTA (X, -Z, Y)
```

Never use `(X, Z, Y)`: it has determinant `-1` and mirrors the entire map/models.

Use helpers in `utils/gta-transform.ts`:

- `gtaPositionToThree`
- `threePositionToGta`
- `gtaRotationToThreeEuler`
- `threeEulerToGtaRotation`
- `gtaQuaternionToThree`

SA-MP's RenderWare row-vector rotation matrix is equivalent to `Rz(RZ) * Rx(RX) * Ry(RY)` for column vectors. After the GTA-to-Three basis change, GTA degrees `(RX, RY, RZ)` map to Three Euler `(RX, RZ, -RY)` with order `YXZ`. IPL quaternion vector part maps `(x, y, z, w) -> (x, z, -y, w)`. Three scale is `(SX, SZ, SY)`; scale has no sign flip.

The same transform must remain synchronized in all of these places:

- DFF vertices and normals: `dff-converter.ts`
- editable object position/rotation and gizmo inverse: `Viewport3D.tsx`
- IPL position/quaternion and camera-to-grid query: `world-streamer.ts`
- console camera coordinates: `viewport-camera-controller.ts`

Regression coverage is in `src/renderer/src/utils/gta-transform.test.ts`, including determinant `+1`, compound Euler rotations, quaternion conversion, and round trips.

## Selection and camera behavior

- A click selects only. It must never move the camera.
- Ctrl-click in the viewport or Scene hierarchy toggles objects in the current multi-selection.
- A multi-selection uses one centroid gizmo; transforms preserve relative object placement.
- Ctrl+D duplicates the full object selection in place and selects the new copies.
- Selected objects use a subtle cyan emissive glow in addition to the shared bounds outline.
- Ctrl/Meta shortcuts must never register their letter key as WASD camera movement.
- Right-clicking an object already in a multi-selection preserves the selection and opens a multi-object context menu.
- Right-clicking outside the current selection switches to that single object before opening its context menu.
- Camera focus is only triggered by `F` (or explicit console `focus`). Do not restore double-click camera focus.
- The focus effect in `Viewport3D.tsx` depends only on `focusTriggerCount` and reads the current selected ID from `useProjectStore.getState()`. Adding `selectedObjectId` to its dependencies causes every later selection to auto-focus after `F` has once been pressed.
- Selecting in the viewport/console autoscrolls the matching Scene row. If a filter hides it, `SceneHierarchy` clears the filter first.
- Inspector scrolls to its top when selection changes.

Camera hotkeys:

- `WASD` / arrows — move; `Q/E` — vertical.
- `Shift` — fast; `Alt` — precise.
- `F` — focus selected; `Home` — reset.
- Numpad `1/3/7/0` — front/right/top/isometric.
- `1/2/3` — translate/rotate/Transform gizmo; Transform drags a selected axis to duplicate the selection at exact selection-size intervals; `L` — local/world.
- Movement keys work after clicking/focusing the viewport and are ignored while typing in inputs.

## GTA asset/indexing flow

1. Renderer selects/validates GTA folder via typed IPC.
2. `src/main/index.ts` uses `packages/gta-assets/src/catalog-manager.ts` to index DAT/IDE/IPL and IMG archives, including SA-MP archives when present.
3. Progress is sent as `gta:indexProgress`; `useSettingsStore` owns the listener/state.
4. Models/textures are searched through IPC contracts in `packages/shared/src/types/ipc.ts`.
5. `gta:loadDffModel` parses DFF and resolves TXD textures; renderer caches assets in `DffAssetCache`.
6. `world-streamer.ts` queries native GTA XY spatial grids using a camera position converted back from Three coordinates.

Important GTA IPC names: `gta:selectFolder`, `gta:validateFolder`, `gta:indexCatalog`, `gta:searchModels`, `gta:getModel`, `gta:loadDffModel`, `gta:getWorldInstances`, `gta:searchTextures`, `gta:loadTexturePreview`.

When changing IPC, update all three: `packages/shared/src/types/ipc.ts`, `src/main/index.ts`, and preload typings/bridge.

World Map is opt-in and loads its IPL catalog lazily when enabled. Once enabled, it targets the complete detailed non-LOD instance set by default; the persisted `showWorldMapLods` setting may include marked LOD instances for inspection. Both modes rely on Three.js frustum culling; optional weak-PC settings can restore camera-radius streaming with a configurable radius and active-object budget (both 3000 initially). Binary `*_streamN.ipl` lodIndex values target the INST array of the matching base text IPL (for example `countn2_stream1.ipl` → `countN2.IPL`), not the stream array; explicit GTA model names containing `lod` are also excluded. Catalog cache version 5 forces old incorrect LOD flags to rebuild.

DFF world placement preserves RenderWare Frame List parent matrices and Atomic frame/geometry bindings. Frame transforms are conjugated through the same GTA-to-Three basis used for vertices and IPL transforms.

Right-clicking an editable viewport object opens normal editor actions, including Delete. Right-clicking a streamed GTA World mesh opens a separate `Remove GTA building` action; it creates a persistent `removedBuildings` entry, hides matching standard IPL instances in preview, and exports `RemoveBuildingForPlayer`. Never use that path for project-added objects.

Normal DFF materials render `FrontSide` like GTA so reversed one-sided walls are visible as placement errors. Material-slot debug view intentionally remains `DoubleSide`.

## Pawn import/export

- Parser/exporter: `packages/samp-map/src/lexer.ts` and `parser.ts`.
- Store imported positions/rotations unchanged in GTA/Pawn space. Conversion happens only at the renderer boundary.
- `RemoveBuildingForPlayer` records are separate from `MapObjectData`; their model ID, native GTA position, and radius round-trip through project files and Pawn import/export.
- Native and dynamic object calls, material overrides, and material text have tests under `packages/samp-map/src/tests/`.

## State and history

- Persistent map state belongs in `useProjectStore`; viewport-only toggles belong in `useEditorStore`.
- Object edits should use store actions so dirty state and undo/redo remain correct.
- Gizmo drag batches transforms via `beginTransformBatch` / `endTransformBatch`; do not generate one history item per mouse event.
- Shared serialized types and migrations belong in `packages/shared`, not renderer components.

## Verification commands

Run proportionally; before handoff of cross-cutting renderer/asset changes run all four:

```powershell
npm run agent:check
npm test
npm run lint
npm run typecheck
npm run build
```

Known-good baseline on 2026-08-02: 34 test files / 139 tests, lint, typecheck, and production build pass.

Useful targeted tests:

```powershell
npx vitest run src/renderer/src/utils/gta-transform.test.ts
npx vitest run src/renderer/src/utils/camera-navigation.test.ts
npx vitest run packages/samp-map/src/tests/pawn-importer.test.ts
```

## Working conventions / traps

- Use `rg` / `rg --files`; do not start by reading whole large components.
- Preserve user changes; this workspace may not be a Git repository (`git status` can fail).
- Existing project files can have Windows ACLs that make direct `apply_patch` fail. If so, create a narrow patch in a writable temp/visualization path, verify with `git apply --check`, then apply with `git apply`; do not rewrite whole files.
- Keep GTA asset parsing in the main process/packages; renderer receives serializable data through typed IPC.
- Dispose replaced Three geometries/materials/textures and cancel listeners/animation frames in React effect cleanup.
- Avoid allocating or reparsing assets per frame; use caches, Three.js frustum culling, and the opt-in world-streaming budget on weaker PCs.
- Textures currently use `SRGBColorSpace`, repeat wrapping, mipmaps, and `flipY = true`; change only with a visual regression check.
- Ariane reference allowed by the user for snippets/behavior: https://github.com/Dryxio/ariane . Adapt concepts; do not copy incompatible architecture blindly.

## Current implemented features worth preserving

- GTA directory validation and indexed model/texture/world catalog with visible progress.
- Texture Browser indexes real names and metadata from unique TXD dictionaries; never restore model-based placeholder names or preview fallback-to-first-texture behavior.
- DFF geometry + TXD texture rendering and thumbnails.
- The viewport material eyedropper is a two-click flow: sample a material slot, then apply it to an editable object's clicked slot through the project store/undo history.
- Converted DFF materials keep a serializable `baseMaterialOverride` in `material.userData`, allowing the eyedropper to sample untouched/default and streamed GTA World textures.
- Eyedropper/Pawn material overrides store TXD library names without `.txd`; color changes resolve and export the slot's original DFF model/TXD/texture. Unresolved legacy empty overrides warn and only then fall back to model `-1` with `"none", "none"`.
- GTA world/IPL streaming around the camera.
- Viewport `Shaded`/`Wireframe` is editor-only state; `applyViewportDisplayMode` preserves each material's base wireframe flag, and `WorldStreamer` applies the active mode to current and newly streamed meshes.
- Pawn import/export with material overrides/text.
- Command console (`help` lists camera/scene/project commands).
- Click selection, F-only camera focus, selected-row/Inspector autoscroll.
- Camera navigation/presets and correct non-mirrored GTA coordinate transforms.
