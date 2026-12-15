// js/forms.js — Formulir A / B / C sesuai SOP CWE/PM-AKA-KP/01
// Memakai variabel global dari auth.js: currentUser, currentProfile, lahanList

const SPINNER_SVG = `<svg class="animate-spin h-4 w-4 text-current shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>`;

const FORM_META = {
  A: {
    label: 'Formulir A (Praktikum)',
    judul: 'Formulir A — Praktikum',
    desk: 'Penggunaan kebun untuk praktikum mata kuliah. Diisi dosen koordinator / pengampu.',
    aturan: 'Sampaikan rencana praktikum pada semester sebelumnya, atau paling lambat di awal semester praktikum dilaksanakan. Pengajuan mendadak tidak dilayani.'
  },
  B: {
    label: 'Formulir B (Penelitian)',
    judul: 'Formulir B — Penelitian',
    desk: 'Penggunaan kebun untuk penelitian mahasiswa, dosen, atau pihak luar.',
    aturan: 'Ajukan paling lambat 1 minggu sebelum penelitian dimulai. Pengajuan mendadak tidak dilayani.'
  },
  C: {
    label: 'Formulir C (Kegiatan Selain Penelitian & Praktikum)',
    judul: 'Formulir C — Kegiatan Lain',
    desk: 'Kegiatan selain penelitian dan praktikum, misalnya acara, kunjungan, atau kegiatan UKM.',
    aturan: 'Ajukan paling lambat 1 minggu sebelum kegiatan dimulai. Pengajuan mendadak tidak dilayani.'
  }
};
const HARI_LIST = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const INPUT_CLS = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm';
const formState = { kode: null };

/* ---------- Bantuan ---------- */
function statusPemohon() {
  return (currentProfile && currentProfile.instansi_atau_prodi) || 'Mahasiswa';
}
function namaPemohon() {
  return (currentProfile && currentProfile.nama_lengkap) || '';
}
function allowedForms() {
  // Formulir A khusus dosen koordinator / pengampu mata kuliah
  return statusPemohon() === 'Dosen' ? ['A', 'B', 'C'] : ['B', 'C'];
}
// Tanggal lokal (YYYY-MM-DD) + offset hari. Tidak memakai UTC agar tidak meleset di WIB.
function tglLokal(offsetHari = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetHari);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Surat yang wajib dilampirkan menurut SOP
function lampiranInfo(kode) {
  const s = statusPemohon();
  if (kode === 'B' && s === 'Mahasiswa') {
    return { kode: 'B1', judul: 'Formulir B1 — Surat Persetujuan Penelitian',
      hint: 'Ditandatangani dosen pembimbing skripsi/tugas akhir dan diketahui kepala program studi.' };
  }
  if (kode === 'B' && s === 'Pihak Luar') {
    return { kode: 'B2', judul: 'Formulir B2 — Surat Persetujuan dari GA (General Affair)',
      hint: 'Ditandatangani Kepala Bagian GA dan diketahui Wakil Direktur 1 Bidang Akademik.' };
  }
  if (kode === 'C' && s === 'Pihak Luar') {
    return { kode: 'C1', judul: 'Formulir C1 — Surat Persetujuan GA dan Direktur',
      hint: 'Surat persetujuan dari GA (General Affair) dan direktur yang berkaitan dengan kegiatan.' };
  }
  return null;
}

/* ---------- Potongan HTML ---------- */
function fld(id, label, o = {}) {
  const span = o.full ? 'md:col-span-2' : '';
  const req = o.required ? ' <span class="text-red-600">*</span>' : '';
  const input = o.textarea
    ? `<textarea id="${id}" rows="${o.rows || 4}" ${o.required ? 'required' : ''} maxlength="2000" placeholder="${escapeHtml(o.placeholder || '')}" class="${INPUT_CLS}">${escapeHtml(o.value || '')}</textarea>`
    : `<input type="${o.type || 'text'}" id="${id}" ${o.required ? 'required' : ''} ${o.attrs || ''} maxlength="${o.type === 'number' ? '' : 200}" value="${escapeHtml(o.value || '')}" placeholder="${escapeHtml(o.placeholder || '')}" class="${INPUT_CLS}${o.readonly ? ' bg-slate-100 text-slate-600' : ''}" ${o.readonly ? 'readonly' : ''} />`;
  const hint = o.hint ? `<p class="text-xs text-slate-500 mt-1">${o.hint}</p>` : '';
  return `<div class="${span}"><label for="${id}" class="block text-sm font-medium mb-1">${label}${req}</label>${input}${hint}</div>`;
}

function periodeHtml(min) {
  return fld('tgl-mulai', 'Tanggal mulai', { type: 'date', required: true, attrs: `min="${min}"` }) +
         fld('tgl-selesai', 'Tanggal selesai', { type: 'date', required: true, attrs: `min="${min}"` });
}

function jamHtml(labelMulai, labelSelesai) {
  return fld('jam-mulai', labelMulai, { type: 'time', required: true }) +
         fld('jam-selesai', labelSelesai, { type: 'time', required: true });
}

function hariHtml() {
  return `<div class="md:col-span-2">
    <p class="block text-sm font-medium mb-1">Hari praktikum <span class="text-red-600">*</span></p>
    <div class="flex flex-wrap gap-2">
      ${HARI_LIST.map(h => `
        <label class="flex items-center gap-2 border border-slate-300 rounded-lg px-3 py-1.5 text-sm cursor-pointer">
          <input type="checkbox" name="hari" value="${h}" /> ${h}
        </label>`).join('')}
    </div></div>`;
}

function lokasiInner(checked = new Set()) {
  const groups = {};
  (lahanList || []).forEach(l => { const k = l.kebun || 'Lainnya'; (groups[k] = groups[k] || []).push(l); });
  const urutan = ['Setu', 'Subang', ...Object.keys(groups).filter(k => k !== 'Setu' && k !== 'Subang')];
  const html = urutan.filter(k => groups[k]).map(k => `
    <div class="mb-3">
      <p class="text-sm font-semibold text-slate-700 mb-1.5">${k === 'Lainnya' ? 'Lokasi lain' : 'Kebun ' + escapeHtml(k)}</p>
      <div class="flex flex-wrap gap-2">
        ${groups[k].map(l => {
          const ok = l.status_lahan === 'tersedia';
          return `<label class="flex items-center gap-2 border rounded-lg px-3 py-1.5 text-sm ${ok ? 'border-slate-300 cursor-pointer' : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'}">
            <input type="checkbox" name="lokasi" value="${escapeHtml(l.id)}" ${ok ? '' : 'disabled'} ${checked.has(String(l.id)) ? 'checked' : ''} />
            ${escapeHtml(l.nama_lahan)}${ok ? '' : ' (sedang dipinjam)'}
          </label>`;
        }).join('')}
      </div>
    </div>`).join('');
  return html || '<p class="text-sm text-slate-400">Belum ada data lokasi kebun.</p>';
}

function lokasiBlock() {
  return `<div class="md:col-span-2">
    <p class="block text-sm font-medium mb-2">Lokasi penggunaan kebun <span class="text-red-600">*</span>
      <span class="font-normal text-slate-500">(centang yang dipilih)</span></p>
    <div id="lokasi-box">${lokasiInner()}</div></div>`;
}

// Dipanggil auth.js saat data lahan dimuat ulang (misalnya setelah admin menyetujui)
function refreshLokasi() {
  const box = document.getElementById('lokasi-box');
  if (!box) return;
  const checked = new Set([...box.querySelectorAll('input[name="lokasi"]:checked')].map(i => i.value));
  box.innerHTML = lokasiInner(checked);
}

function alatBahanBlock() {
  const kolom = (tipe, judul) => `
    <div class="min-w-0">
      <p class="text-sm font-semibold text-slate-700 mb-1.5">${judul}</p>
      <div id="${tipe}-rows"></div>
      <button type="button" data-add="${tipe}" class="text-xs text-emerald-700 hover:underline font-medium">+ Tambah ${tipe}</button>
    </div>`;
  return `<div class="md:col-span-2">
    <p class="block text-sm font-medium mb-2">Alat dan bahan yang digunakan <span class="font-normal text-slate-500">(kosongkan bila tidak ada)</span></p>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">${kolom('alat', 'Alat')}${kolom('bahan', 'Bahan')}</div></div>`;
}

function addRow(tipe, jenis = '', jumlah = '') {
  const c = document.getElementById(tipe + '-rows');
  if (!c) return;
  const row = document.createElement('div');
  row.className = 'flex items-center gap-2 mb-2';
  row.innerHTML = `
    <input type="text" data-k="jenis" maxlength="100" placeholder="Jenis ${tipe}" value="${escapeHtml(jenis)}" class="min-w-0 flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:border-emerald-600" />
    <input type="text" data-k="jumlah" maxlength="30" placeholder="Jumlah" value="${escapeHtml(jumlah)}" class="w-24 sm:w-28 shrink-0 border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:border-emerald-600" />
    <button type="button" data-del aria-label="Hapus baris" class="shrink-0 text-red-600 hover:text-red-800 px-1.5 text-lg leading-none">&times;</button>`;
  c.appendChild(row);
}

function collectRows(tipe) {
  const c = document.getElementById(tipe + '-rows');
  if (!c) return [];
  return [...c.children].map(r => ({
    jenis: r.querySelector('[data-k="jenis"]').value.trim(),
    jumlah: r.querySelector('[data-k="jumlah"]').value.trim()
  })).filter(r => r.jenis);
}

function lampiranBlock(kode) {
  const info = lampiranInfo(kode);
  if (!info) return '';
  return `<div class="md:col-span-2 border border-slate-200 rounded-lg p-4 bg-slate-50">
    <label for="lampiran" class="block text-sm font-medium mb-1">${info.judul} <span class="text-red-600">*</span></label>
    <p class="text-xs text-slate-500 mb-2">${info.hint}</p>
    <input type="file" id="lampiran" required accept=".pdf,.jpg,.jpeg,.png" class="block w-full text-sm" />
    <p class="text-xs text-slate-400 mt-1">Unggah hasil scan surat yang sudah ditandatangani. PDF, JPG, atau PNG, maksimal 5 MB.</p>
  </div>`;
}

/* ---------- Isi tiap formulir ---------- */
function isiFormA() {
  return `
    ${fld('f-prodi', 'Nama program studi', { required: true })}
    ${fld('f-mata_kuliah', 'Nama mata kuliah', { required: true })}
    <div class="md:col-span-2 grid grid-cols-3 gap-4">
      ${fld('f-sks_total', 'Bobot SKS', { type: 'number', attrs: 'min="1" max="20"', required: true })}
      ${fld('f-sks_teori', 'SKS teori', { type: 'number', attrs: 'min="0" max="20"' })}
      ${fld('f-sks_praktikum', 'SKS praktikum', { type: 'number', attrs: 'min="0" max="20"' })}
    </div>
    ${fld('f-dosen', 'Nama dosen koordinator / pengampu', { required: true, value: namaPemohon() })}
    ${fld('f-asisten', 'Nama asisten praktikum')}
    ${fld('f-jumlah_mhs', 'Jumlah mahasiswa peserta (orang)', { type: 'number', required: true, attrs: 'min="1"' })}
    ${fld('f-dosen_nip', 'NIP dosen koordinator')}
    ${periodeHtml(tglLokal(0))}
    ${hariHtml()}
    ${jamHtml('Pukul mulai (WIB)', 'Pukul selesai (WIB)')}
    ${lokasiBlock()}
    ${fld('f-deskripsi', 'Deskripsi kegiatan praktikum yang dilakukan', { textarea: true, required: true, full: true })}
    ${alatBahanBlock()}
    ${fld('f-kaprodi_nama', 'Mengetahui — nama Kepala Program Studi', { full: true })}`;
}

function isiFormB() {
  const s = statusPemohon();
  const mhs = s === 'Mahasiswa';
  const luar = s === 'Pihak Luar';
  return `
    ${fld('f-prodi', 'Nama program studi', { required: !luar, hint: luar ? 'Boleh dikosongkan untuk pihak luar.' : '' })}
    ${fld('f-judul_penelitian', 'Judul penelitian', { required: true })}
    ${fld('f-nama_peneliti', 'Nama peneliti', { required: true, value: namaPemohon() })}
    ${fld('f-status_pemohon', 'Status', { readonly: true, value: s, hint: 'Sesuai status akun Anda.' })}
    ${fld('f-dosen_pembimbing', 'Nama dosen pembimbing', { required: mhs })}
    ${fld('f-nik_nim', luar ? 'NIK' : (mhs ? 'NIM' : 'NIK / NIM'), { required: mhs || luar })}
    ${luar ? fld('f-institusi', 'Institusi asal', { required: true }) + fld('f-jabatan', 'Jabatan', { required: true }) : ''}
    ${periodeHtml(tglLokal(7))}
    ${lokasiBlock()}
    ${fld('f-deskripsi', 'Deskripsi kegiatan penelitian dan dampak negatifnya (jika ada)', { textarea: true, required: true, full: true })}
    ${alatBahanBlock()}
    ${lampiranBlock('B')}`;
}

function isiFormC() {
  return `
    ${fld('f-penanggung_jawab', 'Nama penanggung jawab', { required: true, value: namaPemohon() })}
    ${fld('f-jabatan', 'Jabatan', { required: true })}
    ${fld('f-divisi', 'Divisi / Bagian / Prodi / UKM', { required: true })}
    ${fld('f-nama_kegiatan', 'Nama kegiatan', { required: true })}
    ${fld('f-jumlah_peserta', 'Jumlah peserta kegiatan (orang)', { type: 'number', required: true, attrs: 'min="1"' })}
    <div></div>
    ${periodeHtml(tglLokal(7))}
    ${jamHtml('Waktu kegiatan mulai (WIB)', 'Waktu kegiatan selesai (WIB)')}
    ${lokasiBlock()}
    ${fld('f-deskripsi', 'Deskripsi kegiatan dan dampak negatifnya (jika ada)', { textarea: true, required: true, full: true })}
    ${lampiranBlock('C')}`;
}

/* ---------- Tampilan ---------- */
function renderPicker() {
  const el = document.getElementById('form-picker');
  if (!el) return;
  const allowed = allowedForms();
  el.innerHTML = Object.entries(FORM_META).map(([k, m]) => {
    const ok = allowed.includes(k);
    const aktif = formState.kode === k;
    const cls = !ok ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
      : aktif ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-600'
      : 'border-slate-200 bg-white hover:border-emerald-500';
    return `<button type="button" data-form="${k}" ${ok ? '' : 'disabled'} class="text-left p-4 rounded-xl border transition ${cls}">
      <p class="font-bold text-sm ${ok ? 'text-emerald-800' : ''}">${escapeHtml(m.judul)}</p>
      <p class="text-xs mt-1 ${ok ? 'text-slate-600' : ''}">${ok ? escapeHtml(m.desk) : 'Khusus dosen koordinator / pengampu mata kuliah.'}</p>
    </button>`;
  }).join('');
}

function renderForm() {
  const box = document.getElementById('form-container');
  if (!box) return;
  const k = formState.kode;
  if (!k) {
    box.innerHTML = '<p class="text-sm text-slate-500">Pilih salah satu formulir di atas untuk mulai mengisi.</p>';
    return;
  }
  const isi = k === 'A' ? isiFormA() : k === 'B' ? isiFormB() : isiFormC();
  box.innerHTML = `
    <div class="animate-fade-up">
      <div class="bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-lg px-4 py-3 mb-4">${escapeHtml(FORM_META[k].aturan)}</div>
      <form id="form-pengajuan" class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${isi}
        <div class="md:col-span-2 flex justify-end">
          <button type="submit" id="btn-kirim-form" class="bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold px-6 py-2.5 rounded-lg text-sm inline-flex items-center gap-2 transition">Kirim Permohonan</button>
        </div>
      </form>
    </div>`;
  if (k !== 'C') { addRow('alat'); addRow('bahan'); }
}

function pilihFormulir(kode) {
  formState.kode = kode;
  renderPicker();
  renderForm();
}

function initFormulir() {
  formState.kode = null;
  renderPicker();
  renderForm();
}

/* ---------- Kirim ---------- */
function ambilData(kode, f) {
  const v = (id) => (f.querySelector('#' + id)?.value || '').trim();
  const jam = v('jam-mulai') && v('jam-selesai') ? `${v('jam-mulai')} s/d ${v('jam-selesai')} WIB` : '';
  const bersih = (o) => Object.fromEntries(Object.entries(o)
    .filter(([, x]) => !(x === '' || x == null || (Array.isArray(x) && !x.length))));

  if (kode === 'A') {
    return {
      judul: v('f-mata_kuliah'),
      keterangan: v('f-deskripsi'),
      data: bersih({
        prodi: v('f-prodi'), mata_kuliah: v('f-mata_kuliah'),
        sks_total: v('f-sks_total'), sks_teori: v('f-sks_teori'), sks_praktikum: v('f-sks_praktikum'),
        dosen: v('f-dosen'), dosen_nip: v('f-dosen_nip'), asisten: v('f-asisten'),
        jumlah_mhs: v('f-jumlah_mhs'),
        hari: [...f.querySelectorAll('input[name="hari"]:checked')].map(i => i.value),
        jam, kaprodi_nama: v('f-kaprodi_nama'),
        alat: collectRows('alat'), bahan: collectRows('bahan')
      })
    };
  }
  if (kode === 'B') {
    return {
      judul: v('f-judul_penelitian'),
      keterangan: v('f-deskripsi'),
      data: bersih({
        prodi: v('f-prodi'), judul_penelitian: v('f-judul_penelitian'),
        nama_peneliti: v('f-nama_peneliti'), status_pemohon: statusPemohon(),
        dosen_pembimbing: v('f-dosen_pembimbing'), nik_nim: v('f-nik_nim'),
        institusi: v('f-institusi'), jabatan: v('f-jabatan'),
        alat: collectRows('alat'), bahan: collectRows('bahan')
      })
    };
  }
  return {
    judul: v('f-nama_kegiatan'),
    keterangan: v('f-deskripsi'),
    data: bersih({
      penanggung_jawab: v('f-penanggung_jawab'), jabatan: v('f-jabatan'), divisi: v('f-divisi'),
      nama_kegiatan: v('f-nama_kegiatan'), jumlah_peserta: v('f-jumlah_peserta'), jam
    })
  };
}

async function cekBentrokJadwal(lokasiIds, mulai, selesai) {
  const { data: jadwalAda, error } = await supabaseClient
    .from('peminjaman')
    .select('id, judul_kegiatan, tanggal_mulai, tanggal_selesai, status, lahan_id, lahan_ids')
    .in('status', ['disetujui', 'menunggu'])
    .lte('tanggal_mulai', selesai)
    .gte('tanggal_selesai', mulai);

  if (error) {
    console.error('Gagal cek bentrok:', error);
    return null;
  }

  return (jadwalAda || []).find((item) => {
    const daftarLahanItem = Array.isArray(item.lahan_ids) && item.lahan_ids.length
      ? item.lahan_ids.map(String)
      : [String(item.lahan_id)];
    return lokasiIds.some((idDipilih) => daftarLahanItem.includes(String(idDipilih)));
  }) || null;
}

async function kirimFormulir(f) {
  if (!currentUser) return showToast('Silakan login terlebih dahulu.', 'error');
  const kode = formState.kode;

  const lokasiIds = [...f.querySelectorAll('input[name="lokasi"]:checked')].map(i => i.value);
  if (!lokasiIds.length) return showToast('Pilih minimal satu lokasi kebun.', 'error');
  if (kode === 'A' && !f.querySelector('input[name="hari"]:checked')) {
    return showToast('Pilih minimal satu hari praktikum.', 'error');
  }

  const mulai = f.querySelector('#tgl-mulai').value;
  const selesai = f.querySelector('#tgl-selesai').value;
  if (selesai < mulai) return showToast('Tanggal selesai tidak boleh sebelum tanggal mulai.', 'error');
  if (kode !== 'A' && mulai < tglLokal(7)) {
    return showToast('Formulir B dan C harus diajukan paling lambat 1 minggu sebelum kegiatan.', 'error');
  }

  let file = null;
  if (lampiranInfo(kode)) {
    file = f.querySelector('#lampiran').files[0];
    if (!file) return showToast('Lampirkan surat persetujuan terlebih dahulu.', 'error');
    if (file.size > 5 * 1024 * 1024) return showToast('Ukuran lampiran maksimal 5 MB.', 'error');
    if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return showToast('Lampiran harus PDF, JPG, atau PNG.', 'error');
  }

  const btn = f.querySelector('#btn-kirim-form');
  btn.disabled = true;
  btn.innerHTML = `${SPINNER_SVG}<span>Mengirim...</span>`;

  // Cek bentrok tanggal & lokasi kebun
  const bentrok = await cekBentrokJadwal(lokasiIds, mulai, selesai);
  if (bentrok) {
    btn.disabled = false;
    btn.textContent = 'Kirim Permohonan';
    const ketStatus = bentrok.status === 'disetujui' ? 'sudah disetujui' : 'sedang diajukan';
    return showToast(
      `Jadwal bentrok! Lahan tersebut ${ketStatus} pada ${bentrok.tanggal_mulai} s/d ${bentrok.tanggal_selesai}.`,
      'error'
    );
  }

  let path = null;
  if (file) {
    path = `${currentUser.id}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error: upErr } = await supabaseClient.storage.from('lampiran').upload(path, file);
    if (upErr) {
      btn.disabled = false; btn.textContent = 'Kirim Permohonan';
      return showToast('Gagal mengunggah lampiran: ' + pesanError(upErr), 'error');
    }
  }

  const { judul, keterangan, data } = ambilData(kode, f);
  // Pesan "Permohonan terkirim" di inbox dibuat otomatis oleh trigger database
  const { error } = await supabaseClient.from('peminjaman').insert([{
    user_id: currentUser.id,
    lahan_id: lokasiIds[0],
    lahan_ids: lokasiIds,
    jenis_form: FORM_META[kode].label,
    kode_form: kode,
    judul_kegiatan: judul,
    tanggal_mulai: mulai,
    tanggal_selesai: selesai,
    keterangan,
    data_form: data,
    lampiran_path: path,
    lampiran_nama: file ? file.name : null,
    status: 'menunggu'
  }]);

  if (error) {
    if (path) await supabaseClient.storage.from('lampiran').remove([path]);
    btn.disabled = false; btn.textContent = 'Kirim Permohonan';
    return showToast(pesanError(error), 'error');
  }

  showToast('Permohonan terkirim. Balasan admin akan masuk ke Kotak Masuk.', 'success');
  initFormulir();
  await Promise.all([loadInbox(), loadLahanKebun()]);
  switchTab('riwayat');
}

/* ---------- Animasi Muat Ulang Riwayat ---------- */
async function muatUlangRiwayatDenganAnimasi(btn) {
  if (!btn) return typeof loadRiwayat === 'function' && loadRiwayat();
  const htmlAsli = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `${SPINNER_SVG}<span>Memuat...</span>`;
  try {
    if (typeof loadRiwayat === 'function') await loadRiwayat();
  } finally {
    btn.disabled = false;
    btn.innerHTML = htmlAsli;
  }
}

/* ---------- Event ---------- */
document.addEventListener('click', (e) => {
  const pick = e.target.closest('[data-form]');
  if (pick && !pick.disabled) return pilihFormulir(pick.dataset.form);
  const add = e.target.closest('[data-add]');
  if (add) return addRow(add.dataset.add);
  const del = e.target.closest('[data-del]');
  if (del) del.parentElement.remove();
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'tgl-mulai') {
    const sel = document.getElementById('tgl-selesai');
    sel.min = e.target.value;
    if (sel.value && sel.value < e.target.value) sel.value = e.target.value;
  }
});

document.addEventListener('submit', (e) => {
  if (e.target.id === 'form-pengajuan') {
    e.preventDefault();
    kirimFormulir(e.target);
  }
  if (e.target.id === 'profil-form') {
    e.preventDefault();
    simpanProfilSaya();
  }
});

/* ---------- Pencarian & Filter Lahan ---------- */
let filterStatusLahanAktif = 'semua';

function setFilterStatusLahan(status) {
  filterStatusLahanAktif = status;

  document.querySelectorAll('.filter-lahan-btn').forEach((btn) => {
    btn.classList.remove('bg-white', 'text-emerald-800', 'shadow-sm', 'font-semibold');
    btn.classList.add('text-slate-600');
  });

  const btnAktif = document.getElementById('filter-lahan-' + status);
  if (btnAktif) {
    btnAktif.classList.remove('text-slate-600');
    btnAktif.classList.add('bg-white', 'text-emerald-800', 'shadow-sm', 'font-semibold');
  }

  terapkanFilterLahan();
}

function terapkanFilterLahan() {
  const container = document.getElementById('list-lahan');
  if (!container) return;

  const kataKunci = (document.getElementById('search-lahan')?.value || '').toLowerCase().trim();
  const kartuList = [...container.children].filter((el) => el.id !== 'lahan-empty-msg');
  let jumlahTampil = 0;

  kartuList.forEach((kartu) => {
    const teksKartu = kartu.textContent.toLowerCase();
    const statusCocok =
      filterStatusLahanAktif === 'semua' ||
      teksKartu.includes(filterStatusLahanAktif);
    const kataCocok = !kataKunci || teksKartu.includes(kataKunci);

    if (statusCocok && kataCocok) {
      kartu.classList.remove('hidden');
      jumlahTampil++;
    } else {
      kartu.classList.add('hidden');
    }
  });

  // Tampilkan pesan jika hasil pencarian/filter kosong
  let emptyMsg = document.getElementById('lahan-empty-msg');
  if (jumlahTampil === 0 && kartuList.length > 0) {
    if (!emptyMsg) {
      emptyMsg = document.createElement('div');
      emptyMsg.id = 'lahan-empty-msg';
      emptyMsg.className = 'col-span-full bg-white border border-slate-200 rounded-xl p-6 text-center text-sm text-slate-500';
      container.appendChild(emptyMsg);
    }
    emptyMsg.textContent = `Tidak ada lahan yang cocok dengan filter "${filterStatusLahanAktif}"${kataKunci ? ` dan kata kunci "${kataKunci}"` : ''}.`;
    emptyMsg.classList.remove('hidden');
  } else if (emptyMsg) {
    emptyMsg.classList.add('hidden');
  }
}

/* ---------- Modal Cara Penggunaan & Ketentuan ---------- */
function bukaModalPanduan(tipe) {
  const modal = document.getElementById('panduan-modal');
  const title = document.getElementById('panduan-modal-title');
  const body = document.getElementById('panduan-modal-body');
  if (!modal || !title || !body) return;

  if (tipe === 'cara-penggunaan') {
    title.textContent = 'Cara Penggunaan Sistem Agro2Palm CWE';
    body.innerHTML = `
      <ol class="list-decimal pl-5 space-y-2.5">
        <li><strong>Masuk / Daftar Akun:</strong> Gunakan email aktif dan pilih status pemohon yang sesuai (<em>Mahasiswa</em>, <em>Dosen</em>, atau <em>Pihak Luar</em>).</li>
        <li><strong>Cek Ketersediaan Lahan:</strong> Gunakan kolom pencarian dan filter status di halaman utama untuk memastikan blok kebun yang dituju tersedia.</li>
        <li><strong>Pilih Jenis Formulir:</strong>
          <ul class="list-disc pl-5 mt-1 space-y-1 text-slate-600">
            <li><strong>Formulir A:</strong> Khusus Dosen untuk kegiatan praktikum mata kuliah.</li>
            <li><strong>Formulir B:</strong> Untuk kegiatan penelitian mahasiswa, dosen, atau pihak luar.</li>
            <li><strong>Formulir C:</strong> Untuk kegiatan lain (kunjungan, acara, atau kegiatan UKM).</li>
          </ul>
        </li>
        <li><strong>Lengkapi Data & Lampiran:</strong> Isi tanggal, lokasi kebun, kebutuhan alat/bahan, dan unggah surat persetujuan wajib (format PDF/JPG/PNG maksimal 5 MB).</li>
        <li><strong>Pantau Kotak Masuk & Unduh PDF:</strong> Keputusan admin akan masuk ke ikon <strong>Kotak Masuk</strong> dan tab <strong>Pengajuan Saya</strong>. Jika disetujui, klik <strong>Unduh formulir (PDF)</strong> sebagai bukti izin resmi.</li>
      </ol>`;
  } else {
    title.textContent = 'Ketentuan Penggunaan Kebun Percobaan';
    body.innerHTML = `
      <ul class="list-disc pl-5 space-y-2.5">
        <li><strong>Batas Waktu Pengajuan (SOP CWE/PM-AKA-KP/01):</strong>
          <ul class="list-disc pl-5 mt-1 space-y-1 text-slate-600">
            <li>Praktikum (<strong>Formulir A</strong>) diajukan pada semester sebelumnya atau paling lambat di awal semester berjalan.</li>
            <li>Penelitian (<strong>Formulir B</strong>) dan Kegiatan Lain (<strong>Formulir C</strong>) wajib diajukan <strong>paling lambat H-7 (1 minggu)</strong> sebelum kegiatan dimulai. Pengajuan mendadak tidak dilayani.</li>
          </ul>
        </li>
        <li><strong>Kelengkapan Surat Persetujuan:</strong> Mahasiswa wajib melampirkan Formulir B1 (disetujui Dosen Pembimbing & Kaprodi), sedangkan Pihak Luar wajib melampirkan surat persetujuan GA / Wadir 1 / Direktur.</li>
        <li><strong>Anti-Bentrok Jadwal:</strong> Sistem secara otomatis menolak pengajuan pada blok kebun dan rentang tanggal yang sudah disetujui atau sedang diproses untuk kegiatan lain.</li>
        <li><strong>Tata Tertib Kebun:</strong> Pemohon bertanggung jawab penuh atas kebersihan area blok, keamanan tanaman percobaan, serta pengembalian seluruh alat/bahan dalam kondisi baik setelah kegiatan selesai.</li>
      </ul>`;
  }

  modal.classList.remove('hidden');
}

function tutupModalPanduan() {
  const modal = document.getElementById('panduan-modal');
  if (modal) modal.classList.add('hidden');
}

/* ---------- Modal Profil Saya ---------- */
function bukaModalProfil() {
  if (!currentUser) return showToast('Silakan login terlebih dahulu.', 'error');

  const modal = document.getElementById('profil-modal');
  const emailInput = document.getElementById('profil-email');
  const namaInput = document.getElementById('profil-nama');
  const statusSelect = document.getElementById('profil-status');
  const statusHint = document.getElementById('profil-status-hint');
  const passLama = document.getElementById('profil-pass-lama');
  const passBaru = document.getElementById('profil-pass-baru');
  const passKonf = document.getElementById('profil-pass-konfirmasi');

  if (!modal) return;

  emailInput.value = currentUser.email || '';
  namaInput.value = (currentProfile && currentProfile.nama_lengkap) || '';
  if (passLama) passLama.value = '';
  passBaru.value = '';
  passKonf.value = '';

  const isAdmin = currentProfile && currentProfile.role === 'admin';
  if (isAdmin) {
    statusSelect.innerHTML = '<option value="Admin">Admin</option>';
    statusSelect.value = 'Admin';
    statusSelect.disabled = true;
    statusSelect.classList.add('bg-slate-100', 'text-slate-500', 'cursor-not-allowed');
    if (statusHint) statusHint.textContent = 'Akun Administrator tidak dapat mengubah status peran.';
  } else {
    statusSelect.innerHTML = `
      <option value="Mahasiswa">Mahasiswa</option>
      <option value="Dosen">Dosen</option>
      <option value="Pihak Luar">Pihak Luar</option>`;
    statusSelect.value = statusPemohon();
    statusSelect.disabled = false;
    statusSelect.classList.remove('bg-slate-100', 'text-slate-500', 'cursor-not-allowed');
    if (statusHint) statusHint.textContent = 'Menentukan akses jenis formulir (A/B/C) & syarat lampiran.';
  }

  modal.classList.remove('hidden');
}

function tutupModalProfil() {
  const modal = document.getElementById('profil-modal');
  if (modal) modal.classList.add('hidden');
}

async function simpanProfilSaya() {
  if (!currentUser) return;

  const namaBaru = document.getElementById('profil-nama').value.trim();
  const statusSelect = document.getElementById('profil-status');
  const passLama = document.getElementById('profil-pass-lama')?.value || '';
  const passBaru = document.getElementById('profil-pass-baru').value;
  const passKonf = document.getElementById('profil-pass-konfirmasi').value;
  const btn = document.getElementById('btn-simpan-profil');

  if (!namaBaru) {
    return showToast('Nama lengkap tidak boleh kosong.', 'error');
  }

  if (passBaru || passKonf) {
    if (!passLama) {
      return showToast('Masukkan password lama Anda untuk mengganti password.', 'error');
    }
    if (passBaru.length < 6) {
      return showToast('Password baru minimal 6 karakter.', 'error');
    }
    if (passBaru !== passKonf) {
      return showToast('Konfirmasi password baru tidak cocok.', 'error');
    }
  }

  btn.disabled = true;
  btn.innerHTML = `${SPINNER_SVG}<span>Menyimpan...</span>`;

  try {
    // 1. Jika ingin ganti password, kirim current_password langsung ke endpoint Supabase Auth
    if (passBaru) {
      const { data: sessionData } = await supabaseClient.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error('Sesi login habis, silakan login ulang.');

      const res = await fetch(`${supabaseClient.supabaseUrl}/auth/v1/user`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseClient.supabaseKey,
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          password: passBaru,
          current_password: passLama
        })
      });

      const resJson = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = resJson.msg || resJson.message || resJson.error_description || 'Gagal mengubah password.';
        if (/current password|invalid|credentials/i.test(msg)) {
          throw new Error('Password lama yang Anda masukkan salah.');
        }
        throw new Error(msg);
      }
    }

    // 2. Update data profil di tabel profiles
    const isAdmin = currentProfile && currentProfile.role === 'admin';
    const updatePayload = { nama_lengkap: namaBaru };
    if (!isAdmin) {
      updatePayload.instansi_atau_prodi = statusSelect.value;
    }

    const { error: profErr } = await supabaseClient
      .from('profiles')
      .update(updatePayload)
      .eq('id', currentUser.id);

    if (profErr) throw profErr;

    // 3. Perbarui state lokal & tampilan navbar + formulir
    if (currentProfile) {
      currentProfile.nama_lengkap = namaBaru;
      if (!isAdmin) currentProfile.instansi_atau_prodi = statusSelect.value;
    }

    const navName = document.getElementById('user-display-name');
    const navStatus = document.getElementById('user-display-status');
    if (navName) navName.textContent = namaBaru;
    if (navStatus && !isAdmin) navStatus.textContent = statusSelect.value;

    initFormulir();

    showToast(
      passBaru ? 'Profil dan password berhasil diperbarui.' : 'Profil berhasil diperbarui.',
      'success'
    );
    tutupModalProfil();
  } catch (err) {
    showToast('Gagal menyimpan profil: ' + (err.message || pesanError(err)), 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Perubahan';
  }
}