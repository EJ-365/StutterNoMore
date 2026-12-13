import { h, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { store, markDone, logMinutes } from '../lib/store.js';
import { pageHead, btn, speakBtn } from '../lib/ui.js';
import { TECHNIQUES, FAMILIES } from '../data/techniques.js';
import { breathOrb, metronome, onsetTrainer } from '../lib/drills.js';
import { createCoach, renderSummary } from '../lib/coach.js';
import { speak, hasTTS } from '../lib/speech.js';
import { phraseText } from './read.js';
import { PASSAGES } from '../data/passages.js';

const RATE_SENTENCES = ['My name is Sam and I live near the river.', 'I would like a cup of tea with a little milk.', 'Today the weather is calm and the sky is clear.', 'Can you tell me where the station is, please?', 'We are meeting on Monday morning at nine.'];

export function render(root, [id]) {
  const t = TECHNIQUES.find((x) => x.id === id);
  if (!t) return list(root);
  return detail(root, t);
}

function list(root) {
  const P = store.get().profile;
  root.append(pageHead('Techniques', 'The methods speech therapists teach',
    'Two families with research behind them. Fluency shaping changes how you speak to prevent stutters. Stuttering modification changes how you stutter, so moments are shorter, easier and less scary. Many people use both.'));
  for (const fam of FAMILIES) {
    if (fam === 'Kids' && !['kid', 'parent'].includes(P.age)) continue;
    root.append(h('h2', { style: { marginTop: '22px' } }, fam), h('div', { class: 'grid g3' },
      TECHNIQUES.filter((x) => x.family === fam).map((x) => h('a', { class: 'card tile', href: '#/techniques/' + x.id },
        h('div', { class: 'row between' }, h('span', { class: 'tag' }, x.minutes + ' min'), h('span', { class: 'small muted' }, x.drill === 'guided' ? 'guided' : 'live drill')),
        h('h3', { style: { marginTop: '10px' } }, x.title), h('p', { class: 'small muted', style: { margin: 0 } }, x.what)))));
  }
}

function detail(root, t) {
  let stopper = null;
  const drillBox = h('div', { class: 'card' });
  root.append(
    h('a', { href: '#/techniques', class: 'btn ghost sm', html: icon('back', 16) + '<span>All techniques</span>' }),
    pageHead(t.family, t.title, t.what),
    h('div', { class: 'grid g2' },
      h('div', { class: 'stack' },
        h('div', { class: 'card' }, h('h3', {}, 'Why it helps'), h('p', {}, t.why)),
        h('div', { class: 'card' }, h('h3', {}, 'How to do it'), h('ol', { class: 'steps' }, t.steps.map((s) => h('li', {}, s))),
          speakBtn('Read the steps to me', () => t.steps.join('. '), { cls: 'sm', opts: () => ({ lang: 'en-US', rate: store.get().settings.ttsRate }) }))),
      drillBox));

  const done = () => { markDone('technique'); toast('Practice logged. Nice work.'); };
  drillBox.append(h('h3', {}, 'Practise now'));
  if (t.drill === 'breath') { const b = breathOrb({ pattern: 'calm', onDone: done }); stopper = b.stop; drillBox.append(b.el); }
  else if (t.drill === 'onset') {
    const o = onsetTrainer(t.words || []); stopper = () => { o.stop(); if (o.results().length >= 5) done(); };
    drillBox.append(h('p', { class: 'small muted' }, 'The curve shows how quickly your voice reaches full loudness. Use headphones or a quiet room, and say one word at a time with a short pause between words.'), o.el);
  } else if (t.drill === 'metronome') {
    const words = 'to-day I will go to the shop and buy some bread'.split(/[\s-]+/);
    const show = h('div', { style: { fontFamily: 'var(--serif)', fontSize: '2rem', textAlign: 'center', minHeight: '3rem' } }, '…');
    const m = metronome({ bpm: 60, onBeat: (b) => { show.textContent = words[b % words.length]; } });
    stopper = () => { m.stop(); };
    drillBox.append(h('p', { class: 'small muted' }, 'Say one syllable on each click. The words below move with the beat.'), show, m.el, btn('I practised this', { cls: 'sm ghost', icon: 'check', onclick: done }));
  } else if (t.drill === 'guided') {
    let i = 0;
    const stepEl = h('p', { style: { fontFamily: 'var(--serif)', fontSize: '1.3rem', minHeight: '5rem' } });
    const count = h('div', { class: 'small muted' });
    const bar = h('div', { class: 'progressbar' }, h('i'));
    const draw = () => { stepEl.textContent = t.guided[i]; count.textContent = `Step ${i + 1} of ${t.guided.length}`; bar.firstChild.style.width = ((i + 1) / t.guided.length) * 100 + '%'; };
    const t0 = performance.now();
    const next = btn('Next step', { cls: 'primary', icon: 'arrow', onclick: () => { if (i < t.guided.length - 1) { i++; draw(); } else { logMinutes((performance.now() - t0) / 60000); done(); next.disabled = true; } } });
    const coachWrap = h('div', {});
    let coach = null, running = false;
    const mirror = btn('Open camera', { cls: 'sm', icon: 'camera', onclick: async () => {
      if (running) { await coach.stop(); running = false; coachWrap.innerHTML = ''; mirror.innerHTML = '<span>Open camera</span>'; return; }
      coach = createCoach({ camera: true, transcript: false, showMoments: false, cues: false, mode: 'mirror' });
      coachWrap.append(coach.stage);
      try { await coach.start(); running = true; mirror.innerHTML = '<span>Close camera</span>'; } catch { coachWrap.innerHTML = ''; toast('Camera or microphone blocked.'); }
    } });
    stopper = async () => { if (running) await coach.stop(); };
    drillBox.append(h('p', { class: 'small muted' }, 'Go one step at a time. Watching yourself on camera helps you feel where tension is.'), count, bar, stepEl, h('div', { class: 'row' }, btn('Back', { cls: 'ghost', onclick: () => { if (i) { i--; draw(); } } }), next, mirror), h('div', { style: { marginTop: '12px' } }, coachWrap));
    draw();
  } else if (t.drill === 'rate' || t.drill === 'phrasing') {
    const kid = t.id === 'turtle';
    let target = kid ? 150 : t.drill === 'rate' ? 160 : 200;
    const text = t.drill === 'phrasing' ? phraseText(PASSAGES.find((p) => p.id === 'kitchen').text, 5) : RATE_SENTENCES.join(' ');
    const tgt = h('b', {}, target + ' syllables/min');
    const range = h('input', { type: 'range', min: 80, max: 260, step: 10, value: target, oninput: (e) => { target = +e.target.value; tgt.textContent = target + ' syllables/min'; } });
    const turtle = kid ? h('div', { class: 'kidstage' }, h('div', { class: 'actor', style: { left: '10px', fontSize: '54px' } }, '🐢')) : null;
    let coach = null, running = false, x = 10;
    const area = h('div', { class: 'stack' });
    const go = btn('Start', { cls: 'primary', icon: 'mic' });
    go.onclick = async () => {
      if (running) {
        running = false; const res = await coach.stop(); done();
        drillBox.innerHTML = ''; drillBox.append(renderSummary(res, { title: t.title, onDone: () => window.dispatchEvent(new Event('hashchange')) }));
        return;
      }
      coach = createCoach({ camera: !!t.camera, transcript: false, targetMax: target, allowStretch: !!t.allowStretch, showMoments: false, mode: 'drill-' + t.id,
        onTick: (eng) => { if (!turtle) return; const r = eng.rate || 0; const slow = eng.voice.voiced && r && r <= target; if (slow) x = Math.min(turtle.clientWidth - 70, x + 1.5); turtle.firstChild.style.left = x + 'px'; turtle.firstChild.textContent = r > target ? '🐇' : '🐢'; } });
      area.innerHTML = ''; if (t.camera) area.append(coach.stage); area.append(coach.meters);
      try { await coach.start(); running = true; go.innerHTML = '<span>Finish</span>'; go.className = 'btn warn'; } catch { toast('Allow the microphone to practise.'); }
    };
    stopper = async () => { if (running) await coach.stop(); };
    drillBox.append(
      h('div', { class: 'field' }, h('label', {}, 'Target speed: ', tgt), range, h('div', { class: 'small muted' }, kid ? 'Keep the turtle walking. If you go too fast, a rabbit appears!' : 'Start slow. Conversational speech is around 200–250. Raise the target as it gets easy.')),
      turtle || '', h('div', { class: 'prompter', style: { fontSize: '1.3rem', padding: '12px 0' } }, text), go, area);
  }
  return () => stopper?.();
}
