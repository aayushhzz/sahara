import {
  MEDICINE_NAMES,
  PILL_COLORS,
  SAMPLE_PRESCRIPTION_TEXT,
  parseTakenConfirmation,
  parseVitalsInput,
  converseWithSahara,
  speechLine,
  dueStatus,
  mealRuleLabel,
  pillSvgMarkup,
  isDoubleDose,
  computeAdherenceStats,
  buildWhatsAppDigest,
  buildRefillMessage,
} from "./core.js";

const STRINGS = {
  hi: {
    tagline: "VOICE CARE COMPANION",
    familyCodeLabel: "FAMILY WORKSPACE",
    joinFamily: "Kholo",
    newFamily: "+ Naya Parivaar",
    modeParent: "Parent Companion",
    modeCaregiver: "Caregiver Studio",
    voiceReady: "VOICE AI COMPANION · LIVE",
    voiceListening: "SUN RAHI HOON...",
    voiceSpeaking: "SAHARA BOL RAHI HAI...",
    voiceOn: "Awaaz On",
    notifyOn: "Alerts",
    speak: "Bolne ke liye dabaiye",
    listening: "Sun rahi hoon...",
    speaking: "Bol rahi hoon...",
    voicePromptSub: "Aaj ki dawaiyon ke baare mein kuch bhi poochhiye — SAHARA awaaz mein jawab degi.",
    replayVoice: "Dobara sunein",
    stopVoice: "Rokein",
    showHistory: "Baatcheet dekhein",
    hideHistory: "Baatcheet chhupayein",
    typePlaceholder: "Wispr Flow se bolein ya poochhiye...",
    askBtn: "Poochho",
    yes: "Haan, save karo",
    no: "Nahi",
    saved: "दवा सेव हो गई है।",
    discarded: "ठीक है, कुछ सेव नहीं किया गया।",
    remindersTitle: "Aaj ki dawaiyan",
    empty: "Abhi koi dawai schedule nahi hai.",
    status: { upcoming: "Baad mein", due: "Abhi lein", missed: "Chhut gayi", taken: "Le li gayi" },
    taken: "Maine le li",
    speakAnswer: "Bolkar batayein",
    takenHeard: (med) => `शाबाश! ${med} की दवा ले ली गई है।`,
    takenNotHeard: "माफ कीजिए, समझ नहीं आया। कृपया फिर से बोलिए।",
    remindAgain: "10 min baad",
    doubleDoseGuard: (hhmm) => `Suraksha: Aaj ${hhmm} par le li hai — dobara mat lijiye.`,
    doubleDoseSpoken: (med, hhmm) => `रुकिए, आपने ${med} आज ${hhmm} बजे पहले ही ले ली है। कृपया दोबारा मत लीजिए।`,
    lowStock: (n) => `Sirf ${n} goli bachi`,
    pillsLeft: (n) => `${n} goli bachi`,
    orderRefillWa: "Chemist ko WhatsApp",
    checkinTitle: "5-Second Health Check-in",
    feelGood: "Theek hoon",
    feelDizzy: "Chakkar",
    feelTired: "Thakaan",
    feelHeadache: "Sar dard",
    vitalsSpeak: "BP/Sugar bolein",
    vitalsSave: "Save",
    vitalsSaved: "आज का हेल्थ चेक-इन सेव हो गया है।",
    vitalsFail: "कृपया बीपी, शुगर या अपनी तबीयत के बारे में बताइए।",
    banner: (med) => `Dawai ka samay ho gaya: ${med}`,
    dismiss: "Theek hai",
    disclaimer: "SAHARA ek voice medicine companion hai. Dose ya dawai badalne ke liye hamesha doctor se poochhiye.",
    greeting: (name) => `Namaste, ${name}`,
    heroSub: (left, pct) => left === 0
      ? `Aaj ki sabhi dawaiyan ho gayi hain · ${pct}% weekly adherence`
      : `Aaj ${left} dawaiyan baaki hain · ${pct}% weekly adherence`,
    kpiToday: "AAJ KI DAWAI",
    kpiAdherence: "7-DIN ADHERENCE",
    kpiStreak: "STREAK",
    kpiAlerts: "OPEN ALERTS",
    copyParentLink: "Parent Link Copy",
    linkCopied: "Parent Companion link copy ho gaya!",
    sendWaDigest: "WhatsApp Digest",
    printDoctorReport: "Doctor Report PDF",
    alertsTitle: "Escalations & Refills",
    noAlerts: "Koi active alert nahi — sab theek chal raha hai.",
    scheduleManagerTitle: "Medicine Schedule",
    addMedBtn: "+ Add Medicine",
    saveMedBtn: "Save Medicine",
    cancelBtn: "Cancel",
    profileTitle: "Family & Local Chemist",
    saveProfileBtn: "Save Profile",
    profileSaved: "Profile save ho gaya.",
    doctorReportTitle: "Doctor Visit Report",
    reportMedsHeading: "7-Day Medication Adherence",
    reportVitalsHeading: "Recent Vitals & Symptoms",
  },
  en: {
    tagline: "VOICE CARE COMPANION",
    familyCodeLabel: "FAMILY WORKSPACE",
    joinFamily: "Open",
    newFamily: "+ New Family",
    modeParent: "Parent Companion",
    modeCaregiver: "Caregiver Studio",
    voiceReady: "VOICE AI COMPANION · LIVE",
    voiceListening: "LISTENING...",
    voiceSpeaking: "SAHARA IS SPEAKING...",
    voiceOn: "Voice On",
    notifyOn: "Alerts",
    speak: "Tap to Talk",
    listening: "Listening...",
    speaking: "Speaking...",
    voicePromptSub: "Ask anything about today's medicines — SAHARA responds in voice.",
    replayVoice: "Replay Voice",
    stopVoice: "Stop",
    showHistory: "History",
    hideHistory: "Hide History",
    typePlaceholder: "Dictate with Wispr Flow or ask SAHARA...",
    askBtn: "Ask",
    yes: "Yes, Save",
    no: "Cancel",
    saved: "Medicine saved to schedule.",
    discarded: "Okay, nothing was saved.",
    remindersTitle: "Today's Schedule",
    empty: "No medicines scheduled yet.",
    status: { upcoming: "Later", due: "Due now", missed: "Missed", taken: "Taken" },
    taken: "Mark Taken",
    speakAnswer: "Say Taken",
    takenHeard: (med) => `Great job! Marked ${med} as taken.`,
    takenNotHeard: "I didn't catch that. Say 'taken' or tap the button.",
    remindAgain: "Snooze 10m",
    doubleDoseGuard: (hhmm) => `Double-dose guard: Taken today at ${hhmm} — do not take again.`,
    doubleDoseSpoken: (med, hhmm) => `Hold on, you already took ${med} today at ${hhmm}. Do not take another dose.`,
    lowStock: (n) => `Only ${n} pills left`,
    pillsLeft: (n) => `${n} pills left`,
    orderRefillWa: "WhatsApp Chemist",
    checkinTitle: "5-Second Health Check-in",
    feelGood: "Feeling good",
    feelDizzy: "Dizzy",
    feelTired: "Tired",
    feelHeadache: "Headache",
    vitalsSpeak: "Speak BP/Sugar",
    vitalsSave: "Save",
    vitalsSaved: "Health check-in saved.",
    vitalsFail: "Dictate or enter BP (e.g. 130/80), Sugar (e.g. sugar 120), or tap a feeling.",
    banner: (med) => `Time for your medicine: ${med}`,
    dismiss: "Understood",
    disclaimer: "SAHARA is a voice medicine companion. Always consult your doctor before changing any medication or dosage.",
    greeting: (name) => `Hello, ${name}`,
    heroSub: (left, pct) => left === 0
      ? `All medicines completed for today · ${pct}% weekly adherence`
      : `${left} ${left === 1 ? "medicine" : "medicines"} pending today · ${pct}% weekly adherence`,
    kpiToday: "TODAY'S DOSES",
    kpiAdherence: "7-DAY ADHERENCE",
    kpiStreak: "CURRENT STREAK",
    kpiAlerts: "OPEN ALERTS",
    copyParentLink: "Copy Parent Link",
    linkCopied: "Parent Companion link copied!",
    sendWaDigest: "WhatsApp Digest",
    printDoctorReport: "Print Doctor PDF",
    alertsTitle: "Escalations & Refills",
    noAlerts: "No active alerts — everything is on track.",
    scheduleManagerTitle: "Medicine Schedule",
    addMedBtn: "+ Add Medicine",
    saveMedBtn: "Save Medicine",
    cancelBtn: "Cancel",
    profileTitle: "Family & Local Chemist",
    saveProfileBtn: "Save Profile",
    profileSaved: "Profile saved.",
    doctorReportTitle: "Doctor Visit Report",
    reportMedsHeading: "7-Day Medication Adherence",
    reportVitalsHeading: "Recent Vitals & Symptoms",
  },
};

const $ = (id) => document.getElementById(id);
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const canNotify = "Notification" in window;
const SETTINGS_KEY = "sahara.settings";
const SNOOZE_MS = 10 * 60 * 1000;
const RING_CIRCUMFERENCE = 2 * Math.PI * 33; // 207.34

const params = new URLSearchParams(window.location.search);
const hasExplicitFamily = params.has("family");
let familyCode = (params.get("family") || "DEMO").trim().toUpperCase();
let mode = params.get("mode") || (hasExplicitFamily ? "parent" : "onboarding");
if (!["onboarding", "parent", "caregiver"].includes(mode)) mode = "onboarding";
let lang = params.get("lang") === "hi" ? "hi" : "en";

let family = null;
let pendingYes = null;
let lastSpokenText = "";
let lastAudioUrl = null;
let activeAudio = null;
let ttsRequestId = 0;
let neuralTtsReady = false;
let captionVisible = false;
let chatHistory = [];
let aiPersonalization = null;
let lastPersonalizeKey = "";
let selectedSymptoms = new Set();
let uploadedPhotoDataUrl = null;
let onboardDraft = { medicines: [], vitals: null };
let toastTimer = null;
const snoozedUntil = {};
const firedToday = new Set();
const escalatedToday = new Set();

const t = (key, ...args) => {
  const val = STRINGS[lang][key];
  return typeof val === "function" ? val(...args) : val;
};
const bcp47 = () => (lang === "hi" ? "hi-IN" : "en-IN");

function localDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function nowMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function formatIsoTime(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
}

function waUrl(phone, text) {
  const clean = String(phone || "").replace(/[^\d]/g, "");
  const encoded = encodeURIComponent(text);
  return clean ? `https://wa.me/${clean}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function showToast(text) {
  const node = $("toast");
  node.textContent = text;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 4500);
}

function syncUrl() {
  const url = new URL(window.location.href);
  url.searchParams.set("family", familyCode);
  url.searchParams.set("mode", mode);
  url.searchParams.set("lang", lang);
  window.history.replaceState({}, "", url.toString());
}

// Settings
let settings = { voice: true, wisprAutoSend: true };
try {
  settings = { voice: true, wisprAutoSend: true, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") };
} catch {
  settings = { voice: true, wisprAutoSend: true };
}
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* optional */ }
}

// ================= VOICE-FIRST SPEECH ENGINE =================
function setOrbState(state) {
  const orb = $("speak-btn");
  const eyebrow = $("voice-eyebrow");
  const label = $("orb-label");
  if (state === "listening") {
    orb.classList.add("is-active");
    eyebrow.textContent = t("voiceListening");
    label.textContent = t("listening");
  } else if (state === "thinking") {
    orb.classList.add("is-active");
    eyebrow.textContent = lang === "hi" ? "AI SOCH RAHI HAI..." : "AI IS THINKING...";
    label.textContent = lang === "hi" ? "Soch rahi hoon..." : "Thinking...";
  } else if (state === "speaking") {
    orb.classList.add("is-active");
    eyebrow.textContent = t("voiceSpeaking");
    label.textContent = t("speaking");
  } else {
    orb.classList.remove("is-active");
    eyebrow.textContent = t("voiceReady");
    label.textContent = t("speak");
  }
}

function pickBestVoice(targetLang) {
  if (!("speechSynthesis" in window)) return null;
  const voices = speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const prefix = targetLang.slice(0, 2).toLowerCase();
  return (
    voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ||
    voices[0]
  );
}

function stopSpeaking() {
  ttsRequestId += 1;
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch { /* ignore */ }
    activeAudio = null;
  }
  try {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  } catch { /* ignore */ }
  setOrbState("idle");
}

function speakBrowserFallback(text) {
  try {
    if (!("speechSynthesis" in window)) {
      setOrbState("idle");
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = bcp47();
    u.rate = 0.96;
    const chosen = pickBestVoice(bcp47());
    if (chosen) u.voice = chosen;
    u.onstart = () => setOrbState("speaking");
    u.onend = () => setOrbState("idle");
    u.onerror = () => setOrbState("idle");
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  } catch {
    setOrbState("idle");
  }
}

function renderChatHistory() {
  const drawer = $("chat-history-drawer");
  drawer.replaceChildren();
  for (const turn of chatHistory) {
    const bubble = el("div", `chat-msg ${turn.role}`);
    bubble.append(
      el("span", "chat-msg-role", turn.role === "user" ? (lang === "hi" ? "Aap" : "You") : "SAHARA"),
      el("span", "", turn.content),
    );
    drawer.append(bubble);
  }
  drawer.scrollTop = drawer.scrollHeight;
}

function recordChatTurn(role, content) {
  const clean = String(content || "").trim();
  if (!clean) return;
  chatHistory.push({ role, content: clean });
  if (chatHistory.length > 30) chatHistory = chatHistory.slice(-30);
  if (role === "user") {
    $("last-user-text").textContent = clean;
    $("last-user-msg").hidden = false;
  }
  renderChatHistory();
}

async function speakResponse(text, { showControls = true, replayCached = false } = {}) {
  const cleanText = String(text || "").trim();
  if (!cleanText) return;

  stopSpeaking();
  const reqId = ++ttsRequestId;
  lastSpokenText = cleanText;

  if (showControls) {
    $("voice-playback").hidden = false;
    $("chat-history-drawer").hidden = !captionVisible;
    $("voice-state-text").textContent = settings.voice
      ? (lang === "hi"
        ? "Kokoro Neural Voice mein jawab — dobara sunne ke liye Replay dabaiye."
        : "Answered in Kokoro Neural Voice — tap Replay to hear again.")
      : (lang === "hi"
        ? "Awaaz band hai — History dekhein ya Voice On karein."
        : "Voice is muted — enable Voice On or open History.");
  }

  if (!settings.voice) {
    setOrbState("idle");
    return;
  }

  // Fast replay of the last generated neural WAV clip
  if (replayCached && lastAudioUrl) {
    const audio = new Audio(lastAudioUrl);
    activeAudio = audio;
    audio.onplay = () => setOrbState("speaking");
    audio.onended = () => { if (activeAudio === audio) { activeAudio = null; setOrbState("idle"); } };
    audio.onerror = () => { if (activeAudio === audio) { activeAudio = null; setOrbState("idle"); } };
    audio.play().catch(() => speakBrowserFallback(cleanText));
    return;
  }

  setOrbState("speaking");
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: cleanText, lang }),
    });
    if (reqId !== ttsRequestId) return;
    if (!res.ok) throw new Error("TTS unavailable");

    const blob = await res.blob();
    if (reqId !== ttsRequestId) return;

    if (lastAudioUrl) URL.revokeObjectURL(lastAudioUrl);
    lastAudioUrl = URL.createObjectURL(blob);
    neuralTtsReady = true;

    const audio = new Audio(lastAudioUrl);
    activeAudio = audio;
    audio.onplay = () => setOrbState("speaking");
    audio.onended = () => { if (activeAudio === audio) { activeAudio = null; setOrbState("idle"); } };
    audio.onerror = () => { if (activeAudio === audio) { activeAudio = null; setOrbState("idle"); } };
    await audio.play();
  } catch {
    if (reqId !== ttsRequestId) return;
    speakBrowserFallback(cleanText);
  }
}

function listen(onText) {
  if (!SpeechRec) {
    $("typed-input").focus();
    return showToast("Browser mic unavailable here — use Wispr Flow dictation in the box below.");
  }
  try {
    stopSpeaking();
    const rec = new SpeechRec();
    rec.lang = bcp47();
    rec.onstart = () => setOrbState("listening");
    rec.onresult = (e) => {
      setOrbState("idle");
      onText(e.results[0][0].transcript);
    };
    rec.onerror = () => {
      setOrbState("idle");
      showToast("Couldn't catch that. Try again or dictate with Wispr Flow.");
    };
    rec.onend = () => {
      if ($("speak-btn").classList.contains("is-active")) setOrbState("idle");
    };
    rec.start();
  } catch {
    setOrbState("idle");
    $("typed-input").focus();
  }
}

function notify(text) {
  try {
    if (canNotify && Notification.permission === "granted") {
      new Notification("SAHARA", { body: text });
    }
  } catch { /* optional */ }
}

// ================= API & SYNC =================
async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function fetchFamily(silent = false) {
  try {
    const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}`);
    if (!ok || !data.family) {
      if (!silent) showToast(`Family "${familyCode}" not found.`);
      return false;
    }
    family = data.family;
    $("family-code-display").textContent = family.code;
    $("sync-status").textContent = "LIVE SYNC";
    $("live-dot").style.background = "var(--accent)";
    renderAll();
    return true;
  } catch {
    $("sync-status").textContent = "OFFLINE";
    $("live-dot").style.background = "var(--danger)";
    if (!silent) showToast("Server unreachable. Check if node server.js is running.");
    return false;
  }
}

// ================= CONVERSATIONAL VOICE AI HANDLER =================
function askYesNo(text, onYes) {
  pendingYes = onYes;
  $("ask-text").textContent = text;
  $("ask-yes").textContent = t("yes");
  $("ask-card").hidden = false;
}

function closeAsk() {
  pendingYes = null;
  $("ask-card").hidden = true;
}

async function refreshPersonalization() {
  if (!family) return;
  const key = `${family.code}|${family.updatedAt}|${lang}`;
  if (key === lastPersonalizeKey) return;
  lastPersonalizeKey = key;

  try {
    const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/personalize`, {
      method: "POST",
      body: JSON.stringify({ date: localDateStr(), nowMin: nowMinutes(), lang }),
    });
    if (ok && data.ok) {
      aiPersonalization = data;
      applyPersonalizationToDom();
    }
  } catch { /* keep default */ }
}

function applyPersonalizationToDom() {
  if (!aiPersonalization) return;
  if (aiPersonalization.greetingSub) {
    $("parent-hero-sub").textContent = aiPersonalization.greetingSub;
  }
  if (aiPersonalization.careInsight) {
    $("report-insight").textContent = aiPersonalization.careInsight;
  }
  if (Array.isArray(aiPersonalization.suggestions) && aiPersonalization.suggestions.length) {
    const wrap = $("prompt-chips");
    wrap.replaceChildren();
    for (const q of aiPersonalization.suggestions) {
      const btn = el("button", "prompt-chip", q);
      btn.type = "button";
      btn.addEventListener("click", () => handleConversation(q));
      wrap.append(btn);
    }
  }
}

async function handleConversation(text) {
  if (!family) return;
  closeAsk();
  recordChatTurn("user", text);
  const today = localDateStr();
  const nowMin = nowMinutes();
  const reply = converseWithSahara(text, family, today, nowMin, lang);

  // Execute explicit state-mutating actions immediately (mark taken, log vitals, confirm new medicine)
  if (reply.intent === "take_dose" && reply.medicine) {
    recordChatTurn("assistant", reply.spokenText);
    await markMedicineTaken(reply.medicine);
    return;
  }

  if (reply.intent === "log_vitals" && reply.vitals) {
    const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/vitals`, {
      method: "POST",
      body: JSON.stringify({ ...reply.vitals, note: text }),
    });
    if (ok && data.family) {
      family = data.family;
      renderAll();
      refreshPersonalization();
    }
    recordChatTurn("assistant", reply.spokenText);
    speakResponse(reply.spokenText);
    return;
  }

  if (reply.intent === "confirm_add_medicine" && reply.parsed) {
    recordChatTurn("assistant", reply.spokenText);
    speakResponse(reply.spokenText);
    askYesNo(reply.spokenText, async () => {
      const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/medicines`, {
        method: "POST",
        body: JSON.stringify({
          name: reply.parsed.medicine,
          time: reply.parsed.time,
          dosage: reply.parsed.dosage,
          mealRule: reply.parsed.mealRule,
          pillsRemaining: 30,
        }),
      });
      if (ok && data.family) {
        family = data.family;
        renderAll();
        refreshPersonalization();
        recordChatTurn("assistant", t("saved"));
        speakResponse(t("saved"));
      }
    });
    return;
  }

  // All questions, care reasoning, and open-ended conversation go to the local Qwen3-4B AI with full screen context!
  setOrbState("thinking");
  $("voice-state-text").textContent = lang === "hi"
    ? "SAHARA aapke screen data ko dekh kar soch rahi hai..."
    : "SAHARA is reviewing your live schedule and vitals...";

  try {
    const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/ask`, {
      method: "POST",
      body: JSON.stringify({
        text,
        date: today,
        nowMin,
        lang,
        mode,
        history: chatHistory.slice(0, -1).slice(-6),
      }),
    });
    const spoken = ok && data.spokenText ? data.spokenText : reply.spokenText;
    recordChatTurn("assistant", spoken);
    speakResponse(spoken);
  } catch {
    recordChatTurn("assistant", reply.spokenText);
    speakResponse(reply.spokenText);
  }
}

async function markMedicineTaken(med) {
  const today = localDateStr();
  const { status, ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/doses/take`, {
    method: "POST",
    body: JSON.stringify({ medicineId: med.id, date: today }),
  });

  if (status === 409 && data.conflict) {
    const hhmm = formatIsoTime(data.alreadyTakenAt) || med.time;
    speakResponse(t("doubleDoseSpoken", med.name, hhmm));
    return;
  }
  if (ok && data.family) {
    family = data.family;
    renderAll();
    speakResponse(t("takenHeard", med.name));
  }
}

function listenForTaken(med) {
  listen((text) => {
    if (!parseTakenConfirmation(text)) return speakResponse(t("takenNotHeard"));
    markMedicineTaken(med);
  });
}

// ================= RENDERING =================
function renderPillVisual(med) {
  const box = el("div", "pill-visual");
  if (med.pillPhoto) {
    const img = document.createElement("img");
    img.src = med.pillPhoto;
    img.alt = `${med.name} pill`;
    box.append(img);
  } else {
    box.innerHTML = pillSvgMarkup(med.pillShape, med.pillColor);
  }
  return box;
}

function medTodayStatus(med, today, nowMin) {
  const takenLog = isDoubleDose(family.doseLogs, med.id, today);
  if (takenLog) return { status: "taken", takenLog };
  const base = dueStatus({ time: med.time, takenAt: null }, nowMin);
  if ((snoozedUntil[med.id] || 0) > Date.now()) return { status: "due", takenLog: null };
  return { status: base, takenLog: null };
}

function renderParentView() {
  if (!family) return;
  const today = localDateStr();
  const nowMin = nowMinutes();
  const stats = computeAdherenceStats(family, today, 7);
  const remaining = Math.max(0, stats.todayTotal - stats.todayTaken);

  const dateFmt = new Date().toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
  $("today-date-eyebrow").textContent = dateFmt.toUpperCase();
  $("parent-greeting").textContent = t("greeting", family.patientName);
  $("parent-hero-sub").textContent = t("heroSub", remaining, stats.adherencePct);
  $("parent-progress-badge").textContent = `${stats.todayTaken}/${stats.todayTotal}`;

  const ratio = stats.todayTotal > 0 ? stats.todayTaken / stats.todayTotal : 0;
  $("parent-ring-fill").setAttribute("stroke-dashoffset", String(RING_CIRCUMFERENCE * (1 - ratio)));

  // Update default prompt chips only if AI hasn't personalized them yet
  if (!aiPersonalization) {
    for (const chip of $("prompt-chips").querySelectorAll(".prompt-chip")) {
      if (chip.dataset.promptHi) {
        chip.textContent = lang === "hi" ? chip.dataset.promptHi : chip.dataset.promptEn;
      }
    }
  } else {
    applyPersonalizationToDom();
  }

  const list = $("reminders");
  list.replaceChildren();
  const meds = [...(family.medicines || [])].sort((a, b) => a.time.localeCompare(b.time));
  if (!meds.length) {
    list.append(el("p", "empty", t("empty")));
    return;
  }

  for (const med of meds) {
    const { status, takenLog } = medTodayStatus(med, today, nowMin);
    const card = el("article", `med-card ${status}`);

    const top = el("div", "med-card-top");
    top.append(renderPillVisual(med));
    const titleGroup = el("div", "med-title-group");
    titleGroup.append(
      el("h4", "med-name", med.name),
      el("p", "med-sub mono", `${med.time} · ${med.dosage || "1 tablet"}`),
    );
    top.append(titleGroup);
    card.append(top);

    const tags = el("div", "tag-row");
    tags.append(el("span", "tag", mealRuleLabel(med.mealRule, lang)));
    tags.append(el("span", `tag ${status === "taken" ? "ok" : status === "missed" ? "danger" : ""}`, t("status")[status]));
    const isLow = Number(med.pillsRemaining) <= Number(med.lowStockThreshold ?? 5);
    tags.append(el("span", `tag ${isLow ? "warn" : ""}`, isLow ? t("lowStock", med.pillsRemaining) : t("pillsLeft", med.pillsRemaining)));
    card.append(tags);

    if (status === "taken" && takenLog) {
      const hhmm = formatIsoTime(takenLog.takenAt) || med.time;
      card.append(el("div", "double-dose-shield", `✓ ${t("doubleDoseGuard", hhmm)}`));
    } else {
      const actions = el("div", "btn-row");
      const takeBtn = el("button", "btn primary", t("taken"));
      takeBtn.type = "button";
      takeBtn.addEventListener("click", () => markMedicineTaken(med));
      actions.append(takeBtn);

      if (SpeechRec) {
        const voiceBtn = el("button", "btn ghost", t("speakAnswer"));
        voiceBtn.type = "button";
        voiceBtn.addEventListener("click", () => listenForTaken(med));
        actions.append(voiceBtn);
      }

      if (status === "due" || status === "missed") {
        const snoozeBtn = el("button", "btn ghost", t("remindAgain"));
        snoozeBtn.type = "button";
        snoozeBtn.addEventListener("click", () => {
          snoozedUntil[med.id] = Date.now() + SNOOZE_MS;
          speakResponse(speechLine(med, lang));
          renderParentView();
        });
        actions.append(snoozeBtn);
      }
      card.append(actions);
    }

    if (isLow) {
      const waLink = el("a", "btn warn sm", t("orderRefillWa"));
      waLink.href = waUrl(family.chemistPhone || family.caregiverPhone, buildRefillMessage(family, med, lang));
      waLink.target = "_blank";
      waLink.rel = "noopener noreferrer";
      card.append(waLink);
    }

    list.append(card);
  }
}

function renderCaregiverView() {
  if (!family) return;
  const today = localDateStr();
  const stats = computeAdherenceStats(family, today, 7);
  const openAlerts = (family.alerts || []).filter((a) => !a.acknowledgedAt);

  $("cg-patient-title").textContent = `${family.patientName} — Care Studio`;
  $("kpi-today").textContent = `${stats.todayTaken}/${stats.todayTotal}`;
  $("kpi-adherence").textContent = `${stats.adherencePct}%`;
  $("kpi-streak").textContent = `${stats.streakDays}d`;
  $("kpi-alerts").textContent = String(openAlerts.length);

  $("wa-digest-link").href = waUrl(family.caregiverPhone, buildWhatsAppDigest(family, today, lang));

  // Alerts
  const alertList = $("caregiver-alerts");
  alertList.replaceChildren();
  const visibleAlerts = (family.alerts || []).slice(0, 8);
  if (!visibleAlerts.length) {
    alertList.append(el("p", "empty", t("noAlerts")));
  } else {
    for (const a of visibleAlerts) {
      const row = el("div", `alert-row ${a.type} ${a.acknowledgedAt ? "acked" : ""}`);
      const info = el("div");
      info.append(
        el("p", "alert-msg", a.message),
        el("p", "alert-meta mono", `${a.date} · ${a.acknowledgedAt ? "Acknowledged" : "Open"}`),
      );
      row.append(info);

      const btns = el("div", "btn-row");
      const med = (family.medicines || []).find((m) => m.id === a.medicineId);
      if (!a.acknowledgedAt && a.type === "low_stock" && med) {
        const order = el("a", "btn warn sm", "Order Refill");
        order.href = waUrl(family.chemistPhone || family.caregiverPhone, buildRefillMessage(family, med, lang));
        order.target = "_blank";
        order.rel = "noopener noreferrer";
        btns.append(order);
      } else if (!a.acknowledgedAt) {
        const ping = el("a", "btn ghost sm", "WhatsApp");
        ping.href = waUrl(family.caregiverPhone, `SAHARA Alert for ${family.patientName}: ${a.message}`);
        ping.target = "_blank";
        ping.rel = "noopener noreferrer";
        btns.append(ping);
      }
      if (!a.acknowledgedAt) {
        const ack = el("button", "btn primary sm", "Ack");
        ack.type = "button";
        ack.addEventListener("click", async () => {
          const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/alerts/ack/${a.id}`, {
            method: "POST",
          });
          if (ok && data.family) { family = data.family; renderAll(); }
        });
        btns.append(ack);
      }
      row.append(btns);
      alertList.append(row);
    }
  }

  // Remote Schedule Manager
  const medContainer = $("caregiver-meds");
  medContainer.replaceChildren();
  const meds = [...(family.medicines || [])].sort((a, b) => a.time.localeCompare(b.time));
  if (!meds.length) {
    medContainer.append(el("p", "empty", t("empty")));
  } else {
    for (const med of meds) {
      const takenLog = isDoubleDose(family.doseLogs, med.id, today);
      const isLow = Number(med.pillsRemaining) <= Number(med.lowStockThreshold ?? 5);
      const row = el("div", "cg-med-row");

      const left = el("div", "cg-med-left");
      left.append(renderPillVisual(med));
      const meta = el("div");
      meta.append(
        el("h4", "med-name", `${med.name}`),
        el("p", "med-sub mono", `${med.time} · ${med.dosage || "1 tab"} · ${med.pillsRemaining} left${isLow ? " (LOW)" : ""}${takenLog ? ` · Taken ${formatIsoTime(takenLog.takenAt)}` : ""}`),
      );
      left.append(meta);
      row.append(left);

      const actions = el("div", "btn-row");
      const refillBtn = el("button", "btn primary sm", "+30 Refill");
      refillBtn.type = "button";
      refillBtn.addEventListener("click", async () => {
        const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/medicines/${med.id}`, {
          method: "PATCH",
          body: JSON.stringify({ refillBy: 30 }),
        });
        if (ok && data.family) {
          family = data.family;
          showToast(`Refilled ${med.name} (+30 pills).`);
          renderAll();
        }
      });
      actions.append(refillBtn);

      if (takenLog) {
        const undoBtn = el("button", "btn ghost sm", "Undo");
        undoBtn.type = "button";
        undoBtn.addEventListener("click", async () => {
          const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/doses/undo`, {
            method: "POST",
            body: JSON.stringify({ medicineId: med.id, date: today }),
          });
          if (ok && data.family) {
            family = data.family;
            showToast(`Undid today's dose for ${med.name}.`);
            renderAll();
          }
        });
        actions.append(undoBtn);
      }

      const editBtn = el("button", "btn ghost sm", "Edit");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => openEditMedicineForm(med));
      actions.append(editBtn);

      const delBtn = el("button", "btn danger sm", "Delete");
      delBtn.type = "button";
      delBtn.addEventListener("click", async () => {
        const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/medicines/${med.id}`, {
          method: "DELETE",
        });
        if (ok && data.family) {
          family = data.family;
          showToast(`Removed ${med.name}.`);
          renderAll();
        }
      });
      actions.append(delBtn);

      row.append(actions);
      medContainer.append(row);
    }
  }

  // Profile form
  if (!document.activeElement?.closest("#profile-form")) {
    $("prof-patient").value = family.patientName || "";
    $("prof-caregiver").value = family.caregiverName || "";
    $("prof-caregiver-phone").value = family.caregiverPhone || "";
    $("prof-chemist").value = family.chemistName || "";
    $("prof-chemist-phone").value = family.chemistPhone || "";
  }

  // Doctor Visit Report
  $("report-meta").textContent = `${family.patientName} · ${today} (Last 7 days)`;
  $("report-score").textContent = `${stats.adherencePct}%`;
  const patternText = stats.topMissedPeriod
    ? `Pattern: Most missed doses occurred in the ${stats.topMissedPeriod}.`
    : "Pattern: Consistent adherence across all scheduled times over the last 7 days.";
  $("report-insight").textContent = `${patternText} Streak: ${stats.streakDays}d.`;

  const medsBody = $("report-meds-body");
  medsBody.replaceChildren();
  for (const m of stats.perMedicine) {
    const tr = document.createElement("tr");
    tr.append(
      el("td", "", m.name),
      el("td", "mono", `${m.time}`),
      el("td", "mono", `${m.takenCount}/${m.expectedCount} (${m.adherencePct}%)`),
      el("td", "mono", `${m.pillsRemaining}${m.pillsRemaining <= m.lowStockThreshold ? " !" : ""}`),
    );
    medsBody.append(tr);
  }

  const vitalsBody = $("report-vitals-body");
  vitalsBody.replaceChildren();
  const vitals = (family.vitals || []).slice(0, 8);
  if (!vitals.length) {
    const tr = document.createElement("tr");
    const td = el("td", "", "No vitals logged yet.");
    td.colSpan = 4;
    tr.append(td);
    vitalsBody.append(tr);
  } else {
    for (const v of vitals) {
      const tr = document.createElement("tr");
      const dt = (v.recordedAt || "").slice(5, 10);
      const bp = v.bpSystolic && v.bpDiastolic ? `${v.bpSystolic}/${v.bpDiastolic}` : "—";
      const sugar = v.sugarMgDl ? `${v.sugarMgDl}` : "—";
      const sym = v.symptoms?.length ? v.symptoms.join(", ") : (v.feeling === "unwell" ? "Unwell" : "Good");
      tr.append(el("td", "mono", dt), el("td", "mono", bp), el("td", "mono", sugar), el("td", "", sym));
      vitalsBody.append(tr);
    }
  }
}

function renderAll() {
  $("mode-onboarding").setAttribute("aria-pressed", String(mode === "onboarding"));
  $("mode-parent").setAttribute("aria-pressed", String(mode === "parent"));
  $("mode-caregiver").setAttribute("aria-pressed", String(mode === "caregiver"));
  $("onboarding-view").hidden = mode !== "onboarding";
  $("parent-view").hidden = mode !== "parent";
  $("caregiver-view").hidden = mode !== "caregiver";

  renderParentView();
  renderCaregiverView();
  if (aiPersonalization) applyPersonalizationToDom();
  refreshPersonalization();
}

function applyLanguage() {
  document.documentElement.lang = lang;
  aiPersonalization = null;
  lastPersonalizeKey = "";
  for (const node of document.querySelectorAll("[data-i18n]")) {
    const val = STRINGS[lang][node.dataset.i18n];
    if (typeof val === "string") node.textContent = val;
  }
  $("typed-input").placeholder = t("typePlaceholder");
  $("lang-hi").setAttribute("aria-pressed", String(lang === "hi"));
  $("lang-en").setAttribute("aria-pressed", String(lang === "en"));
  syncUrl();
  renderAll();
}

function refreshToggles() {
  const granted = canNotify && Notification.permission === "granted";
  $("notify-btn").setAttribute("aria-pressed", String(granted));
  $("notify-btn").disabled = !canNotify;
  $("voice-btn").setAttribute("aria-pressed", String(settings.voice));
  $("autosend-btn").setAttribute("aria-pressed", String(settings.wisprAutoSend));
}

// Color swatches & pill photo resize
function initColorSwatches() {
  const wrap = $("color-swatches");
  wrap.replaceChildren();
  for (const c of PILL_COLORS) {
    const btn = el("button", "swatch");
    btn.type = "button";
    btn.style.background = c.hex;
    btn.title = `${c.labelEn} / ${c.labelHi}`;
    btn.dataset.hex = c.hex;
    btn.setAttribute("aria-pressed", String(c.hex === $("med-color").value));
    btn.addEventListener("click", () => {
      $("med-color").value = c.hex;
      for (const s of wrap.querySelectorAll(".swatch")) {
        s.setAttribute("aria-pressed", String(s.dataset.hex === c.hex));
      }
    });
    wrap.append(btn);
  }
}

function resetMedicineForm() {
  $("med-edit-id").value = "";
  $("med-name").value = "";
  $("med-time").value = "08:00";
  $("med-dosage").value = "1 tablet";
  $("med-meal").value = "after_food";
  $("med-stock").value = "30";
  $("med-shape").value = "round";
  $("med-color").value = "#f4a6b8";
  $("med-photo-input").value = "";
  uploadedPhotoDataUrl = null;
  $("med-photo-preview").hidden = true;
  $("med-photo-clear").hidden = true;
  initColorSwatches();
}

function openEditMedicineForm(med) {
  $("med-edit-id").value = med.id;
  $("med-name").value = med.name;
  $("med-time").value = med.time;
  $("med-dosage").value = med.dosage || "1 tablet";
  $("med-meal").value = med.mealRule || "after_food";
  $("med-stock").value = String(med.pillsRemaining ?? 30);
  $("med-shape").value = med.pillShape || "round";
  $("med-color").value = med.pillColor || "#f4a6b8";
  uploadedPhotoDataUrl = med.pillPhoto || null;
  if (uploadedPhotoDataUrl) {
    $("med-photo-preview").src = uploadedPhotoDataUrl;
    $("med-photo-preview").hidden = false;
    $("med-photo-clear").hidden = false;
  } else {
    $("med-photo-preview").hidden = true;
    $("med-photo-clear").hidden = true;
  }
  initColorSwatches();
  $("med-form").hidden = false;
  $("med-name").focus();
}

function resizeImageToDataUrl(file, maxDim = 240) {
  return new Promise((resolveImg, rejectImg) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolveImg(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = rejectImg;
      img.src = reader.result;
    };
    reader.onerror = rejectImg;
    reader.readAsDataURL(file);
  });
}

async function checkDueAndEscalate() {
  if (!family) return;
  const today = localDateStr();
  const nowMin = nowMinutes();
  for (const med of family.medicines || []) {
    const { status } = medTodayStatus(med, today, nowMin);
    const fireKey = `${today}:${med.id}`;
    if (status === "due" && !firedToday.has(fireKey)) {
      firedToday.add(fireKey);
      const text = t("banner", med.name);
      speakResponse(speechLine(med, lang), { showControls: false });
      notify(text);
      if (mode === "parent") {
        $("banner-text").textContent = text;
        $("banner").hidden = false;
      }
    }
    if (status === "missed" && !escalatedToday.has(fireKey)) {
      escalatedToday.add(fireKey);
      api(`/api/family/${encodeURIComponent(familyCode)}/alerts/escalate`, {
        method: "POST",
        body: JSON.stringify({
          type: "missed_dose",
          medicineId: med.id,
          date: today,
          message: `${med.name} (${med.time}) was missed by ${family.patientName}.`,
        }),
      }).catch(() => {});
    }
  }
}

// ================= ONBOARDING WORKFLOW =================
function renderOnboardPreview() {
  const meds = onboardDraft.medicines || [];
  const vitals = onboardDraft.vitals;
  $("ob-count-badge").textContent = `${meds.length} ${meds.length === 1 ? "medicine" : "medicines"}`;
  $("generate-dashboard-btn").disabled = meds.length === 0;

  const vitBox = $("ob-vitals-preview");
  if (vitals && (vitals.bpSystolic || vitals.sugarMgDl || vitals.symptoms?.length)) {
    const parts = [];
    if (vitals.bpSystolic && vitals.bpDiastolic) parts.push(`BP ${vitals.bpSystolic}/${vitals.bpDiastolic} mmHg`);
    if (vitals.sugarMgDl) parts.push(`Sugar ${vitals.sugarMgDl} mg/dL`);
    if (vitals.symptoms?.length) parts.push(`Symptoms: ${vitals.symptoms.join(", ")}`);
    vitBox.textContent = `Extracted Baseline Vitals: ${parts.join(" · ")}`;
    vitBox.hidden = false;
  } else {
    vitBox.hidden = true;
  }

  const wrap = $("ob-meds-preview");
  wrap.replaceChildren();
  if (!meds.length) {
    wrap.innerHTML = `<p class="empty">Upload a prescription, paste/dictate text, or click <strong>Load Sample Prescription (1-Click)</strong> above to preview your generated dashboard.</p>`;
    return;
  }

  meds.forEach((med, idx) => {
    const row = el("div", "ob-med-item");
    const left = el("div", "cg-med-left");
    left.append(renderPillVisual(med));
    const info = el("div");
    info.append(
      el("h4", "med-name", med.name),
      el("p", "med-sub mono", `${med.time} · ${med.dosage} · ${mealRuleLabel(med.mealRule, "en")} · ${med.pillsRemaining} tabs${med.pillsRemaining <= 5 ? " (LOW)" : ""}`),
    );
    left.append(info);
    row.append(left);

    const rm = el("button", "btn ghost sm", "Remove");
    rm.type = "button";
    rm.addEventListener("click", () => {
      onboardDraft.medicines.splice(idx, 1);
      renderOnboardPreview();
    });
    row.append(rm);
    wrap.append(row);
  });
}

async function runPrescriptionParse(payload) {
  const statusEl = $("rx-file-status");
  statusEl.textContent = "Analyzing prescription & doctor report...";
  statusEl.hidden = false;

  const { ok, data } = await api("/api/parse-prescription", {
    method: "POST",
    body: JSON.stringify(payload),
  });

  if (!ok || data.ocrFallback) {
    statusEl.textContent = data.message || "Could not parse file. Paste text or load the sample prescription.";
    return;
  }

  if (data.extractedText && !$("ob-rx-text").value.trim()) {
    $("ob-rx-text").value = data.extractedText;
  }
  if (data.patientName && !$("ob-patient").value.trim()) {
    $("ob-patient").value = data.patientName;
  }

  onboardDraft = {
    medicines: Array.isArray(data.medicines) ? data.medicines : [],
    vitals: data.vitals || null,
  };
  renderOnboardPreview();

  if (onboardDraft.medicines.length > 0) {
    statusEl.textContent = `Extracted ${onboardDraft.medicines.length} scheduled doses${data.vitals ? " + baseline vitals" : ""}${data.ocrNote ? ` (${data.ocrNote})` : ""}. Review and click Generate Dashboard.`;
  } else {
    statusEl.textContent = "No medicines detected yet. Include medicine names and timings (e.g. 'Tab Amlodipine 5mg OD morning after breakfast') or click Load Sample Prescription.";
  }
}

// ================= WIRE EVENTS =================
$("mode-onboarding").addEventListener("click", () => { mode = "onboarding"; syncUrl(); renderAll(); });
$("mode-parent").addEventListener("click", () => { mode = "parent"; syncUrl(); renderAll(); });
$("mode-caregiver").addEventListener("click", () => { mode = "caregiver"; syncUrl(); renderAll(); });

// Onboarding controls
$("load-sample-rx-btn").addEventListener("click", async () => {
  $("ob-patient").value = "Mrs. Sunita Sharma";
  $("ob-caregiver").value = "Aarav";
  $("ob-caregiver-phone").value = "919876543210";
  $("ob-chemist").value = "Sharma Medical";
  $("ob-rx-text").value = SAMPLE_PRESCRIPTION_TEXT;
  await runPrescriptionParse({ text: SAMPLE_PRESCRIPTION_TEXT });
  showToast("Sample prescription & doctor report loaded! Click 'Generate SAHARA Dashboard' to launch.");
});

$("open-live-demo-btn").addEventListener("click", async () => {
  familyCode = "DEMO";
  mode = "parent";
  syncUrl();
  await fetchFamily();
  showToast("Opened 7-day pre-seeded DEMO family workspace.");
});

$("parse-rx-btn").addEventListener("click", () => {
  const text = $("ob-rx-text").value.trim();
  if (!text) return showToast("Paste a prescription or click 'Load Sample Prescription (1-Click)'.");
  runPrescriptionParse({ text });
});

$("ob-dictate-btn").addEventListener("click", () => {
  listen((text) => {
    const box = $("ob-rx-text");
    box.value = box.value ? `${box.value}\n${text}` : text;
    runPrescriptionParse({ text: box.value });
  });
});

$("rx-file-input").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  if (file.type.startsWith("image/")) {
    reader.onload = () => runPrescriptionParse({ imageBase64: reader.result, mimeType: file.type });
    reader.readAsDataURL(file);
  } else {
    reader.onload = () => {
      const text = String(reader.result || "");
      $("ob-rx-text").value = text;
      runPrescriptionParse({ text });
    };
    reader.readAsText(file);
  }
});

$("generate-dashboard-btn").addEventListener("click", async () => {
  if (!onboardDraft.medicines.length) return;
  const patientName = $("ob-patient").value.trim() || "Maa / Pitaji";
  const { ok, data } = await api("/api/onboard", {
    method: "POST",
    body: JSON.stringify({
      patientName,
      caregiverName: $("ob-caregiver").value.trim() || "Family Caregiver",
      caregiverPhone: $("ob-caregiver-phone").value.trim(),
      chemistName: $("ob-chemist").value.trim(),
      medicines: onboardDraft.medicines,
      vitals: onboardDraft.vitals,
    }),
  });
  if (ok && data.family) {
    family = data.family;
    familyCode = family.code;
    mode = "parent";
    syncUrl();
    $("family-code-display").textContent = family.code;
    renderAll();
    showToast(`Dashboard generated! Family Code: ${family.code}`);
    speakResponse(
      lang === "hi"
        ? `Namaste ${family.patientName}! Aapka SAHARA care dashboard taiyar hai. Aaj ${family.medicines.length} dawaiyan schedule ki gayi hain.`
        : `Welcome ${family.patientName}! Your SAHARA care dashboard is ready with ${family.medicines.length} scheduled medicines today.`,
    );
  } else {
    showToast(data.error || "Could not generate dashboard.");
  }
});
$("lang-hi").addEventListener("click", () => { lang = "hi"; applyLanguage(); });
$("lang-en").addEventListener("click", () => { lang = "en"; applyLanguage(); });

$("switch-family-btn").addEventListener("click", () => {
  $("family-switcher").hidden = !$("family-switcher").hidden;
  if (!$("family-switcher").hidden) $("family-code-input").focus();
});

$("family-switcher").addEventListener("submit", async (e) => {
  e.preventDefault();
  const next = $("family-code-input").value.trim().toUpperCase();
  if (!next) return;
  familyCode = next;
  syncUrl();
  const ok = await fetchFamily();
  if (ok) {
    $("family-switcher").hidden = true;
    $("family-code-input").value = "";
    showToast(`Switched to family workspace ${familyCode}.`);
  }
});

$("create-family-btn").addEventListener("click", async () => {
  const { ok, data } = await api("/api/family", {
    method: "POST",
    body: JSON.stringify({ patientName: "Maa / Pitaji", caregiverName: "Family Caregiver" }),
  });
  if (ok && data.family) {
    familyCode = data.family.code;
    family = data.family;
    $("family-code-display").textContent = family.code;
    $("family-switcher").hidden = true;
    mode = "caregiver";
    syncUrl();
    renderAll();
    showToast(`Created new family workspace: ${family.code}`);
  }
});

// Conversational Voice AI controls
$("speak-btn").addEventListener("click", () => listen(handleConversation));

let wisprAutoTimer = null;
let prevTypedLen = 0;
let burstStartTs = 0;
let burstChars = 0;

function submitTypedInput() {
  clearTimeout(wisprAutoTimer);
  wisprAutoTimer = null;
  const input = $("typed-input");
  const text = input.value.trim();
  prevTypedLen = 0;
  burstChars = 0;
  if (!text) return;
  input.value = "";
  handleConversation(text);
}

$("text-form").addEventListener("submit", (e) => {
  e.preventDefault();
  submitTypedInput();
});

// Detect Wispr Flow hands-free text injection (paste, Accessibility replacement, or rapid burst)
// and auto-submit after a 350ms settle window — normal human 1-char typing is never interrupted.
$("typed-input").addEventListener("input", (e) => {
  const val = e.target.value;
  const delta = val.length - prevTypedLen;
  prevTypedLen = val.length;
  if (!settings.wisprAutoSend || delta <= 0) {
    clearTimeout(wisprAutoTimer);
    return;
  }

  const now = Date.now();
  if (now - burstStartTs > 180) {
    burstStartTs = now;
    burstChars = delta;
  } else {
    burstChars += delta;
  }

  const isDirectInjection =
    e.inputType === "insertFromPaste" ||
    e.inputType === "insertReplacementText" ||
    e.inputType === "insertFromDrop" ||
    delta >= 4;
  const isRapidBurst = burstChars >= 6 && (now - burstStartTs) <= 180;

  if (isDirectInjection || isRapidBurst) {
    clearTimeout(wisprAutoTimer);
    wisprAutoTimer = setTimeout(() => {
      if ($("typed-input").value.trim().length >= 2) {
        submitTypedInput();
      }
    }, 350);
  }
});

for (const chip of $("prompt-chips").querySelectorAll(".prompt-chip")) {
  chip.addEventListener("click", () => {
    const prompt = lang === "hi" ? chip.dataset.promptHi : chip.dataset.promptEn;
    handleConversation(prompt);
  });
}

$("replay-voice-btn").addEventListener("click", () => {
  if (lastSpokenText) speakResponse(lastSpokenText, { replayCached: Boolean(lastAudioUrl) });
});
$("stop-voice-btn").addEventListener("click", stopSpeaking);
$("toggle-caption-btn").addEventListener("click", () => {
  captionVisible = !captionVisible;
  $("chat-history-drawer").hidden = !captionVisible;
  $("toggle-caption-btn").setAttribute("aria-pressed", String(captionVisible));
  $("toggle-caption-btn").textContent = captionVisible ? t("hideHistory") : t("showHistory");
  if (captionVisible) {
    renderChatHistory();
  }
});

$("ask-yes").addEventListener("click", () => {
  const fn = pendingYes;
  closeAsk();
  if (fn) fn();
});
$("ask-no").addEventListener("click", () => {
  closeAsk();
  speakResponse(t("discarded"));
});

// Health Check-in
for (const btn of $("feeling-chips").querySelectorAll(".feel-chip")) {
  btn.addEventListener("click", () => {
    const sym = btn.dataset.symptom;
    if (sym === "good") {
      selectedSymptoms.clear();
      selectedSymptoms.add("good");
    } else {
      selectedSymptoms.delete("good");
      if (selectedSymptoms.has(sym)) selectedSymptoms.delete(sym);
      else selectedSymptoms.add(sym);
    }
    for (const b of $("feeling-chips").querySelectorAll(".feel-chip")) {
      b.setAttribute("aria-pressed", String(selectedSymptoms.has(b.dataset.symptom)));
    }
  });
}

$("vitals-speak-btn").addEventListener("click", () => {
  listen((text) => { $("vitals-voice-input").value = text; });
});

$("vitals-voice-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("vitals-voice-input").value.trim();
  const parsed = text ? parseVitalsInput(text) : { ok: false };
  const symptoms = new Set(parsed.ok ? parsed.symptoms : []);
  for (const s of selectedSymptoms) {
    if (s !== "good") symptoms.add(s);
  }
  if (!parsed.ok && selectedSymptoms.size === 0) {
    return speakResponse(t("vitalsFail"));
  }
  const feeling = symptoms.size > 0 || (parsed.ok && parsed.feeling === "unwell") ? "unwell" : "good";
  const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/vitals`, {
    method: "POST",
    body: JSON.stringify({
      bpSystolic: parsed.ok ? parsed.bpSystolic : null,
      bpDiastolic: parsed.ok ? parsed.bpDiastolic : null,
      sugarMgDl: parsed.ok ? parsed.sugarMgDl : null,
      feeling,
      symptoms: [...symptoms],
      note: text,
    }),
  });
  if (ok && data.family) {
    family = data.family;
    $("vitals-voice-input").value = "";
    selectedSymptoms.clear();
    for (const b of $("feeling-chips").querySelectorAll(".feel-chip")) {
      b.setAttribute("aria-pressed", "false");
    }
    renderAll();
    speakResponse(t("vitalsSaved"));
  }
});

// Caregiver actions
$("copy-parent-link-btn").addEventListener("click", async () => {
  const url = `${window.location.origin}/?family=${encodeURIComponent(familyCode)}&mode=parent`;
  try {
    await navigator.clipboard.writeText(url);
    showToast(t("linkCopied"));
  } catch {
    showToast(`Parent link: ${url}`);
  }
});
$("print-report-btn").addEventListener("click", () => window.print());

$("toggle-add-med-btn").addEventListener("click", () => {
  if ($("med-form").hidden) {
    resetMedicineForm();
    $("med-form").hidden = false;
    $("med-name").focus();
  } else {
    $("med-form").hidden = true;
  }
});
$("cancel-med-btn").addEventListener("click", () => { $("med-form").hidden = true; resetMedicineForm(); });

$("med-photo-input").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    uploadedPhotoDataUrl = await resizeImageToDataUrl(file);
    $("med-photo-preview").src = uploadedPhotoDataUrl;
    $("med-photo-preview").hidden = false;
    $("med-photo-clear").hidden = false;
  } catch {
    showToast("Could not process image.");
  }
});
$("med-photo-clear").addEventListener("click", () => {
  uploadedPhotoDataUrl = null;
  $("med-photo-input").value = "";
  $("med-photo-preview").hidden = true;
  $("med-photo-clear").hidden = true;
});

$("med-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const editId = $("med-edit-id").value;
  const payload = {
    name: $("med-name").value.trim(),
    time: $("med-time").value,
    dosage: $("med-dosage").value.trim() || "1 tablet",
    mealRule: $("med-meal").value,
    pillsRemaining: Number($("med-stock").value) || 0,
    pillShape: $("med-shape").value,
    pillColor: $("med-color").value,
    pillPhoto: uploadedPhotoDataUrl,
  };
  const url = editId
    ? `/api/family/${encodeURIComponent(familyCode)}/medicines/${encodeURIComponent(editId)}`
    : `/api/family/${encodeURIComponent(familyCode)}/medicines`;
  const { ok, data } = await api(url, { method: editId ? "PATCH" : "POST", body: JSON.stringify(payload) });
  if (ok && data.family) {
    family = data.family;
    $("med-form").hidden = true;
    resetMedicineForm();
    showToast(t("saved"));
    renderAll();
  } else {
    showToast(data.error || "Could not save medicine.");
  }
});

$("profile-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { ok, data } = await api(`/api/family/${encodeURIComponent(familyCode)}/profile`, {
    method: "PATCH",
    body: JSON.stringify({
      patientName: $("prof-patient").value.trim(),
      caregiverName: $("prof-caregiver").value.trim(),
      caregiverPhone: $("prof-caregiver-phone").value.trim(),
      chemistName: $("prof-chemist").value.trim(),
      chemistPhone: $("prof-chemist-phone").value.trim(),
    }),
  });
  if (ok && data.family) {
    family = data.family;
    showToast(t("profileSaved"));
    renderAll();
  }
});

$("banner-ok").addEventListener("click", () => { $("banner").hidden = true; });
$("notify-btn").addEventListener("click", () => {
  if (!canNotify) return showToast("Notifications are not supported in this browser.");
  Promise.resolve(Notification.requestPermission()).then(refreshToggles, refreshToggles);
});
$("autosend-btn").addEventListener("click", () => {
  settings.wisprAutoSend = !settings.wisprAutoSend;
  saveSettings();
  refreshToggles();
  showToast(settings.wisprAutoSend ? "Wispr Flow auto-send enabled (hands-free)." : "Wispr Flow auto-send paused — press Enter or Ask to send.");
});
$("voice-btn").addEventListener("click", () => {
  settings.voice = !settings.voice;
  saveSettings();
  refreshToggles();
  if (!settings.voice) stopSpeaking();
});

function activeDictationBox() {
  if (mode === "parent" && $("ask-card").hidden && $("banner").hidden && $("family-switcher").hidden) {
    return $("typed-input");
  }
  if (mode === "onboarding" && $("family-switcher").hidden) {
    return $("ob-rx-text");
  }
  return null;
}

function isEditableElement(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

function focusDictationBoxIfIdle() {
  if (isEditableElement(document.activeElement)) return;
  const box = activeDictationBox();
  if (box) box.focus({ preventScroll: true });
}

// Keep Wispr Flow always armed to type into the active dictation box
window.addEventListener("focus", () => setTimeout(focusDictationBoxIfIdle, 30));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) setTimeout(focusDictationBoxIfIdle, 30);
});

// After clicking any non-input button in Parent Companion, return focus to the dictation box
document.addEventListener("click", (e) => {
  if (e.target.closest("input, textarea, select, label, #family-switcher")) return;
  setTimeout(focusDictationBoxIfIdle, 50);
});

// Capture any stray keystrokes or Wispr Flow clipboard-paste injection when no input is focused
document.addEventListener("keydown", (e) => {
  if (isEditableElement(document.activeElement)) return;
  const box = activeDictationBox();
  if (!box) return;
  const isPaste = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v";
  const isPrintable = !e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1;
  if (isPaste || isPrintable) {
    box.focus({ preventScroll: true });
  }
});

document.addEventListener("paste", (e) => {
  if (isEditableElement(document.activeElement)) return;
  const box = activeDictationBox();
  if (!box) return;
  const text = e.clipboardData?.getData("text");
  if (!text) return;
  e.preventDefault();
  box.focus({ preventScroll: true });
  box.value = box.value ? `${box.value} ${text}` : text;
  box.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertFromPaste", data: text }));
});

// Startup
$("medicine-names").append(
  ...MEDICINE_NAMES.map((value) => Object.assign(document.createElement("option"), { value })),
);
if ("speechSynthesis" in window) {
  speechSynthesis.getVoices();
}
initColorSwatches();
applyLanguage();
refreshToggles();
fetchFamily().then(() => {
  checkDueAndEscalate();
  focusDictationBoxIfIdle();
});

setInterval(() => {
  const active = document.activeElement;
  const tag = active?.tagName;
  const hasTypedText = (tag === "INPUT" || tag === "TEXTAREA") && Boolean(active.value?.trim());
  const inCaregiverForm = Boolean(active?.closest("#profile-form, #med-form, #family-switcher"));
  if (hasTypedText || inCaregiverForm || tag === "SELECT") return;
  if (!$("med-form").hidden || !$("ask-card").hidden) return;
  fetchFamily(true);
}, 5000);

setInterval(checkDueAndEscalate, 30000);
