'use strict';
// "What Pip runs on" in Settings: one tile a plan (Claude Code, Codex, OpenCode),
// with its state in a word, one sentence, and the button that fixes it.
// The words and states come from the main process (src/ai.js, planPanel); the
// layout follows the "Connecting a plan" screens (design handoff 2026-12-25).
//
// view() is pure, so a test can read what each state says.
(function (root) {
  const planWord = (p) => (p.planName ? p.short + ' ' + p.planName.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : p.short);
  const sentTo = (p) => (p.free ? 'Your question and screenshot go through ' + p.tool + ' to ' + p.company + '.' : 'Your question and screenshot go to ' + p.company + '.');

  // busy: '', 'install', 'update', 'signing' or 'testing'. others: the other plans that are ready.
  // -> { word, tone, dots, text, steps, buttons: [{ do, label, main }] }
  function view(p, { current, busy = '', others = [], mac = true } = {}) {
    const using = current === p.id, b = (act, label, main) => ({ do: act, label, main: Boolean(main && using) });
    const switchTo = using && others.length ? [b('other', 'Use another plan')] : [];
    const use = using ? [] : [b('use', 'Use this')];
    if (busy === 'signing') return { word: 'Signing in', dots: true, text: 'Finish in your browser, then come back.' + (mac ? ' If no page opened, use Terminal.' : ''), buttons: [...(mac ? [b('terminal-sign-in', 'Open Terminal instead')] : []), b('cancel', 'Cancel')] };
    if (busy === 'terminal-sign-in') return { word: 'Waiting', dots: true, text: 'Finish signing in with Terminal. This moves on by itself when you are signed in.', buttons: [b('terminal-sign-in', 'Open Terminal again'), b('cancel', 'Cancel')] };
    if (busy === 'install' && p.state === 'not_installed') return { word: 'Waiting', dots: true, text: mac ? 'Press Return in Terminal. This moves on by itself when ' + p.tool + ' is installed.' : 'Follow the steps on the page that opened. This moves on by itself when ' + p.tool + ' is installed.', buttons: [b('install', mac ? 'Open Terminal again' : 'Open the page again'), b('cancel', 'Cancel')] };
    if (busy === 'update') return { word: 'Updating', dots: true, text: mac ? 'Press Return in Terminal. When it says Done, press Test it.' : 'Follow the steps on the page that opened, then press Test it.', buttons: [b('test', 'Test it', true), b('update', mac ? 'Open Terminal again' : 'Open the page again')] };
    if (busy === 'testing') return { word: 'Testing', dots: true, text: 'Asking for one word.', buttons: [] };
    switch (p.state) {
      case 'off': return { word: 'Pip is off', text: 'Turn Pip on to use this.', buttons: [] };
      case 'not_installed': return { word: 'Not installed', text: p.needs + '. ' + sentTo(p), steps: using ? [mac ? 'Terminal opens with the official install command filled in.' : 'The official install page opens.', mac ? 'Press Return to run it.' : 'Follow its steps.', 'Come back here.'] : null, buttons: [b('install', 'Install ' + p.tool, true), ...switchTo] };
      case 'signed_out': {
        const ranOut = p.error === 'cli_not_logged_in';
        return { word: ranOut ? 'Signed out' : 'Not signed in', tone: ranOut ? 'bad' : '', text: ranOut ? 'Your ' + p.short + ' sign-in ran out. Sign in again to keep going.' : p.tool + ' is installed. Sign in with your ' + p.short + ' account in your browser. Just Click never sees your password.', buttons: [b('sign-in', ranOut ? 'Sign in again' : 'Sign in', true), ...switchTo] };
      }
      case 'limit': return { word: 'Limit reached', tone: 'warn', text: (p.free ? 'The free models are used up for now.' : 'You’ve used up your plan for now.') + (p.resetLine ? ' ' + p.resetLine : '') + ' Reminders and opening apps still work.', buttons: [...switchTo, b('test', 'Try again')] };
      case 'needs_update': return { word: 'Needs an update', tone: 'bad', text: 'This version is too old for Just Click.' + (mac ? ' Updating opens Terminal, same as installing.' : ''), buttons: [b('update', 'Update ' + p.tool, true), ...switchTo] };
      case 'failed': {
        // What is wrong, then what to do. An update helps only when the tool itself will not start.
        const known = { cli_too_new: 'Your ' + p.tool + ' is newer than this Just Click can use. Update Just Click, or use another plan.',
          no_free_model: 'None of the free models that keep your questions private are available right now. Try again later, or use another plan.',
          cli_offline: 'It could not reach the internet. Check your connection, then try again.' }[p.error];
        return { word: 'Not working', tone: 'bad', text: known || p.tool + ' is installed, but it did not start. Try again. If that does not help, update it.' + (mac ? ' Updating opens Terminal.' : ''),
          buttons: [b('test', 'Try again', true), ...(known ? [] : [b('update', 'Update ' + p.tool)]), ...switchTo] };
      }
      default: return { word: 'Ready', tone: 'ok', text: using ? (p.free ? 'Pip is using ' + p.tool + '’s free models. They change, and they have limits.' : 'Pip is using your ' + planWord(p) + ' plan.') : (p.free ? p.needs + '. ' : '') + sentTo(p), buttons: [b('test', 'Test it'), ...use] };
    }
  }

  const ICON = { ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', bad: '<path d="M12 4l9 16H3zM12 10v4.5M12 17.3v.2"/>' };
  ICON.warn = ICON.bad;
  const icon = (tone) => (ICON[tone] ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[tone] + '</svg>' : '');

  function mount({ list, api, run, esc, mac }) {
    let panel = { current: '', plans: [] }, choosing = '', seq = 0, poll = null;
    const busy = {}, notes = {}, WAIT_MS = 15 * 60000;
    let waitUntil = 0;

    function paint() {
      const focus = list.contains(document.activeElement) ? [document.activeElement.dataset.plan, document.activeElement.dataset.do] : null;
      list.innerHTML = panel.plans.map((p) => {
        const using = p.id === panel.current, others = panel.plans.filter((o) => o.id !== p.id && o.state === 'ready');
        const v = view(p, { current: panel.current, busy: busy[p.id], others, mac });
        const chooser = choosing === p.id && others.length ? '<fieldset class="plan-choose"><legend>Pip will send your questions and screenshots to a different company.</legend>' +
          others.map((o, i) => '<label><input type="radio" name="other-plan" value="' + o.id + '"' + (i ? '' : ' checked') + '><span><strong>' + esc(o.title) + '</strong><small>Sent to ' + esc(o.company) + '</small></span></label>').join('') +
          '<div class="plan-buttons"><button type="button" class="primary" data-plan="' + p.id + '" data-do="switch">Switch</button><button type="button" class="quiet" data-plan="' + p.id + '" data-do="stay">Stay on ' + esc(p.short) + '</button></div></fieldset>' : '';
        return '<article class="plan-tile' + (using ? ' using' : '') + '" aria-label="' + esc(p.title) + (using ? ', in use' : '') + '"><div class="plan-head"><strong>' + esc(p.title) + '</strong>' +
          '<span class="plan-word ' + (v.tone || '') + '" role="status">' + (v.dots ? '<span class="plan-dots" aria-hidden="true"><i></i><i></i><i></i></span>' : icon(v.tone)) + esc(v.word) + '</span></div>' +
          '<p>' + esc(v.text) + '</p>' + (v.steps ? '<ol>' + v.steps.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol>' : '') +
          (notes[p.id] && p.state !== 'off' ? '<p class="plan-said" role="status">' + esc(notes[p.id]) + '</p>' : '') +
          (chooser || (v.buttons.length ? '<div class="plan-buttons">' + v.buttons.map((x) => '<button type="button" class="' + (x.main ? 'primary' : 'quiet') + '" data-plan="' + p.id + '" data-do="' + x.do + '">' + esc(x.label) + '</button>').join('') + '</div>' : '')) + '</article>';
      }).join('');
      if (focus) { const again = list.querySelector('[data-plan="' + focus[0] + '"][data-do="' + focus[1] + '"]') || list.querySelector('[data-plan="' + focus[0] + '"]'); if (again) again.focus(); }
    }

    async function refresh() {
      const mine = ++seq, next = await api.plans();
      if (mine !== seq) return;
      panel = next;
      for (const p of panel.plans) {
        if (busy[p.id] === 'install' && p.state !== 'not_installed') busy[p.id] = '';
        if (busy[p.id] === 'terminal-sign-in' && p.state === 'ready') busy[p.id] = '';
      }
      paint();
      const waiting = Object.values(busy).some((x) => x === 'install' || x === 'terminal-sign-in');
      clearTimeout(poll);
      if (waiting && Date.now() < waitUntil) poll = setTimeout(() => refresh().catch(() => {}), 3000);
    }

    async function test(id) {
      notes[id] = ''; busy[id] = 'testing'; paint();
      try {
        const r = await api.planTest(id);
        notes[id] = r.ok ? 'It answered in ' + (r.ms / 1000).toFixed(1) + ' s.' : (r.message || 'It did not answer.');
      } finally { busy[id] = ''; await refresh(); }
      // The tile already says it in its own words.
      const p = panel.plans.find((x) => x.id === id);
      if (p && p.state !== 'ready') { notes[id] = ''; paint(); }
    }
    async function terminal(id, what, wait) {
      notes[id] = ''; await api.planTerminal(id, what);
      busy[id] = wait; waitUntil = Date.now() + WAIT_MS; paint(); await refresh();
    }
    const acts = {
      use: async (id) => { panel = await api.planUse(id); notes[id] = ''; paint(); },
      test,
      install: (id) => terminal(id, 'install', 'install'),
      update: (id) => terminal(id, 'update', 'update'),
      'terminal-sign-in': (id) => terminal(id, 'signIn', 'terminal-sign-in'),
      'sign-in': async (id) => {
        notes[id] = ''; busy[id] = 'signing'; paint();
        let r;
        try { r = await api.planSignIn(id); }
        finally { if (busy[id] === 'signing') busy[id] = ''; await refresh(); }
        if (!r.ok && !r.canceled) { notes[id] = r.message; paint(); }
      },
      cancel: async (id) => { busy[id] = ''; await api.planSignInCancel(id); await refresh(); },
      other: async (id) => { choosing = id; paint(); const first = list.querySelector('.plan-choose input'); if (first) first.focus(); },
      stay: async () => { choosing = ''; paint(); },
      switch: async () => { const pick = list.querySelector('.plan-choose input:checked'); choosing = ''; if (pick) await acts.use(pick.value); },
    };
    list.addEventListener('click', (e) => {
      const button = e.target.closest('button[data-do]');
      if (button) run(() => acts[button.dataset.do](button.dataset.plan), button);
    });
    return { refresh, stopWaiting: () => clearTimeout(poll) };
  }

  const out = { view, mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.JustClickPlans = out;
})(typeof window !== 'undefined' ? window : globalThis);
