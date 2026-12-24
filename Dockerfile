FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS packages
RUN npm install -g pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM packages AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM packages AS runtime-deps
RUN pnpm install --prod --frozen-lockfile

FROM base AS app
ENV NODE_ENV=production PORT=3000
COPY --from=runtime-deps /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY package.json next.config.mjs ./
COPY public/ public/
COPY scripts/migrate.mjs scripts/preflight.mjs ./scripts/
COPY db/*.sql ./db/
USER node
CMD ["sh", "-ec", "node scripts/migrate.mjs && node scripts/preflight.mjs && exec node node_modules/next/dist/bin/next start -H 0.0.0.0"]
