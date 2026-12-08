// Edge Function: reset-password
// Mengirim link reset password ke "email aktif" (email_pemulihan) milik akun,
// walaupun email login akun itu adalah email acak.
//
// Deploy:  supabase functions deploy reset-password
// Secret:  lihat README.md bagian "Lupa password"

import { createClient } from "npm:@supabase/supabase-js@2";
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false }, 405);

  let payload: { login_email?: string; recovery_email?: string; redirect_to?: string };
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "Body tidak valid" }, 400);
  }

  const loginEmail = (payload.login_email ?? "").trim().toLowerCase();
  const recoveryEmail = (payload.recovery_email ?? "").trim().toLowerCase();
  if (!loginEmail || !recoveryEmail) return json({ ok: false, error: "Data tidak lengkap" }, 400);

  // Hanya izinkan redirect ke situs sendiri (set SITE_URL, mis. https://domainanda.com/index.html)
  const siteUrl = Deno.env.get("SITE_URL") ?? "";
  const redirectTo = siteUrl && payload.redirect_to?.startsWith(new URL(siteUrl).origin)
    ? payload.redirect_to
    : siteUrl || undefined;

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // Respons selalu sama (ok: true) agar tidak bisa dipakai menebak email yang terdaftar
  const { data: profile } = await admin
    .from("profiles")
    .select("id, nama_lengkap")
    .eq("email_login", loginEmail)
    .eq("email_pemulihan", recoveryEmail)
    .maybeSingle();

  if (!profile) return json({ ok: true });

  const { data: link, error: linkErr } = await admin.auth.admin.generateLink({
    type: "recovery",
    email: loginEmail,
    options: redirectTo ? { redirectTo } : undefined,
  });
  if (linkErr || !link?.properties?.action_link) {
    console.error("generateLink gagal:", linkErr?.message);
    return json({ ok: false, error: "Gagal membuat link" }, 500);
  }

  const actionLink = link.properties.action_link;
  const nama = esc(profile.nama_lengkap || "Pengguna");

  const smtp = new SMTPClient({
    connection: {
      hostname: Deno.env.get("SMTP_HOST") ?? "smtp.gmail.com",
      port: Number(Deno.env.get("SMTP_PORT") ?? "465"),
      tls: true,
      auth: {
        username: Deno.env.get("SMTP_USER")!,
        password: Deno.env.get("SMTP_PASS")!,
      },
    },
  });

  try {
    await smtp.send({
      from: Deno.env.get("SMTP_FROM") ?? Deno.env.get("SMTP_USER")!,
      to: recoveryEmail,
      subject: "Reset password Agro2Palm CWE",
      content: `Halo ${profile.nama_lengkap || ""},\n\nBuka link berikut untuk membuat password baru:\n${actionLink}\n\nJika Anda tidak meminta reset password, abaikan email ini.`,
      html: `<p>Halo ${nama},</p>
<p>Klik tombol berikut untuk membuat password baru akun Agro2Palm CWE (login: <b>${esc(loginEmail)}</b>).</p>
<p><a href="${actionLink}" style="background:#047857;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">Buat password baru</a></p>
<p style="color:#64748b;font-size:12px">Jika Anda tidak meminta reset password, abaikan email ini.</p>`,
    });
  } catch (e) {
    console.error("Kirim email gagal:", (e as Error).message);
    return json({ ok: false, error: "Gagal mengirim email" }, 500);
  } finally {
    await smtp.close();
  }

  return json({ ok: true });
});
