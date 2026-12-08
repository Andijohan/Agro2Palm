// js/auth.js — halaman user (login, daftar, lupa password, pengajuan, inbox)
let currentUser = null;
let authMode = 'login';
let lahanList = [];
let currentProfile = null;
let inboxChannel = null;

const isRecoveryFlow =
  window.location.hash.includes('type=recovery') ||
  new URLSearchParams(window.location.search).get('type') === 'recovery';

// Didaftarkan paling awal agar event PASSWORD_RECOVERY tidak terlewat.
supabaseClient.auth.onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') {
    const modal = document.getElementById('reset-password-modal');
    if (modal) modal.classList.remove('hidden');
  }
});

document.addEventListener('DOMContentLoaded', async () => {
  // Tampilkan pesan jelas jika link reset di email kedaluwarsa
  if (window.location.hash.includes('error_code=otp_expired')) {
    showToast('Link reset password sudah kedaluwarsa atau sudah dipakai. Silakan minta link baru.', 'error');
    history.replaceState(null, '', window.location.pathname);
  }

  // Jika URL membawa parameter recovery yang valid, langsung buka modal atur password baru
  if (isRecoveryFlow && !window.location.hash.includes('error=')) {
    const modal = document.getElementById('reset-password-modal');
    if (modal) modal.classList.remove('hidden');
  }

  document.addEventListener('click', (e) => {
    const panel = document.getElementById('inbox-panel');
    if (!panel.classList.contains('hidden') && !e.target.closest('#inbox-panel') && !e.target.closest('#inbox-btn')) {
      panel.classList.add('hidden');
    }
  });

  await loadLahanKebun();
  await checkSession();
});

/* ---------------------------------------------------------------- */
/* 1. Sesi login                                                    */
/* ---------------------------------------------------------------- */
async function checkSession() {
  const { data: { session } } = await supabaseClient.auth.getSession();

  if (!session) {
    currentUser = null;
    document.getElementById('nav-guest').classList.remove('hidden');
    document.getElementById('nav-user').classList.add('hidden');
    document.getElementById('nav-user').classList.remove('flex');
    document.getElementById('user-workspace').classList.add('hidden');
    document.getElementById('guest-hint').classList.remove('hidden');
    return;
  }

  currentUser = session.user;
  document.getElementById('nav-guest').classList.add('hidden');
  document.getElementById('nav-user').classList.remove('hidden');
  document.getElementById('nav-user').classList.add('flex');
  document.getElementById('user-workspace').classList.remove('hidden');
  document.getElementById('guest-hint').classList.add('hidden');

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('nama_lengkap, instansi_atau_prodi, role')
    .eq('id', currentUser.id)
    .maybeSingle();

  currentProfile = profile;

  const isAdmin = profile && (profile.role === 'admin' || profile.role === 'kepala_kebun');
  if (isAdmin && !isRecoveryFlow && !new URLSearchParams(window.location.search).has('user')) {
    window.location.replace('admin.html');
    return;
  }

  document.getElementById('user-display-name').textContent =
    (profile && profile.nama_lengkap) || currentUser.email;
  document.getElementById('user-display-status').textContent =
    (profile && profile.instansi_atau_prodi) || 'Pemohon';
  if (profile && (profile.role === 'admin' || profile.role === 'kepala_kebun')) {
    document.getElementById('link-admin-panel').classList.remove('hidden');
  }

  switchTab('form');
  if (typeof initFormulir === 'function') initFormulir();
  await loadInbox();
  subscribeInbox();
}

async function logoutUser() {
  if (inboxChannel) supabaseClient.removeChannel(inboxChannel);
  await supabaseClient.auth.signOut();
  window.location.reload();
}

/* ---------------------------------------------------------------- */
/* 2. Modal Masuk / Daftar / Lupa password                          */
/* ---------------------------------------------------------------- */
function setHidden(id, hidden) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('hidden', hidden);
}

function openAuthModal(mode) {
  authMode = mode;
  document.getElementById('auth-form').reset();
  document.getElementById('auth-modal').classList.remove('hidden');

  const isRegister = mode === 'register';
  const isForgot = mode === 'forgot';
  const isLogin = mode === 'login';

  setHidden('nama-field-group', !isRegister);
  setHidden('status-field-group', !isRegister);
  setHidden('password-field-group', isForgot);
  setHidden('forgot-password-link', !isLogin);
  setHidden('auth-email-hint', !isRegister);

  document.getElementById('auth-nama').required = isRegister;
  document.getElementById('auth-password').required = !isForgot;
  document.getElementById('auth-password').autocomplete = isRegister ? 'new-password' : 'current-password';

  const emailLabel = document.getElementById('auth-email-label');
  const title = document.getElementById('modal-title');
  const btn = document.getElementById('auth-submit-btn');
  const switchText = document.getElementById('auth-switch-text');
  const switchBtn = document.getElementById('auth-switch-btn');

  if (isRegister) {
    title.textContent = 'Daftar Akun Baru';
    btn.textContent = 'Daftar Sekarang';
    emailLabel.textContent = 'Email Aktif';
    switchText.textContent = 'Sudah punya akun?';
    switchBtn.textContent = 'Masuk di sini';
    switchBtn.onclick = () => openAuthModal('login');
  } else if (isForgot) {
    title.textContent = 'Reset Password';
    btn.textContent = 'Kirim Link Reset';
    emailLabel.textContent = 'Email Terdaftar';
    switchText.textContent = 'Ingat password Anda?';
    switchBtn.textContent = 'Kembali masuk';
    switchBtn.onclick = () => openAuthModal('login');
  } else {
    title.textContent = 'Masuk ke Sistem';
    btn.textContent = 'Masuk';
    emailLabel.textContent = 'Email';
    switchText.textContent = 'Belum punya akun?';
    switchBtn.textContent = 'Daftar sekarang';
    switchBtn.onclick = () => openAuthModal('register');
  }
}

function closeAuthModal() {
  document.getElementById('auth-modal').classList.add('hidden');
}

document.getElementById('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('auth-submit-btn');
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Memproses...';

  try {
    const email = document.getElementById('auth-email').value.trim().toLowerCase();
    const password = document.getElementById('auth-password').value;

    if (authMode === 'register') await doRegister(email, password);
    else if (authMode === 'forgot') await doForgot(email);
    else await doLogin(email, password);
  } catch (err) {
    showToast(pesanError(err), 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = label;
  }
});

async function doLogin(email, password) {
  const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
  if (error) throw error;
  closeAuthModal();
  await checkSession();
}

async function doRegister(email, password) {
  const nama = document.getElementById('auth-nama').value.trim();
  const status = document.getElementById('auth-status').value;
  if (!nama) throw new Error('Nama lengkap wajib diisi.');

  const { data, error } = await supabaseClient.auth.signUp({
    email,
    password,
    options: { data: { nama_lengkap: nama, status, email_pemulihan: email } }
  });
  if (error) throw error;

  if (data.user && data.user.identities && data.user.identities.length === 0) {
    throw new Error('Email ini sudah terdaftar. Gunakan email lain atau masuk.');
  }

  if (!data.session) {
    const { error: loginErr } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (loginErr) throw loginErr;
  }

  closeAuthModal();
  showToast('Akun berhasil dibuat. Selamat datang, ' + nama + '!', 'success');
  await checkSession();
}

async function doForgot(email) {
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + window.location.pathname
  });
  if (error) throw error;

  closeAuthModal();
  showToast('Link reset password telah dikirim ke email Anda. Cek kotak masuk atau folder spam.', 'success');
}

// --- TARUH FUNGSI BARUNYA DI SINI ---
function closeResetPasswordModal() {
  document.getElementById('reset-password-modal').classList.add('hidden');
  document.getElementById('new-password-form').reset();
  history.replaceState(null, '', window.location.pathname);
}

document.getElementById('new-password-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const newPassword = document.getElementById('new-password-input').value;
  const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
  if (error) return showToast(pesanError(error), 'error');

  showToast('Password berhasil diperbarui.', 'success');
  closeResetPasswordModal();
  await checkSession();
});

/* ---------------------------------------------------------------- */
/* 3. Lahan                                                         */
/* ---------------------------------------------------------------- */
async function loadLahanKebun() {
  const { data, error } = await supabaseClient.from('lahan_kebun').select('*').order('kebun').order('kode_blok');
  if (error) {
    console.error(error);
    document.getElementById('list-lahan').innerHTML =
      '<p class="text-sm text-red-600 col-span-full">Gagal memuat data lahan.</p>';
    return;
  }
  lahanList = data || [];

  const listEl = document.getElementById('list-lahan');

  if (lahanList.length === 0) {
    listEl.innerHTML = '<p class="text-sm text-slate-400 col-span-full">Belum ada data lahan.</p>';
  } else {
    listEl.innerHTML = lahanList.map(item => {
      const tersedia = item.status_lahan === 'tersedia';
      const badge = tersedia ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800';
      return `
        <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div class="flex justify-between items-start mb-2">
            <span class="text-xs font-bold px-2.5 py-1 rounded bg-slate-100 text-slate-700">${escapeHtml(item.kode_blok)}</span>
            <span class="text-xs font-semibold px-2.5 py-1 rounded-full ${badge}">${escapeHtml(item.status_lahan)}</span>
          </div>
          <h4 class="font-bold text-slate-800 text-sm">${escapeHtml(item.nama_lahan)}</h4>
          <p class="text-xs text-slate-500 mt-1">${[item.kebun ? 'Kebun ' + item.kebun : null, item.luas_area && item.luas_area !== '-' ? 'Luas ' + item.luas_area : null].filter(Boolean).map(escapeHtml).join(' · ') || '&nbsp;'}</p>
        </div>`;
    }).join('');
  }

  if (typeof refreshLokasi === 'function') refreshLokasi();
}

/* ---------------------------------------------------------------- */
/* 5. Tab & riwayat pengajuan                                       */
/* ---------------------------------------------------------------- */
function switchTab(tabName) {
  ['form', 'riwayat'].forEach(t => {
    const active = t === tabName;
    document.getElementById('tab-' + t).classList.toggle('hidden', !active);
    const b = document.getElementById('tabbtn-' + t);
    b.className = 'px-4 py-2 rounded-lg text-sm font-medium ' +
      (active ? 'bg-emerald-700 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100');
  });
  if (tabName === 'riwayat') loadRiwayat();
}

const STATUS_STYLE = {
  menunggu: ['bg-amber-100 text-amber-800', 'Menunggu'],
  disetujui: ['bg-emerald-100 text-emerald-800', 'Disetujui'],
  ditolak: ['bg-red-100 text-red-800', 'Ditolak']
};

async function loadRiwayat() {
  if (!currentUser) return;
  const el = document.getElementById('riwayat-list');
  const { data, error } = await supabaseClient
    .from('peminjaman')
    .select('*')
    .eq('user_id', currentUser.id)
    .order('created_at', { ascending: false });

  if (error) {
    el.innerHTML = '<p class="text-sm text-red-600">Gagal memuat riwayat.</p>';
    return;
  }
  if (!data.length) {
    el.innerHTML = '<p class="text-sm text-slate-400 text-center py-6">Belum ada pengajuan. Buka tab "Ajukan Peminjaman" untuk memulai.</p>';
    return;
  }

  el.innerHTML = data.map(item => {
    const ids = (item.lahan_ids && item.lahan_ids.length) ? item.lahan_ids : [item.lahan_id];
    const lokasi = ids.map(id => {
      const l = lahanList.find(x => String(x.id) === String(id));
      return l ? (l.kebun ? l.kebun + ' - ' : '') + l.nama_lahan : null;
    }).filter(Boolean).join(', ');
    const [cls, txt] = STATUS_STYLE[item.status] || STATUS_STYLE.menunggu;
    return `
      <div class="p-4 rounded-lg border border-slate-200">
        <div class="flex justify-between items-start gap-3 mb-1">
          <h4 class="font-bold text-sm text-slate-800">${escapeHtml(item.judul_kegiatan)}</h4>
          <span class="text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${cls}">${txt}</span>
        </div>
        <p class="text-xs text-slate-500">${escapeHtml(item.jenis_form || '')}</p>
        <p class="text-xs text-slate-500">Lokasi: ${escapeHtml(lokasi || '-')}</p>
        <p class="text-xs text-slate-500">${formatTanggal(item.tanggal_mulai)} s/d ${formatTanggal(item.tanggal_selesai)}</p>
        ${item.lampiran_nama ? `<p class="text-xs text-slate-400">Lampiran: ${escapeHtml(item.lampiran_nama)}</p>` : ''}
        ${item.catatan_admin ? `<p class="text-sm text-slate-700 mt-2 bg-slate-50 rounded p-2">Catatan admin: ${escapeHtml(item.catatan_admin)}</p>` : ''}
        ${item.status === 'disetujui' ? `<button type="button" data-pdf="${escapeHtml(item.id)}" class="mt-3 text-xs bg-emerald-700 hover:bg-emerald-800 text-white font-semibold px-3 py-1.5 rounded-lg">Unduh formulir (PDF)</button>` : ''}
      </div>`;
  }).join('');
}

/* ---------------------------------------------------------------- */
/* 6. Inbox (ikon kotak masuk)                                      */
/* ---------------------------------------------------------------- */
function toggleInbox(e) {
  e.stopPropagation();
  document.getElementById('inbox-panel').classList.toggle('hidden');
}

async function loadInbox() {
  if (!currentUser) return;
  const { data: messages, error } = await supabaseClient
    .from('inbox')
    .select('*')
    .eq('user_id', currentUser.id)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return console.error(error);

  const badge = document.getElementById('inbox-badge');
  const unread = messages.filter(m => !m.sudah_dibaca).length;
  badge.textContent = unread > 9 ? '9+' : unread;
  badge.classList.toggle('hidden', unread === 0);

  const list = document.getElementById('inbox-list');
  if (!messages.length) {
    list.innerHTML = '<p class="text-sm text-slate-400 text-center py-8">Belum ada pesan.</p>';
    return;
  }

  list.innerHTML = messages.map(msg => {
    let tag = '<span class="text-[11px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-medium">Info</span>';
    let bg = msg.sudah_dibaca ? 'bg-white' : 'bg-emerald-50';
    if (msg.status_keputusan === 'disetujui') {
      tag = '<span class="text-[11px] bg-emerald-600 text-white px-2 py-0.5 rounded font-semibold">Disetujui</span>';
    } else if (msg.status_keputusan === 'ditolak') {
      tag = '<span class="text-[11px] bg-red-600 text-white px-2 py-0.5 rounded font-semibold">Ditolak</span>';
    }
    return `
      <button type="button" data-inbox-id="${escapeHtml(msg.id)}" class="w-full text-left px-4 py-3 hover:bg-slate-50 ${bg}">
        <div class="flex justify-between items-start gap-2 mb-1">
          <span class="flex items-center gap-2 font-semibold text-sm text-slate-800">
            ${!msg.sudah_dibaca ? '<span class="w-2 h-2 rounded-full bg-red-500 shrink-0"></span>' : ''}
            ${escapeHtml(msg.judul_pesan)}
          </span>
          ${tag}
        </div>
        <p class="text-xs text-slate-600 leading-relaxed">${escapeHtml(msg.isi_pesan)}</p>
        <p class="text-[11px] text-slate-400 mt-1.5">${formatWaktu(msg.created_at)}</p>
      </button>`;
  }).join('');
}

document.getElementById('inbox-list').addEventListener('click', async (e) => {
  const item = e.target.closest('[data-inbox-id]');
  if (item) await tandaiDibaca(item.dataset.inboxId);
});

async function tandaiDibaca(inboxId) {
  await supabaseClient.from('inbox').update({ sudah_dibaca: true }).eq('id', inboxId);
  await loadInbox();
}

async function tandaiSemuaDibaca() {
  if (!currentUser) return;
  await supabaseClient.from('inbox').update({ sudah_dibaca: true })
    .eq('user_id', currentUser.id).eq('sudah_dibaca', false);
  await loadInbox();
}

// Pesan baru dari admin muncul langsung tanpa refresh
function subscribeInbox() {
  if (inboxChannel) supabaseClient.removeChannel(inboxChannel);
  inboxChannel = supabaseClient
    .channel('inbox-' + currentUser.id)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'inbox', filter: 'user_id=eq.' + currentUser.id },
      (payload) => {
        showToast('Pesan baru: ' + payload.new.judul_pesan, 'info');
        loadInbox();
        loadLahanKebun();
        if (!document.getElementById('tab-riwayat').classList.contains('hidden')) loadRiwayat();
      })
    .subscribe();
}