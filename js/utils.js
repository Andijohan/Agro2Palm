// js/utils.js — fungsi bantu yang dipakai index.html dan admin.html

// Cegah XSS: semua teks dari database/user WAJIB lewat fungsi ini sebelum masuk innerHTML
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatWaktu(iso) {
  return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

function formatTanggal(dateStr) {
  if (!dateStr) return '-';
  return new Date(dateStr + 'T00:00:00').toLocaleDateString('id-ID', { dateStyle: 'medium' });
}

// Tombol mata pada kolom password
function togglePassword(btn) {
  const input = btn.parentElement.querySelector('input');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.querySelector('.eye-open').classList.toggle('hidden', show);
  btn.querySelector('.eye-closed').classList.toggle('hidden', !show);
  btn.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
}

// Notifikasi kecil di pojok kanan bawah (pengganti alert)
function showToast(message, type = 'info') {
  let box = document.getElementById('toast-box');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toast-box';
    box.className = 'fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm';
    document.body.appendChild(box);
  }
  const colors = {
    success: 'bg-emerald-700 text-white',
    error: 'bg-red-600 text-white',
    info: 'bg-slate-800 text-white'
  };
  const el = document.createElement('div');
  el.className = `${colors[type] || colors.info} px-4 py-3 rounded-lg shadow-lg text-sm`;
  el.setAttribute('role', 'status');
  el.textContent = message;
  box.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

// Terjemahan pesan error Supabase yang paling sering muncul
function pesanError(error) {
  const m = (error && error.message) || String(error);
  if (/Invalid login credentials/i.test(m)) return 'Email atau password salah.';
  if (/already registered|already been registered/i.test(m)) return 'Email ini sudah terdaftar. Gunakan email lain atau masuk.';
  if (/Email not confirmed/i.test(m)) return 'Email belum dikonfirmasi. Matikan "Confirm email" di Supabase (lihat README).';
  if (/rate limit/i.test(m)) return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.';
  if (/Password should be at least/i.test(m)) return 'Password minimal 6 karakter.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Tidak dapat terhubung ke server. Periksa koneksi internet.';
  return m;
}
