import { h, toast, esc } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { store, uid, today, markDone } from '../lib/store.js';
import { pageHead, btn, modal, speakBtn } from '../lib/ui.js';
import { onsetTrainer } from '../lib/drills.js';
import { speak, hasTTS } from '../lib/speech.js';

const SENTENCES = [
  (w) => `${w}.`, (w) => `I said ${w}.`, (w) => `${w[0].toUpperCase() + w.slice(1)} is the word I want.`,
  (w) => `Can you say ${w} with me?`, (w) => `I am going to say ${w} slowly and easily.`, (w) => `Today I practised the word ${w}.`,
];
const STARTERS = ['My name', 'Hello', 'Thank you', 'Can I have', 'Yes', 'No', 'I would like', 'Excuse me', 'Good morning', 'Sorry'];

export function soundOf(w) { const m = w.toLowerCase().match(/^(ch|sh|th|ph|wh|[a-z])/); return m ? m[1] : '?'; }

export function render(root) {
  let stopper = null;
  const listEl = h('div', {});
  const input = h('input', { type: 'text', placeholder: 'Type a word or phrase you fear or usually swap…', maxlength: 40 });
  const add = (w) => {
    w = (w || input.value).trim();
    if (!w) return;
    if (store.get().fearedWords.some((x) => x.word.toLowerCase() === w.toLowerCase())) return toast('Already on your list.');
    store.update((s) => s.fearedWords.push({ id: uid(), word: w, added: today(), confidence: [], practiced: 0 }));
    input.value = ''; draw();
  };
  input.addEventListener('keydown', (e) => e.key === 'Enter' && add());

  const practise = (fw) => {
    let step = 0;
    const box = h('div', { class: 'stack' });
    const steps = [
      () => [h('h3', {}, '1. Listen and look'), h('p', {}, 'Hear the word said slowly. Notice the first sound: ', h('b', {}, `"${soundOf(fw.word)}"`), '. Is it made with the lips, the tongue or the throat?'),
        speakBtn('Hear it slowly', () => fw.word, { opts: () => ({ lang: store.get().profile.lang, rate: 0.6 }) })],
      () => { const o = onsetTrainer([fw.word]); stopper = o.stop; return [h('h3', {}, '2. Gentle start'), h('p', { class: 'small muted' }, 'Say it with a soft start and light contact. Aim for green three times.'), o.el]; },
      () => [h('h3', {}, '3. Stutter on purpose'), h('p', {}, 'Say it with a calm, easy bounce: ', h('b', {}, `"${soundOf(fw.word)}-${soundOf(fw.word)}-${fw.word}"`), '. Then with a slow stretch. Doing it on purpose takes away its power.')],
      () => [h('h3', {}, '4. Use it in sentences'), h('ul', { class: 'list' }, SENTENCES.map((f) => h('li', { style: { fontFamily: 'var(--serif)', fontSize: '1.2rem' } }, f(fw.word)))), h('p', { class: 'small muted' }, 'Read each one aloud. Do not swap the word, even if it comes out bumpy.')],
      () => { let v = 5; const out = h('b', {}, '5'); return [h('h3', {}, '5. How confident do you feel now?'), h('div', { class: 'row' }, h('span', { class: 'small' }, 'Scared 0'), h('input', { type: 'range', min: 0, max: 10, value: 5, style: { flex: 1 }, oninput: (e) => { v = +e.target.value; out.textContent = v; } }), h('span', { class: 'small' }, '10 Confident'), out),
        btn('Save', { cls: 'primary', icon: 'check', onclick: () => { store.update((s) => { const x = s.fearedWords.find((y) => y.id === fw.id); x.confidence.push({ date: today(), v }); x.practiced++; }); markDone('words'); close(); draw(); toast('Saved. Every practice makes this word smaller.'); } })]; },
    ];
    const paint = () => { stopper?.(); stopper = null; box.innerHTML = ''; box.append(h('div', { class: 'row between' }, h('h2', {}, fw.word), h('span', { class: 'small muted' }, `Step ${step + 1} of ${steps.length}`)), ...steps[step]().filter(Boolean),
      h('div', { class: 'row' }, step ? btn('Back', { cls: 'ghost', onclick: () => { step--; paint(); } }) : null, step < steps.length - 1 ? btn('Next', { cls: 'primary', icon: 'arrow', onclick: () => { step++; paint(); } }) : null)); };
    const close = modal(box, { onclose: () => stopper?.() });
    paint();
  };

  const draw = () => {
    const words = store.get().fearedWords;
    listEl.innerHTML = '';
    if (!words.length) { listEl.append(h('div', { class: 'empty' }, 'No words yet. Add the words you dread or swap: your name, your street, "hello", "thank you"…')); return; }
    const bySound = {};
    words.forEach((w) => (bySound[soundOf(w.word)] = (bySound[soundOf(w.word)] || 0) + 1));
    const top = Object.entries(bySound).sort((a, b) => b[1] - a[1]).filter(([, n]) => n > 1);
    if (top.length) listEl.append(h('div', { class: 'note green', style: { marginBottom: '12px' } }, `Pattern: ${top.map(([s, n]) => `${n} of your words start with "${s}"`).join(', ')}. Practise that sound with light contacts.`));
    listEl.append(h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Word'), h('th', {}, 'Confidence'), h('th', {}, 'Practised'), h('th', {}))),
      h('tbody', {}, words.map((w) => {
        const c = w.confidence.map((x) => x.v); const last = c[c.length - 1]; const first = c[0];
        return h('tr', {}, h('td', {}, h('b', {}, w.word)),
          h('td', {}, last == null ? h('span', { class: 'muted small' }, 'not rated') : h('span', {}, `${last}/10`, c.length > 1 ? h('span', { class: 'small', style: { color: last >= first ? 'var(--good)' : 'var(--bad)' } }, ` (${last - first >= 0 ? '+' : ''}${last - first})`) : '')),
          h('td', {}, w.practiced + '×'),
          h('td', { style: { textAlign: 'right' } }, btn('Practise', { cls: 'sm primary', onclick: () => practise(w) }),
            h('button', { class: 'btn sm ghost', 'aria-label': 'Remove ' + w.word, html: icon('trash', 16), onclick: () => { store.update((s) => (s.fearedWords = s.fearedWords.filter((x) => x.id !== w.id))); draw(); } })));
      }))));
  };

  root.append(pageHead('Hard Words', 'Make your hardest words smaller',
    'Most people who stutter have words they dread, and swap them for easier ones. Swapping works for a moment but keeps the fear alive. Here you face each word in five small steps.'),
    h('div', { class: 'grid g2' },
      h('div', { class: 'card stack' }, h('h3', {}, 'Add a word'), h('div', { class: 'row' }, h('div', { style: { flex: 1 } }, input), btn('Add', { cls: 'primary', icon: 'plus', onclick: () => add() })),
        h('div', {}, h('div', { class: 'lab' }, 'Common hard starts'), h('div', { class: 'row', style: { marginTop: '6px' } }, STARTERS.map((s) => h('button', { type: 'button', class: 'chip', onclick: () => add(s) }, '+ ' + s))))),
      h('div', { class: 'card' }, h('h3', {}, 'Why this works'), h('p', { class: 'small' }, 'Avoidance and fear of specific words feed the "hidden" part of stuttering. Facing words on purpose, with gentle technique and voluntary stuttering, lowers that fear over time. Your name is often the hardest word; it is worth putting on the list.'))),
    h('div', { class: 'card', style: { marginTop: '16px' } }, h('h3', {}, 'Your words'), listEl));
  draw();
  return () => stopper?.();
}
export { esc };
