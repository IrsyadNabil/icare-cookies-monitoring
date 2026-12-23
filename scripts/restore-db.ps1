param(
  [Parameter(Mandatory = $true)]
  [string]$BackupFile
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupFile)) {
  throw "File backup tidak ditemukan: $BackupFile"
}

Write-Host "Memulihkan database PostgreSQL dari $BackupFile ..."

$dockerRunning = $false
try {
  $cid = docker compose ps -q db 2>$null
  if ($cid) {
    $dockerRunning = $true
  }
} catch {
  $dockerRunning = $false
}

if ($dockerRunning) {
  Get-Content -Raw $BackupFile | docker compose exec -T db psql -U cookies -d cookies -v ON_ERROR_STOP=1
} elseif ($env:DATABASE_URL) {
  psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f $BackupFile
} else {
  throw "Container Docker 'db' tidak aktif dan DATABASE_URL tidak diatur."
}

Write-Host "Pemulihan database selesai dari $BackupFile."
