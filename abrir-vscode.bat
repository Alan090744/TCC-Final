@ECHO OFF
SET "ROOT=%~dp0"
WHERE code >NUL 2>NUL
IF %ERRORLEVEL% EQU 0 (
  code "%ROOT%"
  EXIT /B
)
IF EXIST "%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe" (
  START "" "%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe" "%ROOT%"
  EXIT /B
)
ECHO VS Code ainda nao foi encontrado. Abra a pasta manualmente no Visual Studio Code:
ECHO %ROOT%
PAUSE
