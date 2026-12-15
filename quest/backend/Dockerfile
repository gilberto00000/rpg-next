FROM python:3.14-slim-bookworm
WORKDIR /app/backend
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY base44/entities /app/base44/entities
COPY backend ./
RUN useradd --create-home quest && mkdir -p media && chown quest media
USER quest
CMD ["python","manage.py","runserver","0.0.0.0:8000","--noreload"]
