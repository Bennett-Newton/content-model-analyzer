# --- Backend: FastAPI + Uvicorn ---
FROM python:3.11-slim

# Keep Python lean and predictable in containers.
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# System deps (psycopg2-binary ships wheels, but keep libpq for safety).
RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app ./app

# Uploaded screenshots live here; mounted as a volume in compose.
RUN mkdir -p /app/uploads

EXPOSE 8000

# Uvicorn binds to all interfaces so the container port is reachable.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
