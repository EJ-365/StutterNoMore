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
  let i = 0, va = null, stream = null, results = [], t0 = 0, poll = null, readyT = null, hardRun = 0;
  let level = store.get().settings.onsetLevel || 'normal';
  const LEVELS = [['easy', 'Beginner'], ['normal', 'Standard'], ['strict', 'Advanced']];
  const word = h('div', { class: 'onset-word' }, words[0] || 'Say any word');
  const meter = h('div', { class: 'bar', style: { height: '12px' }, title: 'Microphone level' }, h('i', { style: { width: '0%' } }));
  const curve = h('canvas', { class: 'onset-curve', role: 'img', 'aria-label': 'Shape of your last word start' });
  const verdict = h('div', { class: 'onset-verdict', 'aria-live': 'polite' }, 'Press Start listening, wait for "Listening", then say the word.');
  const tally = h('div', { class: 'small muted', style: { textAlign: 'center' } });
  const score = h('div', { class: 'row', style: { justifyContent: 'center', gap: '6px' } });
  const levelRow = h('div', { class: 'row', style: { justifyContent: 'center' } }, h('span', { class: 'small muted' }, 'Level:'),
    LEVELS.map(([id, label]) => h('button', { type: 'button', class: 'chip' + (id === level ? ' on' : ''), 'data-level': id, onclick: (e) => {
      level = id; store.update((s) => { s.settings.onsetLevel = id; });
      [...levelRow.querySelectorAll('.chip')].forEach((c) => c.classList.toggle('on', c.dataset.level === id));
    } }, label)));
  const start = btn('Start listening', { cls: 'primary', icon: 'mic' });
  const hear = speakBtn('Hear it', () => words[i], { opts: () => ({ lang: store.get().profile.lang, rate: 0.75 }) });
  const nextWord = () => { if (!words.length) return; i = (i + 1) % words.length; word.textContent = words[i]; };
  const next = btn('Next word', { icon: 'arrow', onclick: nextWord });
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const QCOL = { gentle: '--good', medium: '--warn', hard: '--bad' };
  const drawCurve = (pts = null, rise = 0, q = null) => {
    const w = curve.clientWidth || 520, ht = 120, dpr = window.devicePixelRatio || 1;
    curve.width = w * dpr; curve.height = ht * dpr;
    const g = curve.getContext('2d'); g.scale(dpr, dpr);
    const L = 8, R = 8, T = 10, B = 18, X = (ms) => L + (Math.min(ms, 600) / 600) * (w - L - R), Y = (v) => T + (1 - v) * (ht - T - B);
    g.font = '11px Inter, sans-serif'; g.fillStyle = css('--muted'); g.strokeStyle = css('--line'); g.lineWidth = 1;
    g.beginPath(); g.moveTo(L, Y(0)); g.lineTo(w - R, Y(0)); g.stroke();
    [0, 200, 400, 600].forEach((ms) => g.fillText(ms + ' ms', Math.min(w - 40, X(ms)), ht - 4));
    // the target: a smooth slope reaching full voice after about a quarter of a second
    g.setLineDash([5, 4]); g.strokeStyle = css('--good'); g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(250), Y(0.92)); g.lineTo(X(600), Y(0.98)); g.stroke(); g.setLineDash([]);
    g.fillStyle = css('--good'); g.fillText('target: smooth slope', X(260), Y(0.92) + 14);
    if (!pts?.length) return;
    g.strokeStyle = css(QCOL[q] || '--accent'); g.lineWidth = 2.5; g.beginPath();
    pts.forEach(([ms, v], k) => (k ? g.lineTo(X(ms), Y(v)) : g.moveTo(X(ms), Y(v)))); g.stroke();
    g.fillStyle = g.strokeStyle; g.fillRect(X(rise) - 1, T, 2, ht - T - B);
  };
  const drawScore = () => {
    score.innerHTML = '';
    results.slice(-12).forEach((q) => score.append(h('span', { class: 'dot', style: { width: '14px', height: '14px', background: `var(${QCOL[q]})` }, title: q })));
    const g = results.filter((q) => q === 'gentle').length;
    tally.textContent = results.length ? `${g} gentle out of ${results.length} tries` : '';
  };
  const say = (html) => { verdict.innerHTML = html; };
  const ttsBusy = () => hasTTS && window.speechSynthesis.speaking;
  const stop = () => {
    clearInterval(poll); clearTimeout(readyT); va?.stop(); stream?.getTracks().forEach((t) => t.stop()); va = null; stream = null;
    start.innerHTML = '<span>Start listening</span>'; start.classList.add('primary');
    if (t0) logMinutes((performance.now() - t0) / 60000); t0 = 0;
  };
  start.onclick = async () => {
    if (va) { stop(); say('Stopped. Press Start listening to try again.'); return; }
    start.disabled = true; say('<span class="spinner" aria-hidden="true"></span> Opening the microphone…');
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
    catch { start.disabled = false; say('<b style="color:var(--bad)">The microphone is blocked.</b> Allow it in the address bar, then press Start listening again.'); return; }
    va = new VoiceAnalyzer(stream); await va.start(); t0 = performance.now(); start.disabled = false;
    start.innerHTML = '<span>Stop</span>'; start.classList.remove('primary');
    say('Getting ready… stay quiet for a second while the app hears your room.');
    readyT = setTimeout(() => say(`<b>Listening.</b> Breathe in, let a little air out, then say “${word.textContent}” softly.`), 1300);
    poll = setInterval(() => { meter.firstChild.style.width = Math.min(100, va.level * 100) + '%'; }, 60);
    va.addEventListener('onsetquiet', () => { if (!ttsBusy()) say('Too quiet to judge. Speak a little louder or move closer to the microphone.'); });
    va.addEventListener('onset', (e) => {
      if (ttsBusy()) return; // ignore the app's own voice
      const q = onsetQuality(e.detail.rise, level); results.push(q); drawScore(); drawCurve(e.detail.curve, e.detail.rise, q);
      hardRun = q === 'hard' ? hardRun + 1 : 0;
      const ms = Math.round(e.detail.rise);
      if (q === 'gentle') say(`<b style="color:var(--good)">Gentle start</b> (${ms} ms). That is the feeling to remember.`);
      else if (q === 'medium') say(`<b style="color:var(--warn)">Almost</b> (${ms} ms). Let a little air out first, then let the sound grow.`);
      else if (hardRun >= 3) say(`<b style="color:var(--bad)">Still a hard start</b> (${ms} ms). Try a sigh first: say “hhh…${word.textContent}”, or switch the level to Beginner.`);
      else say(`<b style="color:var(--bad)">Hard start</b> (${ms} ms). Your voice jumped to full volume. Relax your throat and start softer, like a sigh.`);
      if (q === 'gentle' && words.length) setTimeout(nextWord, 1100);
    });
  };
  const el = h('div', { class: 'stack onset' }, word, curve, meter, verdict, tally, score, levelRow,
    h('div', { class: 'row', style: { justifyContent: 'center' } }, start, words.length ? hear : null, words.length ? next : null));
  requestAnimationFrame(() => drawCurve());
  return { el, stop, results: () => results };
}
