@echo off
title SanMap Studio - Build Project
chcp 65001 > nul
cls

echo ===================================================
echo               SANMAP STUDIO BUILD TOOL
echo ===================================================
echo.
echo Select build option:
echo [1] Quick Build (Compile TS + Electron Vite bundle to out/)
echo [2] Package Windows Installer & Portable EXE (dist/)
echo [3] Run Tests & Typecheck only
echo [4] Exit
echo.

set /p choice="Enter option (1-4): "

if "%choice%"=="1" goto build_quick
if "%choice%"=="2" goto build_win
if "%choice%"=="3" goto build_test
if "%choice%"=="4" goto end

:build_quick
echo.
echo === Running Quick Build... ===
call npm run build
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Build failed! Check errors above.
    pause
    exit /b %errorlevel%
)
echo.
echo [SUCCESS] Quick Build complete! Output saved to out/
pause
goto end

:build_win
echo.
echo === Packaging Windows Executable (Installer & Portable)... ===
call npm run build:win
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Packaging failed! Check errors above.
    pause
    exit /b %errorlevel%
)
echo.
echo [SUCCESS] Packaging complete! Binaries saved to dist/
pause
goto end

:build_test
echo.
echo === Running Typecheck & Unit Tests... ===
call npm run typecheck
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Typecheck failed!
    pause
    exit /b %errorlevel%
)
call npm run test
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Unit tests failed!
    pause
    exit /b %errorlevel%
)
echo.
echo [SUCCESS] Typecheck and Tests passed successfully!
pause
goto end

:end
