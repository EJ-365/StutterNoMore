// Reusable practice widgets: breathing orb, metronome, onset trainer.
import { h, toast } from './dom.js';
import { btn, speakBtn } from './ui.js';
import { VoiceAnalyzer, onsetQuality } from './audio.js';
import { speak, hasTTS } from './speech.js';
import { store, logMinutes } from './store.js';

export const PATTERNS = {
  calm: { name: 'Calm 4–6', seq: [['Breathe in', 4], ['Breathe out slowly', 6]] },
  box: { name: 'Box 4–4–4–4', seq: [['Breathe in', 4], ['Hold', 4], ['Breathe out', 4], ['Hold', 4]] },
  relax: { name: 'Relax 4–7–8', seq: [['Breathe in', 4], ['Hold', 7], ['Breathe out', 8]] },
  speak: { name: 'Speak on the out-breath', seq: [['Breathe in, low and slow', 3], ['Say "Hello, my name is…" as you breathe out', 5], ['Rest', 2]] },
};

export function breathOrb({ pattern = 'calm', rounds = 6, onDone } = {}) {
  let pat = pattern, timer = null, running = false, round = 0, t0 = 0;
  const orb = h('div', { class: 'orb' }, 'Ready');
  const phase = h('div', { class: 'phase' }, 'Press start and follow the circle.');
  const count = h('div', { class: 'small muted' }, '');
  const sel = h('div', { class: 'row', style: { justifyContent: 'center' } }, Object.entries(PATTERNS).map(([id, p]) => h('button', { type: 'button', class: 'chip' + (id === pat ? ' on' : ''), onclick: (e) => { if (running) return; pat = id; [...sel.children].forEach((c) => c.classList.remove('on')); e.target.classList.add('on'); } }, p.name)));
  const go = btn('Start', { cls: 'primary', icon: 'play' });
  const stop = () => { clearTimeout(timer); running = false; orb.style.transitionDuration = '1s'; orb.style.transform = 'scale(.55)'; orb.textContent = 'Ready'; go.innerHTML = '<span>Start</span>'; logMinutes((performance.now() - t0) / 60000); };
  const run = (i) => {
    const seq = PATTERNS[pat].seq;
    if (i >= seq.length) { round++; if (round >= rounds) { stop(); phase.textContent = 'Well done. Notice how your body feels.'; count.textContent = ''; onDone?.(); return; } i = 0; }
    const [label, secs] = seq[i];
    phase.textContent = label;
    count.textContent = `Round ${round + 1} of ${rounds}`;
    orb.style.transitionDuration = secs + 's';
    if (/in/i.test(label) && !/out/i.test(label)) orb.style.transform = 'scale(1)';
    else if (/out|Say/i.test(label)) orb.style.transform = 'scale(.55)';
    let left = secs; orb.textContent = left;
    const tick = () => { left--; if (left > 0) { orb.textContent = left; timer = setTimeout(tick, 1000); } else run(i + 1); };
    timer = setTimeout(tick, 1000);
  };
  go.onclick = () => { if (running) return stop(); running = true; round = 0; t0 = performance.now(); go.innerHTML = '<span>Stop</span>'; run(0); };
  const el = h('div', { class: 'breath' }, sel, h('div', { style: { height: '250px', display: 'grid', placeItems: 'center' } }, orb), phase, count, h('div', { style: { marginTop: '12px' } }, go));
  return { el, stop: () => running && stop() };
}

export function metronome({ bpm = 70, onBeat } = {}) {
  let ctx = null, timer = null, next = 0, beat = 0, on = false;
  const label = h('b', {}, bpm + ' beats/min');
  const dot = h('div', { style: { width: '54px', height: '54px', borderRadius: '50%', background: 'var(--line)', transition: 'background .08s', margin: '0 auto' } });
  const range = h('input', { type: 'range', min: 40, max: 160, value: bpm, oninput: (e) => { bpm = +e.target.value; label.textContent = bpm + ' beats/min'; } });
  const click = (time, acc) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = acc ? 1100 : 800;
    g.gain.setValueAtTime(0.0001, time); g.gain.exponentialRampToValueAtTime(0.25, time + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    o.connect(g).connect(ctx.destination); o.start(time); o.stop(time + 0.07);
    setTimeout(() => { dot.style.background = 'var(--accent)'; onBeat?.(beat); setTimeout(() => (dot.style.background = 'var(--line)'), 90); }, Math.max(0, (time - ctx.currentTime) * 1000));
  };
  const sched = () => { while (next < ctx.currentTime + 0.12) { click(next, beat % 4 === 0); beat++; next += 60 / bpm; } };
  const toggle = btn('Start beat', { cls: 'primary', icon: 'play' });
  const stop = () => { on = false; clearInterval(timer); toggle.innerHTML = '<span>Start beat</span>'; };
  toggle.onclick = async () => {
    if (on) return stop();
    ctx = ctx || new AudioContext(); await ctx.resume();
    on = true; beat = 0; next = ctx.currentTime + 0.05; timer = setInterval(sched, 25); toggle.innerHTML = '<span>Stop beat</span>';
  };
  const el = h('div', { class: 'stack', style: { textAlign: 'center' } }, dot, label, range, toggle);
  return { el, stop };
}

// Onset trainer: says a word, listens to how the voice starts, and scores it.
export function onsetTrainer(words = []) {
  let i = 0, va = null, stream = null, results = [], t0 = 0, poll = null;
  const word = h('div', { style: { fontFamily: 'var(--serif)', fontSize: '2.4rem', textAlign: 'center', minHeight: '3.2rem' } }, words[0] || 'Say any word');
  const meter = h('div', { class: 'bar', style: { height: '18px' } }, h('i', { style: { width: '0%' } }));
  const verdict = h('div', { style: { textAlign: 'center', minHeight: '2.6rem', fontSize: '1.1rem' } }, 'Press Start, then say the word with a soft, gentle start.');
  const score = h('div', { class: 'row', style: { justifyContent: 'center' } });
  const start = btn('Start listening', { cls: 'primary', icon: 'mic' });
  const hear = speakBtn('Hear it', () => words[i], { opts: () => ({ lang: store.get().profile.lang, rate: 0.75 }) });
  const next = btn('Next word', { icon: 'arrow', onclick: () => { i = (i + 1) % words.length; word.textContent = words[i]; } });
  const drawScore = () => { score.innerHTML = ''; results.slice(-12).forEach((q) => score.append(h('span', { class: 'dot', style: { width: '14px', height: '14px', background: q === 'gentle' ? 'var(--good)' : q === 'medium' ? 'var(--warn)' : 'var(--bad)' }, title: q }))); };
  const stop = () => { clearInterval(poll); va?.stop(); stream?.getTracks().forEach((t) => t.stop()); va = null; start.innerHTML = '<span>Start listening</span>'; if (t0) logMinutes((performance.now() - t0) / 60000); t0 = 0; };
  start.onclick = async () => {
    if (va) return stop();
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } }); }
    catch { toast('Allow the microphone to use this drill.'); return; }
    va = new VoiceAnalyzer(stream); await va.start(); t0 = performance.now();
    start.innerHTML = '<span>Stop</span>';
    poll = setInterval(() => { meter.firstChild.style.width = Math.min(100, va.level * 100) + '%'; }, 60);
    va.addEventListener('onset', (e) => {
      const q = onsetQuality(e.detail.rise); results.push(q); drawScore();
      verdict.innerHTML = q === 'gentle' ? '<b style="color:var(--good)">Gentle start.</b> That is the feeling to remember.' : q === 'medium' ? '<b style="color:var(--warn)">Fairly gentle.</b> Let a little air out first, then let the sound grow.' : '<b style="color:var(--bad)">Hard start.</b> Relax your throat and try again, softer, like a sigh.';
      if (q === 'gentle' && words.length) setTimeout(() => { i = (i + 1) % words.length; word.textContent = words[i]; }, 900);
    });
  };
  const el = h('div', { class: 'stack' }, word, meter, verdict, score, h('div', { class: 'row', style: { justifyContent: 'center' } }, start, words.length ? hear : null, words.length ? next : null));
  return { el, stop, results: () => results };
}
