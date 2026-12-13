const KEY = 'stutternomore.v1';

const defaults = () => ({
  profile: { name: '', age: 'adult', lang: 'en-US', onboarded: false, goals: [] },
  settings: {
    theme: 'light', largeText: false, contrast: false, reduceMotion: false,
    ttsRate: 0.9, voice: '', sensitivity: 'normal', cueSound: false,
    useTranscript: true, cues: true, onsetLevel: 'normal',
  },
  ratings: [],      // {date, value 0-9, note}
  sessions: [],     // speech sessions summaries
  checkups: [],     // assessment reports
  fearedWords: [],  // {word, added, confidence[]}
  journal: [],      // {date, mood, text}
  thoughts: [],     // CBT thought records
  ladder: [],       // exposure ladder {id, text, suds, done, after}
  scenarios: [],    // {id, date, before, after}
  writing: [],      // writing check results
  minutes: {},      // date -> minutes practised
  plan: { date: '', done: [] },
  stickers: 0,
});

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const d = defaults();
    const s = JSON.parse(raw);
    return { ...d, ...s, profile: { ...d.profile, ...s.profile }, settings: { ...d.settings, ...s.settings } };
  } catch { return defaults(); }
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  listeners.forEach((fn) => fn(state));
}

export const store = {
  get: () => state,
  update(fn) { fn(state); save(); },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  reset() { state = defaults(); save(); },
  exportJSON() { return JSON.stringify(state, null, 2); },
  importJSON(text) { const s = JSON.parse(text); const d = defaults(); state = { ...d, ...s, profile: { ...d.profile, ...s.profile }, settings: { ...d.settings, ...s.settings } }; save(); },
};

export const today = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

export function logMinutes(min) {
  if (!min || min < 0.05) return;
  store.update((s) => { const k = today(); s.minutes[k] = Math.round(((s.minutes[k] || 0) + min) * 10) / 10; });
}

export function streak() {
  const m = state.minutes;
  let n = 0;
  const d = new Date();
  if (!m[today(d)]) d.setDate(d.getDate() - 1);
  while (m[today(d)] > 0) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

export function markDone(key) {
  store.update((s) => {
    const d = today();
    if (s.plan.date !== d) s.plan = { date: d, done: [] };
    if (!s.plan.done.includes(key)) s.plan.done.push(key);
  });
}
