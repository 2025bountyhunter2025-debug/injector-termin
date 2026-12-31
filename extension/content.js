// Panel dan pengisian formulir. Skrip ini TIDAK PERNAH menekan tombol Simpan.
(() => {
  const C = globalThis.InjTermin;
  const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));
  const rapikan = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const kunci = (id) => 'rancangan:' + id;

  async function sampai(fn, ms = 4000) {
    const batas = Date.now() + ms;
    for (;;) {
      const v = fn();
      if (v) return v;
      if (Date.now() > batas) return null;
      await tunggu(100);
    }
  }

  const simpanRancangan = (r) => chrome.storage.local.set({ [kunci(r.orderId)]: r });
  const muatRancangan = async (id) => (await chrome.storage.local.get(kunci(id)))[kunci(id)] || null;

  // ---------- Membaca halaman ----------

  function halaman() {
    const m = location.pathname.match(/^\/review-ppk\/([^/]+)/);
    if (m) return { jenis: 'detail', orderId: m[1] };
    if (location.pathname.startsWith('/working-progress')) {
      const orderId = new URLSearchParams(location.search).get('orderId');
      const h = [...document.querySelectorAll('h1')].map((e) => rapikan(e.textContent).match(/^Pilih Pekerjaan Termin (\d+)$/)).find(Boolean);
      return { jenis: 'termin', orderId, termin: h ? Number(h[1]) : null };
    }
    return { jenis: 'lain' };
  }

  function bacaPesanan(orderId) {
    const items = [...document.querySelectorAll('tr')]
      .filter((tr) => tr.querySelector('a[href*="/snapshot-product"]'))
      .map((tr) => {
        const nama = rapikan(tr.querySelector('img[alt]')?.alt);
        // Nama dibuang dulu karena bisa memuat angka, mis. "(42,5 KVA)".
        const teks = rapikan(tr.innerText).split(nama || '\n').join(' ');
        const sel = tr.querySelectorAll('td');
        const satuan = teks.match(/\d[\d.]*,\d+ ([A-Za-z][\w/-]*)/);
        const ppn = teks.match(/PPN (\d+)%/);
        return {
          nama,
          harga: C.parseAngka((teks.match(/Rp\s*([\d.,]+)/) || [])[1]),
          qty: C.parseAngka(sel[sel.length - 1].innerText),
          satuan: satuan ? satuan[1] : 'unit',
          ppn: ppn ? Number(ppn[1]) : 0,
        };
      })
      .filter((i) => i.nama && i.harga > 0 && i.qty > 0);

    const teks = document.body.innerText;
    const n = Number((teks.match(/Jumlah Termin:\s*(\d+)\s*Termin/) || [])[1] || 0);
    const bagian = teks.match(/Jumlah Termin:[\s\S]*?(?=\n\s*(?:Alamat Pekerjaan|Penyelesaian Pekerjaan)|$)/);
    const skema = C.bacaSkema(bagian ? bagian[0] : '', n);

    const s = teks.match(/Penyelesaian Pekerjaan\s+Tanggal\s*:?\s*(?:[A-Za-z]+,\s*)?(\d{1,2}) ([A-Za-z]+) (\d{4})/);
    const b = s ? C.bulanDari(s[2]) : -1;
    return {
      orderId, items,
      periode: skema.periode,
      tanggalPesanan: skema.tanggal,
      selesai: b >= 0 ? C.iso(Number(s[3]), b, Number(s[1])) : '',
      totalHarga: C.parseAngka((teks.match(/Total Harga\s*Rp\s*([\d.,]+)/) || [])[1]),
    };
  }

  // ---------- Mengisi formulir ----------

  function setNilai(el, nilai) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    el.focus();
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, nilai);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
  }

  const daftarCentang = () => [...document.querySelectorAll('label input[type=checkbox]')]
    .map((cb) => ({ cb, nama: rapikan(cb.closest('label').textContent) }));

  // Pasangkan produk dengan kotak centang; nama kembar dibedakan dengan urutannya.
  function cocokkan(items) {
    const kotak = daftarCentang();
    const dipakai = new Set();
    return items.map((it) => {
      const i = kotak.findIndex((k, j) => !dipakai.has(j) && k.nama === it.nama);
      if (i >= 0) dipakai.add(i);
      return i;
    });
  }

  const kartu = (idx) => {
    const ta = document.querySelector(`textarea[name="items.${idx}.detailProgress"]`);
    const form = ta && ta.closest('form');
    const input = form && form.querySelector('input[inputmode=numeric]');
    return input ? { ta, form, input } : null;
  };

  const angka = (s) => Number(String(s).replace(/\D/g, '') || 0);
  const tglTampil = (t) => t.split('-').reverse().join('/');

  async function pilihTanggal(target) {
    const el = () => document.getElementById('completionDate');
    if (!(await sampai(el))) throw new Error('Kolom tanggal penyelesaian tidak ditemukan.');
    if (el().value === tglTampil(target)) return;
    if (!document.querySelector('.rdp-root')) el().click();
    if (!(await sampai(() => document.querySelector('.rdp-root')))) throw new Error('Kalender tidak terbuka.');
    const bulan = () => document.querySelector('.rdp-root td[data-day]:not(.rdp-outside)')?.dataset.day.slice(0, 7);
    for (let i = 0; i < 120 && bulan() !== target.slice(0, 7); i++) {
      const lama = bulan();
      const tombol = document.querySelector(lama < target ? '.rdp-button_next' : '.rdp-button_previous');
      if (!tombol || tombol.disabled) break;
      tombol.click();
      if (!(await sampai(() => bulan() !== lama, 1500))) break;
    }
    const hari = document.querySelector(`.rdp-root td[data-day="${target}"]:not(.rdp-outside) button`);
    if (!hari || hari.disabled) throw new Error(`Tanggal ${tglTampil(target)} tidak bisa dipilih di kalender INAPROC.`);
    hari.click();
    if (!(await sampai(() => el()?.value === tglTampil(target)))) throw new Error('Tanggal tidak tersimpan di kolom.');
  }

  async function isiTermin(r, termin, lapor) {
    const t = termin - 1;
    const pastikan = () => {
      const h = halaman();
      if (h.orderId !== r.orderId || h.termin !== termin) throw new Error('Halaman berpindah, pengisian dihentikan.');
    };
    if (!(await sampai(() => daftarCentang().length))) throw new Error('Daftar pekerjaan tidak muncul.');
    const peta = cocokkan(r.items);
    const hilang = r.items.filter((it, i) => it.nominal[t] > 0 && peta[i] < 0);
    if (hilang.length) throw new Error('Pekerjaan tidak ada di daftar: ' + hilang.map((i) => i.nama).join('; '));

    // 1. Samakan centang dengan rancangan
    const target = new Set(peta.filter((_, i) => r.items[i].nominal[t] > 0));
    const jumlahKotak = daftarCentang().length;
    for (let i = 0; i < jumlahKotak; i++) {
      pastikan();
      const { cb } = daftarCentang()[i];
      if (cb.checked !== target.has(i)) {
        cb.click();
        await tunggu(120);
      }
    }

    // 2. Nominal dan detail
    let ke = 0;
    for (let i = 0; i < r.items.length; i++) {
      const nominal = r.items[i].nominal[t];
      if (!nominal) continue;
      const nama = r.items[i].nama;
      lapor(`Mengisi ${++ke}/${target.size}: ${nama}`);
      const k = await sampai(() => kartu(peta[i]));
      pastikan();
      if (!k || !rapikan(k.form.innerText).startsWith(nama)) throw new Error(`Kolom isian tidak cocok untuk ${nama}.`);
      const m = k.form.innerText.match(/Nilai maksimum tagihan adalah Rp\s*([\d.,]*\d)/);
      if (m && nominal > C.parseAngka(m[1])) throw new Error(`${nama}: ${C.rupiah(nominal)} melebihi batas INAPROC Rp${m[1]}.`);
      setNilai(k.input, String(nominal));
      await tunggu(80);
      setNilai(kartu(peta[i]).ta, C.detail(r, i, t));
      await tunggu(80);
    }

    // 3. Tanggal
    lapor('Memilih tanggal penyelesaian...');
    pastikan();
    await pilihTanggal(r.tanggal[t]);

    // 4. Baca ulang semua isian
    await tunggu(400);
    pastikan();
    const beda = [];
    daftarCentang().forEach(({ cb, nama }, i) => { if (cb.checked !== target.has(i)) beda.push(`centang ${nama}`); });
    r.items.forEach((it, i) => {
      if (!it.nominal[t]) return;
      const k = kartu(peta[i]);
      if (!k || angka(k.input.value) !== it.nominal[t]) beda.push(`nominal ${it.nama}`);
      if (!k || k.ta.value !== C.detail(r, i, t)) beda.push(`detail ${it.nama}`);
    });
    if (document.getElementById('completionDate')?.value !== tglTampil(r.tanggal[t])) beda.push('tanggal');
    if (beda.length) throw new Error('Isian tidak sesuai setelah dibaca ulang: ' + beda.join('; '));
    return target.size;
  }

  // ---------- Panel ----------

  const host = document.createElement('div');
  const akar = host.attachShadow({ mode: 'open' });
  akar.innerHTML = `<style>
    :host{all:initial}
    .p{position:fixed;right:16px;bottom:100px;z-index:2147483000;background:#fff;color:#1f2937;border:1px solid #d1d5db;border-radius:10px;
      box-shadow:0 8px 28px rgba(0,0,0,.2);font:13px/1.45 "Open Sans",system-ui,sans-serif;max-width:calc(100vw - 32px);width:380px}
    .p.lebar{width:1080px}
    header{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid #e5e7eb;font-weight:700}
    header span{flex:1}
    .isi{padding:12px 14px;max-height:calc(100vh - 260px);overflow:auto}
    .tutup .isi{display:none}.tutup header{border:0}.p.tutup{width:260px}
    table{border-collapse:collapse;width:100%;font-size:12px}
    th,td{border-bottom:1px solid #e5e7eb;padding:5px 6px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
    th{background:#f3f4f6}th:first-child,td:first-child{text-align:left;white-space:normal;min-width:170px}
    tfoot td{font-weight:700}
    input{font:inherit;border:1px solid #cbd5e1;border-radius:4px;padding:3px 5px;box-sizing:border-box;background:#fff;color:inherit}
    td input{width:96px;text-align:right}td input[type=date]{width:118px;font-size:11px}
    .tpl{width:100%;margin-top:4px}
    button{font:inherit;font-weight:600;border:1px solid #cbd5e1;background:#fff;color:#1f2937;border-radius:6px;padding:7px 12px;cursor:pointer}
    button.u{background:#1d4ed8;border-color:#1d4ed8;color:#fff}button:disabled{opacity:.5;cursor:default}
    header button{padding:2px 9px}
    .aksi{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
    .k{padding:8px 10px;border-radius:6px;margin:8px 0}.ok{background:#dcfce7;color:#14532d}.no{background:#fee2e2;color:#7f1d1d}
    .in{background:#e0f2fe;color:#0c4a6e}.k ul{margin:4px 0 0;padding-left:18px}
    .kecil{color:#4b5563;font-size:12px}
  </style><div class="p"><header><span>Injector Termin INAPROC</span><button class="lipat" aria-label="Lipat atau buka panel">–</button></header><div class="isi"></div></div>`;
  const panel = akar.querySelector('.p');
  const isi = akar.querySelector('.isi');
  akar.querySelector('.lipat').onclick = (e) => {
    e.target.textContent = panel.classList.toggle('tutup') ? '+' : '–';
  };

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const kotak = (kelas, html) => `<div class="k ${kelas}">${html}</div>`;

  function tampilRancangan(r, diperbarui) {
    panel.classList.add('lebar');
    const T = r.periode.map((_, t) => t);
    const tertulis = (r.tanggalPesanan || []).filter(Boolean).length;
    let sumber = 'perkiraan akhir periode';
    if (tertulis) sumber = tertulis === T.length ? 'dari skema pembayaran' : `${tertulis} dari skema pembayaran, lainnya perkiraan`;
    isi.innerHTML = `
      <div class="kecil">${T.length} termin, ${r.items.length} pekerjaan. Nominal sebelum pajak. Isi 0 bila pekerjaan tidak dicentang pada termin itu.</div>
      ${diperbarui ? kotak('in', 'Rancangan dihitung ulang karena data pesanan atau cara membacanya berubah. Periksa lagi, lalu setujui.') : ''}
      <table><thead><tr><th>Pekerjaan</th>${T.map((t) => `<th>Termin ${t + 1}<br><span class="kecil">${esc(r.periode[t] || '(periode tidak terbaca)')}</span></th>`).join('')}<th>Nilai kontrak</th></tr></thead>
      <tbody>${r.items.map((it, i) => `<tr><td>${esc(it.nama)}</td>${T.map((t) => `<td><input inputmode="numeric" data-i="${i}" data-t="${t}" aria-label="${esc(it.nama)} termin ${t + 1}" value="${C.rupiah(it.nominal[t]).slice(2)}"></td>`).join('')}<td>${C.rupiah(it.total)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td>Total per termin</td>${T.map((t) => `<td data-tot="${t}"></td>`).join('')}<td>${C.rupiah(C.jumlah(r.items.map((i) => i.total)))}</td></tr>
      <tr><td>Tanggal penyelesaian<br><span class="kecil">${sumber}</span></td>${T.map((t) => `<td><input type="date" data-tgl="${t}" aria-label="Tanggal termin ${t + 1}" value="${r.tanggal[t]}"></td>`).join('')}<td></td></tr></tfoot></table>
      <label class="kecil" style="display:block;margin-top:10px">Pola detail pekerjaan ({kegiatan}, {nama}, {n}, {periode})
      <input class="tpl" value="${esc(r.template)}"></label>
      <div class="kecil contoh"></div><div class="cek"></div>
      <div class="aksi"><button class="u setuju"></button><button class="ulang">Hitung ulang</button></div>`;

    const segarkan = () => {
      T.forEach((t) => { isi.querySelector(`[data-tot="${t}"]`).textContent = C.rupiah(C.totalTermin(r, t)); });
      const salah = C.periksa(r);
      const selisih = Math.abs(C.perkiraanTotal(r) - r.totalHarga);
      isi.querySelector('.contoh').textContent = r.items.length && T.length ? 'Contoh: ' + C.detail(r, 0, 0) : '';
      isi.querySelector('.cek').innerHTML =
        (salah.length ? kotak('no', `Belum bisa disetujui:<ul>${salah.slice(0, 8).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`) : '') +
        (selisih < r.items.length + 1
          ? kotak('ok', `Nilai kontrak + PPN cocok dengan Total Harga pesanan (${C.rupiah(r.totalHarga)}).`)
          : kotak('in', `Perkiraan nilai + PPN ${C.rupiah(C.perkiraanTotal(r))} berbeda dari Total Harga pesanan. Periksa dulu, mungkin ada biaya lain.`)) +
        (r.disetujui ? kotak('ok', '<b>Sudah disetujui.</b> Klik <b>Lengkapi Skema Pembayaran</b> di INAPROC, formulir akan terisi otomatis. Simpan tetap Anda klik sendiri.') : '');
      const b = isi.querySelector('.setuju');
      b.textContent = r.disetujui ? 'Batalkan persetujuan' : 'Setujui rancangan';
      b.disabled = !r.disetujui && salah.length > 0;
    };
    const berubah = () => { r.disetujui = false; simpanRancangan(r); segarkan(); };

    isi.oninput = (e) => {
      const d = e.target.dataset;
      if (d.i !== undefined) r.items[d.i].nominal[d.t] = angka(e.target.value);
      else if (d.tgl !== undefined) r.tanggal[d.tgl] = e.target.value;
      else if (e.target.classList.contains('tpl')) r.template = e.target.value;
      berubah();
    };
    isi.onchange = (e) => { if (e.target.dataset.i !== undefined) e.target.value = C.rupiah(angka(e.target.value)).slice(2); };
    isi.querySelector('.setuju').onclick = async () => {
      r.disetujui = !r.disetujui;
      await simpanRancangan(r);
      segarkan();
    };
    isi.querySelector('.ulang').onclick = async () => {
      const baru = C.buatRancangan(bacaPesanan(r.orderId));
      await simpanRancangan(baru);
      tampilRancangan(baru, false);
    };
    segarkan();
  }

  function pesan(html) {
    panel.classList.remove('lebar');
    isi.oninput = isi.onchange = null;
    isi.innerHTML = html;
  }

  async function halamanDetail(h, masihSama) {
    pesan(kotak('in', 'Membaca pesanan...'));
    // Data dianggap selesai dimuat bila dua pembacaan berurutan hasilnya sama.
    let p = null;
    for (let i = 0, lalu = ''; i < 20 && !p; i++) {
      const baca = bacaPesanan(h.orderId);
      const kini = baca.items.length && baca.periode.length && baca.totalHarga && baca.selesai ? C.sidik(baca) : '';
      if (kini && kini === lalu) p = baca;
      lalu = kini;
      if (!p) await tunggu(500);
      if (!masihSama()) return;
    }
    if (!p) return pesan(kotak('in', 'Pesanan ini tidak memuat skema termin, atau Ringkasan Pesanan sedang disembunyikan. Buka bagian itu lalu muat ulang halaman.'));
    const lama = await muatRancangan(h.orderId);
    if (!masihSama()) return;
    const usang = !!lama && C.sidik(lama) !== C.sidik(p);
    const r = lama && !usang ? lama : C.buatRancangan(p);
    if (r !== lama) await simpanRancangan(r);
    tampilRancangan(r, usang);
  }

  let sibuk = false;
  async function halamanTermin(h, masihSama) {
    const r = await muatRancangan(h.orderId);
    if (!masihSama()) return;
    if (!r || !r.disetujui) return pesan(kotak('in', 'Belum ada rancangan yang disetujui untuk pesanan ini. Buka halaman <b>Detail Persetujuan PPK</b>, periksa rancangannya, lalu klik <b>Setujui rancangan</b>.'));
    if (h.termin > r.periode.length) return pesan(kotak('no', `Termin ${h.termin} tidak ada di rancangan (${r.periode.length} termin).`));

    const t = h.termin - 1;
    const kepala = `<b>Termin ${h.termin} dari ${r.periode.length}</b> · ${esc(r.periode[t])}<br>
      ${r.items.filter((i) => i.nominal[t] > 0).length} pekerjaan, total ${C.rupiah(C.totalTermin(r, t))} sebelum pajak, selesai ${tglTampil(r.tanggal[t])}`;
    const tampil = (status) => {
      pesan(`${kepala}<div class="st">${status}</div><div class="aksi"><button class="isiulang">Isi ulang termin ini</button></div>`);
      const b = isi.querySelector('.isiulang');
      b.disabled = sibuk;
      b.onclick = jalankan;
    };
    async function jalankan() {
      if (sibuk) return;
      sibuk = true;
      tampil(kotak('in', 'Mengisi formulir...'));
      let hasil;
      try {
        const n = await isiTermin(r, h.termin, (s) => { const e = isi.querySelector('.st'); if (e) e.innerHTML = kotak('in', esc(s)); });
        hasil = kotak('ok', `<b>${n} pekerjaan terisi dan sudah dibaca ulang.</b> Periksa isinya, lalu klik <b>Simpan</b> di INAPROC.`);
      } catch (e) {
        hasil = kotak('no', `<b>Pengisian berhenti.</b> ${esc(e.message)} Jangan simpan sebelum diperiksa.`);
      }
      sibuk = false;
      if (masihSama()) tampil(hasil);
    }

    await sampai(() => daftarCentang().length, 10000);
    // Formulir yang sudah berisi tidak ditimpa otomatis.
    const kosong = await sampai(() => daftarCentang().length && !daftarCentang().some((k) => k.cb.checked), 3000);
    if (!masihSama()) return;
    if (kosong) jalankan();
    else tampil(kotak('in', 'Formulir ini sudah berisi, jadi tidak ditimpa otomatis. Klik tombol di bawah bila ingin mengisinya sesuai rancangan.'));
  }

  // INAPROC berpindah halaman tanpa memuat ulang, jadi alamat dan judul dipantau.
  let terakhir = '';
  const tanda = (h) => [h.jenis, h.orderId, h.termin].join('|');
  const pemantau = setInterval(() => {
    // Setelah ekstensi diperbarui, skrip lama di tab ini tidak bisa lagi menyimpan rancangan.
    if (!chrome.runtime?.id) {
      if (sibuk) return;
      clearInterval(pemantau);
      // Di halaman detail tidak ada isian yang bisa hilang, jadi langsung dimuat ulang.
      if (halaman().jenis === 'detail') return location.reload();
      isi.querySelectorAll('input,button').forEach((e) => { e.disabled = true; });
      isi.insertAdjacentHTML('afterbegin', kotak('in', '<b>Ekstensi baru saja diperbarui.</b> Simpan dulu isian INAPROC yang belum tersimpan, lalu muat ulang halaman ini (F5).'));
      return;
    }
    const h = halaman();
    const k = tanda(h);
    if (k === terakhir || sibuk) return;
    if (h.jenis === 'termin' && !h.termin) return; // judul belum muncul
    terakhir = k;
    if (h.jenis === 'detail') chrome.runtime.sendMessage('cek-update').catch(() => {});
    if (h.jenis === 'lain') return host.remove();
    if (!host.isConnected) document.documentElement.append(host);
    const masihSama = () => tanda(halaman()) === k;
    (h.jenis === 'detail' ? halamanDetail : halamanTermin)(h, masihSama)
      .catch((e) => pesan(kotak('no', esc(e.message))));
  }, 500);
})();
