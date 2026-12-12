@echo off
chcp 65001 >nul
title بوت واتساب - مخيم أبو عريبان
cd /d "%~dp0"
where node >nul 2>nul || (echo ثبّت Node.js من https://nodejs.org ثم أعد التشغيل & pause & exit /b 1)
if not exist node_modules (echo جارٍ تثبيت المكتبات لأول مرة... & call npm install --no-audit --no-fund)
:loop
node bot.mjs
echo توقف البوت، إعادة التشغيل بعد 10 ثوانٍ... (اضغط Ctrl+C للخروج)
timeout /t 10 >nul
goto loop
