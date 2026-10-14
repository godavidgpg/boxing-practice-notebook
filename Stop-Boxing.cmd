@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Stop-Boxing.ps1"
if errorlevel 1 pause
