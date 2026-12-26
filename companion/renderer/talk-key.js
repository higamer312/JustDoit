// The keys that call Pip: reading them off the keyboard and checking them. One file for the
// overlay (the intro's "Use other keys"), the dashboard (Settings) and the main process.
//
// Why a Mac checks more: Pip's keys work in every app, so a pair that already means something
// takes it away everywhere. Command+C as a talk key would end copying.
(function (root) {
  const MOD_NAMES = { control: 'Control', ctrl: 'Control', alt: 'Alt', option: 'Alt', shift: 'Shift', command: 'CommandOrControl', cmd: 'CommandOrControl', meta: 'CommandOrControl', commandorcontrol: 'CommandOrControl', cmdorctrl: 'CommandOrControl' };
  const ORDER = ['CommandOrControl', 'Control', 'Alt', 'Shift'];

  // 'Option + shift+space' -> 'Alt+Shift+Space'. One order, so two spellings of the same keys are equal.
  function normalize(accelerator) {
    const mods = new Set(), keys = [];
    for (const part of String(accelerator || '').split('+').map((p) => p.trim()).filter(Boolean)) {
      const mod = MOD_NAMES[part.toLowerCase()];
      if (mod) mods.add(mod);
      else keys.push(/^space$/i.test(part) ? 'Space' : part.length === 1 || /^f\d+$/i.test(part) ? part.toUpperCase() : part);
    }
    return ORDER.filter((m) => mods.has(m)).concat(keys).join('+');
  }

  // A key press -> { accelerator }, { waiting: true } while only modifiers are down, or { error }.
  // The key is read by its place (event.code): with Option held a Mac types another letter.
  function fromEvent(e, mac) {
    const mods = [];
    if (mac ? e.metaKey : e.ctrlKey) mods.push('CommandOrControl');
    if (mac && e.ctrlKey) mods.push('Control');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    const code = String(e.code || '');
    if (/^(?:Control|Alt|Shift|Meta|OS)(?:Left|Right)?$/.test(code) || ['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return { waiting: true };
    const m = /^(?:Key([A-Z])|Digit([0-9])|(F(?:[1-9]|1[0-9]|2[0-4]))|(Space))$/.exec(code);
    if (!m) return { error: 'End with a letter, a number, Space or a function key.' };
    return { accelerator: normalize(mods.concat(m[1] || m[2] || m[3] || m[4]).join('+')) };
  }

  // Apple's own (support.apple.com/102650), taken by Pip in every app if they were allowed.
  const MAC_TAKEN = {
    'CommandOrControl+Alt+Space': 'Finder search',
    'CommandOrControl+Control+Space': 'the emoji picker',
    'CommandOrControl+Shift+Space': 'Siri on newer Macs',
    'CommandOrControl+Shift+3': 'screenshots', 'CommandOrControl+Shift+4': 'screenshots', 'CommandOrControl+Shift+5': 'screenshots',
    'CommandOrControl+Alt+Shift+Q': 'logging out', 'CommandOrControl+Shift+Q': 'logging out', 'CommandOrControl+Control+Q': 'locking the screen',
    'CommandOrControl+Alt+D': 'hiding the Dock', 'CommandOrControl+Control+F': 'full screen',
    'CommandOrControl+Shift+T': 'reopening a closed tab', 'CommandOrControl+Shift+Z': 'Redo', 'CommandOrControl+Alt+Shift+V': 'pasting plain text', 'CommandOrControl+Shift+V': 'pasting plain text',
  };
  // Allowed, with a word about who it gets in the way of.
  const MAC_WARN = { 'Alt+Shift+Space': 'Gemini uses these keys too, to open its chat.', 'Control+Alt+Space': 'Macs also use these keys to switch keyboard language, and VoiceOver uses them to click.' };

  // { ok, error?, warn? }. Windows has its own rules in companion/index.js, so only a Mac is checked here.
  function check(accelerator, mac) {
    if (!mac) return { ok: true };
    const accel = normalize(accelerator), parts = accel.split('+'), key = parts[parts.length - 1];
    const mods = parts.slice(0, -1).filter((p) => ORDER.includes(p));
    if (!key || ORDER.includes(key)) return { ok: false, error: 'Add a letter, a number or Space to those keys.' };
    if (mods.length < 2 && !(mods.length && /^F\d+$/.test(key))) return { ok: false, error: 'Hold two of Control, Option, Shift and Command, then add a key. One alone gets in the way of typing.' };
    if (MAC_TAKEN[accel]) return { ok: false, error: 'Your Mac already uses those for ' + MAC_TAKEN[accel] + '. Try others.' };
    return MAC_WARN[accel] ? { ok: true, warn: MAC_WARN[accel] } : { ok: true };
  }

  // 'Alt+Shift+Space' -> 'Option, Shift and Space', for a sentence.
  function words(accelerator, mac) {
    const names = String(accelerator || '').split('+').map((p) => p.trim()).filter(Boolean)
      .map((p) => (p === 'CommandOrControl' ? (mac ? 'Command' : 'Ctrl') : p === 'Control' ? (mac ? 'Control' : 'Ctrl') : p === 'Alt' && mac ? 'Option' : p));
    return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  const api = { normalize, fromEvent, check, words };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NusTalkKey = api;
})(typeof window !== 'undefined' ? window : globalThis);
