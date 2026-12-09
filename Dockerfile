# 다문화행복센터 홈페이지: 화면을 빌드한 뒤 API 서버로 함께 서비스합니다.
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=8787
EXPOSE 8787
CMD ["npx", "tsx", "server/index.ts"]
