FROM node:24-bookworm-slim AS build
WORKDIR /app/frontend
ENV NEXT_TELEMETRY_DISABLED=1 API_URL=http://api:8000
COPY frontend/package*.json ./
RUN npm ci --legacy-peer-deps
COPY src /app/src
COPY --chown=node frontend .
RUN chown node /app/frontend
USER node
RUN npm run build

ENV NODE_ENV=production
CMD ["npm","start"]
