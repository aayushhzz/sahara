FROM node:22-slim

# Install Python + zero-key edge-tts for Indian Hindi (SwaraNeural) & English (NeerjaExpressiveNeural) voice
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 python3-pip \
  && pip3 install --no-cache-dir --break-system-packages edge-tts \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production PORT=3000 TTS_PORT=3001 TTS_URL=http://127.0.0.1:3001

COPY index.html server.js start.sh ./
COPY src ./src
RUN chmod +x start.sh

EXPOSE 3000
CMD ["./start.sh"]
