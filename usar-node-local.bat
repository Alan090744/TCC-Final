@ECHO OFF
SET "ROOT=%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%scripts\usar-node-local.ps1"
IF ERRORLEVEL 1 PAUSE
