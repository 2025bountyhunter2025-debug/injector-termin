# Dipanggil Chrome (native messaging) saat halaman paket dibuka.
# Hanya bisa satu hal: menjalankan perbarui.ps1. Isi pesan dari ekstensi diabaikan.
$masuk = [Console]::OpenStandardInput()
$keluar = [Console]::OpenStandardOutput()

function Read-Bytes([int]$jumlah) {
  $buf = New-Object byte[] $jumlah
  $n = 0
  while ($n -lt $jumlah) {
    $r = $masuk.Read($buf, $n, $jumlah - $n)
    if ($r -le 0) { exit 0 }
    $n += $r
  }
  , $buf
}

$panjang = [BitConverter]::ToInt32((Read-Bytes 4), 0)
if ($panjang -lt 0 -or $panjang -gt 4096) { exit 1 }
if ($panjang) { Read-Bytes $panjang | Out-Null }

# Keluaran skrip dibuang karena stdout khusus untuk balasan ke Chrome.
& (Join-Path $PSScriptRoot 'perbarui.ps1') *> $null
$ok = if ($LASTEXITCODE) { 'false' } else { 'true' } # kosong berarti sudah versi terbaru

$isi = [Text.Encoding]::UTF8.GetBytes("{`"ok`":$ok}")
$keluar.Write([BitConverter]::GetBytes([int]$isi.Length), 0, 4)
$keluar.Write($isi, 0, $isi.Length)
$keluar.Flush()
