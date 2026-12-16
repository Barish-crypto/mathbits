@echo off
setlocal EnableExtensions
title MathBits - MO Team Hub (dong bo doi 5 Muse qua Tailscale)
REM One double-click starter for video/team-hub. Zero-dependency plain node.
REM Backend chi bind loopback; hub tu bat Tailscale Serve HTTPS tren FQDN.
REM Danh tinh lay tu tai khoan Tailscale qua Serve - khong token dan qua chat.
REM Mapping danh tinh + onboarding tu sinh vao team-hub\data\ (gitignored).

set "PATH=C:\Program Files\nodejs;%LOCALAPPDATA%\Microsoft\WindowsApps;%PATH%"
set "ROOT=%~dp0"
set "HUB=%ROOT%team-hub\hub.mjs"

echo.
echo ========================================
echo  MathBits team-hub - dong bo doi 5 Muse
echo  Thao - Barish - Amani - Vuong - Paul
echo ========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Khong thay Node.js tren may nay.
  echo Cai Node.js LTS tu https://nodejs.org roi double-click lai file nay.
  pause
  exit /b 1
)
echo [OK] Node.js san sang

if not exist "%HUB%" (
  echo [LOI] Thieu file hub: %HUB%
  echo Keo code moi nhat ve truoc: mo terminal o thu muc goc repo (cha cua video), chay git pull.
  pause
  exit /b 1
)

set "TS_IP="
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -match '^100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.' } | Select-Object -First 1 -ExpandProperty IPAddress)"`) do set "TS_IP=%%I"
if not defined TS_IP (
  echo [LOI] May nay chua co dia chi Tailscale.
  echo Lam 3 buoc nay truoc, chi mot lan:
  echo   1. Cai Tailscale tu https://tailscale.com/download/windows
  echo   2. Dang nhap dung tai khoan Tailscale cua Abigail
  echo   3. Chac chan Tailscale bao Connected, roi double-click lai file nay
  echo Hub co y khong chay tren IP LAN/internet de doi khong bi lo ra ngoai.
  pause
  exit /b 1
)
echo [OK] Tailscale: %TS_IP%
echo.
echo Hub sap chay: backend loopback 127.0.0.1:8787 + Tailscale Serve HTTPS :8443
echo Dia chi HTTPS/FQDN cho 5 agent se hien trong cua so hub
echo (hub tu do ten MagicDNS; nho share dung may desktop nay cho 4 tai
echo khoan cua Thao/Amani/Vuong/Paul tren web Tailscale, khong share muse)
echo Lan dau Tailscale co the in link bat HTTPS certificates cho tailnet:
echo mo link do, duyet bang tai khoan cua Abigail, Serve se chay tiep.
echo Khoi onboarding de dan cho tung agent (khong chua token) se nam o:
echo   %ROOT%team-hub\data\onboarding.local.md
echo Trang trang thai + duyet claim tren may nay: http://127.0.0.1:8787/
echo Dong cua so nay hoac Ctrl+C la tat hub.
echo.

node "%HUB%"
echo.
echo Hub da dung. Double-click lai MO-TEAM-HUB.bat de mo lai.
pause
