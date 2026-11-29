# SAHARA — 3-Minute YouTube Demo Script

**Target length:** ~2 min 40 sec (strictly under 3:00).
**Setup before recording:**
1. Start local neural TTS: `.venv-tts/bin/python src/tts_server.py`
2. Start SAHARA server: `node server.js`
3. Ensure Ollama (`qwen3:4b-instruct`) is running and Wispr Flow is active.
4. Open `http://localhost:3000` in Chrome (fresh onboarding screen) with speaker volume audible so the neural voice is captured clearly.

---

## [0:00 – 0:25] The Hook & Problem
- **Screen:** Onboarding page at `http://localhost:3000`.
- **Say:** "Why would an elderly parent use another medicine reminder app when every phone already has Reminders? Because phone alarms fail in real life — elderly parents struggle with tiny English text, accidentally double-dose, run out of pills on Sunday night, and their adult children living in another city have zero visibility. That's why we built **SAHARA** — a voice-first Family Eldercare Companion."

## [0:25 – 0:55] 30-Second Prescription-to-Dashboard Onboarding
- **Action:** Click **`Load Sample Prescription (1-Click)`** on the Onboarding screen. Point at the right-hand Live Extracted Preview showing 5 scheduled doses (`Thyronorm 7:00 AM empty stomach`, `Amlodipine 4 tabs LOW`, `Metformin 1-0-1`, `Ecosprin`) + baseline vitals (`BP 138/86, Sugar 128, dizzy`).
- **Action:** Click **`Generate SAHARA Dashboard →`**.
- **Say:** "Any caregiver can upload a prescription, paste a doctor's note, or dictate with Wispr Flow — or click once to load a sample prescription. In one click, SAHARA builds a private, live-synced family workspace and greets the parent in voice."

## [0:55 – 1:40] Hands-Free Wispr Flow + Local AI + Indian Neural Voice
- **Action:** On **Parent Companion**, point out the **AI-generated personalized suggestions** powered by local `qwen3:4b-instruct`.
- **Action:** Trigger **Wispr Flow** hands-free (no clicking Ask!) and say: *"Which medicines are pending today, and do I need any refills?"*
- **Wait:** Let SAHARA think (`Thinking...`) and speak the reply aloud in **Indian Neural Voice** (`en-IN-NeerjaExpressiveNeural`).
- **Action:** Click **हिन्दी** in the top bar, trigger **Wispr Flow** (or tap a Hindi prompt) and ask: *"Aaj kaunsi dawai bachi hai?"* — let **`hi-IN-SwaraNeural`** answer aloud in natural Devanagari Hindi. Click **`History`** briefly to show the scrollable two-sided thread.
- **Say:** "Notice I didn't click Send — SAHARA detects Wispr Flow injection automatically, reasons over the entire live screen using local Qwen3-4B, and speaks back in warm native Indian Hindi or English."

## [1:40 – 2:05] Double-Dose Guard & 5-Second Vitals Check-in
- **Action:** Click **`Mark Taken`** on **Amlodipine (BP)**. Point at the green **Double-Dose Guard** shield (`Taken today at ... — do not take again`), progress ring updating (`1/5`), and pill count dropping (`4 → 3`).
- **Action:** In **5-Second Health Check-in**, dictate or enter `BP 130/80, sugar 116, feeling good` and click **`Save`**.

## [2:05 – 2:40] Caregiver Studio, Refill Loop & Doctor Visit PDF
- **Action:** Click **`Caregiver Studio`** in the top nav.
- **Show:** Live KPIs (`1/5`), Escalations & Refills inbox, click **`+30 Refill`** on Amlodipine (watch stock jump `3 → 33` and the low-stock alert auto-acknowledge).
- **Show:** **Doctor Visit Report** with the AI-generated clinical insight, 7-day adherence table, and the newly logged `130/80` vitals row. Click **`Print Doctor PDF`** briefly to show the clean 1-page print layout.
- **Say:** "Zero paid API keys, runs in one command with `docker compose up`, and turns a basic reminder into a real chronic-care loop families actually pay for. Thank you!"
