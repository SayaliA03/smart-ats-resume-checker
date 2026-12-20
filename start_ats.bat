@echo off
setlocal
cd /d "%~dp0"

echo ==================================================
echo   SmartATS - PDF Resume & ATS Score Checker
echo ==================================================
echo.

set "PY="
where python >nul 2>nul && set "PY=python"
if not defined PY (
  where py >nul 2>nul && set "PY=py"
)

if not defined PY (
  echo [ERROR] Python is not installed or not in PATH.
  echo Please install Python 3.9+ from https://www.python.org/downloads/
  echo Check "Add Python to PATH" during installation.
  pause
  exit /b 1
)

echo [1/2] Checking pypdf for accurate PDF resume parsing...
%PY% -c "import pypdf" >nul 2>nul
if errorlevel 1 (
  echo Installing pypdf...
  %PY% -m pip install -q -r requirements.txt
  if errorlevel 1 (
    echo [INFO] Could not install pypdf. Using built-in fallback PDF parser.
  ) else (
    echo pypdf installed successfully!
  )
) else (
  echo pypdf is already installed.
)

echo.
echo [2/2] Starting SmartATS server...
echo Keep this window OPEN while using the website.
echo.
%PY% app.py
pause
