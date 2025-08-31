@echo off
echo Checking for Python installation...

where py >nul 2>&1
if %errorlevel% equ 0 (
    echo Python found!
    py --version
) else (
    echo Python not found in PATH
    echo Please install Python from https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation
    pause
    exit /b 1
)

echo Installing required Python packages...
py -m pip install --upgrade pip
py -m pip install -r requirements.txt

echo Setup completed successfully!
