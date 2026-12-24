# Chạy ChatOS bằng Docker: docker build -t chatos . && docker run -p 3000:3000 --env-file .env chatos
# Bản chạy thật cần DATABASE_URL (Postgres/Supabase) và STAFF_TOKEN; xem README mục "Chạy bằng Docker".
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY tsconfig.json ./
COPY backend ./backend
COPY frontend ./frontend
COPY docs/AI-HOC.md ./docs/AI-HOC.md
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/version').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm", "start"]
