@echo off
title Device-Reserve - Servidor Local (Porta 8081)
echo Iniciando o servidor local do Device-Reserve em http://localhost:8081 ...
start "" "http://localhost:8081"
powershell -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8081
pause
