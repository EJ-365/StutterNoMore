import { h, fmtTime, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { store, markDone, uid } from '../lib/store.js';
import { pageHead, btn, ratingScale } from '../lib/ui.js';
import { createCoach, renderSummary } from '../lib/coach.js';
import { severityBand, rescore } from '../lib/engine.js';
import { CHECKUP_FEELINGS, CHECKUP_BEHAVIOURS, ORGS } from '../data/learn.js';
import { PASSAGES, LANGS } from '../data/passages.js';
import { TECHNIQUES } from '../data/techniques.js';
import { TOPICS } from '../data/prompts.js';

const LIKERT = ['Never', 'Rarely', 'Sometimes', 'Often', 'Always'];

export function impactBand(score) {
  if (score < 25) return { label: 'Low impact', note: 'Stuttering affects your daily life a little.' };
  if (score < 50) return { label: 'Moderate impact', note: 'Stuttering shapes some of your choices and feelings.' };
  if (score < 75) return { label: 'High impact', note: 'Stuttering affects many situations and how you feel about speaking.' };
  return { label: 'Very high impact', note: 'Stuttering weighs on you a lot. You deserve support. Please consider a speech-language therapist and a support group.' };
}

export function recommend(rep) {
  const b = new Set(rep.behaviours), rec = [];
  const T = (id) => TECHNIQUES.find((t) => t.id === id);
  const add = (href, title, why) => { if (!rec.some((r) => r.href === href)) rec.push({ href, title, why }); };
  const sp = rep.speaking || rep.reading;
  if (b.has('block') || b.has('breath')) { add('#/techniques/pull-out', T('pull-out').title, 'For blocks: release tension and ease out instead of pushing.'); add('#/techniques/light-contact', T('light-contact').title, 'Soft consonant contacts keep air moving.'); }
  if (b.has('rep-sound') || b.has('rep-word') || (sp && sp.pctSS >= 2)) { add('#/techniques/easy-onset', T('easy-onset').title, 'Gentle word starts reduce repetitions at the beginning of words.'); add('#/techniques/stretch', T('stretch').title, 'Stretched speech is the core of the Camperdown Program.'); }
  if (b.has('prolong')) add('#/techniques/linking', T('linking').title, 'Keep your voice flowing so sounds do not get stuck.');
  if (sp && sp.spm > 260) add('#/techniques/syllable-timed', T('syllable-timed').title, `Your pace was ${sp.spm} syllables a minute. A steady beat helps slow down.`);
  if (b.has('eyes') || b.has('face') || b.has('head') || (sp && (sp.eyes > 1 || sp.jerks > 1))) add('#/camera', 'Speech Camera with face cues', 'The camera notices eye closing and face tension so you can learn to relax them while talking.');
  if (b.has('swap') || b.has('avoid')) { add('#/words', 'Hard Words', 'Practise the words you swap, so you can say what you mean.'); add('#/techniques/voluntary', T('voluntary').title, 'Stuttering on purpose takes the fear out of it.'); add('#/calm/ladder', 'Fear ladder', 'Face avoided situations one small step at a time.'); }
  if (rep.impact >= 40) { add('#/calm/thoughts', 'Thought records', 'Cognitive behaviour therapy tools improve anxiety and avoidance in adults who stutter.'); add('#/scenarios', 'Real-life practice', 'Rehearse the situations that worry you.'); }
  if (b.has('writing')) add('#/write', 'Write Flow', 'A calm writing space that spots repeated or missing words.');
  if (b.has('mumble') || (sp && sp.mumbles > 1)) add('#/techniques/clear-speech', T('clear-speech').title, 'Bigger mouth movements and a steady voice so people hear you the first time.');
  if (b.has('filler')) add('#/techniques/prep-set', T('prep-set').title, 'Plan a gentle start instead of using "um" to get going.');
  add('#/techniques/breathing', T('breathing').title, 'A daily foundation for every technique.');
  return rec.slice(0, 7);
}

export function render(root) {
  const P = store.get().profile;
  const langId = LANGS.find((l) => l.speech === P.lang)?.id || 'en';
  const passage = langId === 'en' ? PASSAGES.find((p) => p.id === (P.age === 'kid' ? 'k-turtle' : 'rainbow')) : PASSAGES.find((p) => p.lang === langId) || PASSAGES[0];
  const rep = { id: uid(), date: new Date().toISOString(), feelings: Array(CHECKUP_FEELINGS.length).fill(null), behaviours: [], reading: null, speaking: null, rating: null, impact: 0 };
  let step = 0, coach = null, running = false, countdown = null;
  const body = h('div', {});
  root.append(pageHead('Fluency Check-up', 'Your starting point',
    'Five short steps, about 10 minutes. Like a speech clinic check-up: how you feel, what you notice, a reading sample and a speaking sample. You get a printable report.'), body);
  const STEPS = ['Feelings', 'What you notice', 'Reading', 'Speaking', 'Self-rating', 'Report'];

  const shell = (content, nextOk = () => true) => {
    body.innerHTML = '';
    const bar = h('div', { class: 'row small muted', style: { marginBottom: '14px' } }, STEPS.map((s, i) => h('span', { class: 'chip' + (i === step ? ' on' : ''), style: { opacity: i > step ? .5 : 1 } }, `${i + 1}. ${s}`)));
    body.append(bar, content);
    if (step < 5 && step !== 2 && step !== 3) body.append(h('div', { class: 'row', style: { marginTop: '16px' } },
      step ? btn('Back', { cls: 'ghost', icon: 'back', onclick: () => { step--; go(); } }) : null,
      btn('Next', { cls: 'primary', icon: 'arrow', onclick: () => { if (!nextOk()) return; step++; go(); } })));
  };

  const task = (kind) => {
    const isRead = kind === 'reading';
    const topic = TOPICS[Math.floor(Math.random() * TOPICS.length)];
    coach = createCoach({ camera: true, mode: 'checkup-' + kind, cues: false, showMoments: false });
    const timeEl = h('b', {}, isRead ? '' : '1:00');
    const startBtn = btn(isRead ? 'Start reading' : 'Start talking', { cls: 'primary big', icon: 'mic' });
    const finish = async () => {
      clearInterval(countdown); running = false;
      const res = await coach.stop();
      body.innerHTML = '';
      body.append(renderSummary(res, { title: isRead ? 'Reading sample' : 'Speaking sample', saveAs: null, askRating: false, saveLabel: 'Use this sample',
        onDone: (s) => { if (!s) return go(); rep[kind] = pick(s); step++; go(); } }));
    };
    startBtn.onclick = async () => {
      if (running) return finish();
      startBtn.disabled = true;
      try { await coach.start(); } catch { toast('Allow the microphone to continue.'); startBtn.disabled = false; return; }
      running = true; startBtn.disabled = false; startBtn.className = 'btn warn big'; startBtn.innerHTML = '<span>I am done</span>';
      if (!isRead) { const end = Date.now() + 60000; countdown = setInterval(() => { const left = end - Date.now(); timeEl.textContent = fmtTime(left); if (left <= 0) finish(); }, 250); }
    };
    shell(h('div', { class: 'studio' },
      h('div', { class: 'stack' },
        h('div', { class: 'card' }, h('h2', {}, isRead ? `Read aloud: ${passage.title}` : 'Talk for one minute'),
          h('p', { class: 'small muted' }, isRead ? 'Read at your normal pace. Do not use techniques yet; we want to see your everyday speech. Coaching cues are off during the check-up.' : 'Speak naturally about this topic. It is fine to pause, stutter or change topic. The timer stops by itself.'),
          isRead ? h('div', { class: 'prompter', style: { padding: '8px 0', fontSize: '1.3rem' } }, passage.text) : h('p', { style: { fontFamily: 'var(--serif)', fontSize: '1.35rem' } }, topic)),
        h('div', { class: 'row between' }, startBtn, isRead ? coach.statusEl : h('div', { class: 'row' }, 'Time left ', timeEl))),
      h('div', { class: 'stack' }, coach.stage, coach.meters)));
  };

  const pick = (s) => ({ pctSS: s.pctSS, stutters: s.stutters, syllables: s.syllables, spm: s.spm, eyes: s.eyes, jerks: s.jerks, avgTension: s.avgTension, gentlePct: s.gentlePct, mumbles: s.mumbles, longestSmooth: s.longestSmooth, camera: s.camera, durationMs: s.durationMs, types: s.types });

  const go = () => {
    if (step === 0) {
      const rows = CHECKUP_FEELINGS.map((q, i) => h('div', { class: 'likert', role: 'radiogroup', 'aria-label': q }, h('span', {}, q),
        LIKERT.map((l, v) => h('input', { type: 'radio', name: 'f' + i, 'aria-label': l, checked: rep.feelings[i] === v, onchange: () => (rep.feelings[i] = v) }))));
      shell(h('div', { class: 'card' }, h('h2', {}, 'How does stuttering affect you?'), h('p', { class: 'small muted' }, 'Think about the last two weeks. There are no right answers.'),
        h('div', { class: 'likert head' }, h('span'), LIKERT.map((l) => h('span', {}, l))), rows),
        () => { if (rep.feelings.some((v) => v == null)) { toast('Please answer every line.'); return false; } return true; });
    } else if (step === 1) {
      shell(h('div', { class: 'card' }, h('h2', {}, 'What do you notice when you stutter?'), h('p', { class: 'small muted' }, 'Tick everything that happens to you, even sometimes.'),
        h('div', { class: 'choice' }, CHECKUP_BEHAVIOURS.map((b) => h('label', {}, h('input', { type: 'checkbox', checked: rep.behaviours.includes(b.id), onchange: (e) => { rep.behaviours = e.target.checked ? [...rep.behaviours, b.id] : rep.behaviours.filter((x) => x !== b.id); } }), b.t)))));
    } else if (step === 2) task('reading');
    else if (step === 3) task('speaking');
    else if (step === 4) {
      shell(h('div', { class: 'card' }, h('h2', {}, 'Rate your typical speech'), h('p', { class: 'small muted' }, 'On a usual day over the past week, how severe was your stuttering? This 0–9 scale is used in clinics alongside the measured %SS.'),
        ratingScale(rep.rating, (v) => (rep.rating = v))), () => { if (rep.rating == null) { toast('Pick a number from 0 to 9.'); return false; } return true; });
    } else report();
  };

  const report = () => {
    rep.impact = Math.round((rep.feelings.reduce((a, b) => a + b, 0) / (CHECKUP_FEELINGS.length * 4)) * 100);
    const prev = store.get().checkups[store.get().checkups.length - 1];
    store.update((s) => { s.checkups.push(rep); s.ratings.push({ id: uid(), date: rep.date.slice(0, 10), value: rep.rating, note: 'check-up' }); });
    markDone('checkup');
    body.innerHTML = '';
    body.append(renderReport(rep, prev));
  };
  go();
  return async () => { clearInterval(countdown); if (running) await coach.stop(); };
}

export function renderReport(rep, prev) {
  const P = store.get().profile;
  const ib = impactBand(rep.impact);
  const tot = (rep.reading?.syllables || 0) + (rep.speaking?.syllables || 0);
  const overall = tot ? Math.round((((rep.reading?.stutters || 0) + (rep.speaking?.stutters || 0)) / tot) * 1000) / 10 : 0;
  const ob = severityBand(overall, tot);
  const row = (label, f, unit = '') => h('tr', {}, h('td', {}, label), h('td', {}, rep.reading ? String(f(rep.reading) ?? '–') + unit : '–'), h('td', {}, rep.speaking ? String(f(rep.speaking) ?? '–') + unit : '–'));
  const diff = (a, b, lowerBetter = true) => { if (a == null || b == null) return ''; const d = Math.round((a - b) * 10) / 10; if (!d) return ' (same)'; return ` (${d > 0 ? '+' : ''}${d}${(lowerBetter ? d < 0 : d > 0) ? ' better' : ''})`; };
  const rec = recommend(rep);
  return h('div', { class: 'stack' },
    h('div', { class: 'row between noprint' }, h('h2', {}, 'Your check-up report'), h('div', { class: 'row' }, btn('Print or save PDF', { icon: 'print', onclick: () => print() }), h('a', { class: 'btn', href: '#/progress' }, 'See progress'))),
    h('div', { class: 'card' },
      h('div', { class: 'row between' }, h('div', {}, h('div', { class: 'eyebrow' }, 'StutterNoMore check-up'), h('h2', {}, (P.name || 'Speaker') + ' · ' + new Date(rep.date).toLocaleDateString())), h('div', { class: 'small muted' }, 'Self-assessment, not a clinical diagnosis')),
      h('div', { class: 'grid g4', style: { marginTop: '12px' } },
        h('div', { class: 'stat' }, h('b', {}, overall + '%'), h('span', {}, 'syllables stuttered' + diff(overall, prev ? overallOf(prev) : null))),
        h('div', { class: 'stat' }, h('b', {}, ob.label), h('span', {}, 'measured severity band')),
        h('div', { class: 'stat' }, h('b', {}, rep.rating + '/9'), h('span', {}, 'your severity rating' + diff(rep.rating, prev?.rating))),
        h('div', { class: 'stat' }, h('b', {}, rep.impact + '/100'), h('span', {}, ib.label + diff(rep.impact, prev?.impact)))),
      h('div', { class: 'divider' }),
      h('table', { class: 't' }, h('thead', {}, h('tr', {}, h('th', {}, 'Measure'), h('th', {}, 'Reading'), h('th', {}, 'Speaking'))),
        h('tbody', {}, row('Syllables stuttered (%SS)', (x) => x.pctSS, '%'), row('Stutter-like moments', (x) => x.stutters), row('Syllables counted', (x) => x.syllables), row('Syllables per minute', (x) => x.spm),
          row('Gentle word starts', (x) => x.gentlePct, '%'), row('Unclear (mumbled) stretches', (x) => x.mumbles ?? '–'), row('Long eye closures', (x) => (x.camera ? x.eyes : '–')), row('Head movements', (x) => (x.camera ? x.jerks : '–')), row('Average face tension', (x) => (x.camera ? x.avgTension : '–'), rep.reading?.camera ? '%' : ''))),
      h('p', { class: 'small muted', style: { marginTop: '10px' } }, 'Bands for %SS: under 2% typical range, 2–5% mild, 5–10% moderate, 10–20% severe, over 20% very severe. Fluent speakers are often 120–260 syllables per minute in conversation. Counts come from automatic detection after your review, so a clinician\'s count may differ.')),
    h('div', { class: 'grid g2' },
      h('div', { class: 'card' }, h('h3', {}, 'How it affects you'), h('p', {}, h('b', {}, ib.label + '. '), ib.note),
        rep.behaviours.length ? h('div', {}, h('div', { class: 'lab' }, 'What you notice'), h('ul', { class: 'small' }, rep.behaviours.map((id) => h('li', {}, CHECKUP_BEHAVIOURS.find((b) => b.id === id)?.t)))) : null),
      h('div', { class: 'card' }, h('h3', {}, 'Your recommended plan'), h('ul', { class: 'list' }, rec.map((r) => h('li', {}, h('a', { href: r.href }, r.title), h('div', { class: 'small muted' }, r.why)))))),
    h('div', { class: 'note' }, h('b', {}, 'When to see a professional. '), 'If your child has stuttered for more than 6 months, or you feel stuttering is limiting your life, a speech-language therapist can help. Programs such as Lidcombe (children) and Camperdown (adults) have strong evidence. ',
      h('a', { href: ORGS.find((o) => o.name.includes('ASHA'))?.url || '#/learn/support', target: '_blank', rel: 'noopener' }, 'Find a therapist'), ' · ', h('a', { href: '#/learn/support' }, 'Support groups worldwide')),
    h('div', { class: 'row noprint' }, h('a', { class: 'btn primary', href: '#/today', html: icon('today', 18) + '<span>Start today\'s plan</span>' })));
}

function overallOf(r) {
  const tot = (r.reading?.syllables || 0) + (r.speaking?.syllables || 0);
  return tot ? Math.round((((r.reading?.stutters || 0) + (r.speaking?.stutters || 0)) / tot) * 1000) / 10 : null;
}
export { rescore };
