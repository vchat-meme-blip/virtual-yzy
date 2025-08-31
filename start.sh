#!/bin/sh

# Start the Python backend server in the background
echo "Starting Python backend server on port 9000..."
python3 server.py &

# Start the frontend server in the foreground using 'serve'
# It will serve the 'dist' directory on port 8080
echo "Starting frontend server on port 8080..."
# Use the PORT environment variable provided by Digital Ocean for the frontend
# Default to 8080 if PORT is not set
serve -s dist -l tcp://0.0.0.0:${PORT:-8080}
