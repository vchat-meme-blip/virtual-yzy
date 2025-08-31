#!/usr/bin/env python3
"""
Script to fix dependencies for AI YZY application
Installs all required dependencies for chatterbox-tts including numpy with correct version
"""
import os
import sys
import subprocess

def install_dependencies():
    try:
        # Install numpy first at compatible version
        print("Installing numpy at compatible version...")
        subprocess.check_call([sys.executable, "-m", "pip", "install", "--force-reinstall", "numpy==1.26.4"])
        
        # Install all missing dependencies for chatterbox-tts
        print("Installing missing dependencies for chatterbox-tts...")
        
        # List of dependencies to install
        dependencies = [
            "resemble-perth==1.0.1",  # Missing perth module
            "conformer==0.3.2",
            "diffusers==0.29.0",
            "s3tokenizer",
            "safetensors==0.5.3",
            "transformers==4.46.3",
            "librosa==0.11.0",
            "numba==0.59.0"
        ]
        
        # Install each dependency
        for dep in dependencies:
            print(f"Installing {dep}...")
            subprocess.check_call([sys.executable, "-m", "pip", "install", "--force-reinstall", dep])
        
        # Force reinstall chatterbox-tts to ensure dependencies are properly linked
        print("Reinstalling chatterbox-tts...")
        subprocess.check_call([sys.executable, "-m", "pip", "install", "--force-reinstall", "chatterbox-tts==0.1.2"])
        
        # Verify modules can be imported
        print("Verifying imports...")
        try:
            import numpy
            print(f"NumPy version: {numpy.__version__}")
            
            import numba
            print(f"Numba version: {numba.__version__}")
            
            # Try importing perth to verify it's installed
            import perth
            print("perth module successfully imported")
            
            # Try importing chatterbox.tts to verify it works
            from chatterbox.tts import ChatterboxTTS
            print("ChatterboxTTS successfully imported")
            
        except ImportError as e:
            print(f"Import verification failed: {str(e)}")
            raise
        
        print("All dependencies successfully installed")
    except Exception as e:
        print(f"Error installing dependencies: {str(e)}")
        sys.exit(1)

if __name__ == "__main__":
    install_dependencies()
