import { h, toast, esc } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { store, uid, today, markDone } from '../lib/store.js';
import { pageHead, btn, modal, speakBtn, stopAllSpeech } from '../lib/ui.js';
import { breathOrb } from '../lib/drills.js';
import { speak, hasTTS } from '../lib/speech.js';

const TABS = [['breath', 'Breathe'], ['sos', 'Before I speak'], ['thoughts', 'Thought records'], ['ladder', 'Fear ladder'], ['disclose', 'Telling people'], ['journal', 'Journal']];

const TRAPS = [
  ['Mind reading', 'They think I am stupid because I stuttered.'],
  ['Fortune telling', 'I will definitely block on my name.'],
  ['Catastrophising', 'If I stutter in the interview my career is over.'],
  ['All-or-nothing', 'If I stutter at all, I failed.'],
  ['Labelling', 'I am a bad speaker.'],
  ['Should statements', 'I should be able to talk without stuttering.'],
  ['Spotlight', 'Everyone is staring at me.'],
];

const DISCLOSE = [
  ['Simple', 'Hi, I\'m {n}. Just so you know, I stutter, so sometimes my words take a little longer.'],
  ['Phone', 'Hello, my name is {n}. I have a stutter, so please stay on the line if there is a pause.'],
  ['Class or meeting', 'Before I start: I stutter. It doesn\'t affect what I have to say, it just means I might take a moment on some words. Thanks for your patience.'],
  ['Interview', 'One thing you might notice is that I stutter. It\'s taught me to be a patient listener and to prepare well, and I\'m comfortable talking about it.'],
  ['Friendly', 'Heads up, I stutter! You don\'t need to finish my words, just give me a sec.'],
];

export function render(root, [tab = 'breath']) {
  let stopper = null;
  const body = h('div', {});
  root.append(pageHead('Calm & Confidence', 'The part of stuttering under the surface',
    'Fear, shame and avoidance can hurt more than the stutter itself. These tools come from cognitive behaviour therapy, which has been shown to reduce anxiety and avoidance in adults who stutter.'),
    h('div', { class: 'row', style: { marginBottom: '16px' } }, TABS.map(([id, t]) => h('a', { class: 'chip' + (id === tab ? ' on' : ''), href: '#/calm/' + id }, t))), body);

  if (tab === 'breath') {
    const b = breathOrb({ pattern: 'calm', onDone: () => markDone('breath') }); stopper = b.stop;
    body.append(h('div', { class: 'grid g2' }, h('div', { class: 'card' }, b.el),
      h('div', { class: 'card' }, h('h3', {}, 'Which pattern?'), h('ul', { class: 'list small' },
        h('li', {}, h('b', {}, 'Calm 4–6: '), 'a longer breath out slows your heart rate. Good any time.'),
        h('li', {}, h('b', {}, 'Box 4–4–4–4: '), 'steady and grounding before a call or a meeting.'),
        h('li', {}, h('b', {}, 'Relax 4–7–8: '), 'for evenings and racing thoughts.'),
        h('li', {}, h('b', {}, 'Speak on the out-breath: '), 'practises starting speech on a relaxed breath instead of holding it.')),
        h('p', { class: 'small muted' }, 'Breathing calms the body, but it is not a cure for stuttering. Use it as a reset, then use your techniques.'))));
  } else if (tab === 'sos') {
    const steps = [
      ['Feet on the floor', 'Feel your weight in the chair or on the ground. You are here, and you are safe.'],
      ['Drop your shoulders and jaw', 'Let your tongue rest. Unclench your teeth. Soften your eyes.'],
      ['One slow breath', 'In through the nose for 4, out through soft lips for 6.'],
      ['Plan the first word', 'Think of your first word. Plan a gentle, slow start for it.'],
      ['Remember', 'You have the right to take your time. A good listener will wait. What you say matters more than how smoothly you say it.'],
    ];
    let i = 0;
    const title = h('h2', {}), text = h('p', { style: { fontSize: '1.2rem' } }), count = h('div', { class: 'small muted' });
    const draw = () => { title.textContent = steps[i][0]; text.textContent = steps[i][1]; count.textContent = `${i + 1} of ${steps.length}`; if (hasTTS && store.get().settings.cueSound) { stopAllSpeech(); speak(steps[i][1], { rate: 0.85 }); } };
    body.append(h('div', { class: 'card', style: { maxWidth: '640px' } }, h('div', { class: 'eyebrow' }, '60-second reset'), count, title, text,
      h('div', { class: 'row' }, btn('Back', { cls: 'ghost', onclick: () => { if (i) { i--; draw(); } } }), btn('Next', { cls: 'primary', icon: 'arrow', onclick: () => { if (i < steps.length - 1) { i++; draw(); } else { markDone('calm'); toast('You are ready. Go for it.'); } } }),
        speakBtn('Read aloud', () => steps[i][1], { opts: { rate: 0.85 } }))));
    draw();
  } else if (tab === 'thoughts') thoughts(body);
  else if (tab === 'ladder') ladder(body);
  else if (tab === 'disclose') disclose(body);
  else if (tab === 'journal') journal(body);
  return () => stopper?.();
}

function thoughts(body) {
  const f = { situation: '', thought: '', before: 7, trap: '', evidenceFor: '', evidenceAgainst: '', balanced: '', after: 5 };
  const ta = (k, label, ph) => h('div', { class: 'field' }, h('label', {}, label), h('textarea', { rows: 2, placeholder: ph, oninput: (e) => (f[k] = e.target.value) }));
  const rng = (k, label) => { const o = h('b', {}, f[k]); return h('div', { class: 'field' }, h('label', {}, label, ' ', o), h('input', { type: 'range', min: 0, max: 10, value: f[k], oninput: (e) => { f[k] = +e.target.value; o.textContent = f[k]; } })); };
  const trapRow = h('div', { class: 'row' }, TRAPS.map(([t, ex]) => h('button', { type: 'button', class: 'chip', title: 'e.g. ' + ex, onclick: (e) => { f.trap = f.trap === t ? '' : t; [...trapRow.children].forEach((c) => c.classList.toggle('on', c.textContent === f.trap)); } }, t)));
  const listEl = h('div', {});
  const draw = () => {
    const recs = store.get().thoughts.slice().reverse();
    listEl.innerHTML = '';
    if (!recs.length) listEl.append(h('div', { class: 'empty small' }, 'Your saved records appear here.'));
    recs.slice(0, 20).forEach((r) => listEl.append(h('div', { class: 'card flat', style: { marginBottom: '10px' } },
      h('div', { class: 'row between small muted' }, h('span', {}, new Date(r.date).toLocaleDateString()), h('span', {}, `Anxiety ${r.before} → ${r.after}`)),
      h('p', { style: { margin: '6px 0' } }, h('s', { class: 'muted' }, r.thought)), h('p', { style: { margin: 0 } }, h('b', {}, r.balanced)))));
  };
  body.append(h('div', { class: 'grid g2' },
    h('div', { class: 'card stack' }, h('h3', {}, 'New thought record'),
      ta('situation', '1. What is the situation?', 'e.g. I have to call the bank tomorrow.'),
      ta('thought', '2. What is going through your mind?', 'e.g. I will block and they will hang up.'),
      rng('before', '3. How anxious does that thought make you? (0–10)'),
      h('div', { class: 'field' }, h('label', {}, '4. Is it a thinking trap? (hover for examples)'), trapRow),
      ta('evidenceFor', '5. What supports the thought?', ''),
      ta('evidenceAgainst', '6. What goes against it? What would you tell a friend?', 'e.g. Most people wait. If they hang up, I can call again.'),
      ta('balanced', '7. A more balanced thought', 'e.g. I might stutter, and that is OK. I can still get what I need.'),
      rng('after', '8. How anxious do you feel now?'),
      btn('Save record', { cls: 'primary', icon: 'check', onclick: () => { if (!f.thought || !f.balanced) return toast('Fill in the thought and the balanced thought.'); store.update((s) => s.thoughts.push({ id: uid(), date: new Date().toISOString(), ...f })); markDone('calm'); toast('Saved. That is real CBT work.'); window.dispatchEvent(new Event('hashchange')); } })),
    h('div', {}, h('h3', {}, 'Past records'), listEl)));
  draw();
}

function ladder(body) {
  const input = h('input', { type: 'text', placeholder: 'e.g. Ask a shop worker where something is' });
  let suds = 5; const so = h('b', {}, '5');
  const draw = () => {
    const items = store.get().ladder.slice().sort((a, b) => a.suds - b.suds);
    listEl.innerHTML = '';
    if (!items.length) listEl.append(h('div', { class: 'empty small' }, 'Add 5–10 situations you avoid, from slightly scary to very scary. Then climb one rung at a time.'));
    items.forEach((it) => listEl.append(h('div', { class: 'row between', style: { padding: '10px 0', borderBottom: '1px solid var(--line)' } },
      h('div', { class: 'row' }, h('span', { class: 'tag ' + (it.suds >= 7 ? 't2' : it.suds >= 4 ? 't3' : '') }, it.suds + '/10'), h('span', { style: { textDecoration: it.done ? 'line-through' : '' } }, it.text), it.done ? h('span', { class: 'small muted' }, `felt ${it.after}/10 after`) : null),
      h('div', { class: 'row' }, !it.done ? btn('I did it', { cls: 'sm primary', icon: 'check', onclick: () => {
        let a = Math.max(0, it.suds - 2); const ao = h('b', {}, a);
        const close = modal(h('div', { class: 'stack' }, h('h2', {}, 'Brilliant!'), h('p', {}, 'Facing it is what counts, whether you stuttered or not.'),
          h('div', { class: 'field' }, h('label', {}, 'How anxious were you while doing it? ', ao), h('input', { type: 'range', min: 0, max: 10, value: a, oninput: (e) => { a = +e.target.value; ao.textContent = a; } })),
          btn('Save', { cls: 'primary', onclick: () => { store.update((s) => { const x = s.ladder.find((y) => y.id === it.id); x.done = today(); x.after = a; s.stickers++; }); markDone('calm'); close(); draw(); } })));
      } }) : null,
      h('button', { class: 'btn sm ghost', 'aria-label': 'Remove', html: icon('trash', 16), onclick: () => { store.update((s) => (s.ladder = s.ladder.filter((x) => x.id !== it.id))); draw(); } })))));
  };
  const listEl = h('div', {});
  const IDEAS = ['Say my name to a stranger', 'Order food at a counter', 'Make a short phone call', 'Ask a question in class or a meeting', 'Use a word I usually swap', 'Tell someone I stutter', 'Leave a voicemail', 'Give a short talk'];
  body.append(h('div', { class: 'grid g2' },
    h('div', { class: 'card stack' }, h('h3', {}, 'Add a rung'), input,
      h('div', { class: 'field' }, h('label', {}, 'How scary? ', so), h('input', { type: 'range', min: 0, max: 10, value: 5, oninput: (e) => { suds = +e.target.value; so.textContent = suds; } })),
      btn('Add to ladder', { cls: 'primary', icon: 'plus', onclick: () => { if (!input.value.trim()) return; store.update((s) => s.ladder.push({ id: uid(), text: input.value.trim(), suds, done: null, after: null })); input.value = ''; draw(); } }),
      h('div', {}, h('div', { class: 'lab' }, 'Ideas'), h('div', { class: 'row', style: { marginTop: '6px' } }, IDEAS.map((t) => h('button', { type: 'button', class: 'chip', onclick: () => (input.value = t) }, t)))),
      h('p', { class: 'small muted' }, 'Exposure works best when you stay in the situation until the anxiety starts to drop, and repeat it. Rehearse first in Real-life Practice.')),
    h('div', { class: 'card' }, h('h3', {}, 'Your ladder (easiest first)'), listEl)));
  draw();
}

function disclose(body) {
  const n = store.get().profile.name || '___';
  const text = h('textarea', { rows: 4 }, DISCLOSE[0][1].replace('{n}', n));
  body.append(h('div', { class: 'grid g2' },
    h('div', { class: 'card stack' }, h('h3', {}, 'Build your line'),
      h('div', { class: 'row' }, DISCLOSE.map(([t, s]) => h('button', { type: 'button', class: 'chip', onclick: () => (text.value = s.replace('{n}', n)) }, t))), text,
      h('div', { class: 'row' }, speakBtn('Hear it', () => text.value, { opts: { rate: 0.9 } }), h('a', { class: 'btn', href: '#/scenarios/disclose', html: icon('scenes', 18) + '<span>Practise in a role-play</span>' }),
        btn('Show as a card', { icon: 'card', onclick: () => { const c = h('div', { class: 'fullcard', onclick: () => c.remove() }, h('div', {}, h('p', {}, text.value), h('small', {}, 'Tap anywhere to close'))); document.body.append(c); } }))),
    h('div', { class: 'card' }, h('h3', {}, 'What research says'), h('p', { class: 'small' }, 'In a study by Byrd and colleagues (2017), listeners rated speakers who said they stutter in an informative way ("I stutter, so I may take a moment") more positively than those who said nothing or apologised ("Sorry, I stutter").'),
      h('ul', { class: 'small' }, h('li', {}, 'Be matter-of-fact. No need to apologise.'), h('li', {}, 'Tell people what helps: waiting, not finishing words.'), h('li', {}, 'You choose when and whether to tell. It is always your call.')))));
}

function journal(body) {
  const MOODS = ['Very hard', 'Hard', 'Okay', 'Good', 'Great'];
  const MOOD_COL = ['var(--bad)', 'var(--warn)', 'var(--muted)', 'var(--accent)', 'var(--good)'];
  const DRAFT = 'stutternomore.journalDraft';
  const fmt = (d) => new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const moodPicker = (value, onPick) => {
    const row = h('div', { class: 'row mood-row', role: 'radiogroup', 'aria-label': 'How did talking feel?' });
    MOODS.forEach((m, i) => row.append(h('button', { type: 'button', role: 'radio', 'aria-checked': i === value ? 'true' : 'false', class: 'chip' + (i === value ? ' on' : ''), onclick: () => {
      onPick(i); [...row.children].forEach((c, j) => { c.classList.toggle('on', j === i); c.setAttribute('aria-checked', j === i ? 'true' : 'false'); });
    } }, h('span', { class: 'dot', style: { background: MOOD_COL[i] } }), m)));
    return row;
  };

  // New entry
  let mood = 2;
  const txt = h('textarea', { rows: 4, placeholder: 'How did talking go today? What did you face, and what did you avoid?', 'aria-label': 'Journal entry' });
  try { txt.value = localStorage.getItem(DRAFT) || ''; } catch {}
  txt.addEventListener('input', () => { try { localStorage.setItem(DRAFT, txt.value); } catch {} });
  const saveNew = () => {
    const text = txt.value.trim();
    if (!text) { toast('Write a few words first.'); txt.focus(); return; }
    store.update((s) => s.journal.push({ id: uid(), date: new Date().toISOString(), mood, text }));
    txt.value = ''; try { localStorage.removeItem(DRAFT); } catch {}
    markDone('journal'); draw(); toast('Entry saved');
  };
  txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveNew(); } });

  // Saved entries, as an editable table
  let editing = null, confirmDel = null, query = '';
  const search = h('input', { type: 'search', placeholder: 'Search entries', 'aria-label': 'Search entries', style: { maxWidth: '240px' }, oninput: (e) => { query = e.target.value.trim().toLowerCase(); draw(); } });
  const tbody = h('tbody', {});
  const countEl = h('span', { class: 'small muted' });
  const update = (id, patch) => store.update((s) => { const e = s.journal.find((x) => x.id === id); if (e) Object.assign(e, patch, { edited: new Date().toISOString() }); });
  const draw = () => {
    const all = store.get().journal;
    all.forEach((e) => { if (!e.id) e.id = uid(); }); // entries from older versions had no id
    const list = all.slice().reverse().filter((e) => !query || e.text.toLowerCase().includes(query) || MOODS[e.mood]?.toLowerCase().includes(query));
    countEl.textContent = all.length ? `${all.length} entr${all.length === 1 ? 'y' : 'ies'}` : '';
    tbody.innerHTML = '';
    if (!list.length) tbody.append(h('tr', {}, h('td', { colspan: 4, class: 'empty small' }, all.length ? 'No entries match your search.' : 'No entries yet. Your first one will appear here.')));
    list.forEach((e) => {
      if (editing === e.id) {
        let m = e.mood ?? 2;
        const area = h('textarea', { rows: 4, 'aria-label': 'Edit entry' }); area.value = e.text;
        const save = () => { const t = area.value.trim(); if (!t) { toast('An entry cannot be empty. Use Delete to remove it.'); return; } update(e.id, { text: t, mood: m }); editing = null; draw(); toast('Changes saved'); };
        const cancel = () => { editing = null; draw(); };
        area.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); save(); } if (ev.key === 'Escape') cancel(); });
        tbody.append(h('tr', { class: 'editing' },
          h('td', { class: 'small muted nowrap' }, fmt(e.date)),
          h('td', { colspan: 2 }, h('div', { class: 'stack', style: { gap: '8px' } }, moodPicker(m, (v) => (m = v)), area)),
          h('td', { class: 'nowrap' }, h('div', { class: 'row', style: { gap: '6px' } }, btn('Save', { cls: 'primary sm', icon: 'check', onclick: save }), btn('Cancel', { cls: 'sm ghost', onclick: cancel })))));
        requestAnimationFrame(() => { area.focus(); area.setSelectionRange(area.value.length, area.value.length); });
        return;
      }
      const actions = confirmDel === e.id
        ? h('div', { class: 'row', style: { gap: '6px' } }, h('span', { class: 'small' }, 'Delete?'),
          btn('Yes', { cls: 'sm danger', onclick: () => { store.update((s) => { s.journal = s.journal.filter((x) => x.id !== e.id); }); confirmDel = null; draw(); toast('Entry deleted'); } }),
          btn('No', { cls: 'sm ghost', onclick: () => { confirmDel = null; draw(); } }))
        : h('div', { class: 'row', style: { gap: '6px' } },
          btn('Edit', { cls: 'sm', icon: 'write', onclick: () => { editing = e.id; confirmDel = null; draw(); } }),
          h('button', { type: 'button', class: 'btn sm ghost', title: 'Delete entry', 'aria-label': 'Delete entry', html: icon('trash', 16), onclick: () => { confirmDel = e.id; draw(); } }));
      tbody.append(h('tr', {},
        h('td', { class: 'small muted nowrap' }, fmt(e.date), e.edited ? h('div', { class: 'small' }, 'edited ' + fmt(e.edited)) : null),
        h('td', { class: 'nowrap' }, h('span', { class: 'dot', style: { background: MOOD_COL[e.mood] || 'var(--muted)' } }), MOODS[e.mood] || '–'),
        h('td', { class: 'jtext' }, e.text),
        h('td', { class: 'nowrap' }, actions)));
    });
  };

  body.append(
    h('div', { class: 'card stack' },
      h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, 'Today'), h('span', { class: 'small muted' }, 'Your draft is kept if you leave this page.')),
      h('div', { class: 'small muted' }, 'How did talking feel?'), moodPicker(mood, (v) => (mood = v)), txt,
      h('div', { class: 'row' }, btn('Save entry', { cls: 'primary', icon: 'check', onclick: saveNew }), h('span', { class: 'small muted hide-touch' }, h('kbd', {}, 'Ctrl'), ' + ', h('kbd', {}, 'Enter'), ' saves'))),
    h('div', { class: 'card' },
      h('div', { class: 'row between', style: { marginBottom: '8px' } }, h('div', { class: 'row' }, h('h3', { style: { margin: 0 } }, 'Past entries'), countEl), search),
      h('p', { class: 'small muted', style: { marginTop: 0 } }, 'Made a mistake? Press Edit on any entry to change the words or the mood.'),
      h('div', { class: 'table-wrap' }, h('table', { class: 't journal-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Mood'), h('th', {}, 'Entry'), h('th', {}, ''))), tbody)))
  );
  draw();
}
