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

Setiap PC mengecek tiap jam. Setelah file terunduh, ekstensi memuat ulang dirinya dalam sekitar 5 menit. Tab INAPROC yang sedang terbuka perlu dimuat ulang (F5).

## Mengecek atau mencopot
- Riwayat update: `InjectorTermin\update.log` di folder pengguna.
- Mencopot: hapus ekstensi di `chrome://extensions`, hapus tugas **InjectorTermin Update** di Task Scheduler, lalu hapus folder `InjectorTermin`.
