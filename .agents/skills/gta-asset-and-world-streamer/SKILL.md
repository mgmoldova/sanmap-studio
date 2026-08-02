---
name: gta-asset-and-world-streamer
description: Skill for working with DFF/TXD/IMG/IDE/IPL asset parsing, spatial catalog indexing, and frustum/streaming performance in SanMap Studio.
---

# GTA Asset & World Streamer Skill

## Overview

GTA game asset parsing and spatial world streaming are split across:
- `packages/gta-assets/src/` — IMG archive reader, DFF geometry parser, TXD texture parser, and IDE/IPL spatial catalog manager.
- `src/renderer/src/utils/world-streamer.ts` — Camera-based spatial grid queries and IPL instance streaming.
- `src/renderer/src/utils/dff-converter.ts` — Converts DFFClumpData and TXD textures into Three.js Mesh / Group objects.

## Key Rules

1. **Keep Asset Parsing in Main Process**: Parsing large DFF/TXD buffers must occur in main process / worker packages. The renderer receives serializable JSON data over IPC.
2. **Conjugate Frame Transforms**: RenderWare Frame List hierarchy matrices must be conjugated through the GTA-to-Three basis matrix `(X, Z, -Y)`.
3. **Frustum & Budget Culling**: World Map uses Three.js frustum culling. Weak PCs use optional camera-radius streaming with streaming budget.

## Verification Command

Run full test suite to check asset parsers:

```powershell
npx vitest run packages/gta-assets/
```
