FROM node:22-bookworm-slim AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM node:22-bookworm-slim AS app
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends poppler-utils \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/uploads/figures \
    && chown -R node:node /app/uploads
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src/ ./src/
COPY web/lib/lab.mjs ./web/lib/lab.mjs
COPY server.js ./
COPY --from=web /app/web/dist ./web/dist
USER node
EXPOSE 5000
CMD ["node", "server.js"]
