import { app, BrowserWindow, dialog, ipcMain, session, Menu } from 'electron';
import path from 'node:path';
import { ObsManager } from './obs/ObsManager';
import { MappingEngine } from './mapping/MappingEngine';
import { ProfileManager } from './profiles/ProfileManager';
import { AppSettings } from './AppSettings';

let win: BrowserWindow;
const obs = new ObsManager();
const mapping = new MappingEngine(obs);
const profiles = new ProfileManager();
const settings = new AppSettings();

function createWindow() {
  const iconPath = app.isPackaged
    ? path.join(process.resourcesPath, 'obs_midi_control_logo.ico')
    : path.join(app.getAppPath(), 'build', 'obs_midi_control_logo.ico');
  const window = new BrowserWindow({
    icon: iconPath,
    width: 1180,
    height: 800,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: '#0b1020',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win = window;

  // Rilascia il riferimento alla finestra quando viene distrutta.
  window.on('closed', () => {
    // La finestra è stata chiusa.
    // Il controllo isDestroyed() protegge gli invii successivi.
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    window.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    window.loadFile(
      path.join(__dirname, '../../dist/renderer/index.html')
    );
  }
}
const send = (channel: string, payload: unknown) => {
  const currentWindow = win;

  if (!currentWindow || currentWindow.isDestroyed()) {
    return;
  }

  const contents = currentWindow.webContents;

  if (contents.isDestroyed()) {
    return;
  }

  contents.send(channel, payload);
};
obs.on('status', (s) => send('obs:status', s));
obs.on('sceneChanged', (s) => send('obs:sceneChanged', s));
obs.on('inputMuteChanged', (s) => send('obs:inputMuteChanged', s));
obs.on('inputVolumeChanged', (s) => send('obs:inputVolumeChanged', s));
mapping.on('profile', (p) => send('mapping:profile', p));
mapping.on('error', (e) => send('app:error', String(e)));

ipcMain.on('midi:message', (_event, message) => { void mapping.handle(message); });
ipcMain.handle('obs:connect', async (_e, url: string, password: string) => obs.connect(url, password));
ipcMain.handle('obs:disconnect', () => obs.disconnect());
ipcMain.handle('obs:credentials:get', () => settings.getObsCredentials());
ipcMain.handle('obs:credentials:save', (_e, url: string, password: string) => settings.saveObsCredentials(url, password));
ipcMain.handle('app:settings:get', () => settings.getPublicSettings());
ipcMain.handle('app:language:set', (_e, language: 'it' | 'en') => settings.saveLanguage(language));
ipcMain.handle('obs:snapshot', () => obs.getSnapshot());
ipcMain.handle('obs:sceneItems', (_e, sceneUuid: string) => obs.getSceneItems(sceneUuid));
ipcMain.handle('mapping:get', () => mapping.getProfile());
ipcMain.handle('mapping:set', (_e, profile) => mapping.setProfile(profile));
ipcMain.handle('mapping:upsert', (_e, deviceId, item) => mapping.upsert(deviceId, item));
ipcMain.handle('mapping:remove', (_e, deviceId, id) => mapping.remove(deviceId, id));
ipcMain.handle('profile:list', () => profiles.list());
ipcMain.handle('profile:load', async (_e, name: string) => { const p = await profiles.load(name); mapping.setProfile(p); await settings.saveLastProfile(name); return p; });
ipcMain.handle('profile:save', async (_e, p) => { const saved = await profiles.save(p); await settings.saveLastProfile(saved.fileName); return saved; });
ipcMain.handle('profile:rename', async (_e, oldFileName: string, newName: string) => { const renamed = await profiles.rename(oldFileName, newName); await settings.renameLastProfile(oldFileName, renamed.fileName); return renamed; });
ipcMain.handle('profile:delete', async (_e, fileName: string) => { const result = await profiles.delete(fileName); await settings.clearLastProfile(fileName); return result; });
ipcMain.handle('profile:import', async () => {
  const language = (await settings.getPublicSettings()).language;
  const result = await dialog.showOpenDialog(win, {
    title: language === 'en' ? 'Import an OBS MIDI Control profile' : 'Importa un profilo OBS MIDI Control',
    properties: ['openFile'],
    filters: [{ name: language === 'en' ? 'OBS MIDI Control profiles' : 'Profili OBS MIDI Control', extensions: ['json'] }, { name: language === 'en' ? 'All files' : 'Tutti i file', extensions: ['*'] }]
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };
  return { canceled: false, profile: await profiles.importFromPath(result.filePaths[0]) };
});
ipcMain.handle('profile:export', async (_e, fileName: string) => {
  const language = (await settings.getPublicSettings()).language;
  const profile = await profiles.read(fileName);
  const suggestedName = `${profile.name.replace(/[\\/:*?"<>|]/g, '-').trim() || 'profile'}.json`;
  const result = await dialog.showSaveDialog(win, {
    title: language === 'en' ? 'Export OBS MIDI Control profile' : 'Esporta profilo OBS MIDI Control',
    defaultPath: path.join(app.getPath('documents'), suggestedName),
    buttonLabel: language === 'en' ? 'Export profile' : 'Esporta profilo',
    filters: [{ name: language === 'en' ? 'OBS MIDI Control profiles' : 'Profili OBS MIDI Control', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  const { writeFile } = await import('node:fs/promises');
  await writeFile(result.filePath, JSON.stringify(profile, null, 2), 'utf8');
  return { canceled: false, filePath: result.filePath, name: profile.name };
});
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'midi' || permission === 'midiSysex');
  });
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return permission === 'midi' || permission === 'midiSysex';
  });
  const startupSettings = await settings.getPublicSettings();
  const savedProfiles = await profiles.list();
  const lastProfileExists = !!startupSettings.lastProfileFile && savedProfiles.some(entry => entry.fileName === startupSettings.lastProfileFile);
  if (startupSettings.lastProfileFile && !lastProfileExists) await settings.clearLastProfile(startupSettings.lastProfileFile);
  const startupProfile = lastProfileExists ? await profiles.load(startupSettings.lastProfileFile) : await profiles.load();
  createWindow(); mapping.setProfile(startupProfile); app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { obs.disconnect(); if (process.platform !== 'darwin') app.quit(); });
