# Workflow: Modifying Pawn Lexer, Parser, or Exporter

Follow this step-by-step procedure whenever an AI agent adds new Pawn functions, attributes, or export options to SanMap Studio.

---

## Step 1: Update Lexer / Parser AST Types

- If adding tokens: edit `packages/samp-map/src/lexer.ts`.
- If updating object or material structure: update `packages/shared/src/types/project.ts`.

---

## Step 2: Implement Parser Logic

Open `packages/samp-map/src/parser.ts` and update statement parsing (e.g., handling `CreateObject`, `CreateDynamicObject`, `RemoveBuildingForPlayer`).

> [!IMPORTANT]
> Always store coordinates and rotations in **native GTA Z-up coordinates**. Do not convert to Three.js coordinates inside `samp-map`.

---

## Step 3: Implement Exporter Logic

Open `packages/samp-map/src/index.ts` and update `exportToPawn`.

---

## Step 4: Run Pawn Engine Tests

Run the targeted Pawn tests:

```powershell
npm run agent:verify-pawn
npx vitest run packages/samp-map/src/tests/
```
