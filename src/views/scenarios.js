import { h, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { store, uid, markDone } from '../lib/store.js';
import { pageHead, btn } from '../lib/ui.js';
import { createCoach, renderSummary } from '../lib/coach.js';
import { speak, stopSpeaking, hasTTS } from '../lib/speech.js';
import { SCENARIOS } from '../data/scenarios.js';

const suds = (label, onChange) => { const out = h('b', {}, '5'); return h('div', { class: 'field' }, h('label', {}, label, ' ', out), h('input', { type: 'range', min: 0, max: 10, value: 5, oninput: (e) => { out.textContent = e.target.value; onChange(+e.target.value); } }), h('div', { class: 'scale-l' }, h('span', {}, '0 calm'), h('span', {}, '10 panic'))); };

export function render(root, [id]) {
  const sc = SCENARIOS.find((s) => s.id === id);
  if (!sc) {
    const hist = store.get().scenarios;
    root.append(pageHead('Real-life Practice', 'Rehearse the moments that scare you',
      'A voice plays the other person. You answer out loud while the coach listens. Rate your nerves before and after: watching that number drop is how confidence is built.'),
      h('div', { class: 'grid g3' }, SCENARIOS.map((s) => { const done = hist.filter((x) => x.scenario === s.id); return h('a', { class: 'card tile', href: '#/scenarios/' + s.id },
        h('div', { class: 'row between' }, h('span', { class: 'tag' }, s.place), h('span', { class: 'small muted' }, 'Level ' + s.level)),
        h('h3', { style: { marginTop: '10px' } }, s.title), h('p', { class: 'small muted', style: { margin: 0 } }, done.length ? `Practised ${done.length}× · nerves ${done[0].before} → ${done[done.length - 1].after}` : 'Not tried yet')); })));
    return;
  }
  let before = 5, after = 5, coach = null, running = false, i = 0;
  const body = h('div', {});
  root.append(h('a', { href: '#/scenarios', class: 'btn ghost sm', html: icon('back', 16) + '<span>All scenes</span>' }), pageHead(sc.place, sc.title, sc.tip), body);
  const isPhone = /phone/i.test(sc.place);

  const intro = () => {
    body.innerHTML = '';
    body.append(h('div', { class: 'card stack', style: { maxWidth: '620px' } },
      h('h3', {}, 'Before you start'), suds('How nervous do you feel about this situation in real life?', (v) => (before = v)),
      h('p', { class: 'small muted' }, (isPhone ? 'Phone mode: camera off, just like a real call. ' : '') + 'The other person speaks first. When it is your turn you will see a suggestion, but say it your own way. Stutter if you stutter; the goal is to keep going, not to be perfect.'),
      btn('Begin', { cls: 'primary big', icon: 'play', onclick: play })));
  };

  const play = async () => {
    body.innerHTML = '';
    coach = createCoach({ camera: !isPhone, showMoments: false, mode: 'scene-' + sc.id });
    const chat = h('div', { class: 'chat' });
    const nextBtn = btn('Next', { cls: 'primary', icon: 'arrow' });
    const finishBtn = btn('End scene', { cls: 'ghost', onclick: () => end() });
    body.append(h('div', { class: 'studio' }, h('div', { class: 'stack' }, h('div', { class: 'card' }, chat), h('div', { class: 'row' }, nextBtn, finishBtn)), h('div', { class: 'stack' }, isPhone ? null : coach.stage, coach.meters)));
    try { await coach.start(); running = true; } catch { toast('Allow the microphone to practise.'); return intro(); }
    i = 0;
    const step = () => {
      if (i >= sc.steps.length) { nextBtn.disabled = true; nextBtn.innerHTML = '<span>Scene complete</span>'; chat.append(h('div', { class: 'bub sys' }, 'You did it. Press End scene to see how it went.')); return; }
      const s = sc.steps[i++];
      if (s.them) {
        const b = h('div', { class: 'bub them' }, s.them); chat.append(b); b.scrollIntoView({ block: 'nearest' });
        nextBtn.disabled = true;
        if (hasTTS) speak(s.them, { lang: 'en-US', rate: 0.95, onend: () => { nextBtn.disabled = false; step(); } });
        else { nextBtn.disabled = false; setTimeout(step, 1200); }
      } else {
        const b = h('div', { class: 'bub you' }, h('div', { class: 'small' }, s.you), h('div', { class: 'say' }, '“' + s.say + '”'));
        chat.append(b); b.scrollIntoView({ block: 'nearest' });
        nextBtn.innerHTML = '<span>I answered</span>'; nextBtn.disabled = false;
      }
    };
    nextBtn.onclick = () => step();
    step();
  };

  const end = async () => {
    stopSpeaking();
    if (!running) return;
    running = false;
    const res = await coach.stop();
    body.innerHTML = '';
    const rec = { id: uid(), date: new Date().toISOString(), scenario: sc.id, before, after };
    const extra = h('div', { class: 'card flat stack' }, suds('How nervous would you feel doing this for real now?', (v) => (after = v)), h('p', { class: 'small muted', style: { margin: 0 } }, `Before: ${before}/10. Ready for the real thing? Try it this week and log it on your fear ladder.`));
    body.append(renderSummary(res, { title: 'How the scene went', extra, onDone: (s) => { if (s) { rec.after = after; store.update((st) => st.scenarios.push(rec)); markDone('scenario'); } location.hash = '#/scenarios'; } }));
  };
  intro();
  return async () => { stopSpeaking(); if (running) await coach.stop(); };
}
