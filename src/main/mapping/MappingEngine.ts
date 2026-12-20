import { EventEmitter } from 'node:events';
import type { DeviceConfig, Mapping, Profile } from './types';
import { ObsManager } from '../obs/ObsManager';

type MidiMessage = {
  deviceId: string;
  deviceName?: string;
  type: 'noteon' | 'noteoff' | 'cc' | 'program';
  number: number;
  channel: number;
  value: number;
};

const normalizeProfile = (input: Profile): Profile => {
  const profile: Profile = { ...input, devices: Array.isArray(input.devices) ? input.devices.map(d => ({ ...d, mappings: Array.isArray(d.mappings) ? d.mappings : [] })) : [] };
  // Legacy mappings are deliberately assigned to their original device only;
  // they are never copied to every connected controller.
  if (profile.devices.length === 0 && Array.isArray(input.mappings) && input.mappings.length) {
    profile.devices.push({ deviceId: `legacy:${input.deviceName || 'unassigned'}`, deviceName: input.deviceName || 'Controller precedente', layout: input.layout, mappings: input.mappings });
  }
  delete profile.mappings;
  delete profile.deviceName;
  delete profile.layout;
  return profile;
};

export class MappingEngine extends EventEmitter {
  private profile: Profile = { name: 'Default', devices: [] };
  private lastCc = new Map<string, number>();
  constructor(private obs: ObsManager) { super(); }
  setProfile(profile: Profile) { this.profile = normalizeProfile(profile); this.lastCc.clear(); this.emit('profile', this.profile); }
  getProfile() { return this.profile; }
  upsert(deviceId: string, mapping: Mapping) {
    const device = this.profile.devices.find(d => d.deviceId === deviceId);
    if (!device) throw new Error(`Controller ${deviceId} non presente nel profilo.`);
    const idx = device.mappings.findIndex(m => m.id === mapping.id);
    if (idx >= 0) device.mappings[idx] = mapping; else device.mappings.push(mapping);
    this.emit('profile', this.profile); return this.profile;
  }
  remove(deviceId: string, id: string) {
    const device = this.profile.devices.find(d => d.deviceId === deviceId);
    if (device) device.mappings = device.mappings.filter(m => m.id !== id);
    this.emit('profile', this.profile); return this.profile;
  }
  async handle(message: MidiMessage) {
    if (message.type === 'noteoff' || message.type === 'program') return;
    const device = this.profile.devices.find(d => d.deviceId === message.deviceId || (d.deviceName === message.deviceName && d.deviceId.startsWith('legacy:')));
    if (!device) return;
    for (const mapping of device.mappings) {
      if (mapping.control.type !== message.type || mapping.control.number !== message.number) continue;
      if (mapping.control.channel !== undefined && mapping.control.channel !== message.channel) continue;
      try {
        const a = mapping.action;
        if (a.type === 'scene' && message.value > 0) await this.obs.setScene(a.sceneUuid);
        if (a.type === 'hotkey' && message.value > 0 && message.type === 'noteon') await this.obs.triggerHotkey(a.hotkeyName);
        if (a.type === 'toggle-mute' && message.value > 0) await this.obs.toggleMute(a.inputUuid);
        if (a.type === 'toggle-scene-item' && message.value > 0) await this.obs.toggleSceneItem(a.sceneUuid, a.sceneItemId);
        if (a.type === 'volume' && message.type === 'cc') {
          const key = `${device.deviceId}:${mapping.id}:${message.channel}`;
          const previous = this.lastCc.get(key);
          this.lastCc.set(key, message.value);
          if (previous !== message.value) {
            if (message.value === 0) await this.obs.setVolumeToZero(a.inputUuid);
            else await this.obs.setVolume(a.inputUuid, a.minDb + (message.value / 127) * (a.maxDb - a.minDb));
          }
        }
      } catch (error) { this.emit('error', error, mapping, device); }
    }
  }
}
