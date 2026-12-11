@echo off
setlocal
cd /d "%~dp0"
if not defined ACERVO_PHP set "ACERVO_PHP=C:\xampp\php\php.exe"
if not exist "%ACERVO_PHP%" (
    echo PHP nao encontrado. Informe o caminho do php.exe na variavel ACERVO_PHP.
    pause
    exit /b 1
)
"%ACERVO_PHP%" backend\verificar.php
if errorlevel 1 (
    pause
    exit /b 1
)
echo Acervo local em http://127.0.0.1:8073/
echo Mantenha esta janela aberta. Para parar, pressione Ctrl+C.
if /i not "%~1"=="--sem-abrir" start "" "http://127.0.0.1:8073/"
"%ACERVO_PHP%" -d display_errors=0 -d "upload_tmp_dir=%TEMP%" -d "session.save_path=%TEMP%" -d post_max_size=68M -d memory_limit=512M -S 127.0.0.1:8073 -t public
if errorlevel 1 pause
