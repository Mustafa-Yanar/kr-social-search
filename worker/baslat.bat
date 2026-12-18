@echo off
chcp 65001 >nul
title Social Searc - Windows Worker

cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [HATA] Node.js bulunamadi. Lutfen https://nodejs.org adresinden LTS surumunu kur.
  pause
  exit /b 1
)

if not exist ".env" (
  echo [UYARI] .env dosyasi bulunamadi!
  echo Lutfen .env.example dosyasini ".env" olarak kopyalayip anahtarlarini gir.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Bagimliliklar kuruluyor (npm install)...
  call npm install
  if %errorlevel% neq 0 (
    echo [HATA] npm install basarisiz oldu.
    pause
    exit /b 1
  )
)

echo Social Searc Windows Worker baslatiliyor...
echo Durdurmak icin Ctrl+C tuslarina basabilirsin.
echo.
node src/index.js
pause
