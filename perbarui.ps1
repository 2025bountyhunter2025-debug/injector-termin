# Mengambil versi terbaru ekstensi dari GitHub. Dijalankan berkala oleh Task Scheduler.
# -Zip dipakai untuk pengujian dengan file ZIP lokal.
param([string]$Zip)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$akar = $PSScriptRoot
$tujuan = Join-Path $akar 'extension'
$log = Join-Path $akar 'update.log'
$temp = Join-Path ([IO.Path]::GetTempPath()) ('injektor-' + [guid]::NewGuid().ToString('N'))

function Write-Log([string]$pesan) {
  $baris = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $pesan
  $lama = @(if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log -Tail 200 })
  Set-Content -LiteralPath $log -Value ($lama + $baris) -Encoding UTF8
  Write-Host $pesan
}
function Read-Manifest([string]$folder) {
  Get-Content -LiteralPath (Join-Path $folder 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
}

$kode = 0
# Jadwal dan penghubung Chrome bisa berjalan bersamaan; satu per satu saja.
$kunci = New-Object Threading.Mutex($false, 'Local\InjectorTerminUpdate')
$dapat = $false
try {
  try { $dapat = $kunci.WaitOne(60000) } catch [Threading.AbandonedMutexException] { $dapat = $true }
  if (-not $dapat) { throw 'Update lain masih berjalan.' }
  $kini = [version](Read-Manifest $tujuan).version
  New-Item -ItemType Directory -Path $temp | Out-Null

  if (-not $Zip) {
    $repo = (Get-Content -LiteralPath (Join-Path $akar 'repo.txt') -Raw).Trim()
    if ($repo -notmatch '^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$') { throw 'repo.txt belum diisi dengan format akun/nama-repo.' }
    $info = Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/$repo/HEAD/extension/manifest.json"
    if ([version]($info.Content | ConvertFrom-Json).version -le $kini) {
      Write-Log "Sudah versi terbaru ($kini)."
      return
    }
    $Zip = Join-Path $temp 'repo.zip'
    Invoke-WebRequest -UseBasicParsing "https://github.com/$repo/archive/HEAD.zip" -OutFile $Zip
  }

  $isi = Join-Path $temp 'isi'
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory($Zip, $isi)
  $m = Get-ChildItem -LiteralPath $isi -Recurse -Filter 'manifest.json' |
    Where-Object { $_.Directory.Name -eq 'extension' } | Select-Object -First 1
  if (-not $m) { throw 'Folder extension tidak ada di dalam unduhan.' }
  $baru = $m.Directory.FullName

  # Pastikan unduhan utuh sebelum menyentuh file yang terpasang.
  $man = Read-Manifest $baru
  $versi = [version]$man.version
  if ($versi -le $kini) { Write-Log "Sudah versi terbaru ($kini)."; return }
  $wajib = @($man.background.service_worker) + @($man.content_scripts | ForEach-Object { $_.js }) | Where-Object { $_ }
  foreach ($f in $wajib) {
    if (-not (Test-Path -LiteralPath (Join-Path $baru $f))) { throw "File $f tidak ada di versi $versi." }
  }

  # manifest.json terakhir: perubahan versinya yang memicu ekstensi memuat ulang.
  Get-ChildItem -LiteralPath $baru | Where-Object { $_.Name -ne 'manifest.json' } |
    ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $tujuan -Recurse -Force }
  Copy-Item -LiteralPath $m.FullName -Destination $tujuan -Force
  foreach ($n in 'perbarui.ps1', 'penghubung.ps1') {
    $skrip = Join-Path $m.Directory.Parent.FullName $n
    if (Test-Path -LiteralPath $skrip) { Copy-Item -LiteralPath $skrip -Destination $akar -Force }
  }
  Write-Log "Diperbarui dari $kini ke $versi."
} catch {
  Write-Log "GAGAL: $($_.Exception.Message)"
  $kode = 1
} finally {
  if ($dapat) { $kunci.ReleaseMutex() }
  if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
}
exit $kode
