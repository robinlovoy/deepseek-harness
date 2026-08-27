@echo off
setlocal enabledelayedexpansion
title DeepSeek Harness Self-Update

REM =====================================================================
REM  updateself.bat - update a DeepSeek Harness checkout to latest master
REM  Usage : updateself.bat [path-to-harness-checkout]
REM  Default: D:\p\deepseek-harness
REM =====================================================================

set "HARNESS=%~1"
if "%HARNESS%"=="" set "HARNESS=D:\p\deepseek-harness"

if not exist "%HARNESS%\.git" goto :badpath
cd /d "%HARNESS%" || goto :badpath

REM ---- fork backup (edit these if your fork changes) ----
set "FORK_REMOTE=myfork"
set "FORK_URL=https://github.com/robinlovoy/deepseek-harness.git"
set "BACKUP_NAME=robinlovoy"
set "BACKUP_EMAIL=w.h.j@126.com"

echo.
echo ============================================================
echo   DeepSeek Harness Self-Update
echo   Target : %HARNESS%
echo ============================================================

where git  >nul 2>nul || goto :noprereq
where pnpm >nul 2>nul || goto :noprereq
node -v   >nul 2>nul || goto :noprereq

REM ---------- Step 1: handle local changes ----------
echo.
echo [1/5] Checking for local changes ...
git status --porcelain > "%TEMP%\dsh-update-dirty.txt" 2>nul
set "DIRTY=0"
for /f "usebackq delims=" %%L in ("%TEMP%\dsh-update-dirty.txt") do set "DIRTY=1"

if "!DIRTY!"=="1" (
    echo   Local changes detected:
    git status --short
    echo.
    set /p "ANS=   Backup them to a branch and continue? [Y/n]: "
    if /i "!ANS!"=="n" goto :abort
    set "WIPBRANCH=wip/before-update-!RANDOM!"
    echo   Creating backup branch '!WIPBRANCH!' ...
    git switch -c "!WIPBRANCH!" || goto :fail
    git add -A || goto :fail
    git config user.name  >nul 2>nul || git config user.name  "%BACKUP_NAME%"
    git config user.email >nul 2>nul || git config user.email "%BACKUP_EMAIL%"
    git commit -m "wip: preserve local state before update" || goto :fail
    git switch master || goto :fail
    echo   Backup done. Your changes are safe on branch '!WIPBRANCH!'.
    call :pushfork "!WIPBRANCH!"
) else (
    echo   Working tree is clean.
)

REM ---------- Step 2/3: fetch and fast-forward ----------
set "HEADBEFORE="
for /f "delims=" %%R in ('git rev-parse HEAD') do set "HEADBEFORE=%%R"

REM Record the pre-update HEAD so restoreself.bat can revert to it.
if defined HEADBEFORE (
    > "%~dp0update-state.txt" echo %HEADBEFORE%
    echo   Previous HEAD saved to %~dp0update-state.txt
)

echo.
echo [2/5] Fetching from origin ...
git fetch origin || goto :fail

echo.
echo [3/5] Updating master (fast-forward) ...
git pull --ff-only || goto :pullfail

set "HEADAFTER="
for /f "delims=" %%R in ('git rev-parse HEAD') do set "HEADAFTER=%%R"
if "!HEADAFTER!"=="!HEADBEFORE!" (
    echo   Already up to date - skipping install and build.
    goto :showversion
)

REM ---------- Step 4: install ----------
echo.
echo [4/5] Installing dependencies (pnpm install) ...
call pnpm install || goto :fail

REM ---------- Step 5: build ----------
echo.
echo [5/5] Building (pnpm build - takes several minutes) ...
call pnpm build || goto :fail

:showversion
echo.
echo ============================================================
echo   Update finished.
git log --oneline -1
node -p "require('./package.json').version"
echo   Hard-refresh http://127.0.0.1:3080 (Ctrl+F5) afterwards.
echo   If the GUI still shows the old version, restart the server.
echo ============================================================
goto :end

:pullfail
echo.
echo   [ERROR] git pull --ff-only failed.
echo   Possible causes:
echo     - You have local commits on master. Rebase or merge them manually.
echo     - Untracked files collide with new upstream files (e.g.
echo       packages\client\ui-file-explorer, packages\host\file-explorer).
echo       Move them aside, e.g.:
echo         mkdir "%USERPROFILE%\dsh-wip-backup"
echo         move "packages\client\ui-file-explorer" "%USERPROFILE%\dsh-wip-backup\"
echo         move "packages\host\file-explorer"      "%USERPROFILE%\dsh-wip-backup\"
goto :fail

:fail
echo.
echo   [ERROR] Update failed - see messages above.
goto :end

:abort
echo.
echo   Aborted by user. No changes were made.
goto :end

:badpath
echo.
echo   [ERROR] No git checkout found at "%HARNESS%"
echo   Usage: updateself.bat [path-to-harness-checkout]
goto :end

:noprereq
echo.
echo   [ERROR] git / pnpm / node were not found on PATH.
echo   Install prerequisites first (Node 22.19+ or 24+, pnpm 11).
goto :end

:pushfork
REM Auto-push the backup branch to the user's fork (myfork) if possible.
git remote get-url "%FORK_REMOTE%" >nul 2>nul
if errorlevel 1 (
    echo   [push] Adding remote '%FORK_REMOTE%' = %FORK_URL%
    git remote add "%FORK_REMOTE%" "%FORK_URL%" >nul 2>nul
)
git remote set-url "%FORK_REMOTE%" "%FORK_URL%" >nul 2>nul
echo   [push] Pushing backup branch '%1' to %FORK_REMOTE% ...
git push -u "%FORK_REMOTE%" "%~1"
if errorlevel 1 (
    echo   [WARN] Push failed - check GitHub credentials / network.
    echo         The backup branch stays local. Push it later with:
    echo         git push -u %FORK_REMOTE% %~1
) else (
    echo   [push] Backup branch pushed to your fork.
)
exit /b

:end
echo.
echo   Tip: if anything breaks afterwards, run restoreself.bat
echo   (safe-mode boot with a fresh DSH_HOME, or full revert + rebuild).
echo.
pause
endlocal
