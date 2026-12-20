import OBSWebSocket from 'obs-websocket-js';
import { EventEmitter } from 'node:events';

export type ObsScene = { sceneName: string; sceneUuid: string };
export type ObsInput = { inputName: string; inputUuid: string; inputKind: string };

export class ObsManager extends EventEmitter {
  private obs = new OBSWebSocket();
  private connected = false;

  constructor() {
    super();
    this.obs.on('ConnectionClosed', () => { this.connected = false; this.emit('status', { connected: false }); });
    this.obs.on('CurrentProgramSceneChanged', (data) => this.emit('sceneChanged', data));
    this.obs.on('InputMuteStateChanged', (data) => this.emit('inputMuteChanged', data));
    this.obs.on('InputVolumeChanged', (data) => this.emit('inputVolumeChanged', data));
  }

  async connect(url: string, password: string) {
    await this.obs.connect(url, password);
    this.connected = true;
    this.emit('status', { connected: true });
    return this.getSnapshot();
  }
  disconnect() { this.obs.disconnect(); this.connected = false; }
  isConnected() { return this.connected; }

  async getSnapshot() {
    if (!this.connected) throw new Error('OBS non connesso.');
    const [sceneData, inputData, hotkeyData] = await Promise.all([
      this.obs.call('GetSceneList'),
      this.obs.call('GetInputList'),
      this.obs.call('GetHotkeyList')
    ]);
    return {
      scenes: sceneData.scenes.map((s: any) => ({ sceneName: s.sceneName, sceneUuid: s.sceneUuid })) as ObsScene[],
      inputs: inputData.inputs.map((i: any) => ({ inputName: i.inputName, inputUuid: i.inputUuid, inputKind: i.inputKind })) as ObsInput[],
      hotkeys: hotkeyData.hotkeys as string[],
      currentProgramSceneUuid: sceneData.currentProgramSceneUuid,
      currentProgramSceneName: sceneData.currentProgramSceneName
    };
  }

  async getSceneItems(sceneUuid: string) {
    const result = await this.obs.call('GetSceneItemList', { sceneUuid });
    return result.sceneItems.map((item: any) => ({ sceneItemId: item.sceneItemId, sourceName: item.sourceName, sourceUuid: item.sourceUuid, sceneItemEnabled: item.sceneItemEnabled }));
  }

  async setScene(sceneUuid: string) { await this.obs.call('SetCurrentProgramScene', { sceneUuid }); }
  async triggerHotkey(hotkeyName: string) {
    if (!hotkeyName) throw new Error('Hotkey OBS non specificato.');
    await this.obs.call('TriggerHotkeyByName', { hotkeyName });
  }
  async setMute(inputUuid: string, inputMuted: boolean) { await this.obs.call('SetInputMute', { inputUuid, inputMuted }); }
  async toggleMute(inputUuid: string) {
    const state = await this.obs.call('GetInputMute', { inputUuid });
    await this.setMute(inputUuid, !state.inputMuted);
    return !state.inputMuted;
  }
  async setVolume(inputUuid: string, inputVolumeDb: number) {
    await this.obs.call('SetInputVolume', { inputUuid, inputVolumeDb: Math.max(-60, Math.min(0, inputVolumeDb)) });
  }

  /** Sets the actual audio multiplier to zero (OBS displays -inf dB). */
  async setVolumeToZero(inputUuid: string) {
    await this.obs.call('SetInputVolume', { inputUuid, inputVolumeMul: 0 });
  }
  async setSceneItemEnabled(sceneUuid: string, sceneItemId: number, sceneItemEnabled: boolean) {
    await this.obs.call('SetSceneItemEnabled', { sceneUuid, sceneItemId, sceneItemEnabled });
  }
  async toggleSceneItem(sceneUuid: string, sceneItemId: number) {
    const state = await this.obs.call('GetSceneItemEnabled', { sceneUuid, sceneItemId });
    const enabled = !state.sceneItemEnabled;
    await this.setSceneItemEnabled(sceneUuid, sceneItemId, enabled);
    return enabled;
  }
}
