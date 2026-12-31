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

chrome.alarms.create('cek-versi', { periodInMinutes: 5 });
chrome.alarms.onAlarm.addListener(cekVersi);
chrome.runtime.onStartup.addListener(cekVersi);
