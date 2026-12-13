// SpeechEngine: combines voice analysis, face tracking and the transcript into
// "moments" with a plain-language reason for each one. Every moment can be
// confirmed or dismissed by the speaker, and only confirmed + automatic
// (not dismissed) stutter-like moments count toward the stutter rate.
import { VoiceAnalyzer, onsetQuality } from './audio.js';
import { Recognizer, analyseTranscript, hasRecognition } from './speech.js';
import { textSyllables } from './dom.js';
import { uid } from './store.js';

export const MOMENT = {
  repetition: { label: 'Sound repetition', kind: 'stutter', why: 'Three or more quick, near-identical sound bursts in a row (like "b-b-b").', tip: 'Pause, breathe out, then slide into the word with a soft start.' },
  prolongation: { label: 'Long sound', kind: 'stutter', why: 'One sound held steady for about a second with no change.', tip: 'Ease the tension and let the sound move forward into the next one.' },
  block: { label: 'Possible block', kind: 'stutter', why: 'Speech stopped mid-sentence while your lips or face showed tension.', tip: 'Stop pushing. Release your lips and throat, let a little air out, then ease the sound out (pull-out).' },
  wordrep: { label: 'Word repetition', kind: 'stutter', why: 'The same word came twice in a row in the transcript.', tip: 'Say the word once, stretched gently, then keep moving forward.' },
  self: { label: 'Marked by you', kind: 'stutter', why: 'You tapped "I stuttered".', tip: 'Noticing is the first skill. Next time try a cancellation: pause, then say the word again easily.' },
  pause: { label: 'Long pause', kind: 'info', why: 'Silence of over a second in the middle of speaking, with no face tension seen.', tip: 'Pauses are fine when they are planned. If it was a block, mark it as confirmed.' },
  eyes: { label: 'Eyes closed', kind: 'secondary', why: 'Your eyes stayed shut longer than a blink (over 0.45 s) while you were starting or saying a word.', tip: 'Keep your eyes soft and open. Look at the screen or your listener while you start the word.' },
  jerk: { label: 'Head movement', kind: 'secondary', why: 'A head movement came with a stuck, stretched or tense moment. Nodding, shaking your head and turning while you talk are never counted.', tip: 'Let your neck and shoulders go loose. Movement does not push the word out.',
    reasons: { small: 'Small up-and-down head movements came while a word was stuck or your face was tense. Nodding and shaking your head are not counted.', sudden: 'A sudden head movement, much faster than how you usually move, came with a stuck, stretched or tense moment.' } },
  warning: { label: 'Tension rising', kind: 'secondary', why: 'Face tension rose quickly before you spoke. This often comes right before a stuttering moment.', tip: 'Drop your jaw, breathe out, start the first sound softly.' },
  hard: { label: 'Hard start', kind: 'info', why: 'Your voice jumped to full loudness almost instantly.', tip: 'Start with a little breath, like a quiet "h", then let the voice grow.' },
  fast: { label: 'Speeding up', kind: 'info', why: 'Your syllable rate went above your target.', tip: 'Slow down and stretch the first syllable of each phrase.' },
  mumble: { label: 'Unclear speech', kind: 'info', why: 'Your voice was on but your mouth barely moved, your voice faded well below your usual level, or the captions could not make out the words.', tip: 'Open your mouth a little more, keep your voice up to the end of the phrase, and send the words to your listener. Mumbling often hides a stutter; clear speech is braver and easier to follow.',
    reasons: { mouth: 'Your voice was on but your mouth barely moved for over 2 seconds.', quiet: 'Your voice faded well below your own usual level.', captions: 'The captions could not make out these words clearly.' } },
  nerves: { label: 'Nerves showing', kind: 'info', why: 'Your face showed several signs that often come with nerves for a few seconds.', tip: 'Breathe out slowly, drop your shoulders and jaw, and look at your listener. Being nervous is normal, and you can still speak while nervous.' },
  filler: { label: 'Filler word', kind: 'info', why: 'A starter like "um" or "uh" appeared in the transcript.', tip: 'Fillers are often used to get a run at a word. Try a silent breath instead.' },
};

export const STUTTER_TYPES = Object.entries(MOMENT).filter(([, v]) => v.kind === 'stutter').map(([k]) => k);

export class SpeechEngine extends EventTarget {
  constructor(opts = {}) {
    super();
    this.opts = {
      useCamera: true, useTranscript: true, lang: 'en-US', sensitivity: 'normal',
      targetMax: 230, prolongMs: 900, hardOnsetCue: false, ...opts,
    };
    this.moments = [];
    this.timeline = [];
    this.transcript = '';
    this.interim = '';
    this.cool = {};
    this.faceError = null;
    this.recError = null;
    this.lastStutterT = 0;
    this.lastPraise = 0;
    this.gentle = 0; this.onsetsTotal = 0;
    this.tensionSum = 0; this.tensionN = 0;
    this.clarityWin = []; this.voicedLevels = [];
    this.pendingFace = []; this.naturalMoves = 0; this.naturalEyes = 0; this.headKinds = { nod: 0, shake: 0, turn: 0 }; this.recState = 'off';
    this.nervesSum = 0; this.nervesN = 0; this.nervesHigh = 0;
  }

  async start() {
    const { useCamera, video } = this.opts;
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: false };
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio, video: useCamera ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false });
    } catch (e) {
      if (useCamera) {
        this.faceError = 'Camera not available: ' + (e.message || e.name);
        this.stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
      } else throw e;
    }
    const audioStream = new MediaStream(this.stream.getAudioTracks());
    this.voice = new VoiceAnalyzer(audioStream, { sensitivity: this.opts.sensitivity, prolongMs: this.opts.prolongMs });
    await this.voice.start();
    this.voice.addEventListener('event', (e) => this.onVoiceEvent(e.detail));
    this.voice.addEventListener('onset', (e) => this.onOnset(e.detail));

    if (video && this.stream.getVideoTracks().length) {
      video.srcObject = this.stream; video.muted = true; video.playsInline = true;
      try { await video.play(); } catch {}
      this.faceLoading = true;
      import('./face.js').then(async ({ FaceTracker }) => {
        if (!this.running) return;
        const face = new FaceTracker(video, this.opts.canvas);
        face.addEventListener('event', (e) => this.onFaceEvent(e.detail));
        face.addEventListener('calibrated', () => this.dispatchEvent(new CustomEvent('calibrated')));
        await face.start();
        if (!this.running) return face.stop();
        this.face = face;
      }).catch((e) => { this.faceError = 'Face tracking could not load: ' + (e.message || e); this.face = null; })
        .finally(() => { this.faceLoading = false; this.dispatchEvent(new CustomEvent('status')); this.dispatchEvent(new CustomEvent('faceready')); });
    }

    if (this.opts.useTranscript && hasRecognition) {
      this.rec = new Recognizer(this.opts.lang);
      this.rec.addEventListener('final', (e) => this.onFinal(e.detail));
      this.rec.addEventListener('interim', (e) => { this.interim = e.detail; this.dispatchEvent(new CustomEvent('transcript')); });
      this.rec.addEventListener('state', (e) => { this.recState = e.detail; this.dispatchEvent(new CustomEvent('status')); });
      this.rec.addEventListener('error', (e) => { if (e.detail !== 'no-speech' && e.detail !== 'aborted') { this.recError = e.detail; this.dispatchEvent(new CustomEvent('status')); } });
      this.rec.start();
    }

    if (this.opts.record && window.MediaRecorder) {
      try {
        this.chunks = [];
        this.recorder = new MediaRecorder(this.stream);
        this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
        this.recorder.start(1000);
      } catch { this.recorder = null; }
    }

    this.loop = setInterval(() => this.tick(), 100);
    this.running = true;
  }

  get t() { return this.voice ? this.voice.elapsed : 0; }

  cooldown(key, ms) {
    const t = this.t;
    if (this.cool[key] && t - this.cool[key] < ms) return false;
    this.cool[key] = t; return true;
  }

  add(type, extra = {}) {
    const m = { id: uid(), t: extra.t ?? this.t, type, status: 'auto', ...extra };
    const def = MOMENT[type];
    if (def.kind === 'stutter') {
      // avoid double-counting one moment seen by two detectors
      const near = this.moments.find((x) => MOMENT[x.type].kind === 'stutter' && Math.abs(x.t - m.t) < 1200);
      if (near) { near.also = [...(near.also || []), type]; this.dispatchEvent(new CustomEvent('moments')); return near; }
      this.lastStutterT = m.t;
    }
    this.moments.push(m);
    this.dispatchEvent(new CustomEvent('moment', { detail: m }));
    this.dispatchEvent(new CustomEvent('moments'));
    return m;
  }

  setStatus(id, status) {
    const m = this.moments.find((x) => x.id === id);
    if (m) { m.status = status; this.dispatchEvent(new CustomEvent('moments')); }
  }

  markSelf() { return this.add('self', { status: 'confirmed' }); }

  onVoiceEvent(ev) {
    if (ev.type === 'repetition') this.add('repetition', { t: ev.t });
    else if (ev.type === 'prolongation') { if (!this.opts.allowStretch) this.add('prolongation', { t: ev.t, dur: ev.dur }); }
    else if (ev.type === 'pause') {
      const fm = this.face?.metrics;
      const tense = fm?.found && (fm.tension > 0.4 || fm.lipsPressed > 0.2);
      if (!tense && ev.dur > 1300 && this.cooldown('pause', 4000)) this.add('pause', { t: ev.t - ev.dur, dur: ev.dur });
    }
  }

  // A head movement or eye closure only counts when it lines up with speech trouble.
  // It is held for a moment so a stutter detected just after it can confirm it.
  onFaceEvent(ev) {
    const t = this.t;
    if (ev.type === 'headnatural') { this.headKinds[ev.kind] = (this.headKinds[ev.kind] || 0) + 1; return; }
    if (this.struggleNear(t, ev.type)) return this.flagFace(ev, t);
    this.pendingFace.push({ ...ev, t });
  }

  struggleNear(t, type) {
    const v = this.voice, fm = this.face?.metrics;
    if (this.moments.some((m) => MOMENT[m.type].kind === 'stutter' && m.status !== 'dismissed' && m.t > t - 1500 && m.t < t + 1500)) return true;
    const midSilence = v && !v.voiced && v.lastVoiceEnd && t - v.lastVoiceEnd < 3000;
    const tense = fm?.found && fm.calibrated && (fm.tension > 0.35 || fm.lipsPressed > 0.15);
    if (midSilence && tense) return true;
    if (type === 'eyes' && v && (v.voiced || (v.lastVoiceEnd && t - v.lastVoiceEnd < 800))) return true;
    return false;
  }

  flagFace(ev, t) {
    if (ev.type === 'eyes') this.add('eyes', { dur: ev.dur, t });
    else if (ev.type === 'jerk' && this.cooldown('jerk', 3000)) this.add('jerk', { t, reason: ev.kind });
  }

  checkPendingFace(t) {
    if (!this.pendingFace.length) return;
    const v = this.voice;
    this.pendingFace = this.pendingFace.filter((p) => {
      if (this.moments.some((m) => MOMENT[m.type].kind === 'stutter' && m.status !== 'dismissed' && Math.abs(m.t - p.t) < 1500)) { this.flagFace(p, p.t); return false; }
      // eyes shut, then a word is pushed out: the pattern many people who stutter describe
      if (p.type === 'eyes' && v?.voiced && v.lastVoiceStart > p.t - 300 && v.lastVoiceStart < p.t + 2000) { this.flagFace(p, p.t); return false; }
      if (t - p.t > 2000) { p.type === 'jerk' ? this.naturalMoves++ : this.naturalEyes++; return false; }
      return true;
    });
  }

  checkNerves(t, fm) {
    if (!fm?.found || !fm.calibrated) { this.nervesSince = 0; return; }
    this.nervesSum += fm.nerves; this.nervesN++;
    if (fm.nerves > 0.45) {
      this.nervesSince ||= t;
      if (t - this.nervesSince > 3000 && fm.nervesWhy.length && this.cooldown('nerves', 45000)) {
        this.nervesHigh++;
        this.add('nerves', { signs: fm.nervesWhy.slice(0, 3) });
      }
    } else this.nervesSince = 0;
  }

  onOnset(o) {
    this.onsetsTotal++;
    const q = onsetQuality(o.rise);
    if (q === 'gentle') this.gentle++;
    this.dispatchEvent(new CustomEvent('onset', { detail: { ...o, quality: q } }));
    if (q === 'hard' && this.opts.hardOnsetCue && this.cooldown('hard', 6000)) this.add('hard');
  }

  onFinal(text) {
    this.transcript += (this.transcript ? ' ' : '') + text;
    this.interim = '';
    const { words, reps, fillers } = analyseTranscript(text);
    // one moment per repeated word or phrase, not per word inside it
    const rs = new Set(reps); reps.filter((i) => !rs.has(i - 1)).forEach(() => this.add('wordrep'));
    const conf = this.rec?.lastConfidence;
    if (conf > 0 && conf < 0.45 && words.length >= 3 && this.cooldown('mumble', 12000)) this.add('mumble', { reason: 'captions' });
    if (fillers.length && this.cooldown('filler', 5000)) this.add('filler', { word: words[fillers[0]] });
    this.dispatchEvent(new CustomEvent('transcript'));
  }

  tick() {
    const v = this.voice; if (!v) return;
    const t = v.elapsed;
    const fm = this.face?.metrics;
    if (fm?.found && fm.calibrated) { this.tensionSum += fm.tension; this.tensionN++; }
    // live block: silent right after speech while lips/face are tense
    if (!v.voiced && v.lastVoiceEnd && t - v.lastVoiceEnd > 700 && t - v.lastVoiceEnd < 5000 && fm?.found && fm.calibrated) {
      if ((fm.lipsPressed > 0.22 || fm.tension > 0.5) && this.cooldown('block', 3500)) this.add('block');
    }
    // tension rising before speech
    if (fm?.found && fm.calibrated && !v.voiced && fm.tension > 0.35 && this.face.tensionTrend() > 0.18 && this.cooldown('warning', 6000)) this.add('warning');
    this.checkClarity(t, v, fm);
    this.checkPendingFace(t);
    this.checkNerves(t, fm);
    // rate
    const rate = v.rate();
    this.rate = rate;
    if (rate > this.opts.targetMax && v.voiced && this.cooldown('fast', 12000)) this.add('fast', { rate: Math.round(rate) });
    // praise smooth stretches (positive feedback matters as much as correction)
    const smoothFor = t - Math.max(this.lastStutterT, this.lastPraise, 0);
    if (v.speakingMs > 8000 && smoothFor > 25000 && v.voiced) {
      this.lastPraise = t;
      this.dispatchEvent(new CustomEvent('praise', { detail: { seconds: Math.round(smoothFor / 1000) } }));
    }
    if (this.timeline.length === 0 || t - this.timeline[this.timeline.length - 1].t >= 250) {
      this.timeline.push({ t, level: +v.level.toFixed(2), tension: fm?.found ? +fm.tension.toFixed(2) : null, voiced: v.voiced });
      if (this.timeline.length > 4800) this.timeline.splice(0, 2);
    }
    this.dispatchEvent(new CustomEvent('tick'));
  }

  // Mumbling: voice on while the jaw barely moves, or the voice fading far below your own usual level.
  checkClarity(t, v, fm) {
    if (!v.voiced) { this.clarityWin = []; return; }
    this.voicedLevels.push(v.level);
    if (this.voicedLevels.length > 600) this.voicedLevels.shift();
    this.clarityWin.push({ t, level: v.level, jaw: fm?.found && fm.calibrated ? fm.mouthOpen : null });
    while (this.clarityWin.length && t - this.clarityWin[0].t > 2500) this.clarityWin.shift();
    const w = this.clarityWin;
    if (w.length < 20 || t - w[0].t < 2200) return;
    const jaws = w.map((x) => x.jaw).filter((x) => x != null);
    if (jaws.length > w.length * 0.7) {
      const range = Math.max(...jaws) - Math.min(...jaws);
      this.mouthRange = this.mouthRange == null ? range : this.mouthRange * 0.9 + range * 0.1;
      if (range < 0.06 && Math.max(...jaws) < 0.14 && this.cooldown('mumble', 12000)) return this.add('mumble', { reason: 'mouth', t: w[0].t });
    }
    if (this.voicedLevels.length > 100) {
      const sorted = [...this.voicedLevels].sort((a, b) => a - b);
      const usual = sorted[Math.floor(sorted.length / 2)];
      const avg = w.reduce((s, x) => s + x.level, 0) / w.length;
      if (usual > 0.25 && avg < usual * 0.45 && this.cooldown('mumble', 12000)) this.add('mumble', { reason: 'quiet', t: w[0].t });
    }
  }

  counted() { return this.moments.filter((m) => MOMENT[m.type].kind === 'stutter' && m.status !== 'dismissed').length + this.moments.filter((m) => MOMENT[m.type].kind !== 'stutter' && m.status === 'confirmed' && (m.type === 'pause')).length; }

  syllables() {
    const fromText = textSyllables(this.transcript);
    const fromVoice = this.voice?.syllables || 0;
    return this.transcript.split(/\s+/).length > 12 ? fromText : fromVoice;
  }

  async stop() {
    clearInterval(this.loop);
    this.running = false;
    this.rec?.stop();
    this.face?.stop();
    let recording = null;
    if (this.recorder && this.recorder.state !== 'inactive') {
      await new Promise((r) => { this.recorder.onstop = r; this.recorder.stop(); });
      recording = new Blob(this.chunks, { type: this.recorder.mimeType || 'video/webm' });
    }
    this.voice?.stop();
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.recording = recording;
    return this.summary();
  }

  summary() {
    const v = this.voice;
    const durationMs = v ? v.elapsed : 0;
    const syl = this.syllables();
    const stutters = this.counted();
    const minutes = Math.max(0.1, (durationMs - 1200) / 60000);
    return {
      id: uid(), date: new Date().toISOString(), mode: this.opts.mode || 'free',
      durationMs, speakingMs: v ? Math.round(v.speakingMs) : 0,
      syllables: syl, stutters,
      pctSS: syl > 0 ? Math.round((stutters / syl) * 1000) / 10 : 0,
      spm: Math.round(syl / minutes),
      gentlePct: this.onsetsTotal ? Math.round((this.gentle / this.onsetsTotal) * 100) : null,
      eyes: this.moments.filter((m) => m.type === 'eyes' && m.status !== 'dismissed').length,
      jerks: this.moments.filter((m) => m.type === 'jerk' && m.status !== 'dismissed').length,
      warnings: this.moments.filter((m) => m.type === 'warning').length,
      mumbles: this.moments.filter((m) => m.type === 'mumble' && m.status !== 'dismissed').length,
      naturalMoves: this.naturalMoves, naturalEyes: this.naturalEyes, headKinds: { ...this.headKinds },
      avgNerves: this.nervesN ? Math.round((this.nervesSum / this.nervesN) * 100) : null,
      blinksPerMin: this.face ? Math.round(this.face.blinks / minutes) : null,
      avgTension: this.tensionN ? Math.round((this.tensionSum / this.tensionN) * 100) : null,
      camera: !!this.face, transcriptOn: !!this.rec,
      transcript: this.transcript,
      moments: this.moments.map(({ id, t, type, status, dur, reason }) => ({ id, t: Math.round(t), type, status, dur: dur ? Math.round(dur) : undefined, reason })),
      timeline: this.timeline.filter((_, i) => i % 2 === 0),
    };
  }
}

// Recompute counts after the user reviews moments on the summary screen.
export function rescore(sum) {
  const stutters = sum.moments.filter((m) => (MOMENT[m.type].kind === 'stutter' && m.status !== 'dismissed') || (m.type === 'pause' && m.status === 'confirmed')).length;
  sum.stutters = stutters;
  sum.pctSS = sum.syllables > 0 ? Math.round((stutters / sum.syllables) * 1000) / 10 : 0;
  sum.eyes = sum.moments.filter((m) => m.type === 'eyes' && m.status !== 'dismissed').length;
  sum.jerks = sum.moments.filter((m) => m.type === 'jerk' && m.status !== 'dismissed').length;
  sum.mumbles = sum.moments.filter((m) => m.type === 'mumble' && m.status !== 'dismissed').length;
  sum.longestSmooth = longestSmooth(sum);
  return sum;
}

// Longest stretch of the session with no counted stutter-like moment, in ms.
export function longestSmooth(sum) {
  const ts = [0, ...sum.moments.filter((m) => (MOMENT[m.type].kind === 'stutter' && m.status !== 'dismissed') || (m.type === 'pause' && m.status === 'confirmed')).map((m) => m.t).sort((a, b) => a - b), sum.durationMs];
  let best = 0;
  for (let i = 1; i < ts.length; i++) best = Math.max(best, ts[i] - ts[i - 1]);
  return best;
}

export function severityBand(pct, syllables = Infinity) {
  if (syllables < 30) return { key: 'short', label: 'Too short to rate', note: `Only ${syllables} syllable${syllables === 1 ? '' : 's'} heard. Speak or read for about a minute for a meaningful %SS.` };
  if (pct < 2) return { key: 'typical', label: 'Within the typical range', note: 'Under 2% of syllables. Most fluent speakers fall here too.' };
  if (pct < 5) return { key: 'mild', label: 'Mild', note: '2–5% of syllables stuttered.' };
  if (pct < 10) return { key: 'moderate', label: 'Moderate', note: '5–10% of syllables stuttered.' };
  if (pct < 20) return { key: 'severe', label: 'Severe', note: '10–20% of syllables stuttered.' };
  return { key: 'vsevere', label: 'Very severe', note: 'Over 20% of syllables stuttered.' };
}
