@echo off
rem Double-click this file to install YingTV (or update it) on your Samsung TV.
rem Needs: the TV in Developer Mode with this computer's IP address (see INSTALL.md), and a Samsung account.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0installer\install-yingtv.ps1" -Source -Pause %*
