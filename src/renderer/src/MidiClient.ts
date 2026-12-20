export type MidiMessage = {
  deviceId: string;
  deviceName: string;
  type: 'noteon' | 'noteoff' | 'cc';
  channel: number;
  number: number;
  value: number;
};
export type MidiPortInfo = { id: string; name: string; manufacturer?: string };
type DeviceList = { inputs: MidiPortInfo[]; outputs: MidiPortInfo[] };
type StatusCallback = (status: { connected: boolean; deviceId?: string; name?: string; outputAvailable?: boolean }) => void;
type MessageCallback = (message: MidiMessage) => void;
type Connection = { input: any; output: any | null; info: MidiPortInfo; outputInfo?: MidiPortInfo };

export class MidiClient {
  private access: any = null;
  private connections = new Map<string, Connection>();
  private onMessage: MessageCallback;
  private onStatus: StatusCallback;
  private onPortsChanged?: () => void;
  private connecting = new Set<string>();
  constructor(onMessage: MessageCallback, onStatus: StatusCallback, onPortsChanged?: () => void) { this.onMessage = onMessage; this.onStatus = onStatus; this.onPortsChanged = onPortsChanged; }
  private async getAccess(): Promise<any> {
    const midiNavigator = navigator as Navigator & { requestMIDIAccess?: (options?: { sysex?: boolean }) => Promise<any> };
    if (!midiNavigator.requestMIDIAccess) throw new Error('Web MIDI API non disponibile. Verifica la versione di Electron e che l’app sia avviata da localhost o file://.');
    if (!this.access) {
      this.access = await midiNavigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = (event: any) => {
        const port = event.port;
        if (port?.type === 'input' && port.state !== 'connected') this.disconnect(port.id);
        this.onPortsChanged?.();
      };
    }
    return this.access;
  }
  async list(): Promise<DeviceList> {
    const access = await this.getAccess();
    const map = (port: any): MidiPortInfo => ({ id: port.id, name: port.name || port.id, manufacturer: port.manufacturer || '' });
    return { inputs: Array.from(access.inputs.values()).filter((port: any) => port.state === 'connected').map(map), outputs: Array.from(access.outputs.values()).filter((port: any) => port.state === 'connected').map(map) };
  }
  async connect(deviceId: string, outputDeviceId?: string): Promise<{ connected: boolean; name: string; outputAvailable: boolean }> {
    const access = await this.getAccess();
    const inputs = Array.from(access.inputs.values()) as any[];
    const outputs = (Array.from(access.outputs.values()) as any[]).filter(port => port.state === 'connected');
    const input = inputs.find(port => port.id === deviceId);
    if (!input) throw new Error(`Ingresso MIDI "${deviceId}" non trovato.`);
    const alreadyConnected = this.connections.get(deviceId);
    if (alreadyConnected) return { connected: true, name: alreadyConnected.info.name, outputAvailable: !!alreadyConnected.output };
    if (this.connecting.has(deviceId)) return { connected: false, name: input.name || deviceId, outputAvailable: false };
    this.connecting.add(deviceId);
    const inputName = input.name || input.id;
    const normalizedName = (value: string) => value.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
    let output = outputs.find(port => port.id === outputDeviceId) || outputs.find(port => port.id === deviceId) || outputs.find(port => normalizedName(port.name || port.id) === normalizedName(inputName)) || null;
    try {
      await input.open();
      if (output) { try { await output.open(); } catch { output = null; /* MIDI input remains usable even if LED output cannot be opened. */ } }
    } catch (error) { this.connecting.delete(deviceId); throw error; }
    const info: MidiPortInfo = { id: input.id, name: input.name || input.id, manufacturer: input.manufacturer || '' };
    const outputInfo = output ? { id: output.id, name: output.name || output.id, manufacturer: output.manufacturer || '' } : undefined;
    input.onmidimessage = (event: any) => {
      const data = event.data as Uint8Array;
      if (!data || data.length < 2) return;
      const status = data[0], command = status & 0xf0, channel = status & 0x0f;
      const number = data[1], value = data.length > 2 ? data[2] : 0;
      let type: MidiMessage['type'] | null = null;
      if (command === 0x90) type = value === 0 ? 'noteoff' : 'noteon';
      else if (command === 0x80) type = 'noteoff';
      else if (command === 0xb0) type = 'cc';
      if (type) this.onMessage({ deviceId: input.id, deviceName: info.name, type, channel, number, value });
    };
    this.connections.set(deviceId, { input, output, info, outputInfo });
    this.connecting.delete(deviceId);
    this.onStatus({ connected: true, deviceId, name: info.name, outputAvailable: !!output });
    return { connected: true, name: info.name, outputAvailable: !!output };
  }
  disconnect(deviceId?: string): void {
    const entries = deviceId ? [[deviceId, this.connections.get(deviceId)] as const] : Array.from(this.connections.entries());
    for (const [id, connection] of entries) {
      if (!connection) continue;
      connection.input.onmidimessage = null;
      try { void connection.input.close(); } catch { /* already disconnected */ }
      if (connection.output) try { void connection.output.close(); } catch { /* already disconnected */ }
      this.connections.delete(id);
      this.onStatus({ connected: false, deviceId: id, name: connection.info.name });
    }
  }
  sendPadLed(deviceId: string, note: number, on: boolean, channel = 0, velocity = 100): void {
    const connection = this.connections.get(deviceId);
    if (!connection?.output) throw new Error('Uscita MIDI non disponibile per questo dispositivo.');
    if (!Number.isInteger(note) || note < 0 || note > 127) throw new Error('Numero nota MIDI non valido.');
    connection.output.send([(on ? 0x90 : 0x80) | (channel & 0x0f), note, on ? velocity : 0]);
  }
  getConnectedIds(): string[] { return Array.from(this.connections.keys()); }
}
