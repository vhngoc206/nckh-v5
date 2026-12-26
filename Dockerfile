# Một container chạy cả giao diện React và backend FastAPI + model V5 (deploy Render)

# 1) Build giao diện
FROM node:22-alpine AS web
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig*.json ./
COPY public public
COPY src src
RUN npm run build

# 2) Backend + kết quả model
FROM python:3.12-slim
WORKDIR /srv
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
COPY backend/requirements.txt backend/requirements.txt
RUN pip install -r backend/requirements.txt
COPY model model
COPY backend backend
# Nếu repo chưa có backend/app/data/v5_model.json (GitHub Action chưa chạy) thì dựng ngay từ FRN-50K lúc build image
RUN if [ ! -f backend/app/data/v5_model.json ]; then \
      apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/* && \
      pip install -r model/requirements-build.txt && \
      python -m model.build_v5 --cache /tmp/frn --out backend/app/data --boot 30 && rm -rf /tmp/frn ; \
    fi
COPY --from=web /web/dist dist
ENV PORT=10000
EXPOSE 10000
CMD ["sh", "-c", "uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT}"]
