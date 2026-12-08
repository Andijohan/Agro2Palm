// js/supabase.js
const SUPABASE_URL = 'https://sfrhhdcvxkbdgdypwfsy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_m-qt5KZ_iMGlg1ELQRbCvg_BXe7yQsS';

window.supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);