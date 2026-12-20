export type ControlKind = 'pad' | 'button' | 'knob' | 'fader' | 'slider' | 'key';
export type LayoutElement = {
  id: string; kind: ControlKind; label: string; x: number; y: number; w: number; h: number;
  orientation?: 'horizontal' | 'vertical'; midiType: 'noteon' | 'cc'; midiNumber: number; channel?: number;
};
export type ControllerLayout = { mode: 'preset' | 'custom'; presetId?: string; name: string; columns: number; rows: number; elements: LayoutElement[] };
type Preset = { id: string; name: string; maker: string; description: string; columns: number; rows: number; elements: LayoutElement[]; aliases: string[] };

const el = (id: string, kind: ControlKind, label: string, x: number, y: number, w = 1, h = 1, midiType: 'noteon' | 'cc' = kind === 'knob' || kind === 'fader' || kind === 'slider' ? 'cc' : 'noteon', midiNumber = 0, orientation?: 'horizontal' | 'vertical'): LayoutElement => ({ id, kind, label, x, y, w, h, midiType, midiNumber, ...(orientation ? { orientation } : {}) });
const grid = (prefix: string, kind: ControlKind, x: number, y: number, cols: number, rows: number, start: number, midiType: 'noteon' | 'cc' = 'noteon') => Array.from({ length: cols * rows }, (_, i) => el(`${prefix}-${i + 1}`, kind, `${prefix.toUpperCase()} ${i + 1}`, x + i % cols, y + Math.floor(i / cols), 1, 1, midiType, start + i));
const row = (prefix: string, kind: ControlKind, x: number, y: number, count: number, start: number, midiType: 'noteon' | 'cc' = 'cc') => Array.from({ length: count }, (_, i) => el(`${prefix}-${i + 1}`, kind, `${prefix.toUpperCase()} ${i + 1}`, x + i, y, 1, 1, midiType, start + i));
const faders = (prefix: string, x: number, y: number, count: number, start: number, orientation: 'horizontal' | 'vertical' = 'vertical') => Array.from({ length: count }, (_, i) => orientation === 'vertical' ? el(`${prefix}-${i + 1}`, 'fader', `F${i + 1}`, x + i, y, 1, 3, 'cc', start + i, orientation) : el(`${prefix}-${i + 1}`, 'fader', `F${i + 1}`, x, y + i, 3, 1, 'cc', start + i, orientation));
const keybed = (prefix: string, x: number, y: number, count: number, start: number) => Array.from({ length: count }, (_, i) => el(`${prefix}-${i + 1}`, 'key', `KEY ${i + 1}`, x + i * (20 / count), y, 20 / count, 2, 'noteon', start + i));

export const CONTROLLER_PRESETS: Preset[] = [
  { id: 'akai-lpd8-mk2', name: 'LPD8 MK2', maker: 'Akai Professional', description: '8 pad RGB e 8 manopole in formato compatto.', columns: 10, rows: 20, aliases: ['LPD8', 'LPD8 mk2'], elements: [...grid('PAD', 'pad', 1, 3, 4, 2, 36), ...grid('K', 'knob', 8, 2, 2, 4, 0, 'cc'), ...row('PROG', 'button', 1, 1, 4, 100, 'noteon')] },
  { id: 'akai-mpk-mini-mk3', name: 'MPK Mini MK3', maker: 'Akai Professional', description: '8 pad, 8 manopole, joystick e tastiera mini.', columns: 10, rows: 20, aliases: ['MPK mini mk3', 'MPK Mini'], elements: [...row('K', 'knob', 5, 1, 8, 1), ...grid('PAD', 'pad', 1, 4, 4, 2, 36), el('joystick', 'slider', 'Joystick', 1, 6, 2, 2, 'cc',  mod(1)), ...keybed('KEY', 0, 8, 25, 48)] },
  { id: 'akai-mpk-mini-plus', name: 'MPK Mini Plus', maker: 'Akai Professional', description: '37 tasti, 8 pad, controlli rotativi e trasporto.', columns: 10, rows: 20, aliases: ['MPK Mini Plus'], elements: [...row('K', 'knob', 3, 1, 8, 1), ...grid('PAD', 'pad', 1, 4, 4, 2, 36), ...keybed('KEY', 0, 8, 37, 48)] },
  { id: 'akai-apc-mini-mk2', name: 'APC Mini MK2', maker: 'Akai Professional', description: 'Matrice 8×8, 9 fader e pulsanti di scena.', columns: 10, rows: 20, aliases: ['APC mini mk2', 'APC Mini'], elements: [...grid('PAD', 'pad', 2, 1, 8, 8, 0), ...faders('F', 11, 1, 9, 0, 'vertical'), ...row('SC', 'button', 2, 9, 8, 100, 'noteon')] },
  { id: 'akai-apc40-mk2', name: 'APC40 MK2', maker: 'Akai Professional', description: 'Matrice clip 5×8, fader, controlli canale e device.', columns: 10, rows: 20, aliases: ['APC40 mk2', 'APC40'], elements: [...row('KNOB', 'knob', 1, 1, 8, 16), ...grid('CLIP', 'pad', 1, 2, 8, 5, 0), ...faders('F', 1, 7, 8, 0, 'vertical'), el('MASTER-F', 'fader', 'MASTER', 10, 7, 1, 3, 'cc', 8, 'vertical'), ...row('DEV', 'knob', 11, 1, 8, 24), el('CROSS', 'slider', 'CROSSFADER', 11, 7, 4, 1, 'cc', 9, 'horizontal')] },
  { id: 'novation-launchpad-mini-mk3', name: 'Launchpad Mini MK3', maker: 'Novation', description: 'Griglia 8×8 con pulsanti superiori e colonna laterale.', columns: 10, rows: 20, aliases: ['Launchpad Mini', 'Launchpad Mini MK3'], elements: [...grid('PAD', 'pad', 1, 1, 8, 8, 36), ...row('TOP', 'button', 1, 0, 8, 91, 'cc'), ...Array.from({ length: 8 }, (_, i) => el(`SIDE-${i + 1}`, 'button', `SIDE ${i + 1}`, 9, i + 1, 1, 1, 'noteon', 100 + i))] },
  { id: 'novation-launchpad-x', name: 'Launchpad X', maker: 'Novation', description: 'Griglia RGB 8×8, controlli superiori e laterali.', columns: 10, rows: 20, aliases: ['Launchpad X'], elements: [...grid('PAD', 'pad', 1, 1, 8, 8, 36), ...row('TOP', 'button', 1, 0, 8, 91, 'cc'), ...Array.from({ length: 8 }, (_, i) => el(`SIDE-${i + 1}`, 'button', `SIDE ${i + 1}`, 9, i + 1, 1, 1, 'noteon', 100 + i))] },
  { id: 'novation-launchpad-pro-mk3', name: 'Launchpad Pro MK3', maker: 'Novation', description: 'Griglia 8×8 con navigazione, modalità e controlli sequencer.', columns: 10, rows: 20, aliases: ['Launchpad Pro MK3', 'Launchpad Pro'], elements: [...grid('PAD', 'pad', 1, 1, 8, 8, 36), ...row('NAV', 'button', 1, 0, 8, 100, 'noteon'), ...Array.from({ length: 8 }, (_, i) => el(`SIDE-${i + 1}`, 'button', `SIDE ${i + 1}`, 9, i + 1, 1, 1, 'noteon', 108 + i))] },
  { id: 'novation-launchkey-mini-37-mk4', name: 'Launchkey Mini 37 MK4', maker: 'Novation', description: '16 pad, 8 encoder, 37 mini tasti e controlli trasporto.', columns: 10, rows: 20, aliases: ['Launchkey Mini 37', 'Launchkey Mini MK4'], elements: [...row('ENC', 'knob', 1, 1, 8, 21), ...grid('PAD', 'pad', 1, 4, 8, 2, 36), ...row('BTN', 'button', 10, 4, 2, 80, 'noteon'), ...keybed('KEY', 0, 8, 37, 48)] },
  { id: 'novation-launchkey-37-mk4', name: 'Launchkey 37 MK4', maker: 'Novation', description: '37 tasti, 16 pad, 8 encoder e pulsanti di trasporto.', columns: 10, rows: 20, aliases: ['Launchkey 37 MK4', 'Launchkey 37'], elements: [...row('ENC', 'knob', 1, 1, 8, 21), ...grid('PAD', 'pad', 1, 4, 8, 2, 36), ...row('BTN', 'button', 10, 4, 2, 80, 'noteon'), ...keybed('KEY', 0, 8, 37, 48)] },
  { id: 'novation-flkey-mini', name: 'FLkey Mini', maker: 'Novation', description: '25 mini tasti, 16 pad, 8 manopole e trasporto.', columns: 10, rows: 20, aliases: ['FLkey Mini'], elements: [...row('KNOB', 'knob', 1, 1, 8, 21), ...grid('PAD', 'pad', 1, 4, 8, 2, 36), ...row('BTN', 'button', 10, 4, 2, 80, 'noteon'), ...keybed('KEY', 0, 8, 25, 48)] },
  { id: 'arturia-minilab-3', name: 'MiniLab 3', maker: 'Arturia', description: '25 tasti, 8 pad, 8 encoder e 4 fader.', columns: 10, rows: 20, aliases: ['MiniLab 3', 'Arturia MiniLab'], elements: [...row('ENC', 'knob', 1, 1, 8, knobStart()), ...grid('PAD', 'pad', 1, 4, 4, 2, 36), ...faders('F', 11, 4, 4, 20, 'vertical'), ...keybed('KEY', 0, 8, 25, 48)] },
  { id: 'arturia-beatstep', name: 'BeatStep', maker: 'Arturia', description: '16 pad, 16 encoder e controllo data centrale.', columns: 10, rows: 20, aliases: ['BeatStep'], elements: [...row('ENC', 'knob', 1, 1, 16, 20), ...grid('PAD', 'pad', 3, 5, 4, 4, 36), el('DATA', 'knob', 'DATA', 18, 1, 1, 1, 'cc', 7)] },
  { id: 'korg-nanokontrol2', name: 'nanoKONTROL2', maker: 'Korg', description: '8 channel strip con knob, pulsanti e fader.', columns: 10, rows: 20, aliases: ['nanoKONTROL2', 'nanoKONTROL'], elements: [...row('KNOB', 'knob', 1, 1, 8, 16), ...row('S', 'button', 1, 3, 8, 32, 'noteon'), ...row('M', 'button', 1, 4, 8, 40, 'noteon'), ...row('R', 'button', 1, 5, 8, 48, 'noteon'), ...faders('F', 1, 6, 8, 0, 'vertical'), ...row('TR', 'button', 10, 1, 5, 60, 'noteon')] },
  { id: 'maschine-mikro-mk3', name: 'Maschine Mikro MK3', maker: 'Native Instruments', description: 'Griglia 4×4 pad, encoder e sezione trasporto/modalità.', columns: 10, rows: 20, aliases: ['Maschine Mikro MK3', 'Maschine Mikro'], elements: [...grid('PAD', 'pad', 8, 4, 4, 4, 36), ...row('ENC', 'knob', 8, 1, 4, 16), ...row('TR', 'button', 1, 9, 7, 80, 'noteon'), ...Array.from({ length: 8 }, (_, i) => el(`MODE-${i + 1}`, 'button', `MODE ${i + 1}`, 1, 1 + i, 1, 1, 'noteon', 90 + i))] }
];

function mod(n: number) { return n; }
function knobStart() { return 21; }

export function getPreset(id?: string) { return CONTROLLER_PRESETS.find(p => p.id === id) || CONTROLLER_PRESETS[0]; }
export function detectPreset(deviceName: string) {
  const name = deviceName.toLowerCase();
  return CONTROLLER_PRESETS.find(p => p.aliases.some(alias => name.includes(alias.toLowerCase())))?.id || '';
}
function arrangeElementsByKind(source: LayoutElement[], columns = 10, rows = 20): LayoutElement[] {
  // Controllers with knobs/faders use dedicated horizontal bands: knobs, faders,
  // sliders, pads, buttons, then keys. A row never mixes control kinds.
  const groups: ControlKind[][] = [['knob'], ['fader'], ['slider'], ['pad'], ['button'], ['key']];
  const arranged: LayoutElement[] = [];
  let y = 0;
  for (const group of groups) {
    const items = source.filter(item => group.includes(item.kind));
    if (!items.length) continue;
    let x = 0;
    let rowHeight = 0;
    for (const item of items) {
      let w = 1, h = 1;
      if (item.kind === 'knob') { w = 1; h = 1; }
      else if (item.kind === 'fader' || item.kind === 'slider') {
        if (item.orientation === 'horizontal') { w = 4; h = 1; }
        else { w = 1; h = 4; }
      } else if (item.kind === 'key') { w = 1; h = 2; }
      if (x + w > columns) {
        x = 0;
        y += Math.max(1, rowHeight);
        rowHeight = 0;
      }
      if (y + h > rows) {
        // Keep the layout valid even for unusually large preset inventories.
        // Compact keys/pads/buttons to one-cell elements before dropping anything.
        if (item.kind === 'key') { w = 1; h = 1; }
        if (y + h > rows) break;
      }
      arranged.push({ ...item, x, y, w, h });
      x += w;
      rowHeight = Math.max(rowHeight, h);
    }
    y += Math.max(1, rowHeight);
  }
  return arranged;
}

export function presetLayout(id: string): ControllerLayout {
  const p = getPreset(id);
  const hasRotariesOrSliders = p.elements.some(e => e.kind === 'knob' || e.kind === 'fader' || e.kind === 'slider');
  // Button-only devices (notably Launchpads) retain their physical matrix layout.
  const elements = hasRotariesOrSliders
    ? arrangeElementsByKind(p.elements, 10, 20)
    : p.elements.map(e => ({ ...e }));
  return { mode: 'preset', presetId: p.id, name: p.name, columns: 10, rows: 20, elements: elements.map(x => ({ ...x, id: `${p.id}:${x.id}` })) };
}
export function normalizeControllerLayout(layout?: ControllerLayout): ControllerLayout | undefined {
  if (!layout) return undefined;
  if (layout.mode === 'preset' && layout.presetId) return presetLayout(layout.presetId);
  if (layout.columns === 10 && layout.rows === 20) return layout;
  // Convert legacy 20x10 custom layouts to the new portrait 10x20 grid.
  const converted = layout.elements.map(item => {
    const w = Math.max(1, Math.min(10, Math.round(item.w / 2)));
    const h = Math.max(1, Math.min(20, Math.round(item.h * 2)));
    return {
      ...item,
      x: Math.max(0, Math.min(10 - w, Math.round(item.x / 2))),
      y: Math.max(0, Math.min(20 - h, Math.round(item.y * 2))),
      w,
      h
    };
  });
  let hasOverlap = false;
  for (let i = 0; i < converted.length && !hasOverlap; i++) {
    for (let j = i + 1; j < converted.length; j++) {
      const a = converted[i], b = converted[j];
      if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) { hasOverlap = true; break; }
    }
  }
  return { ...layout, columns: 10, rows: 20, elements: hasOverlap ? arrangeElementsByKind(layout.elements, 10, 20) : converted };
}

export function layoutForDevice(deviceName: string): ControllerLayout {
  const detected = detectPreset(deviceName);
  if (detected) return presetLayout(detected);
  return makeCustomLayout(deviceName || 'Controller MIDI', { pad: 8, button: 0, knob: 8, fader: 0, slider: 0, key: 0 }, 'vertical', 'horizontal');
}
export function makeCustomLayout(name: string, counts: Record<ControlKind, number>, faderOrientation: 'horizontal' | 'vertical', sliderOrientation: 'horizontal' | 'vertical'): ControllerLayout {
  const elements: LayoutElement[] = [];
  const types: ControlKind[] = ['knob', 'fader', 'slider', 'pad', 'button', 'key'];
  for (const kind of types) {
    for (let i = 0; i < Math.max(0, Math.min(80, counts[kind] || 0)); i++) {
      const midiType = kind === 'knob' || kind === 'fader' || kind === 'slider' ? 'cc' : 'noteon';
      const orientation = kind === 'fader' ? faderOrientation : kind === 'slider' ? sliderOrientation : undefined;
      const midiNumber = elements.filter(e => e.midiType === midiType).length;
      elements.push(el(`${kind}-${i + 1}`, kind, `${kind.toUpperCase()} ${i + 1}`, 0, 0, 1, 1, midiType, midiNumber, orientation));
    }
  }
  const arranged = arrangeElementsByKind(elements, 10, 20);
  return { mode: 'custom', name: name || 'Layout personalizzato', columns: 10, rows: 20, elements: arranged };
}
