import { h, esc, toast, textSyllables } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { store, markDone } from '../lib/store.js';
import { pageHead, btn } from '../lib/ui.js';
import { createCoach, renderSummary } from '../lib/coach.js';
import { MOMENT } from '../lib/engine.js';
import { speak, stopSpeaking, hasTTS, hasRecognition } from '../lib/speech.js';
import { PASSAGES, AUDIENCES, LANGS } from '../data/passages.js';

const norm = (w) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñç']/g, '');

export function phraseText(text, max = 6) {
  const out = [];
  for (const sentence of text.split(/(?<=[.!?;:])\s+/)) {
    const parts = sentence.split(/(?<=,)\s+/);
    for (const p of parts) {
      const w = p.split(/\s+/);
      for (let i = 0; i < w.length; i += max) out.push(w.slice(i, i + max).join(' '));
    }
  }
  return out.join(' / ');
}

export function render(root, [id]) {
  const P = store.get().profile;
  const langId = LANGS.find((l) => l.speech === P.lang)?.id || 'en';
  const f = { aud: P.age === 'kid' ? 'kids' : P.age === 'teen' ? 'teens' : P.age === 'senior' ? 'seniors' : 'all', lang: langId };
  let cleanup = null;
  root.append(pageHead('Reading Lab', 'Read aloud with a coach beside you',
    'Reading is the safest place to practise techniques. Listen first, read along with a voice (choral reading makes most people more fluent), then read on your own.'));
  const body = h('div', {});
  root.append(body);

  const list = () => {
    cleanup?.(); cleanup = null;
    body.innerHTML = '';
    const grid = h('div', { class: 'grid g3' });
    const draw = () => {
      grid.innerHTML = '';
      const items = PASSAGES.filter((p) => (f.aud === 'all' || p.audience === f.aud) && (f.lang === 'all' || p.lang === f.lang));
      if (!items.length) grid.append(h('div', { class: 'empty', style: { gridColumn: '1/-1' } }, 'No passages for this filter yet. Try another language or audience.'));
      for (const p of items) {
        grid.append(h('a', { class: 'card tile', href: '#/read/' + p.id },
          h('div', { class: 'row between' }, h('span', { class: 'tag' }, AUDIENCES.find((a) => a.id === p.audience)?.label), h('span', { class: 'small muted' }, '●'.repeat(p.level) + '○'.repeat(Math.max(0, 3 - p.level)))),
          h('h3', { style: { marginTop: '10px' } }, p.title),
          h('p', { class: 'small muted', style: { margin: 0 } }, p.focus + ' · ' + p.text.split(/\s+/).length + ' words')));
      }
    };
    const chips = (arr, key) => h('div', { class: 'row' }, arr.map(([v, l]) => h('button', { type: 'button', class: 'chip' + (f[key] === v ? ' on' : ''), onclick: (e) => { f[key] = v; [...e.target.parentNode.children].forEach((c) => c.classList.remove('on')); e.target.classList.add('on'); draw(); } }, l)));
    const custom = h('textarea', { placeholder: 'Paste anything here: a speech, a school text, your lines for a meeting…', rows: 4 });
    body.append(
      h('div', { class: 'card stack' },
        chips([['all', 'All ages'], ...AUDIENCES.map((a) => [a.id, a.label])], 'aud'),
        chips([['all', 'All languages'], ...LANGS.map((l) => [l.id, l.label])], 'lang')),
      h('div', { style: { marginTop: '16px' } }, grid),
      h('div', { class: 'card stack', style: { marginTop: '16px' } }, h('h3', {}, 'Bring your own text'), custom,
        btn('Practise this text', { icon: 'read', onclick: () => { const t = custom.value.trim(); if (t.split(/\s+/).length < 3) return toast('Paste at least a sentence.'); reader({ id: 'custom', title: 'Your text', text: t, lang: langId, audience: 'adults', level: 2, focus: 'Your own words' }); } })));
    draw();
  };

  const reader = (p) => {
    cleanup?.(); cleanup = null;
    body.innerHTML = '';
    const speechLang = LANGS.find((l) => l.id === p.lang)?.speech || P.lang;
    let phrased = false, big = false, coach = null, running = false, choral = false;
    const prompter = h('div', { class: 'card prompter' });
    let words = [], wordEls = [], pointer = 0;
    const build = () => {
      const txt = phrased ? phraseText(p.text) : p.text;
      prompter.innerHTML = '';
      words = []; wordEls = [];
      txt.split(/\s+/).forEach((w) => {
        if (w === '/') { prompter.append(h('span', { class: 'slash' }, '/'), ' '); return; }
        const el = h('span', { class: 'w', title: 'Tap to hear this word' }, w);
        const idx = words.length;
        el.onclick = () => hasTTS && speak(w.replace(/[^\p{L}\p{N}']/gu, ''), { lang: speechLang, rate: store.get().settings.ttsRate });
        words.push(norm(w)); wordEls.push(el);
        prompter.append(el, ' ');
        el.dataset.i = idx;
      });
      prompter.classList.toggle('big', big);
      paint();
    };
    const paint = () => wordEls.forEach((el, i) => { el.classList.toggle('read', i < pointer); el.classList.toggle('now', i === pointer); });
    const track = (eng) => {
      const heard = (eng.transcript + ' ' + eng.interim).split(/\s+/).map(norm).filter(Boolean);
      let ptr = 0;
      for (const w of heard) {
        for (let j = ptr; j < Math.min(words.length, ptr + 6); j++) if (words[j] === w || (w.length > 3 && words[j].startsWith(w.slice(0, 4)))) { ptr = j + 1; break; }
      }
      if (ptr > pointer) { pointer = ptr; paint(); wordEls[pointer]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
      if (pointer >= words.length && running) { toast('You reached the end. Nice work!'); }
    };
    // Without a transcript, step through words with the voice's syllable rhythm.
    let lastPeaks = 0;
    const rhythm = (eng) => {
      if (eng.rec) return;
      const n = eng.voice.syllables || 0;
      if (n > lastPeaks) { const add = n - lastPeaks; lastPeaks = n; let syl = 0; while (syl < add && pointer < words.length) { syl += Math.max(1, textSyllables(words[pointer])); pointer++; } paint(); wordEls[pointer]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    };

    const listen = () => {
      if (!hasTTS) return toast('This browser has no read-aloud voice.');
      stopSpeaking(); pointer = 0; paint();
      const my = ++listenSeq;
      listening = true; listenBtn.innerHTML = icon('stop', 18) + '<span>Stop voice</span>';
      const offsets = []; let pos = 0;
      p.text.split(/\s+/).forEach((w) => { offsets.push(pos); pos += w.length + 1; });
      speak(p.text, { lang: speechLang, rate: choral ? Math.min(0.85, store.get().settings.ttsRate) : store.get().settings.ttsRate,
        onboundary: (e) => { if (phrased) return; let i = offsets.findIndex((o) => o > e.charIndex) - 1; if (i < 0) i = offsets.length - 1; pointer = i; paint(); },
        onend: () => { if (my !== listenSeq) return; resetListen(); if (!phrased) { pointer = words.length; paint(); } } });
    };

    const startBtn = btn('Read with coach', { cls: 'primary big', icon: 'mic' });
    const choralBtn = btn('Read along with a voice', { icon: 'speaker', title: 'Choral reading: you and the voice read together' });
    let listening = false, listenSeq = 0;
    const resetListen = () => { listening = false; listenBtn.innerHTML = icon('play', 18) + '<span>Listen first</span>'; };
    const listenBtn = btn('Listen first', { icon: 'play', onclick: () => { if (listening) { listenSeq++; stopSpeaking(); return resetListen(); } choral = false; listen(); } });
    choralBtn.onclick = async () => { choral = true; if (!running) await startBtn.onclick(); listen(); };
    const camOn = { v: false };
    const tog = (label, get, set) => h('label', { class: 'chip' + (get() ? ' on' : '') }, h('input', { type: 'checkbox', checked: get(), style: { display: 'none' }, onchange: (e) => { set(e.target.checked); e.target.parentNode.classList.toggle('on', e.target.checked); build(); } }), label);
    const toolbar = h('div', { class: 'row' },
      tog('Phrase marks /', () => phrased, (v) => (phrased = v)),
      tog('Large text', () => big, (v) => (big = v)),
      tog('Camera', () => camOn.v, (v) => (camOn.v = v)));
    const side = h('div', { class: 'stack' });
    startBtn.onclick = async () => {
      if (!running) {
        pointer = 0; lastPeaks = 0; paint();
        coach = createCoach({ camera: camOn.v, mode: 'reading', showMoments: true,
          onTranscript: track, onTick: rhythm,
          onMoment: (m) => { if (MOMENT[m.type].kind === 'stutter') wordEls[Math.max(0, pointer - 1)]?.classList.add('st'); } });
        side.innerHTML = '';
        side.append(camOn.v ? coach.stage : '', coach.panel, coach.statusEl);
        startBtn.disabled = true;
        try { await coach.start(); running = true; startBtn.innerHTML = '<span>Finish</span>'; startBtn.className = 'btn warn big'; }
        catch (e) { toast('Microphone blocked: allow it in the address bar.'); }
        startBtn.disabled = false;
      } else {
        running = false; stopSpeaking();
        const res = await coach.stop();
        markDone('read');
        const covered = Math.round((pointer / Math.max(1, words.length)) * 100);
        const mins = res.sum.durationMs / 60000;
        const extra = h('div', { class: 'card flat row', style: { gap: '28px' } },
          h('div', { class: 'stat' }, h('b', {}, covered + '%'), h('span', {}, 'of the passage tracked')),
          h('div', { class: 'stat' }, h('b', {}, mins > 0.1 ? Math.round(Math.min(pointer, words.length) / mins) : '–'), h('span', {}, 'words per minute')),
          h('div', { class: 'small muted', style: { maxWidth: '360px' } }, 'Typical adult reading pace is roughly 150–190 words per minute. Slower, smooth reading is a great practice target.'));
        res.sum.passage = p.id; res.sum.title = p.title;
        body.innerHTML = '';
        body.append(renderSummary(res, { title: 'Reading: ' + p.title, extra, onDone: () => reader(p) }));
      }
    };
    body.append(
      h('div', { class: 'row between' }, h('a', { href: '#/read', class: 'btn ghost sm', html: icon('back', 16) + '<span>All passages</span>' }), toolbar),
      h('h2', { style: { marginTop: '12px' } }, p.title),
      h('p', { class: 'muted small' }, `${p.focus}. ${hasRecognition ? 'Words light up as you read them.' : 'Words advance with your voice rhythm (live transcript needs Chrome or Edge).'} Tap any word to hear it.`),
      h('div', { class: 'studio' }, h('div', { class: 'stack' }, prompter, h('div', { class: 'row' }, startBtn, choralBtn, listenBtn)), side));
    side.append(h('div', { class: 'card small', html: `<h3>Tips for this read</h3><ul><li>Start each sentence with an easy, gentle onset.</li><li>Pause and breathe at each comma, full stop or slash.</li><li>If you get stuck, do not push: release the tension and slide out of the word.</li><li>Stuttering in practice is fine. You are training, not performing.</li></ul>` }));
    build();
    cleanup = async () => { stopSpeaking(); if (running) await coach.stop(); };
  };

  if (id) { const p = PASSAGES.find((x) => x.id === id); p ? reader(p) : list(); } else list();
  return () => cleanup?.();
}
export { esc };
