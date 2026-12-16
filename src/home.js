import '@fontsource/geist-sans/400.css';
import '@fontsource/geist-sans/500.css';
import '@fontsource/geist-sans/600.css';
import '@fontsource/geist-mono/400.css';
import '@fontsource/geist-mono/500.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles/home.css';
import { GLOSSARY } from './data/glossary.js';

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js').catch(() => {});

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Install: use the browser prompt when it is offered, otherwise explain how.
let deferred = null;
const installBtn = $('installBtn');
const installTip = $('installTip');
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (standalone) installBtn.hidden = true;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
installBtn.addEventListener('click', async () => {
  if (deferred) {
    deferred.prompt();
    await deferred.userChoice.catch(() => {});
    deferred = null;
    return;
  }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  installTip.textContent = ios
    ? 'On iPhone or iPad: tap Share, then "Add to Home Screen".'
    : 'In Chrome or Edge: click the install icon at the right end of the address bar, or open the browser menu and choose "Install StutterNoMore".';
  installTip.hidden = false;
});
window.addEventListener('appinstalled', () => { installBtn.hidden = true; installTip.hidden = true; });

$('copyEmail')?.addEventListener('click', async (e) => {
  const label = e.currentTarget.querySelector('span');
  try { await navigator.clipboard.writeText('eebudonihian@gmail.com'); label.textContent = 'Copied'; setTimeout(() => { label.textContent = 'Copy email'; }, 1800); }
  catch { location.href = 'mailto:eebudonihian@gmail.com'; }
});

// Hero spotlight follows the pointer.
const hero = $('hero');
hero.addEventListener('pointermove', (e) => {
  const r = hero.getBoundingClientRect();
  hero.style.setProperty('--mx', `${e.clientX - r.left}px`);
  hero.style.setProperty('--my', `${e.clientY - r.top}px`);
});

// Reveal and count up as sections scroll into view.
function countUp(el) {
  const to = Number(el.dataset.count);
  if (reduced || !to) return;
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / 1200);
    el.textContent = Math.round(to * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  el.textContent = '0';
  requestAnimationFrame(step);
}
const io = new IntersectionObserver((entries) => {
  for (const en of entries) {
    if (!en.isIntersecting) continue;
    en.target.dataset.shown = '';
    en.target.querySelectorAll('[data-count]').forEach(countUp);
    io.unobserve(en.target);
  }
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
document.querySelectorAll('[data-reveal], .tile').forEach((n) => io.observe(n));

// Speech Camera demo: an example session, not real data.
const SCENES = [
  { said: 'Hi, my name is J-J-James and I\'d like a coffee.', at: 'J-J-James', kind: 'Repetition', word: '"J-J-James"', why: 'same sound 3 times in 0.9 s', tag: 'face tension rising', warn: true, m: [0.72, 0.38, 0.6],
    cue: '<b>Slide into it.</b> Stretch the first sound gently: "Jjjames."' },
  { said: 'Can I book a table for … Thursday?', at: '…', kind: 'Block', word: '"Thursday"', why: '1.4 s of silence, eyes shut on the word', tag: 'eyes closed · 0.8 s', warn: true, m: [0.64, 0.52, 0.12],
    cue: '<b>Try a gentle start.</b> Let a little air out, then ease into the sound.' },
  { said: 'Okay, I\'ll see you there then.', at: 'see you there', kind: 'Unclear', word: '"see you there then"', why: 'voice faded to a third of your usual level', tag: 'mouth barely moving', warn: true, m: [0.3, 0.22, 0.14],
    cue: '<b>Open up.</b> Keep your voice strong to the end of the sentence.' },
  { said: 'Turning my head while I talk is fine.', at: null, kind: 'Not counted', word: 'Head turn', why: 'normal movement, no speech trouble near it', tag: 'calibrated to your relaxed face', warn: false, m: [0.18, 0.12, 0.62],
    cue: '<b>Smooth stretch: 12 s.</b> Your longest so far today.' }
];
const cam = $('demoCam'), said = $('demoSaid'), flag = $('demoFlag'), cue = $('demoCue'), tag = $('demoTag');
const meters = ['mTension', 'mNerves', 'mMouth'].map($);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
function setMeters(m) { meters.forEach((b, i) => { b.style.width = `${Math.round(m[i] * 100)}%`; b.classList.toggle('hi', i < 2 && m[i] > 0.5); }); }
function play(i) {
  const s = SCENES[i];
  timers.forEach(clearTimeout); timers = [];
  flag.classList.remove('show'); cue.classList.remove('show');
  cam.dataset.scene = '';
  tag.textContent = 'listening…'; tag.classList.remove('warn');
  setMeters([0.15, 0.1, 0.4]);
  const hit = s.at ? s.said.indexOf(s.at) : -1;
  const render = (n, caret = true) => {
    const text = s.said.slice(0, n);
    let html = esc(text);
    if (hit >= 0 && n > hit) html = esc(text.slice(0, hit)) + `<mark style="background:none;color:var(--warm)">${esc(text.slice(hit, Math.min(n, hit + s.at.length)))}</mark>` + esc(text.slice(hit + s.at.length));
    said.innerHTML = html + (caret ? '<span class="caret"></span>' : '');
  };
  if (reduced) { render(s.said.length, false); hitScene(s, i); return; }
  let n = 0;
  const type = () => {
    n++; render(n);
    if ((hit >= 0 && n === hit + 1) || (hit < 0 && n === 8)) hitScene(s, i);
    if (n < s.said.length) later(type, 34 + Math.random() * 40);
    else later(() => play((i + 1) % SCENES.length), 3600);
  };
  later(type, 400);
}
function hitScene(s, i) {
  cam.dataset.scene = String(i);
  tag.textContent = s.tag; tag.classList.toggle('warn', s.warn);
  setMeters(s.m);
  $('demoKind').textContent = s.kind; $('demoWord').textContent = s.word; $('demoWhy').textContent = s.why;
  flag.classList.toggle('ok', !s.warn);
  later(() => flag.classList.add('show'), 500);
  cue.innerHTML = s.cue;
  later(() => cue.classList.add('show'), 1100);
}
play(0);

// Reading Lab tile: words light up one by one.
const PASSAGE = 'When the sunlight strikes raindrops in the air, they act as a prism and form a rainbow.';
const read = $('readDemo');
read.innerHTML = '<div class="meta"><span>The Rainbow Passage</span><span>level 3</span><span>choral reading</span></div><p>' +
  PASSAGE.split(' ').map((w) => `<span>${w}</span>`).join(' ') + '</p>';
const words = [...read.querySelectorAll('p span')];
let wi = 0;
function readStep() {
  words.forEach((w, k) => { w.className = k < wi ? 'done' : k === wi ? 'now' : ''; });
  wi = wi >= words.length ? 0 : wi + 1;
}
if (reduced) words.forEach((w) => (w.className = 'done'));
else { readStep(); setInterval(readStep, 520); }

// Breathing tile.
const breathe = $('breatheTxt');
if (!reduced) { let inhale = true; setInterval(() => { inhale = !inhale; breathe.textContent = inhale ? 'breathe in' : 'breathe out'; }, 4000); }

// Glossary tile.
const PICK = ['Block', 'Easy onset', '%SS', 'Pull-out', 'Prolongation'];
const GLOSS = PICK.map((p) => GLOSSARY.find(([t]) => t.startsWith(p))).filter(Boolean).map(([t, d]) => [t.replace(/ \(.*\)$/, ''), d]);
const gloss = $('glossTerm').parentElement;
let gi = 0;
if (GLOSS[0]) { $('glossTerm').textContent = GLOSS[0][0]; $('glossDef').textContent = GLOSS[0][1]; }
if (!reduced) setInterval(() => {
  gloss.classList.add('fade');
  setTimeout(() => { gi = (gi + 1) % GLOSS.length; $('glossTerm').textContent = GLOSS[gi][0]; $('glossDef').textContent = GLOSS[gi][1]; gloss.classList.remove('fade'); }, 320);
}, 3200);
