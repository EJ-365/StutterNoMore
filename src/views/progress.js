import { h, fmtMin } from '../lib/dom.js';
import { store, streak } from '../lib/store.js';
import { pageHead, btn, lineChart, legend } from '../lib/ui.js';
import { severityBand } from '../lib/engine.js';
import { renderReport } from './checkup.js';
import { modal } from '../lib/ui.js';

const cv = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const MODE = (m) => (m || 'free').replace('checkup-', 'Check-up ').replace('scene-', 'Scene: ').replace('drill-', 'Drill: ').replace(/^free$/, 'Free talk').replace(/^slow$/, 'Slow & smooth').replace(/^present$/, 'Presentation').replace(/^reading$/, 'Reading');

export function render(root) {
  const s = store.get();
  const sessions = s.sessions;
  const totalMin = Object.values(s.minutes).reduce((a, b) => a + b, 0);
  const recent = sessions.slice(-5), older = sessions.slice(-10, -5);
  const avg = (arr, k) => (arr.length ? Math.round((arr.reduce((a, b) => a + (b[k] || 0), 0) / arr.length) * 10) / 10 : null);
  const trend = avg(recent, 'pctSS') != null && avg(older, 'pctSS') != null ? Math.round((avg(recent, 'pctSS') - avg(older, 'pctSS')) * 10) / 10 : null;

  const days = [];
  for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const k = d.toISOString().slice(0, 10); days.push({ x: new Date(k), y: s.minutes[k] || 0 }); }

  const csv = () => {
    const rows = [['date', 'mode', 'duration_s', 'syllables', 'stutters', 'pctSS', 'spm', 'eye_closures', 'head_moves', 'avg_tension', 'self_rating']];
    sessions.forEach((x) => rows.push([x.date, x.mode, Math.round(x.durationMs / 1000), x.syllables, x.stutters, x.pctSS, x.spm, x.eyes, x.jerks, x.avgTension ?? '', x.selfRating ?? '']));
    const a = h('a', { href: URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' })), download: 'stutternomore-sessions.csv' }); a.click();
  };

  root.append(pageHead('Progress', 'Your journey so far', 'Stuttering naturally goes up and down from day to day. Look at trends over weeks, not single sessions.',
    [btn('Export CSV', { icon: 'download', onclick: csv, disabled: !sessions.length }), btn('Print', { icon: 'print', onclick: () => print() })]),
    h('div', { class: 'grid g4' },
      h('div', { class: 'card stat' }, h('b', {}, String(streak())), h('span', {}, 'day streak')),
      h('div', { class: 'card stat' }, h('b', {}, fmtMin(totalMin)), h('span', {}, 'total practice')),
      h('div', { class: 'card stat' }, h('b', {}, String(sessions.length)), h('span', {}, 'coached sessions')),
      h('div', { class: 'card stat' }, h('b', {}, trend == null ? '–' : (trend > 0 ? '+' : '') + trend), h('span', {}, '%SS change, last 5 vs previous 5'))),
    h('div', { class: 'grid g2', style: { marginTop: '16px' } },
      h('div', { class: 'card' }, h('h3', {}, 'Syllables stuttered per session'),
        lineChart([{ color: cv('--accent2'), points: sessions.map((x) => ({ x: new Date(x.date), y: x.pctSS })) }], { yLabel: '%SS', bands: [{ from: 0, to: 2, color: 'rgba(31,107,87,.08)' }] }),
        h('p', { class: 'small muted' }, 'Shaded: under 2%, the typical range.')),
      h('div', { class: 'card' }, h('h3', {}, 'Severity ratings (0–9)'),
        lineChart([{ color: cv('--accent'), points: s.ratings.map((r) => ({ x: new Date(r.date), y: r.value })) }, { color: cv('--warn'), points: sessions.filter((x) => x.selfRating != null).map((x) => ({ x: new Date(x.date), y: x.selfRating })) }], { yMax: 9 }),
        legend([[cv('--accent'), 'daily rating'], [cv('--warn'), 'after a session']])),
      h('div', { class: 'card' }, h('h3', {}, 'Practice minutes, last 30 days'), lineChart([{ color: cv('--accent'), points: days }], { yLabel: 'minutes' })),
      h('div', { class: 'card' }, h('h3', {}, 'Speech rate and face tension'),
        lineChart([{ color: cv('--accent'), points: sessions.filter((x) => x.spm).map((x) => ({ x: new Date(x.date), y: x.spm / 3 })) }, { color: cv('--warn'), points: sessions.filter((x) => x.avgTension != null).map((x) => ({ x: new Date(x.date), y: x.avgTension })) }], { yMax: 100 }),
        legend([[cv('--accent'), 'syllables/min ÷ 3'], [cv('--warn'), 'average face tension %']]))),
    h('div', { class: 'grid g2', style: { marginTop: '16px' } },
      h('div', { class: 'card' }, h('h3', {}, 'Check-ups'), s.checkups.length ? h('ul', { class: 'list' }, s.checkups.slice().reverse().map((c, i, arr) => h('li', { class: 'row between' },
        h('span', {}, new Date(c.date).toLocaleDateString(), ' · impact ', c.impact, '/100 · rating ', c.rating, '/9'),
        btn('Open report', { cls: 'sm', onclick: () => modal(h('div', { style: { maxWidth: '100%' } }, renderReport(c, arr[i + 1]))) })))) : h('div', { class: 'empty small' }, h('a', { href: '#/checkup' }, 'Take your first check-up'))),
      h('div', { class: 'card' }, h('h3', {}, 'Courage'),
        h('ul', { class: 'list small' },
          h('li', {}, `Fear-ladder steps climbed: ${s.ladder.filter((x) => x.done).length} of ${s.ladder.length}`),
          h('li', {}, `Role-plays done: ${s.scenarios.length}${s.scenarios.length ? ` · average nerves ${avg(s.scenarios, 'before')} → ${avg(s.scenarios, 'after')}` : ''}`),
          h('li', {}, `Hard words practised: ${s.fearedWords.reduce((a, w) => a + w.practiced, 0)} times across ${s.fearedWords.length} words`),
          h('li', {}, `Thought records: ${s.thoughts.length}${s.thoughts.length ? ` · anxiety ${avg(s.thoughts, 'before')} → ${avg(s.thoughts, 'after')}` : ''}`),
          h('li', {}, `Writing checks: ${s.writing.length}`)))),
    h('div', { class: 'card', style: { marginTop: '16px' } }, h('h3', {}, 'Session history'),
      sessions.length ? h('div', { style: { overflowX: 'auto' } }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Date', 'Activity', 'Length', '%SS', 'Band', 'Syll/min', 'Eyes', 'Rating'].map((t) => h('th', {}, t)))),
        h('tbody', {}, sessions.slice().reverse().slice(0, 60).map((x) => h('tr', {}, h('td', {}, new Date(x.date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })), h('td', {}, x.title || MODE(x.mode)), h('td', {}, Math.round(x.durationMs / 1000) + 's'), h('td', {}, x.pctSS + '%'), h('td', {}, severityBand(x.pctSS).label), h('td', {}, x.spm || '–'), h('td', {}, x.camera ? x.eyes : '–'), h('td', {}, x.selfRating ?? '–'))))))
        : h('div', { class: 'empty' }, 'No sessions yet. ', h('a', { href: '#/camera' }, 'Open the Speech Camera'), ' to record your first one.')));
}
