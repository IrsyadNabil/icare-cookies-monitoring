param(
  [string]$OutputDir = "backups",
  [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $OutputDir "cookies-$timestamp.sql"

Write-Host "Memulai backup database PostgreSQL ke $outFile ..."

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
  docker compose exec -T db pg_dump -U cookies -d cookies --clean --if-exists > $outFile
} elseif ($env:DATABASE_URL) {
  pg_dump $env:DATABASE_URL --clean --if-exists -f $outFile
} else {
  throw "Container Docker 'db' tidak aktif dan DATABASE_URL tidak diatur."
}

if (-not (Test-Path $outFile) -or (Get-Item $outFile).Length -eq 0) {
  Remove-Item -Force $outFile -ErrorAction SilentlyContinue
  throw "Backup gagal: file hasil dump kosong."
}

$sizeKb = [Math]::Round((Get-Item $outFile).Length / 1KB, 2)
Write-Host "Backup selesai: $outFile ($sizeKb KB)"

# Hapus backup lokal yang lebih lama dari RetentionDays
$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $OutputDir -Filter "cookies-*.sql*" |
  Where-Object { $_.LastWriteTime -lt $cutoff } |
  Remove-Item -Force

Write-Host "Retensi diterapkan: menyimpan backup $RetentionDays hari terakhir."
