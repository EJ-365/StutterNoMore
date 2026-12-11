import { h, toast } from '../lib/dom.js';
import { store } from '../lib/store.js';
import { pageHead, btn, modal, speakBtn } from '../lib/ui.js';
import { voices, speak, hasTTS, hasRecognition } from '../lib/speech.js';
import { LANGS } from '../data/passages.js';
import { applySettings } from '../main.js';

export function render(root) {
  const S = () => store.get().settings;
  const P = () => store.get().profile;
  const set = (k, v) => { store.update((s) => (s.settings[k] = v)); applySettings(); };
  const setP = (k, v) => { store.update((s) => (s.profile[k] = v)); applySettings(); };
  const toggle = (k, label, hint) => h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: !!S()[k], onchange: (e) => set(k, e.target.checked) }), h('span', {}, h('b', {}, label), hint ? h('small', { class: 'muted' }, hint) : null));
  const select = (value, opts, onchange) => h('select', { onchange: (e) => onchange(e.target.value) }, opts.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  const field = (label, el, hint) => h('div', { class: 'field' }, h('label', {}, label), el, hint ? h('small', { class: 'muted' }, hint) : null);

  const voiceSel = h('select', { onchange: (e) => set('voice', e.target.value) });
  const fillVoices = () => { const lang = P().lang.split('-')[0]; const list = voices().filter((v) => v.lang.startsWith(lang)); voiceSel.innerHTML = ''; voiceSel.append(h('option', { value: '' }, 'Automatic'), ...list.map((v) => h('option', { value: v.name, selected: v.name === S().voice }, `${v.name} (${v.lang})`))); };
  if (hasTTS) speechSynthesis.addEventListener?.('voiceschanged', fillVoices);
  const rateOut = h('b', {}, S().ttsRate + '×');

  const fileIn = h('input', { type: 'file', accept: 'application/json', style: { display: 'none' }, onchange: async (e) => { try { store.importJSON(await e.target.files[0].text()); applySettings(); toast('Data imported.'); location.reload(); } catch { toast('That file could not be read.'); } } });

  root.append(pageHead('Settings', 'Make it yours', 'Everything here is saved in this browser only.'),
    h('div', { class: 'grid g2' },
      h('div', { class: 'card stack' }, h('h3', {}, 'You'),
        field('Name or nickname', h('input', { type: 'text', value: P().name, maxlength: 40, onchange: (e) => setP('name', e.target.value.trim()) })),
        field('Who is using the app', select(P().age, [['kid', 'Child (with a grown-up)'], ['teen', 'Teen'], ['adult', 'Adult'], ['senior', 'Senior'], ['parent', 'Parent or carer']], (v) => setP('age', v)), 'Changes your daily plan and suggested passages. Seniors get large text.'),
        field('Speaking language', select(P().lang, LANGS.map((l) => [l.speech, l.label]), (v) => { setP('lang', v); fillVoices(); }), 'Used for live captions, read-aloud voices and passages.'),
        h('a', { class: 'btn ghost', href: '#/welcome' }, 'Redo setup & goals')),
      h('div', { class: 'card stack' }, h('h3', {}, 'Look & feel'),
        field('Theme', select(S().theme, [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match my device']], (v) => set('theme', v))),
        toggle('largeText', 'Large text', 'Bigger text everywhere.'),
        toggle('contrast', 'High contrast', 'Stronger colours and borders.'),
        toggle('reduceMotion', 'Reduce motion', 'Calmer animations.')),
      h('div', { class: 'card stack' }, h('h3', {}, 'Speech coaching'),
        field('Detection sensitivity', select(S().sensitivity, [['low', 'Low: fewer flags, may miss some'], ['normal', 'Normal'], ['high', 'High: catches more, more false flags']], (v) => set('sensitivity', v)), 'Use Low in a noisy room.'),
        toggle('cues', 'Live coaching cues', 'Show a short tip when a moment is detected.'),
        toggle('cueSound', 'Soft sound with cues', 'A quiet tone instead of only on-screen text.'),
        toggle('useTranscript', 'Live captions', hasRecognition ? 'Uses your browser\'s speech service. In Chrome this may send audio to Google.' : 'Not supported in this browser. Voice and face detection still work.')),
      h('div', { class: 'card stack' }, h('h3', {}, 'Read-aloud voice'),
        hasTTS ? [field('Voice', voiceSel), field('Speed', h('div', { class: 'row' }, h('input', { type: 'range', min: 0.5, max: 1.3, step: 0.05, value: S().ttsRate, oninput: (e) => { set('ttsRate', +e.target.value); rateOut.textContent = e.target.value + '×'; } }), rateOut)),
          speakBtn('Test voice', () => 'Hello. Take your time. There is no rush.')] : h('p', { class: 'small muted' }, 'This browser has no read-aloud voices.')),
      h('div', { class: 'card stack' }, h('h3', {}, 'Your data'),
        h('p', { class: 'small' }, 'Back up your progress or move it to another device. Clearing your browser data also deletes it.'),
        h('div', { class: 'row' },
          btn('Export backup', { icon: 'download', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([store.exportJSON()], { type: 'application/json' })), download: `stutternomore-backup-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); } }),
          btn('Import backup', { icon: 'upload', onclick: () => fileIn.click() }), fileIn),
        btn('Delete everything', { cls: 'danger', icon: 'trash', onclick: () => {
          const m = modal(h('div', { class: 'stack' }, h('h3', {}, 'Delete all data?'), h('p', {}, 'This removes your profile, sessions, check-ups, words, journal and everything else from this browser. It cannot be undone.'),
            h('div', { class: 'row' }, btn('Cancel', { onclick: () => m() }), btn('Delete everything', { cls: 'danger', onclick: () => { store.reset(); location.hash = '#/welcome'; location.reload(); } }))));
        } }))));
  fillVoices();
}
