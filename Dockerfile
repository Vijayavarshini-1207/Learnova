# ---- 1) build the React website ----
FROM node:20-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci || npm install
COPY frontend/ ./
# Render passes environment variables with these names to the build
ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_SENTRY_DSN=""
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID VITE_SENTRY_DSN=$VITE_SENTRY_DSN
RUN npm run build

# ---- 2) run the FastAPI backend, which also serves the website ----
FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend/ ./backend/
COPY --from=web /web/dist ./frontend/dist
WORKDIR /app/backend
ENV PORT=10000
CMD ["sh", "-c", "uvicorn main:server --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
