@ECHO OFF
SET "PATH=%~dp0tools\node;%PATH%"
ECHO Node local ativo:
node -v
ECHO npm local ativo:
npm -v
cmd /k
