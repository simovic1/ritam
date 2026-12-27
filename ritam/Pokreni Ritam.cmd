@echo off
setlocal
cd /d "%~dp0"
title Ritam - lokalni dnevnik treninga
where node >nul 2>nul
if errorlevel 1 (
  echo Za lokalno pokretanje treba Node.js.
  pause
  exit /b 1
)
if not exist "dist\index.html" (
  echo Nedostaje izgradena aplikacija. Pokreni npm run build.
  pause
  exit /b 1
)
set PORT=4173
node -e "fetch('http://127.0.0.1:4173/app.webmanifest',{signal:AbortSignal.timeout(1500)}).then(r=>r.json()).then(m=>process.exit(m.short_name==='Ritam'?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "http://127.0.0.1:4173/"
  exit /b 0
)
echo Dok koristis Ritam ostavi ovaj prozor otvoren.
echo Za prekid lokalnog posluzitelja pritisni Ctrl+C.
start "" "http://127.0.0.1:4173/"
node serve.mjs
if errorlevel 1 pause
