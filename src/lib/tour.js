import { h } from './dom.js';
import { icon } from './icons.js';
import { modal, btn } from './ui.js';
import { store } from './store.js';

// A short "where do I start" walkthrough. Shown once after setup; can be replayed from Today.
const STEPS = (kid) => [
  { route: 'today', ic: 'today', title: 'Start every day here', text: 'Today gives you a short plan of 10 to 20 minutes, built from the goals you picked. Tick the steps off as you go.' },
  { route: 'checkup', ic: 'checkup', title: 'First, take the check-up', text: 'Ten calm minutes: a few questions, reading aloud and talking. It gives you a starting point, so you can see your progress later.' },
  kid ? { route: 'kids', ic: 'kids', title: 'Play in Kids Zone', text: 'Games with turtle talk and stickers for smooth talking. Grown-ups get a parent corner with daily ratings.' }
    : { route: 'read', ic: 'read', title: 'Warm up in the Reading Lab', text: 'Reading is the easiest place to practise. Turn on "read along" and say the words together with the voice.' },
  { route: 'camera', ic: 'camera', title: 'Talk to the Speech Camera', text: 'Talk freely. It flags stuck sounds, rushing and face tension, and tells you why. You confirm or dismiss each flag. It is a helper, not a judge.' },
  { route: 'calm', ic: 'calm', title: 'Nervous? Use Calm & Confidence', text: 'Before a call or a meeting, open "Before I speak" for a 60-second reset.' },
  { route: 'learn/words', ic: 'learn', title: 'Stuck on a word?', text: 'Learn → Word meanings explains words like "block" or "%SS" in plain language.' },
];

export function startTour() {
  const steps = STEPS(store.get().profile.age === 'kid');
  let i = 0, close;
  const box = h('div', { class: 'tour' });
  const mark = (route) => {
    document.querySelectorAll('#side a.tour-hi').forEach((a) => a.classList.remove('tour-hi'));
    document.querySelector(`#side a[href="#/${route.split('/')[0]}"]`)?.classList.add('tour-hi');
  };
  const done = () => {
    mark('-');
    store.update((s) => { s.profile.toured = true; });
  };
  const draw = () => {
    const s = steps[i];
    mark(s.route);
    box.innerHTML = '';
    box.append(
      h('div', { class: 'row between' }, h('span', { class: 'eyebrow' }, `Step ${i + 1} of ${steps.length}`), h('button', { class: 'btn ghost sm', onclick: () => close() }, 'Skip')),
      h('div', { class: 'tour-ic', html: icon(s.ic, 30) }),
      h('h2', {}, s.title), h('p', {}, s.text),
      h('div', { class: 'tour-dots', 'aria-hidden': 'true' }, steps.map((_, k) => h('i', { class: k === i ? 'on' : '' }))),
      h('div', { class: 'row between', style: { marginTop: '18px' } },
        i ? btn('Back', { cls: 'ghost', icon: 'back', onclick: () => { i--; draw(); } }) : h('span'),
        h('div', { class: 'row' },
          s.route !== 'today' ? h('a', { class: 'btn', href: '#/' + s.route, onclick: () => close() }, 'Open it now') : null,
          i < steps.length - 1 ? btn('Next', { cls: 'primary', icon: 'arrow', onclick: () => { i++; draw(); } }) : btn('Let\'s go', { cls: 'primary', icon: 'check', onclick: () => close() }))));
    box.querySelector('.btn.primary')?.focus();
  };
  draw();
  close = modal(box, { onclose: done });
}
