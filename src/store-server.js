// Zero-dependency JSON file store for SAHARA family workspaces.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";
import { MEAL_RULES, PILL_SHAPES, isDoubleDose, shiftDateStr } from "./core.js";

const MAX_PHOTO_BYTES = 160 * 1024; // ~150KB data URL limit

export function localDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
}

function normalizeCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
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
  // Seed last 5 days of realistic adherence (one missed evening dose 2 days ago)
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
  // Mark today's early Thyroid dose as already taken so Double-Dose Guard is immediately visible
  doseLogs.push({
    id: `log-med-thyroid-${todayStr}`,
    medicineId: "med-thyroid",
    date: todayStr,
    scheduledTime: "07:00",
    status: "taken",
    takenAt: `${todayStr}T07:08:00.000Z`,
  });

  const vitals = [
    {
      id: "vit-1",
      recordedAt: `${todayStr}T08:40:00.000Z`,
      bpSystolic: 132,
      bpDiastolic: 84,
      sugarMgDl: 118,
      feeling: "good",
      symptoms: [],
      note: "Morning check-in after breakfast",
    },
    {
      id: "vit-2",
      recordedAt: `${shiftDateStr(todayStr, -2)}T09:10:00.000Z`,
      bpSystolic: 142,
      bpDiastolic: 88,
      sugarMgDl: 136,
      feeling: "unwell",
      symptoms: ["dizzy"],
      note: "Mild dizziness after skipping dinner pill",
    },
    {
      id: "vit-3",
      recordedAt: `${shiftDateStr(todayStr, -4)}T08:30:00.000Z`,
      bpSystolic: 128,
      bpDiastolic: 80,
      sugarMgDl: 114,
      feeling: "good",
      symptoms: [],
      note: "Feeling active",
    },
  ];

  const alerts = [
    {
      id: "alt-low-bp",
      type: "low_stock",
      medicineId: "med-bp",
      date: todayStr,
      message: "Amlodipine (BP) has only 4 pills left. Time to reorder from Sharma Medical.",
      createdAt: `${todayStr}T08:35:00.000Z`,
      acknowledgedAt: null,
    },
    {
      id: "alt-missed-sugar",
      type: "missed_dose",
      medicineId: "med-sugar",
      date: shiftDateStr(todayStr, -2),
      message: "Metformin (Sugar) at 20:30 was missed 2 days ago.",
      createdAt: `${shiftDateStr(todayStr, -2)}T21:05:00.000Z`,
      acknowledgedAt: null,
    },
  ];

  return {
    code: "DEMO",
    patientName: "Maa (Kamla Devi)",
    caregiverName: "Aarav",
    caregiverPhone: "919876543210",
    chemistName: "Sharma Medical",
    chemistPhone: "919811112222",
    medicines: meds,
    doseLogs,
    vitals,
    alerts,
    updatedAt: new Date().toISOString(),
  };
}

export function createFamilyStore(filePath) {
  let state = null;
  let writeChain = Promise.resolve();

  async function ensureLoaded() {
    if (state) return state;
    try {
      const raw = await readFile(filePath, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.families) {
        state = parsed;
      } else {
        state = { families: {} };
      }
    } catch {
      state = { families: {} };
    }
    if (!state.families.DEMO) {
      state.families.DEMO = buildDemoFamily();
      await persist();
    }
    return state;
  }

  function persist() {
    const payload = JSON.stringify(state, null, 2);
    writeChain = writeChain.then(async () => {
      await mkdir(dirname(filePath), { recursive: true });
      const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tmp, payload, "utf8");
      await rename(tmp, filePath);
    });
    return writeChain;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  return {
    async getFamily(rawCode) {
      const db = await ensureLoaded();
      const code = normalizeCode(rawCode || "DEMO");
      const fam = db.families[code];
      return fam ? clone(fam) : null;
    },

    async createFamily(input = {}) {
      const db = await ensureLoaded();
      const base = normalizeCode(input.code) || `FAM-${randomBytes(2).toString("hex").toUpperCase()}`;
      const code = db.families[base] ? `${base}-${randomBytes(1).toString("hex").toUpperCase()}` : base;
      const fam = {
        code,
        patientName: String(input.patientName || "Maa / Pitaji").trim().slice(0, 80),
        caregiverName: String(input.caregiverName || "Family Caregiver").trim().slice(0, 80),
        caregiverPhone: sanitizePhone(input.caregiverPhone),
        chemistName: String(input.chemistName || "").trim().slice(0, 80),
        chemistPhone: sanitizePhone(input.chemistPhone),
        medicines: [],
        doseLogs: [],
        vitals: [],
        alerts: [],
        updatedAt: new Date().toISOString(),
      };
      db.families[code] = fam;
      await persist();
      return clone(fam);
    },

    async onboardFamily(input = {}) {
      const db = await ensureLoaded();
      const rawPrefix = String(input.patientName || "FAM")
        .replace(/[^A-Za-z]/g, "")
        .slice(0, 4)
        .toUpperCase() || "FAM";
      const code = `${rawPrefix}-${randomBytes(2).toString("hex").toUpperCase()}`;
      const todayStr = localDateStr();

      const medicines = [];
      const alerts = [];
      for (const m of Array.isArray(input.medicines) ? input.medicines : []) {
        const name = String(m.name || "").trim();
        const time = /^\d{2}:\d{2}$/.test(String(m.time || "")) ? String(m.time) : "08:00";
        if (!name) continue;
        const pillsRemaining = Math.max(0, Math.min(500, Number.isFinite(Number(m.pillsRemaining)) ? Math.round(Number(m.pillsRemaining)) : 30));
        const lowStockThreshold = Math.max(1, Math.min(30, Number.isFinite(Number(m.lowStockThreshold)) ? Math.round(Number(m.lowStockThreshold)) : 5));
        const med = {
          id: makeId("med"),
          name: name.slice(0, 80),
          time,
          dosage: String(m.dosage || "1 tablet").trim().slice(0, 60),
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
        if (med.pillsRemaining <= med.lowStockThreshold) {
          alerts.push({
            id: makeId("alt"),
            type: "low_stock",
            medicineId: med.id,
            date: todayStr,
            message: `${med.name} has only ${med.pillsRemaining} pills left. Time to reorder.`,
            createdAt: new Date().toISOString(),
            acknowledgedAt: null,
          });
        }
      }

      const vitals = [];
      if (input.vitals && (input.vitals.bpSystolic || input.vitals.sugarMgDl || (input.vitals.symptoms && input.vitals.symptoms.length))) {
        vitals.push({
          id: makeId("vit"),
          recordedAt: new Date().toISOString(),
          bpSystolic: input.vitals.bpSystolic ? Number(input.vitals.bpSystolic) : null,
          bpDiastolic: input.vitals.bpDiastolic ? Number(input.vitals.bpDiastolic) : null,
          sugarMgDl: input.vitals.sugarMgDl ? Number(input.vitals.sugarMgDl) : null,
          feeling: input.vitals.feeling === "unwell" ? "unwell" : "good",
          symptoms: Array.isArray(input.vitals.symptoms) ? input.vitals.symptoms.map(String).slice(0, 8) : [],
          note: "Imported from doctor report during onboarding",
        });
      }

      const fam = {
        code,
        patientName: String(input.patientName || "Maa / Pitaji").trim().slice(0, 80),
        caregiverName: String(input.caregiverName || "Family Caregiver").trim().slice(0, 80),
        caregiverPhone: sanitizePhone(input.caregiverPhone),
        chemistName: String(input.chemistName || "").trim().slice(0, 80),
        chemistPhone: sanitizePhone(input.chemistPhone),
        medicines,
        doseLogs: [],
        vitals,
        alerts,
        updatedAt: new Date().toISOString(),
      };

      db.families[code] = fam;
      await persist();
      return clone(fam);
    },

    async updateProfile(rawCode, patch = {}) {
      const db = await ensureLoaded();
      const fam = db.families[normalizeCode(rawCode)];
      if (!fam) return null;
      if (patch.patientName != null) fam.patientName = String(patch.patientName).trim().slice(0, 80) || fam.patientName;
      if (patch.caregiverName != null) fam.caregiverName = String(patch.caregiverName).trim().slice(0, 80);
      if (patch.caregiverPhone != null) fam.caregiverPhone = sanitizePhone(patch.caregiverPhone);
      if (patch.chemistName != null) fam.chemistName = String(patch.chemistName).trim().slice(0, 80);
      if (patch.chemistPhone != null) fam.chemistPhone = sanitizePhone(patch.chemistPhone);
      fam.updatedAt = new Date().toISOString();
      await persist();
      return clone(fam);
    },

    async addMedicine(rawCode, input = {}) {
      const db = await ensureLoaded();
      const fam = db.families[normalizeCode(rawCode)];
      if (!fam) return { error: "family_not_found" };

      const name = String(input.name || "").trim();
      const time = String(input.time || "").trim();
      if (!name) return { error: "Medicine name is required" };
      if (!/^\d{2}:\d{2}$/.test(time)) return { error: "Time must be HH:MM" };

      const pillPhoto = typeof input.pillPhoto === "string" && input.pillPhoto.startsWith("data:image/")
        ? input.pillPhoto
        : null;
      if (pillPhoto && Buffer.byteLength(pillPhoto, "utf8") > MAX_PHOTO_BYTES) {
        return { error: "Pill photo exceeds 150KB limit" };
      }

      const pillsRemaining = Math.max(0, Math.min(500, Number.isFinite(Number(input.pillsRemaining)) ? Math.round(Number(input.pillsRemaining)) : 30));
      const lowStockThreshold = Math.max(1, Math.min(30, Number.isFinite(Number(input.lowStockThreshold)) ? Math.round(Number(input.lowStockThreshold)) : 5));

      const med = {
        id: makeId("med"),
        name: name.slice(0, 80),
        time,
        dosage: String(input.dosage || "1 tablet").trim().slice(0, 60),
        mealRule: MEAL_RULES.includes(input.mealRule) ? input.mealRule : "after_food",
        pillShape: PILL_SHAPES.includes(input.pillShape) ? input.pillShape : "round",
        pillColor: /^#[0-9a-fA-F]{3,6}$/.test(String(input.pillColor || "")) ? input.pillColor : "#f4a6b8",
        pillPhoto,
        pillsRemaining,
        lowStockThreshold,
        active: true,
        createdAt: new Date().toISOString(),
      };
      fam.medicines.push(med);
      fam.updatedAt = new Date().toISOString();
      await persist();
      return { ok: true, medicine: clone(med), family: clone(fam) };
    },

    async updateMedicine(rawCode, medId, patch = {}) {
      const db = await ensureLoaded();
      const fam = db.families[normalizeCode(rawCode)];
      if (!fam) return { error: "family_not_found" };
      const med = fam.medicines.find((m) => m.id === medId);
      if (!med) return { error: "medicine_not_found" };

      if (patch.name != null && String(patch.name).trim()) med.name = String(patch.name).trim().slice(0, 80);
      if (patch.time != null) {
        if (!/^\d{2}:\d{2}$/.test(String(patch.time))) return { error: "Time must be HH:MM" };
        med.time = String(patch.time);
      }
      if (patch.dosage != null) med.dosage = String(patch.dosage).trim().slice(0, 60);
      if (patch.mealRule != null && MEAL_RULES.includes(patch.mealRule)) med.mealRule = patch.mealRule;
      if (patch.pillShape != null && PILL_SHAPES.includes(patch.pillShape)) med.pillShape = patch.pillShape;
      if (patch.pillColor != null && /^#[0-9a-fA-F]{3,6}$/.test(String(patch.pillColor))) med.pillColor = patch.pillColor;
      if (patch.pillPhoto !== undefined) {
        if (patch.pillPhoto === null || patch.pillPhoto === "") {
          med.pillPhoto = null;
        } else if (typeof patch.pillPhoto === "string" && patch.pillPhoto.startsWith("data:image/")) {
          if (Buffer.byteLength(patch.pillPhoto, "utf8") > MAX_PHOTO_BYTES) {
            return { error: "Pill photo exceeds 150KB limit" };
          }
          med.pillPhoto = patch.pillPhoto;
        }
      }
      if (patch.refillBy != null && Number.isFinite(Number(patch.refillBy))) {
        med.pillsRemaining = Math.max(0, Math.min(500, med.pillsRemaining + Math.round(Number(patch.refillBy))));
        // Auto-acknowledge low_stock alerts for this medicine when refilled above threshold
        if (med.pillsRemaining > med.lowStockThreshold) {
          for (const a of fam.alerts) {
            if (a.type === "low_stock" && a.medicineId === med.id && !a.acknowledgedAt) {
              a.acknowledgedAt = new Date().toISOString();
            }
          }
        }
      } else if (patch.pillsRemaining != null && Number.isFinite(Number(patch.pillsRemaining))) {
        med.pillsRemaining = Math.max(0, Math.min(500, Math.round(Number(patch.pillsRemaining))));
      }
      if (patch.lowStockThreshold != null && Number.isFinite(Number(patch.lowStockThreshold))) {
        med.lowStockThreshold = Math.max(1, Math.min(30, Math.round(Number(patch.lowStockThreshold))));
      }

      fam.updatedAt = new Date().toISOString();
      await persist();
      return { ok: true, medicine: clone(med), family: clone(fam) };
    },

    async deleteMedicine(rawCode, medId) {
      const db = await ensureLoaded();
      const fam = db.families[normalizeCode(rawCode)];
      if (!fam) return { error: "family_not_found" };
      const before = fam.medicines.length;
      fam.medicines = fam.medicines.filter((m) => m.id !== medId);
      if (fam.medicines.length === before) return { error: "medicine_not_found" };
      fam.updatedAt = new Date().toISOString();
      await persist();
      return { ok: true, family: clone(fam) };
    },

    async takeDose(rawCode, { medicineId, date = localDateStr(), takenAt = new Date().toISOString() } = {}) {
      const db = await ensureLoaded();
      const fam = db.families[normalizeCode(rawCode)];
      if (!fam) return { error: "family_not_found" };
      const med = fam.medicines.find((m) => m.id === medicineId);
      if (!med) return { error: "medicine_not_found" };

      const existing = isDoubleDose(fam.doseLogs, medicineId, date);
      if (existing) {
        return {
          ok: false,
          conflict: true,
          alreadyTakenAt: existing.takenAt,
          medicine: clone(med),
        };
      }

      const log = {
        id: makeId("log"),
        medicineId: med.id,
        date,
        scheduledTime: med.time,
        status: "taken",
        takenAt,
      };
      fam.doseLogs.push(log);

      if (med.pillsRemaining > 0) {
        med.pillsRemaining -= 1;
      }

      // Auto-create low-stock alert if threshold crossed
      if (med.pillsRemaining <= med.lowStockThreshold) {
        const hasOpenLowStock = fam.alerts.some(
          (a) => a.type === "low_stock" && a.medicineId === med.id && !a.acknowledgedAt,
        );
        if (!hasOpenLowStock) {
          fam.alerts.unshift({
            id: makeId("alt"),
            type: "low_stock",
            medicineId: med.id,
            date,
            message: `${med.name} has only ${med.pillsRemaining} pills left. Time to reorder.`,
            createdAt: new Date().toISOString(),
            acknowledgedAt: null,
          });
        }
      }

      // Acknowledge any missed_dose alert for this medicine today
      for (const a of fam.alerts) {
        if (a.type === "missed_dose" && a.medicineId === med.id && a.date === date && !a.acknowledgedAt) {
          a.acknowledgedAt = new Date().toISOString();
        }
      }

      fam.updatedAt = new Date().toISOString();
      await persist();
      return { ok: true, log: clone(log), medicine: clone(med), family: clone(fam) };
    },

    async undoDose(rawCode, { medicineId, date = localDateStr() } = {}) {
      const db = await ensureLoaded();
      const fam = db.families[normalizeCode(rawCode)];
      if (!fam) return { error: "family_not_found" };
      const idx = fam.doseLogs.findIndex(
        (l) => l.medicineId === medicineId && l.date === date && l.status === "taken",
      );
      if (idx === -1) return { error: "dose_log_not_found" };
      fam.doseLogs.splice(idx, 1);

      const med = fam.medicines.find((m) => m.id === medicineId);
      if (med) med.pillsRemaining = Math.min(500, med.pillsRemaining + 1);

      fam.updatedAt = new Date().toISOString();
      await persist();
      return { ok: true, family: clone(fam) };
    },

    async addVitals(rawCode, input = {}) {
      const db = await ensureLoaded();
      const fam = db.families[normalizeCode(rawCode)];
      if (!fam) return { error: "family_not_found" };

      const bpSystolic = input.bpSystolic != null && input.bpSystolic !== "" ? Number(input.bpSystolic) : null;
      const bpDiastolic = input.bpDiastolic != null && input.bpDiastolic !== "" ? Number(input.bpDiastolic) : null;
      const sugarMgDl = input.sugarMgDl != null && input.sugarMgDl !== "" ? Number(input.sugarMgDl) : null;

      if (bpSystolic != null && (!Number.isFinite(bpSystolic) || bpSystolic < 60 || bpSystolic > 260)) {
        return { error: "Invalid systolic BP" };
      }
      if (bpDiastolic != null && (!Number.isFinite(bpDiastolic) || bpDiastolic < 30 || bpDiastolic > 160)) {
        return { error: "Invalid diastolic BP" };
      }
      if (sugarMgDl != null && (!Number.isFinite(sugarMgDl) || sugarMgDl < 30 || sugarMgDl > 650)) {
        return { error: "Invalid blood sugar" };
      }

      const entry = {
        id: makeId("vit"),
        recordedAt: input.recordedAt || new Date().toISOString(),
        bpSystolic,
        bpDiastolic,
        sugarMgDl,
        feeling: input.feeling === "unwell" ? "unwell" : "good",
        symptoms: Array.isArray(input.symptoms) ? input.symptoms.map(String).slice(0, 8) : [],
        note: String(input.note || "").trim().slice(0, 200),
      };
      fam.vitals.unshift(entry);
      fam.vitals = fam.vitals.slice(0, 60);
      fam.updatedAt = new Date().toISOString();
      await persist();
      return { ok: true, vital: clone(entry), family: clone(fam) };
    },

    async escalateAlert(rawCode, { type = "missed_dose", medicineId = null, date = localDateStr(), message = "" } = {}) {
      const db = await ensureLoaded();
      const fam = db.families[normalizeCode(rawCode)];
      if (!fam) return { error: "family_not_found" };

      const exists = fam.alerts.find(
        (a) => a.type === type && a.medicineId === medicineId && a.date === date,
      );
      if (exists) {
        return { ok: true, alert: clone(exists), duplicate: true, family: clone(fam) };
      }

      const med = fam.medicines.find((m) => m.id === medicineId);
      const alert = {
        id: makeId("alt"),
        type,
        medicineId,
        date,
        message: String(message || (med ? `${med.name} (${med.time}) needs attention.` : "Caregiver check-in requested.")).slice(0, 200),
        createdAt: new Date().toISOString(),
        acknowledgedAt: null,
      };
      fam.alerts.unshift(alert);
      fam.alerts = fam.alerts.slice(0, 50);
      fam.updatedAt = new Date().toISOString();
      await persist();
      return { ok: true, alert: clone(alert), duplicate: false, family: clone(fam) };
    },

    async ackAlert(rawCode, alertId) {
      const db = await ensureLoaded();
      const fam = db.families[normalizeCode(rawCode)];
      if (!fam) return { error: "family_not_found" };
      const alert = fam.alerts.find((a) => a.id === alertId);
      if (!alert) return { error: "alert_not_found" };
      alert.acknowledgedAt = new Date().toISOString();
      fam.updatedAt = new Date().toISOString();
      await persist();
      return { ok: true, alert: clone(alert), family: clone(fam) };
    },
  };
}
