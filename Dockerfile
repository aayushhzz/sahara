FROM node:22-slim

# Set up a clean isolated Python virtual environment for the zero-key Indian Neural TTS worker
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-venv \
  && python3 -m venv /opt/venv \
  && /opt/venv/bin/pip install --no-cache-dir --upgrade pip \
  && /opt/venv/bin/pip install --no-cache-dir edge-tts \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    TTS_PORT=3001 \
    TTS_URL=http://127.0.0.1:3001 \
    PATH="/opt/venv/bin:$PATH"

COPY index.html server.js start.sh ./
COPY src ./src
RUN mkdir -p /app/data && chmod +x /app/start.sh

EXPOSE 3000
CMD ["./start.sh"]
