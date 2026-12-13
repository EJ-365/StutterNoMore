// Live coaching panel used by the Speech Camera, Reading Lab, Check-up and Scenarios.
import { h, fmtTime, esc, toast, wakeLock } from './dom.js';
import { icon } from './icons.js';
import { SpeechEngine, MOMENT, rescore, severityBand } from './engine.js';

const whyOf = (m) => m.signs?.length ? 'Seen for a few seconds: ' + m.signs.join(', ') + '. These often come with nerves, but they are not proof of how you feel.' : MOMENT[m.type].reasons?.[m.reason] || MOMENT[m.type].why;
import { meter, btn, ratingScale, lineChart, legend } from './ui.js';
import { store, logMinutes } from './store.js';
import { hasRecognition, analyseTranscript } from './speech.js';

const cv = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
let beepCtx;
function softTone() {
  try {
    beepCtx = beepCtx || new AudioContext();
    const o = beepCtx.createOscillator(), g = beepCtx.createGain();
    o.frequency.value = 523; o.type = 'sine';
    g.gain.setValueAtTime(0, beepCtx.currentTime);
    g.gain.linearRampToValueAtTime(0.05, beepCtx.currentTime + 0.05);
    g.gain.linearRampToValueAtTime(0, beepCtx.currentTime + 0.4);
    o.connect(g).connect(beepCtx.destination); o.start(); o.stop(beepCtx.currentTime + 0.45);
  } catch {}
}

const REC_ERR = (e) => ({ 'audio-capture': 'Live captions could not use the microphone; voice and face coaching still work.', 'not-allowed': 'Live captions are blocked in this browser; voice and face coaching still work.', 'service-not-allowed': 'Live captions are not available in this browser; voice and face coaching still work.', network: 'Live captions need an internet connection; voice and face coaching still work offline.', 'language-not-supported': 'Live captions do not support this language here; voice and face coaching still work.' }[e] || 'Live captions stopped (' + e + '); voice and face coaching still work.');

function notCounted(sum) {
  if (!sum.camera) return '';
  const k = sum.headKinds || {}, pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const parts = [k.nod && pl(k.nod, 'nod', 'nods'), k.shake && pl(k.shake, 'head shake', 'head shakes'), k.turn && pl(k.turn, 'turn or gesture', 'turns or gestures'),
    sum.naturalMoves && pl(sum.naturalMoves, 'other head movement', 'other head movements'), sum.naturalEyes && pl(sum.naturalEyes, 'eye closure', 'eye closures')].filter(Boolean);
  return parts.length ? h('p', { class: 'small muted' }, `Not counted: ${parts.join(', ')}. These happened without a stuck or tense moment, so they were treated as normal movement.`) : '';
}

export function createCoach(opts = {}) {
  const S = store.get().settings, P = store.get().profile;
  const o = {
    camera: true, transcript: S.useTranscript && hasRecognition, record: false, targetMax: 230, targetMin: 0,
    allowStretch: false, showTranscript: true, showMoments: true, cues: S.cues, mode: 'free', lang: P.lang, ...opts,
  };
  const video = h('video', { playsinline: true, muted: true, autoplay: true });
  const canvas = h('canvas', {});
  const ph = h('div', { class: 'ph' }, h('div', { html: `${icon('camera', 34)}<p style="margin-top:10px">${o.camera ? 'Camera and microphone start when you press Start.<br><span class="small">Video never leaves your device.</span>' : 'Microphone only. Turn the camera on for face cues.'}</p>` }));
  const timePill = h('span', { class: 'pill' }, '0:00');
  const statePill = h('span', { class: 'pill' }, 'Ready');
  const cue = h('div', { class: 'cue', role: 'status', 'aria-live': 'polite' });
  const loadEl = h('div', { class: 'stage-load', hidden: true }, h('span', { class: 'spinner' }), h('span', {}, 'Loading face tracking…'));
  const qualityEl = h('div', { class: 'stage-load', hidden: true, role: 'status' });
  const stage = h('div', { class: 'stage' }, video, canvas, ph, h('div', { class: 'hud' }, statePill, timePill), loadEl, qualityEl, cue);

  const mLevel = meter('Voice');
  const rateZone = [o.targetMin / 3.5, o.targetMax / 3.5];
  const mRate = meter('Speech rate (syllables/min)', { zone: rateZone });
  const mTension = meter('Face tension');
  const mEyes = meter('Eyes');
  const mMouth = meter('Mouth movement');
  const mNerves = meter('Nerves signs');
  const mHead = meter('Head movement');
  const regionEl = h('div', { class: 'small muted', style: { marginTop: '-4px' } });
  const HEAD = { still: ['still', 0, ''], nod: ['nodding (yes) · not counted', 45, ''], shake: ['shaking (no) · not counted', 45, ''], turn: ['turning or gesturing · not counted', 55, ''], small: ['small up-down movement', 30, 'var(--warn)'], sudden: ['sudden movement', 90, 'var(--accent2)'] };
  const REGION = { brows: 'brows', eyes: 'eyes squeezed', nose: 'nose wrinkled', lips: 'lips pressed', jaw: 'jaw pushed or tight' };
  const onsetEl = h('div', { class: 'small muted' }, 'Start a word to see your onset.');
  const counts = h('div', { class: 'row small' });
  const markBtn = btn('I stuttered', { icon: 'flag', cls: 'sm', title: 'I stuttered (shortcut: M)', onclick: () => engine?.markSelf() });
  markBtn.append(h('kbd', {}, 'M'));
  markBtn.disabled = true;
  const recalBtn = o.camera ? btn('Recalibrate face', { icon: 'refresh', cls: 'sm ghost', title: 'Relearn your relaxed face, e.g. after the light changes', onclick: () => {
    if (!engine?.face) return; engine.face.recalibrate(); statePill.textContent = 'Calibrating… relax your face and look at the screen'; toast('Relax your face and look at the screen for a few seconds.');
  } }) : null;
  if (recalBtn) recalBtn.disabled = true;
  const meters = h('div', { class: 'card meters' }, mLevel.el, mRate.el, o.camera ? mTension.el : null, o.camera ? regionEl : null, o.camera ? mEyes.el : null, o.camera ? mMouth.el : null, o.camera ? mHead.el : null, o.camera ? mNerves.el : null,
    h('div', {}, h('div', { class: 'lab' }, 'Last word start'), onsetEl), h('div', { class: 'row between' }, counts, h('div', { class: 'row', style: { gap: '6px' } }, recalBtn, markBtn)));

  const momentsEl = h('div', { class: 'moments' }, h('div', { class: 'empty small' }, 'Moments will appear here with the reason for each one. Tap ✓ to confirm or ✕ to dismiss.'));
  const momentsCard = h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h3', {}, 'Moments'), h('span', { class: 'small muted' }, 'You have the final say')), momentsEl);
  const trEl = h('div', { class: 'transcript' }, h('span', { class: 'muted small' }, o.transcript ? 'Your words appear here as you speak.' : (hasRecognition ? 'Transcript is off in Settings.' : 'Live transcript needs Chrome or Edge. Voice and face analysis still work.')));
  const capEl = h('span', { class: 'cap-state', hidden: !o.transcript }, 'Captions off');
  const CAP = { listening: ['Captions on', 'cap-state on'], restarting: ['Captions reconnecting…', 'cap-state warn'], off: ['Captions off', 'cap-state'] };
  const setCap = (st) => { const [t, c] = CAP[st] || CAP.off; capEl.textContent = t; capEl.className = c; };
  const trCard = h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, 'Transcript'), capEl), trEl,
    o.transcript ? h('p', { class: 'small muted', style: { margin: '8px 0 0' } }, 'Highlighted: repeated words or phrases (red) and fillers (yellow). Captions often tidy stutters away, so they miss some.') : null);
  const onKey = (e) => {
    if (e.key !== 'm' && e.key !== 'M') return;
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
    if (engine?.running) { e.preventDefault(); engine.markSelf(); toast('Marked'); }
  };
  const statusEl = h('div', { class: 'small muted' });

  let engine = null, timer = null, release = null, cueTimer = null, startedAt = 0;

  function showCue(title, tip, why, good) {
    if (!o.cues) return;
    cue.className = 'cue show' + (good ? ' good' : '');
    cue.innerHTML = `${icon(good ? 'star' : 'info', 22)}<div><b>${esc(title)}</b><div>${esc(tip)}</div>${why ? `<div class="why">Why: ${esc(why)}</div>` : ''}</div>`;
    clearTimeout(cueTimer);
    cueTimer = setTimeout(() => (cue.className = 'cue'), good ? 3500 : 5500);
    if (S.cueSound && !good) softTone();
  }

  function renderMoments() {
    if (!engine) return;
    const list = engine.moments.slice().reverse();
    if (!list.length) return;
    momentsEl.innerHTML = '';
    for (const m of list) {
      const def = MOMENT[m.type];
      const row = h('div', { class: 'moment ' + m.status },
        h('time', {}, fmtTime(m.t)),
        h('div', {}, h('div', { class: 'mlabel' }, h('span', { class: 'dot k-' + def.kind }), def.label, m.status === 'confirmed' ? ' ✓' : ''), h('div', { class: 'why' }, whyOf(m))),
        h('div', { class: 'row', style: { gap: '4px' } },
          h('button', { class: 'btn sm ghost', title: 'Confirm', 'aria-label': 'Confirm', onclick: () => engine.setStatus(m.id, 'confirmed') }, '✓'),
          h('button', { class: 'btn sm ghost', title: 'Dismiss', 'aria-label': 'Dismiss', onclick: () => engine.setStatus(m.id, m.status === 'dismissed' ? 'auto' : 'dismissed') }, '✕')));
      momentsEl.append(row);
    }
    renderCounts();
  }

  function renderCounts() {
    if (!engine) return;
    const s = engine.summary();
    counts.innerHTML = `<span class="tag t2">${s.stutters} stutter-like</span><span class="tag t3">${s.eyes + s.jerks} secondary</span><span class="tag">${s.syllables} syllables</span>`;
  }

  function renderTranscript() {
    const all = engine.transcript;
    const { words, reps, fillers } = analyseTranscript(all);
    const rs = new Set(reps), fs = new Set(fillers);
    trEl.innerHTML = words.map((w, i) => rs.has(i) ? `<span class="rep">${esc(w)}</span>` : fs.has(i) ? `<span class="fil">${esc(w)}</span>` : esc(w)).join(' ') + (engine.interim ? ` <span class="int">${esc(engine.interim)}</span>` : '');
    trEl.scrollTop = trEl.scrollHeight;
  }

  async function start() {
    engine = new SpeechEngine({
      video, canvas, useCamera: o.camera, useTranscript: o.transcript, lang: o.lang, sensitivity: S.sensitivity,
      targetMax: o.targetMax, allowStretch: o.allowStretch, record: o.record, mode: o.mode, prolongMs: o.allowStretch ? 99999 : 900,
    });
    statePill.textContent = 'Starting…';
    ph.innerHTML = `<div><span class="spinner lg"></span><p style="margin-top:12px">Starting ${o.camera ? 'camera and microphone' : 'microphone'}…</p></div>`;
    try { await engine.start(); }
    catch (e) {
      statePill.textContent = 'Blocked';
      ph.innerHTML = `<div><p><b>Microphone access was blocked.</b></p><p class="small">Allow the microphone for this site in your browser's address bar, then press Start again.</p></div>`;
      engine = null; throw e;
    }
    ph.style.display = engine.stream.getVideoTracks().length ? 'none' : '';
    if (!engine.stream.getVideoTracks().length && !o.camera) ph.innerHTML = `<div>${icon('mic', 34)}<p style="margin-top:10px">Listening to your voice.</p></div>`;
    loadEl.hidden = !engine.faceLoading;
    engine.addEventListener('faceready', () => { loadEl.hidden = true; });
    if (!engine.stream.getVideoTracks().length && o.camera) ph.innerHTML = `<div><p>${esc(engine.faceError || 'No camera found.')}</p><p class="small">Voice analysis is running.</p></div>`;
    statePill.textContent = o.camera ? 'Calibrating… relax your face and look at the screen' : 'Calibrating… stay relaxed';
    statePill.className = 'pill' + (o.record ? ' rec' : '');
    startedAt = performance.now();
    release = wakeLock();
    markBtn.disabled = false; if (recalBtn) recalBtn.disabled = false;
    document.addEventListener('keydown', onKey);
    setTimeout(() => { if (engine?.running && !engine.face) statePill.textContent = 'Listening'; }, 1300);
    engine.addEventListener('calibrated', () => { statePill.textContent = 'Listening'; });
    engine.addEventListener('status', () => { if (!engine) return; setCap(engine.recState); statusEl.textContent = [engine.faceError, engine.recError && REC_ERR(engine.recError)].filter(Boolean).join(' · '); });
    engine.addEventListener('moment', (e) => {
      const m = e.detail, def = MOMENT[m.type];
      if (def.kind !== 'info' || m.type === 'fast' || m.type === 'hard' || m.type === 'mumble' || m.type === 'nerves') showCue(def.label + (m.type === 'fast' && m.rate ? ` (${m.rate}/min)` : ''), def.tip, whyOf(m));
      o.onMoment?.(m);
    });
    engine.addEventListener('praise', (e) => showCue('Smooth talking', `${e.detail.seconds} seconds of easy speech. Keep that feeling.`, null, true));
    engine.addEventListener('moments', renderMoments);
    engine.addEventListener('transcript', () => { renderTranscript(); o.onTranscript?.(engine); });
    engine.addEventListener('onset', (e) => {
      const q = e.detail.quality, r = Math.round(e.detail.rise);
      const col = q === 'gentle' ? 'var(--good)' : q === 'medium' ? 'var(--warn)' : 'var(--bad)';
      onsetEl.innerHTML = `<b style="color:${col}">${q === 'gentle' ? 'Gentle' : q === 'medium' ? 'Medium' : 'Hard'}</b> start · ${r} ms rise`;
      o.onOnset?.(e.detail);
    });
    engine.addEventListener('tick', () => {
      const v = engine.voice;
      mLevel.set(v.level * 100, v.voiced ? 'speaking' : 'quiet');
      const r = engine.rate || 0;
      const inZone = r >= o.targetMin && r <= o.targetMax;
      mRate.set(r / 3.5, r ? Math.round(r) + '' : '–', r && !inZone ? 'var(--accent2)' : '');
      const fm = engine.face?.metrics;
      if (fm?.found) {
        mTension.set(fm.tension * 100, Math.round(fm.tension * 100) + '%', fm.tension > 0.55 ? 'var(--bad)' : fm.tension > 0.3 ? 'var(--warn)' : '');
        mEyes.set((fm.eyes || 0) * 100, fm.eyesClosedMs > 300 ? 'closed ' + (fm.eyesClosedMs / 1000).toFixed(1) + 's' : 'open', fm.eyesClosedMs > 450 ? 'var(--bad)' : '');
        if (fm.calibrated) { const nv = fm.nerves * 100; mNerves.set(nv, nv < 25 ? 'calm' : nv < 45 ? 'some' : 'high', nv >= 45 ? 'var(--accent2)' : nv >= 25 ? 'var(--warn)' : ''); }
        if (!fm.calibrated && fm.calibPct != null) statePill.textContent = `Calibrating ${Math.round(fm.calibPct * 100)}% · relax your face and look at the screen`;
        const hs = HEAD[fm.head] || HEAD.still; mHead.set(fm.head === 'still' ? Math.min(20, fm.headSpeed / 4) : hs[1], hs[0], hs[2]);
        const top = Object.entries(fm.regions || {}).filter(([, v]) => v > 0.3).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => REGION[k]);
        const rt = fm.calibrated && fm.tension > 0.25 && top.length ? 'Most tension: ' + top.join(', ') : '';
        if (regionEl.textContent !== rt) regionEl.textContent = rt;
        if (engine.mouthRange != null) { const mv = Math.min(100, (engine.mouthRange / 0.25) * 100); mMouth.set(mv, mv < 25 ? 'small' : mv < 55 ? 'okay' : 'clear', mv < 25 ? 'var(--warn)' : ''); }
      } else if (engine.face) { mTension.set(0, 'no face'); mEyes.set(0, '–'); mMouth.set(0, '–'); mNerves.set(0, '–'); mHead.set(0, '–'); regionEl.textContent = ''; }
      const q = fm?.quality || '';
      if (q !== qualityEl.textContent) { qualityEl.textContent = q; qualityEl.hidden = !q; }
      o.onTick?.(engine);
    });
    timer = setInterval(() => { timePill.textContent = fmtTime(performance.now() - startedAt); }, 500);
    return engine;
  }

  async function stop() {
    if (!engine) return null;
    clearInterval(timer); release?.(); loadEl.hidden = true; qualityEl.hidden = true;
    markBtn.disabled = true; if (recalBtn) recalBtn.disabled = true;
    document.removeEventListener('keydown', onKey); setCap('off');
    const sum = await engine.stop();
    statePill.textContent = 'Stopped';
    ph.style.display = ''; ph.innerHTML = `<div>${icon('check', 30)}<p>Session finished.</p></div>`;
    cue.className = 'cue';
    logMinutes(sum.durationMs / 60000);
    const rec = engine.recording;
    const e = engine; engine = null;
    return { sum, recording: rec, engine: e };
  }

  const panel = h('div', { class: 'stack' }, meters, o.showMoments ? momentsCard : null);
  return { stage, meters, panel, momentsCard, trCard, statusEl, start, stop, get engine() { return engine; }, video };
}

// Summary + review screen shown after a session.
export function renderSummary(result, { title = 'Session summary', onDone, extra, saveAs = 'sessions', saveLabel = 'Save to progress', askRating = true } = {}) {
  const { sum, recording } = result;
  const wrap = h('div', { class: 'stack' });
  let rating = null;
  const statsEl = h('div', { class: 'grid g4' });
  const draw = () => {
    rescore(sum);
    const band = severityBand(sum.pctSS, sum.syllables);
    bandEl.className = 'note' + (band.key === 'typical' || band.key === 'mild' || band.key === 'short' ? ' green' : '');
    statsEl.innerHTML = '';
    const items = [
      [sum.pctSS + '%', 'syllables stuttered (%SS)'],
      [sum.stutters, 'stutter-like moments'],
      [sum.syllables, 'syllables'],
      [sum.spm || '–', 'syllables per minute'],
      [sum.gentlePct != null ? sum.gentlePct + '%' : '–', 'gentle word starts'],
      [fmtTime(sum.longestSmooth || 0), 'longest smooth stretch'],
      [sum.mumbles ?? 0, 'unclear (mumbled) stretches'],
      [fmtTime(sum.durationMs), 'duration'],
      [sum.camera ? sum.eyes : '–', 'long eye closures'],
      [sum.camera ? sum.jerks : '–', 'head movements'],
      [sum.camera ? (sum.avgTension ?? '–') + (sum.avgTension != null ? '%' : '') : '–', 'average face tension'],
      [sum.camera && sum.avgNerves != null ? sum.avgNerves + '%' : '–', 'average nerves signs'],
    ];
    items.forEach(([v, l]) => statsEl.append(h('div', { class: 'card flat stat' }, h('b', {}, String(v)), h('span', {}, l))));
    bandEl.innerHTML = `<b>${band.label}</b> · ${band.note} <span class="muted">This is a practice estimate from your microphone${sum.camera ? ' and camera' : ''}, after your review. It is not a clinical diagnosis.</span>`;
  };
  const bandEl = h('div', { class: 'note green' });

  const tl = sum.timeline || [];
  const chart = tl.length > 4 ? lineChart([
    { label: 'Voice', color: cv('--accent'), points: tl.map((p) => ({ x: p.t / 1000, y: p.level })), marks: sum.moments.filter((m) => MOMENT[m.type].kind === 'stutter' && m.status !== 'dismissed').map((m) => ({ x: m.t / 1000, color: cv('--accent2') })) },
    ...(sum.camera ? [{ label: 'Tension', color: cv('--warn'), points: tl.map((p) => ({ x: p.t / 1000, y: p.tension })) }] : []),
  ], { height: 170, yMax: 1, dates: false, yLabel: 'Timeline' }) : null;

  const list = h('div', { class: 'moments', style: { maxHeight: '340px' } });
  const drawList = () => {
    list.innerHTML = '';
    if (!sum.moments.length) list.append(h('div', { class: 'empty small' }, 'No moments were flagged.'));
    for (const m of sum.moments) {
      const def = MOMENT[m.type];
      list.append(h('div', { class: 'moment ' + m.status },
        h('time', {}, fmtTime(m.t)),
        h('div', {}, h('div', { class: 'mlabel' }, h('span', { class: 'dot k-' + def.kind }), def.label, m.status === 'confirmed' ? ' ✓' : ''), h('div', { class: 'why' }, (m.reason ? whyOf(m) + ' ' : '') + def.tip)),
        h('div', { class: 'row', style: { gap: '4px' } },
          h('button', { class: 'btn sm ghost', title: 'Confirm', onclick: () => { m.status = 'confirmed'; drawList(); draw(); } }, '✓'),
          h('button', { class: 'btn sm ghost', title: 'Dismiss', onclick: () => { m.status = m.status === 'dismissed' ? 'auto' : 'dismissed'; drawList(); draw(); } }, '✕'))));
    }
  };

  const video = recording ? h('video', { controls: true, src: URL.createObjectURL(recording), style: { width: '100%', borderRadius: '10px' } }) : null;
  const saved = { done: false };
  const save = () => {
    if (saved.done) return;
    saved.done = true;
    const { timeline: _t, ...rest } = sum;
    const copy = { ...rest, selfRating: rating };
    if (saveAs) {
      store.update((s) => { s[saveAs] = s[saveAs] || []; s[saveAs].push(copy); if (s[saveAs].length > 300) s[saveAs].shift(); });
      toast('Saved to your progress');
    }
    onDone?.(copy);
  };

  wrap.append(
    h('div', { class: 'row between' }, h('h2', {}, title), h('div', { class: 'row noprint' },
      recording ? h('a', { class: 'btn sm', href: URL.createObjectURL(recording), download: `stutternomore-${sum.date.slice(0, 10)}.webm`, html: icon('download', 16) + '<span>Download video</span>' }) : null)),
    bandEl, statsEl,
    notCounted(sum),
    extra || '',
    h('div', { class: 'grid g2' },
      h('div', { class: 'card' }, h('h3', {}, 'Review the moments'), h('p', { class: 'small muted' }, 'Detection is not perfect. Confirm the ones that were real and dismiss the rest. The numbers above update as you go.'), list),
      h('div', { class: 'stack' },
        chart ? h('div', { class: 'card' }, h('h3', {}, 'Timeline'), chart, legend([[cv('--accent'), 'voice'], ...(sum.camera ? [[cv('--warn'), 'face tension']] : []), [cv('--accent2'), 'stutter-like moment']])) : null,
        video ? h('div', { class: 'card' }, h('h3', {}, 'Watch yourself back'), h('p', { class: 'small muted' }, 'Watching your own video helps you notice tension and secondary behaviours. It stays on this device.'), video) : null,
        sum.transcript ? h('div', { class: 'card' }, h('h3', {}, 'What you said'), h('p', {}, sum.transcript)) : null)),
    h('div', { class: 'card' }, askRating ? h('h3', {}, 'How did that feel?') : null, askRating ? h('p', { class: 'small muted' }, 'Rate your own stuttering for this session: 0 means none, 9 means extremely severe.') : null,
      askRating ? ratingScale(null, (v) => (rating = v)) : null,
      h('div', { class: 'row', style: { marginTop: askRating ? '14px' : '0' } }, btn(saveLabel, { cls: 'primary', icon: 'check', onclick: save }), btn(saveAs ? 'Discard' : 'Redo', { cls: 'ghost', onclick: () => onDone?.(null) }))),
  );
  drawList(); draw();
  return wrap;
}
