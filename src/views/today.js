import { h, fmtMin } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { store, today, streak, uid } from '../lib/store.js';
import { pageHead, ratingScale, link, btn } from '../lib/ui.js';
import { startTour } from '../lib/tour.js';
import { FACTS, MYTHS } from '../data/learn.js';
import { TECHNIQUES } from '../data/techniques.js';

const AFFIRM = [
  'What I say matters more than how smoothly I say it.',
  'I am allowed to take my time. Good listeners will wait.',
  'Every word I say instead of avoiding is a win.',
  'Stuttering is something I do, not who I am.',
  'I can stutter and still be clear, kind and confident.',
  'My voice deserves to be heard, bumps and all.',
  'Practice, not perfection.',
];

export function buildPlan(profile, dayIndex) {
  const g = profile.goals || [];
  const tech = TECHNIQUES.filter((t) => profile.age === 'kid' ? t.family === 'Kids' || t.id === 'breathing' || t.id === 'easy-onset' : t.family !== 'Kids');
  const t = tech[dayIndex % tech.length];
  const items = [
    { key: 'breath', title: 'Two minutes of belly breathing', href: '#/calm/breath', icon: 'calm', min: 2 },
    { key: 'technique', title: `Technique: ${t.title}`, href: '#/techniques/' + t.id, icon: 'tech', min: t.minutes },
  ];
  if (profile.age === 'kid') items.push({ key: 'kids', title: 'Play a smooth-talking game', href: '#/kids', icon: 'kids', min: 5 });
  else items.push({ key: 'read', title: 'Read a passage aloud with the coach', href: '#/read', icon: 'read', min: 3 });
  items.push({ key: 'camera', title: 'Free talk in the Speech Camera', href: '#/camera', icon: 'camera', min: 3 });
  if (g.includes('avoid') || g.includes('name')) items.push({ key: 'words', title: 'Practise three hard words', href: '#/words', icon: 'words', min: 3 });
  if (g.includes('phone') || g.includes('present') || dayIndex % 2) items.push({ key: 'scenario', title: 'One real-life role-play', href: '#/scenarios', icon: 'scenes', min: 4 });
  if (g.includes('anxiety') || dayIndex % 3 === 0) items.push({ key: 'calm', title: 'Write one thought record', href: '#/calm/thoughts', icon: 'heart', min: 3 });
  if (g.includes('write')) items.push({ key: 'write', title: 'Five-minute free-write', href: '#/write', icon: 'write', min: 5 });
  return items;
}

export function render(root) {
  const s = store.get(), P = s.profile;
  const d = today();
  const dayIndex = Math.floor(Date.now() / 86400000);
  const plan = buildPlan(P, dayIndex);
  const done = s.plan.date === d ? s.plan.done : [];
  const hr = new Date().getHours();
  const greet = (hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening') + (P.name ? ', ' + P.name : '');
  const mins = s.minutes[d] || 0;
  const lastRating = s.ratings.find((r) => r.date === d);
  const fact = dayIndex % 2 ? FACTS[dayIndex % FACTS.length] : null;
  const myth = !fact ? MYTHS[dayIndex % MYTHS.length] : null;
  const lastSess = s.sessions[s.sessions.length - 1];

  root.append(
    pageHead(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }), greet, AFFIRM[dayIndex % AFFIRM.length], btn('Where do I start?', { cls: 'ghost sm', icon: 'info', onclick: startTour })),
    h('div', { class: 'grid g4' },
      h('div', { class: 'card stat' }, h('b', {}, String(streak())), h('span', {}, 'day streak')),
      h('div', { class: 'card stat' }, h('b', {}, fmtMin(mins)), h('span', {}, 'practised today')),
      h('div', { class: 'card stat' }, h('b', {}, `${done.filter((k) => plan.some((p) => p.key === k)).length}/${plan.length}`), h('span', {}, 'plan steps done')),
      h('div', { class: 'card stat' }, h('b', {}, lastSess ? lastSess.pctSS + '%' : '–'), h('span', {}, 'last session %SS'))),
    h('div', { class: 'grid g2', style: { marginTop: '16px' } },
      h('div', { class: 'card' },
        h('h2', {}, 'Today\'s plan'),
        h('p', { class: 'small muted' }, `About ${plan.reduce((a, b) => a + b.min, 0)} minutes. Short daily practice beats long weekly sessions.`),
        h('ul', { class: 'list' }, plan.map((p) => h('li', {}, h('a', { href: p.href, class: 'row', style: { color: 'inherit', textDecoration: 'none' } },
          h('span', { html: done.includes(p.key) ? `<span style="color:var(--good)">${icon('check', 20)}</span>` : icon(p.icon, 20) }),
          h('span', { style: { flex: 1, textDecoration: done.includes(p.key) ? 'line-through' : '' } }, p.title),
          h('span', { class: 'small muted' }, p.min + ' min')))))),
      h('div', { class: 'stack' },
        h('div', { class: 'card' },
          h('h3', {}, P.age === 'kid' || P.age === 'parent' ? 'How was talking today?' : 'Rate today\'s speech'),
          h('p', { class: 'small muted' }, 'The 0–9 severity rating used in clinics. Rate the whole day, not one moment.'),
          ratingScale(lastRating?.value ?? null, (v) => store.update((st) => { st.ratings = st.ratings.filter((r) => r.date !== d); st.ratings.push({ id: uid(), date: d, value: v }); }))),
        h('div', { class: 'card' },
          h('div', { class: 'eyebrow' }, fact ? 'Did you know' : 'Myth vs fact'),
          fact ? h('p', {}, h('b', {}, fact.n + ' '), fact.t) : h('div', {}, h('p', { style: { textDecoration: 'line-through' }, class: 'muted' }, myth.m), h('p', {}, myth.f)),
          fact ? h('div', { class: 'small muted' }, fact.src) : null))),
    h('h2', { style: { marginTop: '28px' } }, 'Jump in'),
    h('div', { class: 'grid g3' },
      [['camera', 'Speech Camera', 'Talk freely while the coach watches voice, pace and face tension.'],
        ['read', 'Reading Lab', 'Passages for every age in six languages, with word-by-word tracking.'],
        ['checkup', 'Fluency Check-up', 'A 10-minute assessment with a printable report.'],
        ['scenarios', 'Real-life Practice', 'Order coffee, book a doctor, nail the interview.'],
        ['calm', 'Calm & Confidence', 'Breathing, thought records and a fear ladder.'],
        ['tools', 'Everyday Tools', 'Echo feedback, metronome, intro cards and a phone script.']].map(([id, t, dsc]) => h('a', { class: 'card tile', href: '#/' + id, html: `${icon(id === 'scenarios' ? 'scenes' : id === 'calm' ? 'calm' : id, 24)}<h3 style="margin-top:10px">${t}</h3><p class="small muted" style="margin:0">${dsc}</p>` }))),
    !s.checkups.length ? h('div', { class: 'note green', style: { marginTop: '20px' } }, 'New here? ', h('a', { href: '#/checkup' }, 'Take the check-up'), ' first. It gives you a starting point, so you can see your progress later.') : null,
  );
  if (!P.toured) setTimeout(() => location.hash.startsWith('#/today') || !location.hash || location.hash === '#/' ? startTour() : null, 350);
}
export { link };
