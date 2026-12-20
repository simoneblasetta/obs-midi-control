import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MidiClient, type MidiMessage, type MidiPortInfo } from './MidiClient';
import { CONTROLLER_PRESETS, makeCustomLayout, presetLayout, normalizeControllerLayout, type ControlKind, type ControllerLayout, type LayoutElement, layoutForDevice } from './controllerLayouts';
import { translate, type Language } from './translations';

declare global { interface Window { control: any } }
type Scene = { sceneName: string; sceneUuid: string };
type Input = { inputName: string; inputUuid: string; inputKind: string };
type Snapshot = { scenes: Scene[]; inputs: Input[]; hotkeys: string[] };
type MidiControl = { type: 'noteon' | 'cc'; number: number; channel?: number };
type Mapping = { id: string; control: MidiControl; action: any; elementId?: string };
type DeviceConfig = { deviceId: string; deviceName: string; manufacturer?: string; mappings: Mapping[]; layout?: ControllerLayout; outputDeviceId?: string; outputDeviceName?: string };
type Profile = { name: string; devices: DeviceConfig[]; deviceName?: string; mappings?: Mapping[]; layout?: ControllerLayout };
type ProfileEntry = { fileName: string; name: string; deviceCount: number; mappingCount: number };
const emptySnapshot: Snapshot = { scenes: [], inputs: [], hotkeys: [] };
const emptyProfile: Profile = { name: 'Default', devices: [] };
function normalizeProfileLayouts(profile: Profile): Profile { return { ...profile, devices: (profile.devices || []).map(device => ({ ...device, layout: normalizeControllerLayout(device.layout) })) }; }

function validateMapping(mapping: Mapping, snapshot: Snapshot, cache: Record<string, number[]>): string | null {
  const a = mapping.action;
  if (a.type === 'scene' && !snapshot.scenes.some(s => s.sceneUuid === a.sceneUuid)) return 'La scena associata non esiste più in OBS.';
  if ((a.type === 'toggle-mute' || a.type === 'volume') && !snapshot.inputs.some(i => i.inputUuid === a.inputUuid)) return 'La sorgente audio associata non esiste più in OBS.';
  if (a.type === 'hotkey' && !snapshot.hotkeys.includes(a.hotkeyName)) return 'L’hotkey non risulta più registrato in OBS.';
  if (a.type === 'toggle-scene-item') {
    if (!snapshot.scenes.some(s => s.sceneUuid === a.sceneUuid)) return 'La scena contenente la sorgente non esiste più in OBS.';
    if (cache[a.sceneUuid] && !cache[a.sceneUuid].includes(a.sceneItemId)) return 'L’elemento sorgente associato non esiste più nella scena.';
  }
  return null;
}

export default function App() {
  const [available, setAvailable] = useState<{ inputs: MidiPortInfo[]; outputs: MidiPortInfo[] }>({ inputs: [], outputs: [] });
  const midiClientRef = useRef<MidiClient | null>(null);
  const learnRef = useRef(false);
  const selectedDeviceIdRef = useRef('');
  const selectedLayoutElementIdRef = useRef<string | null>(null);
  const selectedLayoutExistingMappingIdRef = useRef<string | null>(null);
  const [connectedIds, setConnectedIds] = useState<string[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [outputDeviceId, setOutputDeviceId] = useState('');
  const [obsStatus, setObsStatus] = useState(false);
  const [url, setUrl] = useState('ws://127.0.0.1:4455');
  const [password, setPassword] = useState('');
  const [language, setLanguage] = useState<Language>('it');
  const [snapshot, setSnapshot] = useState<Snapshot>(emptySnapshot);
  const [sceneItemCache, setSceneItemCache] = useState<Record<string, number[]>>({});
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [profileEntries, setProfileEntries] = useState<ProfileEntry[]>([]);
  const [selectedProfileFile, setSelectedProfileFile] = useState('');
  const [profileName, setProfileName] = useState('Default');
  const [ledFeedback, setLedFeedback] = useState(false);
  const [lastMessage, setLastMessage] = useState<MidiMessage | null>(null);
  const [learn, setLearn] = useState(false);
  const [selectedControl, setSelectedControl] = useState<MidiControl | null>(null);
  const [selectedLayoutElementId, setSelectedLayoutElementId] = useState<string | null>(null);
  const [actionType, setActionType] = useState('scene');
  const [target, setTarget] = useState('');
  const [targetItem, setTargetItem] = useState('');
  const [sceneItems, setSceneItems] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showLayoutEditor, setShowLayoutEditor] = useState(false);
  const [customName, setCustomName] = useState('Il mio controller');
  const [customCounts, setCustomCounts] = useState<Record<ControlKind, number>>({ pad: 8, button: 8, knob: 8, fader: 4, slider: 0, key: 0 });
  const [faderOrientation, setFaderOrientation] = useState<'horizontal' | 'vertical'>('vertical');
  const [sliderOrientation, setSliderOrientation] = useState<'horizontal' | 'vertical'>('horizontal');
  const [draggedElementId, setDraggedElementId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<'midi' | 'obs' | 'profiles'>('midi');
  const [layoutEditMode, setLayoutEditMode] = useState(false);
  const [layoutSaveStatus, setLayoutSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const layoutEditSnapshotRef = useRef<ControllerLayout | null>(null);
  const layoutSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const layoutSaveRevisionRef = useRef(0);
  const [renameTargetFile, setRenameTargetFile] = useState('');
  const [renameValue, setRenameValue] = useState('');

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const activeDevice = useMemo(() => profile.devices.find(d => d.deviceId === selectedDeviceId) || null, [profile, selectedDeviceId]);
  const layout = activeDevice?.layout || presetLayout('akai-lpd8-mk2');
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const mappings = activeDevice?.mappings || [];
  const layoutBounds = useMemo(() => {
    if (!layout.elements.length) return { minX: 0, minY: 0, columns: 10, rows: 20 };
    if (layout.mode === 'custom' && layoutEditMode) return { minX: 0, minY: 0, columns: 10, rows: 20 };
    const minX = Math.min(...layout.elements.map(e => e.x));
    const minY = Math.min(...layout.elements.map(e => e.y));
    const maxX = Math.max(...layout.elements.map(e => e.x + e.w));
    const maxY = Math.max(...layout.elements.map(e => e.y + e.h));
    return { minX, minY, columns: Math.max(1, maxX - minX), rows: Math.max(1, maxY - minY) };
  }, [layout, layoutEditMode]);
  const connected = selectedDeviceId ? connectedIds.includes(selectedDeviceId) : false;
  const t = (it: string, en?: string) => en ? (language === 'it' ? it : en) : translate(language, it);
  const inputs = useMemo(() => snapshot.inputs.filter(i => i.inputKind), [snapshot]);
  const validationIssues = useMemo(() => {
    const issues = new Map<string, string>();
    if (!obsStatus) return issues;
    mappings.forEach(m => { const issue = validateMapping(m, snapshot, sceneItemCache); if (issue) issues.set(m.id, issue); });
    return issues;
  }, [mappings, snapshot, sceneItemCache, obsStatus]);
  learnRef.current = learn;
  selectedDeviceIdRef.current = selectedDeviceId;

  const refreshProfileList = async () => { try { setProfileEntries(await window.control.profiles.list()); } catch (e: any) { setError(t(e.message || String(e))); } };
  const refreshDevices = async () => { try { if (midiClientRef.current) setAvailable(await midiClientRef.current.list()); } catch (e: any) { setError(t(e.message || String(e))); } };
  const persistProfile = async (next: Profile) => { profileRef.current = next; setProfile(next); await window.control.mapping.set(next); };
  const updateDevice = async (deviceId: string, patch: Partial<DeviceConfig>) => {
    const currentProfile = profileRef.current;
    const current = currentProfile.devices.find(d => d.deviceId === deviceId);
    if (!current) return;
    await persistProfile({ ...currentProfile, devices: currentProfile.devices.map(d => d.deviceId === deviceId ? { ...d, ...patch } : d) });
  };
  const addDevice = async (portId: string) => {
    const port = available.inputs.find(p => p.id === portId);
    if (!port) return;
    let nextProfile = profile;
    let existing = profile.devices.find(d => d.deviceId === port.id);
    // Migrate a legacy v0.1.5/v0.1.6 configuration to the first selected physical controller only.
    const legacy = profile.devices.find(d => d.deviceId.startsWith('legacy:'));
    if (!existing && legacy) {
      existing = { ...legacy, deviceId: port.id, deviceName: port.name, manufacturer: port.manufacturer, layout: legacy.layout || layoutForDevice(port.name) };
      nextProfile = { ...profile, devices: [...profile.devices.filter(d => d.deviceId !== legacy.deviceId), existing] };
    } else if (!existing) {
      existing = { deviceId: port.id, deviceName: port.name, manufacturer: port.manufacturer, layout: layoutForDevice(port.name), mappings: [] };
      nextProfile = { ...profile, devices: [...profile.devices, existing] };
    }
    if (nextProfile !== profile) await persistProfile(nextProfile);
    setSelectedDeviceId(port.id);
    setOutputDeviceId(existing.outputDeviceId || '');
    setCustomName(existing.layout?.name || port.name);
    setNotice(t(`${port.name} aggiunto al profilo. Connessione automatica in corso.`, `${port.name} added to the profile. Connecting automatically.`));
    setSelectedControl(null); setLearn(false); setLayoutEditMode(false); layoutEditSnapshotRef.current = null; setLayoutSaveStatus('idle');
  };
  const syncPadLeds = (device: DeviceConfig, enabled = ledFeedback) => {
    if (!enabled || !midiClientRef.current) return;
    device.mappings.filter(m => m.control.type === 'noteon').forEach(m => {
      try { midiClientRef.current?.sendPadLed(device.deviceId, m.control.number, true, m.control.channel ?? 0); } catch (e: any) { setError(t(`Feedback LED: ${e.message || String(e)}`)); }
    });
  };

  useEffect(() => {
    let client!: MidiClient;
    client = new MidiClient((m: MidiMessage) => {
      setLastMessage(m);
      if (learnRef.current && m.deviceId === selectedDeviceIdRef.current && (m.type === 'noteon' || m.type === 'cc') && (m.type !== 'noteon' || m.value > 0)) {
        setSelectedControl({ type: m.type, number: m.number, channel: m.channel });
        setSelectedLayoutElementId(selectedLayoutElementIdRef.current);
        setActionType('scene'); setTarget(''); setTargetItem(''); setLearn(false);
      }
      window.control.midi.dispatch(m);
    }, s => setConnectedIds(current => s.connected ? Array.from(new Set([...current, s.deviceId || ''])) : current.filter(id => id !== s.deviceId)), () => {
      void client.list().then(setAvailable).catch((e: any) => setError(t(e.message || String(e))));
    });
    midiClientRef.current = client;
    void client.list().then(setAvailable).catch((e: any) => setError(t(e.message || String(e))));
    window.control.obs.onStatus((s: any) => setObsStatus(s.connected));
    window.control.mapping.onProfile((p: Profile) => setProfile(p));
    window.control.onError((e: string) => setError(e));
    void Promise.all([window.control.settings.get(), window.control.obs.getCredentials(), window.control.mapping.get(), window.control.profiles.list()]).then(([settings, credentials, loadedProfile, entries]: any[]) => {
      setLanguage(settings.language === 'en' ? 'en' : 'it');
      setUrl(credentials.url || 'ws://127.0.0.1:4455');
      setPassword(credentials.password || '');
      setProfileEntries(entries);
      const normalized = normalizeProfileLayouts(loadedProfile);
      setProfile(normalized); setProfileName(normalized.name);
      const selectedFile = settings.lastProfileFile && entries.some((entry: ProfileEntry) => entry.fileName === settings.lastProfileFile) ? settings.lastProfileFile : '';
      setSelectedProfileFile(selectedFile);
      if (normalized.devices?.length) { setSelectedDeviceId(normalized.devices[0].deviceId); setOutputDeviceId(normalized.devices[0].outputDeviceId || ''); }
    }).catch((e: any) => setError(t(e.message || String(e))));
    return () => { client.disconnect(); midiClientRef.current = null; };
  }, []);

  useEffect(() => {
    const client = midiClientRef.current;
    if (!client || !available.inputs.length || !profile.devices.length) return;
    const availableIds = new Set(available.inputs.map(port => port.id));
    for (const device of profile.devices) {
      if (availableIds.has(device.deviceId) && !client.getConnectedIds().includes(device.deviceId)) {
        void client.connect(device.deviceId, device.outputDeviceId).then(() => {
          const current = profileRef.current.devices.find(item => item.deviceId === device.deviceId);
          if (current) syncPadLeds(current);
        }).catch((e: any) => setError(t(e.message || String(e))));
      }
    }
  }, [available.inputs, profile.devices]);

  const cacheSceneItems = async (data: Snapshot) => {
    const entries = await Promise.all(data.scenes.map(async scene => { try { const items = await window.control.obs.sceneItems(scene.sceneUuid); return [scene.sceneUuid, items.map((item: any) => item.sceneItemId)] as const; } catch { return [scene.sceneUuid, []] as const; } }));
    setSceneItemCache(Object.fromEntries(entries));
  };
  const connectObs = async () => {
    try {
      const data = await window.control.obs.connect(url, password);
      setSnapshot(data); await cacheSceneItems(data); setObsStatus(true); setError('');
      let credentialsSaved = true;
      try { await window.control.obs.saveCredentials(url, password); } catch { credentialsSaved = false; }
      const connectedMessage = language === 'it' ? `Collegato a OBS: scene, sorgenti e ${data.hotkeys?.length ?? 0} hotkey caricate.` : `Connected to OBS: scenes, sources and ${data.hotkeys?.length ?? 0} hotkeys loaded.`;
      const storageWarning = language === 'it' ? ' Attenzione: non è stato possibile salvare le credenziali in modo sicuro.' : ' Warning: credentials could not be saved securely.';
      setNotice(connectedMessage + (credentialsSaved ? '' : storageWarning));
    } catch (e: any) { setError(t(e.message || String(e))); }
  };
  const refreshObs = async () => { try { const data = await window.control.obs.snapshot(); setSnapshot(data); await cacheSceneItems(data); setNotice(language === 'it' ? `Catalogo OBS aggiornato: ${data.hotkeys?.length ?? 0} hotkey disponibili.` : `OBS catalog refreshed: ${data.hotkeys?.length ?? 0} hotkeys available.`); } catch (e: any) { setError(t(e.message || String(e))); } };
  const loadProfile = async (fileName: string) => {
    if (!fileName) return;
    try {
      const loaded: Profile = await window.control.profiles.load(fileName);
      const normalized: Profile = normalizeProfileLayouts({ ...loaded, devices: Array.isArray(loaded.devices) ? loaded.devices : (loaded.mappings?.length ? [{ deviceId: `legacy:${loaded.deviceName || 'unassigned'}`, deviceName: loaded.deviceName || 'Controller precedente', layout: loaded.layout, mappings: loaded.mappings }] : []) });
      delete (normalized as any).mappings; delete (normalized as any).deviceName; delete (normalized as any).layout;
      await persistProfile(normalized);
      setProfileName(normalized.name); setSelectedProfileFile(fileName);
      const first = normalized.devices[0]; setSelectedDeviceId(first?.deviceId || ''); setOutputDeviceId(first?.outputDeviceId || '');
      setSelectedControl(null); setLearn(false); setLayoutEditMode(false); layoutEditSnapshotRef.current = null; setLayoutSaveStatus('idle'); setNotice(language === 'it' ? `Profilo "${normalized.name}" caricato: ${normalized.devices.length} controller configurati.` : `Profile "${normalized.name}" loaded: ${normalized.devices.length} controllers configured.`);
    } catch (e: any) { setError(t(e.message || String(e))); }
  };
  const saveProfile = async () => { try { const toSave = { ...profile, name: profileName.trim() || 'Default' }; await window.control.mapping.set(toSave); const saved: ProfileEntry = await window.control.profiles.save(toSave); setProfile(toSave); setSelectedProfileFile(saved.fileName); await refreshProfileList(); setNotice(language === 'it' ? `Profilo "${toSave.name}" salvato con ${toSave.devices.length} controller.` : `Profile "${toSave.name}" saved with ${toSave.devices.length} controllers.`); } catch (e: any) { setError(t(e.message || String(e))); } };
  const saveMapping = async () => {
    if (!activeDevice || !selectedControl || !target) return;
    let action: any;
    if (actionType === 'scene') { const scene = snapshot.scenes.find(x => x.sceneUuid === target); if (!scene) return; action = { type: 'scene', sceneUuid: scene.sceneUuid, label: scene.sceneName }; }
    if (actionType === 'hotkey') { const hotkey = snapshot.hotkeys.find(x => x === target); if (!hotkey) return; action = { type: 'hotkey', hotkeyName: hotkey, label: hotkey }; }
    if (actionType === 'toggle-mute' || actionType === 'volume') { const input = inputs.find(x => x.inputUuid === target); if (!input) return; action = actionType === 'volume' ? { type: 'volume', inputUuid: input.inputUuid, label: input.inputName, minDb: -60, maxDb: 0 } : { type: 'toggle-mute', inputUuid: input.inputUuid, label: input.inputName }; }
    if (actionType === 'toggle-scene-item') { const item = sceneItems.find(x => String(x.sceneItemId) === targetItem); const scene = snapshot.scenes.find(x => x.sceneUuid === target); if (!item || !scene) return; action = { type: 'toggle-scene-item', sceneUuid: scene.sceneUuid, sceneItemId: item.sceneItemId, label: `${item.sourceName} · ${scene.sceneName}` }; }
    const elementId = selectedLayoutElementIdRef.current;
    const id = elementId ? `${activeDevice.deviceId}:layout-${elementId}` : `${activeDevice.deviceId}:${selectedControl.type}-${selectedControl.number}-${selectedControl.channel}`;
    const mapping: Mapping = { id, control: selectedControl, action, ...(elementId ? { elementId } : {}) };
    try {
      const updated = { ...profile, devices: profile.devices.map(d => d.deviceId === activeDevice.deviceId ? { ...d, mappings: [...d.mappings.filter(m => m.id !== id && !(selectedLayoutExistingMappingIdRef.current && m.id === selectedLayoutExistingMappingIdRef.current)), mapping] } : d) };
      await persistProfile(updated);
      const nextDevice = updated.devices.find(d => d.deviceId === activeDevice.deviceId)!; syncPadLeds(nextDevice);
      setSelectedControl(null); selectedLayoutElementIdRef.current = null; selectedLayoutExistingMappingIdRef.current = null; setSelectedLayoutElementId(null); setTarget(''); setTargetItem(''); setNotice(t('Mappatura salvata sul controller selezionato.'));
    } catch (e: any) { setError(t(e.message || String(e))); }
  };
  const removeMapping = async (id: string) => { if (!activeDevice) return; await persistProfile({ ...profile, devices: profile.devices.map(d => d.deviceId === activeDevice.deviceId ? { ...d, mappings: d.mappings.filter(m => m.id !== id) } : d) }); };
  const openMapping = async (mapping: Mapping) => {
    selectedLayoutElementIdRef.current = mapping.elementId || null; selectedLayoutExistingMappingIdRef.current = mapping.id; setSelectedLayoutElementId(mapping.elementId || null); setSelectedControl(mapping.control); setLearn(false); setActionType(mapping.action.type);
    setTarget(mapping.action.sceneUuid || mapping.action.inputUuid || mapping.action.hotkeyName || ''); setTargetItem(mapping.action.type === 'toggle-scene-item' ? String(mapping.action.sceneItemId) : '');
    if (mapping.action.type === 'toggle-scene-item') { try { setSceneItems(await window.control.obs.sceneItems(mapping.action.sceneUuid)); } catch (e: any) { setSceneItems([]); setError(t(e.message || String(e))); } } else setSceneItems([]);
  };
  const mappingForElement = (element: LayoutElement) => {
    const exact = mappings.find(m => m.elementId === element.id) || mappings.find(m => !m.elementId && m.control.type === element.midiType && m.control.number === element.midiNumber);
    if (exact) return exact;
    const legacy = mappings.filter(m => !m.elementId && m.control.type === element.midiType);
    const compatible = layout.elements.filter(e => e.midiType === element.midiType && e.kind !== 'key');
    const index = compatible.findIndex(e => e.id === element.id);
    return index >= 0 ? legacy[index] : undefined;
  };
  const labelForMapping = (mapping: Mapping) => {
    const element = layout.elements.find(
      element => mappingForElement(element)?.id === mapping.id
    );

    if (element) return element.label;

    return `${mapping.control.type === 'cc' ? 'KNOB' : 'PAD'} · ${mapping.control.number}`;
  };
  const setActiveLayout = async (next: ControllerLayout) => {
    if (!activeDevice) return;
    layoutEditSnapshotRef.current = null;
    setLayoutEditMode(false);
    setLayoutSaveStatus('idle');
    await updateDevice(activeDevice.deviceId, { layout: next });
    selectedLayoutExistingMappingIdRef.current = null; setSelectedControl(null); setSelectedLayoutElementId(null); selectedLayoutElementIdRef.current = null; setLearn(false);
  };
  const selectLayoutElement = (element: LayoutElement) => {
    const mapping = mappingForElement(element); selectedLayoutElementIdRef.current = element.id; selectedLayoutExistingMappingIdRef.current = mapping?.id || null; setSelectedLayoutElementId(element.id);
    if (mapping) { void openMapping(mapping); selectedLayoutElementIdRef.current = element.id; selectedLayoutExistingMappingIdRef.current = mapping.id; setSelectedLayoutElementId(element.id); }
    else { setSelectedControl(null); selectedLayoutExistingMappingIdRef.current = null; setLearn(true); setActionType('scene'); setTarget(''); setTargetItem(''); setNotice(language === 'it' ? `Premi il controllo fisico "${element.label}" sul controller selezionato.` : `Press the physical control "${element.label}" on the selected controller.`); }
  };
  const applyCustomLayout = async () => { if (!activeDevice) return; const next = makeCustomLayout(customName, customCounts, faderOrientation, sliderOrientation); await setActiveLayout(next); setShowLayoutEditor(false); setNotice(t('Layout personalizzato creato sulla griglia 10×20.')); };
  const queueLayoutProfileSave = (nextProfile: Profile) => {
    // Persist every drop in order so rapid consecutive moves cannot overwrite one another.
    profileRef.current = nextProfile;
    setProfile(nextProfile);
    setLayoutSaveStatus('saving');
    const revision = ++layoutSaveRevisionRef.current;
    const operation = layoutSaveQueueRef.current.then(async () => {
      await window.control.mapping.set(nextProfile);
      const saved: ProfileEntry = await window.control.profiles.save(nextProfile);
      setSelectedProfileFile(saved.fileName);
      await refreshProfileList();
      if (revision === layoutSaveRevisionRef.current) setLayoutSaveStatus('saved');
    });
    layoutSaveQueueRef.current = operation.catch((e: any) => {
      if (revision === layoutSaveRevisionRef.current) setLayoutSaveStatus('error');
      setError(t(e?.message || String(e)));
    });
    return operation;
  };
  const saveLayoutForDevice = async (deviceId: string, nextLayout: ControllerLayout) => {
    const currentProfile = profileRef.current;
    const nextProfile = { ...currentProfile, devices: currentProfile.devices.map(d => d.deviceId === deviceId ? { ...d, layout: nextLayout } : d) };
    layoutRef.current = nextLayout;
    await queueLayoutProfileSave(nextProfile);
  };
  const moveLayoutElement = async (id: string, x: number, y: number) => {
    if (!activeDevice || !layoutEditMode) return;
    const currentLayout = layoutRef.current;
    const item = currentLayout.elements.find(e => e.id === id); if (!item) return;
    const nx = Math.max(0, Math.min(10 - item.w, x)), ny = Math.max(0, Math.min(20 - item.h, y));
    const occupant = currentLayout.elements.find(e => e.id !== id && nx < e.x + e.w && nx + item.w > e.x && ny < e.y + e.h && ny + item.h > e.y);
    let nextElements = currentLayout.elements.map(e => ({ ...e }));
    if (occupant) {
      // Dropping onto another control swaps their positions when both footprints fit.
      nextElements = nextElements.map(e => e.id === id ? { ...e, x: occupant.x, y: occupant.y } : e.id === occupant.id ? { ...e, x: item.x, y: item.y } : e);
    } else {
      nextElements = nextElements.map(e => e.id === id ? { ...e, x: nx, y: ny } : e);
    }
    const collision = nextElements.some((a, i) => nextElements.slice(i + 1).some(b => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y));
    const outside = nextElements.some(e => e.x < 0 || e.y < 0 || e.x + e.w > 10 || e.y + e.h > 20);
    if (collision || outside) { setNotice(t('Posizione non disponibile: scegli una zona libera o una posizione compatibile per lo scambio.')); return; }
    await saveLayoutForDevice(activeDevice.deviceId, { ...currentLayout, elements: nextElements });
  };
  const beginLayoutEdit = () => {
    layoutEditSnapshotRef.current = JSON.parse(JSON.stringify(layout)) as ControllerLayout;
    setLayoutSaveStatus('idle');
    setLayoutEditMode(true);
  };
  const finishLayoutEdit = async () => {
    await layoutSaveQueueRef.current;
    layoutEditSnapshotRef.current = null;
    setLayoutEditMode(false);
    setNotice(t('Sessione di modifica layout terminata.'));
  };
  const cancelLayoutEdit = async () => {
    const original = layoutEditSnapshotRef.current;
    if (!activeDevice || !original) { setLayoutEditMode(false); return; }
    try {
      await saveLayoutForDevice(activeDevice.deviceId, original);
      layoutEditSnapshotRef.current = null;
      setLayoutEditMode(false);
      setLayoutSaveStatus('saved');
      setNotice(t('Modifiche annullate: ripristinata la disposizione iniziale.'));
    } catch (e: any) { setError(t(e?.message || String(e))); }
  };
  const renameProfile = async (entry: ProfileEntry) => {
    const nextName = renameValue.trim();
    if (!nextName) { setError('Inserisci un nome per il profilo.'); return; }
    try {
      const renamed: ProfileEntry = await window.control.profiles.rename(entry.fileName, nextName);
      if (selectedProfileFile === entry.fileName) {
        const nextProfile = { ...profile, name: renamed.name };
        await persistProfile(nextProfile);
        setProfileName(renamed.name);
        setSelectedProfileFile(renamed.fileName);
      }
      setRenameTargetFile(''); setRenameValue('');
      await refreshProfileList();
      setNotice(language === 'it' ? `Profilo rinominato in "${renamed.name}".` : `Profile renamed to "${renamed.name}".`);
    } catch (e: any) { setError(t(e.message || String(e))); }
  };

  const importProfile = async () => {
    try {
      const result = await window.control.profiles.import();
      if (result?.canceled) return;
      await refreshProfileList();
      setNotice(language === 'it' ? `Profilo “${result.profile.name}” importato correttamente. È disponibile nell’elenco e non è stato caricato automaticamente.` : `Profile “${result.profile.name}” imported successfully. It is available in the list and was not loaded automatically.`);
      setError('');
    } catch (e: any) {
      setError(t(e.message || String(e)));
    }
  };
  const exportProfile = async (entry: ProfileEntry) => {
    try {
      const result = await window.control.profiles.export(entry.fileName);
      if (result?.canceled) return;
      setNotice(language === 'it' ? `Profilo “${result.name}” esportato correttamente.` : `Profile “${result.name}” exported successfully.`);
      setError('');
    } catch (e: any) {
      setError(t(e.message || String(e)));
    }
  };
  const deleteProfile = async (entry: ProfileEntry) => {
    if (!window.confirm(`${t('Eliminare definitivamente il profilo')} "${entry.name}"? ${t("L'operazione non può essere annullata.")}`)) return;
    try {
      await window.control.profiles.delete(entry.fileName);
      if (selectedProfileFile === entry.fileName) setSelectedProfileFile('');
      if (renameTargetFile === entry.fileName) { setRenameTargetFile(''); setRenameValue(''); }
      await refreshProfileList();
      setNotice(language === 'it' ? `Profilo "${entry.name}" eliminato dai profili salvati. La sessione attualmente caricata resta aperta.` : `Profile "${entry.name}" deleted from saved profiles. The current session remains open.`);
    } catch (e: any) { setError(t(e.message || String(e))); }
  };

  const removeMappingFromSettings = async (deviceId: string, mappingId: string) => {
    const next = { ...profile, devices: profile.devices.map(device => device.deviceId === deviceId ? { ...device, mappings: device.mappings.filter(mapping => mapping.id !== mappingId) } : device) };
    try {
      await persistProfile(next);
      if (selectedProfileFile) {
        const saved = await window.control.profiles.save({ ...next, name: profileName.trim() || next.name });
        setSelectedProfileFile(saved.fileName);
      }
      await refreshProfileList();
      setNotice(t('Assegnazione rimossa dal profilo.'));
    } catch (e: any) { setError(t(e.message || String(e))); }
  };

  const clearDeviceMappings = async (device: DeviceConfig) => {
    if (!device.mappings.length) return;
    if (!window.confirm(`${t('Eliminare tutte le')} ${device.mappings.length} ${t('assegnazioni')} di "${device.deviceName}"? ${t('Il layout e il controller resteranno nel profilo.')}`)) return;
    const next = { ...profile, devices: profile.devices.map(item => item.deviceId === device.deviceId ? { ...item, mappings: [] } : item) };
    try {
      await persistProfile(next);
      if (selectedProfileFile) {
        const saved = await window.control.profiles.save({ ...next, name: profileName.trim() || next.name });
        setSelectedProfileFile(saved.fileName);
      }
      await refreshProfileList();
      setNotice(language === 'it' ? `Assegnazioni di ${device.deviceName} eliminate. Il layout è stato conservato.` : `Mappings for ${device.deviceName} deleted. The layout was preserved.`);
    } catch (e: any) { setError(t(e.message || String(e))); }
  };

  const pageInfo = currentPage === 'midi'
    ? { eyebrow: t('CENTRO DI CONTROLLO / MIDI', 'CONTROL CENTER / MIDI'), title: t('Mappatura MIDI'), description: t('Gestisci controller, layout hardware e assegnazioni MIDI.') }
    : currentPage === 'obs'
      ? { eyebrow: t('CENTRO DI CONTROLLO / CONNESSIONE', 'CONTROL CENTER / CONNECTION'), title: t('Impostazioni OBS'), description: t('Configura e verifica la connessione WebSocket a OBS Studio.') }
      : { eyebrow: t('CENTRO DI CONTROLLO / PROFILI', 'CONTROL CENTER / PROFILES'), title: t('Gestione profili'), description: t('Organizza i profili salvati e gestisci le assegnazioni dei controller.') };

  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brandIcon">◉</div><div><b>OBS MIDI</b><small>CONTROL</small></div></div>
      <button className={`nav ${currentPage === 'midi' ? 'active' : ''}`} onClick={() => setCurrentPage('midi')}>{`⌁　 ${t('Mappatura MIDI')}`}</button>
      <button className={`nav ${currentPage === 'obs' ? 'active' : ''}`} onClick={() => setCurrentPage('obs')}>{`◖　 ${t('Impostazioni OBS')}`}</button>
      <button className={`nav ${currentPage === 'profiles' ? 'active' : ''}`} onClick={() => { setCurrentPage('profiles'); void refreshProfileList(); }}>{`▤　 ${t('Gestione profili')}`}</button>
      <div className="sideBottom"><span className="dot" /> {t('Applicazione locale')}<br /><small>v0.1.12 · RELEASE CANDIDATE</small></div>
    </aside>
    <main className="main">
      <header className="pageHeader">
        <div><div className="eyebrow">{pageInfo.eyebrow}</div><h1>{pageInfo.title}</h1><p>{pageInfo.description}</p></div>
        <div className="headerTools"><label className="languagePicker" aria-label={t('Lingua', 'Language')}><span>◉</span><select
          className="languageSelect"
          value={language}
          onChange={async e => {
            const next = e.target.value as Language;
            setLanguage(next);

            try {
              await window.control.settings.setLanguage(next);
            } catch (err: any) {
              setError(t(err.message || String(err)));
            }
          }}
        >
          <option value="it">{t('Italiano')}</option>
          <option value="en">{t('English')}</option>
        </select></label><div className="globalStatus"><span className={`pill ${obsStatus ? 'online' : ''}`}>OBS {obsStatus ? t('CONNECTED') : t('DISCONNECTED')}</span><span className="pill">MIDI {connectedIds.length} {t("CONNECTED")}</span></div></div>
      </header>
      {error && <div className="alert error">{error}<button onClick={() => setError('')}>×</button></div>}
      {notice && <div className="alert success">{notice}<button onClick={() => setNotice('')}>×</button></div>}
      {currentPage === 'midi' && <>
        <section className="topPanels">
          <div className="panel statusCard deviceManagerPanel">
            <div className="cardTop"><span>{t('CONTROLLER MIDI NEL PROFILO')}</span><span className="pill online">{connectedIds.length} {t('CONNESSI')}</span></div>
            <h2>{profile.devices.length} {t('controller configurati')}</h2>
            <p>{t('Ogni dispositivo conserva layout e mapping indipendenti.')}</p>
            <label>{t('Controller attivo')}</label>
            <select className="wideSelect" value={selectedDeviceId} onChange={e => { const d = profile.devices.find(x => x.deviceId === e.target.value); setSelectedDeviceId(e.target.value); setOutputDeviceId(d?.outputDeviceId || ''); setSelectedControl(null); setLearn(false); setLayoutEditMode(false); layoutEditSnapshotRef.current = null; setLayoutSaveStatus('idle'); }}>
              <option value="">{t('Seleziona controller configurato…')}</option>
              {profile.devices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.deviceName}{connectedIds.includes(d.deviceId) ? ` · ${t('Connesso')}` : ''}</option>)}
            </select>
            <div className="deviceConnectionStatus">
              <span className={`pill ${connected ? 'online' : ''}`}>{connected ? t('CONNESSO', 'CONNECTED') : t('IN ATTESA DEL DISPOSITIVO', 'WAITING FOR DEVICE')}</span>
              <small>{t('I controller configurati si collegano automaticamente quando vengono rilevati.', 'Configured controllers connect automatically when detected.')}</small>
            </div>
            <div className="addDeviceRow"><select value="" onChange={e => { if (e.target.value) void addDevice(e.target.value); }}><option value="">{t('＋ Aggiungi controller rilevato…')}</option>{available.inputs.filter(p => !profile.devices.some(d => d.deviceId === p.id)).map(p => <option key={p.id} value={p.id}>{p.name}{p.manufacturer ? ` · ${p.manufacturer}` : ''}</option>)}</select><button className="secondary" onClick={refreshDevices}>{t('Rileva')}</button></div>
            <label className="inlineCheck"><input type="checkbox" checked={ledFeedback} onChange={e => { setLedFeedback(e.target.checked); if (e.target.checked && activeDevice) syncPadLeds(activeDevice, true); }} />{t('Feedback LED per i pad mappati')}</label>
            {activeDevice && <div className="deviceMeta"><b>{activeDevice.deviceName}</b><small>{activeDevice.mappings.length} mapping · {activeDevice.layout?.name || t('Layout non impostato')} · ID {activeDevice.deviceId.slice(0, 16)}</small></div>}
          </div>
          <div className="panel statusCard profilePanel">
            <div className="cardTop"><span>{t('PROFILO', 'PROFILE')}</span><span className="pill">{profile.devices.length} {t('DISPOSITIVI')}</span></div>
            <h2>{profile.name || profileName || 'Default'}</h2>
            <p>{t('Salva insieme layout e assegnazioni di tutti i controller configurati.')}</p>
            <label>{t('Profilo salvato')}</label>
            <div className="profileLoad"><select value={selectedProfileFile} onChange={e => void loadProfile(e.target.value)}><option value="">{t('Carica profilo salvato…')}</option>{profileEntries.map(entry => <option key={entry.fileName} value={entry.fileName}>{entry.name}</option>)}</select><button className="secondary" onClick={() => void refreshProfileList()}>↻</button></div>
            <label>{t('Nome del profilo')}</label>
            <div className="profileSave"><input value={profileName} onChange={e => setProfileName(e.target.value)} placeholder={t("Nome profilo")} /><button onClick={saveProfile}>{t('Salva profilo')}</button></div>
            <button className="textButton alignLeft" onClick={() => { setCurrentPage('profiles'); void refreshProfileList(); }}>{t('Gestione avanzata profili →')}</button>
          </div>
        </section>
        {validationIssues.size > 0 && <div className="alert warning">{validationIssues.size} {t('Mapping non validi sul controller selezionato.')}</div>}
        {activeDevice ? <>
          <section className="contentGrid">
            <div className="panel mappingPanel">
              <div className="sectionHead"><div><div className="eyebrow">{t('HARDWARE')} · {activeDevice.deviceName}</div><h2>{t('Layout del controller', 'Controller layout')}</h2></div><span className="muted">{layout.elements.length} {t('CONTROLLI')}</span></div>
              <div className="layoutToolbar">
                <select value={layout.mode === 'preset' ? layout.presetId : 'custom'} onChange={e => { if (e.target.value === 'custom') setShowLayoutEditor(true); else { setLayoutEditMode(false); void setActiveLayout(presetLayout(e.target.value)); } }}>
                  <optgroup label={t("Preset controller")}>{CONTROLLER_PRESETS.map(p => <option key={p.id} value={p.id}>{p.maker} · {p.name}</option>)}</optgroup><option value="custom">{t("Layout personalizzato…")}</option>
                </select>
                <button className="secondary" onClick={() => setShowLayoutEditor(v => !v)}>{t('Crea layout')}</button>
                {layout.mode === 'custom' && <>
                  {!layoutEditMode ? <button className="secondary" onClick={beginLayoutEdit}>{t("Modifica posizione")}</button> : <>
                    <button className="primary" onClick={finishLayoutEdit}>{t('Termina modifica')}</button>
                    <button className="secondary" onClick={() => void cancelLayoutEdit()}>{t('Annulla modifiche')}</button>
                  </>}
                </>}
              </div>
              <div className="layoutDescription">{layout.mode === 'preset' ? t(CONTROLLER_PRESETS.find(p => p.id === layout.presetId)?.description || '') : layoutEditMode ? t('Modalità modifica · griglia completa 10 colonne × 20 righe. Trascina i controlli per riposizionarli.') : t('Layout personalizzato · la superficie si adatta automaticamente alle righe e colonne occupate.')}</div>
              {showLayoutEditor && <div className="customLayoutEditor"><div className="customLayoutTitle">{t("CREA LAYOUT PERSONALIZZATO · GRIGLIA 10×20")}</div><label>{t("Nome dispositivo")}</label><input value={customName} onChange={e => setCustomName(e.target.value)} /><div className="controlCountGrid">{(['pad', 'button', 'knob', 'fader', 'slider'] as ControlKind[]).map(kind => <label key={kind}>{kind === 'pad' ? 'Pad' : kind === 'button' ? t('Pulsanti') : kind === 'knob' ? t('Manopole') : kind === 'fader' ? 'Fader' : 'Slider'}<input type="number" min="0" max="80" value={customCounts[kind]} onChange={e => setCustomCounts(c => ({ ...c, [kind]: Math.max(0, Math.min(80, Number(e.target.value) || 0)) }))} /></label>)}</div><div className="orientationGrid"><label>{t("Orientamento fader")}<select value={faderOrientation} onChange={e => setFaderOrientation(e.target.value as 'horizontal' | 'vertical')}><option value="vertical">{t("Verticale")}</option><option value="horizontal">{t("Orizzontale")}</option></select></label><label>{t("Orientamento slider")}<select value={sliderOrientation} onChange={e => setSliderOrientation(e.target.value as 'horizontal' | 'vertical')}><option value="horizontal">{t("Orizzontale")}</option><option value="vertical">{t("Verticale")}</option></select></label></div><div className="customActions"><button className="primary" onClick={applyCustomLayout}>{t("Genera griglia")}</button><button className="secondary" onClick={() => setShowLayoutEditor(false)}>{t('Annulla')}</button></div><small>{t("La griglia di lavoro contiene 10 colonne e 20 righe. Dopo la creazione puoi attivare “Modifica posizione” per disporre i controlli liberamente.")}</small></div>}
              <div className="controllerCanvasWrap">
                <div className="controllerCanvas" aria-label={`Layout MIDI ${layoutBounds.columns} colonne per ${layoutBounds.rows} righe`} style={{ width: `min(100%, ${Math.min(420, 820 * layoutBounds.columns / layoutBounds.rows)}px)`, aspectRatio: `${layoutBounds.columns} / ${layoutBounds.rows}`, backgroundSize: `${100 / layoutBounds.columns}% ${100 / layoutBounds.rows}%` }}>
                  {layout.mode === 'custom' && layoutEditMode && <div className="layoutDropGrid">{Array.from({ length: layoutBounds.columns * layoutBounds.rows }, (_, index) => <div key={index} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain') || draggedElementId; if (id) void moveLayoutElement(id, layoutBounds.minX + index % layoutBounds.columns, layoutBounds.minY + Math.floor(index / layoutBounds.columns)); }} />)}</div>}
                  {layout.elements.map(element => {
                    const mapping = mappingForElement(element); const invalid = mapping && validationIssues.has(mapping.id);
                    const left = (element.x - layoutBounds.minX) / layoutBounds.columns * 100; const top = (element.y - layoutBounds.minY) / layoutBounds.rows * 100;
                    return <button key={element.id} draggable={layout.mode === 'custom' && layoutEditMode} onDragStart={e => { if (!layoutEditMode) { e.preventDefault(); return; } setDraggedElementId(element.id); e.dataTransfer.setData('text/plain', element.id); }} onDragEnd={() => setDraggedElementId(null)} onClick={() => { if (!layoutEditMode) selectLayoutElement(element); }} onDrop={e => { if (!layoutEditMode) return; e.preventDefault(); e.stopPropagation(); const id = e.dataTransfer.getData('text/plain') || draggedElementId; if (id && id !== element.id) void moveLayoutElement(id, element.x, element.y); }} onDragOver={e => { if (layoutEditMode) e.preventDefault(); }} title={`${element.label}${mapping ? ` · ${mapping.action.label}` : ` · ${t('Non assegnato')}`}`} className={`layoutControl ${element.kind} ${element.orientation || ''} ${mapping ? 'mapped' : ''} ${invalid ? 'invalid' : ''} ${draggedElementId === element.id ? 'dragging' : ''}`} style={{ left: `${left}%`, top: `${top}%`, width: `${element.w / layoutBounds.columns * 100}%`, height: `${element.h / layoutBounds.rows * 100}%` }}><span className="controlGlyph">{element.kind === 'knob' ? '◉' : element.kind === 'fader' || element.kind === 'slider' ? '▤' : element.kind === 'key' ? '▥' : element.kind === 'pad' ? '■' : '●'}</span><b>{element.label}</b>{mapping && <small>{mapping.action.label}</small>}</button>;
                  })}
                </div>
                <div className="layoutLegend"><span><i className="legendDot mappedDot" />{t("Mappato")}</span><span><i className="legendDot" />{t("Non assegnato")}</span><span>{layoutBounds.columns} × {layoutBounds.rows} {t("celle visibili")}</span>{layout.mode === 'custom' && <span>{layoutEditMode ? t('Trascina per riposizionare · modalità modifica persistente') : t('Attiva Modifica posizione per spostare i controlli')}</span>}</div>
                {layout.mode === 'custom' && layoutEditMode && <div className={`layoutSaveStatus ${layoutSaveStatus}`} role="status">{layoutSaveStatus === 'saving' ? t('Salvataggio delle posizioni…') : layoutSaveStatus === 'saved' ? t('✓ Posizioni salvate nel profilo') : layoutSaveStatus === 'error' ? t('Errore durante il salvataggio') : t('Le modifiche vengono salvate automaticamente a ogni spostamento.')}</div>}
              </div>
              <div className="mappingActions"><button className="secondary" onClick={() => { selectedLayoutElementIdRef.current = null; selectedLayoutExistingMappingIdRef.current = null; setSelectedLayoutElementId(null); setLearn(true); setSelectedControl(null); }}>{t("⌁ Learn MIDI control")}</button></div>
              {learn && <div className="learnBanner">● {t("In ascolto MIDI da")} {activeDevice.deviceName}: {t("premi un controllo fisico…")}</div>}
            </div>
            <div className="panel editorPanel"><div className="sectionHead"><div><div className="eyebrow">{t("CONFIGURATION")}</div><h2>{t("Mapping editor")}</h2></div><span className="pill">LIVE</span></div>
              {selectedControl ? <><div className="selectedControl"><span>{t("CONTROLLO RILEVATO")}</span><b>{selectedControl.type.toUpperCase()} · {selectedControl.number}</b>{selectedLayoutElementId && <small>{t('Elemento')}: {layout.elements.find(e => e.id === selectedLayoutElementId)?.label || selectedLayoutElementId}</small>}<small>{selectedControl.channel === undefined ? t('Qualsiasi canale') : `${t('Canale MIDI')} ${selectedControl.channel + 1}`}</small></div><label>{t('Azione OBS')}</label><select value={actionType} onChange={e => { setActionType(e.target.value); setTarget(''); setTargetItem(''); setSceneItems([]); }}><option value="scene">{t('Cambia scena')}</option><option value="hotkey" disabled={selectedControl.type !== 'noteon'}>{t('Attiva hotkey OBS')}</option><option value="toggle-mute">{t('Attiva / disattiva mute')}</option><option value="toggle-scene-item">{t('Mostra / nascondi sorgente')}</option><option value="volume" disabled={selectedControl.type !== 'cc'}>{t('Controlla volume (manopola)')}</option></select><label>{actionType === 'scene' ? t('Scena') : actionType === 'hotkey' ? 'OBS hotkey' : actionType === 'toggle-scene-item' ? t('Scena contenente la sorgente') : t('Sorgente audio')}</label><select key={actionType} value={target} onChange={async e => { const value = e.target.value; setTarget(value); setTargetItem(''); if (actionType === 'toggle-scene-item' && value) { try { setSceneItems(await window.control.obs.sceneItems(value)); } catch (err: any) { setError(t(err.message || String(err))); } } }}><option value="">{actionType === 'hotkey' ? t('Seleziona un hotkey OBS…') : t('Seleziona da OBS…')}</option>{actionType === 'hotkey' ? snapshot.hotkeys.map(h => <option key={h} value={h}>{h}</option>) : (actionType === 'scene' || actionType === 'toggle-scene-item' ? snapshot.scenes : inputs).map((item: any) => <option key={item.sceneUuid || item.inputUuid} value={item.sceneUuid || item.inputUuid}>{item.sceneName || item.inputName}</option>)}</select>{actionType === 'toggle-scene-item' && <><label>{t('Elemento sorgente')}</label><select value={targetItem} onChange={e => setTargetItem(e.target.value)}><option value="">{t('Seleziona elemento…')}</option>{sceneItems.map(item => <option key={item.sceneItemId} value={item.sceneItemId}>{item.sourceName} {item.sceneItemEnabled ? `(${t('visibile')})` : `(${t('nascosta')})`}</option>)}</select></>}<button className="primary full" disabled={!obsStatus || !target || (actionType === 'toggle-scene-item' && !targetItem)} onClick={saveMapping}>{t('Salva assegnazione')}</button><button className="textButton" onClick={() => { setSelectedControl(null); setSelectedLayoutElementId(null); selectedLayoutElementIdRef.current = null; selectedLayoutExistingMappingIdRef.current = null; setTarget(''); setTargetItem(''); }}>{t('Annulla')}</button></> : <div className="emptyEditor"><div className="emptyIcon">⌁</div><b>{t('Nessun controllo selezionato')}</b><p>{t('Clicca un elemento del layout oppure attiva Learn per rilevare un controllo dal controller selezionato.')}</p></div>}
            </div>
          </section>
          <section className="panel assignments"><div className="sectionHead"><div><div className="eyebrow">{t('CONFIGURAZIONE ATTIVA ·', 'ACTIVE CONFIGURATION ·')} {activeDevice.deviceName}</div><h2>{t("Assegnazioni salvate")} <span className="count">{mappings.length}</span></h2></div></div>{mappings.length === 0 ? <p className="muted">{t('Nessuna assegnazione per questo controller.')}</p> : <div className="table"><div className="tableHead"><span>{t('CONTROLLO')}</span><span>{t('AZIONE')}</span><span>{t('DESTINAZIONE')}</span><span></span></div>{mappings.map(m => <div className={`tableRow ${validationIssues.has(m.id) ? 'invalid' : ''}`} key={m.id} title={validationIssues.has(m.id) ? t(validationIssues.get(m.id) || '') : ''}><b>{labelForMapping(m)}</b><span>{t(m.action.type)}</span><span className="destinationText" title={m.action.label}>{m.action.label}{validationIssues.has(m.id) && <small className="issueText"> · {t('Da correggere')}</small>}</span><button className="remove" onClick={() => void removeMapping(m.id)}>{t('Rimuovi')}</button></div>)}</div>}</section>
        </> : <section className="panel assignments"><h2>{t('Nessun controller selezionato')}</h2><p className="muted">{t('Rileva i dispositivi MIDI e aggiungi un controller al profilo. I controller già configurati non verranno modificati.')}</p><button className="secondary" onClick={refreshDevices}>{t("Rileva dispositivi")}</button></section>}
      </>}
      {currentPage === 'obs' && <section className="obsSetupGrid">
        <div className="panel statusCard obsSetupPanel"><div className="cardTop"><span>{t('OBS STUDIO · WEBSOCKET')}</span><span className={obsStatus ? 'pill online' : 'pill'}>{obsStatus ? t('CONNECTED') : t('DISCONNECTED')}</span></div><h2>{t('Connessione a OBS Studio')}</h2><p>{t("Configura l'indirizzo del server WebSocket e la password impostata in OBS Studio → Strumenti → Impostazioni WebSocket del server.")}</p><label>{t('Indirizzo WebSocket')}</label><input className="wideInput" value={url} onChange={e => setUrl(e.target.value)} placeholder="ws://127.0.0.1:4455" /><label>{t('Password WebSocket')}</label><input className="wideInput" value={password} onChange={e => setPassword(e.target.value)} placeholder={t("Password (se configurata)")} type="password" /><div className="obsActionRow"><button onClick={connectObs}>{obsStatus ? t('Riconnetti OBS') : t('Collega OBS')}</button><button className="secondary" disabled={!obsStatus} onClick={async () => { await window.control.obs.disconnect(); setObsStatus(false); setSnapshot(emptySnapshot); setSceneItemCache({}); setNotice(language === 'it' ? 'Connessione OBS chiusa.' : 'OBS connection closed.'); }}>{t('Disconnetti')}</button><button className="secondary" disabled={!obsStatus} onClick={refreshObs}>{t('Aggiorna catalogo')}</button></div></div>
        <div className="panel statusCard"><div className="cardTop"><span>{t('CATALOGO OBS')}</span><span className="pill">{snapshot.scenes.length} SCENE</span></div><h2>{t('Risorse rilevate')}</h2><div className="obsResourceList"><div><b>{snapshot.scenes.length}</b><span>{t('Scene')}</span></div><div><b>{snapshot.inputs.length}</b><span>{t('Sorgenti')}</span></div><div><b>{snapshot.hotkeys.length}</b><span>{t('Hotkey')}</span></div></div><p className="muted">{t('Il catalogo viene utilizzato per validare le assegnazioni e popolare il mapping editor. La connessione rimane attiva quando cambi pagina.')}</p></div>
      </section>}
      {currentPage === 'profiles' && <>
        <section className="panel profileManagement"><div className="sectionHead"><div><div className="eyebrow">{t('PROFILI SALVATI', 'SAVED PROFILES')}</div><h2>{t("Profili disponibili")} <span className="count">{profileEntries.length}</span></h2></div><div className="profileListActions"><button onClick={() => void importProfile()}>{t('＋ Importa profilo')}</button><button className="secondary" onClick={() => void refreshProfileList()}>{t('↻ Aggiorna elenco')}</button></div></div><p className="muted profileTransferHint">{t('I profili vengono importati come nuove voci. L’importazione non sostituisce il profilo attualmente caricato.')}</p>
          {profileEntries.length === 0 ? <p className="muted">{t('Non ci sono ancora profili salvati. Crea e salva un profilo dalla pagina MIDI Mapping.')}</p> : <div className="profileCards">{profileEntries.map(entry => <article className={`profileCard ${selectedProfileFile === entry.fileName ? 'selected' : ''}`} key={entry.fileName}>
            <div className="profileCardMain"><div className="profileCardIcon">▤</div><div className="profileCardInfo"><div className="profileCardTitle"><b>{entry.name}</b>{selectedProfileFile === entry.fileName && <span className="pill online">{t('CARICATO')}</span>}</div><small>{entry.deviceCount} {t('controller')} · {entry.mappingCount} {t('assegnazioni')}</small></div></div>
            {renameTargetFile === entry.fileName ? <div className="renameRow"><input value={renameValue} onChange={e => setRenameValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void renameProfile(entry); if (e.key === 'Escape') setRenameTargetFile(''); }} autoFocus /><button onClick={() => void renameProfile(entry)}>{t('Conferma')}</button><button className="secondary" onClick={() => setRenameTargetFile('')}>{t('Annulla')}</button></div> : <div className="profileCardActions"><button className="secondary" onClick={() => void loadProfile(entry.fileName)}>{t('Carica')}</button><button className="secondary" onClick={() => void exportProfile(entry)}>{t('Esporta')}</button><button className="secondary" onClick={() => { setRenameTargetFile(entry.fileName); setRenameValue(entry.name); }}>{t('Rinomina')}</button><button className="dangerButton" onClick={() => void deleteProfile(entry)}>{t('Elimina')}</button></div>}
          </article>)}</div>}
        </section>
        <section className="panel assignmentManagement"><div className="sectionHead"><div><div className="eyebrow">{t('GESTIONE ASSEGNAZIONI', 'MAPPING CLEANUP')}</div><h2>{t('Gestione assegnazioni del profilo caricato')}</h2></div><span className="count">{profile.devices.reduce((total, device) => total + device.mappings.length, 0)} {t('mapping')}</span></div>
          {!profile.devices.length ? <p className="muted">{t('Carica un profilo contenente controller per gestire le relative assegnazioni.')}</p> : <div className="managedDevices">{profile.devices.map(device => <details className="managedDevice" key={device.deviceId}><summary><span><b>{device.deviceName}</b><small>{device.mappings.length} {t('assegnazioni')} · {device.layout?.name || 'Layout'}</small></span><span className="managedDeviceStatus">{connectedIds.includes(device.deviceId) ? t('Connesso') : t('Disconnesso')}</span></summary>
            <div className="managedDeviceBody"><div className="managedDeviceToolbar"><span>{device.mappings.length} {t('assegnazioni salvate')}</span><button className="dangerButton" disabled={!device.mappings.length} onClick={() => void clearDeviceMappings(device)}>{t('Elimina tutte le assegnazioni')}</button></div>
              {!device.mappings.length ? <p className="muted">{t('Nessuna assegnazione per questo controller.')}</p> : device.mappings.map(mapping => <div className="managedMappingRow" key={mapping.id}><div><b>{mapping.control.type.toUpperCase()} · {mapping.control.number}</b><small>{mapping.action.type} · {mapping.action.label}</small></div><button className="remove" onClick={() => void removeMappingFromSettings(device.deviceId, mapping.id)}>{t('Rimuovi')}</button></div>)}
            </div>
          </details>)}</div>}
        </section>
      </>}
      <footer><span>OBS MIDI CONTROL · MULTI-DEVICE</span><span>{t('Ultimo MIDI:')} {lastMessage ? `${lastMessage.deviceName} · ${lastMessage.type} #${lastMessage.number} · ${lastMessage.value}` : t('in attesa')}</span></footer>
    </main>
  </div>;
}
