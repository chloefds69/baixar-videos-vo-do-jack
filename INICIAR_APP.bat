@echo off
title Cantinho dos Desenhos
cd /d "%~dp0"
echo Iniciando o Cantinho dos Desenhos...
start "" "http://localhost:3000"
node server.js
pause
