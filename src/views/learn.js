import { h } from '../lib/dom.js';
import { pageHead } from '../lib/ui.js';
import { FACTS, MYTHS, ICEBERG, FAMOUS, ORGS, LISTENER_TIPS, PARENT_TIPS, RESEARCH, QUOTE } from '../data/learn.js';
import { GLOSSARY } from '../data/glossary.js';

const TABS = [['basics', 'Stuttering basics'], ['words', 'Word meanings'], ['myths', 'Myths'], ['listeners', 'Family & listeners'], ['support', 'Get support'], ['research', 'Research'], ['app', 'How this app works']];

const HOW = [
  ['Voice', 'Your microphone level is tracked many times a second against your own background noise. Sudden bursts of loudness after silence count as hard starts; a voiced sound that holds steady too long is a possible prolongation; a long silence mid-sentence is a possible block. Rhythm peaks are used to estimate syllables.'],
  ['Words', 'If your browser supports live captions (Chrome, Edge, Safari), the text is checked for repeated words and sounds ("I I I", "b-b-ball") and fillers. Caption engines often tidy up stuttering, so they miss some moments. A small label shows whether captions are on, reconnecting or off. Chrome sends caption audio to Google; turn captions off in Settings if you prefer.'],
  ['Face', 'With the camera on, 478 face landmarks run on your device (MediaPipe). The app learns your relaxed face in the first seconds, then scores each area on its own: brows, eyes squeezed, nose wrinkled, lips pressed and jaw. The outline on the video turns amber or red on the tense area, and the meters name the top two. Smiling is filtered out. If the light changes, press Recalibrate face.'],
  ['Head', 'Head turn and tilt are measured in degrees. Nodding (yes), shaking your head (no) and turning or gesturing while you talk are labelled and never counted. Only small up-and-down movements, or sudden jerks much faster than your usual movement, are noted, and even those only count when a stuck sound, a tense pause or tension comes at the same time. The summary lists what was not counted.'],
  ['Nerves signs', 'Worried or pulled-down brows, lips pressed or stretched, looking away and blinking faster are signs research links with stress. The meter shows how many are present compared with your relaxed face. A face cannot prove a feeling, so the app never says you are anxious; it only shows what it saw.'],
  ['Clarity', 'Unclear (mumbled) speech is flagged when your voice is on but your jaw barely moves for over 2 seconds, when your voice fades below half of your own usual level, or when the captions report low confidence. The Mouth movement meter shows how much your mouth opens while you talk.'],
  ['You', 'Every flagged moment shows why it was flagged, and you can confirm or dismiss it. You can also tap "I stuttered" at any time. Your confirmed counts are what Progress uses.'],
];

export function render(root, [tab = 'basics']) {
  const body = h('div', { class: 'stack' });
  const nav = h('div', { class: 'tabs', role: 'tablist' }, TABS.map(([id, label]) => h('a', { href: '#/learn/' + id, role: 'tab', class: id === tab ? 'on' : '', 'aria-selected': id === tab ? 'true' : 'false' }, label)));
  const card = (...c) => h('div', { class: 'card' }, ...c);

  if (tab === 'basics') body.append(
    h('div', { class: 'grid g3' }, FACTS.map((f) => card(h('div', { class: 'fact' }, h('b', {}, f.n), h('p', {}, f.t), h('small', { class: 'muted' }, f.src))))),
    card(h('h2', {}, 'What stuttering is'), h('p', {}, 'Stuttering (also called stammering) is a difference in how the brain times and starts speech. You know exactly what you want to say, but the words get stuck, repeat or stretch. It usually starts in childhood, runs in families, and is not caused by nerves, parenting or intelligence.'),
      h('div', { class: 'grid g3' },
        h('div', {}, h('h4', {}, 'Repetitions'), h('p', { class: 'small' }, '"b-b-b-ball", "I-I-I want", "and and and".')),
        h('div', {}, h('h4', {}, 'Prolongations'), h('p', { class: 'small' }, 'A sound stretched out: "ssssssun".')),
        h('div', {}, h('h4', {}, 'Blocks'), h('p', { class: 'small' }, 'The sound gets stuck and nothing comes out, often with tension in the throat, lips or chest.')))),
    card(h('h2', {}, 'Mumbling, talking quietly and cluttering'), h('p', {}, 'Many people who stutter mumble, drop their voice or let sentences fade out. Often it is a way to hide a stutter or slide past a feared word. It can also be a sign of cluttering, a related fluency disorder where speech is fast and irregular and sounds run together. The Speech Camera flags unclear stretches when your mouth barely moves, your voice fades far below your usual level, or the captions cannot make out the words. The Clear speech technique helps you practise being heard.')),
    card(h('h2', {}, 'The stuttering iceberg'), h('p', { class: 'small muted' }, 'Joseph Sheehan described stuttering as an iceberg: what listeners notice is only a small part. Most of it is hidden under the surface.'),
      h('div', { class: 'iceberg' }, h('div', { class: 'above' }, h('h4', {}, 'Above the water'), h('ul', { class: 'list' }, ICEBERG.above.map((x) => h('li', {}, x)))), h('div', { class: 'below' }, h('h4', {}, 'Below the water'), h('ul', { class: 'list' }, ICEBERG.below.map((x) => h('li', {}, x)))))),
    card(h('h2', {}, 'Stuttering and writing'), h('p', {}, 'Some studies find that adults who stutter make more omissions, substitutions and repetitions in writing, and are slower at certain written tasks, possibly because speech planning and writing share brain systems. Many people who stutter also report "inner stuttering" when reading or writing. This is not true for everyone. Write Flow lets you notice your own patterns.')),
    card(h('blockquote', { class: 'quote' }, h('p', {}, '"' + QUOTE.text + '"'), h('footer', {}, QUOTE.by + ', ' + QUOTE.what))),
    card(h('h2', {}, 'People who stutter'), h('div', { class: 'grid g4' }, FAMOUS.map((p) => h('div', {}, h('b', {}, p.name), h('div', { class: 'small muted' }, p.what))))));

  if (tab === 'words') {
    const list = h('dl', { class: 'gloss' });
    const empty = h('p', { class: 'muted', hidden: true }, 'No match. Try a shorter word.');
    const paint = (q = '') => {
      q = q.trim().toLowerCase();
      list.innerHTML = '';
      const hits = GLOSSARY.filter(([w, d]) => !q || w.toLowerCase().includes(q) || d.toLowerCase().includes(q));
      hits.forEach(([w, d]) => list.append(h('div', {}, h('dt', {}, w), h('dd', {}, d))));
      empty.hidden = hits.length > 0;
    };
    paint();
    body.append(card(h('p', { class: 'muted', style: { marginTop: 0 } }, 'Speech therapy has a lot of jargon. Here is what the words in this app mean, in everyday language.'),
      h('input', { type: 'search', class: 'input', placeholder: 'Search a word, e.g. block', 'aria-label': 'Search word meanings', oninput: (e) => paint(e.target.value) }), list, empty));
  }

  if (tab === 'myths') body.append(...MYTHS.map((m) => card(h('div', { class: 'myth' }, h('p', {}, h('s', {}, 'Myth: '), m.m), h('p', {}, h('b', {}, 'Fact: '), m.f)))));

  if (tab === 'listeners') body.append(
    card(h('h2', {}, 'How to listen to someone who stutters'), h('ul', { class: 'list' }, LISTENER_TIPS.map((t) => h('li', {}, t)))),
    card(h('h2', {}, 'For parents of young children'), h('ul', { class: 'list' }, PARENT_TIPS.map((t) => h('li', {}, t))), h('p', {}, h('a', { href: '#/kids' }, 'Open Kids Zone →'))),
    card(h('h2', {}, 'For teachers'), h('ul', { class: 'list' }, ['Ask the student privately how they want to handle reading aloud and roll-call.', 'Give the same speaking chances as everyone else; do not skip them.', 'Allow extra time and do not let classmates finish their words.', 'Deal with teasing quickly. Bullying is common and harmful.', 'Choral reading or reading in pairs is often easier.'].map((t) => h('li', {}, t)))));

  if (tab === 'support') body.append(
    h('div', { class: 'note' }, 'StutterNoMore is a practice tool. It is not therapy and cannot diagnose. A speech-language pathologist (SLP, also called speech-language therapist) can assess you properly and build a plan with you. Evidence-based programmes such as Lidcombe (young children), Camperdown (teens and adults) and CBT for anxiety work best with a clinician.'),
    h('div', { class: 'grid g2' }, ORGS.map((o) => card(h('h3', {}, h('a', { href: o.url, target: '_blank', rel: 'noopener' }, o.name)), h('p', { class: 'small muted' }, o.area)))),
    card(h('h3', {}, 'If you are struggling'), h('p', {}, 'Stuttering can affect mood a lot. If you feel hopeless or think about hurting yourself, please reach out now to a local emergency number or a crisis line such as 988 (US), 116 123 (UK & Ireland), or find a line for your country at findahelpline.com.')));

  if (tab === 'research') body.append(card(h('p', { class: 'small muted' }, 'The main studies behind each feature. Effects found in research groups may not apply to every person.'), h('ol', { class: 'list refs' }, RESEARCH.map((r) => h('li', {}, h('b', {}, r.t), ' ', h('i', {}, r.j), h('div', { class: 'small muted' }, 'Used for: ' + r.use))))));

  if (tab === 'app') body.append(
    h('div', { class: 'grid g2' }, HOW.map(([t, d]) => card(h('h3', {}, t), h('p', { class: 'small' }, d)))),
    card(h('h2', {}, 'How accurate is it?'), h('p', {}, 'No microphone or camera can catch every stutter. Quiet blocks with no sound or movement, noisy rooms, poor lighting and accents all reduce accuracy, and the app will sometimes flag fluent speech. That is why the numbers you see are the ones you confirm. Treat %SS and other figures as a personal practice guide, not a clinical measurement.')),
    card(h('h2', {}, 'Privacy'), h('p', {}, 'There are no accounts, servers, ads or analytics. Audio and video are analysed live in your browser and never uploaded. Live captions use your browser\'s built-in speech service, which in Chrome may send audio to Google to turn into text; you can switch captions off in Settings. Your practice history is stored only in this browser. Use Settings to export or delete it.')),
    card(h('h2', {}, 'About'), h('p', {}, 'StutterNoMore is free and open source, built by Ejay Gabriel, Frontend Developer, for people who stutter, by someone who stutters. ', h('a', { href: 'https://github.com/EJ-365', target: '_blank', rel: 'noopener' }, 'github.com/EJ-365'))));

  root.append(pageHead('Learn', 'Understand stuttering', 'Facts, myths, support and the research behind every feature in this app.'), nav, body);
}
