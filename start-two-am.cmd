@echo off
setlocal
cd /d "%~dp0"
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
