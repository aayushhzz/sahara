FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY index.html server.js ./
COPY src ./src
EXPOSE 3000
CMD ["node", "server.js"]
