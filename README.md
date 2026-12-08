# Agro2Palm CWE — Sistem Peminjaman Kebun

Website statis (HTML + JS) dengan backend Supabase. Ada dua peran: **user** (mengajukan peminjaman, membaca balasan di inbox) dan **admin / kepala kebun** (menyetujui atau menolak, mengelola lahan).

## Langkah pasang (urut)

### 1. Jalankan SQL
Supabase Dashboard → **SQL Editor** → tempel isi `supabase/schema.sql` → **Run**.
Aman untuk database yang sudah ada. Policy RLS lama di 4 tabel (profiles, lahan_kebun, peminjaman, inbox) akan diganti.

Kalau sebelumnya Anda punya trigger sendiri di `auth.users` untuk membuat profil, hapus trigger itu, karena sekarang sudah ditangani `on_auth_user_created`.

### 2. Matikan verifikasi email (agar bisa daftar dengan email acak)
Dashboard → **Authentication → Sign In / Providers → Email** → matikan **Confirm email** → Save.

Efeknya:
- User bisa daftar dengan email apa pun (mis. `budi123@apa.saja`), tidak ada email yang dikirim.
- Batas "email rate limit exceeded" saat daftar hilang, karena memang tidak ada email yang dikirim.
- Jika masih ada batas, cek **Authentication → Rate Limits** (Sign-ups and sign-ins per IP).

### 3. Lupa password (kirim ke email aktif)
Email login boleh acak, jadi link reset dikirim ke **email aktif** yang diisi saat daftar. Supabase tidak bisa melakukan ini sendiri, jadi dipakai Edge Function `reset-password`.

Siapkan email pengirim (cara paling mudah: akun Gmail dengan **App Password** — Google Account → Security → 2-Step Verification → App passwords), lalu:

```bash
npm i -g supabase
supabase login
supabase link --project-ref rhnwdcfyfanbykdhdbgf
supabase secrets set SMTP_HOST=smtp.gmail.com SMTP_PORT=465 \
  SMTP_USER=emailpengirim@gmail.com SMTP_PASS=app-password-16-huruf \
  SMTP_FROM="Agro2Palm CWE <emailpengirim@gmail.com>" \
  SITE_URL=https://alamat-website-anda/index.html
supabase functions deploy reset-password
```

Lalu di **Authentication → URL Configuration**, isi **Site URL** dan tambahkan alamat website Anda di **Redirect URLs** (harus sama dengan `SITE_URL`).

> Edge Functions Supabase memblokir port 25 dan 587, jadi gunakan port 465.

### 4. Buat akun admin
Daftar dulu lewat website, lalu di SQL Editor:
```sql
update public.profiles set role = 'admin' where email_login = 'emailadmin@contoh.com';
```
(Role `kepala_kebun` juga punya akses admin.) Setelah itu tombol **Panel Admin** muncul di halaman user.

### 5. Jalankan
Buka `index.html` lewat server lokal (mis. ekstensi Live Server di VS Code, atau `npx serve`). Membuka lewat `file://` bisa membuat login dan link reset password bermasalah.

## Alur sistem
1. User daftar: nama, email login (bebas), status, email aktif, password (ada ikon mata).
2. User mengisi form permohonan → masuk ke admin dengan status `menunggu`; pesan "terkirim" masuk ke inbox.
3. Admin membuka `admin.html` → Setujui / Tolak + catatan.
4. Trigger database otomatis: mengisi inbox user, dan menandai lahan `dipinjam` bila disetujui. Ikon inbox di navbar user menampilkan badge dan muncul real-time.
5. Setelah kegiatan selesai, admin menandai lahan kembali `tersedia` di bagian **Kelola Lahan**.

## Struktur
```
index.html            halaman user
admin.html            panel admin
js/supabase.js        koneksi Supabase
js/utils.js           escape HTML, toast, ikon mata, terjemahan error
js/auth.js            login/daftar/lupa password, permohonan, inbox
js/admin.js           verifikasi permohonan, kelola lahan
supabase/schema.sql   tabel, trigger, RLS
supabase/functions/reset-password/index.ts
```

Halaman memakai Tailwind CDN. `css/style.css` tidak lagi dipakai; jika nanti ingin build sendiri, jalankan `npm i && npm run build:css` lalu ganti `<script src="https://cdn.tailwindcss.com">` dengan `<link href="./css/style.css" rel="stylesheet">`.

## Tambahan: Formulir A / B / C (sesuai SOP CWE/PM-AKA-KP/01)

Jalankan `supabase/tambahan_formulir.sql` di SQL Editor **setelah** `schema.sql`. File ini menambah kolom formulir, 8 lokasi kebun (Setu: Pembibitan, Hortikultura, TM Depan, TM Belakang; Subang: TM Bawah, TM Atas, Lapangan Atas, Latsar), bucket penyimpanan lampiran, dan aturan SOP di database. Baris terakhirnya juga menjadikan `admin@agro2palm.com` sebagai admin.

Aturan SOP yang dijalankan sistem:
- Formulir A (praktikum) hanya untuk status Dosen.
- Formulir B dan C harus diajukan paling lambat 1 minggu sebelum kegiatan.
- Surat wajib diunggah: B1 untuk mahasiswa, B2 untuk pihak luar (Formulir B), C1 untuk pihak luar (Formulir C). Dosen tidak perlu melampirkan.
- Hanya lokasi berstatus "kosong" yang bisa dipilih.

Akun admin langsung masuk ke panel admin. Untuk melihat halaman user sebagai admin, buka `index.html?user=1`.
