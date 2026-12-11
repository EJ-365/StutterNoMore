import { h, toast, esc } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { store, uid, logMinutes } from '../lib/store.js';
import { pageHead, btn, speakBtn } from '../lib/ui.js';
import { metronome } from '../lib/drills.js';
import { speak, hasTTS } from '../lib/speech.js';

const CARD_PRESETS = [
  'I stutter. Please be patient, I will get there.',
  'Could I have a coffee, please?',
  'One ticket to the city centre, please.',
  'I have an appointment. My name is ___.',
  'Please don\'t finish my sentences. Thank you!',
];

export function render(root) {
  let aaf = null;
  const stopAAF = () => { if (!aaf) return; aaf.stream.getTracks().forEach((t) => t.stop()); aaf.ctx.close(); logMinutes((performance.now() - aaf.t0) / 60000); aaf = null; aafBtn.innerHTML = icon('play', 18) + '<span>Start echo</span>'; };
  const p = { delay: 75, ratio: 1, gain: 1 };
  const out = {};
  const slider = (k, label, min, max, step, fmt) => { out[k] = h('b', {}, fmt(p[k])); return h('div', { class: 'field' }, h('label', {}, label, ' ', out[k]), h('input', { type: 'range', min, max, step, value: p[k], oninput: (e) => { p[k] = +e.target.value; out[k].textContent = fmt(p[k]); if (aaf) aaf.node.parameters.get(k).value = k === 'delay' ? p[k] / 1000 : p[k]; } })); };
  const aafBtn = btn('Start echo', { cls: 'primary', icon: 'play', onclick: async () => {
    if (aaf) return stopAAF();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, latency: 0 } });
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      await ctx.audioWorklet.addModule('./aaf-worklet.js');
      const node = new AudioWorkletNode(ctx, 'aaf');
      node.parameters.get('delay').value = p.delay / 1000; node.parameters.get('ratio').value = p.ratio; node.parameters.get('gain').value = p.gain;
      ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination);
      aaf = { stream, ctx, node, t0: performance.now() };
      aafBtn.innerHTML = icon('stop', 18) + '<span>Stop echo</span>';
    } catch (e) { toast('Could not start: ' + e.message); }
  } });

  const met = metronome({ bpm: 80 });

  // Communication cards
  const cards = () => store.get().cards || [];
  const cardList = h('div', { class: 'row' });
  const showCard = (t) => { const c = h('div', { class: 'fullcard', role: 'dialog', onclick: () => c.remove() }, h('div', {}, h('p', {}, t), h('small', {}, 'Tap anywhere to close'))); document.body.append(c); };
  const drawCards = () => { cardList.innerHTML = ''; [...CARD_PRESETS, ...cards().map((c) => c.text)].forEach((t, i) => cardList.append(h('span', { class: 'chip', style: { cursor: 'pointer' } }, h('span', { onclick: () => showCard(t) }, t.length > 34 ? t.slice(0, 32) + '…' : t), i >= CARD_PRESETS.length ? h('button', { class: 'btn sm ghost', style: { padding: '0 4px' }, 'aria-label': 'Delete card', onclick: () => { store.update((s) => (s.cards = cards().filter((c) => c.text !== t))); drawCards(); } }, '×') : null))); };
  const cardInput = h('input', { type: 'text', placeholder: 'Write your own card…', maxlength: 140 });

  // Phone script
  const f = { name: store.get().profile.name || '', who: '', why: '', details: '' };
  const scriptOut = h('div', { class: 'prompter', style: { fontSize: '1.2rem', padding: '12px 0', maxHeight: 'none' } });
  const buildScript = () => { scriptOut.innerHTML = esc(`Hello${f.who ? ', is this ' + f.who : ''}? / My name is ${f.name || '___'}. / I'm calling ${f.why ? 'about ' + f.why : 'because ___'}. / ${f.details ? f.details + ' / ' : ''}Just so you know, I stutter, so please give me a moment if I pause. / Thank you for your help.`).replace(/ \/ /g, ' <span class="slash">/</span> '); };
  const inp = (k, label, ph) => h('div', { class: 'field' }, h('label', {}, label), h('input', { type: 'text', value: f[k], placeholder: ph, oninput: (e) => { f[k] = e.target.value; buildScript(); } }));

  root.append(pageHead('Everyday Tools', 'Help for real-life moments', 'Small tools to use before or during the moments that matter.'),
    h('div', { class: 'grid g2' },
      h('div', { class: 'card stack' }, h('h3', {}, 'Echo feedback (DAF / FAF)'),
        h('p', { class: 'small' }, 'Hear your own voice slightly delayed or pitch-shifted through headphones. For many people who stutter this reduces stuttering while it is on, especially when reading aloud. Effects vary a lot between people and often fade over time, so treat it as a practice aid.'),
        h('div', { class: 'note' }, 'Wear headphones, or you will get feedback squeal. Start with the volume low.'),
        slider('delay', 'Delay:', 0, 250, 5, (v) => v + ' ms'), slider('ratio', 'Pitch shift:', 0.8, 1.2, 0.01, (v) => (v === 1 ? 'none' : (v > 1 ? '+' : '') + Math.round((v - 1) * 100) + '%')), slider('gain', 'Volume:', 0, 2, 0.05, (v) => Math.round(v * 100) + '%'),
        h('div', { class: 'row' }, aafBtn, h('a', { class: 'btn ghost', href: '#/read' }, 'Open a passage to read'))),
      h('div', { class: 'card stack' }, h('h3', {}, 'Pacing metronome'), h('p', { class: 'small' }, 'Say one syllable per beat for syllable-timed practice, or one word per beat to slow down before a call.'), met.el),
      h('div', { class: 'card stack' }, h('h3', {}, 'Communication cards'), h('p', { class: 'small' }, 'Show a big card on your phone when speaking feels too hard today. Using a card is not failure; it is getting what you need.'), cardList,
        h('div', { class: 'row' }, h('div', { style: { flex: 1 } }, cardInput), btn('Add', { icon: 'plus', onclick: () => { if (!cardInput.value.trim()) return; store.update((s) => { s.cards = [...(s.cards || []), { id: uid(), text: cardInput.value.trim() }]; }); cardInput.value = ''; drawCards(); } }))),
      h('div', { class: 'card stack' }, h('h3', {}, 'Phone call script'),
        inp('name', 'Your name', ''), inp('who', 'Who are you calling? (optional)', 'e.g. the dental clinic'), inp('why', 'What is it about?', 'e.g. booking a check-up'), inp('details', 'Key details', 'e.g. I am free Tuesday or Thursday afternoon.'),
        scriptOut, h('div', { class: 'row' }, speakBtn('Hear it', () => scriptOut.textContent.replace(/\//g, ','), { opts: { rate: 0.9 } }), h('a', { class: 'btn', href: '#/scenarios/phone', html: icon('phone', 18) + '<span>Rehearse a call</span>' })))));
  drawCards(); buildScript();
  return () => { stopAAF(); met.stop(); };
}
