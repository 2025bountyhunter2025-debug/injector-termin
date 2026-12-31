// Perhitungan murni, tanpa akses halaman, supaya bisa diuji terpisah.
(function (root) {
  const MIN_TERMIN = 38000; // batas minimum tagihan per termin menurut INAPROC
  const DETAIL_MIN = 10;
  const DETAIL_MAX = 250;
  const TEMPLATE = '{kegiatan}{nama} - Termin {n} ({periode})';

  const BULAN = [
    ['jan'], ['feb', 'peb'], ['mar'], ['apr'], ['mei', 'may'], ['jun'],
    ['jul'], ['agu', 'agt', 'ags', 'aug'], ['sep'], ['okt', 'oct'], ['nov', 'nop'], ['des', 'dec'],
  ];

  // "1.234.567,50" -> 1234567.5
  function parseAngka(s) {
    const m = String(s).match(/\d[\d.]*(?:,\d+)?/);
    return m ? Number(m[0].replace(/\./g, '').replace(',', '.')) : NaN;
  }

  function rupiah(n) {
    return 'Rp' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function bulanDari(kata) {
    const k = kata.toLowerCase();
    return BULAN.findIndex((awalan) => awalan.some((a) => k.startsWith(a)));
  }

  // Bulan terakhir yang disebut dalam teks periode (0-11), atau -1.
  function bulanTerakhir(teks) {
    const semua = (String(teks).match(/[A-Za-z]+/g) || []).map(bulanDari).filter((b) => b >= 0);
    return semua.length ? semua[semua.length - 1] : -1;
  }

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (y, b, d) => `${y}-${pad(b + 1)}-${pad(d)}`;
  const akhirBulan = (y, b) => new Date(Date.UTC(y, b + 1, 0)).getUTCDate();

  // Termin terakhir memakai tanggal penyelesaian pesanan; termin lain akhir periodenya.
  // Tahun dihitung mundur agar kontrak lintas tahun tetap benar.
  function susunTanggal(periode, selesai) {
    const hasil = periode.map(() => '');
    if (!selesai) return hasil;
    let tahun = Number(selesai.slice(0, 4));
    let bulanBerikut = Number(selesai.slice(5, 7)) - 1;
    for (let i = periode.length - 1; i >= 0; i--) {
      if (i === periode.length - 1) {
        hasil[i] = selesai;
        continue;
      }
      const b = bulanTerakhir(periode[i]);
      if (b < 0) continue;
      if (b > bulanBerikut) tahun--;
      bulanBerikut = b;
      hasil[i] = iso(tahun, b, akhirBulan(tahun, b));
    }
    return hasil;
  }

  // Bagi rata dalam rupiah bulat; sisa pembulatan masuk ke termin terakhir.
  function bagiRata(total, n) {
    const dasar = Math.floor(total / n);
    const hasil = Array(n).fill(dasar);
    hasil[n - 1] = total - dasar * (n - 1);
    return hasil;
  }

  // pesanan: { orderId, items:[{nama,harga,qty,satuan,ppn}], periode:[..], selesai, totalHarga }
  function buatRancangan(pesanan) {
    const n = pesanan.periode.length;
    return {
      orderId: pesanan.orderId,
      items: pesanan.items.map((it) => {
        const total = Math.round(it.harga * it.qty);
        return { ...it, total, nominal: bagiRata(total, n) };
      }),
      periode: pesanan.periode,
      tanggal: susunTanggal(pesanan.periode, pesanan.selesai),
      totalHarga: pesanan.totalHarga,
      template: TEMPLATE,
      disetujui: false,
    };
  }

  function detail(rancangan, iItem, iTermin) {
    const it = rancangan.items[iItem];
    const jml = it.nominal[iTermin] / it.harga;
    const kegiatan = Number.isInteger(jml) && jml > 0 ? `${jml} ${it.satuan} ` : '';
    const isi = {
      kegiatan, nama: it.nama, n: iTermin + 1,
      periode: rancangan.periode[iTermin] || `Termin ${iTermin + 1}`,
    };
    return rancangan.template.replace(/\{(kegiatan|nama|n|periode)\}/g, (_, k) => isi[k]).trim();
  }

  const jumlah = (arr) => arr.reduce((a, b) => a + b, 0);
  const totalTermin = (r, t) => jumlah(r.items.map((it) => it.nominal[t]));

  // PPN 12% memakai DPP nilai lain 11/12, jadi tarif efektifnya 11%.
  function perkiraanTotal(r) {
    return jumlah(r.items.map((it) => it.total + (it.total * (it.ppn === 12 ? 11 : it.ppn)) / 100));
  }

  // Daftar masalah yang mencegah persetujuan.
  function periksa(r) {
    const salah = [];
    if (!r.items.length) salah.push('Daftar produk tidak terbaca.');
    if (!r.periode.length) salah.push('Jumlah termin tidak terbaca.');
    r.items.forEach((it, i) => {
      if (!it.nominal.every((v) => Number.isInteger(v) && v >= 0)) {
        salah.push(`${it.nama}: nominal harus bilangan bulat.`);
        return;
      }
      const selisih = jumlah(it.nominal) - it.total;
      if (selisih) salah.push(`${it.nama}: jumlah semua termin ${selisih > 0 ? 'lebih' : 'kurang'} ${rupiah(Math.abs(selisih))}.`);
      if (Math.abs(it.harga * it.qty - it.total) > 0.001) salah.push(`${it.nama}: nilai kontrak memuat pecahan sen.`);
      r.periode.forEach((_, t) => {
        if (!it.nominal[t]) return;
        const p = detail(r, i, t).length;
        if (p < DETAIL_MIN || p > DETAIL_MAX) salah.push(`${it.nama} termin ${t + 1}: detail ${p} karakter (harus ${DETAIL_MIN}-${DETAIL_MAX}).`);
      });
    });
    r.periode.forEach((_, t) => {
      if (totalTermin(r, t) < MIN_TERMIN) salah.push(`Termin ${t + 1}: total di bawah ${rupiah(MIN_TERMIN)}.`);
      if (!/^\d{4}-\d\d-\d\d$/.test(r.tanggal[t] || '')) salah.push(`Termin ${t + 1}: tanggal penyelesaian belum diisi.`);
      else if (t && r.tanggal[t - 1] && r.tanggal[t] < r.tanggal[t - 1]) salah.push(`Termin ${t + 1}: tanggal lebih awal dari termin sebelumnya.`);
    });
    return salah;
  }

  // Penanda isi pesanan, untuk mengetahui rancangan tersimpan sudah usang.
  function sidik(o) {
    return JSON.stringify([o.items.map((i) => [i.nama, i.harga, i.qty]), o.periode, o.totalHarga]);
  }

  const api = {
    parseAngka, rupiah, bulanDari, bulanTerakhir, susunTanggal, bagiRata, buatRancangan,
    detail, jumlah, totalTermin, perkiraanTotal, periksa, sidik, iso,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.InjTermin = api;
})(globalThis);
