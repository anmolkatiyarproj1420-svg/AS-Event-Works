FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV HOST=0.0.0.0

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --chown=node:node server.mjs index.html styles.css script.js ./
COPY --chown=node:node assets ./assets
COPY --chown=node:node js ./js
COPY --chown=node:node src ./src
RUN mkdir -p /app/data && chown node:node /app/data

USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD node -e "const port = process.env.PORT || 5000; fetch('http://127.0.0.1:' + port + '/api/health').then(response => process.exit(response.status === 200 ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.mjs"]
