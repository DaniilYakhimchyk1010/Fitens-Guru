# Trusted cert.pem + key.pem via mkcert (for Docker nginx).
# From repo root:
#   powershell -ExecutionPolicy Bypass -File .\deploy\nginx\ssl\generate-trusted-cert.ps1
# If mkcert is not in PATH:
#   powershell -ExecutionPolicy Bypass -File .\deploy\nginx\ssl\generate-trusted-cert.ps1 -MkcertPath "C:\full\path\mkcert.exe"

param(
    [string]$MkcertPath = ""
)

$ErrorActionPreference = "Stop"
$SslDir = $PSScriptRoot

function Resolve-MkcertExe {
    if ($MkcertPath -and (Test-Path -LiteralPath $MkcertPath)) {
        return (Resolve-Path -LiteralPath $MkcertPath).Path
    }
    $cmd = Get-Command mkcert -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) {
        return $cmd.Source
    }
    $repoRoot = (Get-Item $SslDir).Parent.Parent.Parent.FullName
    $toolsExe = Join-Path $repoRoot "tools\mkcert.exe"
    if (Test-Path -LiteralPath $toolsExe) {
        return (Resolve-Path -LiteralPath $toolsExe).Path
    }
    return $null
}

$mkcert = Resolve-MkcertExe
if (-not $mkcert) {
    Write-Host "mkcert not found." -ForegroundColor Red
    Write-Host "  winget install FiloSottile.mkcert -e"
    Write-Host "  or place mkcert.exe in tools\mkcert.exe (repo root)"
    Write-Host ('  or: -MkcertPath "{0}\Downloads\mkcert.exe"' -f $env:USERPROFILE)
    exit 1
}

Write-Host ('Using mkcert: {0}' -f $mkcert) -ForegroundColor Cyan
Set-Location $SslDir

Write-Host "Running mkcert -install (may need Administrator once)..." -ForegroundColor Yellow
& $mkcert -install

Write-Host "Creating cert.pem and key.pem (localhost, 127.0.0.1, ::1)..." -ForegroundColor Yellow
& $mkcert -cert-file cert.pem -key-file key.pem localhost 127.0.0.1 ::1

Write-Host ""
Write-Host ('OK: {0}\cert.pem and key.pem' -f $SslDir) -ForegroundColor Green
Write-Host "From repository root run:" -ForegroundColor Yellow
Write-Host "  docker compose up -d --force-recreate nginx" -ForegroundColor White
