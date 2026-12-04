@echo off
title ZenMeter Local Hardware Agent
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing dependencies for Local Hardware Agent...
  call npm install
)

echo Starting ZenMeter Local Hardware Agent on http://127.0.0.1:4199 ...
node server.js
pause
