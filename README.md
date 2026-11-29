# SAHARA: Family Eldercare & Voice Medicine Companion

SAHARA is a voice-first **Family Eldercare SaaS** built for elderly parents in India and their out-of-city / NRI adult children. Parents get a calm, high-contrast Hindi/English companion (works with both **Wispr Flow** voice dictation and built-in browser speech), while caregivers get a live-synced dashboard with adherence tracking, pill visuals, double-dose protection, refill alerts, and a 1-page printable Doctor Visit Report.

## Run it (one command, zero dependencies, zero API keys)

```bash
node server.js          # serves on http://localhost:3000 (set PORT to change)
node --test tests/      # 23 unit & REST API integration tests
```

Or with Docker:

```bash
docker compose up --build
```

Open `http://localhost:3000` — a realistic `DEMO` family workspace (`Maa (Kamla Devi)`) is seeded automatically with 3 chronic medicines, 5 days of adherence history, vitals, and a low-stock alert.

## What makes SAHARA more than a phone reminder

1. **Parent Mode + Caregiver Dashboard (Live Sync):**
   - Caregivers manage schedules remotely and share a direct Parent Mode link (`/?family=CODE&mode=parent`).
   - Changes sync live between Parent and Caregiver devices every 5 seconds via the Node REST API (`data/families.json`).
2. **Pill Visuals, Meal Rules, Refill Tracker & Double-Dose Guard:**
   - Every medicine shows a color/shape pill visual (or an uploaded pill photo, auto-resized client-side), dosage, and before/after-food cues (*खाने के बाद*, *खाली पेट*).
   - **Server-enforced Double-Dose Guard (`409 Conflict`):** once a dose is taken today, SAHARA locks it with the exact timestamp (*"Aapne 07:08 par le li hai — dobara mat lijiye"*) and never double-decrements stock.
   - **Auto-Refill Loop:** pill count decrements automatically; at ≤5 pills left, SAHARA flags a low-stock alert with a 1-tap WhatsApp refill order to the local chemist.
3. **5-Second Voice / Wispr Flow Health Check-in & Doctor Visit Report:**
   - Parents or caregivers dictate/tap BP, blood sugar, and symptoms (*"BP 130/80, sugar 118, chakkar aa raha hai"*).
   - Generates a clean **1-page printable PDF Doctor Visit Report** (`@media print`) with 7-day adherence %, missed-time patterns, and vitals trends.
4. **Caregiver Escalations & 1-Tap WhatsApp Family Digest:**
   - Missed doses (>30 min) and low stock create caregiver alerts with acknowledge controls and 1-tap `wa.me` family summary digests.

## Safety

- SAHARA never recommends a medicine or changes a dose.
- Uncertain voice/dictation input is never saved silently — Parent Mode always asks for confirmation first.

## Project layout

```
server.js            zero-dependency static server + /api/family/* REST API
src/store-server.js  atomic JSON persistence + DEMO seeding + double-dose guard
src/core.js          Hinglish/Hindi parsing, adherence stats, vitals, WhatsApp builders
src/app.js           Parent Mode + Caregiver Dashboard UI, speech, live sync
src/styles.css       accessible high-contrast + print-ready Doctor Report CSS
index.html           single-page app shell
tests/core.test.js   pure logic unit tests
tests/server.test.js REST API & double-dose integration tests
docs/specs/          design specification
```
