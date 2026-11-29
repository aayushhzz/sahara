// SAHARA server: zero-dependency static server + Family Eldercare REST API.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createFamilyStore, localDateStr } from "./src/store-server.js";
import { parsePrescriptionText, computeAdherenceStats, isDoubleDose, dueStatus, mealRuleLabel, converseWithSahara } from "./src/core.js";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const DEFAULT_DATA_FILE = resolve(ROOT, process.env.DATA_FILE || "data/families.json");
const TTS_URL = process.env.TTS_URL || "http://127.0.0.1:3001";
const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "qwen3:4b-instruct";
const MAX_BODY_BYTES = 1600 * 1024;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};

// Only these paths are served statically; server.js, data/, Dockerfile, and .env are never exposed.
const PUBLIC_PATHS = ["index.html", "src/"];

function sendJson(res, status, data) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        rejectBody(Object.assign(new Error("Payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolveBody({});
      try {
        resolveBody(JSON.parse(raw));
      } catch {
        rejectBody(Object.assign(new Error("Invalid JSON"), { status: 400 }));
      }
    });
    req.on("error", (err) => rejectBody(err));
  });
}

function buildScreenContext(family, todayStr, nowMin, screenMode = "parent") {
  const stats = computeAdherenceStats(family, todayStr, 7);
  const nowHH = String(Math.floor(nowMin / 60)).padStart(2, "0");
  const nowMM = String(nowMin % 60).padStart(2, "0");

  const medLines = [...(family.medicines || [])]
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((m) => {
      const takenLog = isDoubleDose(family.doseLogs, m.id, todayStr);
      const status = takenLog
        ? `TAKEN today at ${new Date(takenLog.takenAt).toTimeString().slice(0, 5)}`
        : dueStatus({ time: m.time, takenAt: null }, nowMin).toUpperCase();
      const lowTag = Number(m.pillsRemaining) <= Number(m.lowStockThreshold ?? 5) ? " [LOW STOCK]" : "";
      return `- ${m.name} (${m.dosage || "1 tablet"}) at ${m.time}, ${mealRuleLabel(m.mealRule, "en")} | Status: ${status} | Stock: ${m.pillsRemaining} pills${lowTag}`;
    });

  const vitalLines = (family.vitals || []).slice(0, 5).map((v) => {
    const dt = (v.recordedAt || "").slice(0, 10);
    const bp = v.bpSystolic && v.bpDiastolic ? `BP ${v.bpSystolic}/${v.bpDiastolic} mmHg` : "";
    const sg = v.sugarMgDl ? `Sugar ${v.sugarMgDl} mg/dL` : "";
    const sym = v.symptoms?.length ? `Symptoms: ${v.symptoms.join(", ")}` : `Feeling: ${v.feeling}`;
    return `- ${dt}: ${[bp, sg, sym].filter(Boolean).join(", ")}`;
  });

  const openAlerts = (family.alerts || [])
    .filter((a) => !a.acknowledgedAt)
    .map((a) => `- [${a.type}] ${a.message} (${a.date})`);

  return [
    `Current Date & Time: ${todayStr} ${nowHH}:${nowMM}`,
    `Active Screen: ${screenMode === "caregiver" ? "Caregiver Studio" : "Parent Companion"}`,
    `Patient: ${family.patientName} | Caregiver: ${family.caregiverName || "Family"} | Local Chemist: ${family.chemistName || "Not set"}`,
    `Today's Progress: ${stats.todayTaken}/${stats.todayTotal} taken | 7-Day Adherence: ${stats.adherencePct}% | Streak: ${stats.streakDays} days${stats.topMissedPeriod ? ` | Most missed period: ${stats.topMissedPeriod}` : ""}`,
    `Scheduled Medicines:\n${medLines.length ? medLines.join("\n") : "- None scheduled"}`,
    `Recent Vitals & Symptoms:\n${vitalLines.length ? vitalLines.join("\n") : "- None logged"}`,
    `Open Caregiver Alerts:\n${openAlerts.length ? openAlerts.join("\n") : "- None"}`,
  ].join("\n\n");
}

async function askLocalAI({ text, family, todayStr, nowMin, lang, screenMode, history = [] }) {
  const contextBlock = buildScreenContext(family, todayStr, nowMin, screenMode);
  const langRule = lang === "hi"
    ? "CRITICAL SCRIPT RULE: You MUST write your entire response in pure Devanagari Hindi script (देवनागरी हिंदी, e.g. 'नमस्ते माँ, आज आपकी Amlodipine की दवा बाकी है और सिर्फ चार गोली बची हैं।'). NEVER write Romanized Hinglish like 'Aaj dawai bachi hai' — Hindi voice synthesis requires Devanagari script to sound natural."
    : "Respond in warm, clear, natural conversational Indian English suitable for speaking aloud to an elderly parent or their family caregiver.";

  const systemPrompt = [
    "You are SAHARA, a warm, intelligent voice care companion for elderly patients and their families.",
    "You can see the exact live dashboard context below. Reason carefully over all medicines, timings, taken timestamps, low stock, adherence trends, and vitals to give a genuinely helpful, personalized answer.",
    langRule,
    "VOICE OUTPUT RULES: Reply in 2 to 4 short, natural spoken sentences. Do NOT use markdown, bullet points, asterisks, bold text, or emojis because your reply is read aloud by a neural voice.",
    "SAFETY RULES: Never prescribe new medicines or advise changing dosages — for any medical symptom or dose change, gently recommend consulting their doctor. If a medicine is already marked TAKEN today, clearly warn them not to take a double dose.",
    "",
    "=== LIVE ON-SCREEN DASHBOARD CONTEXT ===",
    contextBlock,
  ].join("\n");

  const messages = [{ role: "system", content: systemPrompt }];
  for (const turn of (Array.isArray(history) ? history : []).slice(-4)) {
    if (turn && (turn.role === "user" || turn.role === "assistant") && typeof turn.content === "string") {
      messages.push({ role: turn.role, content: turn.content.slice(0, 400) });
    }
  }
  messages.push({ role: "user", content: text });

  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages,
      stream: false,
      options: { temperature: 0.3, num_predict: 220 },
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Ollama status ${res.status}`);
  const data = await res.json();
  let answer = String(data?.message?.content || "").trim();
  // Strip any <think>...</think> reasoning blocks and stray markdown so voice reads cleanly
  answer = answer
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!answer) throw new Error("Empty AI reply");
  return answer;
}

const PERSONALIZE_CACHE = new Map();

async function generatePersonalization({ family, todayStr, nowMin, lang }) {
  const cacheKey = `${family.code}|${family.updatedAt}|${lang}`;
  if (PERSONALIZE_CACHE.has(cacheKey)) {
    return PERSONALIZE_CACHE.get(cacheKey);
  }

  const contextBlock = buildScreenContext(family, todayStr, nowMin, "parent");
  const langLabel = lang === "hi"
    ? "natural, everyday Indian Hinglish (how an Indian family actually talks, e.g. 'Sharma Medical ko Amlodipine ke refill ka message banao' or 'Aarav ko aaj ki dawai aur BP ka update do'). Keep every prompt distinct and natural — NEVER repeat any phrase across prompts and NEVER add filler like 'kya aapne kisi ko bata diya' or 'aapne kya kaha'"
    : "natural conversational English";

  const systemPrompt = [
    "You are SAHARA's clinical-grade personalization engine. Read EVERY detail of the live dashboard context (patient name, caregiver name, local chemist, exact taken/missed/upcoming medicines, pill counts, BP/Sugar numbers with dates, symptoms, and adherence %).",
    "Return ONLY valid JSON with three keys:",
    `1. "greetingSub": one warm, deeply specific sentence in ${langLabel} summarizing what matters most right now for the patient (cite exact medicine names, pill count, or vitals).`,
    `2. "suggestions": an array of EXACTLY 4 rich, deeply personalized, first-person voice questions or requests (9 to 16 words each) in ${langLabel} that the USER clicks to ask SAHARA. Always write from the USER's voice (e.g. "What should I tell my doctor about...", "Draft a refill note to Sharma Medical for...", "Give Aarav a quick spoken update on..."). NEVER write advice addressed to the user and NEVER write generic 4-word questions. Cover 4 distinct angles:`,
    "   - Prompt 1 (Clinical/Vitals correlation): connect exact BP/sugar/symptom readings with recent adherence for a doctor-ready question.",
    "   - Prompt 2 (Missed/Upcoming Dose Strategy): reference a specific missed or upcoming medicine, its time, and meal rule.",
    "   - Prompt 3 (Refill & Chemist): reference the specific low-stock medicine, exact pills remaining, and local chemist name (if any).",
    "   - Prompt 4 (Family Caregiver Briefing): reference the caregiver by name for a spoken daily or 7-day update.",
    `3. "careInsight": 1-2 crisp sentences (English) for the Doctor Visit Report. Check dates carefully before stating whether BP or sugar went UP or DOWN chronologically (e.g., 142 on an earlier date to 132 today is an IMPROVEMENT / decrease, not a rise).`,
    "Return raw JSON only — no markdown fences, no commentary.",
    "",
    "=== LIVE CONTEXT ===",
    contextBlock,
  ].join("\n");

  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: "Generate personalized greetingSub, 4 deep multi-signal suggestions, and chronologically accurate careInsight as JSON." },
      ],
      format: "json",
      stream: false,
      options: { temperature: 0.25, repeat_penalty: 1.25, num_predict: 380 },
    }),
    signal: AbortSignal.timeout(22000),
  });
  if (!res.ok) throw new Error(`Ollama status ${res.status}`);
  const data = await res.json();
  const raw = String(data?.message?.content || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^```json\s*|\s*```$/g, "")
    .trim();
  const parsed = JSON.parse(raw);

  const suggestions = Array.isArray(parsed.suggestions)
    ? parsed.suggestions.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
    : [];

  if (!suggestions.length) throw new Error("Empty suggestions");

  const result = {
    ok: true,
    engine: OLLAMA_MODEL,
    greetingSub: String(parsed.greetingSub || "").trim(),
    suggestions,
    careInsight: String(parsed.careInsight || "").trim(),
  };

  PERSONALIZE_CACHE.set(cacheKey, result);
  if (PERSONALIZE_CACHE.size > 40) {
    const firstKey = PERSONALIZE_CACHE.keys().next().value;
    PERSONALIZE_CACHE.delete(firstKey);
  }
  return result;
}

async function extractPrescriptionFromImage(imageBase64, mimeType) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      needsKey: true,
      message: "Image OCR requires GEMINI_API_KEY in .env. For zero-key demo, paste/upload a text report or click 'Load Sample Prescription'.",
    };
  }
  const cleanBase64 = String(imageBase64).replace(/^data:[^;]+;base64,/, "");
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt = "Transcribe this medical prescription or doctor report into plain text lines: include Patient name, Vitals (BP, Sugar, symptoms), and each medicine on its own line with name, dosage, frequency (e.g. 1-0-1 or OD morning after breakfast), and tablet count.";
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: mimeType || "image/jpeg", data: cleanBase64 } },
        ],
      }],
    }),
  });
  if (!res.ok) return { ok: false, message: "Vision OCR request failed." };
  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  return { ok: Boolean(text.trim()), text };
}

async function handleApi(req, res, url, store) {
  const path = url.pathname;
  const method = req.method || "GET";

  try {
    // GET /api/ai/status
    if (method === "GET" && path === "/api/ai/status") {
      try {
        const r = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(1500) });
        if (r.ok) {
          const data = await r.json();
          const models = (data.models || []).map((m) => m.name);
          return sendJson(res, 200, { ok: true, engine: "ollama", model: OLLAMA_MODEL, available: models });
        }
      } catch { /* fallback */ }
      return sendJson(res, 200, { ok: false, engine: "rule-fallback", model: null });
    }

    // GET /api/tts/status
    if (method === "GET" && path === "/api/tts/status") {
      try {
        const r = await fetch(`${TTS_URL}/health`, { signal: AbortSignal.timeout(1500) });
        if (r.ok) return sendJson(res, 200, await r.json());
      } catch { /* fallback */ }
      return sendJson(res, 200, { ok: false, engine: "browser-fallback" });
    }

    // POST /api/tts — proxies to local Kokoro-82M neural TTS worker
    if (method === "POST" && path === "/api/tts") {
      const body = await readJsonBody(req);
      const text = String(body.text || "").trim();
      if (!text) return sendJson(res, 400, { ok: false, error: "text is required" });
      try {
        const r = await fetch(`${TTS_URL}/tts`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            text: text.slice(0, 600),
            lang: body.lang === "hi" ? "hi" : "en",
            voice: body.voice || null,
            speed: Number(body.speed) || 0.98,
          }),
          signal: AbortSignal.timeout(12000),
        });
        if (!r.ok) return sendJson(res, 502, { ok: false, error: "TTS worker failed" });
        const audio = Buffer.from(await r.arrayBuffer());
        const contentType = r.headers.get("content-type") || "audio/mpeg";
        const voiceUsed = r.headers.get("x-tts-voice") || "";
        res.writeHead(200, {
          "content-type": contentType,
          "x-tts-voice": voiceUsed,
          "content-length": String(audio.length),
          "cache-control": "no-store",
        });
        res.end(audio);
        return;
      } catch {
        return sendJson(res, 503, { ok: false, error: "Neural TTS unavailable" });
      }
    }

    // POST /api/parse-prescription
    if (method === "POST" && path === "/api/parse-prescription") {
      const body = await readJsonBody(req);
      let sourceText = String(body.text || "").trim();
      let ocrNote = null;

      if (!sourceText && body.imageBase64) {
        const ocr = await extractPrescriptionFromImage(body.imageBase64, body.mimeType);
        if (!ocr.ok) {
          return sendJson(res, 200, {
            ok: false,
            ocrFallback: true,
            message: ocr.message,
            medicines: [],
            vitals: null,
          });
        }
        sourceText = ocr.text;
        ocrNote = "Extracted via Gemini Vision OCR";
      }

      const parsed = parsePrescriptionText(sourceText);
      return sendJson(res, 200, { ...parsed, extractedText: sourceText, ocrNote });
    }

    // POST /api/onboard
    if (method === "POST" && path === "/api/onboard") {
      const body = await readJsonBody(req);
      const family = await store.onboardFamily(body);
      return sendJson(res, 201, { ok: true, family });
    }

    // POST /api/family
    if (method === "POST" && path === "/api/family") {
      const body = await readJsonBody(req);
      const family = await store.createFamily(body);
      return sendJson(res, 201, { ok: true, family });
    }

    // Match /api/family/:code/...
    const match = /^\/api\/family\/([A-Za-z0-9-]+)(\/.*)?$/.exec(path);
    if (!match) return sendJson(res, 404, { ok: false, error: "Not found" });

    const code = decodeURIComponent(match[1]);
    const rest = match[2] || "";

    // GET /api/family/:code
    if (method === "GET" && rest === "") {
      const family = await store.getFamily(code);
      if (!family) return sendJson(res, 404, { ok: false, error: "Family not found" });
      return sendJson(res, 200, { ok: true, family });
    }

    // POST /api/family/:code/ask — context-aware lightweight AI reasoning
    if (method === "POST" && rest === "/ask") {
      const family = await store.getFamily(code);
      if (!family) return sendJson(res, 404, { ok: false, error: "Family not found" });
      const body = await readJsonBody(req);
      const text = String(body.text || "").trim();
      if (!text) return sendJson(res, 400, { ok: false, error: "text is required" });
      const todayStr = body.date || localDateStr();
      const nowMin = Number.isFinite(Number(body.nowMin))
        ? Number(body.nowMin)
        : (new Date().getHours() * 60 + new Date().getMinutes());
      const lang = body.lang === "hi" ? "hi" : "en";
      const screenMode = body.mode === "caregiver" ? "caregiver" : "parent";

      try {
        const spokenText = await askLocalAI({
          text,
          family,
          todayStr,
          nowMin,
          lang,
          screenMode,
          history: body.history || [],
        });
        return sendJson(res, 200, { ok: true, engine: OLLAMA_MODEL, spokenText });
      } catch {
        const fallback = converseWithSahara(text, family, todayStr, nowMin, lang);
        return sendJson(res, 200, { ok: true, engine: "rule-fallback", spokenText: fallback.spokenText });
      }
    }

    // POST /api/family/:code/personalize — AI-generated dynamic suggestions, greeting & clinical insight
    if (method === "POST" && rest === "/personalize") {
      const family = await store.getFamily(code);
      if (!family) return sendJson(res, 404, { ok: false, error: "Family not found" });
      const body = await readJsonBody(req);
      const todayStr = body.date || localDateStr();
      const nowMin = Number.isFinite(Number(body.nowMin))
        ? Number(body.nowMin)
        : (new Date().getHours() * 60 + new Date().getMinutes());
      const lang = body.lang === "hi" ? "hi" : "en";

      try {
        const result = await generatePersonalization({ family, todayStr, nowMin, lang });
        return sendJson(res, 200, result);
      } catch {
        return sendJson(res, 200, { ok: false, engine: "fallback", suggestions: [] });
      }
    }

    // PATCH /api/family/:code/profile
    if (method === "PATCH" && rest === "/profile") {
      const body = await readJsonBody(req);
      const family = await store.updateProfile(code, body);
      if (!family) return sendJson(res, 404, { ok: false, error: "Family not found" });
      return sendJson(res, 200, { ok: true, family });
    }

    // POST /api/family/:code/medicines
    if (method === "POST" && rest === "/medicines") {
      const body = await readJsonBody(req);
      const result = await store.addMedicine(code, body);
      if (result.error) {
        const status = result.error === "family_not_found" ? 404 : 400;
        return sendJson(res, status, { ok: false, error: result.error });
      }
      return sendJson(res, 201, result);
    }

    // PATCH / DELETE /api/family/:code/medicines/:id
    const medMatch = /^\/medicines\/([A-Za-z0-9_-]+)$/.exec(rest);
    if (medMatch) {
      const medId = medMatch[1];
      if (method === "PATCH") {
        const body = await readJsonBody(req);
        const result = await store.updateMedicine(code, medId, body);
        if (result.error) {
          const status = result.error.endsWith("not_found") ? 404 : 400;
          return sendJson(res, status, { ok: false, error: result.error });
        }
        return sendJson(res, 200, result);
      }
      if (method === "DELETE") {
        const result = await store.deleteMedicine(code, medId);
        if (result.error) return sendJson(res, 404, { ok: false, error: result.error });
        return sendJson(res, 200, result);
      }
    }

    // POST /api/family/:code/doses/take
    if (method === "POST" && rest === "/doses/take") {
      const body = await readJsonBody(req);
      const result = await store.takeDose(code, body);
      if (result.conflict) return sendJson(res, 409, result);
      if (result.error) return sendJson(res, 404, { ok: false, error: result.error });
      return sendJson(res, 200, result);
    }

    // POST /api/family/:code/doses/undo
    if (method === "POST" && rest === "/doses/undo") {
      const body = await readJsonBody(req);
      const result = await store.undoDose(code, body);
      if (result.error) return sendJson(res, 404, { ok: false, error: result.error });
      return sendJson(res, 200, result);
    }

    // POST /api/family/:code/vitals
    if (method === "POST" && rest === "/vitals") {
      const body = await readJsonBody(req);
      const result = await store.addVitals(code, body);
      if (result.error) {
        const status = result.error === "family_not_found" ? 404 : 400;
        return sendJson(res, status, { ok: false, error: result.error });
      }
      return sendJson(res, 201, result);
    }

    // POST /api/family/:code/alerts/escalate
    if (method === "POST" && rest === "/alerts/escalate") {
      const body = await readJsonBody(req);
      const result = await store.escalateAlert(code, body);
      if (result.error) return sendJson(res, 404, { ok: false, error: result.error });
      return sendJson(res, 200, result);
    }

    // POST /api/family/:code/alerts/ack/:id
    const ackMatch = /^\/alerts\/ack\/([A-Za-z0-9_-]+)$/.exec(rest);
    if (method === "POST" && ackMatch) {
      const result = await store.ackAlert(code, ackMatch[1]);
      if (result.error) return sendJson(res, 404, { ok: false, error: result.error });
      return sendJson(res, 200, result);
    }

    return sendJson(res, 404, { ok: false, error: "Not found" });
  } catch (err) {
    return sendJson(res, err.status || 500, { ok: false, error: err.message || "Server error" });
  }
}

export function createAppServer({ dataFile = DEFAULT_DATA_FILE } = {}) {
  const store = createFamilyStore(dataFile);

  return createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/")) {
      return handleApi(req, res, url, store);
    }

    let path = decodeURIComponent(url.pathname);
    if (path === "/") path = "/index.html";
    const rel = normalize(path).replace(/^[/\\]+/, "");
    const allowed = PUBLIC_PATHS.some((p) => (p.endsWith("/") ? rel.startsWith(p) : rel === p));
    if (!allowed || rel.includes("..")) {
      res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
      return;
    }
    try {
      const body = await readFile(join(ROOT, rel));
      const type = TYPES[extname(rel)] || "application/octet-stream";
      res.writeHead(200, { "content-type": type, "cache-control": "no-cache" }).end(body);
    } catch {
      res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const PORT = Number(process.env.PORT) || 3000;
  const server = createAppServer();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`SAHARA running at http://localhost:${PORT}`);
  });
}
