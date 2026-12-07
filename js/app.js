/* Kids Unlock Game — main engine
   Flow: pick video -> quiz round (spoken / exercise / sign) -> unlock -> play -> timer -> new round */
"use strict";

const LANGS = ["es", "en", "ru"];            // trilingual (Jasmel locked: ES/EN/RU) + ASL via camera
let lang = "es";                              // active voice/UI language (rotates per question)

const T = {
  es: { pickTitle:"🎬 Elige tu video", pickSub:"Pega el link de YouTube", play:"▶️ ¡Jugar!",
        camNote:"Necesitas cámara y micrófono 🎥🎤", round:"Ronda", score:"Puntos",
        good:"¡Muy bien! 🎉", bad:"Inténtalo de nuevo 💪", reward:"🎉 ¡Lo lograste!",
        stop:"⏹ Terminar", listen:"🎤 Escuchando… di tu respuesta",
        exercise:"¡Hazlo con tu cuerpo! 🏃", sign:"Haz la seña con tu mano ✋", time:"⏰",
        micErr:"No te escuché — habla fuerte, cerca del micrófono 📣",
        age:"Edad", age3:"3-5", age6:"6-8", age9:"9-12", fs:"⛶ Pantalla completa" },
  en: { pickTitle:"🎬 Pick your video", pickSub:"Paste the YouTube link", play:"▶️ Play!",
        camNote:"Camera and microphone needed 🎥🎤", round:"Round", score:"Points",
        good:"Great job! 🎉", bad:"Try again 💪", reward:"🎉 You did it!",
        stop:"⏹ Finish", listen:"🎤 Listening… say your answer",
        exercise:"Do it with your body! 🏃", sign:"Make the sign with your hand ✋", time:"⏰",
        micErr:"I didn't hear you — speak up, close to the mic 📣",
        age:"Age", age3:"3-5", age6:"6-8", age9:"9-12", fs:"⛶ Fullscreen" },
  ru: { pickTitle:"🎬 Выбери видео", pickSub:"Вставь ссылку YouTube", play:"▶️ Играть!",
        camNote:"Нужны камера и микрофон 🎥🎤", round:"Раунд", score:"Очки",
        good:"Молодец! 🎉", bad:"Попробуй ещё 💪", reward:"🎉 Получилось!",
        stop:"⏹ Закончить", listen:"🎤 Слушаю… скажи ответ",
        exercise:"Сделай телом! 🏃", sign:"Покажи знак рукой ✋", time:"⏰",
        micErr:"Не услышал — говори громче, ближе к микрофону 📣",
        age:"Возраст", age3:"3-5", age6:"6-8", age9:"9-12", fs:"⛶ Во весь экран" }
};
const t = k => T[lang][k];

/* ---------- state ---------- */
const state = {
  videoId: null, tier: "3-5", round: 0, qIndex: 0, score: 0,  // she's 5 → default tier 3-5
  used: new Set(), questions: [], rewardMinutes: 5, timer: null
};
const REWARD_MINUTES = 5;    // locked: 5 min watch time per win (Jasmel)
const QUESTIONS_PER_ROUND = 3; // locked: 3 questions, all must be correct

/* ---------- i18n + voice ---------- */
const synth = window.speechSynthesis;
const MALE_HINTS = /pablo|jorge|carlos|diego|enrique|raul|david|mark|alex|male|dmitri|yuri|daniel|fred|george|thomas|victor|aaron|guy/i;
let voiceCache = {};
if (synth) synth.onvoiceschanged = () => { voiceCache = {}; };

function pickVoice(l) {
  if (!synth) return null;
  if (voiceCache[l]) return voiceCache[l];
  const all = synth.getVoices() || [];
  const want = (l || "es").toLowerCase();
  const local = all.filter(v => (v.lang || "").toLowerCase().startsWith(want));
  const v = local.find(v => MALE_HINTS.test(v.name)) || local.find(v => v.localService) || local[0] || all[0] || null;
  voiceCache[l] = v;
  return v;
}

function say(text, l = lang) {
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = { es: "es-ES", en: "en-US", ru: "ru-RU" }[l];
  const v = pickVoice(l);
  if (v) u.voice = v;
  u.rate = 0.88; u.volume = 1; // kid-friendly pace, full volume
  synth.speak(u);
}

function speakAndWait(text, l = lang, capMs = 9000) {
  return new Promise(res => {
    if (!synth) return res();
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = { es: "es-ES", en: "en-US", ru: "ru-RU" }[l];
    const v = pickVoice(l);
    if (v) u.voice = v;
    u.rate = 0.88; u.volume = 1;
    const to = setTimeout(res, capMs);
    u.onend = () => { clearTimeout(to); res(); };
    u.onerror = () => { clearTimeout(to); res(); };
    synth.speak(u);
  });
}

/* short confirmation beep per exercise rep */
let actx = null;
function beep(freq = 880, dur = 0.14) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.3, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(); o.stop(actx.currentTime + dur);
  } catch (e) {}
}
const COUNT_WORDS = {
  es: ["¡Uno!","¡Dos!","¡Tres!","¡Cuatro!","¡Cinco!","¡Seis!","¡Siete!","¡Ocho!","¡Nueve!","¡Diez!","¡Once!","¡Doce!"],
  en: ["One!","Two!","Three!","Four!","Five!","Six!","Seven!","Eight!","Nine!","Ten!","Eleven!","Twelve!"],
  ru: ["Раз!","Два!","Три!","Четыре!","Пять!","Шесть!","Семь!","Восемь!","Девять!","Десять!","Одиннадцать!","Двенадцать!"]
};
function repFeedback(n, target) {
  beep();
  const words = COUNT_WORDS[lang] || COUNT_WORDS.es;
  say(words[n - 1] || String(n), lang);
  const hint = document.getElementById("q-hint");
  if (hint && target) hint.textContent = `${t("exercise")} ${n}/${target}`;
}

function setUILang(l) {
  lang = l;
  document.documentElement.lang = l;
  document.getElementById("t-pick-title").textContent = t("pickTitle");
  document.getElementById("t-pick-sub").textContent = t("pickSub");
  document.getElementById("btn-start").textContent = t("play");
  document.getElementById("t-pick-note").textContent = t("camNote");
  document.getElementById("t-reward").textContent = t("reward");
  document.getElementById("btn-stop").textContent = t("stop");
  document.getElementById("age-label").textContent = t("age");
  document.getElementById("btn-fs").textContent = t("fs");
}

const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
function listen(timeoutMs = 9000) {
  return new Promise(res => {
    if (!SpeechRec) return res({ text: null, error: "unsupported" });
    const r = new SpeechRec();
    r.lang = { es: "es-ES", en: "en-US", ru: "ru-RU" }[lang];
    r.interimResults = false; r.maxAlternatives = 1;
    let done = false;
    const to = setTimeout(() => { if (!done) { done = true; try { r.stop(); } catch(e){} res({ text: null, error: "timeout" }); } }, timeoutMs);
    r.onresult = e => { if (done) return; done = true; clearTimeout(to); res({ text: e.results[0][0].transcript.toLowerCase(), error: null }); };
    r.onerror = ev => { if (done) return; done = true; clearTimeout(to); res({ text: null, error: ev.error || "error" }); };
    try { r.start(); } catch(e) { if (!done) { done = true; clearTimeout(to); res({ text: null, error: "start" }); } }
  });
}

/* ---------- screens ---------- */
const show = id => {
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
};

/* ---------- data ---------- */
async function loadBank() {
  const bank = await (await fetch("questions/bank.json")).json();
  state.tiers = bank.tiers;
  state.languages = bank.languages || LANGS;
}

/* ---------- channel picker: scrolling feed of tap-able thumbnails ---------- */
async function loadChannels() {
  const grid = document.getElementById("channel-grid");
  try {
    const cfg = await (await fetch("channels.json")).json();
    for (const ch of cfg.channels || []) {
      const r = await fetch(`/api/channel?id=${ch.channelId}`);
      if (!r.ok) continue;
      const { videos } = await r.json();
      videos.forEach(v => grid.appendChild(makeCard(v)));
    }
  } catch (e) { /* keep manual paste + search as fallback */ }
}

function makeCard(v) {
  const card = document.createElement("div");
  card.className = "thumb-card";
  card.innerHTML = `<img src="${v.thumb}" alt="" loading="lazy"><p>${v.title}</p>`;
  card.addEventListener("click", () => selectVideo(v.id, card));
  return card;
}

async function searchVideos() {
  const q = document.getElementById("search-q").value.trim();
  if (q.length < 2) return;
  const grid = document.getElementById("channel-grid");
  grid.innerHTML = "<p class='note'>🔍…</p>";
  try {
    const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    const { videos = [] } = await r.json();
    grid.innerHTML = "";
    videos.forEach(v => grid.appendChild(makeCard(v)));
    if (!videos.length) grid.innerHTML = "<p class='note'>Sin resultados 😕</p>";
  } catch (e) { grid.innerHTML = "<p class='note'>Error de búsqueda 😕</p>"; }
}

function selectVideo(id, card) {
  state.videoId = id;
  document.querySelectorAll(".thumb-card").forEach(c => c.classList.remove("selected"));
  if (card) card.classList.add("selected");
  document.getElementById("video-url").value = `https://youtu.be/${id}`;
  const pv = document.getElementById("video-preview");
  pv.classList.remove("hidden");
  document.getElementById("thumb").src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  document.getElementById("video-title").textContent = id;
  document.getElementById("btn-start").disabled = false;
}

function pickQuestions() {
  const pool = state.tiers[state.tier].filter(q => !state.used.has(q.id));
  const chosen = pool.sort(() => Math.random() - .5).slice(0, QUESTIONS_PER_ROUND);
  chosen.forEach(q => state.used.add(q.id));
  state.questions = chosen;
  state.qIndex = 0; state.score = 0;
}

/* ---------- question runner ---------- */
const SMOKE = typeof location !== "undefined" && location.search.includes("smoke=1"); // headless CI: auto-pass questions
let activeTracker = null;

async function askQuestion() {
  const q = state.questions[state.qIndex];
  lang = q.lang || state.languages[Math.floor(Math.random() * state.languages.length)];
  activeTracker = null;

  document.getElementById("q-prompt").textContent = q.prompt[lang];
  const hint = document.getElementById("q-hint");
  const heardEl = document.getElementById("q-heard");
  if (heardEl) heardEl.textContent = "";
  const visual = document.getElementById("q-visual");
  visual.classList.add("hidden");
  lastRepCount = 0;

  if (q.type === "spoken") {
    hint.textContent = t("listen");
    hint.classList.add("listening");
    if (SMOKE) say(q.prompt[lang], lang); else await speakAndWait(q.prompt[lang], lang);
    const heardEl = document.getElementById("q-heard");
    const { text: heard, error } = SMOKE ? { text: q.accept[0], error: null } : await listen();
    hint.classList.remove("listening");
    if (heardEl) heardEl.textContent = heard ? `🎤 "${heard}"` : (error ? `🎤 ${t("micErr")} (${error})` : "");
    const ok = heard && q.accept.some(a => heard.includes(a.toLowerCase()));
    return grade(ok, heard);
  }
  if (q.type === "exercise") {
    hint.textContent = `${t("exercise")} × ${q.target}`;
    activeTracker = makeExercise(q.kind, q.target);
    if (SMOKE) setTimeout(() => { if (activeTracker) { activeTracker = null; grade(true); } }, 2500);
    say(q.prompt[lang], lang);
    return; // graded in camera loop
  }
  if (q.type === "sign") {
    hint.textContent = `${t("sign")}: ${q.letter}`;
    activeTracker = makeSignTracker(q.letter);
    if (SMOKE) setTimeout(() => { if (activeTracker) { activeTracker = null; grade(true); } }, 2500);
    say(q.prompt[lang], lang);
    return; // graded in camera loop
  }
}

async function grade(ok, heard = "") {
  const fb = document.getElementById("feedback");
  fb.className = ok ? "good" : "bad";
  fb.textContent = ok ? t("good") : t("bad");
  fb.classList.remove("hidden");
  say(ok ? t("good") : t("bad"), lang);
  if (ok) state.score++;
  await new Promise(r => setTimeout(r, 1600));
  fb.classList.add("hidden");
  if (ok) nextQuestion();
  else askQuestion(); // retry same question
}

function nextQuestion() {
  document.getElementById("hud-round").textContent = `${t("round")} ${state.round}`;
  document.getElementById("hud-score").textContent = `${t("score")}: ${state.score}/${QUESTIONS_PER_ROUND}`;
  document.getElementById("hud-progress").textContent = `${state.qIndex + 1}/${QUESTIONS_PER_ROUND}`;
  if (++state.qIndex >= QUESTIONS_PER_ROUND) return unlock();
  askQuestion();
}

/* ---------- camera loop (pose + hands) ---------- */
let camStream = null, lastVideoTime = -1, lastRepCount = 0;

async function startCamera() {
  // replay guard: camera + models already live — never double-request the device
  if (camStream && camStream.active && poseReady && handsReady) return;
  const cam = document.getElementById("cam");
  const statusEl = document.getElementById("load-status");
  const status = (msg) => { if (statusEl) { statusEl.textContent = msg; statusEl.classList.remove("hidden"); } };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("insecure-context");
  }
  status("⏳ 1/3 Cámara…");
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: true });
  } catch (e) {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
  }
  cam.srcObject = camStream;
  await cam.play();
  status("⏳ 2/3 Cargando modelo de cuerpo (primera vez ~10s)…");
  if (window.MP_PROMISE) await window.MP_PROMISE;
  await initPose(cam);
  status("⏳ 3/3 Cargando modelos de manos…");
  await initHands();
  if (statusEl) statusEl.classList.add("hidden");
  requestAnimationFrame(camLoop);
}

const PERM_HELP = {
  es: "Cámara/micrófono bloqueados.\n\n1. Toca el candado 🔒 junto a la dirección arriba\n2. Permisos → Cámara y Micrófono → Permitir\n3. Recarga la página\n\nSi sigue fallando: Chrome ⋮ → Configuración → Config. de sitios → Cámara → activar \"Preguntar primero\"",
  en: "Camera/mic blocked.\n\n1. Tap the lock 🔒 next to the address bar\n2. Permissions → Camera & Microphone → Allow\n3. Reload\n\nStill failing: Chrome ⋮ → Settings → Site settings → Camera → turn ON \"Ask first\"",
  ru: "Камера/микрофон заблокированы.\n\n1. Нажми на замок 🔒 рядом с адресом\n2. Разрешения → Камера и микрофон → Разрешить\n3. Перезагрузи страницу"
};

const WEBVIEW_HELP = {
  es: "⚠️ Este navegador NO permite cámara.\n\nEs el navegador interno de la app de chat.\n\nHaz esto:\n1. Mantén presionado el link\n2. \"Abrir en Chrome\"\n(o copia el link y pégalo en Chrome)\n3. En Chrome: Aceptar cámara y micrófono",
  en: "⚠️ This browser does NOT allow camera.\n\nIt's the chat app's built-in browser.\n\nDo this:\n1. Long-press the link\n2. \"Open in Chrome\"\n(or copy the link, paste in Chrome)\n3. In Chrome: Allow camera & microphone",
  ru: "⚠️ Этот браузер НЕ даёт доступ к камере.\n\nЭто встроенный браузер чата.\n\n1. Зажми ссылку\n2. «Открыть в Chrome»\n3. В Chrome разреши камеру и микрофон"
};

const CAMERA_BUSY = {
  es: "La cámara está ocupada por otra app.\nCierra la app que usa la cámara y recarga. 📷",
  en: "Camera is busy in another app.\nClose the app using the camera and reload. 📷",
  ru: "Камера занята другим приложением.\nЗакрой его и перезагрузи страницу. 📷"
};

function cameraErrorHelp(e) {
  const L = lang;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return WEBVIEW_HELP[L] || WEBVIEW_HELP.es;
  if (e && (e.name === "NotReadableError" || e.name === "AbortError")) return CAMERA_BUSY[L] || CAMERA_BUSY.es;
  return PERM_HELP[L] || PERM_HELP.es;
}

function drawOverlay(lms) {
  const c = document.getElementById("overlay"), ctx = c.getContext("2d");
  c.width = c.clientWidth; c.height = c.clientHeight;
  ctx.clearRect(0, 0, c.width, c.height);
  if (!lms) return;
  ctx.fillStyle = "#00e5ff";
  lms.forEach(p => ctx.fillRect(p.x * c.width - 3, p.y * c.height - 3, 6, 6));
}

function camLoop() {
  const cam = document.getElementById("cam");
  if (cam.currentTime !== lastVideoTime) {
    lastVideoTime = cam.currentTime;
    let plm = null;
    if (poseLandmarker) { const r = poseLandmarker.detectForVideo(cam, performance.now()); plm = r.landmarks?.[0]; }
    let hlm = null;
    if (handLandmarker) { const r = handLandmarker.detectForVideo(cam, performance.now()); hlm = r.landmarks?.[0]; }
    drawOverlay(plm);
    if (activeTracker && typeof activeTracker.reps === "number" && activeTracker.reps > lastRepCount) {
      lastRepCount = activeTracker.reps;
      repFeedback(lastRepCount, activeTracker.target); // beep + spoken count so she feels each rep
    }
    if (activeTracker && activeTracker.tick(plm || hlm)) {
      const done = activeTracker; activeTracker = null;
      grade(true);
    }
  }
  requestAnimationFrame(camLoop);
}

/* ---------- reward ---------- */
async function unlock() {
  show("screen-reward");
  document.getElementById("t-reward").textContent = t("reward");
  say(t("reward"), lang);
  document.getElementById("timer").textContent = "⏳…";
  try {
    await Promise.race([
      createPlayer(state.videoId, endReward),
      new Promise((_, rej) => setTimeout(() => rej(new Error("yt-timeout")), 20000))
    ]);
  } catch (e) {
    document.getElementById("player-wrap").innerHTML = "<p class='note'>⚠️ El video no cargó — recarga la página 🔄</p>";
  }
  let secs = REWARD_MINUTES * 60;
  const el = document.getElementById("timer");
  state.timer = setInterval(() => {
    secs--;
    el.textContent = `${t("time")} ${Math.floor(secs/60)}:${String(secs%60).padStart(2,"0")}`;
    if (secs <= 0) endReward();
  }, 1000);
}

function endReward() {
  clearInterval(state.timer);
  hardPause();
  state.round++;
  say(t("round") + " " + state.round, lang);
  // back to FIRST STEP: pick same or another video (his confirmed loop)
  show("screen-pick");
}

/* ---------- boot ---------- */
  window.addEventListener("DOMContentLoaded", async () => {
  setUILang("es");
  await loadBank();
  loadChannels();
  document.getElementById("btn-search").addEventListener("click", searchVideos);
  document.getElementById("search-q").addEventListener("keydown", e => { if (e.key === "Enter") searchVideos(); });

  const urlIn = document.getElementById("video-url");
  urlIn.addEventListener("input", () => {
    const id = extractVideoId(urlIn.value);
    state.videoId = id;
    document.getElementById("video-preview").classList.toggle("hidden", !id);
    if (id) {
      document.getElementById("thumb").src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      document.getElementById("video-title").textContent = id;
    }
    document.getElementById("btn-start").disabled = !id;
  });

  document.getElementById("btn-start").addEventListener("click", async () => {
    if (synth) synth.getVoices(); // pre-warm male voice list (click gesture unlocks audio too)
    beep(1, 0.01); // unlock AudioContext silently
    try { await startCamera(); }
    catch(e) { alert(cameraErrorHelp(e)); return; }
    show("screen-quiz");
    if (state.round === 0) state.round = 1;
    pickQuestions();
    state.qIndex = -1;
    nextQuestion();
  });

  document.getElementById("btn-stop").addEventListener("click", endReward);

  // age tier selector + fullscreen (TV mode)
  document.getElementById("age-select").addEventListener("change", e => {
    state.tier = e.target.value;
  });
  document.getElementById("btn-fs").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  });
  document.getElementById("lang-select").addEventListener("change", e => setUILang(e.target.value));
});
