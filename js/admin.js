// js/admin.js — panel admin / kepala kebun: setujui permohonan, kelola lokasi (edit, arsip/aktif, hapus aman), filter per bulan & ekspor CSV
let keputusanAktif = null;   // { id, keputusan }
let pengajuanCache = [];
let lahanCache = [];

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const FIELD_LABELS = {
  prodi: 'Program studi', mata_kuliah: 'Mata kuliah',
  sks_total: 'Bobot SKS', sks_teori: 'SKS teori', sks_praktikum: 'SKS praktikum',
  dosen: 'Dosen koordinator / pengampu', dosen_nip: 'NIP dosen', asisten: 'Asisten praktikum',
  jumlah_mhs: 'Jumlah mahasiswa peserta', hari: 'Hari', jam: 'Waktu',
  kaprodi_nama: 'Mengetahui (Kepala Program Studi)',
  judul_penelitian: 'Judul penelitian', nama_peneliti: 'Nama peneliti', status_pemohon: 'Status',
  dosen_pembimbing: 'Dosen pembimbing', nik_nim: 'NIK / NIM', institusi: 'Institusi asal', jabatan: 'Jabatan',
  penanggung_jawab: 'Penanggung jawab', divisi: 'Divisi / Bagian / Prodi / UKM',
  nama_kegiatan: 'Nama kegiatan', jumlah_peserta: 'Jumlah peserta'
};
const BADGE = {
  menunggu: 'bg-amber-100 text-amber-800',
  disetujui: 'bg-emerald-100 text-emerald-800',
  ditolak: 'bg-red-100 text-red-800',
  dibatalkan: 'bg-slate-200 text-slate-700'
};

document.addEventListener('DOMContentLoaded', async () => {
  const ok = await verifyAdminAccess();
  if (!ok) return;
  document.getElementById('loading-note').classList.add('hidden');
  document.getElementById('admin-main').classList.remove('hidden');
  await Promise.all([loadDaftarPengajuan(), loadLahan()]);
  await sinkronkanLahanKadaluarsa(false);
});

// 1. Penjaga halaman. Keamanan sebenarnya ada di RLS database.
async function verifyAdminAccess() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    window.location.replace('index.html');
    return false;
  }
  const { data: profile } = await supabaseClient
    .from('profiles').select('role, nama_lengkap').eq('id', session.user.id).maybeSingle();

  if (!profile || (profile.role !== 'admin' && profile.role !== 'kepala_kebun')) {
    alert('Akses ditolak. Halaman ini khusus Admin atau Kepala Kebun.');
    window.location.replace('index.html');
    return false;
  }

  const nameEl = document.getElementById('user-display-name');
  const statusEl = document.getElementById('user-display-status');
  if (nameEl && profile.nama_lengkap) nameEl.textContent = profile.nama_lengkap;
  if (statusEl) statusEl.textContent = profile.role === 'kepala_kebun' ? 'Kepala Kebun' : 'Admin Kebun';

  return true;
}

async function logoutAdmin() {
  await supabaseClient.auth.signOut();
  window.location.href = 'index.html';
}

/* ---------------------------------------------------------------- */
/* 2. Daftar permohonan & filter bulan                              */
/* ---------------------------------------------------------------- */
function namaLokasi(item) {
  const ids = (item.lahan_ids && item.lahan_ids.length) ? item.lahan_ids : [item.lahan_id];
  const dariMaster = ids.map(id => {
    const l = lahanCache.find(x => String(x.id) === String(id));
    return l ? (l.kebun ? l.kebun + ' - ' : '') + l.nama_lahan : null;
  }).filter(Boolean);

  if (dariMaster.length) return dariMaster;
  if (Array.isArray(item.data_form?.lokasi_nama) && item.data_form.lokasi_nama.length) {
    return item.data_form.lokasi_nama.map(n => `${n} (dihapus)`);
  }
  return [];
}

function ambilKunciBulan(item) {
  const sumber = item.tanggal_mulai || item.created_at || '';
  return String(sumber).slice(0, 7);
}

function labelBulanTahun(ym) {
  if (!ym || !ym.includes('-')) return ym;
  const [tahun, bln] = ym.split('-');
  const namaBln = NAMA_BULAN[parseInt(bln, 10) - 1] || bln;
  return `${namaBln} ${tahun}`;
}

function isiOpsiFilterBulan() {
  const selectBulan = document.getElementById('filter-bulan');
  if (!selectBulan) return;
  const nilaiSebelumnya = selectBulan.value || 'semua';

  const daftarBulan = [...new Set(
    pengajuanCache.map(ambilKunciBulan).filter(ym => /^\d{4}-\d{2}$/.test(ym))
  )].sort((a, b) => b.localeCompare(a));

  selectBulan.innerHTML = `<option value="semua">Semua Bulan</option>` +
    daftarBulan.map(ym => `<option value="${ym}">${labelBulanTahun(ym)}</option>`).join('');

  selectBulan.value = daftarBulan.includes(nilaiSebelumnya) ? nilaiSebelumnya : 'semua';
}

function getFilteredRows() {
  const filterStatus = document.getElementById('filter-status').value;
  const filterBulan = document.getElementById('filter-bulan')?.value || 'semua';

  return pengajuanCache.filter(d => {
    const cocokStatus = filterStatus === 'semua' || d.status === filterStatus;
    const cocokBulan = filterBulan === 'semua' || ambilKunciBulan(d) === filterBulan;
    return cocokStatus && cocokBulan;
  });
}

async function loadDaftarPengajuan() {
  const [pem, prof, lahan] = await Promise.all([
    supabaseClient.from('peminjaman').select('*').order('created_at', { ascending: false }),
    supabaseClient.from('profiles').select('id, nama_lengkap, instansi_atau_prodi, email_pemulihan'),
    supabaseClient.from('lahan_kebun').select('*')
  ]);
  if (pem.error) return showToast('Gagal memuat data: ' + pem.error.message, 'error');

  lahanCache = lahan.data || [];
  const profMap = new Map((prof.data || []).map(p => [String(p.id), p]));
  pengajuanCache = pem.data.map(d => ({ ...d, profile: profMap.get(String(d.user_id)) }));

  isiOpsiFilterBulan();
  perbaruiStatistik();
  renderTabel();
}

function perbaruiStatistik() {
  const filterBulan = document.getElementById('filter-bulan')?.value || 'semua';
  const dataBasis = filterBulan === 'semua'
    ? pengajuanCache
    : pengajuanCache.filter(d => ambilKunciBulan(d) === filterBulan);

  const hitung = (s) => dataBasis.filter(d => d.status === s).length;
  document.getElementById('stat-menunggu').textContent = hitung('menunggu');
  document.getElementById('stat-disetujui').textContent = hitung('disetujui');
  document.getElementById('stat-ditolak').textContent = hitung('ditolak');
  const elBatal = document.getElementById('stat-dibatalkan');
  if (elBatal) elBatal.textContent = hitung('dibatalkan');
}

function renderTabel() {
  perbaruiStatistik();
  const rows = getFilteredRows();
  const tbody = document.getElementById('tabel-pengajuan');

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-8 text-slate-400">Tidak ada permohonan pada filter status dan bulan ini.</td></tr>';
    return;
  }

  tbody.innerHTML = rows.map(item => {
    const id = escapeHtml(item.id);
    const aksi = `
      <div class="flex justify-end gap-2 flex-wrap">
        <button data-aksi="detail" data-id="${id}" class="bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded text-xs font-semibold">Lihat detail</button>
        ${item.status === 'menunggu' ? `
          <button data-aksi="disetujui" data-id="${id}" class="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded text-xs font-semibold">Setujui</button>
          <button data-aksi="ditolak" data-id="${id}" class="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded text-xs font-semibold">Tolak</button>` : ''}
      </div>`;
    return `
      <tr class="hover:bg-slate-50 align-top">
        <td class="py-3 px-4">
          <p class="font-bold text-slate-800">${escapeHtml(item.profile?.nama_lengkap || '-')}</p>
          <span class="inline-block mt-0.5 text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded">${escapeHtml(item.profile?.instansi_atau_prodi || '-')}</span>
        </td>
        <td class="py-3 px-4">
          <p class="font-semibold text-emerald-800">${escapeHtml(item.jenis_form || '-')}</p>
          <p class="text-xs text-slate-500">${escapeHtml(namaLokasi(item).join(', ') || '-')}</p>
        </td>
        <td class="py-3 px-4">
          <p class="font-medium text-slate-800">${escapeHtml(item.judul_kegiatan)}</p>
          <p class="text-xs text-slate-500">${formatTanggal(item.tanggal_mulai)} s/d ${formatTanggal(item.tanggal_selesai)}</p>
          ${item.lampiran_path ? '<p class="text-xs text-emerald-700 mt-1">Ada lampiran surat</p>' : ''}
        </td>
        <td class="py-3 px-4"><span class="px-2.5 py-1 rounded-full text-xs font-semibold ${BADGE[item.status] || BADGE.menunggu}">${escapeHtml(item.status)}</span></td>
        <td class="py-3 px-4 text-right">${aksi}</td>
      </tr>`;
  }).join('');
}

document.getElementById('filter-status').addEventListener('change', renderTabel);
document.getElementById('filter-bulan').addEventListener('change', renderTabel);

document.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-aksi]');
  if (!btn) return;
  if (btn.dataset.aksi === 'detail') return bukaDetail(btn.dataset.id);
  tutupDetail();
  bukaKeputusan(btn.dataset.id, btn.dataset.aksi);
});

/* ---------------------------------------------------------------- */
/* 3. Detail formulir                                               */
/* ---------------------------------------------------------------- */
function tabelBarang(judul, arr) {
  if (!arr || !arr.length) return '';
  return `
    <div>
      <p class="text-xs font-semibold text-slate-500 mb-1">${judul}</p>
      <table class="w-full text-sm border border-slate-200">
        <thead class="bg-slate-50 text-xs text-slate-600">
          <tr><th class="text-left px-2 py-1">Jenis</th><th class="text-left px-2 py-1 w-28">Jumlah</th></tr>
        </thead>
        <tbody>
          ${arr.map(r => `<tr class="border-t border-slate-200"><td class="px-2 py-1">${escapeHtml(r.jenis)}</td><td class="px-2 py-1">${escapeHtml(r.jumlah || '-')}</td></tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

function bukaDetail(id) {
  const item = pengajuanCache.find(p => String(p.id) === String(id));
  if (!item) return;
  const data = item.data_form || {};

  document.getElementById('detail-title').textContent = item.judul_kegiatan;
  document.getElementById('detail-sub').textContent = item.jenis_form || '';

  const baris = (label, nilai) => `
    <div class="grid grid-cols-3 gap-2">
      <dt class="text-slate-500">${escapeHtml(label)}</dt>
      <dd class="col-span-2 text-slate-800">${escapeHtml(nilai)}</dd>
    </div>`;

  const daftar = [
    baris('Pemohon', `${item.profile?.nama_lengkap || '-'} (${item.profile?.instansi_atau_prodi || '-'})`),
    item.profile?.email_pemulihan ? baris('Email aktif', item.profile.email_pemulihan) : '',
    baris('Periode', `${formatTanggal(item.tanggal_mulai)} s/d ${formatTanggal(item.tanggal_selesai)}`),
    baris('Lokasi', namaLokasi(item).join(', ') || '-'),
    ...Object.keys(FIELD_LABELS)
      .filter(k => data[k] !== undefined && data[k] !== '' && !(Array.isArray(data[k]) && !data[k].length))
      .map(k => baris(FIELD_LABELS[k], Array.isArray(data[k]) ? data[k].join(', ') : data[k]))
  ].join('');

  document.getElementById('detail-body').innerHTML = `
    <div class="flex items-center gap-2">
      <span class="px-2.5 py-1 rounded-full text-xs font-semibold ${BADGE[item.status] || BADGE.menunggu}">${escapeHtml(item.status)}</span>
      <span class="text-xs text-slate-400">Dikirim ${formatWaktu(item.created_at)}</span>
    </div>
    <dl class="space-y-1.5">${daftar}</dl>
    ${item.keterangan ? `<div><p class="text-xs font-semibold text-slate-500 mb-1">Deskripsi kegiatan</p><p class="whitespace-pre-line bg-slate-50 rounded-lg p-3">${escapeHtml(item.keterangan)}</p></div>` : ''}
    ${tabelBarang('Alat', data.alat)}
    ${tabelBarang('Bahan', data.bahan)}
    ${item.lampiran_path ? `<button type="button" onclick="bukaLampiran('${escapeHtml(item.id)}')" class="text-sm bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 px-3 py-2 rounded-lg font-medium">Buka lampiran surat: ${escapeHtml(item.lampiran_nama || 'lampiran')}</button>` : ''}
    ${item.catatan_admin ? `<div><p class="text-xs font-semibold text-slate-500 mb-1">Catatan</p><p class="bg-slate-50 rounded-lg p-3">${escapeHtml(item.catatan_admin)}</p></div>` : ''}`;

  const id2 = escapeHtml(item.id);
  document.getElementById('detail-aksi').innerHTML = item.status === 'menunggu' ? `
    <button data-aksi="ditolak" data-id="${id2}" class="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-sm font-semibold">Tolak</button>
    <button data-aksi="disetujui" data-id="${id2}" class="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-semibold">Setujui</button>` : '';

  document.getElementById('detail-modal').classList.remove('hidden');
}

function tutupDetail() {
  document.getElementById('detail-modal').classList.add('hidden');
}

async function bukaLampiran(id) {
  const item = pengajuanCache.find(p => String(p.id) === String(id));
  if (!item || !item.lampiran_path) return;
  const tab = window.open('', '_blank');
  const { data, error } = await supabaseClient.storage.from('lampiran').createSignedUrl(item.lampiran_path, 300);
  if (error || !data) {
    if (tab) tab.close();
    return showToast('Gagal membuka lampiran: ' + (error ? error.message : ''), 'error');
  }
  if (tab) tab.location = data.signedUrl;
  else window.location.href = data.signedUrl;
}

/* ---------------------------------------------------------------- */
/* 4. Keputusan (setujui / tolak)                                   */
/* ---------------------------------------------------------------- */
function bukaKeputusan(id, keputusan) {
  const item = pengajuanCache.find(p => String(p.id) === String(id));
  if (!item) return;
  keputusanAktif = { id, keputusan };

  const setuju = keputusan === 'disetujui';
  document.getElementById('keputusan-title').textContent = setuju ? 'Setujui permohonan' : 'Tolak permohonan';
  document.getElementById('keputusan-sub').textContent = item.judul_kegiatan;
  document.getElementById('keputusan-label').textContent = setuju
    ? 'Catatan untuk pemohon: nomor surat izin, jadwal, atau pemetaan lokasi (opsional)'
    : 'Alasan penolakan / hal yang perlu dilengkapi pemohon';
  const ta = document.getElementById('keputusan-catatan');
  ta.value = '';
  document.getElementById('keputusan-submit').className =
    'px-4 py-2 text-sm text-white font-semibold rounded-lg ' +
    (setuju ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700');
  document.getElementById('keputusan-modal').classList.remove('hidden');
  ta.focus();
}

function tutupKeputusan() {
  keputusanAktif = null;
  document.getElementById('keputusan-modal').classList.add('hidden');
}

async function kirimKeputusan() {
  if (!keputusanAktif) return;
  const catatan = document.getElementById('keputusan-catatan').value.trim();
  if (keputusanAktif.keputusan === 'ditolak' && !catatan) {
    return showToast('Alasan penolakan wajib diisi.', 'error');
  }

  const btn = document.getElementById('keputusan-submit');
  btn.disabled = true;

  const { data, error } = await supabaseClient
    .from('peminjaman')
    .update({ status: keputusanAktif.keputusan, catatan_admin: catatan || null })
    .eq('id', keputusanAktif.id)
    .eq('status', 'menunggu')
    .select();

  btn.disabled = false;
  if (error) return showToast('Gagal memperbarui status: ' + error.message, 'error');
  if (!data || data.length === 0) {
    tutupKeputusan();
    showToast('Permohonan ini sudah diproses atau Anda tidak memiliki akses.', 'error');
    return loadDaftarPengajuan();
  }

  const hasil = keputusanAktif.keputusan;
  tutupKeputusan();
  showToast(`Permohonan ${hasil}. Balasan sudah masuk ke inbox pemohon.`, 'success');
  await Promise.all([loadDaftarPengajuan(), loadLahan()]);
}

/* ---------------------------------------------------------------- */
/* 5. Lokasi kebun: status, edit, arsip/aktif & hapus aman          */
/* ---------------------------------------------------------------- */
async function loadLahan() {
  const { data, error } = await supabaseClient
    .from('lahan_kebun').select('*').order('kebun').order('kode_blok');
  const tbody = document.getElementById('tabel-lahan');
  if (error) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-6 text-red-600">Gagal memuat lokasi.</td></tr>';
    return;
  }
  lahanCache = data;

  const lahanAktif = data.filter(l => l.status_lahan !== 'nonaktif');
  document.getElementById('stat-kosong').textContent =
    lahanAktif.filter(l => l.status_lahan === 'tersedia').length + ' / ' + lahanAktif.length;

  const tampilkanNonaktif = document.getElementById('toggle-lahan-nonaktif')?.checked || false;
  const barisTampil = tampilkanNonaktif ? data : lahanAktif;

  if (!barisTampil.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-6 text-slate-400">Belum ada lokasi aktif. Tambahkan lewat form di atas atau centang "Tampilkan lokasi nonaktif".</td></tr>';
    return;
  }

  tbody.innerHTML = barisTampil.map(l => {
    const isNonaktif = l.status_lahan === 'nonaktif';
    const kosong = l.status_lahan === 'tersedia';
    const id = escapeHtml(l.id);

    const badgeHtml = isNonaktif
      ? '<span class="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-200 text-slate-600">Nonaktif</span>'
      : `<span class="px-2.5 py-1 rounded-full text-xs font-semibold ${kosong ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${kosong ? 'Kosong' : 'Dipinjam'}</span>`;

    const aksiHtml = isNonaktif
      ? `<button data-lahan-id="${id}" data-ke="tersedia" class="text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold px-3 py-1.5 rounded">
           Aktifkan kembali
         </button>`
      : `<div class="inline-flex flex-wrap justify-end gap-1.5">
           <button data-lahan-id="${id}" data-ke="${kosong ? 'dipinjam' : 'tersedia'}" class="text-xs bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded">
             ${kosong ? 'Tandai dipinjam' : 'Tandai kosong'}
           </button>
           <button data-edit-lahan="${id}" class="text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-2.5 py-1.5 rounded">
             Edit
           </button>
           <button data-hapus-lahan="${id}" class="text-xs bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2.5 py-1.5 rounded">
             Hapus
           </button>
         </div>`;

    return `
      <tr class="${isNonaktif ? 'bg-slate-50/70 text-slate-500' : 'hover:bg-slate-50'}">
        <td class="py-3 px-4">${escapeHtml(l.kebun || '-')}</td>
        <td class="py-3 px-4 font-bold">${escapeHtml(l.kode_blok)}</td>
        <td class="py-3 px-4">
          <p>${escapeHtml(l.nama_lahan)}</p>
          ${l.luas_area && l.luas_area !== '-' ? `<p class="text-xs text-slate-400">${escapeHtml(l.luas_area)}</p>` : ''}
        </td>
        <td class="py-3 px-4">${badgeHtml}</td>
        <td class="py-3 px-4 text-right">${aksiHtml}</td>
      </tr>`;
  }).join('');
}

function bukaEditLahan(id) {
  const l = lahanCache.find(x => String(x.id) === String(id));
  if (!l) return;
  document.getElementById('edit-lahan-id').value = l.id;
  document.getElementById('edit-lahan-kebun').value = l.kebun || 'Setu';
  document.getElementById('edit-lahan-kode').value = l.kode_blok || '';
  document.getElementById('edit-lahan-nama').value = l.nama_lahan || '';
  document.getElementById('edit-lahan-luas').value = l.luas_area && l.luas_area !== '-' ? l.luas_area : '';
  document.getElementById('edit-lahan-modal').classList.remove('hidden');
}

function tutupEditLahan() {
  document.getElementById('edit-lahan-modal').classList.add('hidden');
}

document.getElementById('form-edit-lahan')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('edit-lahan-id').value;
  const { error } = await supabaseClient
    .from('lahan_kebun')
    .update({
      kebun: document.getElementById('edit-lahan-kebun').value,
      kode_blok: document.getElementById('edit-lahan-kode').value.trim(),
      nama_lahan: document.getElementById('edit-lahan-nama').value.trim(),
      luas_area: document.getElementById('edit-lahan-luas').value.trim() || '-'
    })
    .eq('id', id);

  if (error) return showToast('Gagal memperbarui lokasi: ' + error.message, 'error');
  tutupEditLahan();
  showToast('Data lokasi berhasil diperbarui.', 'success');
  await Promise.all([loadLahan(), loadDaftarPengajuan()]);
});

async function hapusLahanAman(id) {
  const l = lahanCache.find(x => String(x.id) === String(id));
  if (!l) return;

  const pernahDipakai = pengajuanCache.some(p => {
    const ids = Array.isArray(p.lahan_ids) && p.lahan_ids.length ? p.lahan_ids.map(String) : [String(p.lahan_id)];
    return ids.includes(String(id));
  });

  if (pernahDipakai) {
    const yakinArsip = confirm(
      `Lokasi "${l.nama_lahan}" memiliki riwayat peminjaman.\n\nAgar data lama tidak hilang, lokasi ini akan dinonaktifkan (disembunyikan dari pemohon) alih-alih dihapus permanen. Lanjutkan?`
    );
    if (!yakinArsip) return;

    const { error } = await supabaseClient
      .from('lahan_kebun')
      .update({ status_lahan: 'nonaktif' })
      .eq('id', id);

    if (error) return showToast('Gagal menonaktifkan lokasi: ' + error.message, 'error');
    showToast('Lokasi dinonaktifkan. Riwayat peminjaman lama tetap aman & dapat diaktifkan kembali kapan saja.', 'success');
    return loadLahan();
  }

  if (!confirm(`Hapus lokasi "${l.kode_blok} - ${l.nama_lahan}" secara permanen?`)) return;

  const { error } = await supabaseClient.from('lahan_kebun').delete().eq('id', id);
  if (error) return showToast('Gagal menghapus lokasi: ' + error.message, 'error');

  showToast('Lokasi berhasil dihapus.', 'success');
  await loadLahan();
}

async function sinkronkanLahanKadaluarsa(tampilkanNotif = false) {
  if (!lahanCache.length || !pengajuanCache.length) return;
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const hariIni = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;

  const lahanDipinjam = lahanCache.filter(l => l.status_lahan === 'dipinjam');
  const idUntukDibebaskan = [];

  lahanDipinjam.forEach(lahan => {
    const idStr = String(lahan.id);
    const masihAktif = pengajuanCache.some(p => {
      if (p.status !== 'disetujui') return false;
      const ids = Array.isArray(p.lahan_ids) && p.lahan_ids.length ? p.lahan_ids.map(String) : [String(p.lahan_id)];
      return ids.includes(idStr) && p.tanggal_selesai >= hariIni;
    });
    if (!masihAktif) idUntukDibebaskan.push(lahan.id);
  });

  if (!idUntukDibebaskan.length) {
    if (tampilkanNotif) showToast('Semua lahan dipinjam masih dalam masa peminjaman aktif.', 'success');
    return;
  }

  const { error } = await supabaseClient
    .from('lahan_kebun')
    .update({ status_lahan: 'tersedia' })
    .in('id', idUntukDibebaskan);

  if (!error) {
    if (tampilkanNotif) showToast(`${idUntukDibebaskan.length} lokasi yang masa peminjamannya sudah selesai berhasil dikembalikan ke status Kosong.`, 'success');
    await loadLahan();
  }
}

document.getElementById('tabel-lahan').addEventListener('click', async (e) => {
  const btnStatus = e.target.closest('button[data-lahan-id]');
  if (btnStatus) {
    const { error } = await supabaseClient
      .from('lahan_kebun').update({ status_lahan: btnStatus.dataset.ke }).eq('id', btnStatus.dataset.lahanId);
    if (error) return showToast('Gagal mengubah status lokasi: ' + error.message, 'error');
    if (btnStatus.dataset.ke === 'tersedia') {
      showToast('Status lokasi diperbarui menjadi Kosong / Aktif.', 'success');
    }
    return loadLahan();
  }

  const btnEdit = e.target.closest('button[data-edit-lahan]');
  if (btnEdit) return bukaEditLahan(btnEdit.dataset.editLahan);

  const btnHapus = e.target.closest('button[data-hapus-lahan]');
  if (btnHapus) return hapusLahanAman(btnHapus.dataset.hapusLahan);
});

document.getElementById('form-lahan').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { error } = await supabaseClient.from('lahan_kebun').insert([{
    kebun: document.getElementById('lahan-kebun').value,
    kode_blok: document.getElementById('lahan-kode').value.trim(),
    nama_lahan: document.getElementById('lahan-nama').value.trim(),
    luas_area: document.getElementById('lahan-luas').value.trim() || '-',
    status_lahan: 'tersedia'
  }]);
  if (error) return showToast('Gagal menambah lokasi: ' + error.message, 'error');
  e.target.reset();
  showToast('Lokasi ditambahkan.', 'success');
  await loadLahan();
});

/* ---------------------------------------------------------------- */
/* 6. Ekspor Rekap Laporan ke CSV (Per Status & Per Bulan)          */
/* ---------------------------------------------------------------- */
function formatTglCsv(val) {
  if (!val) return '-';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val).slice(0, 10);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

function eksporRekapCSV() {
  const filterStatus = document.getElementById('filter-status').value;
  const filterBulan = document.getElementById('filter-bulan')?.value || 'semua';
  const rows = getFilteredRows();

  if (!rows.length) {
    return showToast('Tidak ada data pada filter status dan bulan ini untuk diunduh.', 'error');
  }

  const escCsv = (val) => `"${String(val ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
  const header = [
    'No', 'Tanggal Pengajuan', 'Nama Pemohon', 'Status Pemohon',
    'Jenis Formulir', 'Judul Kegiatan', 'Lokasi Kebun',
    'Tanggal Mulai', 'Tanggal Selesai', 'Status Permohonan', 'Catatan Admin'
  ];

  const isi = rows.map((item, idx) => [
    idx + 1,
    formatTglCsv(item.created_at),
    item.profile?.nama_lengkap || '-',
    item.profile?.instansi_atau_prodi || '-',
    item.jenis_form || '-',
    item.judul_kegiatan || '-',
    namaLokasi(item).join(', ') || '-',
    formatTglCsv(item.tanggal_mulai),
    formatTglCsv(item.tanggal_selesai),
    item.status || '-',
    item.catatan_admin || '-'
  ].map(escCsv).join(';'));

  const csvContent = '\uFEFF' + [header.map(escCsv).join(';'), ...isi].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  const labelPeriode = filterBulan === 'semua' ? 'Semua_Bulan' : filterBulan;
  a.href = url;
  a.download = `Rekap_Kebun_CWE_${filterStatus}_${labelPeriode}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  const ketBulan = filterBulan === 'semua' ? 'semua bulan' : labelBulanTahun(filterBulan);
  showToast(`Rekap CSV (${rows.length} data — ${ketBulan}) berhasil diunduh.`, 'success');
}