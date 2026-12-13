// Real-time voice analysis from the microphone.
// Everything runs locally in the browser. Detections are heuristics built from
// published acoustic descriptions of stuttering moments (repetitions,
// prolongations, blocks) and are meant as practice feedback, not diagnosis.

const BANDS = 18;
const SENS = { low: 13, normal: 10, high: 7.5 };

export class VoiceAnalyzer extends EventTarget {
  constructor(stream, opts = {}) {
    super();
    this.stream = stream;
    this.opts = { sensitivity: 'normal', prolongMs: 900, ...opts };
    this.reset();
  }

  reset() {
    this.t0 = performance.now();
    this.floor = -60;
    this.voiced = false;
    this.env = -90;
    this.level = 0;
    this.speakingMs = 0;
    this.syllables = 0;
    this.peaks = [];          // {t, bands}
    this.onsets = [];         // {t, rise}
    this.events = [];
    this.lastVoiceEnd = 0;
    this.lastVoiceStart = 0;
    this.segStart = 0;
    this.segPeakEnv = -90;
    this.riseDone = true;
    this.prevBands = null;
    this.stableSince = 0;
    this.lastProlong = 0;
    this.lastRep = 0;
    this.rising = false;
    this.localMax = -90;
    this.localMaxT = 0;
    this.localMaxBands = null;
    this.lastPeakT = 0;
    this.rateWin = [];        // peak timestamps for rolling rate
    this.silenceStart = 0;
    this.pitch = 0;
  }

  async start() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.hp = this.ctx.createBiquadFilter();
    this.hp.type = 'highpass';
    this.hp.frequency.value = 85;
    this.an = this.ctx.createAnalyser();
    this.an.fftSize = 2048;
    this.an.smoothingTimeConstant = 0.2;
    this.src.connect(this.hp).connect(this.an);
    this.time = new Float32Array(this.an.fftSize);
    this.freq = new Float32Array(this.an.frequencyBinCount);
    this.binHz = this.ctx.sampleRate / this.an.fftSize;
    this.bandEdges = [];
    for (let i = 0; i <= BANDS; i++) this.bandEdges.push(Math.round((120 * Math.pow(5000 / 120, i / BANDS)) / this.binHz));
    this.last = performance.now();
    this.calibUntil = this.last + 1200;
    this.floorSamples = [];
    this.timer = setInterval(() => this.tick(), 12);
  }

  stop() {
    clearInterval(this.timer);
    try { this.src?.disconnect(); } catch {}
    try { this.ctx?.close(); } catch {}
  }

  get elapsed() { return performance.now() - this.t0; }

  emit(type, detail = {}) {
    const ev = { type, t: this.elapsed, ...detail };
    this.events.push(ev);
    this.dispatchEvent(new CustomEvent('event', { detail: ev }));
  }

  bands() {
    this.an.getFloatFrequencyData(this.freq);
    const out = new Float32Array(BANDS);
    let norm = 0;
    for (let b = 0; b < BANDS; b++) {
      let s = 0, n = 0;
      for (let k = this.bandEdges[b]; k < Math.max(this.bandEdges[b] + 1, this.bandEdges[b + 1]); k++) { s += Math.pow(10, this.freq[k] / 20); n++; }
      out[b] = Math.log10(1e-6 + s / Math.max(1, n));
    }
    let mean = 0; for (const v of out) mean += v; mean /= BANDS;
    for (let b = 0; b < BANDS; b++) { out[b] -= mean; norm += out[b] * out[b]; }
    norm = Math.sqrt(norm) || 1;
    for (let b = 0; b < BANDS; b++) out[b] /= norm;
    return out;
  }

  estimatePitch() {
    const buf = this.time, sr = this.ctx.sampleRate;
    const minLag = Math.floor(sr / 400), maxLag = Math.floor(sr / 70);
    let best = 0, bestLag = 0;
    const N = 1024;
    for (let lag = minLag; lag < maxLag; lag += 2) {
      let s = 0;
      for (let i = 0; i < N; i += 2) s += buf[i] * buf[i + lag];
      if (s > best) { best = s; bestLag = lag; }
    }
    let e = 0; for (let i = 0; i < N; i += 2) e += buf[i] * buf[i];
    return best / (e || 1) > 0.45 && bestLag ? sr / bestLag : 0;
  }

  tick() {
    const now = performance.now();
    const dt = now - this.last; this.last = now;
    const t = now - this.t0;
    this.an.getFloatTimeDomainData(this.time);
    let sum = 0;
    for (let i = 0; i < this.time.length; i++) sum += this.time[i] * this.time[i];
    const rms = Math.sqrt(sum / this.time.length);
    const db = 20 * Math.log10(rms + 1e-9);
    this.env = this.env < db ? 0.55 * this.env + 0.45 * db : 0.82 * this.env + 0.18 * db;
    this.db = db;

    if (now < this.calibUntil) { this.floorSamples.push(db); this.floor = Math.min(...this.floorSamples.slice(-60), -35); this.level = 0; return; }
    if (!this.voiced) this.floor = db < this.floor ? 0.9 * this.floor + 0.1 * db : 0.998 * this.floor + 0.002 * db;
    const thr = Math.max(this.floor + SENS[this.opts.sensitivity || 'normal'], -58);
    this.thr = thr;
    this.level = Math.max(0, Math.min(1, (this.env - this.floor) / 40));

    const wasVoiced = this.voiced;
    if (!this.voiced && this.env > thr) this.voiced = true;
    else if (this.voiced && this.env < thr - 4) this.voiced = false;

    if (this.voiced && !wasVoiced) this.onVoiceStart(t);
    if (!this.voiced && wasVoiced) this.onVoiceEnd(t);

    if (this.voiced) {
      this.speakingMs += dt;
      const bands = this.bands();
      this.pitch = this.estimatePitch();
      // onset rise time (gentle vs hard onset)
      if (!this.riseDone) {
        this.segPeakEnv = Math.max(this.segPeakEnv, db);
        this.riseHist.push([t, db]);
        if (t - this.segStart > 600) this.finishRise(t);
      }
      // syllable nuclei: local maxima with a 2.5 dB dip between them
      if (this.env > this.localMax) { this.localMax = this.env; this.localMaxT = t; this.localMaxBands = bands; }
      else if (this.localMax - this.env > 2.5 && this.localMax > thr + 3) this.registerPeak();

      // prolongation: steady spectrum while voiced
      if (this.prevBands) {
        let flux = 0; for (let b = 0; b < BANDS; b++) flux += Math.abs(bands[b] - this.prevBands[b]);
        flux /= BANDS;
        if (flux > 0.075) this.stableSince = t;
        else if (t - this.stableSince > this.opts.prolongMs && t - this.lastProlong > 2000 && t - this.lastPeakT > 600) {
          this.lastProlong = t;
          this.emit('prolongation', { dur: t - this.stableSince });
        }
      } else this.stableSince = t;
      this.prevBands = bands;
    } else {
      this.prevBands = null;
      this.pitch = 0;
      if (this.localMax > -90 && t - this.localMaxT > 30) this.registerPeak();
    }
  }

  registerPeak() {
    const t = this.localMaxT;
    if (t - this.lastPeakT > 110) {
      this.syllables++;
      this.lastPeakT = t;
      this.peaks.push({ t, bands: this.localMaxBands });
      if (this.peaks.length > 40) this.peaks.shift();
      this.rateWin.push(t);
      this.checkRepetition(t);
    }
    this.localMax = -90; this.localMaxBands = null;
  }

  checkRepetition(t) {
    const p = this.peaks.filter((x) => t - x.t < 1800 && x.bands);
    if (p.length < 3 || t - this.lastRep < 1500) return;
    const last = p.slice(-3);
    const iv = [last[1].t - last[0].t, last[2].t - last[1].t];
    if (iv.some((v) => v < 100 || v > 450)) return;
    const mean = (iv[0] + iv[1]) / 2;
    const cv = Math.abs(iv[0] - iv[1]) / 2 / mean;
    const sim = (a, b) => { let s = 0; for (let i = 0; i < BANDS; i++) s += a[i] * b[i]; return s; };
    const s1 = sim(last[0].bands, last[1].bands), s2 = sim(last[1].bands, last[2].bands);
    if (cv < 0.3 && s1 > 0.9 && s2 > 0.9) {
      this.lastRep = t;
      this.emit('repetition', { count: 3, interval: mean });
    }
  }

  onVoiceStart(t) {
    const gap = t - this.lastVoiceEnd;
    if (this.lastVoiceEnd && gap > 900 && gap < 6000 && this.lastVoiceEnd - this.lastVoiceStart < 30000) {
      this.emit('pause', { dur: gap, sinceSpeech: true });
    }
    this.lastVoiceStart = t;
    this.segStart = t;
    this.segPeakEnv = this.db;
    this.riseDone = gap < 250 && this.lastVoiceEnd > 0; // continuous speech, not a new onset
    this.startEnv = Math.min(this.db, this.thr);
    this.riseHist = [[t, this.db]];
  }

  finishRise(t) {
    this.riseDone = true;
    // Rise time: from crossing the voice threshold until the raw level is within 3 dB of the onset peak
    // (about 70% of full loudness). A hard glottal start gets there in a few tens of ms; an easy onset ramps up.
    const hist = this.riseHist || [];
    if (this.segPeakEnv - this.startEnv < 6) { this.dispatchEvent(new CustomEvent('onsetquiet')); return; }
    const target = this.segPeakEnv - 3;
    const hit = hist.find(([, e]) => e >= target);
    const rise = hit ? hit[0] - this.segStart : t - this.segStart;
    const span = this.segPeakEnv - this.startEnv;
    const curve = hist.map(([tt, e]) => [tt - this.segStart, Math.max(0, Math.min(1, (e - this.startEnv) / span))]);
    const ev = { t: this.segStart, rise, curve };
    this.onsets.push({ t: ev.t, rise });
    if (this.onsets.length > 60) this.onsets.shift();
    this.dispatchEvent(new CustomEvent('onset', { detail: ev }));
  }

  onVoiceEnd(t) {
    if (!this.riseDone) this.finishRise(t);
    this.lastVoiceEnd = t;
  }

  rate(windowMs = 15000) {
    const t = this.elapsed;
    this.rateWin = this.rateWin.filter((x) => t - x < windowMs);
    const span = Math.min(windowMs, t);
    return span > 2500 ? (this.rateWin.length / span) * 60000 : 0;
  }

  summary() {
    return {
      durationMs: this.elapsed,
      speakingMs: this.speakingMs,
      syllables: this.syllables,
      onsets: this.onsets.slice(),
    };
  }
}

// Rise-time limits (ms) for a gentle and a medium start. The trainer lets people pick an easier or stricter level.
export const ONSET_LEVELS = { easy: [90, 45], normal: [120, 60], strict: [170, 85] };
export function onsetQuality(rise, level = 'normal') {
  const [g, m] = ONSET_LEVELS[level] || ONSET_LEVELS.normal;
  if (rise >= g) return 'gentle';
  if (rise >= m) return 'medium';
  return 'hard';
}
