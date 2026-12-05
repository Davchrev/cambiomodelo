@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  echo No se encontro Python. Instala Python 3 desde python.org y vuelve a intentarlo.
  pause
  exit /b 1
)
if not exist ".venv\Scripts\python.exe" (
  py -3 -m venv .venv
  if errorlevel 1 goto error
)
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto error
start "" http://127.0.0.1:8765
".venv\Scripts\python.exe" app.py
if errorlevel 1 goto error
exit /b 0
:error
echo No se pudo iniciar la aplicacion. Revisa el mensaje anterior.
pause
exit /b 1
