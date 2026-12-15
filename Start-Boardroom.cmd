@echo off
rem Start the whole organism: factory, MCP bridge, boardroom, team runtime.
rem The supervisor restarts anything that dies; close this window to stop it all.
cd /d %~dp0
node supervisor.mjs
pause
