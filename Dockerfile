FROM node:20-alpine AS base
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY scripts ./scripts
COPY docs ./docs
COPY data/.gitkeep ./data/.gitkeep
COPY .env.example ./.env.example

ENV NODE_ENV=production
EXPOSE 3100
CMD ["node", "src/index.js"]
