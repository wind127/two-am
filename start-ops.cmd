@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node --input-type=module -e "import 'node:sqlite'" >nul 2>&1
if errorlevel 1 (
  echo Node.js with SQLite is required. Install Node.js 22.17 or newer 22.x, then try again.
  pause
  exit /b 1
)
if not exist "data\two-am.sqlite" (
  echo Start the apartment with start-two-am.cmd first.
  pause
  exit /b 1
)
set DATA_DIR=./data
echo Night Apartment local desk. Keep your link private. Press Ctrl+C to stop.
node scripts/ops.js
if errorlevel 1 pause
