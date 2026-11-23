FROM node:22-bookworm-slim AS build 
WORKDIR /app

COPY frontend/package*.json ./
RUN npm ci 

COPY frontend/index.html frontend/vite.config.ts frontend/tsconfig*.json ./ 
COPY frontend/src ./src
RUN npm run build

FROM nginx:stable-alpine
COPY --from=build /app/dist /usr/share/nginx/html
