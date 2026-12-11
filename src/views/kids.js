import { h, toast } from '../lib/dom.js';
import { store, today, uid, markDone, logMinutes } from '../lib/store.js';
import { pageHead, btn, ratingScale, speakBtn } from '../lib/ui.js';
import { VoiceAnalyzer, onsetQuality } from '../lib/audio.js';
import { speak, hasTTS } from '../lib/speech.js';
import { PARENT_TIPS } from '../data/learn.js';

const CARDS = [['🐢', 'turtle'], ['🍎', 'apple'], ['🐶', 'puppy'], ['🚗', 'car'], ['🌙', 'moon'], ['🐟', 'fish'], ['🍌', 'banana'], ['⭐', 'star'], ['🐘', 'elephant'], ['🎈', 'balloon'], ['🦋', 'butterfly'], ['🍪', 'cookie'], ['🚂', 'train'], ['🌈', 'rainbow'], ['🐸', 'frog'], ['🍦', 'ice cream']];

function addSticker(n = 1) { store.update((s) => (s.stickers += n)); }

export function render(root) {
  let stopper = null;
  const stickerEl = h('div', { class: 'stickers' });
  const drawStickers = () => { stickerEl.innerHTML = ''; const n = store.get().stickers; if (!n) stickerEl.append(h('span', { class: 'small muted' }, 'Win stickers by playing!')); for (let i = 0; i < Math.min(n, 60); i++) stickerEl.append(h('span', { class: 's' }, '★')); if (n > 60) stickerEl.append(h('span', { class: 'small' }, '+' + (n - 60))); };

  // Balloon game: smooth, gentle voice blows the balloon up.
  const balloon = h('div', { class: 'balloon' });
  const msg = h('p', { style: { textAlign: 'center', fontSize: '1.2rem', minHeight: '2em' } }, 'Say "aaaah" or "mmmm" smooth and gentle to blow up the balloon!');
  let va = null, stream = null, size = 0.3, poll = null, t0 = 0;
  const stopBalloon = () => { clearInterval(poll); va?.stop(); stream?.getTracks().forEach((t) => t.stop()); va = null; if (t0) logMinutes((performance.now() - t0) / 60000); t0 = 0; playBtn.innerHTML = '<span>Play</span>'; };
  const playBtn = btn('Play', { cls: 'primary big', icon: 'mic', onclick: async () => {
    if (va) return stopBalloon();
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast('Ask a grown-up to allow the microphone.'); }
    va = new VoiceAnalyzer(stream); await va.start(); t0 = performance.now(); size = 0.3; playBtn.innerHTML = '<span>Stop</span>';
    va.addEventListener('onset', (e) => { if (onsetQuality(e.detail.rise) === 'hard') { balloon.animate([{ transform: `scale(${size}) rotate(-6deg)` }, { transform: `scale(${size}) rotate(6deg)` }, { transform: `scale(${size})` }], { duration: 300 }); msg.textContent = 'Oops, too bumpy! Start soft, like a whisper growing.'; } });
    poll = setInterval(() => {
      if (va.voiced && va.level > 0.08 && va.level < 0.85) { size = Math.min(1.25, size + 0.006); msg.textContent = 'Smooth! Keep going…'; }
      else if (!va.voiced) size = Math.max(0.3, size - 0.002);
      balloon.style.transform = `scale(${size})`;
      if (size >= 1.25) { stopBalloon(); balloon.textContent = ''; msg.textContent = 'POP! 🎉 You won a sticker for smooth talking!'; addSticker(); drawStickers(); markDone('kids'); size = 0.3; setTimeout(() => (balloon.style.transform = 'scale(.3)'), 1200); }
    }, 50);
  } });
  stopper = stopBalloon;

  // Picture cards: hear it slowly, then say it like a turtle.
  let ci = Math.floor(Math.random() * CARDS.length);
  const cardEmoji = h('div', { style: { fontSize: '96px', textAlign: 'center', lineHeight: 1.1 } });
  const cardWord = h('div', { style: { fontFamily: 'var(--serif)', fontSize: '2rem', textAlign: 'center' } });
  const drawCard = () => { cardEmoji.textContent = CARDS[ci][0]; cardWord.textContent = CARDS[ci][1]; };

  // Parent rating
  const d = today();
  const r = store.get().ratings.find((x) => x.date === d);

  root.append(pageHead('Kids Zone', 'Smooth talking games',
    'For children aged about 3–9, played together with a grown-up. Short, fun and full of praise. Grown-ups: see the tips on the right.'),
    h('div', { class: 'grid g2' },
      h('div', { class: 'stack' },
        h('div', { class: 'card' }, h('h2', {}, '🎈 Balloon blow-up'), h('div', { class: 'kidstage', style: { height: '240px', display: 'grid', placeItems: 'center' } }, h('div', { style: { position: 'relative' } }, balloon)), msg, h('div', { style: { textAlign: 'center' } }, playBtn)),
        h('div', { class: 'card' }, h('h2', {}, '🐢 Turtle words'), cardEmoji, cardWord,
          h('p', { class: 'small muted', style: { textAlign: 'center' } }, 'Listen, then say it slow like a turtle. Grown-up: give a sticker for smooth turtle talking!'),
          h('div', { class: 'row', style: { justifyContent: 'center' } }, speakBtn('Hear it', () => CARDS[ci][1], { opts: { rate: 0.6, lang: 'en-US' } }),
            btn('Smooth! ★', { cls: 'primary', onclick: () => { addSticker(); drawStickers(); toast('Lovely smooth talking!'); ci = (ci + 1) % CARDS.length; drawCard(); } }),
            btn('Next', { icon: 'arrow', onclick: () => { ci = (ci + 1) % CARDS.length; drawCard(); } })),
          h('p', { class: 'small', style: { textAlign: 'center', marginTop: '10px' } }, h('a', { href: '#/techniques/turtle' }, 'Play Turtle Talk with the speed meter →'))),
        h('div', { class: 'card' }, h('h3', {}, 'My sticker chart'), stickerEl)),
      h('div', { class: 'stack' },
        h('div', { class: 'card' }, h('h3', {}, 'Grown-ups: today\'s rating'), h('p', { class: 'small muted' }, 'Rate your child\'s talking for the whole day: 0 = no stuttering, 1 = extremely mild, 9 = extremely severe. Daily ratings, shown on Progress, are a core part of the Lidcombe Program and help a therapist see trends.'),
          ratingScale(r?.value ?? null, (v) => store.update((s) => { s.ratings = s.ratings.filter((x) => x.date !== d); s.ratings.push({ id: uid(), date: d, value: v, note: 'parent' }); }))),
        h('div', { class: 'card' }, h('h3', {}, 'How to help your child'), h('ul', { class: 'list small' }, PARENT_TIPS.map((t) => h('li', {}, t)))),
        h('div', { class: 'note' }, 'If your child has stuttered for more than 6 months, seems upset or frustrated by it, or there is a family history of stuttering, see a speech-language therapist. Early treatment works best.'))));
  drawStickers(); drawCard();
  return () => stopper?.();
}
