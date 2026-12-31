// perbarui.ps1 mengganti file di folder ekstensi. Bila versi di disk berbeda
// dari versi yang sedang berjalan, ekstensi memuat ulang dirinya.
async function cekVersi() {
  try {
    const res = await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' });
    const diDisk = (await res.json()).version;
    if (diDisk && diDisk !== chrome.runtime.getManifest().version) chrome.runtime.reload();
  } catch (e) {
    // File sedang diganti; dicoba lagi pada jadwal berikutnya.
  }
}

// Meminta Windows menjalankan perbarui.ps1 sekarang juga, paling sering tiap 30 detik.
let terakhir = 0;
async function perbaruiSekarang() {
  if (Date.now() - terakhir < 30000) return;
  terakhir = Date.now();
  try {
    await chrome.runtime.sendNativeMessage('id.injektor.termin', { perintah: 'perbarui' });
  } catch (e) {
    // Penghubung belum terpasang di PC ini; jadwal tiap jam tetap berjalan.
  }
  await cekVersi();
}

chrome.runtime.onMessage.addListener((pesan, pengirim, balas) => {
  if (pesan !== 'cek-update') return;
  perbaruiSekarang().finally(() => balas(true));
  return true;
});

chrome.alarms.create('cek-versi', { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener(cekVersi);
chrome.runtime.onStartup.addListener(perbaruiSekarang);
