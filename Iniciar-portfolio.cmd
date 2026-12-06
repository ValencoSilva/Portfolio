@echo off
setlocal
pushd "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Instale o Node.js 24 ou mais recente para iniciar o portfolio completo.
  pause
  popd
  exit /b 1
)
if not exist "node_modules\@huggingface\transformers\package.json" (
  call npm ci
  if errorlevel 1 (
    pause
    popd
    exit /b 1
  )
)
echo Abra http://localhost:8787 no navegador depois da mensagem Portfolio.
echo Mantenha esta janela aberta enquanto estiver usando o site.
call npm start
popd
endlocal
