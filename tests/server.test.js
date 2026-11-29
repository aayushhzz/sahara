import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAppServer } from "../server.js";

async function startTestServer() {
  const dir = await mkdtemp(join(tmpdir(), "sahara-test-"));
  const dataFile = join(dir, "families.json");
  const server = createAppServer({ dataFile });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    async close() {
      await new Promise((r) => server.close(r));
      await rm(dir, { recursive: true, force: true });
    },
  };
}

async function reqJson(baseUrl, path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { "content-type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json();
  return { status: res.status, body };
}

test("GET /api/family/DEMO seeds demo family with medicines, history, vitals, and alerts", async () => {
  const srv = await startTestServer();
  try {
    const { status, body } = await reqJson(srv.baseUrl, "/api/family/DEMO");
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.family.code, "DEMO");
    assert.equal(body.family.medicines.length, 3);
    assert.ok(body.family.doseLogs.length >= 10);
    assert.ok(body.family.vitals.length >= 3);
    assert.ok(body.family.alerts.length >= 1);
  } finally {
    await srv.close();
  }
});

test("Full family lifecycle: create, add medicine, take dose, 409 double-dose guard, undo, refill, vitals", async () => {
  const srv = await startTestServer();
  try {
    // 1. Create family
    const created = await reqJson(srv.baseUrl, "/api/family", {
      method: "POST",
      body: JSON.stringify({ patientName: "Dadi Ji", caregiverName: "Rohan" }),
    });
    assert.equal(created.status, 201);
    const code = created.body.family.code;

    // 2. Add medicine with 6 pills (lowStockThreshold = 5)
    const added = await reqJson(srv.baseUrl, `/api/family/${code}/medicines`, {
      method: "POST",
      body: JSON.stringify({
        name: "Amlodipine",
        time: "08:00",
        dosage: "5mg",
        mealRule: "after_food",
        pillsRemaining: 6,
        lowStockThreshold: 5,
      }),
    });
    assert.equal(added.status, 201);
    const medId = added.body.medicine.id;
    assert.equal(added.body.medicine.pillsRemaining, 6);

    // 3. Take dose -> decrements stock to 5 and triggers low_stock alert
    const take1 = await reqJson(srv.baseUrl, `/api/family/${code}/doses/take`, {
      method: "POST",
      body: JSON.stringify({ medicineId: medId, date: "2026-11-29" }),
    });
    assert.equal(take1.status, 200);
    assert.equal(take1.body.medicine.pillsRemaining, 5);
    assert.equal(take1.body.family.alerts.length, 1);
    assert.equal(take1.body.family.alerts[0].type, "low_stock");

    // 4. Double-dose guard -> 409 Conflict and stock stays 5
    const take2 = await reqJson(srv.baseUrl, `/api/family/${code}/doses/take`, {
      method: "POST",
      body: JSON.stringify({ medicineId: medId, date: "2026-11-29" }),
    });
    assert.equal(take2.status, 409);
    assert.equal(take2.body.conflict, true);
    assert.ok(take2.body.alreadyTakenAt);
    assert.equal(take2.body.medicine.pillsRemaining, 5);

    // 5. Caregiver undo restores pill count to 6
    const undo = await reqJson(srv.baseUrl, `/api/family/${code}/doses/undo`, {
      method: "POST",
      body: JSON.stringify({ medicineId: medId, date: "2026-11-29" }),
    });
    assert.equal(undo.status, 200);
    const updatedMed = undo.body.family.medicines.find((m) => m.id === medId);
    assert.equal(updatedMed.pillsRemaining, 6);

    // 6. Refill +30 auto-acknowledges low_stock alert
    const refill = await reqJson(srv.baseUrl, `/api/family/${code}/medicines/${medId}`, {
      method: "PATCH",
      body: JSON.stringify({ refillBy: 30 }),
    });
    assert.equal(refill.status, 200);
    assert.equal(refill.body.medicine.pillsRemaining, 36);
    assert.ok(refill.body.family.alerts[0].acknowledgedAt);

    // 7. Vitals check-in
    const vit = await reqJson(srv.baseUrl, `/api/family/${code}/vitals`, {
      method: "POST",
      body: JSON.stringify({ bpSystolic: 128, bpDiastolic: 82, sugarMgDl: 112, feeling: "good" }),
    });
    assert.equal(vit.status, 201);
    assert.equal(vit.body.family.vitals.length, 1);
  } finally {
    await srv.close();
  }
});

test("Static security boundary: server.js and data/ are not served over HTTP", async () => {
  const srv = await startTestServer();
  try {
    const r1 = await fetch(`${srv.baseUrl}/server.js`);
    assert.equal(r1.status, 404);
    const r2 = await fetch(`${srv.baseUrl}/data/families.json`);
    assert.equal(r2.status, 404);
    const r3 = await fetch(`${srv.baseUrl}/`);
    assert.equal(r3.status, 200);
  } finally {
    await srv.close();
  }
});

test("POST /api/parse-prescription and POST /api/onboard generate a live family workspace", async () => {
  const srv = await startTestServer();
  try {
    const sample = `Patient: Mr. Rajesh Verma
Vitals: BP 140/88, Sugar 132
1. Tab Amlodipine 5mg — OD morning after breakfast — 4 tabs
2. Tab Metformin 500mg — 1-0-1 after food — 30 tabs`;

    const parsed = await reqJson(srv.baseUrl, "/api/parse-prescription", {
      method: "POST",
      body: JSON.stringify({ text: sample }),
    });
    assert.equal(parsed.status, 200);
    assert.equal(parsed.body.ok, true);
    assert.equal(parsed.body.patientName, "Mr. Rajesh Verma");
    assert.equal(parsed.body.medicines.length, 3);
    assert.equal(parsed.body.vitals.bpSystolic, 140);

    const onboarded = await reqJson(srv.baseUrl, "/api/onboard", {
      method: "POST",
      body: JSON.stringify({
        patientName: parsed.body.patientName,
        caregiverName: "Priya",
        chemistName: "Sharma Medical",
        medicines: parsed.body.medicines,
        vitals: parsed.body.vitals,
      }),
    });
    assert.equal(onboarded.status, 201);
    assert.equal(onboarded.body.ok, true);
    assert.equal(onboarded.body.family.medicines.length, 3);
    assert.equal(onboarded.body.family.vitals.length, 1);
    // Amlodipine had 4 tabs -> auto-created a low_stock alert
    assert.equal(onboarded.body.family.alerts.length, 1);
    assert.equal(onboarded.body.family.alerts[0].type, "low_stock");
  } finally {
    await srv.close();
  }
});
