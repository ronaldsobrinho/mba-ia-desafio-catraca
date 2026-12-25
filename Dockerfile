FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
# Mais tentativas e menos conexões: uma oscilação de rede não derruba a primeira subida.
RUN npm ci --no-audit --no-fund --fetch-retries=8 --fetch-retry-mintimeout=1000 --maxsockets=6
COPY prisma ./prisma
RUN npx prisma generate --allow-no-models
COPY . .
CMD ["sh", "-c", "npx prisma migrate deploy && node --import tsx prisma/seed.ts && exec node --import tsx src/main.ts"]
