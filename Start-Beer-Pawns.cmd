@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
if exist ".tools\node-v24.23.0-win-x64\npm.cmd" set "PATH=%CD%\.tools\node-v24.23.0-win-x64;%PATH%"
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo Для запуска установите Node.js 24 LTS с npm, затем откройте этот файл ещё раз.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  echo Устанавливаем зависимости проекта...
  call npm.cmd ci
  if errorlevel 1 goto failed
)
echo Beer Pawns откроется в браузере. Оставьте это окно открытым, пока работаете.
call npm.cmd run dev -- --host localhost --port 5173 --strictPort --open
if errorlevel 1 goto failed
exit /b 0

:failed
echo Если порт 5173 уже занят запущенным Beer Pawns, откройте http://localhost:5173/ в браузере.
pause
exit /b 1
