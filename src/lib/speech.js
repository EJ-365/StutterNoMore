// Speech recognition (browser's built-in service) and text-to-speech helpers.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const hasRecognition = !!SR;
export const hasTTS = 'speechSynthesis' in window;

export const FILLERS = new Set(['um', 'uh', 'er', 'erm', 'ah', 'eh', 'hmm', 'mm', 'like', 'eto', 'este', 'euh', 'äh', 'ähm', 'ano', 'pues', 'bueno']);

export class Recognizer extends EventTarget {
  constructor(lang = 'en-US') { super(); this.lang = lang; this.active = false; this.finalText = ''; this.fails = 0; }
  _state(st) { if (st !== this.state) { this.state = st; this.dispatchEvent(new CustomEvent('state', { detail: st })); } }
  start() {
    if (!SR) return false;
    this.active = true;
    this._boot();
    return true;
  }
  _boot() {
    const r = new SR();
    r.lang = this.lang; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onstart = () => this._state('listening');
    r.onresult = (e) => {
      this.fails = 0;
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          const text = res[0].transcript.trim();
          if (text) { this.finalText += (this.finalText ? ' ' : '') + text; this.lastConfidence = res[0].confidence; this.dispatchEvent(new CustomEvent('final', { detail: text })); }
        } else interim += res[0].transcript;
      }
      this.dispatchEvent(new CustomEvent('interim', { detail: interim.trim() }));
    };
    r.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') this.fails++;
      this.dispatchEvent(new CustomEvent('error', { detail: e.error }));
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'language-not-supported') { this.active = false; this._state('off'); }
    };
    // Browsers end recognition after a silence or a few minutes; restart it, backing off if it keeps failing (e.g. offline).
    r.onend = () => {
      if (!this.active) { this._state('off'); return; }
      this._state('restarting');
      const wait = Math.min(10000, 150 * 2 ** Math.min(this.fails, 6));
      setTimeout(() => { if (this.active) this._boot(); }, wait);
    };
    try { r.start(); } catch {}
    this.r = r;
  }
  stop() { this.active = false; this._state('off'); try { this.r?.stop(); } catch {} }
}

// Find repeated words ("I I want"), repeated phrases ("I want I want"), part-words ("b- ball", "wh what")
// and filler starters in recognised text. Caption engines often tidy stutters away, so this finds only some of them.
const NOT_REP = /^(that|had|very|no|bye|so|really|ha|bla|tsk|knock|now|well|yeah|yes|go|bang|boom|ho|la|choo|tick|tock)$/;
const SHORT_WORDS = new Set(['a', 'i', 'o', 'y', 'e', 'to', 'at', 'in', 'on', 'is', 'it', 'we', 'he', 'me', 'my', 'be', 'do', 'go', 'so', 'no', 'us', 'an', 'as', 'of', 'or', 'up', 'by', 'if', 'am', 'oh', 'ok', 'hi', 'de', 'la', 'el', 'en', 'un', 'le', 'se', 'ni', 'sa', 'ay', 'ka', 'na', 'ng']);
export function analyseTranscript(text) {
  const words = String(text).toLowerCase().replace(/[^\p{L}\p{N}'\s-]/gu, ' ').split(/\s+/).filter(Boolean);
  const reps = new Set();
  const fillers = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (FILLERS.has(w) && w !== 'like') fillers.push(i);
    if (i > 0 && w === words[i - 1] && !NOT_REP.test(w)) reps.add(i);
    if (/^(\p{L}{1,3})-/u.test(w)) reps.add(i);
    // a short fragment followed by the full word it starts ("b ball", "wh what")
    const nx = words[i + 1];
    if (nx && w.length <= 2 && !SHORT_WORDS.has(w) && nx.length > w.length && nx.startsWith(w)) reps.add(i);
    // a two- or three-word phrase said twice in a row
    for (const n of [2, 3]) {
      if (i >= 2 * n - 1) {
        const a = words.slice(i - 2 * n + 1, i - n + 1).join(' '), b = words.slice(i - n + 1, i + 1).join(' ');
        if (a === b) { for (let k = i - n + 1; k <= i; k++) reps.add(k); }
      }
    }
  }
  return { words, reps: [...reps].sort((x, y) => x - y), fillers };
}

let voicesCache = [];
export function voices() {
  if (!hasTTS) return [];
  const v = speechSynthesis.getVoices();
  if (v.length) voicesCache = v;
  return voicesCache;
}
if (hasTTS) speechSynthesis.onvoiceschanged = () => voices();

export function pickVoice(lang, name) {
  const all = voices();
  return all.find((v) => v.name === name) || all.find((v) => v.lang === lang) || all.find((v) => v.lang?.startsWith(lang.split('-')[0])) || null;
}

export const ttsDefaults = { lang: 'en-US', voice: '', rate: 0.9 };
export function speak(text, { lang = ttsDefaults.lang, rate = ttsDefaults.rate, pitch = 1, voice = ttsDefaults.voice, onboundary, onend, onstart } = {}) {
  if (!hasTTS) { onend?.(); return null; }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = rate; u.pitch = pitch;
  const v = pickVoice(lang, voice);
  if (v) u.voice = v;
  if (onboundary) u.onboundary = onboundary;
  u.onend = () => onend?.();
  u.onerror = () => onend?.();
  if (onstart) u.onstart = onstart;
  speechSynthesis.speak(u);
  return u;
}
export function stopSpeaking() { if (hasTTS) speechSynthesis.cancel(); }
