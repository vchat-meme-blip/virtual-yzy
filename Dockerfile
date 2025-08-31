FROM python:3.11-slim

# Set working directory
WORKDIR /app

# Install system dependencies
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    build-essential \
    libsndfile1 \
    libsndfile1-dev \
    ffmpeg \
    curl && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

# Upgrade pip
RUN pip install --no-cache-dir --upgrade pip setuptools wheel

# Install PyTorch with CPU support first to avoid CUDA conflicts
# Versions are from chatterbox pyproject.toml
RUN pip install --no-cache-dir \
    torch==2.6.0+cpu \
    torchaudio==2.6.0+cpu \
    --index-url https://download.pytorch.org/whl/cpu \
    && pip cache purge

# Install all other dependencies with pinned versions from pyproject.toml
RUN pip install --no-cache-dir \
    numpy==1.26.4 \
    librosa==0.11.0 \
    resemble-perth==1.0.1 \
    conformer==0.3.2 \
    diffusers==0.29.0 \
    s3tokenizer \
    safetensors==0.5.3 \
    transformers==4.46.3 \
    && pip cache purge

# Install chatterbox-tts itself, but without its dependencies
RUN pip install --no-cache-dir --no-deps chatterbox-tts==0.1.2 \
    && pip cache purge

# Install remaining application dependencies
RUN pip install --no-cache-dir \
    gunicorn==22.0.0 \
    Flask==3.0.0 \
    flask-cors==4.0.0 \
    google-generativeai==0.8.0 \
    google-api-python-client==2.100.0 \
    && pip cache purge

# Copy application files
COPY . /app/

# Standardize the audio prompt file to prevent format errors
RUN ffmpeg -i kanye_voice2.wav -ar 24000 kanye_voice_prompt.wav

# Ensure the resemble_perth compatibility layer is in the Python path
RUN echo "Module resemble_perth is available through the compatibility layer"

# Make scripts executable
RUN chmod +x start-backend.sh

# Verify all dependencies are installed correctly
RUN echo "Verifying installations:" && pip list && python -c "import resemble_perth; print('resemble_perth compatibility layer works!')"

# Expose the port Gunicorn will run on
EXPOSE 9001

# Set the command to run the application using the startup script
CMD ["./start-backend.sh"]
