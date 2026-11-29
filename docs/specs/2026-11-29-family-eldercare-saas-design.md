# SAHARA — Family Eldercare SaaS Design Spec

**Date:** 2026-11-29
**Status:** Draft awaiting approval
**Approach:** Approach A — Self-Contained Full-Stack Zero-Key Node App

---

## 1. Intent and Why

Today SAHARA is a browser-only (`localStorage`) Hindi voice wrapper around a phone alarm. It loses to the built-in Reminders app because it has no caregiver visibility, no pill/meal context, no double-dose protection, no refill tracking, and no multi-day health history.

This redesign turns SAHARA into a **Family Eldercare SaaS (B2C)** product where **adult children (including out-of-city / NRI caregivers) are the buyers**, paying for peace of mind while their elderly parents use a calm, large-button, voice-first Hindi/English companion.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Caregiver–Parent sync:** A caregiver can manage a parent's medicine schedule, see live adherence, streaks, and missed-dose escalations from their own device/tab, synced through the Node server.
- **Visual & safe medication taking:** Every medicine carries a pill visual (color/shape badge or uploaded pill photo), dosage, before/after-food rule, remaining pill count, and a double-dose guard.
- **Chronic care & Doctor Visit Report:** Track multi-day dose adherence alongside quick BP, blood sugar, and symptom check-ins, and export a clean 1-page printable / WhatsApp-shareable Doctor Visit Report.
- **Actionable family & refill loop:** Replace the dead "prototype family alert" with real missed-dose escalation items, low-stock refill prompts, and 1-tap WhatsApp (`wa.me`) daily digest / chemist refill links.
- **Zero-friction setup:** Keep zero npm dependencies, zero required API keys, and 1-command startup (`node server.js` or `docker compose up --build`).

### Non-Goals (Not Doing Now, and Why)
- **Automated background WhatsApp/SMS via Twilio:** Requires paid accounts and `.env` secrets, breaking zero-key setup. Replaced with in-app caregiver escalation alerts + 1-tap `wa.me` share links; designed so a webhook/Twilio sender can be plugged in later.
- **AI Vision OCR for handwritten prescriptions:** Requires an external Vision API key. Caregivers add medicines via a structured form (with optional photo attachment for pill identification) or voice.
- **Full user authentication / OAuth / billing:** Overkill before product validation. Families are isolated by a shareable **Family Code** (e.g. `SHARMA-4821`) and URL parameters (`?family=CODE&mode=parent|caregiver`).
- **Medical advice or dosage recommendations:** Hard safety boundary — SAHARA never suggests medicines or changes doses.

### Anti-Goals
- Cluttering Parent Mode with caregiver analytics, small text, or complex forms. Parent Mode must remain calm, high-contrast, large-target (≥64px buttons), and voice-first.
- Breaking existing Hinglish/Hindi voice parsing or unit tests.

---

## 3. Approaches Considered

| Approach | Summary | Trade-off | Decision |
|---|---|---|---|
| **A. Self-Contained Zero-Key Node App** | Upgrade `server.js` into a REST + JSON-backed server with Parent/Caregiver sync, pill visuals, refill counter, double-dose guard, vitals log, printable Doctor Report, and `wa.me` sharing. | Manual/guided schedule setup (no auto-OCR) and 1-tap WhatsApp share instead of background SMS. | **Picked** — ships a complete, runnable, demo-ready SaaS with zero keys or dependencies. |
| **B. Approach A + Optional Gemini Vision OCR** | Adds optional `GEMINI_API_KEY` prescription photo parsing. | Extra backend complexity and external API dependency to test. | Deferred — easy future extension on top of A. |
| **C. Cloud Stack (Auth + DB + Twilio)** | Full cloud DB, login, and paid Twilio WhatsApp API. | Requires paid accounts/secrets; slows iteration and breaks 1-command run. | Rejected for this stage. |

---

## 4. Architecture & Data Model

### 4.1 Server & Persistence (`server.js` + `src/store-server.js`)
- `server.js` serves static files (`index.html`, `src/`) and exposes a JSON REST API under `/api/*`.
- Family data is persisted to `data/families.json` (configurable via `DATA_FILE` env var for clean isolated tests) using atomic write-then-rename so concurrent writes don't corrupt state.
- On first boot, if no `DEMO` family exists, seed a realistic demo family (`DEMO`, patient `"Maa (Kamla Devi)"`) with 3 chronic medicines (BP, Metformin, Thyroid), 5 days of realistic adherence history, and 3 BP/Sugar readings so anyone opening the app immediately sees the full value (and can also create a fresh family code in 1 click).

### 4.2 Family Data Schema
```json
{
  "code": "DEMO",
  "patientName": "Maa (Kamla Devi)",
  "caregiverName": "Aarav",
  "caregiverPhone": "919876543210",
  "chemistName": "Sharma Medical",
  "chemistPhone": "919811112222",
  "medicines": [
    {
      "id": "med-1",
      "name": "Amlodipine (BP)",
      "time": "08:00",
      "dosage": "1 tablet (5mg)",
      "mealRule": "after_food",
      "pillShape": "round",
      "pillColor": "#f4a6b8",
      "pillPhoto": null,
      "pillsRemaining": 4,
      "lowStockThreshold": 5,
      "active": true,
      "createdAt": "2026-11-24T08:00:00.000Z"
    }
  ],
  "doseLogs": [
    {
      "id": "log-1",
      "medicineId": "med-1",
      "date": "2026-11-29",
      "scheduledTime": "08:00",
      "status": "taken",
      "takenAt": "2026-11-29T08:09:00.000Z"
    }
  ],
  "vitals": [
    {
      "id": "vit-1",
      "recordedAt": "2026-11-29T08:15:00.000Z",
      "bpSystolic": 132,
      "bpDiastolic": 84,
      "sugarMgDl": 118,
      "feeling": "good",
      "symptoms": [],
      "note": ""
    }
  ],
  "alerts": [
    {
      "id": "alt-1",
      "type": "missed_dose",
      "medicineId": "med-2",
      "date": "2026-11-28",
      "message": "Metformin (21:00) was missed.",
      "createdAt": "2026-11-28T21:35:00.000Z",
      "acknowledgedAt": null
    }
  ]
}
```

### 4.3 REST API Endpoints
- `GET /api/family/:code` — Fetch full family state (returns 404 if not found; `DEMO` auto-seeded).
- `POST /api/family` — Create a new family workspace with generated code (e.g. `FAM-XXXX`) and profile details.
- `PATCH /api/family/:code/profile` — Update patient name, caregiver name/phone, chemist name/phone.
- `POST /api/family/:code/medicines` — Add a medicine (validates name, `HH:MM` time, optional pill photo ≤ 150 KB).
- `PATCH /api/family/:code/medicines/:id` — Update medicine details or refill stock (`refillBy`).
- `DELETE /api/family/:code/medicines/:id` — Remove medicine.
- `POST /api/family/:code/doses/take` — Mark a medicine taken for a given `date` (`YYYY-MM-DD`). **Double-dose guard:** if already marked `taken` for that `(medicineId, date)`, returns `409 Conflict` with `{ alreadyTakenAt }` instead of double-logging or double-decrementing stock.
- `POST /api/family/:code/doses/undo` — Caregiver-only undo of a taken dose (restores pill count by 1).
- `POST /api/family/:code/vitals` — Log BP, sugar, feeling, and symptoms.
- `POST /api/family/:code/alerts/ack/:id` — Acknowledge a caregiver alert.
- `POST /api/family/:code/alerts/escalate` — Idempotently record a missed-dose or low-stock escalation alert for `(type, medicineId, date)`.

---

## 5. Feature Design (The 4 Pillars)

### Pillar 1: Parent Mode & Caregiver Mode (Live Sync)
- Top mode toggle: **Parent Mode (माँ / पिताजी)** and **Caregiver Mode (परिवार)**, also selectable via URL (`?family=DEMO&mode=parent` or `?family=DEMO&mode=caregiver`).
- Caregiver Mode includes a **Share Parent Link** button that copies the direct Parent Mode URL for that family code.
- Frontend polls `GET /api/family/:code` every 5 seconds (pausing during active modal/form input) so changes made by Caregiver show up live on Parent's device, and doses taken by Parent update the Caregiver dashboard live.
- If the server is unreachable (offline), the app falls back gracefully with a clear status note.

### Pillar 2: Pill Visuals, Meal Rules, Refill Tracker & Double-Dose Guard
- **Pill Visual:** Every medicine card displays either the uploaded pill photo or a clear crisp SVG pill icon rendered in the medicine's `pillShape` (`round`, `oval`, `capsule`, `square`) and `pillColor` (white, pink, yellow, blue, green, orange).
- **Meal Rule Cue:** Shown prominently in Hindi/English (`खाने के बाद / After food`, `खाने से पहले / Before food`, `खाली पेट / Empty stomach`, `कभी भी / Anytime`) and spoken aloud in the voice reminder.
- **Double-Dose Guard:** Once a dose is taken today, the card switches to a green **Taken at HH:MM** state with a clear guard message (*"Aapne 08:09 par le li hai — dobara mat lijiye"* / *"Already taken at 08:09 — do not take again"*). Attempting to confirm via voice again speaks the guard warning instead of re-logging.
- **Refill Tracker:** Marking a dose taken automatically decrements `pillsRemaining` (floor 0). When `pillsRemaining <= lowStockThreshold` (default 5), a low-stock badge appears on both views, creates a `low_stock` caregiver alert, and offers:
  - **Order Refill on WhatsApp** (`wa.me` pre-filled message to `chemistPhone` or `caregiverPhone`)
  - **Refilled (+30 pills)** button in Caregiver Mode.

### Pillar 3: 5-Second Voice/Tap Health Check-in + Doctor Visit Report
- **Quick Check-in (Parent & Caregiver):** Simple card to log today's BP (e.g., `130/82`), Blood Sugar (`118`), and how they feel (`Theek hoon / Good`, `Chakkar / Dizzy`, `Thakaan / Tired`, `Sar dard / Headache`). Also supports Hinglish/English voice parsing (e.g., *"BP 130 by 80 hai"*, *"sugar 145 hai"*, *"chakkar aa raha hai"*).
- **Doctor Visit Report (Caregiver Mode):**
  - Clean structured summary view showing:
    - Patient name, date range (last 7 days), and overall **Adherence %** + **Current Streak (days)**.
    - Per-medicine adherence table (scheduled time, meal rule, taken vs. missed count, remaining pills).
    - Vitals & symptom trend list (BP, sugar, symptoms by date).
    - Highlighted patterns (e.g., *"Evening doses missed most often"*).
  - **Print / Save PDF** button (`window.print()` with dedicated `@media print` CSS that hides navigation/buttons and formats a clean 1-page clinical sheet).
  - **Share on WhatsApp** button generating a crisp plain-text summary via `wa.me`.

### Pillar 4: Caregiver Escalations & Daily Family Digest
- **Adherence KPIs:** Today's progress (`2 / 3 taken`), 7-day adherence %, current streak, and active alert count.
- **Escalation Inbox:** Automatically flags missed doses (>30 min past scheduled time without taken log) and low-stock medicines (≤5 pills left). Caregiver can acknowledge alerts or tap **Send WhatsApp Check-in**.
- **1-Tap Daily Family Digest:** Generates a formatted Hindi/English WhatsApp summary of today's taken/missed doses, latest BP/sugar, and low-stock items.

---

## 6. Pure Logic & Testing (`src/core.js`, `tests/`)

- Keep all existing exports in `src/core.js` backward-compatible (`parseReminderRequest`, `parseTakenConfirmation`, `isDeclineFamilyNotify`, `speechLine`, `dueStatus`, `createStore`, `MEDICINE_NAMES`) so existing 15 tests stay green.
- Add pure, unit-tested helpers to `src/core.js`:
  - `parseVitalsInput(text)` — parses BP (`130/80`, `130 by 80`), sugar (`sugar 140`), and symptoms (`chakkar`, `thakaan`, `sar dard`, `theek`).
  - `computeAdherenceStats(family, todayDateStr, days = 7)` — computes today's taken/total, 7-day adherence %, streak days, per-medicine breakdown, and missed-time pattern.
  - `buildWhatsAppDigest(family, todayDateStr, lang)` and `buildRefillMessage(family, medicine, lang)`.
  - `isDoubleDose(doseLogs, medicineId, dateStr)` — deterministic double-dose check.
- Add API integration tests (`tests/server.test.js`) starting the server on an ephemeral port (`PORT=0`) with a temp `DATA_FILE`, verifying:
  - Demo seeding, family creation, medicine CRUD
  - Dose taking + pill count decrement + **409 double-dose rejection** + caregiver undo
  - Vitals logging and alert acknowledgment.

---

## 7. Commands & Boundaries

### Commands
- **Run locally:** `node server.js` (serves on `http://localhost:3000`, `PORT` and `DATA_FILE` configurable)
- **Run tests:** `node --test tests/`
- **Run with Docker:** `docker compose up --build`

### Boundaries
- **Always do:** Preserve zero external npm dependencies, keep Parent Mode accessible (≥20px base font, ≥64px tap targets, high contrast, Hindi + English), validate all API inputs, and keep all tests passing.
- **Ask first:** Adding any external npm dependency, changing Docker ports, or adding external API keys.
- **Never do:** Give medical/dosage recommendations, store secrets in code/git, or delete failing tests.

---

## 8. Success Criteria

1. Running `node server.js` starts with zero dependencies and zero `.env` keys; opening `http://localhost:3000` loads the seeded `DEMO` family immediately.
2. Adding or editing a medicine in Caregiver Mode appears in Parent Mode in another tab within 5 seconds; marking a dose taken in Parent Mode updates Caregiver adherence and decrements pill count immediately.
3. Attempting to mark an already-taken dose again today is blocked (HTTP `409` + clear double-dose guard message in UI/voice) and does not decrement pill count twice.
4. Medicines with `pillsRemaining <= 5` display a low-stock warning and generate a working `wa.me` refill link.
5. Logging BP/sugar/symptoms via voice or tap appears in the Doctor Visit Report, and `Print / Save PDF` renders a clean single-page report without app chrome.
6. `node --test tests/` passes 100% of both `tests/core.test.js` (all 15 original + new pure logic tests) and `tests/server.test.js` (REST API & double-dose guard tests).

---

## 9. Assumptions Made

- Single-node JSON file persistence (`data/families.json`) is sufficient for demo, pilot, and Docker single-container usage (can swap for SQLite/Postgres later behind the same store interface).
- Family Code sharing (`?family=CODE`) is sufficient access scoping for this stage without login passwords.
- Pill photos are stored as small compressed data URLs (client-side resized to ≤150 KB) so no separate object storage is needed.
