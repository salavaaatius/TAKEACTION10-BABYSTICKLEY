@echo off
setlocal
cd /d "%~dp0"
if exist ".local\node.exe" set "PATH=%CD%\.local;%PATH%"
node.exe -e "process.exit(process.versions.node.split('.')[0] === '24' ? 0 : 1)" >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 and reopen this file.
  pause
  exit /b 1
)
node.exe scripts/start.mjs
set "result=%ERRORLEVEL%"
pause
exit /b %result%
