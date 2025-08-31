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
import asyncio
import threading
from urllib.parse import urlparse, parse_qs, urlunparse
import websockets

# --- Configuration ---
# Set the target voice file. Must be a clean, high-quality .wav file.
SPEAKER_WAV_PATH = "kanye_voice_prompt.wav"
# Set the port for the HTTP server
PORT = 9001
# WebSocket relay port (browser/Nginx connects here; this relay dials Google)
WS_PROXY_PORT = int(os.environ.get('WS_PROXY_PORT', '9002'))
# Upstream base for Google Generative Language WebSocket
UPSTREAM_WS_BASE = 'wss://generativelanguage.googleapis.com'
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

# --- Voice Tuning Defaults (no env required) ---
DEFAULT_RATE = 1.01           # Slightly faster for reduced drag
DEFAULT_GAP_MS = 0            # No artificial gaps (full-utterance synthesis)
DEFAULT_PEAK = 0.96           # Peak normalization
DEFAULT_PITCH_SEMITONES = 0.5 # Slightly higher pitch for a more human brightness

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

def split_sentences(text: str):
    """Lightweight sentence splitter to encourage better prosody."""
    # Split by ., !, ? keeping punctuation
    parts = re.split(r"([.!?]+)\s+", text.strip())
    sentences = []
    for i in range(0, len(parts), 2):
        core = parts[i].strip()
        if not core:
            continue
        punct = parts[i+1] if i+1 < len(parts) else ""
        sentences.append((core + punct).strip())
    if not sentences:
        sentences = [text.strip()]
    return sentences

def normalize_audio(wav: np.ndarray, target_peak: float = 0.95) -> np.ndarray:
    if wav.size == 0:
        return wav
    peak = np.max(np.abs(wav))
    if peak == 0:
        return wav
    return (wav / peak) * target_peak

def change_speed(wav: np.ndarray, factor: float) -> np.ndarray:
    """
    Simple resampling-based time scaling (affects pitch slightly).
    factor < 1.0 slows down; > 1.0 speeds up. Keep close to 1.0 to avoid artifacts.
    """
    if factor <= 0 or wav.size < 2:
        return wav
    x_old = np.linspace(0, 1, num=wav.shape[0], endpoint=False)
    x_new = np.linspace(0, 1, num=int(wav.shape[0] / factor), endpoint=False)
    return np.interp(x_new, x_old, wav).astype(wav.dtype)

def pitch_shift_preserve_length(wav: np.ndarray, semitones: float) -> np.ndarray:
    """Approximate pitch shift without external deps.
    Small shifts (-2..+2) recommended. Preserves duration by compensating speed.
    """
    if wav.size < 2 or abs(semitones) < 1e-3:
        return wav
    pitch_factor = float(2 ** (semitones / 12.0))
    # Change pitch by resampling (affects speed), then restore duration with opposite speed change
    pitched = change_speed(wav, factor=(1.0 / pitch_factor))
    restored = change_speed(pitched, factor=pitch_factor)
    # Ensure length matches original using final interpolation
    if restored.shape[0] != wav.shape[0]:
        x_old = np.linspace(0, 1, num=restored.shape[0], endpoint=False)
        x_new = np.linspace(0, 1, num=wav.shape[0], endpoint=False)
        restored = np.interp(x_new, x_old, restored).astype(wav.dtype)
    return restored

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

    # Tunables (hardcoded defaults)
    rate = DEFAULT_RATE
    gap_ms = DEFAULT_GAP_MS
    peak = DEFAULT_PEAK
    pitch_semitones = DEFAULT_PITCH_SEMITONES
    
    # Use cache to avoid re-synthesizing the same text
    cache_key = f"{clean_text}|r={rate}|g={gap_ms}|pk={peak}|pt={pitch_semitones}"
    if cache_key in audio_cache:
        print(f"INFO: Serving from cache: '{clean_text[:50]}...'")
        return send_file(
            io.BytesIO(audio_cache[cache_key]),
            mimetype='audio/wav',
            as_attachment=False
        )

    print(f"INFO: Synthesizing new audio for: '{clean_text[:50]}...'")

    try:
        # Generate speech in a single pass to avoid inter-chunk artifacts
        sr = tts_model.synthesizer.output_sample_rate
        wav_output = tts_model.tts(
            text=clean_text,
            speaker_wav=SPEAKER_WAV_PATH,
            language="en"
        )
        wav_output = np.array(wav_output, dtype=np.float32)
        # Apply pitch then rate on the full utterance
        wav_output = pitch_shift_preserve_length(wav_output, semitones=pitch_semitones)
        wav_output = change_speed(wav_output, factor=rate)
        wav_output = normalize_audio(wav_output, target_peak=peak)

        # Convert numpy array to a WAV file in a memory buffer
        # The soundfile library is required as the TTS model returns a numpy array, not raw bytes.
        wav_buffer = io.BytesIO()
        sf.write(wav_buffer, np.array(wav_output), sr, format='WAV')
        
        # Read the buffer content for caching and sending
        wav_buffer.seek(0)
        audio_data = wav_buffer.read()
        
        # Store in cache
        audio_cache[cache_key] = audio_data

        # Return the audio data from the buffer
        return send_file(
            io.BytesIO(audio_data),
            mimetype='audio/wav',
            as_attachment=False
        )
    except Exception as e:
        print(f"ERROR: An error occurred during TTS synthesis: {e}")
        return jsonify({"error": "Failed to synthesize audio", "details": str(e)}), 500

# --- WebSocket Relay (top-level so it can autostart under gunicorn) ---
async def ws_proxy_handler(websocket, path):
    """
    Bidirectional relay between client and Google WS. Expects api key from client.
    Usage from browser: ws://<host>:WS_PROXY_PORT/<upstream_path>?api_key=KEY&<original_query>
    Example upstream_path: /ws/models/lyria-realtime-exp
    """
    try:
        # Parse query
        parsed = urlparse(path)
        qs = parse_qs(parsed.query)
        api_key = (qs.get('api_key') or qs.get('apikey') or qs.get('key') or [None])[0]
        if not api_key:
            await websocket.close(code=4401, reason='Missing api_key in query')
            return

        # Build upstream URL: base + path (excluding any local prefix), keep original query minus api_key
        filtered_qs = {k: v for k, v in qs.items() if k not in ('api_key', 'apikey', 'key')}
        query = '&'.join([f"{k}={v[0]}" for k, v in filtered_qs.items()]) if filtered_qs else ''
        upstream_path = parsed.path
        # If proxied via nginx location /ws-relay/, strip that prefix
        if upstream_path.startswith('/ws-relay'):
            upstream_path = upstream_path[len('/ws-relay'):] or '/'
        upstream_url = f"{UPSTREAM_WS_BASE}{upstream_path}"
        if query:
            upstream_url += f"?{query}"

        # Preserve subprotocols if any
        client_subprotocol = websocket.request_headers.get('Sec-WebSocket-Protocol')
        subprotocols = [p.strip() for p in client_subprotocol.split(',')] if client_subprotocol else None

        # Extra headers including API key
        extra_headers = [
            ('x-goog-api-key', api_key),
        ]

        # Dial upstream
        async with websockets.connect(
            upstream_url,
            extra_headers=extra_headers,
            subprotocols=subprotocols,
            max_size=None,
            ping_interval=20,
            ping_timeout=20,
        ) as upstream:

            async def c2u():
                # client->upstream
                try:
                    async for msg in websocket:
                        if isinstance(msg, (bytes, bytearray)):
                            await upstream.send(msg)
                        else:
                            await upstream.send(msg)
                except Exception:
                    # Client closed or error
                    try:
                        await upstream.close()
                    except Exception:
                        pass

            async def u2c():
                # upstream->client
                try:
                    async for msg in upstream:
                        if isinstance(msg, (bytes, bytearray)):
                            await websocket.send(msg)
                        else:
                            await websocket.send(msg)
                except Exception:
                    # Upstream closed or error
                    try:
                        await websocket.close()
                    except Exception:
                        pass

            await asyncio.gather(c2u(), u2c())

    except websockets.InvalidStatusCode as e:
        # Bubble a readable close reason to client
        try:
            await websocket.close(code=4400, reason=f'Upstream rejected: {e.status_code}')
        except Exception:
            pass
    except Exception as e:
        try:
            await websocket.close(code=1011, reason='Proxy error')
        except Exception:
            pass

async def run_ws_server():
    async with websockets.serve(ws_proxy_handler, '0.0.0.0', WS_PROXY_PORT, max_size=None):
        print(f"INFO: WS proxy listening on ws://0.0.0.0:{WS_PROXY_PORT}")
        await asyncio.Future()  # run forever

def start_ws_proxy_background():
    """Start the WS relay in a daemon thread. Safe to call multiple times."""
    # Avoid starting multiple times
    if getattr(start_ws_proxy_background, "_started", False):
        return
    setattr(start_ws_proxy_background, "_started", True)

    def _runner():
        try:
            asyncio.run(run_ws_server())
        except Exception as e:
            print(f"ERROR: WS proxy crashed: {e}")

    t = threading.Thread(target=_runner, daemon=True)
    t.start()

# Autostart the WS relay when imported (e.g., under gunicorn) if enabled
if os.environ.get('WS_PROXY_AUTOSTART', '1') == '1':
    start_ws_proxy_background()

if __name__ == '__main__':
    # When running directly: start WS relay and Flask dev server
    start_ws_proxy_background()
    app.run(host='0.0.0.0', port=PORT, debug=True)
