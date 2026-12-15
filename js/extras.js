// js/extras.js — Jadwal Terpakai Lahan, Pembatalan Pengajuan & Sembunyikan Lahan Nonaktif

/* ============================================================================
   1. JADWAL TERPAKAI PER BLOK KEBUN (ANTI-BENTROK VISUAL)
   ============================================================================ */
function formatTglIndoSingkat(isoDate) {
  if (!isoDate) return '-';
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const [y, m, d] = String(isoDate).split('-');
  return `${parseInt(d, 10)} ${bulan[parseInt(m, 10) - 1] || m} ${y}`;
}

async function muatJadwalTerpakaiLahan() {
  const box = document.getElementById('jadwal-terpakai-list');
  if (!box) return;

  if (typeof supabaseClient === 'undefined') {
    box.innerHTML = `<p class="text-xs text-red-500">Koneksi database belum siap.</p>`;
    return;
  }

  try {
    const hariIni = typeof tglLokal === 'function' ? tglLokal(0) : new Date().toISOString().slice(0, 10);

    const { data: jadwal, error } = await supabaseClient
      .from('peminjaman')
      .select('id, judul_kegiatan, jenis_form, tanggal_mulai, tanggal_selesai, status, lahan_id, lahan_ids')
      .in('status', ['disetujui', 'menunggu'])
      .gte('tanggal_selesai', hariIni)
      .order('tanggal_mulai', { ascending: true })
      .limit(12);

    if (error) {
      box.innerHTML = `<p class="text-xs text-slate-500">Jadwal terpakai hanya dapat dilihat setelah masuk akun.</p>`;
      return;
    }

    if (!jadwal || jadwal.length === 0) {
      box.innerHTML = `<div class="bg-emerald-50/70 border border-emerald-200 rounded-lg px-4 py-3 text-xs text-emerald-800">
        Semua blok kebun belum memiliki jadwal terbooking untuk waktu mendatang.
      </div>`;
      return;
    }

    const daftarLahan = typeof lahanList !== 'undefined' && Array.isArray(lahanList) ? lahanList : [];
    const petaLahan = new Map(
      daftarLahan.map((l) => {
        const infoLokasi = l.kebun ? ` (${l.kebun})` : (l.lokasi ? ` (${l.lokasi})` : '');
        return [String(l.id), `${l.nama_lahan || l.kode_blok || 'Blok'}${infoLokasi}`];
      })
    );

    box.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        ${jadwal.map((item) => {
          const ids = Array.isArray(item.lahan_ids) && item.lahan_ids.length
            ? item.lahan_ids.map(String)
            : [String(item.lahan_id)];
          const namaLokasi = ids.map((id) => petaLahan.get(id) || 'Blok Kebun').join(', ');
          const isDisetujui = item.status === 'disetujui';
          const badgeCls = isDisetujui
            ? 'bg-amber-100 text-amber-800 border-amber-200'
            : 'bg-slate-100 text-slate-700 border-slate-200';
          const badgeTxt = isDisetujui ? 'Terjadwal' : 'Menunggu Verifikasi';

          return `
            <div class="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm flex flex-col justify-between gap-2">
              <div>
                <div class="flex items-center justify-between gap-2 mb-1.5">
                  <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badgeCls}">${badgeTxt}</span>
                  <span class="text-[11px] text-slate-400">${escapeHtml(item.jenis_form || '')}</span>
                </div>
                <p class="text-xs font-bold text-slate-800 line-clamp-1">${escapeHtml(namaLokasi)}</p>
                <p class="text-[11px] text-slate-500 line-clamp-1 mt-0.5">${escapeHtml(item.judul_kegiatan || 'Kegiatan Kebun')}</p>
              </div>
              <div class="pt-2 border-t border-slate-100 flex items-center gap-1.5 text-xs font-medium text-emerald-800">
                <svg xmlns="http://www.w3.org/2000/svg" class="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span>${formatTglIndoSingkat(item.tanggal_mulai)} – ${formatTglIndoSingkat(item.tanggal_selesai)}</span>
              </div>
            </div>`;
        }).join('')}
      </div>`;
  } catch (err) {
    box.innerHTML = `<p class="text-xs text-red-500">Gagal memuat jadwal: ${escapeHtml(err.message || 'Terjadi kesalahan')}</p>`;
  }
}

/* ============================================================================
   2. PEMBATALAN PENGAJUAN OLEH PEMOHON (UBAH STATUS KE 'dibatalkan')
   ============================================================================ */
async function batalkanPengajuanSaya(peminjamanId, lampiranPath = '', btnEl = null) {
  if (typeof currentUser === 'undefined' || !currentUser) return;
  const yakin = confirm('Batalkan pengajuan ini? Status akan berubah menjadi "Dibatalkan" di riwayat Anda.');
  if (!yakin) return;

  if (btnEl) {
    btnEl.disabled = true;
    btnEl.textContent = 'Membatalkan...';
  }

  try {
    const { data: updatedRows, error } = await supabaseClient
      .from('peminjaman')
      .update({
        status: 'dibatalkan',
        catatan_admin: 'Dibatalkan oleh pemohon sebelum diverifikasi.',
        lampiran_path: null
      })
      .eq('id', peminjamanId)
      .eq('user_id', currentUser.id)
      .eq('status', 'menunggu')
      .select('id');

    if (error) throw error;

    if (!updatedRows || updatedRows.length === 0) {
      throw new Error('Izin update (RLS Policy UPDATE) atau nilai status "dibatalkan" belum aktif di Supabase.');
    }

    if (lampiranPath) {
      await supabaseClient.storage.from('lampiran').remove([lampiranPath]);
    }

    showToast('Pengajuan dibatalkan dan tercatat di riwayat.', 'success');
    if (typeof loadRiwayat === 'function') await loadRiwayat();
    await muatJadwalTerpakaiLahan();
  } catch (err) {
    showToast('Gagal membatalkan: ' + (err.message || pesanError(err)), 'error');
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = 'Batalkan Pengajuan';
    }
  }
}

function pasangTombolBatalDiRiwayat() {
  const list = document.getElementById('riwayat-list');
  if (!list || typeof currentUser === 'undefined' || !currentUser) return;

  const kartuList = [...list.children];
  kartuList.forEach(async (kartu) => {
    if (kartu.dataset.batalChecked) return;
    kartu.dataset.batalChecked = '1';

    const teks = kartu.textContent.toLowerCase();
    if (!teks.includes('menunggu')) return;

    const { data: rows } = await supabaseClient
      .from('peminjaman')
      .select('id, judul_kegiatan, lampiran_path')
      .eq('user_id', currentUser.id)
      .eq('status', 'menunggu');

    if (!rows || !rows.length) return;
    const cocok = rows.find((r) => r.judul_kegiatan && kartu.textContent.includes(r.judul_kegiatan));
    if (!cocok || kartu.querySelector('.btn-batalkan-pengajuan')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-batalkan-pengajuan mt-2 text-xs text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 font-medium px-3 py-1.5 rounded-lg transition';
    btn.textContent = 'Batalkan Pengajuan';
    btn.onclick = () => batalkanPengajuanSaya(cocok.id, cocok.lampiran_path || '', btn);
    kartu.appendChild(btn);
  });
}

/* ============================================================================
   3. SEMBUNYIKAN KARTU LAHAN NONAKTIF DI HALAMAN DEPAN (INDEX.HTML)
   ============================================================================ */
function sembunyikanKartuLahanNonaktif() {
  const container = document.getElementById('list-lahan');
  if (!container) return;

  // Hapus kartu yang berstatus 'nonaktif' di DOM
  [...container.children].forEach((kartu) => {
    if (kartu.id === 'lahan-empty-msg') return;
    if (kartu.textContent.toLowerCase().includes('nonaktif')) {
      kartu.remove();
    }
  });

  // Pastikan juga ID lahan nonaktif ikut dihapus jika lahanList tersedia
  if (typeof lahanList !== 'undefined' && Array.isArray(lahanList)) {
    const namaNonaktif = new Set(
      lahanList
        .filter((l) => l.status_lahan === 'nonaktif')
        .map((l) => (l.nama_lahan || '').toLowerCase().trim())
        .filter(Boolean)
    );

    if (namaNonaktif.size > 0) {
      [...container.children].forEach((kartu) => {
        if (kartu.id === 'lahan-empty-msg') return;
        const teks = kartu.textContent.toLowerCase();
        for (const nama of namaNonaktif) {
          if (teks.includes(nama)) {
            kartu.remove();
            break;
          }
        }
      });
    }
  }
}

/* ============================================================================
   4. INISIALISASI OTOMATIS
   ============================================================================ */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      sembunyikanKartuLahanNonaktif();
      muatJadwalTerpakaiLahan();
    }, 600);
  });
} else {
  setTimeout(() => {
    sembunyikanKartuLahanNonaktif();
    muatJadwalTerpakaiLahan();
  }, 600);
}

const riwayatEl = document.getElementById('riwayat-list');
if (riwayatEl) {
  const observer = new MutationObserver(() => pasangTombolBatalDiRiwayat());
  observer.observe(riwayatEl, { childList: true });
}

const listLahanEl = document.getElementById('list-lahan');
if (listLahanEl) {
  const lahanObserver = new MutationObserver(() => sembunyikanKartuLahanNonaktif());
  lahanObserver.observe(listLahanEl, { childList: true });
}