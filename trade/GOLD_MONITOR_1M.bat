@echo off
setlocal
title GOLD MASTER BRAIN MONITOR (1m)
pushd "%~dp0"
python build\system_check.py
python build\master_brain_bridge.py --loop-sec 60
popd
endlocal
