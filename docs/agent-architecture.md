# Agent-Native Architecture & Context Map — SanMap Studio

This document provides a comprehensive structural guide for AI agents interacting with or expanding **SanMap Studio**.

---

## High-Level System Architecture

SanMap Studio is an Electron + React + TypeScript + Three.js desktop application structured as a workspace:

```text
┌─────────────────────────────────────────────────────────────┐
│                    Electron Main Process                    │
│   src/main/index.ts (IPC Handlers, Asset Catalog Manager)   │
└──────────────┬──────────────────────────────▲───────────────┘
               │ Typed IPC                    │ Typed IPC
               ▼                              │
┌─────────────────────────────────────────────┴───────────────┐
│                    Preload Bridge & IPC                     │
│               src/preload/index.ts (sanMapApi)              │
└──────────────┬──────────────────────────────▲───────────────┘
               │ Exposed API                  │ Renderer Calls
               ▼                              │
┌─────────────────────────────────────────────┴───────────────┐
│                       React Renderer                        │
│   Viewport3D, SceneHierarchy, Inspector, Asset Browsers     │
│             State: Zustand (Project, Editor, Settings)      │
└─────────────────────────────────────────────────────────────┘
```

---

## Sub-Packages Map

- `packages/shared/`: Shared domain types (`Vector3Data`, `MapProject`, `MapObjectData`, `RemovedBuildingData`), IPC Channel contract definitions (`IPCChannelMap`), and project migrations.
- `packages/gta-assets/`: Parsers for RenderWare DFF models, TXD texture dictionaries, IMG archives, IDE definitions, and IPL map instances.
- `packages/samp-map/`: Lexer, AST parser, and Pawn code exporter supporting `CreateObject`, `CreateDynamicObject`, `SetObjectMaterial`, and `RemoveBuildingForPlayer`.

---

## State Management Architecture

SanMap Studio uses Zustand stores in `src/renderer/src/store/`:
1. `useProjectStore`: Owns persistent map objects, selection, material overrides, removed buildings, and undo/redo history.
2. `useEditorStore`: Controls viewport-only visual toggles (grid, gizmo mode, camera speed, active viewport tab, `focusTriggerCount`).
3. `useSettingsStore`: Controls GTA directory path, catalog indexing status, streaming radius, and streaming object budget.

---

## Agent Verification Protocol

Every agent working on this codebase must follow these commands:

```powershell
npm run agent:check          # Master agent validation suite
npm run agent:check-invariants # GTA coordinate math check
npm run agent:audit-ipc        # Electron IPC schema audit
npm run agent:verify-pawn      # Pawn parser/exporter test
npm test                      # Full vitest suite
npm run lint                  # ESLint check
npm run typecheck             # TypeScript check
npm run build                 # Production build check
```
