export const MEDICINE_NAMES = [
  "BP",
  "Sugar",
  "Metformin",
  "Amlodipine",
  "Thyroid",
  "Calcium",
  "Aspirin",
  "Paracetamol",
];

export const MEAL_RULES = ["after_food", "before_food", "empty_stomach", "any"];
export const PILL_SHAPES = ["round", "oval", "capsule", "square"];
export const PILL_COLORS = [
  { id: "white", hex: "#f3f4f6", labelHi: "Safed", labelEn: "White" },
  { id: "pink", hex: "#f4a6b8", labelHi: "Gulabi", labelEn: "Pink" },
  { id: "yellow", hex: "#f6d365", labelHi: "Peela", labelEn: "Yellow" },
  { id: "blue", hex: "#7db9f5", labelHi: "Neela", labelEn: "Blue" },
  { id: "green", hex: "#7fd4a1", labelHi: "Hara", labelEn: "Green" },
  { id: "orange", hex: "#f5a26f", labelHi: "Narangi", labelEn: "Orange" },
];

const STORAGE_KEY = "sahara.reminders";

// Devanagari and English words mapped to the canonical Latin form.
const WORD_MAP = {
  सुबह: "subah",
  दोपहर: "dopahar",
  शाम: "shaam",
  रात: "raat",
  दवा: "dawai",
  दवाई: "dawai",
  बजे: "baje",
  की: "ki",
  का: "ka",
  के: "ke",
  नहीं: "nahi",
  morning: "subah",
  afternoon: "dopahar",
  evening: "shaam",
  night: "raat",
  oclock: "baje",
  "o'clock": "baje",
  "o’clock": "baje",
};

// Period word -> canonical period
const PERIOD_OF = {
  subah: "subah",
  am: "subah",
  dopahar: "dopahar",
  shaam: "shaam",
  pm: "shaam",
  raat: "raat",
};

const PERIOD_DEFAULT_HOUR = { subah: 8, dopahar: 13, shaam: 19, raat: 21 };
const BAJE = new Set(["baje"]);
const KI_WORDS = new Set(["ki", "ka", "ke"]);

const own = (obj, key) => Object.hasOwn(obj, key);

function tokenize(text) {
  return String(text)
    .toLowerCase()
    .replace(/a\.m\./g, " am ")
    .replace(/p\.m\./g, " pm ")
    .replace(/[^\p{L}\p{M}\p{N}:’']+/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => {
      const plain = t.replace(/[’']/g, "");
      if (own(WORD_MAP, t)) return WORD_MAP[t];
      if (own(WORD_MAP, plain)) return WORD_MAP[plain];
      return plain;
    });
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function isTimeOrNoise(token) {
  return (
    /^\d+(:\d+)?$/.test(token) ||
    own(PERIOD_OF, token) ||
    BAJE.has(token) ||
    KI_WORDS.has(token)
  );
}

function findMedicine(tokens) {
  const known = new Map(MEDICINE_NAMES.map((n) => [n.toLowerCase(), n]));
  for (const t of tokens) {
    if (known.has(t)) return known.get(t);
  }
  for (let i = 1; i < tokens.length; i++) {
    if (KI_WORDS.has(tokens[i])) {
      const candidate = tokens[i - 1];
      if (candidate && !isTimeOrNoise(candidate) && candidate !== "dawai" && candidate !== "goli") {
        return candidate.charAt(0).toUpperCase() + candidate.slice(1);
      }
    }
  }
  return null;
}

function findTime(tokens) {
  let hour = null;
  let minute = 0;
  let period = null;

  for (const t of tokens) {
    if (!period && own(PERIOD_OF, t)) period = PERIOD_OF[t];
  }

  for (let i = 0; i < tokens.length; i++) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(tokens[i]);
    if (m) {
      hour = Number(m[1]);
      minute = Number(m[2]);
      break;
    }
    const next = tokens[i + 1];
    if (/^\d{1,2}$/.test(tokens[i]) && (BAJE.has(next) || own(PERIOD_OF, next))) {
      hour = Number(tokens[i]);
      break;
    }
  }

  if (hour === null) {
    if (!period) return null;
    return `${pad2(PERIOD_DEFAULT_HOUR[period])}:00`;
  }
  if (hour > 23 || minute > 59) return null;

  if (period === "subah" && hour === 12) hour = 0;
  else if ((period === "shaam" || period === "raat") && hour < 12) hour += 12;
  else if (period === "dopahar" && hour >= 1 && hour < 12) hour += 12;

  return `${pad2(hour)}:${pad2(minute)}`;
}

export function parseReminderRequest(text) {
  if (typeof text !== "string") return { ok: false, reason: "medicine not found" };
  const tokens = tokenize(text);
  const medicine = findMedicine(tokens);
  if (!medicine) return { ok: false, reason: "medicine not found" };
  const time = findTime(tokens);
  if (!time) return { ok: false, reason: "time not found" };
  return { ok: true, medicine, time };
}

export function parseRichMedicineInput(text) {
  const base = parseReminderRequest(text);
  if (!base.ok) return base;
  const lower = String(text).toLowerCase();

  let mealRule = "after_food";
  if (/empty stomach|khali pet|खाली पेट/.test(lower)) {
    mealRule = "empty_stomach";
  } else if (/before food|before meal|khane se pehle|खाने से पहले/.test(lower)) {
    mealRule = "before_food";
  } else if (/after food|after meal|khane ke baad|खाने के बाद/.test(lower)) {
    mealRule = "after_food";
  } else {
    mealRule = "any";
  }

  const doseMatch = lower.match(/\b(\d+(?:\.\d+)?\s*(?:mg|ml|tablet|tablets|goli|capsule|capsules))\b/);
  const dosage = doseMatch ? doseMatch[1] : "1 tablet";

  return { ok: true, medicine: base.medicine, time: base.time, mealRule, dosage };
}

export function parseVitalsInput(text) {
  if (typeof text !== "string" || !text.trim()) {
    return { ok: false, reason: "empty input" };
  }
  const lower = text.toLowerCase();

  let bpSystolic = null;
  let bpDiastolic = null;
  const bpMatch = lower.match(/(?:bp|blood pressure|बीपी)?\s*(\d{2,3})\s*(?:\/|by|over|-)\s*(\d{2,3})/);
  if (bpMatch) {
    const sys = Number(bpMatch[1]);
    const dia = Number(bpMatch[2]);
    if (sys >= 70 && sys <= 260 && dia >= 40 && dia <= 160) {
      bpSystolic = sys;
      bpDiastolic = dia;
    }
  }

  let sugarMgDl = null;
  const sugarMatch = lower.match(/(?:sugar|glucose|शुगर)\s*(?:is|hai|:|=)?\s*(\d{2,3})/);
  if (sugarMatch) {
    const val = Number(sugarMatch[1]);
    if (val >= 40 && val <= 600) sugarMgDl = val;
  }

  const symptoms = [];
  if (/chakkar|dizz|चक्कर/.test(lower)) symptoms.push("dizzy");
  if (/thakaan|thakan|tired|weak|कमजोरी|थकान/.test(lower)) symptoms.push("tired");
  if (/sar dard|sir dard|headache|सिर दर्द/.test(lower)) symptoms.push("headache");
  if (/pet dard|stomach\s*(?:ache|pain|upset)|nausea|नॉजिया|उल्टी/.test(lower)) symptoms.push("stomach");

  let feeling = "good";
  if (symptoms.length > 0 || /bura|not well|unwell|kharab|तबीयत खराब/.test(lower)) {
    feeling = "unwell";
  } else if (/theek|fine|good|accha|अच्छा|ठीक/.test(lower)) {
    feeling = "good";
  }

  if (bpSystolic === null && sugarMgDl === null && symptoms.length === 0 && !/theek|fine|good|accha|अच्छा|ठीक/.test(lower)) {
    return { ok: false, reason: "no vitals or feeling detected" };
  }

  return { ok: true, bpSystolic, bpDiastolic, sugarMgDl, feeling, symptoms };
}

export function parseTakenConfirmation(text) {
  if (typeof text !== "string") return false;
  const lower = text.toLowerCase();
  const phrases = [
    "le li",
    "li hai",
    "le liya",
    "khaa li",
    "kha li",
    "khala",
    "taken",
    "done",
    "maine le",
    "ले ली",
    "ले लिया",
    "खा ली",
    "खा लिया",
  ];
  return phrases.some((p) => lower.includes(p));
}

export function isDeclineFamilyNotify(text) {
  if (typeof text !== "string") return false;
  const words = new Set(["nahi", "mat", "no", "mana", "नहीं"]);
  return tokenize(text).some((t) => words.has(t));
}

export function mealRuleLabel(rule, lang = "hi") {
  const map = {
    hi: {
      after_food: "खाने के बाद",
      before_food: "खाने से पहले",
      empty_stomach: "खाली पेट",
      any: "कभी भी",
    },
    en: {
      after_food: "After food",
      before_food: "Before food",
      empty_stomach: "Empty stomach",
      any: "Anytime",
    },
  };
  return (map[lang] || map.en)[rule] || (map[lang] || map.en).any;
}

export function speechLine(reminder, lang) {
  const name = reminder.medicine || reminder.name;
  const [hh, mm] = reminder.time.split(":").map(Number);
  const mealCue = reminder.mealRule && reminder.mealRule !== "any"
    ? (lang === "hi" ? ` (${mealRuleLabel(reminder.mealRule, "hi")})` : ` (${mealRuleLabel(reminder.mealRule, "en")})`)
    : "";
  if (lang === "hi") {
    return `नमस्ते, ${hh} बजे ${name} की दवा${mealCue} लेने का समय है। कृपया ले लीजिए।`;
  }
  const suffix = hh < 12 ? "AM" : "PM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  const clock = mm === 0 ? `${h12} ${suffix}` : `${h12}:${pad2(mm)} ${suffix}`;
  return `Hello, it is time for your ${name}${mealCue} at ${clock}. Please take it now.`;
}

export function dueStatus(reminder, nowMinutes) {
  if (reminder.takenAt) return "taken";
  const [hh, mm] = reminder.time.split(":").map(Number);
  const s = hh * 60 + mm;
  if (nowMinutes < s) return "upcoming";
  if (nowMinutes < s + 30) return "due";
  return "missed";
}

export function isDoubleDose(doseLogs, medicineId, dateStr) {
  if (!Array.isArray(doseLogs)) return null;
  const match = doseLogs.find(
    (log) => log.medicineId === medicineId && log.date === dateStr && log.status === "taken",
  );
  return match || null;
}

export function shiftDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function computeAdherenceStats(family, todayDateStr, days = 7) {
  const medicines = (family?.medicines || []).filter((m) => m.active !== false);
  const doseLogs = family?.doseLogs || [];

  const dates = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    dates.push(shiftDateStr(todayDateStr, -i));
  }

  const takenSet = new Set(
    doseLogs
      .filter((l) => l.status === "taken")
      .map((l) => `${l.date}|${l.medicineId}`),
  );

  let todayTaken = 0;
  for (const med of medicines) {
    if (takenSet.has(`${todayDateStr}|${med.id}`)) todayTaken += 1;
  }

  let totalScheduled = 0;
  let totalTaken = 0;
  const missedByPeriod = { morning: 0, afternoon: 0, evening: 0 };

  const perMedicine = medicines.map((med) => {
    let medTaken = 0;
    let medExpected = 0;
    const hour = Number((med.time || "08:00").split(":")[0]);
    const period = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";

    for (const dt of dates) {
      medExpected += 1;
      totalScheduled += 1;
      if (takenSet.has(`${dt}|${med.id}`)) {
        medTaken += 1;
        totalTaken += 1;
      } else if (dt !== todayDateStr) {
        missedByPeriod[period] += 1;
      }
    }
    return {
      id: med.id,
      name: med.name,
      time: med.time,
      dosage: med.dosage || "1 tablet",
      mealRule: med.mealRule || "any",
      pillsRemaining: Number(med.pillsRemaining ?? 0),
      lowStockThreshold: Number(med.lowStockThreshold ?? 5),
      takenCount: medTaken,
      expectedCount: medExpected,
      adherencePct: medExpected > 0 ? Math.round((medTaken / medExpected) * 100) : 0,
    };
  });

  // Streak: consecutive days ending today (or yesterday if today not complete yet) with 100% taken
  let streakDays = 0;
  if (medicines.length > 0) {
    const startOffset = todayTaken === medicines.length ? 0 : -1;
    for (let offset = startOffset; offset >= -30; offset -= 1) {
      const dt = shiftDateStr(todayDateStr, offset);
      const allTaken = medicines.every((med) => takenSet.has(`${dt}|${med.id}`));
      if (allTaken) streakDays += 1;
      else break;
    }
  }

  const adherencePct = totalScheduled > 0 ? Math.round((totalTaken / totalScheduled) * 100) : 0;

  let topMissedPeriod = null;
  let maxMissed = 0;
  for (const [period, count] of Object.entries(missedByPeriod)) {
    if (count > maxMissed) {
      maxMissed = count;
      topMissedPeriod = period;
    }
  }

  const lowStockMedicines = medicines.filter(
    (m) => Number(m.pillsRemaining ?? 0) <= Number(m.lowStockThreshold ?? 5),
  );

  return {
    todayTaken,
    todayTotal: medicines.length,
    adherencePct,
    totalTaken,
    totalScheduled,
    streakDays,
    perMedicine,
    topMissedPeriod,
    lowStockCount: lowStockMedicines.length,
    lowStockMedicines,
  };
}

export function buildWhatsAppDigest(family, todayDateStr, lang = "en") {
  const stats = computeAdherenceStats(family, todayDateStr, 7);
  const latestVital = (family.vitals || [])[0] || null;
  const lines = [];

  if (lang === "hi") {
    lines.push(`*SAHARA Parivaar Report — ${family.patientName}* (${todayDateStr})`);
    lines.push(`Aaj ki dawaiyan: ${stats.todayTaken}/${stats.todayTotal} le li gayi`);
    lines.push(`7-din ka adherence: ${stats.adherencePct}% | Streak: ${stats.streakDays} din`);
  } else {
    lines.push(`*SAHARA Family Summary — ${family.patientName}* (${todayDateStr})`);
    lines.push(`Today's doses: ${stats.todayTaken}/${stats.todayTotal} taken`);
    lines.push(`7-day adherence: ${stats.adherencePct}% | Streak: ${stats.streakDays} days`);
  }

  if (latestVital) {
    const parts = [];
    if (latestVital.bpSystolic && latestVital.bpDiastolic) {
      parts.push(`BP ${latestVital.bpSystolic}/${latestVital.bpDiastolic}`);
    }
    if (latestVital.sugarMgDl) parts.push(`Sugar ${latestVital.sugarMgDl} mg/dL`);
    if (parts.length) lines.push(`Latest vitals: ${parts.join(", ")}`);
  }

  if (stats.lowStockMedicines.length > 0) {
    const names = stats.lowStockMedicines
      .map((m) => `${m.name} (${m.pillsRemaining} left)`)
      .join(", ");
    lines.push(`Low stock alert: ${names}`);
  }

  return lines.join("\n");
}

export function buildRefillMessage(family, medicine, lang = "en") {
  const chemist = family.chemistName || "Pharmacy";
  if (lang === "hi") {
    return `Namaste ${chemist}, ${family.patientName} ke liye ${medicine.name} (${medicine.dosage || "1 strip"}) ki dawai khatam hone wali hai (${medicine.pillsRemaining} goli bachi hain). Kripya refill bhej dijiye.`;
  }
  return `Hello ${chemist}, we need a refill for ${family.patientName}: ${medicine.name} (${medicine.dosage || "1 strip"}). Only ${medicine.pillsRemaining} pills remaining. Please confirm availability.`;
}

export function pillSvgMarkup(shape = "round", color = "#f4a6b8") {
  const safeColor = /^#[0-9a-fA-F]{3,6}$/.test(color) ? color : "#f4a6b8";
  if (shape === "capsule") {
    return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true"><rect x="10" y="20" width="44" height="24" rx="12" fill="${safeColor}" stroke="#222" stroke-width="2.5"/><path d="M32 20h10a12 12 0 0 1 0 24H32z" fill="#ffffff" fill-opacity="0.55" stroke="#222" stroke-width="2.5"/></svg>`;
  }
  if (shape === "oval") {
    return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true"><ellipse cx="32" cy="32" rx="22" ry="14" fill="${safeColor}" stroke="#222" stroke-width="2.5"/><line x1="32" y1="18" x2="32" y2="46" stroke="#222" stroke-width="2"/></svg>`;
  }
  if (shape === "square") {
    return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true"><rect x="14" y="14" width="36" height="36" rx="8" fill="${safeColor}" stroke="#222" stroke-width="2.5"/><line x1="14" y1="32" x2="50" y2="32" stroke="#222" stroke-width="2"/></svg>`;
  }
  return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true"><circle cx="32" cy="32" r="20" fill="${safeColor}" stroke="#222" stroke-width="2.5"/><line x1="14" y1="32" x2="50" y2="32" stroke="#222" stroke-width="2"/></svg>`;
}

export function createStore(storage) {
  const backing = storage ?? (() => {
    const map = new Map();
    return {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
    };
  })();

  let reminders = [];
  try {
    const parsed = JSON.parse(backing.getItem(STORAGE_KEY) ?? "null");
    if (Array.isArray(parsed)) reminders = parsed;
  } catch {
    reminders = [];
  }

  const persist = () => backing.setItem(STORAGE_KEY, JSON.stringify(reminders));
  const copy = (r) => (r ? { ...r } : null);
  const find = (id) => reminders.find((r) => r.id === id);

  return {
    add({ medicine, time, lang } = {}) {
      if (typeof medicine !== "string" || medicine.trim() === "") {
        throw new Error("medicine is required");
      }
      if (typeof time !== "string" || !/^\d{2}:\d{2}$/.test(time)) {
        throw new Error("time must be HH:MM");
      }
      const reminder = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        medicine: medicine.trim(),
        time,
        lang: lang || "en",
        takenAt: null,
        missed: false,
        familyNotify: false,
        createdAt: new Date().toISOString(),
      };
      reminders.push(reminder);
      persist();
      return copy(reminder);
    },

    list() {
      return reminders.map(copy);
    },

    markTaken(id, isoNow = new Date().toISOString()) {
      const r = find(id);
      if (!r) return null;
      r.takenAt = isoNow;
      persist();
      return copy(r);
    },

    markMissed(id) {
      const r = find(id);
      if (!r) return null;
      r.missed = true;
      persist();
      return copy(r);
    },

    setFamilyNotify(id, flag) {
      const r = find(id);
      if (!r) return null;
      r.familyNotify = Boolean(flag);
      persist();
      return copy(r);
    },

    remove(id) {
      const before = reminders.length;
      reminders = reminders.filter((r) => r.id !== id);
      if (reminders.length === before) return false;
      persist();
      return true;
    },
  };
}

function matchMedicineInText(text, medicines) {
  const lower = String(text || "").toLowerCase();
  for (const med of medicines || []) {
    const full = med.name.toLowerCase();
    if (lower.includes(full)) return med;
    // Match individual meaningful words inside med.name like "bp", "amlodipine", "metformin", "sugar", "thyroid", "thyronorm"
    const parts = full.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
    if (parts.some((p) => new RegExp(`\\b${p}\\b`, "i").test(lower))) {
      return med;
    }
  }
  return null;
}

function formatClock12(hhmm) {
  const [hh, mm] = String(hhmm || "08:00").split(":").map(Number);
  const suffix = hh < 12 ? "AM" : "PM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return mm === 0 ? `${h12} ${suffix}` : `${h12}:${String(mm).padStart(2, "0")} ${suffix}`;
}

function formatIsoClock(iso) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const hh = dt.getHours();
  const mm = dt.getMinutes();
  const suffix = hh < 12 ? "AM" : "PM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${suffix}`;
}

export function converseWithSahara(text, family, todayDateStr, nowMin, lang = "en") {
  const raw = String(text || "").trim();
  if (!raw) {
    return {
      intent: "empty",
      spokenText: lang === "hi"
        ? "Main sun rahi hoon. Aap pooch sakte hain ki aaj kaunsi dawai bachi hai, ya nayi dawai jod sakte hain."
        : "I'm listening. You can ask which medicines are pending today, mark a dose taken, or log your BP and sugar.",
    };
  }

  const lower = raw.toLowerCase();
  const meds = [...(family?.medicines || [])].sort((a, b) => a.time.localeCompare(b.time));
  const doseLogs = family?.doseLogs || [];
  const patient = family?.patientName || (lang === "hi" ? "ji" : "there");

  const pending = [];
  const taken = [];
  for (const med of meds) {
    const log = isDoubleDose(doseLogs, med.id, todayDateStr);
    if (log) taken.push({ med, log });
    else pending.push({ med, status: dueStatus({ time: med.time, takenAt: null }, nowMin) });
  }

  const mentionedMed = matchMedicineInText(raw, meds);

  // 1. Query: Pending / Remaining / Next / Today's schedule
  if (
    /\b(pending|left|remaining|baaki|baki|bachi|bacha|next|upcoming|due|missed|schedule|todo|to take|kaunsi dawai|konsi dawai|which medicine|what medicine)\b/.test(lower) &&
    !/\b(stock|refill|pills? left|goli bachi|kitni goli)\b/.test(lower)
  ) {
    if (meds.length === 0) {
      return {
        intent: "query_pending",
        spokenText: lang === "hi"
          ? "Abhi koi bhi dawai schedule nahi hai. Aap bolkar nayi dawai jod sakte hain."
          : "You don't have any medicines scheduled yet. Just tell me a medicine name and time to add one.",
      };
    }
    if (pending.length === 0) {
      return {
        intent: "query_pending",
        spokenText: lang === "hi"
          ? `Bahut badhiya ${patient}! Aaj ki sabhi ${taken.length} dawaiyan le li gayi hain. Koi dawai baaki nahi hai.`
          : `Wonderful news! All ${taken.length} of your medicines for today are already taken. Nothing is pending.`,
      };
    }
    const items = pending.map(({ med, status }) => {
      const meal = mealRuleLabel(med.mealRule, lang);
      if (lang === "hi") {
        const tag = status === "missed" ? "chhut gayi hai" : status === "due" ? "abhi leni hai" : `${med.time} baje`;
        return `${med.name}, ${tag}, ${meal}`;
      }
      const tag = status === "missed" ? `overdue from ${formatClock12(med.time)}` : status === "due" ? "due right now" : `at ${formatClock12(med.time)}`;
      return `${med.name} ${tag}, ${meal.toLowerCase()}`;
    });
    return {
      intent: "query_pending",
      pendingCount: pending.length,
      spokenText: lang === "hi"
        ? `Aaj ${pending.length} dawaiyan baaki hain: ${items.join(". ")}.`
        : `You have ${pending.length} ${pending.length === 1 ? "medicine" : "medicines"} pending today: ${items.join("; ")}.`,
    };
  }

  // 2. Query: Did I take X? / What have I taken today?
  if (
    /\b(did i take|have i taken|already taken|le li kya|liya kya|what have i taken|kaunsi le li)\b/.test(lower)
  ) {
    if (mentionedMed) {
      const log = isDoubleDose(doseLogs, mentionedMed.id, todayDateStr);
      if (log) {
        const at = formatIsoClock(log.takenAt) || formatClock12(mentionedMed.time);
        return {
          intent: "query_taken",
          spokenText: lang === "hi"
            ? `Haan, aapne ${mentionedMed.name} aaj ${at} par le li hai. Dobara mat lijiye.`
            : `Yes, you already took ${mentionedMed.name} today at ${at}. Please do not take another dose.`,
        };
      }
      return {
        intent: "query_taken",
        spokenText: lang === "hi"
          ? `Nahi, ${mentionedMed.name} abhi baaki hai. Iska samay ${mentionedMed.time} baje hai.`
          : `No, you haven't taken ${mentionedMed.name} yet. It is scheduled for ${formatClock12(mentionedMed.time)}.`,
      };
    }
    if (taken.length === 0) {
      return {
        intent: "query_taken",
        spokenText: lang === "hi"
          ? "Aaj abhi tak koi dawai taken mark nahi hui hai."
          : "You haven't marked any medicines as taken yet today.",
      };
    }
    const list = taken.map(({ med, log }) => `${med.name} at ${formatIsoClock(log.takenAt) || formatClock12(med.time)}`);
    return {
      intent: "query_taken",
      spokenText: lang === "hi"
        ? `Aaj aapne ${taken.length} dawaiyan le li hain: ${taken.map((x) => x.med.name).join(", ")}.`
        : `Today you have taken ${taken.length} ${taken.length === 1 ? "medicine" : "medicines"}: ${list.join(", ")}.`,
    };
  }

  // 3. Action: Conversational Mark Taken ("I took my BP medicine", "maine Amlodipine le li")
  if (parseTakenConfirmation(raw) || /\b(i took|just took|took my|had my|finished my)\b/.test(lower)) {
    if (mentionedMed) {
      const log = isDoubleDose(doseLogs, mentionedMed.id, todayDateStr);
      if (log) {
        const at = formatIsoClock(log.takenAt) || formatClock12(mentionedMed.time);
        return {
          intent: "double_dose_guard",
          spokenText: lang === "hi"
            ? `Rukiye! Aapne ${mentionedMed.name} aaj ${at} par pehle hi le li hai. Dobara mat lijiye.`
            : `Hold on! You already took ${mentionedMed.name} today at ${at}. Please do not take it twice.`,
        };
      }
      return {
        intent: "take_dose",
        medicine: mentionedMed,
        spokenText: lang === "hi"
          ? `Shabash! Maine ${mentionedMed.name} ko taken mark kar diya hai.`
          : `Great job! I've marked ${mentionedMed.name} as taken for today.`,
      };
    }
    if (pending.length === 1) {
      return {
        intent: "take_dose",
        medicine: pending[0].med,
        spokenText: lang === "hi"
          ? `Shabash! Maine ${pending[0].med.name} ko taken mark kar diya hai.`
          : `Great job! I've marked ${pending[0].med.name} as taken for today.`,
      };
    }
    if (pending.length > 1) {
      return {
        intent: "clarify_take",
        spokenText: lang === "hi"
          ? `Aapne kaunsi dawai li hai? Abhi ${pending.map((p) => p.med.name).join(" aur ")} baaki hain.`
          : `Which medicine did you just take? You still have ${pending.map((p) => p.med.name).join(" and ")} pending.`,
      };
    }
  }

  // 4. Query: Stock / Refill / Pills remaining
  if (/\b(stock|refills?|low|pills? left|goli bachi|kitni goli|khatam|chemist|pharmacy)\b/.test(lower)) {
    if (mentionedMed) {
      return {
        intent: "query_stock",
        spokenText: lang === "hi"
          ? `${mentionedMed.name} ki ${mentionedMed.pillsRemaining} goliyan bachi hain.`
          : `You have ${mentionedMed.pillsRemaining} pills remaining for ${mentionedMed.name}.`,
      };
    }
    const low = meds.filter((m) => Number(m.pillsRemaining) <= Number(m.lowStockThreshold ?? 5));
    if (low.length > 0) {
      const desc = low.map((m) => `${m.name} (${m.pillsRemaining} left)`).join(", ");
      const chemist = family?.chemistName ? ` from ${family.chemistName}` : "";
      return {
        intent: "query_stock",
        spokenText: lang === "hi"
          ? `Dhyan dein: ${low.map((m) => `${m.name} ki sirf ${m.pillsRemaining} goli bachi hain`).join(", ")}. Refill mangwa lijiye.`
          : `Heads up: ${desc}. You should reorder a refill${chemist} soon.`,
      };
    }
    return {
      intent: "query_stock",
      spokenText: lang === "hi"
        ? "Sabhi dawaiyon ka stock theek hai. Abhi refill ki zaroorat nahi hai."
        : "All your medicines have plenty of stock right now. No refills needed yet.",
    };
  }

  // 5. Query: Vitals / Adherence / Health summary
  if (/\b(last bp|my bp|last sugar|my sugar|adherence|streak|report|summary|health|kaisa tha|vitals)\b/.test(lower) && !/\d{2,3}/.test(lower)) {
    const stats = computeAdherenceStats(family, todayDateStr, 7);
    const latest = (family?.vitals || [])[0];
    let vitalPart = "";
    if (latest) {
      const bp = latest.bpSystolic && latest.bpDiastolic ? `BP ${latest.bpSystolic} over ${latest.bpDiastolic}` : "";
      const sg = latest.sugarMgDl ? `sugar ${latest.sugarMgDl}` : "";
      const joined = [bp, sg].filter(Boolean).join(" and ");
      if (joined) vitalPart = lang === "hi" ? ` Aakhri check-in mein ${joined} tha.` : ` Your latest reading was ${joined}.`;
    }
    return {
      intent: "query_summary",
      spokenText: lang === "hi"
        ? `Pichhle 7 din mein aapka adherence ${stats.adherencePct} percent hai aur aaj ${stats.todayTaken} mein se ${stats.todayTotal} dawaiyan ho gayi hain.${vitalPart}`
        : `Your 7-day adherence is ${stats.adherencePct} percent with a ${stats.streakDays}-day streak. Today you've taken ${stats.todayTaken} of ${stats.todayTotal} medicines.${vitalPart}`,
    };
  }

  // 6. Log Vitals ("BP 130/80", "sugar 120", "chakkar aa raha hai")
  const vitals = parseVitalsInput(raw);
  if (vitals.ok) {
    const parts = [];
    if (vitals.bpSystolic && vitals.bpDiastolic) parts.push(`BP ${vitals.bpSystolic} over ${vitals.bpDiastolic}`);
    if (vitals.sugarMgDl) parts.push(`sugar ${vitals.sugarMgDl}`);
    if (vitals.symptoms.length) parts.push(`symptoms: ${vitals.symptoms.join(", ")}`);
    const detail = parts.length ? parts.join(", ") : (vitals.feeling === "good" ? "feeling good" : "feeling unwell");
    return {
      intent: "log_vitals",
      vitals,
      spokenText: lang === "hi"
        ? `Maine aapka health check-in save kar liya hai: ${detail}. Apna khayal rakhiye.`
        : `I've logged your health check-in: ${detail}. Your caregiver can see it on the dashboard now.`,
    };
  }

  // 7. Add a new medicine ("remind me to take Calcium at 8:30 morning after food")
  const richMed = parseRichMedicineInput(raw);
  if (richMed.ok) {
    const meal = mealRuleLabel(richMed.mealRule, lang);
    return {
      intent: "confirm_add_medicine",
      parsed: richMed,
      spokenText: lang === "hi"
        ? `Maine samajha: ${richMed.medicine}, ${richMed.time} baje, ${meal}. Kya main isko save kar doon?`
        : `I understood ${richMed.medicine} at ${formatClock12(richMed.time)}, ${meal.toLowerCase()}. Shall I save this to your schedule?`,
    };
  }

  // 8. Greeting / Help
  if (/\b(hello|hi|hey|namaste|namaskar|help|what can you do|sahara)\b/.test(lower)) {
    return {
      intent: "greeting",
      spokenText: lang === "hi"
        ? `Namaste ${patient}! Aaj ${pending.length} dawaiyan baaki hain. Aap mujhse pooch sakte hain kaunsi dawai bachi hai, BP ya sugar note kara sakte hain, ya nayi dawai jod sakte hain.`
        : `Hello ${patient}! You have ${pending.length} ${pending.length === 1 ? "medicine" : "medicines"} pending today. Ask me what's pending, tell me when you've taken a pill, or log your BP and sugar.`,
    };
  }

  return {
    intent: "fallback",
    spokenText: lang === "hi"
      ? "Main samajh nahi paayi. Aap bol sakte hain: 'Aaj kaunsi dawai bachi hai', 'Maine BP ki dawai le li', ya 'Subah 8 baje Calcium ki dawai jodo'."
      : "I didn't quite catch that. Try asking: 'Which medicines are pending today?', 'I took my BP pill', 'Any refills needed?', or 'Add Calcium at 8:30 AM after food'.",
  };
}

export const SAMPLE_PRESCRIPTION_TEXT = `Patient: Mrs. Sunita Sharma (Age 68)
Doctor: Dr. R. K. Verma (MD Cardiology, Apollo Clinic)
Vitals & Lab Report: BP 138/86 mmHg, Fasting Sugar 128 mg/dL, mild dizziness reported.

Rx:
1. Tab Thyronorm 50mcg — 1-0-0 (7:00 AM, empty stomach) — 30 tabs
2. Tab Amlodipine 5mg (BP) — OD morning after breakfast — 4 tabs remaining
3. Tab Metformin 500mg (Sugar) — 1-0-1 after food — 30 tabs
4. Tab Ecosprin 75mg — HS night after dinner — 15 tabs`;

function pickPillPreset(index) {
  const presets = [
    { pillShape: "round", pillColor: "#f3f4f6" },
    { pillShape: "round", pillColor: "#f4a6b8" },
    { pillShape: "oval", pillColor: "#7db9f5" },
    { pillShape: "capsule", pillColor: "#f6d365" },
    { pillShape: "round", pillColor: "#7fd4a1" },
    { pillShape: "square", pillColor: "#f5a26f" },
  ];
  return presets[index % presets.length];
}

function detectTimesFromLine(line) {
  const lower = line.toLowerCase();
  const times = [];

  // Indian prescription frequency notation: 1-0-1, 1-1-1, 1-0-0, 0-0-1, 0-1-0
  const dashFreq = lower.match(/\b([01])\s*-\s*([01])\s*-\s*([01])\b/);
  if (dashFreq) {
    if (dashFreq[1] === "1") times.push("08:00");
    if (dashFreq[2] === "1") times.push("13:30");
    if (dashFreq[3] === "1") times.push("20:30");
  }

  // Explicit clock time like 7:00 AM, 8:30, 9 PM
  const clockMatch = lower.match(/\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/);
  if (clockMatch) {
    let h = Number(clockMatch[1]);
    const m = Number(clockMatch[2]);
    const mer = clockMatch[3];
    if (mer === "pm" && h < 12) h += 12;
    if (mer === "am" && h === 12) h = 0;
    if (h <= 23 && m <= 59) {
      const explicit = `${pad2(h)}:${pad2(m)}`;
      if (times.length === 1) times[0] = explicit;
      else if (!times.includes(explicit)) times.unshift(explicit);
    }
  }

  if (times.length === 0) {
    if (/\b(tds|tid|thrice|3 times)\b/.test(lower)) times.push("08:00", "14:00", "20:30");
    else if (/\b(bd|bid|twice|2 times)\b/.test(lower)) times.push("08:30", "20:30");
    else if (/\b(hs|bedtime|night|dinner|raat)\b/.test(lower)) times.push("21:00");
    else if (/\b(afternoon|lunch|dopahar)\b/.test(lower)) times.push("13:30");
    else if (/\b(evening|shaam)\b/.test(lower)) times.push("19:00");
    else if (/\b(od|once|morning|breakfast|subah|empty stomach)\b/.test(lower)) times.push("08:00");
  }

  return times.length ? times : ["08:00"];
}

export function parsePrescriptionText(text) {
  const raw = String(text || "").trim();
  if (!raw) return { ok: false, error: "Empty prescription text", medicines: [], vitals: null, patientName: "" };

  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let patientName = "";
  const medicines = [];

  // Extract patient name if present
  for (const line of lines) {
    const pm = /^patient\s*(?:name)?\s*[:\-]\s*([^(\n,]+)/i.exec(line);
    if (pm) {
      patientName = pm[1].trim().slice(0, 60);
      break;
    }
  }

  // Extract vitals across the entire document (BP, Fasting Sugar, symptoms)
  const fullVitals = parseVitalsInput(raw);
  const vitals = fullVitals.ok ? fullVitals : null;

  // Parse medicine lines
  for (const line of lines) {
    // Skip obvious header/metadata lines
    if (/^(patient|doctor|dr\.|clinic|hospital|date|vitals|lab|rx\s*:?$)/i.test(line)) continue;

    // Recognize prescription line via Tab/Cap/Syp/Inj, numbered item, known medicine, or dosage/frequency cue
    const isMedLine =
      /^(?:\d+[\.\)]\s*)?(?:tab\.?|tablet|cap\.?|capsule|syp\.?|syrup|inj\.?)\s+/i.test(line) ||
      /\b(\d+(?:\.\d+)?\s*(?:mg|mcg|ml))\b/i.test(line) ||
      /\b([01]\s*-\s*[01]\s*-\s*[01]|od|bd|bid|tds|tid|hs)\b/i.test(line) ||
      MEDICINE_NAMES.some((n) => new RegExp(`\\b${n}\\b`, "i").test(line));

    if (!isMedLine) continue;

    // Clean prefix ("1. Tab ", "- Cap ")
    let cleaned = line
      .replace(/^[\-\*\•\d\.\)\s]+/, "")
      .replace(/^(?:tab\.?|tablet|cap\.?|capsule|syp\.?|syrup|inj\.?)\s+/i, "")
      .trim();

    // Extract medicine name up to separator (—, -, comma, or frequency token)
    const namePart = cleaned
      .split(/\s+[—–-]\s+|,|\b(?:od|bd|bid|tds|tid|hs|[01]-[01]-[01]|morning|night|evening|afternoon|after|before|empty)\b/i)[0]
      .trim();

    const doseMatch = line.match(/\b(\d+(?:\.\d+)?\s*(?:mg|mcg|ml|iu))\b/i);
    const dosage = doseMatch ? `1 tablet (${doseMatch[1]})` : "1 tablet";

    // Clean dosage out of name if duplicated at end
    let name = namePart.replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml|iu)\b/gi, "").replace(/\s{2,}/g, " ").trim();
    if (!name || name.length < 2) {
      const fallback = parseRichMedicineInput(line);
      if (fallback.ok) name = fallback.medicine;
    }
    if (!name || name.length < 2) continue;

    const lower = line.toLowerCase();
    let mealRule = "after_food";
    if (/empty stomach|khali pet|खाली पेट/.test(lower)) mealRule = "empty_stomach";
    else if (/before food|before meal|before breakfast|\bac\b|khane se pehle/.test(lower)) mealRule = "before_food";
    else if (/after food|after meal|after breakfast|after dinner|\bpc\b|khane ke baad/.test(lower)) mealRule = "after_food";
    else mealRule = "any";

    const stockMatch = line.match(/\b(\d{1,3})\s*(?:tabs?|tablets?|caps?|capsules?|pills?|goli)\b/i);
    const pillsRemaining = stockMatch ? Math.min(500, Number(stockMatch[1])) : 30;

    const times = detectTimesFromLine(line);
    const preset = pickPillPreset(medicines.length);

    for (let i = 0; i < times.length; i += 1) {
      const label = times.length > 1
        ? `${name} (${Number(times[i].split(":")[0]) < 12 ? "Morning" : Number(times[i].split(":")[0]) < 17 ? "Afternoon" : "Night"})`
        : name;
      medicines.push({
        name: label.slice(0, 80),
        time: times[i],
        dosage,
        mealRule,
        pillShape: preset.pillShape,
        pillColor: preset.pillColor,
        pillsRemaining,
        lowStockThreshold: 5,
      });
    }
  }

  return {
    ok: medicines.length > 0 || vitals !== null,
    patientName,
    medicines,
    vitals,
  };
}
