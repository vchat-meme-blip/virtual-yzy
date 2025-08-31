@echo off
echo Starting AI YZY application...

:: Start the Python backend server
start cmd /k "echo Starting Python backend server on port 9001... && py server.py"

:: Start the frontend server
start cmd /k "echo Starting frontend server on port 8080... && npx http-server . --port 8080"

echo Both servers are starting...
echo.
echo Frontend will be available at: http://localhost:8080
echo Python backend will be available at: http://localhost:9001
echo.
echo Press any key to stop both servers...
pause > nul

:: This will close all instances of cmd.exe that were started by this script
taskkill /F /IM cmd.exe /T

exit
