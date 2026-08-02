---
name: ipc-audit-and-schema
description: Skill for maintaining typed IPC contracts between Electron main process, preload bridge, and React renderer in SanMap Studio.
---

# IPC Audit & Schema Skill

## Contract Architecture

IPC communications are strongly typed via `IPCChannelMap` in `packages/shared/src/types/ipc.ts`.

When adding or modifying any IPC channel, you MUST synchronize three files:
1. `packages/shared/src/types/ipc.ts` — Add channel payload types to `IPCChannelMap`.
2. `src/main/index.ts` — Register `ipcMain.handle('channelName', async (_, payload) => ...)` handler.
3. `src/preload/index.ts` + `index.d.ts` — Expose via `window.sanMapApi.invoke(...)`.

## Verification Command

Run the IPC auditor script to verify all channels are registered and bridged:

```powershell
npm run agent:audit-ipc
```
