import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import { GtaIndexProgress, IPCChannelMap } from '@sanmap/shared';

const sanMapApi = {
  invoke: <K extends keyof IPCChannelMap>(
    channel: K,
    payload?: IPCChannelMap[K]['request']
  ): Promise<IPCChannelMap[K]['response']> => {
    return ipcRenderer.invoke(channel, payload);
  },
  onIndexProgress: (callback: (progress: GtaIndexProgress) => void): (() => void) => {
    const listener = (_event: IpcRendererEvent, progress: GtaIndexProgress) => {
      callback(progress);
    };

    ipcRenderer.on('gta:indexProgress', listener);
    return () => {
      ipcRenderer.removeListener('gta:indexProgress', listener);
    };
  }
};

contextBridge.exposeInMainWorld('sanMapApi', sanMapApi);

export type SanMapAPI = typeof sanMapApi;
