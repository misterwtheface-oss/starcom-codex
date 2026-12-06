@echo off
rem Data build job (tools/sys/task.ps1 -Name STARCOM_codex_build): converts the art, writes data/data.js.
cd /d C:\Users\miste\claude_workspace\starcom-codex
echo [%date% %time%] start > logs\build.log
python tools\build_data.py --strict >> logs\build.log 2>&1
echo [%date% %time%] exit %errorlevel% >> logs\build.log
echo DONE >> logs\build.log
