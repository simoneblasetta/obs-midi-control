import { app, safeStorage } from 'electron';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

type Language = 'it' | 'en';
type StoredSettings = {
  language?: Language;
  lastProfileFile?: string;
  obs?: { url?: string; encryptedPassword?: string };
};

export class AppSettings {
  private readonly filePath = path.join(app.getPath('userData'), 'settings.json');

  private async read(): Promise<StoredSettings> {
    try {
      const value = JSON.parse(await readFile(this.filePath, 'utf8'));
      return value && typeof value === 'object' ? value : {};
    } catch {
      // A missing or malformed settings file must not prevent the application from starting.
      return {};
    }
  }

  private async write(settings: StoredSettings): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    const temporary = `${this.filePath}.${process.pid}.tmp`;
    await writeFile(temporary, JSON.stringify(settings, null, 2), 'utf8');
    const { rename } = await import('node:fs/promises');
    await rename(temporary, this.filePath);
  }

  async getPublicSettings() {
    const settings = await this.read();
    return { language: settings.language === 'en' ? 'en' : 'it', lastProfileFile: settings.lastProfileFile || '' };
  }

  async saveLanguage(language: Language) {
    const settings = await this.read();
    settings.language = language === 'en' ? 'en' : 'it';
    await this.write(settings);
    return settings.language;
  }

  async saveLastProfile(fileName: string) {
    const settings = await this.read();
    settings.lastProfileFile = path.basename(fileName);
    await this.write(settings);
  }

  async renameLastProfile(oldFileName: string, newFileName: string) {
    const settings = await this.read();
    if (settings.lastProfileFile === path.basename(oldFileName)) {
      settings.lastProfileFile = path.basename(newFileName);
      await this.write(settings);
    }
  }

  async clearLastProfile(fileName?: string) {
    const settings = await this.read();
    if (!fileName || settings.lastProfileFile === path.basename(fileName)) {
      delete settings.lastProfileFile;
      await this.write(settings);
    }
  }

  async getObsCredentials() {
    const settings = await this.read();
    const url = settings.obs?.url || 'ws://127.0.0.1:4455';
    let password = '';
    if (settings.obs?.encryptedPassword && safeStorage.isEncryptionAvailable()) {
      try { password = safeStorage.decryptString(Buffer.from(settings.obs.encryptedPassword, 'base64')); } catch { password = ''; }
    }
    return { url, password, passwordSaved: !!settings.obs?.encryptedPassword && !!password };
  }

  async saveObsCredentials(url: string, password: string) {
    const settings = await this.read();
    settings.obs = { url: url.trim() };
    if (password) {
      if (!safeStorage.isEncryptionAvailable()) {
        throw new Error('La protezione sicura delle credenziali non è disponibile su questo sistema: la password non è stata salvata.');
      }
      settings.obs.encryptedPassword = safeStorage.encryptString(password).toString('base64');
    }
    await this.write(settings);
    return { saved: true, passwordSaved: !!settings.obs.encryptedPassword };
  }
}
