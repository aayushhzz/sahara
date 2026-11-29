#!/bin/sh
set -e

# Start the zero-key Indian Neural TTS worker in the background
python3 src/tts_server.py &

# Start the SAHARA Node web + API server in the foreground on PORT (default 3000)
exec node server.js
