@echo off
setlocal
cd /d "%~dp0"
set DATA_DIR=./data
echo Night Apartment local desk. Keep your link private. Press Ctrl+C to stop.
node scripts/ops.js
if errorlevel 1 pause
