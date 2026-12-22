@echo off
title Server PHP - Temukan Kembali (Lost & Found Campus)
cd /d "%~dp0"

set "PHP_EXE="
if exist "C:\laragon\bin\php\php-8.3.6-Win32-vs16-x64\php.exe" set "PHP_EXE=C:\laragon\bin\php\php-8.3.6-Win32-vs16-x64\php.exe"
if not defined PHP_EXE if exist "C:\xampp\php\php.exe" set "PHP_EXE=C:\xampp\php\php.exe"
if not defined PHP_EXE (
    where php >nul 2>&1
    if %errorlevel%==0 set "PHP_EXE=php"
)

if not defined PHP_EXE (
    echo [ERROR] PHP tidak ditemukan. Pastikan Laragon atau XAMPP terpasang.
    pause
    exit /b 1
)

echo ============================================================
echo   Server Web PHP - Temukan Kembali
echo   Buka di browser: http://127.0.0.1:8000
echo   Cek koneksi DB : http://127.0.0.1:8000/php/test_connection.php
echo   Tekan CTRL+C untuk menghentikan server.
echo ============================================================
start "" "http://127.0.0.1:8000"
"%PHP_EXE%" -S 127.0.0.1:8000
