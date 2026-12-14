$ErrorActionPreference = 'Stop'
$url = 'http://127.0.0.1:8767'
function Test-Ready {
    try { return (Invoke-WebRequest -Uri "$url/frames.json" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 }
    catch { return $false }
}
if (-not (Test-Ready)) {
    $uvExe = (Get-Command uv -ErrorAction Stop).Source
    Start-Process -FilePath $uvExe -ArgumentList @('run','--no-project','python','-m','http.server','8767','--bind','127.0.0.1') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        if (Test-Ready) { break }
        Start-Sleep -Milliseconds 500
    }
}
if (Test-Ready) { Start-Process $url }
else { Write-Host '启动失败，请在项目目录运行 uv run --no-project python -m http.server 8767 --bind 127.0.0.1'; Read-Host '按回车关闭' }

