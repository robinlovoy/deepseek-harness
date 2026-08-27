@echo off
setlocal enabledelayedexpansion
title DeepSeek Harness Restore / Safe Mode

REM =====================================================================
REM  restoreself.bat - recover a DeepSeek Harness checkout after a bad update
REM  Usage : restoreself.bat [path-to-harness-checkout]
REM  Default: D:\p\deepseek-harness
REM
REM  [S] Safe boot only : start `dsh web` with a FRESH, isolated DSH_HOME
REM      (no user config / plugins / local state) on a spare port, so the
REM      GUI still runs while you fix things. Modifies nothing in the checkout.
REM  [R] Full restore   : reset master to the last known-good commit
REM      (newest wip/before-update-* backup branch, or the previous HEAD
REM      recorded by updateself.bat in update-state.txt), reinstall +
REM      rebuild, then boot in safe mode. WARNING: discards uncommitted
REM      changes in the checkout.
REM =====================================================================

set "HARNESS=%~1"
if "%HARNESS%"=="" set "HARNESS=D:\p\deepseek-harness"

if not exist "%HARNESS%\.git" goto :badpath
cd /d "%HARNESS%" || goto :badpath

where git  >nul 2>nul || goto :noprereq
where pnpm >nul 2>nul || goto :noprereq
node -v   >nul 2>nul || goto :noprereq

echo.
echo ============================================================
echo   DeepSeek Harness Restore / Safe Mode
echo   Target : %HARNESS%
echo ============================================================
echo.
echo   [S] Safe boot only - start the web UI on a fresh, isolated
echo       DSH_HOME (skips all user config / plugins / state).
echo       Does not modify any files.  Recommended first step.
echo.
echo   [R] Full restore   - revert the checkout to the last
echo       known-good commit, reinstall + rebuild, then safe boot.
echo       WARNING: discards uncommitted changes in the checkout.
echo.
set /p "MODE=   Choose [S/R]: "
if /i "!MODE!"=="s" goto :safeboot
if /i "!MODE!"=="r" goto :restore
echo   Invalid choice.
goto :end

REM ==================== Safe boot ====================
:safeboot
call :askport
echo.
echo   Booting safe mode with a fresh DSH_HOME ...
echo   (isolated from your real config under ~/.dsh)
set "SAFEHOME=%TEMP%\dsh-safe-home-%RANDOM%"
mkdir "%SAFEHOME%" >nul 2>nul
set "DSH_HOME=%SAFEHOME%"
set "DSH_TELEMETRY_DISABLED=1"
echo   DSH_HOME=%SAFEHOME%
echo   URL     = http://127.0.0.1:%PORT%
echo   Press Ctrl+C to stop when done.
echo.
call :doboot
goto :end

REM ==================== Full restore ====================
:restore
set "ANCHOR="
REM 1) newest wip/before-update-* backup branch (created by updateself.bat)
for /f "delims=" %%B in ('git for-each-ref --sort=-creatordate --format=%%(refname:short) "refs/heads/wip/before-update-*"') do (set "ANCHOR=%%B" & goto :anchorfound)
REM 2) previous HEAD recorded by updateself.bat in update-state.txt
if exist "%~dp0update-state.txt" for /f "usebackq delims=" %%H in ("%~dp0update-state.txt") do (set "ANCHOR=%%H" & goto :anchorfound)
goto :noanchor

:anchorfound
git cat-file -e "%ANCHOR%" >nul 2>nul
if errorlevel 1 goto :noanchor
echo.
echo   Restore anchor found:
git log --oneline -1 "%ANCHOR%"
echo.
echo   WARNING: master will be reset to the commit above and ALL
echo   uncommitted changes in the checkout will be DISCARDED.
set /p "ANS=   Continue? [y/N]: "
if /i not "!ANS!"=="y" goto :abort

echo.
echo   [1/4] Switching to master and resetting ...
git switch -f master 2>nul || git checkout -f master || goto :fail
git reset --hard "%ANCHOR%" || goto :fail

echo.
echo   [2/4] Reinstalling dependencies ...
call pnpm install || goto :fail

echo.
echo   [3/4] Building (takes several minutes) ...
call pnpm build || goto :buildfail
goto :rebuildok

:buildfail
echo.
echo   [WARN] Build failed. The checkout is reverted but the built
echo   artifacts may be stale or broken.
set /p "TRYBOOT=   Try booting anyway? [y/N]: "
if /i not "!TRYBOOT!"=="y" goto :end

:rebuildok
call :askport
echo.
echo   [4/4] Safe boot after restore ...
set "SAFEHOME=%TEMP%\dsh-safe-home-%RANDOM%"
mkdir "%SAFEHOME%" >nul 2>nul
set "DSH_HOME=%SAFEHOME%"
set "DSH_TELEMETRY_DISABLED=1"
echo   DSH_HOME=%SAFEHOME%
echo   URL     = http://127.0.0.1:%PORT%
echo   Press Ctrl+C to stop when done.
echo.
call :doboot
echo.
echo   Restore done. The latest code is still on origin/master -
echo   run updateself.bat again to retry the update once things are fixed.
goto :end

REM ==================== shared boot ====================
:doboot
if exist "apps\cli\lib\bin.js" (
    node "apps\cli\lib\bin.js" web --host 127.0.0.1 --port %PORT%
) else (
    call pnpm exec dsh web --host 127.0.0.1 --port %PORT%
)
if errorlevel 1 (
    echo.
    echo   [WARN] The web server exited with an error. See messages above.
    echo   If this looks like a code/build problem, run this script again
    echo   and choose [R] to revert and rebuild.
)
exit /b

:askport
set "PORT=3099"
set /p "PORT=   Safe-mode port [3099]: "
set "PORT=%PORT: =%"
set "VALID="
for /f "delims=0123456789" %%D in ("%PORT%") do set "VALID=1"
if defined VALID (
    echo   Invalid port, using 3099.
    set "PORT=3099"
) else (
    if "%PORT%"=="" set "PORT=3099"
)
exit /b

:noanchor
echo.
echo   No restore anchor found:
echo     - no wip/before-update-* backup branch exists, and
echo     - "%~dp0update-state.txt" was not found (updateself.bat has
echo       not recorded a previous HEAD).
echo   You can still enter a commit manually:
set /p "MANUAL=   Commit to reset master to (empty = skip): "
if "!MANUAL!"=="" goto :end
set "ANCHOR=!MANUAL!"
git cat-file -e "%ANCHOR%" >nul 2>nul
if errorlevel 1 (
    echo   [ERROR] '%ANCHOR%' is not a valid commit.
    goto :end
)
goto :anchorfound

:abort
echo.
echo   Aborted by user. No changes were made.
goto :end

:fail
echo.
echo   [ERROR] Restore failed - see messages above.
goto :end

:badpath
echo.
echo   [ERROR] No git checkout found at "%HARNESS%"
echo   Usage: restoreself.bat [path-to-harness-checkout]
goto :end

:noprereq
echo.
echo   [ERROR] git / pnpm / node were not found on PATH.
goto :end

:end
echo.
pause
endlocal
