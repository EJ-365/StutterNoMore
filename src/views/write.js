import { h, toast, esc, fmtTime } from '../lib/dom.js';
import { store, uid, markDone, logMinutes } from '../lib/store.js';
import { pageHead, btn, speakBtn } from '../lib/ui.js';
import { Recognizer, hasRecognition, speak, stopSpeaking, hasTTS } from '../lib/speech.js';

export function analyseWriting(text) {
  const tokens = text.match(/[\p{L}\p{N}']+/gu) || [];
  const doubles = [];
  for (let i = 1; i < tokens.length; i++) if (tokens[i].toLowerCase() === tokens[i - 1].toLowerCase() && !['had', 'that', 'very', 'bye', 'no', 'ha'].includes(tokens[i].toLowerCase())) doubles.push(tokens[i]);
  const stretched = tokens.filter((w) => /(\p{L})\1\1/u.test(w));
  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const avg = sentences.length ? Math.round(tokens.length / sentences.length) : 0;
  const unfinished = sentences.filter((s) => s.split(/\s+/).length <= 2).length;
  return { words: tokens.length, doubles, stretched, sentences: sentences.length, avg, unfinished };
}

export function highlight(text) {
  return esc(text).replace(/\b([\p{L}']+)(\s+)(\1)\b/giu, '<span class="mark-rep">$1$2$3</span>').replace(/([\p{L}]*(\p{L})\2\2[\p{L}]*)/gu, '<span class="mark-rep">$1</span>');
}

export function render(root) {
  let rec = null, timer = null, t0 = 0;
  const ta = h('textarea', { rows: 10, placeholder: 'Write freely. Don\'t stop to fix anything. Spelling and repeats don\'t matter here.', style: { fontSize: '1.1rem', minHeight: '240px' } });
  const timeEl = h('span', { class: 'small muted' }, '');
  const out = h('div', {});
  ta.addEventListener('input', () => { if (!t0) { t0 = performance.now(); timer = setInterval(() => (timeEl.textContent = fmtTime(performance.now() - t0) + ' writing'), 1000); } });
  const dictate = btn(hasRecognition ? 'Speak to type' : 'Speak to type (Chrome/Edge)', { icon: 'mic', disabled: !hasRecognition });
  dictate.onclick = () => {
    if (rec) { rec.stop(); rec = null; dictate.innerHTML = '<span>Speak to type</span>'; return; }
    rec = new Recognizer(store.get().profile.lang);
    rec.addEventListener('final', (e) => { ta.value += (ta.value && !ta.value.endsWith(' ') ? ' ' : '') + e.detail.trim(); });
    rec.start(); dictate.innerHTML = '<span>Stop dictation</span>';
  };
  const check = () => {
    const text = ta.value.trim();
    if (text.split(/\s+/).length < 5) return toast('Write at least a sentence first.');
    const a = analyseWriting(text);
    const mins = t0 ? (performance.now() - t0) / 60000 : 0;
    out.innerHTML = '';
    out.append(h('div', { class: 'card stack' }, h('h3', {}, 'Gentle check'),
      h('div', { class: 'grid g4' }, [[a.words, 'words'], [mins > 0.2 ? Math.round(a.words / mins) : '–', 'words per minute'], [a.doubles.length, 'doubled words'], [a.avg, 'words per sentence']].map(([v, l]) => h('div', { class: 'stat' }, h('b', {}, String(v)), h('span', {}, l)))),
      h('div', { style: { lineHeight: 1.7, fontSize: '1.05rem', whiteSpace: 'pre-wrap' }, html: highlight(text) }),
      h('p', { class: 'small muted' }, a.doubles.length || a.stretched.length ? 'Highlighted: repeated words and stretched letters. They are common when thoughts move faster than the hand, especially under stress. Read it back slowly, or have it read to you, to catch them.' : 'No doubled words or stretched letters found. Nice flow.'),
      h('div', { class: 'row' }, speakBtn('Read it back to me', () => text, { opts: () => ({ lang: store.get().profile.lang, rate: 0.9 }) }),
        btn('Save', { cls: 'primary', icon: 'check', onclick: () => { store.update((s) => s.writing.push({ id: uid(), date: new Date().toISOString(), words: a.words, doubles: a.doubles.length, wpm: mins > 0.2 ? Math.round(a.words / mins) : null })); logMinutes(mins); markDone('write'); toast('Saved'); } }))));
  };

  // Handwriting pad for slow, relaxed strokes.
  const pad = h('canvas', { class: 'pad', 'aria-label': 'Handwriting pad' });
  let drawing = false, strokes = 0, last = null;
  const ctx = () => pad.getContext('2d');
  const sizePad = () => { const r = pad.getBoundingClientRect(); pad.width = r.width * devicePixelRatio; pad.height = r.height * devicePixelRatio; const g = ctx(); g.scale(devicePixelRatio, devicePixelRatio); g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--line'); for (let y = 50; y < r.height; y += 50) { g.beginPath(); g.moveTo(10, y); g.lineTo(r.width - 10, y); g.stroke(); } g.font = '42px "Source Serif 4", serif'; g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--line'); g.fillText(guide, 16, 92); };
  const GUIDES = ['Slow and smooth', 'Hello, my name is', 'I take my time', 'easy flowing words'];
  let guide = GUIDES[0];
  const pos = (e) => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  pad.addEventListener('pointerdown', (e) => { drawing = true; strokes++; last = pos(e); pad.setPointerCapture(e.pointerId); });
  pad.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pos(e); const g = ctx(); g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink'); g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(...last); g.lineTo(...p); g.stroke(); last = p; });
  pad.addEventListener('pointerup', () => (drawing = false));

  root.append(pageHead('Write Flow', 'When stuttering shows up on paper too',
    'Many people who stutter say it affects their writing: repeated or missing words, avoiding words they find hard to say, or tension in the hand. Research has found writing differences in some groups of people who stutter, though not in everyone. This space helps you write without pressure.'),
    h('div', { class: 'grid g2' },
      h('div', { class: 'card stack' }, h('div', { class: 'row between' }, h('h3', {}, 'Free-write'), timeEl), ta,
        h('div', { class: 'row' }, btn('Check my writing', { cls: 'primary', icon: 'check', onclick: check }), dictate, btn('Clear', { cls: 'ghost', onclick: () => { ta.value = ''; out.innerHTML = ''; t0 = 0; clearInterval(timer); timeEl.textContent = ''; } }))),
      h('div', { class: 'card stack' }, h('h3', {}, 'Tips for writing calmly'), h('ul', { class: 'small' },
        h('li', {}, 'Write first, fix later. Editing while you write adds pressure.'),
        h('li', {}, 'Use "Speak to type" if your hand gets tense, or "Read it back" to hear mistakes your eyes skip.'),
        h('li', {}, 'Use the words you mean, even ones you avoid saying. Writing them is practice for saying them.'),
        h('li', {}, 'For hand tension: drop your shoulders, loosen your grip, breathe out, and write slowly on the pad below.'),
        h('li', {}, 'If writing problems are big or getting worse, ask a teacher, an occupational therapist or a speech-language therapist.')))),
    out,
    h('div', { class: 'card stack', style: { marginTop: '16px' } }, h('div', { class: 'row between' }, h('h3', {}, 'Relaxed handwriting pad'), h('div', { class: 'row' }, GUIDES.map((g) => h('button', { type: 'button', class: 'chip', onclick: () => { guide = g; sizePad(); } }, g)), btn('Clear', { cls: 'sm ghost', onclick: () => sizePad() }))),
      h('p', { class: 'small muted' }, 'Trace the faint words slowly with a finger, stylus or mouse. Loose grip, slow strokes, breathe out as you write.'), pad));
  requestAnimationFrame(sizePad);
  return () => { rec?.stop(); stopSpeaking(); clearInterval(timer); };
}
