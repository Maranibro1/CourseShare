@echo off
REM Double-click this file to start Gesture Control on Windows.
REM The first run sets everything up automatically (takes a few minutes).
cd /d "%~dp0"

where py >nul 2>nul
if %errorlevel%==0 (
    py -3 start.py %*
    goto done
)
python --version >nul 2>nul
if %errorlevel%==0 (
    python start.py %*
    goto done
)

echo.
echo Python is not installed on this computer.
echo.
echo Option 1: type Y and press Enter to install it automatically now.
echo Option 2: install it from https://www.python.org/downloads/
echo           (on the first screen, tick "Add python.exe to PATH").
echo.
set /p answer=Install Python 3.12 now? (Y/N): 
if /i "%answer%"=="Y" (
    winget install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
    echo.
    echo Done. Please close this window and double-click run_windows.bat again.
)

:done
echo.
pause
