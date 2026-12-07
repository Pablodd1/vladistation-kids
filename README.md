# Kids Unlock Game 🎮🔓
Laptop web app (display on TV): kid picks a YouTube video → answers **3 questions** (spoken ES/EN/RU + camera exercises + ASL signs) → video unlocks → **5 minutes** watch time → auto-pause → new question set.

## Run locally
```bash
cd app
python3 -m http.server 8080
# open http://localhost:8080 (camera/mic need HTTPS or localhost)
```

## Deploy (Vercel)
```bash
cd app
npx vercel --prod
```

## Locked specs (from Jasmel)
- 3 questions per round, ALL must be correct to unlock
- 5:00 watch timer, hard pause
- Languages: Spanish, English, Russian (+ ASL via camera)
- Topics: planets, numbers, body parts, words, animals, colors, shapes
- Platform: laptop (any computer) → TV via fullscreen

## Add questions — edit questions/bank.json

**Spoken** (mic listens, matches `accept`):
```json
{ "id": "x1", "tier": "3-5", "category": "colors", "type": "spoken",
  "prompt": { "es": "¿...?", "en": "...", "ru": "..." },
  "accept": ["answer1", "answer2"] }
```

**Exercise** (camera counts reps):
```json
{ "id": "x2", "tier": "3-5", "category": "body", "type": "exercise",
  "kind": "jumping_jack", "target": 5,
  "prompt": { "es": "...", "en": "...", "ru": "..." } }
```
`kind`: `jumping_jack` | `arms_up` | `squat` | `touch_nose`

**Sign language**:
```json
{ "id": "x3", "tier": "6-8", "category": "words", "type": "sign",
  "letter": "A", "prompt": { "es": "...", "en": "...", "ru": "..." } }
```
Letters: A, B, D, L, S, U, V, W

## Jasmel's fill-in template (one line per question)
```
ID | TYPE | TIER(3-5/6-8/9-12) | CATEGORY | SPANISH | ENGLISH | RUSSIAN | ANSWERS(comma-sep) | REPS or LETTER
q1 | spoken | 3-5 | colors | ¿De qué color es la rosa? | What color is a rose? | Какого цвета роза? | roja,red,красная | -
q2 | exercise | 3-5 | body | ¡Haz 5 saltos! | Do 5 jumps! | Сделай 5 прыжков! | - | jumping_jack,5
q3 | sign | 6-8 | words | Haz la seña A | Make sign A | Покажи букву A | - | A
```

## Honest limits
- ASL = static fingerspelling letters, NOT full sign sentences
- v1 = honest gate (answers live in browser; a dev-savvy kid could bypass). Backend lock = v2
- Camera games need decent lighting + full body in frame
- Use Chrome/Edge (best ES/EN/RU speech recognition)

## Configure
- `REWARD_MINUTES`, `QUESTIONS_PER_ROUND` — top of js/app.js
- Age picker + language picker + fullscreen button — on the pick screen
