FROM node:20-bookworm-slim

WORKDIR /app/backend

ENV NODE_ENV=production

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY backend/src ./src
COPY frontend /app/frontend
COPY shared /app/shared

EXPOSE 8080

CMD ["npm", "start"]
