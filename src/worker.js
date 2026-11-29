// Cloudflare Workers entrypoint for SAHARA Family Eldercare Companion.
import {
  MEAL_RULES,
  PILL_SHAPES,
  isDoubleDose,
  dueStatus,
  shiftDateStr,
  mealRuleLabel,
  computeAdherenceStats,
  converseWithSahara,
  parsePrescriptionText,
} from "./core.js";

const MEM_FAMILIES = new Map();

function localDateStr(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeCode(code) {
  return String(code || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}

function sanitizePhone(phone) {
  return String(phone || "").replace(/[^\d]/g, "").slice(0, 15);
}

function buildDemoFamily(todayStr = localDateStr()) {
  const meds = [
    {
      id: "med-thyroid",
      name: "Thyronorm (Thyroid)",
      time: "07:00",
      dosage: "1 tablet (50mcg)",
      mealRule: "empty_stomach",
      pillShape: "round",
      pillColor: "#f3f4f6",
      pillPhoto: null,
      pillsRemaining: 18,
      lowStockThreshold: 5,
      active: true,
      createdAt: `${shiftDateStr(todayStr, -14)}T07:00:00.000Z`,
    },
    {
      id: "med-bp",
      name: "Amlodipine (BP)",
      time: "08:30",
      dosage: "1 tablet (5mg)",
      mealRule: "after_food",
      pillShape: "round",
      pillColor: "#f4a6b8",
      pillPhoto: null,
      pillsRemaining: 4,
      lowStockThreshold: 5,
      active: true,
      createdAt: `${shiftDateStr(todayStr, -14)}T08:30:00.000Z`,
    },
    {
      id: "med-sugar",
      name: "Metformin (Sugar)",
      time: "20:30",
      dosage: "1 tablet (500mg)",
      mealRule: "after_food",
      pillShape: "oval",
      pillColor: "#7db9f5",
      pillPhoto: null,
      pillsRemaining: 14,
      lowStockThreshold: 5,
      active: true,
      createdAt: `${shiftDateStr(todayStr, -14)}T20:30:00.000Z`,
    },
  ];
  const doseLogs = [];
  for (let offset = -5; offset <= -1; offset += 1) {
    const dt = shiftDateStr(todayStr, offset);
    for (const med of meds) {
      if (offset === -2 && med.id === "med-sugar") continue;
      doseLogs.push({
        id: `log-${med.id}-${dt}`,
        medicineId: med.id,
        date: dt,
        scheduledTime: med.time,
        status: "taken",
        takenAt: `${dt}T${med.time}:06.000Z`,
      });
    }
  }
  doseLogs.push({
    id: `log-med-thyroid-${todayStr}`,
    medicineId: "med-thyroid",
    date: todayStr,
    scheduledTime: "07:00",
    status: "taken",
    takenAt: `${todayStr}T07:08:00.000Z`,
  });

  return {
    code: "DEMO",
    patientName: "Maa (Kamla Devi)",
    caregiverName: "Aarav",
    caregiverPhone: "919876543210",
    chemistName: "Sharma Medical",
    chemistPhone: "919811112222",
    medicines: meds,
    doseLogs,
    vitals: [
      { id: "vit-1", recordedAt: `${todayStr}T08:40:00.000Z`, bpSystolic: 132, bpDiastolic: 84, sugarMgDl: 118, feeling: "good", symptoms: [], note: "Morning check-in" },
      { id: "vit-2", recordedAt: `${shiftDateStr(todayStr, -2)}T09:10:00.000Z`, bpSystolic: 142, bpDiastolic: 88, sugarMgDl: 136, feeling: "unwell", symptoms: ["dizzy"], note: "Mild dizziness" },
      { id: "vit-3", recordedAt: `${shiftDateStr(todayStr, -4)}T08:30:00.000Z`, bpSystolic: 128, bpDiastolic: 80, sugarMgDl: 114, feeling: "good", symptoms: [], note: "Feeling active" },
    ],
    alerts: [
      { id: "alt-low-bp", type: "low_stock", medicineId: "med-bp", date: todayStr, message: "Amlodipine (BP) has only 4 pills left. Time to reorder from Sharma Medical.", createdAt: `${todayStr}T08:35:00.000Z`, acknowledgedAt: null },
      { id: "alt-missed-sugar", type: "missed_dose", medicineId: "med-sugar", date: shiftDateStr(todayStr, -2), message: "Metformin (Sugar) at 20:30 was missed 2 days ago.", createdAt: `${shiftDateStr(todayStr, -2)}T21:05:00.000Z`, acknowledgedAt: null },
    ],
    updatedAt: new Date().toISOString(),
  };
}

async function getFamily(env, rawCode) {
  const code = normalizeCode(rawCode || "DEMO");
  if (env.SAHARA_KV) {
    const raw = await env.SAHARA_KV.get(`fam:${code}`);
    if (raw) return JSON.parse(raw);
    if (code === "DEMO") {
      const demo = buildDemoFamily();
      await env.SAHARA_KV.put("fam:DEMO", JSON.stringify(demo));
      return demo;
    }
    return null;
  }
  if (!MEM_FAMILIES.has("DEMO")) MEM_FAMILIES.set("DEMO", buildDemoFamily());
  const f = MEM_FAMILIES.get(code);
  return f ? JSON.parse(JSON.stringify(f)) : null;
}

async function saveFamily(env, fam) {
  fam.updatedAt = new Date().toISOString();
  if (env.SAHARA_KV) {
    await env.SAHARA_KV.put(`fam:${fam.code}`, JSON.stringify(fam));
  } else {
    MEM_FAMILIES.set(fam.code, JSON.parse(JSON.stringify(fam)));
  }
  return fam;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function buildContextText(family, todayStr, nowMin) {
  const stats = computeAdherenceStats(family, todayStr, 7);
  const meds = (family.medicines || []).map((m) => {
    const taken = isDoubleDose(family.doseLogs, m.id, todayStr);
    const st = taken ? "TAKEN today" : dueStatus({ time: m.time, takenAt: null }, nowMin).toUpperCase();
    return `- ${m.name} (${m.dosage}) at ${m.time}, ${mealRuleLabel(m.mealRule, "en")} | ${st} | Stock: ${m.pillsRemaining}`;
  });
  const vitals = (family.vitals || []).slice(0, 4).map((v) =>
    `- ${(v.recordedAt || "").slice(0, 10)}: BP ${v.bpSystolic || "-"}/${v.bpDiastolic || "-"}, Sugar ${v.sugarMgDl || "-"}, ${v.symptoms?.join(",") || v.feeling}`,
  );
  return `Patient: ${family.patientName} | Caregiver: ${family.caregiverName} | Chemist: ${family.chemistName || "N/A"} | Today: ${stats.todayTaken}/${stats.todayTotal} | 7d Adherence: ${stats.adherencePct}%\nMedicines:\n${meds.join("\n")}\nVitals:\n${vitals.join("\n")}`;
}

async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;

  if (method === "GET" && path === "/api/tts/status") {
    return json({ ok: false, engine: "browser-fallback" });
  }
  if (method === "POST" && path === "/api/tts") {
    return json({ ok: false, error: "Using browser speech on edge" }, 503);
  }
  if (method === "GET" && path === "/api/ai/status") {
    return json({ ok: Boolean(env.AI), engine: env.AI ? "workers-ai" : "rule-fallback" });
  }

  if (method === "POST" && path === "/api/parse-prescription") {
    const body = await readBody(request);
    if (!body.text && body.imageBase64) {
      return json({
        ok: false,
        ocrFallback: true,
        message: "Image OCR needs GEMINI_API_KEY. Paste/upload a text report or click 'Load Sample Prescription (1-Click)'.",
        medicines: [],
        vitals: null,
      });
    }
    const parsed = parsePrescriptionText(body.text || "");
    return json({ ...parsed, extractedText: body.text || "" });
  }

  if (method === "POST" && path === "/api/onboard") {
    const body = await readBody(request);
    const prefix = String(body.patientName || "FAM").replace(/[^A-Za-z]/g, "").slice(0, 4).toUpperCase() || "FAM";
    const code = `${prefix}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const todayStr = localDateStr();
    const medicines = [];
    const alerts = [];
    for (const m of Array.isArray(body.medicines) ? body.medicines : []) {
      const name = String(m.name || "").trim();
      if (!name) continue;
      const pillsRemaining = Math.max(0, Math.min(500, Number(m.pillsRemaining ?? 30)));
      const lowStockThreshold = Number(m.lowStockThreshold ?? 5);
      const med = {
        id: makeId("med"),
        name: name.slice(0, 80),
        time: /^\d{2}:\d{2}$/.test(String(m.time || "")) ? String(m.time) : "08:00",
        dosage: String(m.dosage || "1 tablet").slice(0, 60),
        mealRule: MEAL_RULES.includes(m.mealRule) ? m.mealRule : "after_food",
        pillShape: PILL_SHAPES.includes(m.pillShape) ? m.pillShape : "round",
        pillColor: /^#[0-9a-fA-F]{3,6}$/.test(String(m.pillColor || "")) ? m.pillColor : "#f4a6b8",
        pillPhoto: null,
        pillsRemaining,
        lowStockThreshold,
        active: true,
        createdAt: new Date().toISOString(),
      };
      medicines.push(med);
      if (pillsRemaining <= lowStockThreshold) {
        alerts.push({
          id: makeId("alt"),
          type: "low_stock",
          medicineId: med.id,
          date: todayStr,
          message: `${med.name} has only ${pillsRemaining} pills left. Time to reorder.`,
          createdAt: new Date().toISOString(),
          acknowledgedAt: null,
        });
      }
    }
    const vitals = [];
    if (body.vitals && (body.vitals.bpSystolic || body.vitals.sugarMgDl)) {
      vitals.push({
        id: makeId("vit"),
        recordedAt: new Date().toISOString(),
        bpSystolic: body.vitals.bpSystolic ? Number(body.vitals.bpSystolic) : null,
        bpDiastolic: body.vitals.bpDiastolic ? Number(body.vitals.bpDiastolic) : null,
        sugarMgDl: body.vitals.sugarMgDl ? Number(body.vitals.sugarMgDl) : null,
        feeling: body.vitals.feeling === "unwell" ? "unwell" : "good",
        symptoms: Array.isArray(body.vitals.symptoms) ? body.vitals.symptoms : [],
        note: "Imported during onboarding",
      });
    }
    const fam = await saveFamily(env, {
      code,
      patientName: String(body.patientName || "Maa / Pitaji").slice(0, 80),
      caregiverName: String(body.caregiverName || "Family Caregiver").slice(0, 80),
      caregiverPhone: sanitizePhone(body.caregiverPhone),
      chemistName: String(body.chemistName || "").slice(0, 80),
      chemistPhone: sanitizePhone(body.chemistPhone),
      medicines,
      doseLogs: [],
      vitals,
      alerts,
    });
    return json({ ok: true, family: fam }, 201);
  }

  if (method === "POST" && path === "/api/family") {
    const body = await readBody(request);
    const code = normalizeCode(body.code) || `FAM-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const fam = await saveFamily(env, {
      code,
      patientName: String(body.patientName || "Maa / Pitaji").slice(0, 80),
      caregiverName: String(body.caregiverName || "Family Caregiver").slice(0, 80),
      caregiverPhone: sanitizePhone(body.caregiverPhone),
      chemistName: String(body.chemistName || "").slice(0, 80),
      chemistPhone: sanitizePhone(body.chemistPhone),
      medicines: [],
      doseLogs: [],
      vitals: [],
      alerts: [],
    });
    return json({ ok: true, family: fam }, 201);
  }

  const match = /^\/api\/family\/([A-Za-z0-9-]+)(\/.*)?$/.exec(path);
  if (!match) return json({ ok: false, error: "Not found" }, 404);
  const code = decodeURIComponent(match[1]);
  const rest = match[2] || "";
  const fam = await getFamily(env, code);
  if (!fam) return json({ ok: false, error: "Family not found" }, 404);

  if (method === "GET" && rest === "") return json({ ok: true, family: fam });

  if (method === "PATCH" && rest === "/profile") {
    const body = await readBody(request);
    if (body.patientName) fam.patientName = String(body.patientName).slice(0, 80);
    if (body.caregiverName != null) fam.caregiverName = String(body.caregiverName).slice(0, 80);
    if (body.caregiverPhone != null) fam.caregiverPhone = sanitizePhone(body.caregiverPhone);
    if (body.chemistName != null) fam.chemistName = String(body.chemistName).slice(0, 80);
    if (body.chemistPhone != null) fam.chemistPhone = sanitizePhone(body.chemistPhone);
    return json({ ok: true, family: await saveFamily(env, fam) });
  }

  if (method === "POST" && rest === "/medicines") {
    const body = await readBody(request);
    const name = String(body.name || "").trim();
    const time = String(body.time || "").trim();
    if (!name || !/^\d{2}:\d{2}$/.test(time)) return json({ ok: false, error: "Valid name and HH:MM time required" }, 400);
    const med = {
      id: makeId("med"),
      name: name.slice(0, 80),
      time,
      dosage: String(body.dosage || "1 tablet").slice(0, 60),
      mealRule: MEAL_RULES.includes(body.mealRule) ? body.mealRule : "after_food",
      pillShape: PILL_SHAPES.includes(body.pillShape) ? body.pillShape : "round",
      pillColor: /^#[0-9a-fA-F]{3,6}$/.test(String(body.pillColor || "")) ? body.pillColor : "#f4a6b8",
      pillPhoto: typeof body.pillPhoto === "string" && body.pillPhoto.startsWith("data:image/") ? body.pillPhoto : null,
      pillsRemaining: Math.max(0, Math.min(500, Number(body.pillsRemaining ?? 30))),
      lowStockThreshold: Number(body.lowStockThreshold ?? 5),
      active: true,
      createdAt: new Date().toISOString(),
    };
    fam.medicines.push(med);
    return json({ ok: true, medicine: med, family: await saveFamily(env, fam) }, 201);
  }

  const medMatch = /^\/medicines\/([A-Za-z0-9_-]+)$/.exec(rest);
  if (medMatch) {
    const med = fam.medicines.find((m) => m.id === medMatch[1]);
    if (!med) return json({ ok: false, error: "Medicine not found" }, 404);
    if (method === "DELETE") {
      fam.medicines = fam.medicines.filter((m) => m.id !== med.id);
      return json({ ok: true, family: await saveFamily(env, fam) });
    }
    if (method === "PATCH") {
      const body = await readBody(request);
      if (body.name) med.name = String(body.name).slice(0, 80);
      if (body.time && /^\d{2}:\d{2}$/.test(String(body.time))) med.time = String(body.time);
      if (body.dosage != null) med.dosage = String(body.dosage).slice(0, 60);
      if (body.mealRule && MEAL_RULES.includes(body.mealRule)) med.mealRule = body.mealRule;
      if (body.pillShape && PILL_SHAPES.includes(body.pillShape)) med.pillShape = body.pillShape;
      if (body.pillColor) med.pillColor = body.pillColor;
      if (body.refillBy != null) {
        med.pillsRemaining = Math.min(500, med.pillsRemaining + Math.round(Number(body.refillBy)));
        if (med.pillsRemaining > med.lowStockThreshold) {
          for (const a of fam.alerts) {
            if (a.type === "low_stock" && a.medicineId === med.id && !a.acknowledgedAt) a.acknowledgedAt = new Date().toISOString();
          }
        }
      } else if (body.pillsRemaining != null) {
        med.pillsRemaining = Math.max(0, Math.min(500, Math.round(Number(body.pillsRemaining))));
      }
      return json({ ok: true, medicine: med, family: await saveFamily(env, fam) });
    }
  }

  if (method === "POST" && rest === "/doses/take") {
    const body = await readBody(request);
    const date = body.date || localDateStr();
    const med = fam.medicines.find((m) => m.id === body.medicineId);
    if (!med) return json({ ok: false, error: "Medicine not found" }, 404);
    const existing = isDoubleDose(fam.doseLogs, med.id, date);
    if (existing) return json({ ok: false, conflict: true, alreadyTakenAt: existing.takenAt, medicine: med }, 409);
    const log = { id: makeId("log"), medicineId: med.id, date, scheduledTime: med.time, status: "taken", takenAt: new Date().toISOString() };
    fam.doseLogs.push(log);
    if (med.pillsRemaining > 0) med.pillsRemaining -= 1;
    if (med.pillsRemaining <= med.lowStockThreshold && !fam.alerts.some((a) => a.type === "low_stock" && a.medicineId === med.id && !a.acknowledgedAt)) {
      fam.alerts.unshift({ id: makeId("alt"), type: "low_stock", medicineId: med.id, date, message: `${med.name} has only ${med.pillsRemaining} pills left. Time to reorder.`, createdAt: new Date().toISOString(), acknowledgedAt: null });
    }
    return json({ ok: true, log, medicine: med, family: await saveFamily(env, fam) });
  }

  if (method === "POST" && rest === "/doses/undo") {
    const body = await readBody(request);
    const date = body.date || localDateStr();
    const idx = fam.doseLogs.findIndex((l) => l.medicineId === body.medicineId && l.date === date && l.status === "taken");
    if (idx === -1) return json({ ok: false, error: "Dose log not found" }, 404);
    fam.doseLogs.splice(idx, 1);
    const med = fam.medicines.find((m) => m.id === body.medicineId);
    if (med) med.pillsRemaining = Math.min(500, med.pillsRemaining + 1);
    return json({ ok: true, family: await saveFamily(env, fam) });
  }

  if (method === "POST" && rest === "/vitals") {
    const body = await readBody(request);
    const entry = {
      id: makeId("vit"),
      recordedAt: new Date().toISOString(),
      bpSystolic: body.bpSystolic ? Number(body.bpSystolic) : null,
      bpDiastolic: body.bpDiastolic ? Number(body.bpDiastolic) : null,
      sugarMgDl: body.sugarMgDl ? Number(body.sugarMgDl) : null,
      feeling: body.feeling === "unwell" ? "unwell" : "good",
      symptoms: Array.isArray(body.symptoms) ? body.symptoms : [],
      note: String(body.note || "").slice(0, 200),
    };
    fam.vitals.unshift(entry);
    fam.vitals = fam.vitals.slice(0, 60);
    return json({ ok: true, vital: entry, family: await saveFamily(env, fam) }, 201);
  }

  if (method === "POST" && rest === "/alerts/escalate") {
    const body = await readBody(request);
    const date = body.date || localDateStr();
    const exists = fam.alerts.find((a) => a.type === body.type && a.medicineId === body.medicineId && a.date === date);
    if (exists) return json({ ok: true, alert: exists, duplicate: true, family: fam });
    const alert = { id: makeId("alt"), type: body.type || "missed_dose", medicineId: body.medicineId || null, date, message: String(body.message || "Caregiver check-in needed."), createdAt: new Date().toISOString(), acknowledgedAt: null };
    fam.alerts.unshift(alert);
    return json({ ok: true, alert, duplicate: false, family: await saveFamily(env, fam) });
  }

  const ackMatch = /^\/alerts\/ack\/([A-Za-z0-9_-]+)$/.exec(rest);
  if (method === "POST" && ackMatch) {
    const alert = fam.alerts.find((a) => a.id === ackMatch[1]);
    if (!alert) return json({ ok: false, error: "Alert not found" }, 404);
    alert.acknowledgedAt = new Date().toISOString();
    return json({ ok: true, alert, family: await saveFamily(env, fam) });
  }

  if (method === "POST" && rest === "/ask") {
    const body = await readBody(request);
    const todayStr = body.date || localDateStr();
    const nowMin = Number.isFinite(Number(body.nowMin)) ? Number(body.nowMin) : 600;
    const lang = body.lang === "hi" ? "hi" : "en";
    if (env.AI) {
      try {
        const ctx = buildContextText(fam, todayStr, nowMin);
        const res = await env.AI.run("@cf/meta/llama-3.1-8b-instruct-fast", {
          messages: [
            { role: "system", content: `You are SAHARA, a warm voice medicine companion. Reply in 2-3 natural spoken sentences (${lang === "hi" ? "Devanagari Hindi" : "English"}), no markdown. Live data:\n${ctx}` },
            { role: "user", content: String(body.text || "") },
          ],
        });
        if (res?.response) return json({ ok: true, engine: "workers-ai", spokenText: String(res.response).trim() });
      } catch { /* fallback below */ }
    }
    const fallback = converseWithSahara(body.text || "", fam, todayStr, nowMin, lang);
    return json({ ok: true, engine: "rule-fallback", spokenText: fallback.spokenText });
  }

  if (method === "POST" && rest === "/personalize") {
    return json({ ok: false, engine: "fallback", suggestions: [] });
  }

  return json({ ok: false, error: "Not found" }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      return handleApi(request, env, url);
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("SAHARA Worker running", { status: 200 });
  },
};
