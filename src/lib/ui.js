import { h, esc } from './dom.js';
import { icon } from './icons.js';
import { speak, stopSpeaking, hasTTS } from './speech.js';

export function pageHead(eyebrow, title, sub, actions) {
  return h('div', { class: 'page-head' },
    h('div', {}, eyebrow ? h('div', { class: 'eyebrow' }, eyebrow) : null, h('h1', {}, title), sub ? h('p', {}, sub) : null),
    actions ? h('div', { class: 'row noprint' }, actions) : null);
}

export function btn(label, opts = {}) {
  const b = h('button', { class: 'btn ' + (opts.cls || ''), type: 'button', onclick: opts.onclick, title: opts.title, 'aria-label': opts.aria });
  b.innerHTML = (opts.icon ? icon(opts.icon, opts.size || 18) : '') + (label ? `<span>${esc(label)}</span>` : '');
  if (opts.disabled) b.disabled = true;
  return b;
}

// Read-aloud button that toggles: tap to hear, tap again to stop.
let speaking = null;
let speakSeq = 0;
export function speakBtn(label, getText, { cls = '', opts = {}, icon: ic = 'speaker' } = {}) {
  if (!hasTTS) return '';
  const b = btn(label, { cls, icon: ic });
  const reset = () => { b.innerHTML = icon(ic, 18) + `<span>${esc(label)}</span>`; b.setAttribute('aria-pressed', 'false'); if (speaking === b) speaking = null; };
  b._reset = reset;
  b.setAttribute('aria-pressed', 'false');
  b.onclick = () => {
    if (speaking === b) { speakSeq++; stopSpeaking(); reset(); return; }
    const text = String(getText() || '').trim();
    stopSpeaking(); speaking?._reset?.();
    if (!text) return;
    const my = ++speakSeq;
    speaking = b;
    b.innerHTML = icon('stop', 18) + '<span>Stop</span>'; b.setAttribute('aria-pressed', 'true');
    speak(text, { ...(typeof opts === 'function' ? opts() : opts), onend: () => { if (my === speakSeq && speaking === b) reset(); } });
  };
  return b;
}
export function stopAllSpeech() { stopSpeaking(); speaking?._reset?.(); }

export function link(label, href, opts = {}) {
  const a = h('a', { class: 'btn ' + (opts.cls || ''), href });
  a.innerHTML = (opts.icon ? icon(opts.icon, 18) : '') + `<span>${esc(label)}</span>`;
  return a;
}

export function ratingScale(value, onChange, { min = 0, max = 9, low = '0 = no stuttering', high = '9 = extremely severe' } = {}) {
  const wrap = h('div', {});
  const grid = h('div', { class: 'scale', style: { gridTemplateColumns: `repeat(${max - min + 1}, 1fr)` }, role: 'radiogroup' });
  for (let i = min; i <= max; i++) {
    const b = h('button', { type: 'button', class: value === i ? 'on' : '', role: 'radio', 'aria-checked': String(value === i) }, String(i));
    b.onclick = () => { [...grid.children].forEach((c) => { c.classList.remove('on'); c.setAttribute('aria-checked', 'false'); }); b.classList.add('on'); b.setAttribute('aria-checked', 'true'); onChange(i); };
    grid.append(b);
  }
  wrap.append(grid, h('div', { class: 'scale-l' }, h('span', {}, low), h('span', {}, high)));
  return wrap;
}

export function modal(content, { onclose } = {}) {
  const bg = h('div', { class: 'modal-bg' });
  const box = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' });
  box.append(content);
  bg.append(box);
  const close = () => { bg.remove(); document.removeEventListener('keydown', key); onclose?.(); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  document.addEventListener('keydown', key);
  document.body.append(bg);
  return close;
}

function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

// Simple responsive line chart. series: [{label, color, points:[{x: Date|number, y}]}]
export function lineChart(series, { height = 200, yMin = 0, yMax = null, yLabel = '', dates = true, bands = [] } = {}) {
  const c = h('canvas', { class: 'chart', style: { height: height + 'px' }, role: 'img', 'aria-label': yLabel || 'chart' });
  const draw = () => {
    const w = c.clientWidth || 600, dpr = window.devicePixelRatio || 1;
    c.width = w * dpr; c.height = height * dpr;
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    const ink = cssVar('--muted'), line = cssVar('--line');
    const all = series.flatMap((s) => s.points);
    g.font = '11px Inter, sans-serif'; g.fillStyle = ink;
    if (!all.length) { g.fillText('No data yet', w / 2 - 30, height / 2); return; }
    const xs = all.map((p) => +p.x), ys = all.map((p) => p.y);
    let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 1; x1 += 1; }
    const y0 = yMin, y1 = yMax ?? Math.max(1, ...ys) * 1.15;
    const L = 34, R = 10, T = 10, B = 24;
    const X = (x) => L + ((x - x0) / (x1 - x0)) * (w - L - R);
    const Y = (y) => T + (1 - (y - y0) / (y1 - y0)) * (height - T - B);
    for (const b of bands) { g.fillStyle = b.color; g.fillRect(L, Y(b.to), w - L - R, Y(b.from) - Y(b.to)); }
    g.strokeStyle = line; g.lineWidth = 1; g.fillStyle = ink;
    for (let i = 0; i <= 4; i++) {
      const yv = y0 + ((y1 - y0) * i) / 4, yy = Y(yv);
      g.beginPath(); g.moveTo(L, yy); g.lineTo(w - R, yy); g.stroke();
      g.fillText(String(Math.round(yv * 10) / 10), 4, yy + 4);
    }
    const ticks = Math.min(6, new Set(xs).size);
    for (let i = 0; i < ticks; i++) {
      const xv = x0 + ((x1 - x0) * i) / Math.max(1, ticks - 1);
      const lab = dates ? new Date(xv).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : Math.round(xv) + 's';
      g.fillText(lab, Math.min(w - 40, Math.max(L, X(xv) - 16)), height - 6);
    }
    for (const s of series) {
      const pts = s.points.slice().sort((a, b) => a.x - b.x);
      g.strokeStyle = s.color || cssVar('--accent'); g.lineWidth = 2; g.beginPath();
      let started = false;
      pts.forEach((p) => { if (p.y == null) { started = false; return; } const px = X(+p.x), py = Y(p.y); started ? g.lineTo(px, py) : g.moveTo(px, py); started = true; });
      g.stroke();
      if (pts.length < 60) { g.fillStyle = s.color || cssVar('--accent'); pts.forEach((p) => { if (p.y == null) return; g.beginPath(); g.arc(X(+p.x), Y(p.y), 3, 0, 7); g.fill(); }); }
      if (s.marks) { s.marks.forEach((m) => { g.fillStyle = m.color; g.fillRect(X(m.x) - 1, T, 2, height - T - B); }); }
    }
  };
  requestAnimationFrame(draw);
  const ro = new ResizeObserver(() => draw()); ro.observe(c);
  return c;
}

export function legend(items) {
  return h('div', { class: 'row small muted' }, items.map(([color, label]) => h('span', {}, h('span', { class: 'dot', style: { background: color } }), label)));
}

export function meter(label, opts = {}) {
  const val = h('b', {}, '–');
  const bar = h('div', { class: 'bar' });
  const fill = h('i', { style: { width: '0%' } });
  if (opts.zone) bar.append(h('div', { class: 'zone', style: { left: opts.zone[0] + '%', width: opts.zone[1] - opts.zone[0] + '%' } }));
  bar.append(fill);
  const el = h('div', { class: 'meter' }, h('div', { class: 'top' }, h('span', {}, label), val), bar);
  return {
    el,
    set(pct, text, color) { fill.style.width = Math.max(0, Math.min(100, pct)) + '%'; if (text != null) val.textContent = text; fill.style.background = color || ''; },
    zone(a, b) { let z = bar.querySelector('.zone'); if (!z) { z = h('div', { class: 'zone' }); bar.prepend(z); } z.style.left = a + '%'; z.style.width = b - a + '%'; },
  };
}

export function statCard(value, label) { return h('div', { class: 'stat' }, h('b', {}, String(value)), h('span', {}, label)); }
