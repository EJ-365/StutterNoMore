// Speech recognition (browser's built-in service) and text-to-speech helpers.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const hasRecognition = !!SR;
export const hasTTS = 'speechSynthesis' in window;

export const FILLERS = new Set(['um', 'uh', 'er', 'erm', 'ah', 'eh', 'hmm', 'mm', 'like', 'eto', 'este', 'euh', 'äh', 'ähm', 'ano', 'pues', 'bueno']);

export class Recognizer extends EventTarget {
  constructor(lang = 'en-US') { super(); this.lang = lang; this.active = false; this.finalText = ''; }
  start() {
    if (!SR) return false;
    this.active = true;
    this._boot();
    return true;
  }
  _boot() {
    const r = new SR();
    r.lang = this.lang; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = (e) => {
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
    r.onerror = (e) => { this.dispatchEvent(new CustomEvent('error', { detail: e.error })); if (e.error === 'not-allowed' || e.error === 'service-not-allowed') this.active = false; };
    r.onend = () => { if (this.active) setTimeout(() => { if (this.active) this._boot(); }, 150); };
    try { r.start(); } catch {}
    this.r = r;
  }
  stop() { this.active = false; try { this.r?.stop(); } catch {} }
}

// Find repeated words ("I I want") and filler starters in recognised text.
export function analyseTranscript(text) {
  const words = String(text).toLowerCase().replace(/[^\p{L}\p{N}'\s-]/gu, ' ').split(/\s+/).filter(Boolean);
  const reps = [];
  const fillers = [];
  for (let i = 0; i < words.length; i++) {
    if (FILLERS.has(words[i]) && words[i] !== 'like') fillers.push(i);
    if (i > 0 && words[i] === words[i - 1] && !/^(that|had|very|no|bye|so)$/.test(words[i])) reps.push(i);
    const frag = words[i].match(/^(\p{L}{1,3})-/u);
    if (frag) reps.push(i);
  }
  return { words, reps, fillers };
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
