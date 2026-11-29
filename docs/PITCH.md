# SAHARA — Pitch Deck

**Tagline:** Turn any prescription into a voice-first Family Eldercare & Medicine Companion in 30 seconds.

---

## 1. Problem & Solution

### The Problem
- Chronic patients aged 60+ in India juggle 4–8 daily tablets across empty-stomach, before-food, and after-dinner timings.
- Standard phone reminder apps fail in the real world:
  1. **Typing & tiny UI friction:** Elderly parents struggle to enter English drug names (`Amlodipine`, `Metformin`) or read tiny menus.
  2. **Dangerous double-dosing:** Forgetting *whether* they already took a pill leads to taking it twice.
  3. **Zero caregiver visibility:** Adult children living in another city or abroad have no idea if Mom skipped her BP pill 3 days in a row or is down to 3 pills on a Sunday night.
  4. **Guesswork at doctor visits:** Every 3 months, cardiologists ask *"Was BP controlled? Were doses regular?"* and patients guess.

### Our Solution: SAHARA
SAHARA replaces generic phone alarms with a **two-sided Family Eldercare SaaS**:
- **30-Second Prescription-to-Dashboard Onboarding:** Upload a prescription/doctor report, dictate with **Wispr Flow**, or click **1-Click Sample Prescription** — SAHARA extracts medicines, dosages, `1-0-1`/`OD`/`HS` schedules, meal rules, stock counts, and baseline BP/sugar automatically.
- **Parent Companion (Voice-First, Hands-Free):** Elderly parents simply talk (via Wispr Flow hands-free auto-send or tap-to-talk). A local lightweight AI (`qwen3:4b-instruct`) reads the live screen context and responds **in warm natural Indian Hindi (`hi-IN-SwaraNeural`) or Indian English (`en-IN-NeerjaExpressiveNeural`) voice** — with visual pill cards (color/shape/photo), meal cues, and a **server-enforced Double-Dose Guard (`409 Conflict`)**.
- **Caregiver Studio (Remote Peace of Mind):** Adult children manage schedules remotely over live 5-second sync, receive missed-dose & low-stock escalations, trigger **1-tap WhatsApp refills** to their local chemist, and print a **1-page Doctor Visit Report PDF** correlating 7-day adherence with BP/sugar vitals.

---

## 2. Who It Is For & Market Size

### Target Users & Buyers
- **Daily User:** Senior citizens managing chronic conditions (hypertension, diabetes, thyroid, cardiac care) — especially elderly couples living independently or with limited English/smartphone literacy.
- **Paying Buyer (B2C Family SaaS):** Urban & NRI adult children (ages 28–50) living in another city or abroad who gladly pay **₹199–₹499/month** for daily peace of mind and doctor-ready reports.
- **Secondary Channel (B2B2C):** Local neighbourhood chemists & chronic-care clinics who rely on repeat monthly chronic refills (₹2,000–₹8,000/month per chronic patient).

### Market Size (Sourced)
- According to the **UNFPA India Ageing Report 2023** (with the International Institute for Population Sciences):
  - India had **149 million (14.9 crore)** people aged 60+ in 2022 (**10.5%** of India's population).
  - By **2050**, India's elderly population is projected to more than double to **347 million (34.7 crore)** (**20.8%** of the population), surpassing children aged 0–15 by 2046.
- Even capturing **0.1%** of urban/NRI-supported elderly households (**~150,000 families**) at ₹249/month represents **~₹45 crore (~$5.4M) ARR**.

---

## 3. What It Depends On (Resilience & Fallbacks)

SAHARA is architected to **start and run with zero API keys and zero external paid dependencies**, with graceful degradation at every layer:

| Layer | Primary Tool / Model | If It Gets Costly or Stops Working |
|---|---|---|
| **Voice Dictation Input** | **Wispr Flow** (OS-level hands-free dictation with auto-send detection) | Browser Web Speech API (`SpeechRecognition`) and typed/1-tap prompt chips work immediately with zero setup. |
| **Conversational AI & Personalization** | Local **Ollama (`qwen3:4b-instruct`, 2.5 GB, open-source)** — $0 marginal cost | Built-in deterministic Hinglish/English conversational engine (`src/core.js`) handles pending/taken/stock/vitals/add queries offline with zero latency. |
| **Neural Voice Output (TTS)** | **Edge Neural (`hi-IN-SwaraNeural` / `en-IN-NeerjaExpressiveNeural`)** — free, zero key | Automatic fallback to local open-source **Kokoro-82M ONNX (`int8`, 88 MB, Apache 2.0)**, and further fallback to browser `speechSynthesis`. |
| **Prescription & Report Parsing** | Built-in zero-key Indian Rx parser (`1-0-1`, `OD`, `BD`, `HS`, BP/Sugar extraction) | Optional `GEMINI_API_KEY` enables handwritten image OCR (`gemini-2.5-flash`); without a key, text upload, Wispr Flow dictation, and guided entry always work. |
| **Storage & Sync** | Zero-dependency Node HTTP server + atomic JSON persistence (`data/families.json`) | Drop-in store interface (`src/store-server.js`) ready to swap to SQLite/Postgres for cloud multi-tenant scale. |

---

## 4. Launch Plan

### Phase 1 — Pilot (Weeks 1–4): First 50 Families
- **Partner with 3–5 local neighbourhood chemists** and 2 chronic-care doctors (cardiology/diabetes) in one Tier-1/Tier-2 city. Chemists onboard elderly chronic customers in 30 seconds by pasting/dictating prescriptions so they retain monthly refills via SAHARA's WhatsApp refill loop.
- **Direct NRI / Out-of-City Family Beta:** Distribute via Indian expat and caregiver WhatsApp/Reddit communities with a free 30-day family trial.

### Phase 2 — Retention & Monetization (Months 2–4)
- **Core Metrics Tracked:**
  1. Weekly active families (≥5 days/week dose confirmations).
  2. On-time adherence improvement (Week 1 vs. Week 4).
  3. Monthly chemist refill orders triggered via WhatsApp.
  4. Free-to-paid conversion of Caregiver Studio subscriptions (₹249/month).

### Phase 3 — Scale (Months 5–12)
- Add regional Indian languages (Tamil, Telugu, Marathi, Bengali, Gujarati) using the same Devanagari/Indic neural TTS pipeline.
- Add automated WhatsApp Business voice-note reminders so parents don't even need to open a browser tab, plus B2B clinic dashboards for multi-patient adherence monitoring.
