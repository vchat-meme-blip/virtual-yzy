#!/bin/sh
# Enhanced startup script with detailed logging for troubleshooting

log_step() {
    echo "[$(date -u '+%Y-%m-%d %H:%M:%S')] $1"
}

# Print system info
log_step "Starting AI-YZY backend"
log_step "System info: $(uname -a)"
log_step "Python version: $(python --version 2>&1)"
log_step "Pip version: $(pip --version)"

# Verify critical dependencies are installed
log_step "Checking installed packages:"
pip list | grep -E 'numpy|numba|torch|chatterbox-tts|librosa'

# Try importing critical modules to validate installations
log_step "Validating imports..."
(
python -c 'import sys; modules=["numpy", "torch", "librosa", "perth", "chatterbox.tts"]; failed=False; print("Validating imports..."); [print(f"  {m}: OK") if __import__(m) is not None else exec("raise ImportError") for m in modules]' \
) || log_step "WARNING: Some imports failed but continuing..."

# Check if the compatibility layer exists and works
if [ ! -f "/app/resemble_perth.py" ]; then
    log_step "Creating resemble_perth compatibility layer..."
    echo '"""
Compatibility layer for resemble_perth to fix import issues.
This module simply re-exports all functionality from the installed perth package.
"""
try:
    # Import all contents from the actual perth module
    from perth import *
    print("resemble_perth compatibility layer loaded successfully")
except ImportError as e:
    print(f"Error importing perth: {e}")
    raise ImportError(f"Failed to load compatibility layer for resemble_perth. Original error: {e}")' > /app/resemble_perth.py
fi

# Start Gunicorn with detailed logging
log_step "Starting Gunicorn server..."
# Using exec to replace the current process with Gunicorn
# Increased timeout to 10 minutes (600 seconds) for long synthesis tasks
exec gunicorn \
    --bind 0.0.0.0:9001 \
    --workers 1 \
    --timeout 600 \
    --log-level debug \
    --error-logfile - \
    --access-logfile - \
    server:app
