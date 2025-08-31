@echo off
echo Checking Python environment...
echo.

where python 2>nul
if %errorlevel% neq 0 (
    echo Python is not found in your PATH.
    echo.
    echo You need to install Python from: https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation.
) else (
    echo Python is installed:
    python --version
)

echo.
pause
