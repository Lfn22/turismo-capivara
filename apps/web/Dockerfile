# === Builder ===
FROM node:22.12.0-alpine AS builder
WORKDIR /app
RUN npm install -g pnpm@10.32.1

COPY package.json ./
RUN printf 'onlyBuiltDependencies:\n  - sharp\n  - unrs-resolver\nallowBuilds:\n  sharp: true\n  unrs-resolver: true\n' > pnpm-workspace.yaml
RUN pnpm install --no-frozen-lockfile

COPY . .
# NEXT_PUBLIC_* são embutidas no JS do navegador durante o build. O Railway só repassa
# as variáveis do serviço ao build do Docker quando declaradas como ARG — sem isto o
# bundle saía com o fallback http://localhost:3333 e o navegador não alcançava a API.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_POSTHOG_KEY
ARG NEXT_PUBLIC_POSTHOG_HOST
ARG NEXT_PUBLIC_META_PIXEL_ID
# LANCAMENTO é lida no servidor (sem NEXT_PUBLIC_); como ARG, páginas pré-renderizadas no build também enxergam a data.
ARG LANCAMENTO
ENV NEXT_TELEMETRY_DISABLED=1
# Horários de passeio são de São Paulo: páginas renderizadas no servidor não podem sair em UTC
ENV TZ=America/Sao_Paulo
ENV NODE_ENV=production
RUN pnpm build

# === Runtime ===
FROM node:22.12.0-alpine
WORKDIR /app
RUN npm install -g pnpm@10.32.1

RUN addgroup -g 1001 -S nodejs && adduser -S -u 1001 nodejs
COPY --from=builder --chown=nodejs:nodejs /app/.next ./.next
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/public ./public
COPY --from=builder --chown=nodejs:nodejs /app/package.json ./
# `next start` lê o next.config em runtime (images.remotePatterns): sem ele, todo
# next/image remoto responde 400 "url parameter is not allowed"
COPY --from=builder --chown=nodejs:nodejs /app/next.config.ts ./

USER nodejs
EXPOSE 8080
ENV NODE_ENV=production PORT=8080 TZ=America/Sao_Paulo
CMD ["pnpm", "start"]
