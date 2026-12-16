# StutterNoMore

**Live demo:** https://stutternomore.netlify.app

A free, open-source practice app for people who stutter, and for the parents, partners, teachers and friends who listen to them. It runs entirely in the browser and can be installed as an app (PWA).

Built by **Ejay Gabriel**, Frontend Developer ([github.com/EJ-365](https://github.com/EJ-365)), who stutters.

## What it does

| Area | What you get |
| --- | --- |
| Speech Camera | Mic + optional camera. Live meters for voice, speaking rate, face tension (smile-filtered), eye closing, mouth movement and nerves signs. Every flagged moment (repetition, prolongation, block, hard start, eyes closing, head jerk, unclear/mumbled speech, nerves showing) says why, and you confirm or dismiss it. "I stuttered" button, optional captions, optional local recording, session summary with %SS, longest smooth stretch, unclear stretches and a 0–9 self rating. The live camera and recordings show as a normal, unmirrored video, so left is left. Face tension is scored per area (brows, eyes, nose, lips, jaw) and the outline on the video is coloured by area. Head movement is classified as nodding, shaking, turning/gesturing (never counted), small up-down movement or a sudden jerk; the last two only count when a stuck sound, pause or tension comes with them, and the summary lists what was not counted. Recalibrate face button, caption on/reconnecting/off label, `M` shortcut for "I stuttered", and no %SS rating for samples under 30 syllables. Warns about dark rooms and sitting too far away. |
| Reading Lab | Passages for kids, teens, adults, seniors and work in English, Spanish, French, Portuguese, German and Filipino, or paste your own. Phrase marks, large text, read-along (choral) voice, live word highlighting. |
| Fluency Check-up | Impact questionnaire, behaviour checklist (incl. eye closing, face tension, mumbling, word swapping, writing), reading sample, 1-minute talk, 0–9 rating, recommendations, printable report, comparison with last time. |
| Techniques | 13 guided drills: breathing, clear speech (anti-mumbling, with a mouth movement meter), easy onset (loudness curve against a target slope, Beginner/Standard/Advanced levels, room check and hints when nothing is heard), light contacts, prolonged speech, phrasing, continuous voicing, syllable timing (metronome), pull-outs, cancellations, preparatory sets, voluntary stuttering, Turtle Talk. |
| Hard Words | Feared-word list, 5-step practice per word, confidence tracking. |
| Real-life Practice | Role-plays (café, phone call, interview, introductions, directions, class, store, restaurant, telling someone you stutter) with a voice for the other person and nerves rated before/after. |
| Calm & Confidence | Breathing, 60-second "before I speak" reset, CBT thought records, fear ladder, disclosure phrases, journal as an editable, searchable table (fix the words or the mood of any entry, delete with confirmation, unsaved draft kept). |
| Write Flow | Free writing or dictation, gentle repeated-word and stretched-letter check, read-back, handwriting pad. |
| Kids Zone | Balloon game (smooth voice inflates it), picture words, sticker chart, parent 0–9 daily rating and tips. |
| Everyday Tools | Delayed / pitch-shifted auditory feedback (headphones), pacing metronome, communication cards, phone-call script builder. |
| Progress | %SS, ratings, minutes, speech rate and tension charts, check-up history, courage stats, CSV export. |
| Learn | Facts, myths, a searchable plain-language glossary (Word meanings), the iceberg, listener/parent/teacher tips, support organisations, research references, how detection works. |
| Settings | Theme, large text, high contrast, reduced motion, language, read-aloud voice and speed, detection sensitivity, cues, captions, backup/import/delete. |

Walkthrough: after setup, a 6-step "Where do I start?" tour opens on Today. Replay it from the button on Today.

## What it can't do

- It does not cure stuttering and cannot diagnose. The check-up is a practice report.
- Automatic detection is a set of explainable heuristics. It misses some stutters (especially silent blocks) and flags some fluent speech. The numbers the app saves are the ones you confirm.
- It does not replace a speech-language pathologist.

## Privacy

No accounts, servers, ads or analytics. Audio and video are analysed on-device (Web Audio, MediaPipe Face Landmarker served locally). Data is stored in `localStorage` only. Live captions use the browser's Web Speech API, which in Chrome may send audio to Google; captions can be turned off in Settings.

## Run it

```bash
npm install
npm run dev      # http://localhost:5180
npm run build    # outputs dist/
npm run preview  # http://localhost:4180
```

`dist/` is a static site; host it anywhere (GitHub Pages, Netlify, any static server). HTTPS (or localhost) is required for microphone and camera access.

## Install as an app

Open the app in Chrome or Edge and click the install icon in the address bar, the "Install app" button on the homepage, or menu → "Install StutterNoMore". On iPhone/iPad use Share → "Add to Home Screen". After the first load it works offline.

## Project layout

```
index.html            marketing homepage
app.html              app shell
public/               manifest, service worker, icons, face model, MediaPipe WASM, AAF worklet
src/main.js           hash router and navigation
src/lib/              audio, face, speech, engine (fusion + scoring), coach UI, drills, store
src/views/            one file per screen
src/data/             passages, techniques, scenarios, learn content, prompts
```

## Research

The evidence behind each feature (Lidcombe, Camperdown, Westmead syllable-timed speech, CBT for stuttering anxiety, self-disclosure studies, facial-movement prediction of stuttering, facial cues of stress and the limits of reading emotion from faces, altered auditory feedback, stuttering and writing) is listed in the app under **Learn → Research** and in `src/data/learn.js`.

## License

MIT
