# Image de production pour Cloud Run. Cloud Run fournit PORT (8080 par
# défaut) à l'exécution ; main.ts le lit déjà via process.env.PORT.
#
# Base Debian "slim" plutôt qu'Alpine : le moteur Prisma a besoin de libssl,
# qu'Alpine (musl) ne fournit pas nativement dans la version attendue.
# openssl est installé explicitement : les images node:*-slim ne l'incluent
# pas par défaut, et sans lui Prisma échoue à détecter la version d'OpenSSL
# (et génère alors un moteur pour la mauvaise cible).
#
# Simplification volontaire : l'image finale embarque node_modules au complet
# (y compris les devDependencies) plutôt qu'un node_modules "prod only"
# régénéré séparément — plus simple et plus fiable à maintenir pour une
# première version, au prix d'une image un peu plus grosse.

FROM node:20-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:20-slim AS build
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

FROM node:20-slim AS runtime
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./package.json
EXPOSE 8080
CMD ["node", "dist/main.js"]
