@echo off
title Family Tree
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%PATH%"
set "URL=http://localhost:5173"

where node >nul 2>nul
if errorlevel 1 goto nonode

rem If the app is already running, just open it.
curl.exe -s -m 3 %URL% 2>nul | findstr /c:"Our Family Tree" >nul
if not errorlevel 1 goto running

if exist "node_modules\vite\bin\vite.js" goto run
echo Getting things ready. This only happens once and needs the internet...
call npm.cmd ci --no-audit --no-fund
if errorlevel 1 goto failed

:run
echo.
echo   Your family tree is opening in your web browser.
echo   Keep this window open while you use it.
echo   Close this window when you are finished.
echo.
rem The address must stay the same, because the browser keeps the autosaved tree under it.
node node_modules\vite\bin\vite.js --port 5173 --strictPort --open
if errorlevel 1 goto failed
exit /b 0

:running
start "" %URL%
exit /b 0

:nonode
echo Node.js is missing. Install the LTS version from https://nodejs.org and try again.
pause
exit /b 1

:failed
echo.
echo The app could not start. The message above says why.
pause
exit /b 1
