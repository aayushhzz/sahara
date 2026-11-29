import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseReminderRequest,
  parseTakenConfirmation,
  dueStatus,
  createStore,
  MEDICINE_NAMES,
} from "../src/core.js";

function fakeStorage(initial = null) {
  const data = new Map();
  if (initial !== null) data.set("sahara.reminders", initial);
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, v),
  };
}

test("parseReminderRequest parses BP at 8:00 Hinglish", () => {
  const r = parseReminderRequest("Mujhe subah 8:00 BP ki dawai leni hai, yaad dila dena");
  assert.deepEqual(r, { ok: true, medicine: "BP", time: "08:00" });
});

test("parseReminderRequest converts 9 baje raat to 21:00", () => {
  const r = parseReminderRequest("Metformin ki dawai 9 baje raat");
  assert.equal(r.ok, true);
  assert.equal(r.medicine, "Metformin");
  assert.equal(r.time, "21:00");
});

test("parseReminderRequest handles period words and defaults", () => {
  assert.equal(parseReminderRequest("Aspirin 8 baje shaam").time, "20:00");
  assert.equal(parseReminderRequest("Calcium 2 baje dopahar").time, "14:00");
  assert.equal(parseReminderRequest("Sugar ki dawai subah").time, "08:00");
  assert.equal(parseReminderRequest("Sugar ki dawai raat").time, "21:00");
});

test("parseReminderRequest falls back to word before ki", () => {
  const r = parseReminderRequest("Dolo ki goli 7:30 subah");
  assert.deepEqual(r, { ok: true, medicine: "Dolo", time: "07:30" });
});

test("parseReminderRequest reports missing medicine or time", () => {
  assert.equal(parseReminderRequest("").ok, false);
  assert.equal(parseReminderRequest(undefined).ok, false);
  assert.equal(parseReminderRequest("8 baje subah").reason, "medicine not found");
  assert.equal(parseReminderRequest("BP ki dawai").reason, "time not found");
});

test("parseReminderRequest accepts Devanagari input", () => {
  const r = parseReminderRequest("सुबह 8:00 BP की दवा");
  assert.deepEqual(r, { ok: true, medicine: "BP", time: "08:00" });
});

test("MEDICINE_NAMES lists the known medicines", () => {
  assert.ok(MEDICINE_NAMES.includes("Paracetamol"));
  assert.equal(MEDICINE_NAMES.length, 8);
});

test("parseTakenConfirmation detects confirmations", () => {
  assert.equal(parseTakenConfirmation("maine dawai le li hai"), true);
  assert.equal(parseTakenConfirmation("ले ली"), true);
  assert.equal(parseTakenConfirmation("abhi nahi"), false);
  assert.equal(parseTakenConfirmation(""), false);
});

test("dueStatus boundaries around scheduled time S=10:00", () => {
  const r = { time: "10:00", takenAt: null, missed: false };
  const S = 600;
  assert.equal(dueStatus(r, S - 1), "upcoming");
  assert.equal(dueStatus(r, S), "due");
  assert.equal(dueStatus(r, S + 29), "due");
  assert.equal(dueStatus(r, S + 30), "missed");
});

test("dueStatus returns taken at any time once taken", () => {
  const r = { time: "10:00", takenAt: "2026-11-29T10:05:00.000Z", missed: false };
  assert.equal(dueStatus(r, 0), "taken");
  assert.equal(dueStatus(r, 600), "taken");
  assert.equal(dueStatus(r, 1000), "taken");
});

test("createStore add validates input", () => {
  const store = createStore(fakeStorage());
  assert.throws(() => store.add({ medicine: "", time: "08:00" }));
  assert.throws(() => store.add({ medicine: "BP", time: "8:00" }));
});

test("createStore add and markTaken", () => {
  const store = createStore(fakeStorage());
  const r = store.add({ medicine: "BP", time: "08:00", lang: "hi" });
  assert.equal(typeof r.id, "string");
  assert.equal(r.medicine, "BP");
  assert.equal(r.time, "08:00");
  assert.equal(r.lang, "hi");
  assert.equal(r.takenAt, null);
  assert.equal(r.missed, false);
  assert.equal(r.familyNotify, false);

  const iso = "2026-11-29T08:10:00.000Z";
  const taken = store.markTaken(r.id, iso);
  assert.equal(taken.takenAt, iso);
  assert.equal(store.markTaken("nope", iso), null);
  assert.equal(store.list().length, 1);
});

test("createStore persists and reloads through storage", () => {
  const storage = fakeStorage();
  const store = createStore(storage);
  const r = store.add({ medicine: "Sugar", time: "13:00" });
  store.markTaken(r.id, "2026-11-29T13:02:00.000Z");
  store.setFamilyNotify(r.id, true);

  const reloaded = createStore(storage).list();
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].id, r.id);
  assert.equal(reloaded[0].takenAt, "2026-11-29T13:02:00.000Z");
  assert.equal(reloaded[0].familyNotify, true);
});

test("createStore tolerates invalid JSON and removes reminders", () => {
  const store = createStore(fakeStorage("{not json"));
  assert.deepEqual(store.list(), []);

  const r = store.add({ medicine: "BP", time: "08:00" });
  assert.equal(store.remove(r.id), true);
  assert.equal(store.remove(r.id), false);
  assert.deepEqual(store.list(), []);
});

test("createStore works without storage", () => {
  const store = createStore();
  const r = store.add({ medicine: "BP", time: "08:00" });
  assert.equal(store.markMissed(r.id).missed, true);
});

import {
  parseRichMedicineInput,
  parseVitalsInput,
  isDoubleDose,
  computeAdherenceStats,
  buildWhatsAppDigest,
  buildRefillMessage,
} from "../src/core.js";

test("parseRichMedicineInput extracts meal rules and dosage from dictated sentences", () => {
  const r1 = parseRichMedicineInput("Mujhe subah 8 baje BP ki dawai 5mg khane ke baad leni hai.");
  assert.equal(r1.ok, true);
  assert.equal(r1.medicine, "BP");
  assert.equal(r1.time, "08:00");
  assert.equal(r1.mealRule, "after_food");
  assert.equal(r1.dosage, "5mg");

  const r2 = parseRichMedicineInput("Thyroid 7:00 AM empty stomach");
  assert.equal(r2.ok, true);
  assert.equal(r2.mealRule, "empty_stomach");
});

test("parseVitalsInput extracts BP, sugar, and Hinglish symptoms", () => {
  const v = parseVitalsInput("Aaj BP 134 by 86 hai aur sugar 142, thoda chakkar aa raha hai");
  assert.equal(v.ok, true);
  assert.equal(v.bpSystolic, 134);
  assert.equal(v.bpDiastolic, 86);
  assert.equal(v.sugarMgDl, 142);
  assert.equal(v.feeling, "unwell");
  assert.deepEqual(v.symptoms, ["dizzy"]);

  const okFeel = parseVitalsInput("Main aaj theek hoon");
  assert.equal(okFeel.ok, true);
  assert.equal(okFeel.feeling, "good");

  assert.equal(parseVitalsInput("hello world").ok, false);
});

test("isDoubleDose detects same-day taken dose", () => {
  const logs = [
    { medicineId: "m1", date: "2026-11-29", status: "taken", takenAt: "2026-11-29T08:05:00.000Z" },
  ];
  assert.ok(isDoubleDose(logs, "m1", "2026-11-29"));
  assert.equal(isDoubleDose(logs, "m1", "2026-11-28"), null);
  assert.equal(isDoubleDose(logs, "m2", "2026-11-29"), null);
});

test("computeAdherenceStats calculates 7-day adherence, streak, and low stock", () => {
  const fam = {
    patientName: "Maa",
    medicines: [
      { id: "m1", name: "BP", time: "08:00", pillsRemaining: 3, lowStockThreshold: 5 },
      { id: "m2", name: "Sugar", time: "20:00", pillsRemaining: 20, lowStockThreshold: 5 },
    ],
    doseLogs: [
      { medicineId: "m1", date: "2026-11-29", status: "taken" },
      { medicineId: "m2", date: "2026-11-29", status: "taken" },
      { medicineId: "m1", date: "2026-11-28", status: "taken" },
      { medicineId: "m2", date: "2026-11-28", status: "taken" },
    ],
  };
  const stats = computeAdherenceStats(fam, "2026-11-29", 2);
  assert.equal(stats.todayTaken, 2);
  assert.equal(stats.todayTotal, 2);
  assert.equal(stats.adherencePct, 100);
  assert.equal(stats.streakDays, 2);
  assert.equal(stats.lowStockCount, 1);
});

test("buildWhatsAppDigest and buildRefillMessage include key details", () => {
  const fam = {
    patientName: "Maa",
    chemistName: "Sharma Medical",
    medicines: [{ id: "m1", name: "Amlodipine", time: "08:00", dosage: "5mg", pillsRemaining: 3, lowStockThreshold: 5 }],
    doseLogs: [{ medicineId: "m1", date: "2026-11-29", status: "taken" }],
    vitals: [{ bpSystolic: 130, bpDiastolic: 82, sugarMgDl: 115 }],
  };
  const digest = buildWhatsAppDigest(fam, "2026-11-29", "en");
  assert.ok(digest.includes("Maa"));
  assert.ok(digest.includes("BP 130/82"));
  assert.ok(digest.includes("Amlodipine"));

  const refill = buildRefillMessage(fam, fam.medicines[0], "hi");
  assert.ok(refill.includes("Sharma Medical"));
  assert.ok(refill.includes("Amlodipine"));
});

import { converseWithSahara } from "../src/core.js";

test("converseWithSahara answers 'which medicines are pending today' accurately", () => {
  const fam = {
    patientName: "Maa",
    chemistName: "Sharma Medical",
    medicines: [
      { id: "m1", name: "Thyronorm (Thyroid)", time: "07:00", mealRule: "empty_stomach", pillsRemaining: 18, lowStockThreshold: 5 },
      { id: "m2", name: "Amlodipine (BP)", time: "08:30", mealRule: "after_food", pillsRemaining: 4, lowStockThreshold: 5 },
      { id: "m3", name: "Metformin (Sugar)", time: "20:30", mealRule: "after_food", pillsRemaining: 14, lowStockThreshold: 5 },
    ],
    doseLogs: [
      { medicineId: "m1", date: "2026-11-29", status: "taken", takenAt: "2026-11-29T07:08:00.000Z" },
    ],
    vitals: [{ bpSystolic: 132, bpDiastolic: 84, sugarMgDl: 118 }],
  };

  const pendingEn = converseWithSahara("which medicines are pending today?", fam, "2026-11-29", 600, "en");
  assert.equal(pendingEn.intent, "query_pending");
  assert.equal(pendingEn.pendingCount, 2);
  assert.ok(pendingEn.spokenText.includes("Amlodipine"));
  assert.ok(pendingEn.spokenText.includes("Metformin"));
  assert.ok(!pendingEn.spokenText.includes("Thyronorm"));

  const pendingHi = converseWithSahara("aaj kaunsi dawai bachi hai?", fam, "2026-11-29", 600, "hi");
  assert.equal(pendingHi.intent, "query_pending");
  assert.ok(pendingHi.spokenText.includes("Amlodipine"));

  const takenCheck = converseWithSahara("did I take my Thyroid medicine?", fam, "2026-11-29", 600, "en");
  assert.equal(takenCheck.intent, "query_taken");
  assert.ok(takenCheck.spokenText.toLowerCase().includes("already took"));

  const markTaken = converseWithSahara("I took my BP pill", fam, "2026-11-29", 600, "en");
  assert.equal(markTaken.intent, "take_dose");
  assert.equal(markTaken.medicine.id, "m2");

  const stock = converseWithSahara("any refills needed?", fam, "2026-11-29", 600, "en");
  assert.equal(stock.intent, "query_stock");
  assert.ok(stock.spokenText.includes("Amlodipine"));

  const summary = converseWithSahara("what was my last BP?", fam, "2026-11-29", 600, "en");
  assert.equal(summary.intent, "query_summary");
  assert.ok(summary.spokenText.includes("132 over 84"));
});

import { parsePrescriptionText, SAMPLE_PRESCRIPTION_TEXT } from "../src/core.js";

test("parsePrescriptionText extracts patient, vitals, 1-0-1 schedules, meal rules, and stock", () => {
  const res = parsePrescriptionText(SAMPLE_PRESCRIPTION_TEXT);
  assert.equal(res.ok, true);
  assert.equal(res.patientName, "Mrs. Sunita Sharma");
  assert.equal(res.vitals.bpSystolic, 138);
  assert.equal(res.vitals.bpDiastolic, 86);
  assert.equal(res.vitals.sugarMgDl, 128);
  assert.deepEqual(res.vitals.symptoms, ["dizzy"]);
  // 1-0-0 Thyronorm (1) + OD Amlodipine (1) + 1-0-1 Metformin (2) + HS Ecosprin (1) = 5 doses
  assert.equal(res.medicines.length, 5);
  assert.equal(res.medicines[0].time, "07:00");
  assert.equal(res.medicines[0].mealRule, "empty_stomach");
  assert.equal(res.medicines[1].pillsRemaining, 4);
});
