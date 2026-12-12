@echo off
setlocal
cd /d "%~dp0" || exit /b 1
node --input-type=module -e "import 'node:sqlite'" >nul 2>&1
if errorlevel 1 (
  echo Node.js with SQLite is required. Install Node.js 22.17 or newer 22.x, then try again.
  pause
  exit /b 1
)
set HOST=127.0.0.1
set PORT=3000
set DATA_DIR=./data
set PUBLIC_ORIGIN=
set TRUST_PROXY=0
set PILOT_HASH=
echo Night Apartment - open http://127.0.0.1:3000/ in your browser.
echo Keep this window open. Press Ctrl+C to stop.
node server.js
if errorlevel 1 pause
