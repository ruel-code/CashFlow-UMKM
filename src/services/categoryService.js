import { supabase, isSupabaseConfigured } from '../lib/supabase';

function ensureConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase belum dikonfigurasi. Silakan periksa file .env.local');
  }
}

function ensureBusinessId(businessId) {
  if (!businessId) {
    throw new Error('Bisnis aktif tidak ditemukan. Silakan pilih bisnis terlebih dahulu.');
  }
}

function translateError(error, action) {
  console.error(`[categoryService] ${action}:`, error);

  const message = error?.message || '';
  const code = error?.code || '';

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist|schema cache/i.test(message)
  ) {
    return new Error(
      'Fitur kategori belum siap di server. Jalankan migration 20260106000000_categories_accounts.sql di Supabase SQL Editor, lalu coba lagi.'
    );
  }

  if (
    /^(Pengguna belum terotentikasi|Hanya Pemilik|Akses ditolak|Tipe kategori|Nama kategori|Warna kategori|Ikon kategori|Kategori baru|Kategori tidak ditemukan|Minimal satu kategori)/.test(
      message
    )
  ) {
    return new Error(message);
  }

  if (code === '23505') {
    return new Error('Nama kategori sudah digunakan pada tipe yang sama.');
  }

  if (code === '23514') {
    return new Error('Data kategori tidak valid.');
  }

  if (code === '42501' || /permission denied/i.test(message)) {
    return new Error('Anda tidak memiliki izin untuk mengelola kategori ini.');
  }

  if (code === 'PGRST301' || /jwt expired|invalid jwt/i.test(message)) {
    return new Error('Sesi Anda telah berakhir. Silakan masuk kembali.');
  }

  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return new Error('Gagal menghubungi server. Periksa koneksi internet Anda.');
  }

  return new Error(`Gagal ${action}. Silakan coba lagi.`);
}

export const categoryService = {
  async getCategories(businessId) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const { data, error } = await supabase.rpc('get_categories_with_usage', {
      p_business_id: businessId,
    });

    if (error) {
      throw translateError(error, 'memuat kategori');
    }

    return (data || []).map((category) => ({
      ...category,
      transaction_count: Number(category.transaction_count) || 0,
    }));
  },

  async saveCategory({
    businessId,
    categoryId = null,
    name,
    type,
    color,
    icon,
    isActive = true,
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const cleanName = String(name || '').trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      throw new Error('Nama kategori harus terdiri dari 2–100 karakter.');
    }

    if (type !== 'income' && type !== 'expense') {
      throw new Error('Tipe kategori tidak valid.');
    }

    if (!/^#[0-9A-Fa-f]{6}$/.test(String(color || ''))) {
      throw new Error('Warna kategori tidak valid.');
    }

    if (!String(icon || '').trim()) {
      throw new Error('Ikon kategori wajib dipilih.');
    }

    const { data, error } = await supabase.rpc('save_category', {
      p_business_id: businessId,
      p_name: cleanName,
      p_type: type,
      p_color: color,
      p_icon: String(icon).trim(),
      p_is_active: Boolean(isActive),
      p_category_id: categoryId,
    });

    if (error) {
      throw translateError(error, categoryId ? 'memperbarui kategori' : 'menyimpan kategori');
    }

    return data;
  },
};
