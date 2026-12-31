# Memasang ekstensi ke folder tetap dan menjadwalkan pengecekan update tiap jam.
param(
  [string]$Folder = (Join-Path $env:USERPROFILE 'InjectorTermin'),
  [switch]$TanpaJadwal
)
$ErrorActionPreference = 'Stop'
try {
  $repo = (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'repo.txt') -Raw).Trim()
  if ($repo -notmatch '^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$') { throw 'repo.txt belum diisi dengan format akun/nama-repo.' }

  New-Item -ItemType Directory -Path $Folder -Force | Out-Null
  foreach ($n in 'extension', 'perbarui.ps1', 'penghubung.ps1', 'penghubung.bat', 'repo.txt') {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $n) -Destination $Folder -Recurse -Force
  }
  Get-ChildItem -LiteralPath $Folder -Recurse -File | Unblock-File

  # Penghubung: mengizinkan ekstensi ini (dan hanya ini) memicu perbarui.ps1.
  # Chrome menurunkan ID ekstensi dari SHA-256 alamat foldernya.
  $hash = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::Unicode.GetBytes((Join-Path $Folder 'extension')))
  $id = -join ($hash[0..15] | ForEach-Object { [char](97 + ($_ -shr 4)); [char](97 + ($_ -band 15)) })
  $berkas = Join-Path $Folder 'penghubung.json'
  $json = [ordered]@{
    name = 'id.injektor.termin'; description = 'Update Injector Termin'; type = 'stdio'
    path = (Join-Path $Folder 'penghubung.bat'); allowed_origins = @("chrome-extension://$id/")
  } | ConvertTo-Json
  [IO.File]::WriteAllText($berkas, $json)

  # -TanpaJadwal (untuk pengujian) tidak mendaftarkan apa pun ke Windows.
  if (-not $TanpaJadwal) {
    $kunci = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\id.injektor.termin'
    New-Item -Path $kunci -Force | Out-Null
    Set-Item -Path $kunci -Value $berkas

    $skrip = Join-Path $Folder 'perbarui.ps1'
    $aksi = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$skrip`""
    $jadwal = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 1)
    $atur = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
    Register-ScheduledTask -TaskName 'InjectorTermin Update' -Action $aksi -Trigger $jadwal -Settings $atur -Force | Out-Null
  }

  Write-Host ''
  Write-Host 'Berhasil. Langkah terakhir, cukup sekali:' -ForegroundColor Green
  Write-Host '  1. Buka chrome://extensions di Chrome'
  Write-Host '  2. Aktifkan Mode pengembang (kanan atas)'
  Write-Host '  3. Klik "Muat yang belum dibuka", lalu pilih folder:'
  Write-Host "     $(Join-Path $Folder 'extension')" -ForegroundColor Yellow
} catch {
  Write-Host "GAGAL: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
