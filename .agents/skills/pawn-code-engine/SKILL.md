---
name: pawn-code-engine
description: Skill for working with Pawn map lexer, parser, exporter, CreateObject, CreateDynamicObject, SetObjectMaterial, and RemoveBuildingForPlayer handling in SanMap Studio.
---

# Pawn Code Engine Skill

## Overview

The Pawn Engine under `packages/samp-map` handles reading, parsing, formatting, and exporting SA-MP and open.mp Pawn code.

Key entrypoints:
- `packages/samp-map/src/lexer.ts` — Tokenizer for Pawn code.
- `packages/samp-map/src/parser.ts` — Parser converting AST/tokens to `MapObjectData` and `RemovedBuildingData`.
- `packages/samp-map/src/index.ts` — `exportToPawn` function and export options.

## Invariant Rules for Pawn

1. **Native Coordinates**: Positions and rotations in `MapObjectData` and `RemovedBuildingData` are **always stored in native GTA coordinates** (Z-up).
2. **RemoveBuildingForPlayer**: Handled separately from normal map objects. Model ID, GTA position, and radius round-trip through project files and Pawn import/export.
3. **Materials**: `SetObjectMaterial` / `SetDynamicObjectMaterial` and `SetObjectMaterialText` / `SetDynamicObjectMaterialText` overrides belong in `object.materials`.

## Verification Command

To verify Pawn parser integrity:

```powershell
npm run agent:verify-pawn
```
