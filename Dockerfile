# Una sola imagen para los dos procesos: la web y el bot de WhatsApp.
FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Una dependencia de Baileys se baja de GitHub: por eso hace falta git, y que use https en vez de ssh.
FROM base AS con-git
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/* \
 && git config --system url."https://github.com/".insteadOf "ssh://git@github.com/" \
 && git config --system --add url."https://github.com/".insteadOf "git@github.com:"
COPY package.json package-lock.json ./

FROM con-git AS construccion
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM con-git AS dependencias
RUN npm ci --omit=dev --no-audit --no-fund

FROM base
ENV NODE_ENV=production
COPY --chown=node:node --from=dependencias /app/node_modules ./node_modules
COPY --chown=node:node --from=construccion /app/.next ./.next
COPY --chown=node:node package.json next.config.ts tsconfig.json ./
COPY --chown=node:node db ./db
COPY --chown=node:node scripts ./scripts
COPY --chown=node:node src ./src
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start"]
