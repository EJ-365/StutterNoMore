import './styles/app.css';
import { store } from './lib/store.js';
import { h } from './lib/dom.js';
import { icon } from './lib/icons.js';
import { ttsDefaults } from './lib/speech.js';
import { stopAllSpeech } from './lib/ui.js';

export const VERSION = '1.3.0';

const NAV = [
  ['Daily', [['today', 'Today', 'today'], ['camera', 'Speech Camera', 'camera'], ['read', 'Reading Lab', 'read'], ['checkup', 'Fluency Check-up', 'checkup']]],
  ['Train', [['techniques', 'Techniques', 'tech'], ['words', 'Hard Words', 'words'], ['scenarios', 'Real-life Practice', 'scenes'], ['write', 'Write Flow', 'write']]],
  ['Feel', [['calm', 'Calm & Confidence', 'calm'], ['kids', 'Kids Zone', 'kids']]],
  ['You', [['progress', 'Progress', 'progress'], ['tools', 'Everyday Tools', 'tools'], ['learn', 'Learn', 'learn'], ['settings', 'Settings', 'settings']]],
];

const ROUTES = {
  today: () => import('./views/today.js'),
  camera: () => import('./views/camera.js'),
  read: () => import('./views/read.js'),
  checkup: () => import('./views/checkup.js'),
  techniques: () => import('./views/techniques.js'),
  words: () => import('./views/words.js'),
  scenarios: () => import('./views/scenarios.js'),
  write: () => import('./views/write.js'),
  calm: () => import('./views/calm.js'),
  kids: () => import('./views/kids.js'),
  progress: () => import('./views/progress.js'),
  tools: () => import('./views/tools.js'),
  learn: () => import('./views/learn.js'),
  settings: () => import('./views/settings.js'),
  welcome: () => import('./views/welcome.js'),
};

export function applySettings() {
  const s = store.get().settings;
  const d = document.documentElement;
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  d.dataset.theme = dark ? 'dark' : 'light';
  d.dataset.contrast = s.contrast ? '1' : '0';
  d.dataset.large = s.largeText || store.get().profile.age === 'senior' ? '1' : '0';
  d.dataset.motion = s.reduceMotion ? 'reduce' : '';
  d.lang = (store.get().profile.lang || 'en').split('-')[0];
  Object.assign(ttsDefaults, { lang: store.get().profile.lang || 'en-US', voice: s.voice, rate: s.ttsRate });
}

function renderNav(current) {
  const side = document.getElementById('side');
  side.innerHTML = '';
  side.append(h('a', { class: 'brand', href: './index.html', title: 'StutterNoMore home' }, h('img', { src: './icons/icon.svg', alt: '' }), h('b', {}, 'StutterNoMore')));
  for (const [label, items] of NAV) {
    side.append(h('div', { class: 'navlabel' }, label));
    const nav = h('nav', { class: 'nav' });
    for (const [id, text, ic] of items) {
      const a = h('a', { href: '#/' + id, class: id === current ? 'on' : '', 'aria-current': id === current ? 'page' : null, html: icon(ic, 19) + `<span>${text}</span>` });
      a.addEventListener('click', () => side.classList.remove('open'));
      nav.append(a);
    }
    side.append(nav);
  }
  side.append(h('div', { class: 'foot' }, h('a', { href: './index.html', style: { color: 'inherit' } }, 'About'), h('span', { class: 'ver', title: 'App version' }, 'v' + VERSION)));
}

let cleanup = null;
let seq = 0;

async function route() {
  const hash = location.hash.replace(/^#\/?/, '') || 'today';
  const [name, ...rest] = hash.split('/');
  const prof = store.get().profile;
  const target = !prof.onboarded && name !== 'welcome' && name !== 'learn' ? 'welcome' : (ROUTES[name] ? name : 'today');
  if (target !== name) { location.hash = '#/' + target; return; }
  const my = ++seq;
  try { await cleanup?.(); } catch {}
  stopAllSpeech();
  cleanup = null;
  renderNav(target);
  const view = document.getElementById('view');
  view.innerHTML = '';
  const page = h('div', { class: 'page' });
  view.append(page);
  const slow = setTimeout(() => page.append(h('div', { class: 'loading', role: 'status' }, h('span', { class: 'spinner lg' }), 'Loading…')), 150);
  let mod;
  try { mod = await ROUTES[target](); } catch {
    clearTimeout(slow);
    if (my !== seq) return;
    page.innerHTML = '';
    page.append(h('div', { class: 'card', style: { maxWidth: '520px' } }, h('h2', {}, 'This page did not load'), h('p', { class: 'muted' }, 'Check your connection, then try again. Pages you have opened before work offline.'), h('button', { class: 'btn primary', onclick: () => location.reload() }, 'Try again')));
    return;
  }
  clearTimeout(slow);
  if (my !== seq) return;
  page.innerHTML = '';
  cleanup = (await mod.render(page, rest.map(decodeURIComponent))) || null;
  view.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  const titles = Object.fromEntries(NAV.flatMap(([, it]) => it.map(([id, t]) => [id, t])));
  document.title = (titles[target] || 'Welcome') + ' · StutterNoMore';
}

document.getElementById('menuBtn').innerHTML = icon('menu', 20);
document.getElementById('menuBtn').onclick = () => document.getElementById('side').classList.toggle('open');
applySettings();
store.subscribe(applySettings);
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
