@echo off
chcp 65001 >nul
title 매일 영단어 — 서버
cd /d "%~dp0"

where python >nul 2>&1
if %errorlevel% neq 0 (
    echo Python이 설치되어 있지 않습니다.
    echo https://www.python.org 에서 Python 을 설치해 주세요.
    pause
    exit /b
)

python 서버시작.py
pause
