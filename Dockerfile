# Stage 1: Dependencies
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
# Install dependencies based on the preferred package manager
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund

# Stage 2: Builder
FROM node:20-alpine AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_QRIS_STATIC_PAYLOAD=""
ARG NODE_MAX_OLD_SPACE_SIZE=1024
ARG NEXT_BUILD_CPUS=1

# Environment variables must be present at build time
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_QRIS_STATIC_PAYLOAD=${NEXT_PUBLIC_QRIS_STATIC_PAYLOAD}
ENV NODE_OPTIONS="--max-old-space-size=${NODE_MAX_OLD_SPACE_SIZE}"
ENV NEXT_BUILD_CPUS=${NEXT_BUILD_CPUS}
ENV UV_THREADPOOL_SIZE=2
ENV RAYON_NUM_THREADS=1
ENV TOKIO_WORKER_THREADS=1

# Note: Server-side vars like POSTGRES_HOST, MINIO_ENDPOINT, JWT_SECRET
# are read at runtime and do not need to be baked into the image.
RUN npm run build

# Stage 3: Runner
FROM node:20-alpine AS runner
RUN apk add --no-cache libc6-compat
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Create a non-root user for security
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Set the correct permission for prerender cache
RUN mkdir .next
RUN chown nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/database/init-postgres.js ./database/init-postgres.js
COPY --from=builder --chown=nextjs:nodejs /app/database/schema.postgres.sql ./database/schema.postgres.sql

USER nextjs

EXPOSE 4000

ENV PORT=4000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
