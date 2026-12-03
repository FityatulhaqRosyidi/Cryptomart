FROM node:22-bookworm-slim AS base
WORKDIR /app/backend
COPY backend/package*.json ./

FROM base AS test
RUN npm ci
COPY frontend/package*.json /app/frontend/
RUN npm ci --prefix /app/frontend
COPY frontend/src /app/frontend/src
COPY backend/ ./
CMD ["npm", "test"]

FROM base AS runtime
RUN npm ci --omit=dev && mkdir -p /data && chown node:node /data
COPY backend/src ./src
COPY backend/tsconfig.json backend/profiles.json ./
COPY frontend/package.json /app/frontend/
COPY frontend/src/config/catalogDefaults.ts /app/frontend/src/config/
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "src/server.ts"]