@echo off
title SanMap Studio - Package Windows App
chcp 65001 > nul
cls

echo ===================================================
echo     SANMAP STUDIO - PACKAGING WINDOWS APP (DIST)
echo ===================================================
echo.

call npm run build:win

if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Packaging failed!
    pause
    exit /b %errorlevel%
)

echo.
echo [SUCCESS] Build completed successfully! Check the 'dist' folder.
pause
