@echo off
chcp 65001 >nul
setlocal
set "PLUGIN_DIR=%~dp0"
if "%PLUGIN_DIR:~-1%"=="\" set "PLUGIN_DIR=%PLUGIN_DIR:~0,-1%"
set "DSH=%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\runtime\cli\bin\dsh.cmd"

echo ============================================================
echo  dsh-companion-heart v1.2.3 - PC 桌面端一键安装
echo ============================================================
echo.
if not exist "%DSH%" (
  echo [!] 未找到 DeepSeek Harness 桌面端内置 CLI:
  echo     %DSH%
  echo     请先安装 DeepSeek Harness PC 桌面端。
  pause
  exit /b 1
)

echo [*] 目标 profile: desktop
echo [*] 插件目录: %PLUGIN_DIR%
echo.
call "%DSH%" plugin --profile desktop add "file:%PLUGIN_DIR:\=/%"
if errorlevel 1 (
  echo.
  echo [!] 安装失败，请先完全退出 DeepSeek Harness（含系统托盘）后重试。
  pause
  exit /b 1
)

echo.
echo [OK] 恋爱养成插件已装入 desktop profile。
echo      好感状态保存在 %%USERPROFILE%%\.dsh\profiles\desktop\.dsh-heart\state.json
echo      完全退出并重新打开 DeepSeek Harness，新开会话开始累积。
echo      想重来：把 cordis.patch.yml 里 reset 改为 true 再装一次，装完改回 false。
echo.
pause
