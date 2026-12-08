// js/pdf.js — unduh formulir PDF setelah permohonan disetujui (jsPDF + AutoTable)

const OPSI_LOKASI = {
  Setu: ['Pembibitan', 'Hortikultura', 'TM Depan', 'TM Belakang'],
  Subang: ['TM Bawah', 'TM Atas', 'Lapangan Atas', 'Latsar']
};
const PDF_JUDUL = {
  A: ['FORMULIR PENGAJUAN PENGGUNAAN KEBUN PERCOBAAN', 'UNTUK KEGIATAN PRAKTIKUM'],
  B: ['FORMULIR PENGAJUAN PENGGUNAAN KEBUN PERCOBAAN', 'UNTUK KEGIATAN PENELITIAN'],
  C: ['FORMULIR PENGAJUAN PENGGUNAAN KEBUN PERCOBAAN', 'UNTUK KEGIATAN SELAIN PENELITIAN DAN PRAKTIKUM']
};

function pdfTanggal(v) {
  if (!v) return '-';
  const s = String(v);
  const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s);
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function buatPdfFormulir(item, profil, daftarLahan) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const kode = item.kode_form || 'A';
  const d = item.data_form || {};
  const X = 15, W = 180, LBL = 20, COL = 88, VAL = 91, VW = 104;
  let y = 12;
  let n = 0;
  const no = () => (++n) + '. ';

  const font = (style = 'normal', size = 10) => { doc.setFont('helvetica', style); doc.setFontSize(size); };
  const cek = (h) => { if (y + h > 280) { doc.addPage(); y = 15; } };

  // ---- Kop surat (sama seperti dokumen SOP) ----
  function kop() {
    doc.setLineWidth(0.3);
    doc.rect(X, y, W, 40);
    doc.line(X + 95, y, X + 95, y + 24);
    doc.line(X + 130, y, X + 130, y + 24);
    [6, 12, 18].forEach(o => doc.line(X + 95, y + o, X + W, y + o));
    doc.line(X, y + 24, X + W, y + 24);
    doc.line(X, y + 31, X + W, y + 31);
    // Logo kampus (js/logo.js). Bila file logo tidak ada, kop tetap dibuat tanpa logo.
    const adaLogo = typeof LOGO_KAMPUS !== 'undefined';
    if (adaLogo) {
      try { doc.addImage(LOGO_KAMPUS, 'PNG', X + 3, y + 2.2, 26, 19.7); }
      catch (e) { console.warn('Logo gagal dipasang:', e); }
    }
    const cx = adaLogo ? X + 63 : X + 47.5;
    font('bold', 11);
    doc.text('POLITEKNIK KELAPA SAWIT', cx, y + 8, { align: 'center' });
    doc.text('CITRA WIDYA EDUKASI', cx, y + 13, { align: 'center' });
    font('bold', 7.5);
    doc.text('JL. GAPURA NO.8, RAWA BANTENG,', cx, y + 18.5, { align: 'center' });
    doc.text('CIBUNTU CIBITUNG BEKASI 17520', cx, y + 22, { align: 'center' });
    font('bold', 9);
    [['No. Dokumen', 'CWE/PM-AKA-KP/01'], ['No. Revisi', '00'], ['Tgl. Berlaku', '01-07-2025'], ['Tgl. Revisi', '-']]
      .forEach(([a, b], i) => {
        doc.text(a, X + 97, y + 4.2 + i * 6);
        doc.text(b, X + 132, y + 4.2 + i * 6);
      });
    doc.text('JENIS DOKUMEN : STANDAR OPERASIONAL PROSEDUR (SOP)', X + W / 2, y + 28.5, { align: 'center' });
    doc.text('MEKANISME PENGGUNAAN KEBUN PERCOBAAN', X + W / 2, y + 36.5, { align: 'center' });
    y += 48;
  }

  function judul() {
    font('bold', 9);
    doc.rect(X + W - 28, y, 28, 8);
    doc.text('FORMULIR ' + kode, X + W - 14, y + 5.3, { align: 'center' });
    y += 15;
    font('bold', 11);
    PDF_JUDUL[kode].forEach(t => { doc.text(t, X + W / 2, y, { align: 'center' }); y += 5.5; });
    y += 6;
  }

  // ---- Baris "label : isi" ----
  function baris(nomor, label, nilai, indent = 0) {
    const teks = doc.splitTextToSize(String(nilai || '-'), VW);
    cek(teks.length * 5 + 2);
    font('normal', 10);
    doc.text(nomor + label, LBL + indent, y);
    doc.text(':', COL, y);
    doc.text(teks, VAL, y);
    y += teks.length * 5 + 1.5;
  }

  // ---- Kotak centang (digambar, karena font PDF bawaan tidak punya simbol kotak) ----
  function kotak(x, yy, on) {
    doc.rect(x, yy - 3, 3.2, 3.2);
    if (on) {
      doc.line(x + 0.5, yy - 2.5, x + 2.7, yy - 0.3);
      doc.line(x + 2.7, yy - 2.5, x + 0.5, yy - 0.3);
    }
  }
  function barisKotak(nomor, label, opsi, pilih) {
    cek(8);
    font('normal', 10);
    doc.text(nomor + label, LBL + 5, y);
    doc.text(':', COL, y);
    let x = VAL;
    opsi.forEach(o => {
      const w = doc.getTextWidth(o);
      if (x + 6 + w > X + W) { x = VAL; y += 6; cek(6); }
      kotak(x, y, pilih.has(o));
      doc.text(o, x + 4.7, y);
      x += 4.7 + w + 4;
    });
    y += 7;
  }
  function blokLokasi(nomor) {
    const ids = (item.lahan_ids && item.lahan_ids.length) ? item.lahan_ids : [item.lahan_id];
    const dipilih = ids.map(id => daftarLahan.find(l => String(l.id) === String(id))).filter(Boolean);
    const set = (kebun) => new Set(dipilih.filter(l => l.kebun === kebun).map(l => l.nama_lahan));
    cek(8);
    font('normal', 10);
    doc.text(nomor + 'Lokasi Penggunaan Kebun Percobaan', LBL, y);
    doc.text(':', COL, y);
    y += 7;
    barisKotak('a. ', 'Kebun Setu', OPSI_LOKASI.Setu, set('Setu'));
    barisKotak('b. ', 'Kebun Subang', OPSI_LOKASI.Subang, set('Subang'));
    const lain = dipilih.filter(l => !(OPSI_LOKASI[l.kebun] || []).includes(l.nama_lahan));
    if (lain.length) {
      baris('c. ', 'Lokasi lain', lain.map(l => (l.kebun ? l.kebun + ' - ' : '') + l.nama_lahan).join(', '), 5);
    }
  }

  function deskripsi(label, teks) {
    cek(12);
    font('normal', 10);
    doc.text(label, LBL, y);
    y += 6;
    doc.splitTextToSize(String(teks || '-'), W - 10).forEach(baris => {
      cek(6);
      font('normal', 10);
      doc.text(baris, LBL, y);
      y += 5;
    });
    y += 4;
  }

  function alatBahan(label) {
    const alat = d.alat || [];
    const bahan = d.bahan || [];
    const jml = Math.max(alat.length, bahan.length, 1);
    const body = Array.from({ length: jml }, (_, i) => [
      alat[i] ? `${i + 1}. ${alat[i].jenis}` : (i === 0 ? '1.' : ''),
      alat[i] ? (alat[i].jumlah || '') : '',
      bahan[i] ? `${i + 1}. ${bahan[i].jenis}` : (i === 0 ? '1.' : ''),
      bahan[i] ? (bahan[i].jumlah || '') : ''
    ]);
    cek(35);
    font('normal', 10);
    doc.text(label, LBL, y);
    doc.autoTable({
      startY: y + 3,
      margin: { left: X, right: 15 },
      theme: 'grid',
      head: [[{ content: 'ALAT', colSpan: 2 }, { content: 'BAHAN', colSpan: 2 }], ['JENIS', 'JUMLAH', 'JENIS', 'JUMLAH']],
      body,
      styles: { fontSize: 9, cellPadding: 1.5, lineColor: [0, 0, 0], lineWidth: 0.2, textColor: 0 },
      headStyles: { fillColor: [255, 255, 255], textColor: 0, halign: 'center', fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 60 }, 1: { cellWidth: 25 }, 2: { cellWidth: 70 }, 3: { cellWidth: 25 } }
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  // ---- Tanda tangan sesuai formulir ----
  function tandaTangan() {
    cek(62);
    font('normal', 10);
    const kiri = kode === 'A'
      ? { judul: ['Mengetahui,', 'Kepala Program Studi,'], nama: d.kaprodi_nama, ket: 'NIK.' } : null;
    const kanan = {
      A: { judul: ['Dibuat oleh,', 'Dosen Koordinator / Pengampu MK,'], nama: d.dosen || (profil && profil.nama_lengkap), ket: 'NIP. ' + (d.dosen_nip || '') },
      B: { judul: ['Dibuat oleh,', 'Peneliti,'], nama: d.nama_peneliti || (profil && profil.nama_lengkap), ket: (d.status_pemohon === 'Mahasiswa' ? 'NIM. ' : 'NIK. ') + (d.nik_nim || '') },
      C: { judul: ['Dibuat oleh,', 'Penanggung Jawab Kegiatan,'], nama: d.penanggung_jawab || (profil && profil.nama_lengkap), ket: '' }
    }[kode];

    doc.text('Bekasi, ' + pdfTanggal(item.created_at), X + 100, y);
    const blok = (x, cfg) => {
      cfg.judul.forEach((t, i) => doc.text(t, x, y + 7 + i * 6));
      const yn = y + 7 + cfg.judul.length * 6 + 22;
      doc.text('( ' + (cfg.nama || '...................................') + ' )', x, yn);
      if (cfg.ket) doc.text(cfg.ket, x, yn + 5);
    };
    if (kiri) blok(X + 5, kiri);
    blok(X + 100, kanan);
    y += 62;
  }

  // ---- Kotak persetujuan (muncul karena permohonan sudah disetujui) ----
  function kotakPersetujuan() {
    cek(48);
    const tinggi = 40;
    doc.setDrawColor(4, 120, 87);
    doc.setLineWidth(0.5);
    doc.rect(X, y, W, tinggi);
    font('bold', 10);
    doc.setTextColor(4, 120, 87);
    doc.text('DISETUJUI - KEPALA KEBUN PERCOBAAN', X + 4, y + 7);
    doc.setTextColor(0);
    font('normal', 9.5);
    doc.text('Tanggal persetujuan : ' + pdfTanggal(item.disetujui_pada || new Date().toISOString()), X + 4, y + 14);
    doc.text(doc.splitTextToSize('Catatan / no. surat izin : ' + (item.catatan_admin || '-'), 105).slice(0, 4), X + 4, y + 20);

    // Tanda tangan & nama Kepala Kebun Percobaan
    const ttdCenterX = X + 145;
    doc.text('Kepala Kebun Percobaan,', ttdCenterX, y + 12, { align: 'center' });
    if (typeof TTD_KEPALA_KEBUN !== 'undefined' && TTD_KEPALA_KEBUN) {
      try {
        doc.addImage(TTD_KEPALA_KEBUN, 'PNG', ttdCenterX - 21, y + 13.5, 42, 13.5);
      } catch (e) {
        console.warn('TTD gagal dipasang:', e);
      }
    }
    font('bold', 9);
    doc.text('Ebenezer Muaratama Sibarani, S.P., M.Si.', ttdCenterX, y + 32, { align: 'center' });

    doc.setDrawColor(0);
    doc.setLineWidth(0.3);
    y += tinggi + 6;
    font('normal', 8);
    doc.text('Dicetak dari Sistem Peminjaman Kebun Percobaan Agro2Palm CWE pada ' + pdfTanggal(new Date().toISOString()), X, y);
  }

  /* ----- Susun halaman ----- */
  kop();
  judul();
  const periode = `${pdfTanggal(item.tanggal_mulai)} s/d ${pdfTanggal(item.tanggal_selesai)}`;

  if (kode === 'A') {
    baris(no(), 'Nama Program Studi', d.prodi);
    baris(no(), 'Nama Mata Kuliah', d.mata_kuliah);
    baris(no(), 'Bobot SKS Mata Kuliah', d.sks_total ? `${d.sks_total} SKS, Terdiri dari :` : '-');
    baris('a. ', 'Teori', d.sks_teori ? d.sks_teori + ' SKS' : '-', 5);
    baris('b. ', 'Praktikum', d.sks_praktikum ? d.sks_praktikum + ' SKS' : '-', 5);
    baris(no(), 'Nama Dosen Koordinator/ Pengampu', d.dosen);
    baris(no(), 'Nama Asisten Praktikum', d.asisten);
    baris(no(), 'Jumlah Mahasiswa Peserta Praktikum', d.jumlah_mhs ? d.jumlah_mhs + ' Orang' : '-');
    baris(no(), 'Periode Pelaksanaan Praktikum', periode);
    baris(no(), 'Jadwal Praktikum yang Direncanakan', ' ');
    baris('a. ', 'Hari', (d.hari || []).join(' / '), 5);
    baris('b. ', 'Pukul', d.jam, 5);
    blokLokasi(no());
    deskripsi(no() + 'Deskripsi Kegiatan Praktik yang dilakukan :', item.keterangan);
    alatBahan(no() + 'Alat dan bahan yang digunakan');
  } else if (kode === 'B') {
    baris(no(), 'Nama Program Studi', d.prodi);
    baris(no(), 'Judul Penelitian', d.judul_penelitian || item.judul_kegiatan);
    baris(no(), 'Nama Peneliti', d.nama_peneliti);
    baris(no(), 'Status', d.status_pemohon);
    if (d.institusi) baris(no(), 'Institusi Asal', d.institusi);
    if (d.jabatan) baris(no(), 'Jabatan', d.jabatan);
    baris(no(), 'Nama Dosen Pembimbing', d.dosen_pembimbing);
    baris(no(), 'Periode Pelaksanaan Penelitian', periode);
    blokLokasi(no());
    deskripsi(no() + 'Deskripsi Kegiatan Penelitian yang dilakukan :', item.keterangan);
    alatBahan(no() + 'Alat dan bahan yang digunakan');
  } else {
    baris(no(), 'Nama Penanggung Jawab', d.penanggung_jawab);
    baris(no(), 'Jabatan', d.jabatan);
    baris(no(), 'Divisi / Bagian / Prodi / UKM', d.divisi);
    baris(no(), 'Nama Kegiatan', d.nama_kegiatan || item.judul_kegiatan);
    baris(no(), 'Jumlah Peserta Kegiatan', d.jumlah_peserta ? d.jumlah_peserta + ' Orang' : '-');
    baris(no(), 'Periode Pelaksanaan Kegiatan', periode);
    baris(no(), 'Waktu Kegiatan yang Direncanakan', d.jam);
    blokLokasi(no());
    deskripsi(no() + 'Deskripsi Kegiatan yang dilakukan :', item.keterangan);
  }

  tandaTangan();
  kotakPersetujuan();
  return doc;
}

async function unduhFormulirPdf(id) {
  if (!window.jspdf) {
    return showToast('Library PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.', 'error');
  }
  const { data: item, error } = await supabaseClient.from('peminjaman').select('*').eq('id', id).maybeSingle();
  if (error || !item) return showToast('Data permohonan tidak ditemukan.', 'error');
  if (item.status !== 'disetujui') {
    return showToast('Formulir hanya bisa diunduh setelah permohonan disetujui.', 'error');
  }
  try {
    const doc = buatPdfFormulir(item, currentProfile, lahanList);
    const nama = (item.judul_kegiatan || 'permohonan').replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 40);
    doc.save(`Formulir_${item.kode_form || 'A'}_${nama}.pdf`);
  } catch (e) {
    console.error(e);
    showToast('Gagal membuat PDF: ' + e.message, 'error');
  }
}

// Tombol "Unduh formulir (PDF)" di Pengajuan Saya dan di Kotak Masuk
document.addEventListener('click', (e) => {
  const tombol = e.target.closest('[data-pdf]');
  if (!tombol) return;
  e.preventDefault();
  e.stopPropagation();
  unduhFormulirPdf(tombol.dataset.pdf);
}, true); 