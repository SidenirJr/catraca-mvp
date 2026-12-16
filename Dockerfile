FROM node:24-slim
ENV NODE_ENV=production TZ=America/Sao_Paulo PORT=3000 DB_PATH=/data/catraca.db
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY test ./test
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
