# Workflow: Adding a New IPC Channel

Follow this step-by-step procedure whenever an AI agent adds or modifies an Electron IPC communication channel in SanMap Studio.

---

## Step 1: Update Shared IPC Schema

Open `packages/shared/src/types/ipc.ts` and add the channel definition to `IPCChannelMap`:

```ts
export interface IPCChannelMap {
  // ...
  'myFeature:action': {
    request: { param: string };
    response: { success: boolean; result: string };
  };
}
```

---

## Step 2: Implement Main Process Handler

Open `src/main/index.ts` and register the `ipcMain.handle` callback:

```ts
ipcMain.handle('myFeature:action', async (_event, payload) => {
  // Execute logic
  return { success: true, result: 'done' };
});
```

---

## Step 3: Verify Preload Bridge & Types

Verify `src/preload/index.ts` and `src/preload/index.d.ts`. Since `sanMapApi` uses generic `<K extends keyof IPCChannelMap>`, it will automatically typecheck your new channel!

---

## Step 4: Run Agent IPC Audit

Run the automated IPC contract verification script:

```powershell
npm run agent:audit-ipc
```

Confirm that all tests pass without errors.
