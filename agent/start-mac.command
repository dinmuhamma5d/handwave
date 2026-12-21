#!/bin/bash
# Double-click in Finder to start the HANDWAVE agent on macOS.
cd "$(dirname "$0")"
if ! command -v python3 >/dev/null; then
  echo "Python 3 is needed. Install it from https://www.python.org/downloads/ and run this again."
  read -r -p "Press Enter to close"; exit 1
fi
[ -d .venv ] || python3 -m venv .venv
./.venv/bin/pip install -q -r requirements.txt
./.venv/bin/python handwave_agent.py "$@"
