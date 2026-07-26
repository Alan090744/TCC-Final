@ECHO OFF
SET "ROOT=%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%rodar-projeto.ps1"
IF ERRORLEVEL 1 PAUSE
