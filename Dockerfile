# syntax=docker/dockerfile:1

FROM node:24-slim AS base
WORKDIR /app
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g pnpm@12.25.1

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM base AS runtime
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV PGLITE_PATH=/app/data/pglite
ENV COOKIE_SECURE=true
ENV TRUST_PROXY=true
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
COPY --from=build /app/data/catalogo-verificado.json ./data/catalogo-verificado.json
COPY --from=build /app/data/catalogo-inicial.json ./data/catalogo-inicial.json
COPY --from=build /app/data/fuente ./data/fuente
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/.env.example ./.env.example
RUN mkdir -p /app/data
EXPOSE 8080
CMD ["sh", "-c", "node dist-server/server/setup.js && node dist-server/server/index.js"]
