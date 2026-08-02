import { create } from 'zustand';
import { defaultSettings, GTAFolderInfo, GtaIndexProgress, ProjectSettings } from '@sanmap/shared';
import { useConsoleStore } from './useConsoleStore';

interface SettingsState {
  settings: ProjectSettings;
  gtaFolderInfo: GTAFolderInfo | null;
  isLoading: boolean;
  indexProgress: GtaIndexProgress | null;
  isIndexing: boolean;
  initializeIndexProgressListener: () => () => void;
  loadSettings: () => Promise<void>;
  updateSettings: (partial: Partial<ProjectSettings>) => Promise<void>;
  selectGtaFolder: () => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: { ...defaultSettings },
  gtaFolderInfo: null,
  isLoading: false,
  indexProgress: null,
  isIndexing: false,

  initializeIndexProgressListener: () => {
    if (!window.sanMapApi?.onIndexProgress) {
      return () => {};
    }

    let clearTimer: number | undefined;
    const unsubscribe = window.sanMapApi.onIndexProgress((progress) => {
      window.clearTimeout(clearTimer);

      const isTerminal = progress.phase === 'complete' || progress.phase === 'error';
      set({
        indexProgress: progress,
        isIndexing: !isTerminal
      });

      if (isTerminal) {
        clearTimer = window.setTimeout(
          () => set({ indexProgress: null }),
          progress.phase === 'error' ? 5000 : 1800
        );
      }
    });

    return () => {
      window.clearTimeout(clearTimer);
      unsubscribe();
    };
  },

  loadSettings: async () => {
    set({ isLoading: true });
    try {
      if (window.sanMapApi) {
        const fetched = await window.sanMapApi.invoke('settings:get');
        set({ settings: fetched });
        if (fetched.gtaPath) {
          const info = await window.sanMapApi.invoke('gta:validateFolder', {
            folderPath: fetched.gtaPath
          });
          if (info.isValid) {
            const index = await window.sanMapApi.invoke('gta:indexCatalog', {
              gtaPath: fetched.gtaPath
            });
            useConsoleStore
              .getState()
              .addLog(
                'GTA assets ready: ' +
                  index.totalModels +
                  ' models, ' +
                  index.totalIplInstances +
                  ' world objects',
                'success'
              );
          }
          set({ gtaFolderInfo: info });
        }
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
    } finally {
      set({ isLoading: false });
    }
  },

  updateSettings: async (partial) => {
    const previousSettings = get().settings;
    set({ settings: { ...previousSettings, ...partial } });

    try {
      if (window.sanMapApi) {
        const res = await window.sanMapApi.invoke('settings:save', partial);
        if (res.success) {
          set({ settings: res.settings });
          useConsoleStore.getState().addLog('Settings saved successfully', 'success');
        } else {
          set({ settings: previousSettings });
          useConsoleStore.getState().addLog('Failed to save settings', 'error');
        }
      }
    } catch (err) {
      set({ settings: previousSettings });
      console.error('Failed to update settings:', err);
      useConsoleStore.getState().addLog('Failed to save settings', 'error');
    }
  },

  selectGtaFolder: async () => {
    try {
      if (window.sanMapApi) {
        const info = await window.sanMapApi.invoke('gta:selectFolder');
        if (info) {
          set({ gtaFolderInfo: info });
          await get().updateSettings({ gtaPath: info.path });
          if (info.isValid) {
            useConsoleStore.getState().addLog(`GTA SA folder selected: ${info.path}`, 'success');
          } else {
            useConsoleStore
              .getState()
              .addLog(`Folder selected but missing files: ${info.missingFiles.join(', ')}`, 'warn');
          }
        }
      }
    } catch (err) {
      console.error('Failed to select GTA folder:', err);
      useConsoleStore.getState().addLog('Error selecting GTA folder', 'error');
    }
  }
}));
