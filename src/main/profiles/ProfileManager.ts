import { app } from 'electron';
import { access, mkdir, readFile, readdir, rename as renameFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Profile } from '../mapping/types';

export type ProfileEntry = {
  fileName: string;
  name: string;
  deviceCount: number;
  mappingCount: number;
};

export class ProfileManager {
  private directory = path.join(app.getPath('userData'), 'profiles');

  private safeFileName(name: string) {
    const safe = name.toLowerCase().trim().replace(/[^a-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '');
    return `${safe || 'default'}.json`;
  }

  private resolveFile(fileName: string) {
    const base = path.basename(fileName);
    if (base !== fileName || !base.toLowerCase().endsWith('.json')) {
      throw new Error('Nome del file profilo non valido.');
    }
    return path.join(this.directory, base);
  }


  private validateImportedProfile(value: unknown): asserts value is Profile {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Il file selezionato non contiene un profilo valido.');
    }
    const profile = value as Record<string, any>;
    if (typeof profile.name !== 'string' || !profile.name.trim()) {
      throw new Error('Il profilo importato non contiene un nome valido.');
    }
    if (profile.name.trim().length > 80) throw new Error('Il nome del profilo supera gli 80 caratteri.');
    const hasDevices = Array.isArray(profile.devices);
    const hasLegacyMappings = Array.isArray(profile.mappings);
    if (!hasDevices && !hasLegacyMappings) {
      throw new Error('Formato profilo non riconosciuto: manca l’elenco dei controller.');
    }

    const validateMappings = (mappings: unknown, context: string) => {
      if (!Array.isArray(mappings)) throw new Error(`${context}: elenco assegnazioni non valido.`);
      const ids = new Set<string>();
      for (const mapping of mappings) {
        if (!mapping || typeof mapping !== 'object' || typeof mapping.id !== 'string' || !mapping.id || ids.has(mapping.id)) {
          throw new Error(`${context}: trovata un’assegnazione senza identificativo valido o duplicato.`);
        }
        ids.add(mapping.id);
        const control = mapping.control;
        if (!control || !['noteon', 'cc'].includes(control.type) || !Number.isInteger(control.number) || control.number < 0 || control.number > 127 || (control.channel !== undefined && (!Number.isInteger(control.channel) || control.channel < 0 || control.channel > 15))) {
          throw new Error(`${context}: un’assegnazione contiene un controllo MIDI non valido.`);
        }
        const action = mapping.action;
        if (!action || typeof action !== 'object' || !['scene', 'hotkey', 'toggle-mute', 'volume', 'toggle-scene-item'].includes(action.type)) {
          throw new Error(`${context}: un’assegnazione contiene un’azione non riconosciuta.`);
        }
        const requiredTarget = action.type === 'scene' || action.type === 'toggle-scene-item' ? action.sceneUuid
          : action.type === 'hotkey' ? action.hotkeyName : action.inputUuid;
        if (typeof requiredTarget !== 'string' || !requiredTarget.trim()) {
          throw new Error(`${context}: un’azione non contiene la destinazione necessaria.`);
        }
        if (action.type === 'volume' && (!Number.isFinite(action.minDb) || !Number.isFinite(action.maxDb))) {
          throw new Error(`${context}: un’azione volume contiene valori non validi.`);
        }
        if (action.type === 'toggle-scene-item' && !Number.isInteger(action.sceneItemId)) {
          throw new Error(`${context}: un’azione sorgente contiene un elemento scena non valido.`);
        }
      }
    };

    if (hasDevices) {
      const deviceIds = new Set<string>();
      for (const [index, device] of profile.devices.entries()) {
        if (!device || typeof device !== 'object' || typeof device.deviceId !== 'string' || !device.deviceId || typeof device.deviceName !== 'string' || !device.deviceName.trim()) {
          throw new Error(`Controller ${index + 1}: identificativo o nome non valido.`);
        }
        if (deviceIds.has(device.deviceId)) throw new Error(`Il controller “${device.deviceName}” è presente più volte nel profilo.`);
        deviceIds.add(device.deviceId);
        validateMappings(device.mappings, `Controller “${device.deviceName}”`);
        if (device.layout !== undefined) {
          const layout = device.layout;
          if (!layout || typeof layout !== 'object' || Array.isArray(layout) || !['preset', 'custom'].includes(layout.mode) || typeof layout.name !== 'string' || !Number.isFinite(layout.columns) || !Number.isFinite(layout.rows) || layout.columns < 1 || layout.columns > 20 || layout.rows < 1 || layout.rows > 20 || !Array.isArray(layout.elements)) {
            throw new Error(`Controller “${device.deviceName}”: struttura del layout non valida.`);
          }
          const elementIds = new Set<string>();
          for (const element of layout.elements) {
            if (!element || typeof element !== 'object' || typeof element.id !== 'string' || !element.id || elementIds.has(element.id) || !['pad', 'button', 'knob', 'fader', 'slider', 'key'].includes(element.kind) || !Number.isFinite(element.x) || !Number.isFinite(element.y) || !Number.isFinite(element.w) || !Number.isFinite(element.h) || element.x < 0 || element.y < 0 || element.w <= 0 || element.h <= 0 || element.x + element.w > layout.columns || element.y + element.h > layout.rows || !['noteon', 'cc'].includes(element.midiType) || !Number.isInteger(element.midiNumber) || element.midiNumber < 0 || element.midiNumber > 127 || (element.channel !== undefined && (!Number.isInteger(element.channel) || element.channel < 0 || element.channel > 15)) || (element.orientation !== undefined && !['horizontal', 'vertical'].includes(element.orientation))) {
              throw new Error(`Controller “${device.deviceName}”: un elemento del layout contiene coordinate o parametri non validi.`);
            }
            elementIds.add(element.id);
          }
        }
      }
    }
    if (hasLegacyMappings) validateMappings(profile.mappings, 'Profilo precedente');
  }

  async read(fileName: string): Promise<Profile> {
    const target = this.resolveFile(fileName);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await readFile(target, 'utf8'));
    } catch {
      throw new Error('Impossibile leggere il profilo selezionato per l’esportazione.');
    }
    this.validateImportedProfile(parsed);
    return parsed;
  }

  async importFromPath(sourcePath: string): Promise<ProfileEntry> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(await readFile(sourcePath, 'utf8'));
    } catch {
      throw new Error('Il file non è un JSON valido o non è accessibile.');
    }
    this.validateImportedProfile(parsed);
    await mkdir(this.directory, { recursive: true });

    const originalName = parsed.name.trim();
    let importedName = originalName;
    let fileName = this.safeFileName(importedName);
    let suffix = 1;
    while (true) {
      try {
        await access(path.join(this.directory, fileName));
        suffix += 1;
        importedName = suffix === 2 ? `${originalName} (importato)` : `${originalName} (importato ${suffix - 1})`;
        fileName = this.safeFileName(importedName);
      } catch (error: any) {
        if (error?.code !== 'ENOENT') throw error;
        break;
      }
    }

    const imported = { ...parsed, name: importedName } as Profile;
    const destination = path.join(this.directory, fileName);
    const temporary = `${destination}.${process.pid}.tmp`;
    try {
      await writeFile(temporary, JSON.stringify(imported, null, 2), { encoding: 'utf8', flag: 'wx' });
      await renameFile(temporary, destination);
    } catch (error) {
      try { await unlink(temporary); } catch { /* temporary file may not exist */ }
      throw error;
    }
    const devices = Array.isArray(imported.devices) ? imported.devices : [];
    const mappingCount = devices.reduce((total, device) => total + device.mappings.length, 0) + (devices.length ? 0 : (imported.mappings?.length || 0));
    return { fileName, name: importedName, deviceCount: devices.length || (mappingCount ? 1 : 0), mappingCount };
  }

  async list(): Promise<ProfileEntry[]> {
    await mkdir(this.directory, { recursive: true });
    const files = await readdir(this.directory);
    const entries = await Promise.all(files.filter(file => file.toLowerCase().endsWith('.json')).map(async file => {
      try {
        const profile = JSON.parse(await readFile(path.join(this.directory, file), 'utf8')) as Profile;
        const devices = Array.isArray(profile.devices) ? profile.devices : [];
        return {
          fileName: file,
          name: profile.name || file.replace(/\.json$/i, ''),
          deviceCount: devices.length || (Array.isArray(profile.mappings) && profile.mappings.length ? 1 : 0),
          mappingCount: devices.reduce((total, device) => total + (Array.isArray(device.mappings) ? device.mappings.length : 0), 0) + (devices.length ? 0 : (profile.mappings?.length || 0))
        };
      } catch {
        return { fileName: file, name: file.replace(/\.json$/i, ''), deviceCount: 0, mappingCount: 0 };
      }
    }));
    return entries.sort((a, b) => a.name.localeCompare(b.name));
  }

  async load(name = 'default') {
    try {
      const requestedFile = name.endsWith('.json') ? path.basename(name) : this.safeFileName(name);
      return JSON.parse(await readFile(path.join(this.directory, requestedFile), 'utf8')) as Profile;
    } catch {
      return { name: 'Default', devices: [] } satisfies Profile;
    }
  }

  async save(profile: Profile) {
    await mkdir(this.directory, { recursive: true });
    const fileName = this.safeFileName(profile.name);
    await writeFile(path.join(this.directory, fileName), JSON.stringify(profile, null, 2), 'utf8');
    return { fileName, name: profile.name };
  }

  async rename(oldFileName: string, newName: string) {
    const cleanName = newName.trim();
    if (!cleanName) throw new Error('Inserisci un nome per il profilo.');
    await mkdir(this.directory, { recursive: true });
    const source = this.resolveFile(oldFileName);
    const targetFileName = this.safeFileName(cleanName);
    const target = path.join(this.directory, targetFileName);
    let profile: Profile;
    try {
      profile = JSON.parse(await readFile(source, 'utf8')) as Profile;
    } catch {
      throw new Error('Impossibile leggere il profilo da rinominare.');
    }
    if (source !== target) {
      try {
        await access(target);
        throw new Error('Esiste già un profilo con questo nome. Scegli un nome diverso.');
      } catch (error: any) {
        if (error?.code !== 'ENOENT') throw error;
      }
    }
    const renamed = { ...profile, name: cleanName };
    await writeFile(target, JSON.stringify(renamed, null, 2), 'utf8');
    if (source !== target) await unlink(source);
    return { fileName: targetFileName, name: cleanName };
  }

  async delete(fileName: string) {
    const target = this.resolveFile(fileName);
    try {
      await unlink(target);
    } catch (error: any) {
      if (error?.code === 'ENOENT') throw new Error('Il profilo selezionato non esiste più.');
      throw error;
    }
    return { fileName };
  }
}
