export type MidiControl = { type: 'noteon' | 'cc'; number: number; channel?: number };
export type Action =
  | { type: 'scene'; sceneUuid: string; label: string }
  | { type: 'hotkey'; hotkeyName: string; label: string }
  | { type: 'toggle-mute'; inputUuid: string; label: string }
  | { type: 'volume'; inputUuid: string; label: string; minDb: number; maxDb: number }
  | { type: 'toggle-scene-item'; sceneUuid: string; sceneItemId: number; label: string };
export type Mapping = { id: string; control: MidiControl; action: Action; elementId?: string };
export type DeviceConfig = {
  deviceId: string;
  deviceName: string;
  manufacturer?: string;
  layout?: Record<string, unknown>;
  mappings: Mapping[];
  outputDeviceId?: string;
  outputDeviceName?: string;
};
export type Profile = {
  name: string;
  devices: DeviceConfig[];
  /** Legacy fields are retained only to migrate profiles created before v0.1.7. */
  deviceName?: string;
  mappings?: Mapping[];
  layout?: Record<string, unknown>;
};
