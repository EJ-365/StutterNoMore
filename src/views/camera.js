import { h, toast } from '../lib/dom.js';
import { store, markDone } from '../lib/store.js';
import { pageHead, btn } from '../lib/ui.js';
import { createCoach, renderSummary } from '../lib/coach.js';
import { hasRecognition } from '../lib/speech.js';
import { TOPICS } from '../data/prompts.js';

const MODES = [
  ['free', 'Free talk', 'Talk about anything. The coach gives gentle cues when it notices tension, rushing or a stutter.', 230],
  ['slow', 'Slow & smooth', 'Practise a slower, stretched pace. Stay inside the green zone of the rate meter.', 170],
  ['present', 'Presentation', 'Stand back, speak to the camera as if it were your audience. Recording is on so you can watch it back.', 220],
];

export function render(root) {
  const S = store.get().settings;
  const opts = { camera: true, record: false, transcript: S.useTranscript && hasRecognition, mode: 'free' };
  let coach = null, running = false;
  let topic = TOPICS[Math.floor(Math.random() * TOPICS.length)];
  const body = h('div', {});
  root.append(pageHead('Speech Camera', 'Talk, and get help in the moment',
    'The coach watches for repeated sounds, stretched sounds, blocks, eye closing, face tension, mumbling and rushing. Each flag shows why, and you decide whether it was real.'), body);

  const setup = () => {
    body.innerHTML = '';
    coach = createCoach({ camera: opts.camera, record: opts.record || opts.mode === 'present', transcript: opts.transcript, targetMax: MODES.find((m) => m[0] === opts.mode)[3], mode: opts.mode });
    const topicEl = h('p', { style: { fontFamily: 'var(--serif)', fontSize: '1.2rem', margin: '0' } }, topic);
    const startBtn = btn('Start', { cls: 'primary big', icon: 'mic' });
    const sw = (label, key, disabled) => h('label', { class: 'chip' + (opts[key] ? ' on' : '') }, h('input', { type: 'checkbox', checked: opts[key], disabled, style: { display: 'none' }, onchange: (e) => { opts[key] = e.target.checked; if (!running) setup(); } }), label);
    const modeRow = h('div', { class: 'row' }, MODES.map(([id, t]) => h('button', { class: 'chip' + (opts.mode === id ? ' on' : ''), type: 'button', onclick: () => { if (running) return; opts.mode = id; setup(); } }, t)));
    const controls = h('div', { class: 'card stack' },
      h('div', { class: 'row between' }, modeRow, h('div', { class: 'row' }, sw('Camera', 'camera'), sw('Record video', 'record'), sw('Transcript', 'transcript', !hasRecognition))),
      h('p', { class: 'small muted', style: { margin: 0 } }, MODES.find((m) => m[0] === opts.mode)[2]),
      h('div', { class: 'row between' }, h('div', { style: { flex: 1, minWidth: '240px' } }, h('div', { class: 'lab' }, 'Need something to talk about?'), topicEl),
        btn('New topic', { cls: 'sm', icon: 'refresh', onclick: () => { topic = TOPICS[(TOPICS.indexOf(topic) + 1 + Math.floor(Math.random() * (TOPICS.length - 1))) % TOPICS.length]; topicEl.textContent = topic; } })));
    startBtn.onclick = async () => {
      if (!running) {
        startBtn.disabled = true;
        try { await coach.start(); running = true; startBtn.innerHTML = '<span>Stop & review</span>'; startBtn.className = 'btn warn big'; }
        catch (e) { toast('Could not start: ' + (e.message || e.name)); }
        startBtn.disabled = false;
      } else {
        running = false;
        const res = await coach.stop();
        markDone('camera');
        body.innerHTML = '';
        body.append(renderSummary(res, { onDone: () => setup() }));
      }
    };
    body.append(controls, h('div', { class: 'studio', style: { marginTop: '16px' } },
      h('div', { class: 'stack' }, coach.stage, h('div', { class: 'row between' }, startBtn, coach.statusEl), coach.trCard),
      coach.panel));
  };
  setup();
  return async () => { if (running) await coach.stop(); };
}
