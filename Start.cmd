@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 or newer is required to start this project.
  exit /b 1
) else (
  node.exe scripts/start.mjs
)
pause
