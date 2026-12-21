@echo off
rem Double-click to start the HANDWAVE agent on Windows.
cd /d "%~dp0"
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
%PY% --version >nul 2>nul || (echo Python 3 is needed. Install it from https://www.python.org/downloads/ ^(tick "Add to PATH"^) and run this again. & pause & exit /b 1)
if not exist .venv %PY% -m venv .venv
.venv\Scripts\pip install -q -r requirements.txt
.venv\Scripts\python handwave_agent.py %*
pause
