import os
import torch
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from TTS.api import TTS
import io
import re
import atexit
import soundfile as sf
import numpy as np

# --- Configuration ---
# Set the target voice file. Must be a clean, high-quality .wav file.
SPEAKER_WAV_PATH = "kanye_voice.wav" 
# Set the port for the server
PORT = 9001
# Set the model name
MODEL_NAME = "tts_models/multilingual/multi-dataset/xtts_v2"

# --- Model Loading ---
# Check if CUDA is available and select the device
device = "cuda" if torch.cuda.is_available() else "cpu"
print(f"INFO: Using device: {device}")

tts_model = None
model_load_error = None

# Check if the speaker file exists before attempting to load the model
if not os.path.exists(SPEAKER_WAV_PATH):
    model_load_error = f"Speaker file not found at '{SPEAKER_WAV_PATH}'. Please add the voice sample to the root directory."
    print(f"ERROR: {model_load_error}")
else:
    try:
        # Load the XTTS-v2 model only once on startup
        print(f"INFO: Loading TTS model: {MODEL_NAME}. This may take a moment...")
        tts_model = TTS(MODEL_NAME).to(device)
        print("INFO: TTS model loaded successfully.")
    except Exception as e:
        model_load_error = f"Failed to load TTS model: {e}"
        print(f"ERROR: {model_load_error}")

# --- Application Setup ---
app = Flask(__name__)
CORS(app)

# In-memory cache for synthesized audio
audio_cache = {}

def cleanup():
    """Clear memory caches on exit."""
    global audio_cache, tts_model
    if tts_model:
        print("INFO: Clearing caches and shutting down.")
        audio_cache.clear()
        del tts_model
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

atexit.register(cleanup)

def ssml_to_text(ssml):
    """
    A simple utility to strip SSML tags for TTS processing.
    """
    return re.sub('<[^>]*>', '', ssml).strip()

@app.route('/synthesize', methods=['POST'])
def synthesize():
    """
    Synthesizes speech from text.
    Expects JSON body with 'text' key.
    """
    if tts_model is None:
        error_message = model_load_error or "TTS model is not available. Check server logs for details."
        return jsonify({"error": error_message}), 503 # 503 Service Unavailable

    data = request.get_json()
    text = data.get('text')

    if not text:
        return jsonify({"error": "No text provided"}), 400

    # Clean the text by stripping SSML for synthesis
    clean_text = ssml_to_text(text)
    
    # Use cache to avoid re-synthesizing the same text
    if clean_text in audio_cache:
        print(f"INFO: Serving from cache: '{clean_text[:50]}...'")
        return send_file(
            io.BytesIO(audio_cache[clean_text]),
            mimetype='audio/wav',
            as_attachment=False
        )

    print(f"INFO: Synthesizing new audio for: '{clean_text[:50]}...'")

    try:
        # Generate speech (returns a numpy array)
        wav_output = tts_model.tts(
            text=clean_text,
            speaker_wav=SPEAKER_WAV_PATH,
            language="en"
        )
        
        # Convert numpy array to a WAV file in a memory buffer
        # The soundfile library is required as the TTS model returns a numpy array, not raw bytes.
        wav_buffer = io.BytesIO()
        sf.write(wav_buffer, np.array(wav_output), tts_model.synthesizer.output_sample_rate, format='WAV')
        
        # Read the buffer content for caching and sending
        wav_buffer.seek(0)
        audio_data = wav_buffer.read()
        
        # Store in cache
        audio_cache[clean_text] = audio_data

        # Return the audio data from the buffer
        return send_file(
            io.BytesIO(audio_data),
            mimetype='audio/wav',
            as_attachment=False
        )
    except Exception as e:
        print(f"ERROR: An error occurred during TTS synthesis: {e}")
        return jsonify({"error": "Failed to synthesize audio", "details": str(e)}), 500

if __name__ == '__main__':
    # For development, use Flask's built-in server.
    # For production, use a WSGI server like Gunicorn (see README.md).
    app.run(host='0.0.0.0', port=PORT, debug=True)
