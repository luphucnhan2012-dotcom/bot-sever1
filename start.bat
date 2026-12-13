@echo off
title STEEL WARRIOR - VIP Thank You Bot
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [LOI] Chua cai dat Node.js! Vui long tai Node.js LTS tai https://nodejs.org/
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo Dang cai dat thu vien lan dau...
    call npm install
)

echo Dang khoi dong bot...
node index.js
pause
