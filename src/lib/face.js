// Face tracking with MediaPipe Face Landmarker (runs on-device, model served by this app).
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

let landmarkerPromise = null;

export function loadFaceLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const base = new URL('./', location.href);
      const fileset = await FilesetResolver.forVisionTasks(new URL('mediapipe', base).href);
      const opts = (delegate) => ({
        baseOptions: { modelAssetPath: new URL('models/face_landmarker.task', base).href, delegate },
        runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
      });
      try { return await FaceLandmarker.createFromOptions(fileset, opts('GPU')); }
      catch { return await FaceLandmarker.createFromOptions(fileset, opts('CPU')); }
    })().catch((e) => { landmarkerPromise = null; throw e; });
  }
  return landmarkerPromise;
}

// Squint and cheek keys also fire when you smile, so they are scaled down by the smile score.
const SMILE_SENSITIVE = new Set(['eyeSquintLeft', 'eyeSquintRight', 'cheekSquintLeft', 'cheekSquintRight', 'mouthStretchLeft', 'mouthStretchRight']);
const TENSION_KEYS = {
  browDownLeft: 1, browDownRight: 1, eyeSquintLeft: 1, eyeSquintRight: 1,
  mouthPressLeft: 1.3, mouthPressRight: 1.3, mouthRollLower: 0.8, mouthRollUpper: 0.8,
  noseSneerLeft: 0.8, noseSneerRight: 0.8, mouthStretchLeft: 0.6, mouthStretchRight: 0.6,
  jawForward: 0.6, mouthShrugLower: 0.6, mouthShrugUpper: 0.6, cheekSquintLeft: 0.6, cheekSquintRight: 0.6,
};

// Landmark index groups for the overlay
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61];
const L_EYE = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7, 33];
const R_EYE = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249, 263];
const L_BROW = [70, 63, 105, 66, 107];
const R_BROW = [300, 293, 334, 296, 336];

export class FaceTracker extends EventTarget {
  constructor(video, canvas) {
    super();
    this.video = video; this.canvas = canvas;
    this.running = false;
    this.baseline = null; this.calib = [];
    this.metrics = { found: false, eyes: 0, tension: 0, mouthOpen: 0, lipsPressed: 0, jerk: 0 };
    this.eyeClosedSince = 0; this.lastEyeEvent = 0;
    this.prevNose = null; this.lastJerk = 0; this.frameN = 0;
    this.blinks = 0; this.longClosures = 0; this.jerks = 0;
    this.tensionHist = [];
    this.lastTs = -1;
    this.tensionS = 0; this.nervesS = 0;
    this.speeds = []; this.speedHist = []; this.blinkTimes = [];
    this.quality = ''; this.lastLight = 0; this.light = null;
    this.calibTries = 0; this.pose = null; this.poseHist = []; this.headState = 'still'; this.smallSince = 0; this.lastNatural = {};
  }

  async start() {
    this.lm = await loadFaceLandmarker();
    this.running = true;
    this.t0 = performance.now();
    const loop = () => {
      if (!this.running) return;
      this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    loop();
  }

  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  recalibrate() { this.baseline = null; this.calib = []; this.calibTries = 0; }

  frame() {
    const v = this.video;
    if (!v.videoWidth || v.readyState < 2) return;
    let ts = performance.now();
    if (ts <= this.lastTs) ts = this.lastTs + 1;
    this.lastTs = ts;
    let res;
    try { res = this.lm.detectForVideo(v, ts); } catch { return; }
    const t = ts - this.t0;
    if (ts - this.lastLight > 1000) { this.lastLight = ts; this.light = this.measureLight(); }
    const lms = res.faceLandmarks?.[0];
    const bs = res.faceBlendshapes?.[0]?.categories;
    if (!lms || !bs) {
      this.quality = this.light != null && this.light < 45 ? 'The room looks dark. Face the light.' : 'Face not found. Move into the frame.';
      this.metrics = { ...this.metrics, found: false, quality: this.quality }; this.draw(null); this.emitFrame(); return;
    }
    const B = {}; for (const c of bs) B[c.categoryName] = c.score;
    const smile = ((B.mouthSmileLeft || 0) + (B.mouthSmileRight || 0)) / 2;

    let raw = 0, wsum = 0;
    for (const [k, w] of Object.entries(TENSION_KEYS)) { raw += (B[k] || 0) * w * (SMILE_SENSITIVE.has(k) ? 1 - Math.min(1, smile * 1.4) : 1); wsum += w; }
    raw /= wsum;
    const brow = ((B.browInnerUp || 0) + ((B.browDownLeft || 0) + (B.browDownRight || 0)) / 2);
    const stretch = Math.max(0, ((B.mouthStretchLeft || 0) + (B.mouthStretchRight || 0)) / 2 - smile);
    const gaze = Math.max(
      ((B.eyeLookOutLeft || 0) + (B.eyeLookInRight || 0)) / 2, ((B.eyeLookInLeft || 0) + (B.eyeLookOutRight || 0)) / 2,
      ((B.eyeLookDownLeft || 0) + (B.eyeLookDownRight || 0)) / 2, ((B.eyeLookUpLeft || 0) + (B.eyeLookUpRight || 0)) / 2);
    const eyes = ((B.eyeBlinkLeft || 0) + (B.eyeBlinkRight || 0)) / 2;
    const squeeze = ((B.eyeSquintLeft || 0) + (B.eyeSquintRight || 0)) / 2;
    const press = ((B.mouthPressLeft || 0) + (B.mouthPressRight || 0)) / 2 + ((B.mouthRollLower || 0) + (B.mouthRollUpper || 0)) / 4;
    const mouthOpen = B.jawOpen || 0;

    // Head pose in degrees. MediaPipe's face transform gives real yaw/pitch; landmarks are the fallback.
    const nose = lms[1], le = lms[234], re = lms[454];
    const fw = Math.hypot(le.x - re.x, le.y - re.y) || 0.2;
    const pose = this.headPose(res, lms, fw);
    const REG = this.regions(B, smile);

    if (!this.baseline) {
      // Only learn from frames where the face is framed well, front-on and resting, so the baseline is a true relaxed face.
      this.calibTries++;
      const framed = fw > 0.17 && fw < 0.62 && Math.abs(pose.yaw) < 18 && Math.abs(pose.pitch) < 18;
      if ((framed && mouthOpen < 0.3 && eyes < 0.5) || this.calibTries > 300) this.calib.push({ raw, eyes, press, brow, gaze, pitch: pose.pitch, yaw: pose.yaw, ...Object.fromEntries(Object.entries(REG).map(([k, v]) => ['r_' + k, v])) });
      if (this.calib.length >= 60) {
        // median, so a blink or a twitch during calibration does not skew your relaxed face
        const med = (k) => { const a = this.calib.map((x) => x[k]).sort((p, q) => p - q); return a[a.length >> 1]; };
        this.baseline = { raw: med('raw'), eyes: med('eyes'), press: med('press'), brow: med('brow'), gaze: med('gaze'), pitch: med('pitch'), yaw: med('yaw'), reg: Object.fromEntries(Object.keys(REG).map((k) => [k, med('r_' + k)])) };
        this.dispatchEvent(new CustomEvent('calibrated'));
      }
    }
    const base = this.baseline || { raw, eyes: 0.1, press, brow, gaze };
    this.tensionS += (Math.max(0, Math.min(1, (raw - base.raw) * 6)) - this.tensionS) * 0.35;
    const tension = this.tensionS;
    this.tensionHist.push([t, tension]);
    while (this.tensionHist.length && t - this.tensionHist[0][0] > 4000) this.tensionHist.shift();

    // eye closure: blinks are 100–400 ms; longer closures are flagged
    const closed = eyes > Math.max(0.5, base.eyes + 0.3);
    if (closed && !this.eyeClosedSince) this.eyeClosedSince = t;
    if (!closed && this.eyeClosedSince) {
      const dur = t - this.eyeClosedSince;
      if (dur > 60 && dur <= 420) { this.blinks++; this.blinkTimes.push(t); }
      this.eyeClosedSince = 0;
    }
    if (closed && this.eyeClosedSince && t - this.eyeClosedSince > 450 && t - this.lastEyeEvent > 2500) {
      this.lastEyeEvent = t; this.longClosures++;
      this.dispatchEvent(new CustomEvent('event', { detail: { type: 'eyes', dur: t - this.eyeClosedSince, squeeze } }));
    }

    // Head movement: see headMotion() for how nods, shakes, turns, small tense bobs and sudden jerks are told apart.
    const head = this.headMotion(t, pose);

    // Signs that often come with nerves (Giannakakis et al. 2017; FACS fear and worry units):
    // worried or pulled-down brows, lips pressed or stretched, looking away, and a faster blink rate.
    while (this.blinkTimes.length && t - this.blinkTimes[0] > 30000) this.blinkTimes.shift();
    const span = Math.min(30000, t);
    const bpm = span > 15000 ? this.blinkTimes.length / (span / 60000) : null;
    const signs = {
      brows: Math.max(0, Math.min(1, (brow - base.brow) * 2.5)),
      lips: Math.max(0, Math.min(1, Math.max(press - base.press, 0) * 3 + stretch * 2)),
      gaze: Math.max(0, Math.min(1, (gaze - Math.max(base.gaze, 0.15) - 0.15) * 2.5)),
      blinks: bpm == null ? 0 : Math.max(0, Math.min(1, (bpm - 32) / 28)),
    };
    const nervesNow = this.baseline ? Math.min(1, signs.brows * 0.3 + signs.lips * 0.3 + signs.gaze * 0.2 + signs.blinks * 0.2 + tension * 0.25) : 0;
    this.nervesS += (nervesNow - this.nervesS) * 0.04;
    const NAMES = { brows: 'brows pulled together or raised', lips: 'lips pressed or stretched', gaze: 'looking away', blinks: 'blinking fast' };
    const nervesWhy = Object.entries(signs).filter(([, v]) => v > 0.35).sort((a, b) => b[1] - a[1]).map(([k]) => NAMES[k]);

    const regBase = this.baseline?.reg || REG;
    const regions = Object.fromEntries(Object.entries(REG).map(([k, v]) => [k, Math.max(0, Math.min(1, (v - regBase[k]) * 3.2))]));
    this.regS = this.regS || regions;
    for (const k in regions) this.regS[k] += (regions[k] - this.regS[k]) * 0.3;

    this.quality = fw < 0.17 ? 'Move a little closer to the camera.' : fw > 0.62 ? 'Move back a little so your whole face fits.'
      : this.light != null && this.light < 45 ? 'The room looks dark. Face a light so tracking stays accurate.'
      : Math.abs(pose.yaw) > 28 || Math.abs(nose.x - (le.x + re.x) / 2) / fw > 0.25 ? 'Turn to face the screen for the most accurate tracking.' : '';

    this.metrics = {
      found: true, eyes, squeeze, tension, mouthOpen,
      lipsPressed: Math.max(0, press - base.press), jerk: head.speed / 150,
      head: head.state, headSpeed: head.speed, pose, regions: { ...this.regS },
      calibPct: this.baseline ? 1 : Math.min(0.99, this.calib.length / 60),
      eyesClosedMs: this.eyeClosedSince ? t - this.eyeClosedSince : 0,
      calibrated: !!this.baseline, B, smile, bpm,
      nerves: this.nervesS, nervesWhy, quality: this.quality,
    };
    this.draw(lms);
    this.emitFrame();
  }

  usualSpeed() {
    const h = this.speedHist;
    if (h.length < 30) return 40;
    const a = [...h].sort((p, q) => p - q);
    return a[Math.floor(a.length * 0.9)];
  }

  // Where on the face the tension is, from blendshapes. Smiling is filtered out of the eye and cheek parts.
  regions(B, smile) {
    const avg = (...k) => k.reduce((s, x) => s + (B[x] || 0), 0) / k.length;
    const unsmile = 1 - Math.min(1, smile * 1.4);
    return {
      brows: avg('browDownLeft', 'browDownRight') * 0.7 + (B.browInnerUp || 0) * 0.3,
      eyes: avg('eyeSquintLeft', 'eyeSquintRight') * unsmile,
      nose: avg('noseSneerLeft', 'noseSneerRight'),
      lips: avg('mouthPressLeft', 'mouthPressRight') * 0.6 + avg('mouthRollLower', 'mouthRollUpper') * 0.4,
      jaw: (B.jawForward || 0) * 0.5 + avg('mouthShrugLower', 'mouthShrugUpper') * 0.5,
    };
  }

  headPose(res, lms, fw) {
    const m = res.facialTransformationMatrixes?.[0]?.data;
    const deg = 180 / Math.PI;
    if (m && m.length >= 16) {
      // column-major 4x4: rotation part
      const r20 = m[2], r21 = m[6], r22 = m[10], r10 = m[1], r00 = m[0];
      return { yaw: Math.atan2(-r20, Math.hypot(r21, r22)) * deg, pitch: Math.atan2(r21, r22) * deg, roll: Math.atan2(r10, r00) * deg };
    }
    const nose = lms[1], le = lms[234], re = lms[454], top = lms[10], chin = lms[152];
    const midX = (le.x + re.x) / 2, fh = Math.hypot(top.x - chin.x, top.y - chin.y) || fw;
    return { yaw: ((nose.x - midX) / fw) * 110, pitch: ((nose.y - (top.y + chin.y) / 2) / fh) * 110, roll: Math.atan2(re.y - le.y, re.x - le.x) * deg };
  }

  // Tells normal head movement apart from movement that may come with a stutter.
  // Not flagged: nodding (yes), shaking (no), turning or gesturing — fluent speakers do all of these.
  // Candidates (the engine still checks them against your speech): small up-and-down bobs, and sudden jerks
  // much faster than your own usual movement.
  headMotion(t, pose) {
    const P = this.pose ? { yaw: this.pose.yaw + (pose.yaw - this.pose.yaw) * 0.5, pitch: this.pose.pitch + (pose.pitch - this.pose.pitch) * 0.5 } : pose;
    const prev = this.poseHist[this.poseHist.length - 1];
    this.pose = P;
    let speed = 0;
    if (prev) {
      const dt = Math.max(1, t - prev[0]) / 1000;
      speed = Math.hypot(P.yaw - prev[1], P.pitch - prev[2]) / dt;
      this.speeds.push(speed); if (this.speeds.length > 5) this.speeds.shift();
      if (!(this.frameN++ % 3)) { this.speedHist.push(speed); if (this.speedHist.length > 300) this.speedHist.shift(); }
    }
    this.poseHist.push([t, P.yaw, P.pitch]);
    while (this.poseHist.length && t - this.poseHist[0][0] > 1500) this.poseHist.shift();
    const hist = this.poseHist;
    if (hist.length < 8 || !this.baseline) return { state: 'still', speed };

    const range = (k) => { let lo = Infinity, hi = -Infinity; for (const p of hist) { lo = Math.min(lo, p[k]); hi = Math.max(hi, p[k]); } return hi - lo; };
    // direction reversals that swing at least `min` degrees (ignores tracking jitter)
    const reversals = (k, min) => {
      let n = 0, dir = 0, ext = hist[0][k];
      for (const p of hist) {
        const d = p[k] - ext;
        if (dir !== 1 && d > min) { if (dir === -1) n++; dir = 1; ext = p[k]; }
        else if (dir !== -1 && d < -min) { if (dir === 1) n++; dir = -1; ext = p[k]; }
        else if ((dir > 0 && p[k] > ext) || (dir < 0 && p[k] < ext)) ext = p[k];
      }
      return n;
    };
    const yR = range(1), pR = range(2);
    const yRev = reversals(1, 2.5), pRev = reversals(2, 1.2);
    const usual = this.usualSpeed();
    const thr = Math.max(150, usual * 3);
    const abrupt = this.speeds.length === 5 && this.speeds[0] < thr * 0.35;

    let state = 'still';
    if (speed > thr && abrupt) state = 'sudden';
    else if (yRev >= 2 && yR >= 6 && yR > pR * 1.5) state = 'shake';
    else if (pRev >= 2 && pR >= 5 && pR > yR * 1.2) state = 'nod';
    else if (Math.max(yR, pR) >= 6) state = 'turn';
    else if (pR >= 1.5 && pR < 5 && pRev >= 1 && pR > yR * 1.1) state = 'small';
    this.headState = state;

    const emit = (detail) => this.dispatchEvent(new CustomEvent('event', { detail }));
    if (state === 'sudden' && t - this.lastJerk > 1500) {
      this.lastJerk = t; this.jerks++;
      emit({ type: 'jerk', kind: 'sudden', speed, usual });
    }
    if (state === 'small') {
      this.smallSince ||= t;
      if (t - this.smallSince > 400 && t - this.lastJerk > 1500) { this.lastJerk = t; this.jerks++; emit({ type: 'jerk', kind: 'small', range: pR }); }
    } else this.smallSince = 0;
    if ((state === 'nod' || state === 'shake' || state === 'turn') && t - (this.lastNatural[state] || -1e9) > 2000) {
      this.lastNatural[state] = t;
      emit({ type: 'headnatural', kind: state });
    }
    return { state, speed };
  }

  measureLight() {
    const v = this.video;
    try {
      this.lc ||= Object.assign(document.createElement('canvas'), { width: 32, height: 24 });
      const g = this.lc.getContext('2d', { willReadFrequently: true });
      g.drawImage(v, 0, 0, 32, 24);
      const d = g.getImageData(0, 0, 32, 24).data;
      let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      return sum / (d.length / 4);
    } catch { return null; }
  }

  tensionTrend() {
    const h = this.tensionHist;
    if (h.length < 10) return 0;
    const recent = h.filter(([t]) => h[h.length - 1][0] - t < 600);
    const older = h.filter(([t]) => h[h.length - 1][0] - t >= 1200 && h[h.length - 1][0] - t < 2600);
    const avg = (a) => a.reduce((s, x) => s + x[1], 0) / Math.max(1, a.length);
    return avg(recent) - avg(older);
  }

  emitFrame() { this.dispatchEvent(new CustomEvent('frame', { detail: this.metrics })); }

  draw(lms) {
    const c = this.canvas; if (!c) return;
    const v = this.video;
    if (c.width !== v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; }
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    if (!lms) return;
    // each feature is coloured by its own tension, so you can see where it sits (green relaxed, amber some, red a lot)
    const R = this.metrics.regions || {};
    const colOf = (v) => (v > 0.55 ? '#e0603a' : v > 0.3 ? '#e2a93b' : '#7fd1b0');
    g.lineWidth = Math.max(1.5, c.width / 420);
    g.globalAlpha = 0.85;
    const path = (idx, col, close) => {
      g.strokeStyle = col; g.beginPath();
      idx.forEach((i, n) => { const p = lms[i]; const x = p.x * c.width, y = p.y * c.height; n ? g.lineTo(x, y) : g.moveTo(x, y); });
      if (close) g.closePath();
      g.stroke();
    };
    g.setLineDash([4, 6]); path(OVAL, colOf(Math.max(this.metrics.tension || 0, R.jaw || 0))); g.setLineDash([]);
    path(LIPS, colOf(R.lips || 0)); path(L_EYE, colOf(R.eyes || 0)); path(R_EYE, colOf(R.eyes || 0)); path(L_BROW, colOf(R.brows || 0)); path(R_BROW, colOf(R.brows || 0));
    g.globalAlpha = 1;
  }
}
