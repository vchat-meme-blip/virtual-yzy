"""
Compatibility layer for resemble_perth to fix import issues.
This module simply re-exports all functionality from the installed resemble-perth package.
"""
try:
    # Import all contents from the actual perth module
    from perth import *
    print("resemble_perth compatibility layer loaded successfully")
except ImportError as e:
    print(f"Error importing perth: {e}")
    raise ImportError(f"Failed to load compatibility layer for resemble_perth. Original error: {e}")
