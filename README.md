# Injector Termin INAPROC (tidak resmi)

Ekstensi Chrome untuk menyusun rancangan skema pembayaran per termin dan mengisinya ke formulir INAPROC setelah disetujui. Tombol **Simpan** selalu diklik oleh pengguna. Rancangan hanya disimpan di PC masing-masing.

## Memasang di PC baru (sekali saja)
1. Klik **Code > Download ZIP** di halaman ini, lalu ekstrak.
2. Klik dua kali `Pasang.bat`.
3. Buka `chrome://extensions`, aktifkan **Mode pengembang**, klik **Muat yang belum dibuka**, pilih folder `InjectorTermin\extension` di folder pengguna Anda.

Folder hasil ekstrak boleh dihapus setelahnya. Mode pengembang harus tetap aktif.

## Merilis update
1. Naikkan `version` di `extension/manifest.json`, misalnya `1.1.0` menjadi `1.1.1`. Tanpa ini PC lain tidak akan memperbarui diri.
2. Unggah file yang berubah lewat **Add file > Upload files** dalam satu kali commit.

Setiap PC mengecek saat halaman Detail Persetujuan PPK dibuka, lalu ekstensi dan halaman itu dimuat ulang sendiri. Sebagai cadangan, ada juga pengecekan tiap jam. GitHub bisa menunda versi baru sampai sekitar 5 menit setelah diunggah.

## Mengecek atau mencopot
- Riwayat update: `InjectorTermin\update.log` di folder pengguna.
- Mencopot: hapus ekstensi di `chrome://extensions`, hapus tugas **InjectorTermin Update** di Task Scheduler, hapus kunci registry `HKCU\Software\Google\Chrome\NativeMessagingHosts\id.injektor.termin`, lalu hapus folder `InjectorTermin`.
