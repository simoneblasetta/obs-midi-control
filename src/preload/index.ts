import { contextBridge, ipcRenderer } from 'electron';
const api = {
  midi: { dispatch: (message: any) => ipcRenderer.send('midi:message', message) },
  obs: { getCredentials: () => ipcRenderer.invoke('obs:credentials:get'), saveCredentials: (url: string, password: string) => ipcRenderer.invoke('obs:credentials:save', url, password), connect: (url: string, password: string) => ipcRenderer.invoke('obs:connect', url, password), disconnect: () => ipcRenderer.invoke('obs:disconnect'), snapshot: () => ipcRenderer.invoke('obs:snapshot'), sceneItems: (sceneUuid: string) => ipcRenderer.invoke('obs:sceneItems', sceneUuid), onStatus: (cb: (s: any) => void) => ipcRenderer.on('obs:status', (_e, s) => cb(s)) },
  mapping: { get: () => ipcRenderer.invoke('mapping:get'), set: (p: any) => ipcRenderer.invoke('mapping:set', p), upsert: (deviceId: string, m: any) => ipcRenderer.invoke('mapping:upsert', deviceId, m), remove: (deviceId: string, id: string) => ipcRenderer.invoke('mapping:remove', deviceId, id), onProfile: (cb: (p: any) => void) => ipcRenderer.on('mapping:profile', (_e, p) => cb(p)) },
  settings: { get: () => ipcRenderer.invoke('app:settings:get'), setLanguage: (language: 'it' | 'en') => ipcRenderer.invoke('app:language:set', language) },
  profiles: { list: () => ipcRenderer.invoke('profile:list'), load: (name?: string) => ipcRenderer.invoke('profile:load', name), save: (p: any) => ipcRenderer.invoke('profile:save', p), rename: (oldFileName: string, newName: string) => ipcRenderer.invoke('profile:rename', oldFileName, newName), delete: (fileName: string) => ipcRenderer.invoke('profile:delete', fileName), import: () => ipcRenderer.invoke('profile:import'), export: (fileName: string) => ipcRenderer.invoke('profile:export', fileName) },
  onError: (cb: (e: string) => void) => ipcRenderer.on('app:error', (_e, error) => cb(error))
};
contextBridge.exposeInMainWorld('control', api);
