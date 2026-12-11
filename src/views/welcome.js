import { h, esc } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { store } from '../lib/store.js';
import { btn } from '../lib/ui.js';
import { LANGS } from '../data/passages.js';

const AGES = [
  ['kid', 'A child (with a grown-up helping)', 'Simple words, games and stickers. Parents get the daily rating tools.'],
  ['teen', 'A teenager', 'School, friends, presentations and phone calls.'],
  ['adult', 'An adult', 'Work, calls, interviews, dating and daily life.'],
  ['senior', 'A senior', 'Larger text by default and calm, unhurried practice.'],
  ['parent', 'A parent, teacher or partner', 'Learn how to help, track a child\'s speech, and practise alongside.'],
];
const GOALS = [
  ['smooth', 'Talk more smoothly'], ['anxiety', 'Feel less anxious before I speak'], ['avoid', 'Stop swapping and avoiding words'],
  ['phone', 'Make phone calls'], ['name', 'Say my own name'], ['present', 'Speak in class or meetings'],
  ['face', 'Reduce eye closing and face tension'], ['write', 'Feel better about my writing'], ['child', 'Help my child'],
];

export function render(root) {
  const draft = { ...store.get().profile, goals: [...(store.get().profile.goals || [])] };
  let step = 0;
  const box = h('div', { class: 'onboard' });
  root.append(box);
  const steps = [
    () => h('div', { class: 'stack' },
      h('div', { class: 'eyebrow' }, 'Welcome'),
      h('h1', {}, 'You are not alone, and you are not broken.'),
      h('p', {}, 'About 1 in 100 people stutter. StutterNoMore is a free practice space built by someone who stutters, for people who stutter and the people who love them.'),
      h('div', { class: 'card flat stack' },
        h('div', { html: `<b>What it does</b><ul class="small"><li>A speech camera that listens to your voice and watches for face tension and eye closing, then gives a gentle cue in the moment.</li><li>Guided reading, real-life role-plays, hard-word practice and a full fluency check-up.</li><li>Calm-down tools, thought records and confidence building for the anxiety side of stuttering.</li></ul>` }),
        h('div', { html: `<b>What it does not do</b><ul class="small"><li>It does not cure stuttering, and no app can promise to. It helps you practise the methods speech therapists use.</li><li>Automatic detection is not perfect. You review every flag and your word counts.</li><li>It does not replace a speech-language therapist. The Learn page lists free organisations that can help.</li></ul>` })),
      h('p', { class: 'small muted' }, 'Everything stays in this browser. No account, no uploads, no ads.')),
    () => h('div', { class: 'stack' },
      h('h2', {}, 'Who is using the app?'),
      h('div', { class: 'field' }, h('label', { for: 'nm' }, 'First name or nickname (optional)'), h('input', { id: 'nm', type: 'text', value: draft.name, maxlength: 30, oninput: (e) => (draft.name = e.target.value) })),
      h('div', { class: 'choice' }, AGES.map(([id, t, d]) => h('label', {}, h('input', { type: 'radio', name: 'age', checked: draft.age === id, onchange: () => (draft.age = id) }), h('div', {}, h('b', {}, t), h('div', { class: 'small muted' }, d)))))),
    () => h('div', { class: 'stack' },
      h('h2', {}, 'Which language will you practise in?'),
      h('p', { class: 'muted' }, 'Used for the live transcript, the read-aloud voice and the reading passages. You can change it later.'),
      h('div', { class: 'choice' }, LANGS.map((l) => h('label', {}, h('input', { type: 'radio', name: 'lang', checked: draft.lang === l.speech, onchange: () => (draft.lang = l.speech) }), l.label)))),
    () => h('div', { class: 'stack' },
      h('h2', {}, 'What would help you most?'),
      h('p', { class: 'muted' }, 'Pick any. Your daily plan is built from these.'),
      h('div', { class: 'choice' }, GOALS.map(([id, t]) => h('label', {}, h('input', { type: 'checkbox', checked: draft.goals.includes(id), onchange: (e) => { draft.goals = e.target.checked ? [...draft.goals, id] : draft.goals.filter((g) => g !== id); } }), t)))),
    () => h('div', { class: 'stack' },
      h('h2', {}, 'About the microphone and camera'),
      h('div', { class: 'card flat', html: `<p>${icon('mic', 18)} <b>Microphone:</b> measures loudness, rhythm and how each word starts. In Chrome and Edge, the browser's speech service also writes a live transcript; you can turn that off in Settings.</p><p>${icon('eye', 18)} <b>Camera (optional):</b> a face model runs inside this page and tracks 52 face movements, such as eye closing, lip pressing and jaw tension. No video is uploaded.</p><p class="small muted" style="margin:0">Your browser will ask for permission the first time you press Start. You can practise with the microphone only.</p>` }),
      h('div', { class: 'note' }, 'If stuttering is causing you distress, or you are a parent of a young child who stutters, please also see a speech-language therapist. Early therapy for children works best. Free directories are in Learn → Get support.')),
  ];
  const draw = () => {
    box.innerHTML = '';
    const bar = h('div', { class: 'progressbar', style: { marginBottom: '22px' } }, h('i', { style: { width: ((step + 1) / steps.length) * 100 + '%' } }));
    const nav = h('div', { class: 'row between', style: { marginTop: '22px' } },
      step ? btn('Back', { cls: 'ghost', icon: 'back', onclick: () => { step--; draw(); } }) : h('span'),
      step < steps.length - 1 ? btn('Continue', { cls: 'primary', icon: 'arrow', onclick: () => { step++; draw(); } })
        : h('div', { class: 'row' }, btn('Go to today', { onclick: () => finish('today') }), btn('Take the check-up', { cls: 'primary', icon: 'checkup', onclick: () => finish('checkup') })));
    box.append(bar, h('div', { class: 'card' }, steps[step](), nav));
  };
  const finish = (to) => {
    store.update((s) => {
      s.profile = { ...s.profile, ...draft, onboarded: true };
      if (draft.age === 'senior') s.settings.largeText = true;
    });
    location.hash = '#/' + to;
  };
  draw();
}
export { esc };
