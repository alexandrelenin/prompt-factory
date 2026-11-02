# Stage 1: build the React front-end with Vite
FROM node:20-alpine AS frontend
WORKDIR /build
# PocketBase URL baked into the Vite bundle (per-environment). Falls back to the
# hardcoded default in src/lib/pb.js when unset.
ARG VITE_PB_URL
ENV VITE_PB_URL=$VITE_PB_URL
COPY package.json package-lock.json ./
RUN npm install --no-audit --no-fund
COPY index.html vite.config.js postcss.config.js tailwind.config.js ./
COPY src ./src
RUN npm run build

# Stage 2: API server (Express) that also serves the built front-end
FROM node:20-alpine
WORKDIR /app
COPY api/package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY api/server.js ./
# Vigia da chave do provider (A07)
COPY api/lib ./lib
# API v1 (plano 011): /app/v1 importa '../../src/shared/x.js' → /src/shared
COPY api/v1 ./v1
COPY src/shared /src/shared
COPY src/lib/competitor-style-guide.json ./
COPY --from=frontend /build/dist ./public
ENV NODE_ENV=production
ENV PORT=3050
EXPOSE 3050
CMD ["node", "server.js"]
