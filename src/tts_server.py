"""Hybrid Neural TTS server for SAHARA.

Primary: edge-tts studio-grade Indian Neural voices (zero API key):
  - Hindi:   hi-IN-SwaraNeural (warm native Indian Hindi)
  - English: en-IN-NeerjaExpressiveNeural (expressive Indian English)
Offline fallback: local Kokoro-82M ONNX (kokoro-v1.0.int8.onnx, Apache 2.0).

Runs on 127.0.0.1:3001 (configurable via TTS_PORT).
"""
from __future__ import annotations

import asyncio
import io
import json
import os
import time
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import edge_tts

try:
    import soundfile as sf
    from kokoro_onnx import Kokoro
except ImportError:
    sf = None
    Kokoro = None

ROOT = Path(__file__).resolve().parent.parent
MODEL_PATH = Path(os.environ.get("KOKORO_MODEL", ROOT / "models" / "kokoro-v1.0.int8.onnx"))
VOICES_PATH = Path(os.environ.get("KOKORO_VOICES", ROOT / "models" / "voices-v1.0.bin"))
PORT = int(os.environ.get("TTS_PORT", "3001"))

EDGE_VOICES = {
    "hi": "hi-IN-SwaraNeural",
    "en": "en-IN-NeerjaExpressiveNeural",
}

KOKORO_VOICES = {
    "en": ("af_heart", "en-us"),
    "hi": ("hf_alpha", "hi"),
}

KOKORO = None
if Kokoro is not None and MODEL_PATH.exists() and VOICES_PATH.exists():
    print(f"Loading offline fallback Kokoro-82M ONNX from {MODEL_PATH}...", flush=True)
    t0 = time.perf_counter()
    KOKORO = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
    print(f"TTS ready in {time.perf_counter() - t0:.2f}s (Primary: Edge Neural; Offline Fallback: Kokoro-82M)", flush=True)
else:
    print("TTS ready (Primary: Edge Neural hi-IN-SwaraNeural / en-IN-NeerjaExpressiveNeural)", flush=True)

CACHE: OrderedDict[tuple[str, str], tuple[bytes, str, str]] = OrderedDict()
MAX_CACHE = 48


async def _edge_synthesize(text: str, voice: str) -> bytes:
    communicate = edge_tts.Communicate(text, voice=voice, rate="-2%")
    chunks: list[bytes] = []
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            chunks.append(chunk["data"])
    data = b"".join(chunks)
    if len(data) < 512:
        raise RuntimeError("Empty audio from edge-tts")
    return data


def _kokoro_synthesize(text: str, lang: str) -> bytes:
    if KOKORO is None or sf is None:
        raise RuntimeError("Offline Kokoro-82M model not installed in this environment")
    voice, phoneme_lang = KOKORO_VOICES.get(lang, KOKORO_VOICES["en"])
    samples, sr = KOKORO.create(text, voice=voice, speed=0.96, lang=phoneme_lang)
    buf = io.BytesIO()
    sf.write(buf, samples, sr, format="WAV", subtype="PCM_16")
    return buf.getvalue()


def synthesize_audio(text: str, lang: str = "en") -> tuple[bytes, str, str]:
    clean = " ".join(text.strip().split())[:600]
    if not clean:
        raise ValueError("Empty text")

    # Auto-detect Devanagari script so Hindi text always gets SwaraNeural even if lang wasn't switched
    has_devanagari = any("\u0900" <= ch <= "\u097f" for ch in clean)
    effective_lang = "hi" if (lang == "hi" or has_devanagari) else "en"

    key = (clean, effective_lang)
    if key in CACHE:
        CACHE.move_to_end(key)
        return CACHE[key]

    voice = EDGE_VOICES[effective_lang]
    try:
        mp3 = asyncio.run(_edge_synthesize(clean, voice))
        result = (mp3, "audio/mpeg", voice)
    except Exception:
        wav = _kokoro_synthesize(clean, effective_lang)
        result = (wav, "audio/wav", f"kokoro-82m-{effective_lang}")

    CACHE[key] = result
    if len(CACHE) > MAX_CACHE:
        CACHE.popitem(last=False)
    return result


class TTSHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:
        return

    def _send_json(self, status: int, data: dict) -> None:
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/health":
            self._send_json(200, {
                "ok": True,
                "engine": "edge-neural+kokoro-fallback",
                "voices": EDGE_VOICES,
            })
            return
        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self) -> None:
        if self.path != "/tts":
            self._send_json(404, {"ok": False, "error": "Not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(min(length, 32768))
            payload = json.loads(raw.decode("utf-8") or "{}")
            text = str(payload.get("text", ""))
            lang = str(payload.get("lang", "en"))

            audio, mime, voice_used = synthesize_audio(text, lang=lang)
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("X-TTS-Voice", voice_used)
            self.send_header("Content-Length", str(len(audio)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(audio)
        except Exception as exc:
            self._send_json(400, {"ok": False, "error": str(exc)})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), TTSHandler)
    print(f"SAHARA Neural TTS listening on http://127.0.0.1:{PORT}", flush=True)
    server.serve_forever()
