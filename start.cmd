@echo off
cd /d "%~dp0"
python start.py --open
if errorlevel 1 pause
