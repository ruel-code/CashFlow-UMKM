import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  supabaseUrl !== 'https://your-project-id.supabase.co' &&
  !supabaseUrl.includes('your-project-id')
);

if (!isSupabaseConfigured) {
  console.warn(
    '[CashFlow UMKM] Supabase belum dikonfigurasi dengan URL & Anon Key yang valid di file .env.local.\n' +
    'Silakan buat file .env.local dan masukkan VITE_SUPABASE_URL serta VITE_SUPABASE_ANON_KEY Anda.'
  );
}

// Inisialisasi Supabase Client dengan URL dan Anon Key
// Note: Jangan pernah menggunakan service_role_key di frontend!
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage,
    },
  }
);
