#!/bin/sh
set -e

# Pick the clean isolated Python venv inside Docker (/opt/venv) or local dev (.venv-tts)
if [ -x "/opt/venv/bin/python" ]; then
  PY="/opt/venv/bin/python"
elif [ -x ".venv-tts/bin/python" ]; then
  PY=".venv-tts/bin/python"
else
  PY="python3"
fi

# Start the zero-key Indian Neural TTS worker in the background
"$PY" src/tts_server.py &

# Start the SAHARA Node web + API server in the foreground on PORT (default 3000)
exec node server.js
