# Use official Python image
FROM python:3.12-slim

# Prevent Python from writing pyc files
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Set working directory inside container
WORKDIR /app

# Copy requirements first (for Docker layer caching later)
COPY requirements.txt .

# Install Python dependencies + in-process selfy-engine package
ARG SELFY_ENGINE_SPEC=git+https://github.com/Emeralden/selfy-engine.git
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir -r requirements.txt \
    && pip install --no-cache-dir "${SELFY_ENGINE_SPEC}"

# Copy project files
COPY . .

# Expose FastAPI port
EXPOSE 8000

# Run the app with Uvicorn
CMD ["uvicorn", "SelfyAPI.main:app", "--host", "0.0.0.0", "--port", "8000"]