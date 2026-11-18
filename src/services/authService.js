import { supabase, isSupabaseConfigured } from '../lib/supabase';

/**
 * Service Layer untuk Autentikasi Pengguna & Profil
 */
export const authService = {
  /**
   * Pendaftaran akun baru
   * @param {Object} params
   * @param {string} params.email
   * @param {string} params.password
   * @param {string} params.fullName
   */
  async register({ email, password, fullName }) {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase belum dikonfigurasi. Silakan periksa file .env.local');
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    // Daftarkan pengguna via Supabase Auth dengan metadata full_name
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          full_name: cleanName,
        },
      },
    });

    if (error) {
      if (error.message.includes('already registered')) {
        throw new Error('Alamat email sudah terdaftar. Silakan masuk menggunakan email tersebut.');
      }
      if (error.message.includes('Password should be')) {
        throw new Error('Kata sandi terlalu lemah. Minimal gunakan 6 karakter.');
      }
      throw new Error(error.message || 'Gagal melakukan pendaftaran. Silakan coba lagi.');
    }

    // Jika user langsung terbuat (auto-confirm on), pastikan profile dibuat jika trigger DB belum jalan
    if (data?.user) {
      try {
        await this.ensureProfile(data.user.id, cleanName);
      } catch (err) {
        console.warn('Profile sync fallback:', err.message);
      }
    }

    return data;
  },

  /**
   * Masuk / Login pengguna
   * @param {Object} params
   * @param {string} params.email
   * @param {string} params.password
   */
  async login({ email, password }) {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase belum dikonfigurasi. Silakan periksa file .env.local');
    }

    const cleanEmail = email.trim().toLowerCase();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      if (error.message.includes('Invalid login credentials')) {
        throw new Error('Email atau kata sandi salah. Silakan periksa kembali.');
      }
      if (error.message.includes('Email not confirmed')) {
        throw new Error('Email Anda belum dikonfirmasi. Silakan periksa inbox email Anda.');
      }
      throw new Error(error.message || 'Gagal masuk. Silakan periksa koneksi internet Anda.');
    }

    return data;
  },

  /**
   * Logout pengguna dari sesi Supabase
   */
  async logout() {
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      throw new Error(error.message || 'Gagal keluar dari sesi.');
    }
  },

  /**
   * Mengambil sesi aktif saat ini
   */
  async getSession() {
    if (!isSupabaseConfigured) return null;
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return data?.session || null;
  },

  /**
   * Mengambil profil pengguna dari tabel profiles
   * @param {string} userId
   */
  async getProfile(userId) {
    if (!isSupabaseConfigured || !userId) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, phone_number, avatar_url, created_at, updated_at')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      console.error('Error fetching profile:', error);
      throw error;
    }

    return data;
  },

  /**
   * Memastikan baris profil pengguna ada di database (idempotent / no duplicate)
   * @param {string} userId
   * @param {string} fullName
   */
  async ensureProfile(userId, fullName) {
    if (!isSupabaseConfigured || !userId) return null;

    const { data, error } = await supabase
      .from('profiles')
      .upsert(
        {
          id: userId,
          full_name: fullName || 'Pengguna CashFlow',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select()
      .single();

    if (error) {
      console.warn('ensureProfile notice:', error.message);
    }
    return data;
  },

  /**
   * Memperbarui informasi profil pengguna
   * @param {string} userId
   * @param {Object} updates
   */
  async updateProfile(userId, updates) {
    if (!isSupabaseConfigured || !userId) return null;

    const { data, error } = await supabase
      .from('profiles')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select()
      .single();

    if (error) throw new Error(error.message);
    return data;
  },

  /**
   * Mengubah kata sandi pengguna yang sedang login
   * @param {string} newPassword
   */
  async changePassword(newPassword) {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase belum dikonfigurasi. Silakan periksa file .env.local');
    }

    if (String(newPassword || '').length < 8) {
      throw new Error('Kata sandi baru minimal 8 karakter.');
    }

    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      if (/same password|different from the old password/i.test(error.message)) {
        throw new Error('Kata sandi baru harus berbeda dari kata sandi saat ini.');
      }
      if (/weak|password should/i.test(error.message)) {
        throw new Error('Kata sandi terlalu lemah. Gunakan minimal 8 karakter.');
      }
      throw new Error(error.message || 'Gagal mengubah kata sandi.');
    }

    return data;
  },

  /**
   * Mengunggah avatar pengguna ke bucket storage.
   * @param {string} userId
   * @param {File} file
   */
  async uploadAvatar(userId, file) {
    if (!isSupabaseConfigured || !userId) {
      throw new Error('Sesi pengguna tidak ditemukan.');
    }

    const extension = validateImageFile(file);
    const path = `${userId}/avatar-${Date.now()}.${extension}`;

    const { error } = await supabase.storage.from('avatars').upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });

    if (error) {
      throw translateStorageError(error, 'mengunggah foto profil');
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(path);

    return {
      path,
      url: data?.publicUrl || '',
    };
  },

  /**
   * Menghapus file avatar lama bila berada pada bucket aplikasi.
   * @param {string} avatarUrl
   */
  async deleteAvatar(avatarUrl) {
    const path = extractStoragePath(avatarUrl, 'avatars');
    if (!isSupabaseConfigured || !path) return;

    await supabase.storage.from('avatars').remove([path]);
  },
};

function validateImageFile(file) {
  const allowedTypes = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  if (!file) {
    throw new Error('Pilih file gambar terlebih dahulu.');
  }

  if (!allowedTypes[file.type]) {
    throw new Error('Format foto harus JPG, PNG, atau WEBP.');
  }

  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Ukuran foto maksimal 2 MB.');
  }

  return allowedTypes[file.type];
}

function extractStoragePath(url, bucket) {
  const marker = `/storage/v1/object/public/${bucket}/`;
  const value = String(url || '');
  const index = value.indexOf(marker);
  if (index === -1) return '';

  return decodeURIComponent(value.slice(index + marker.length).split('?')[0]);
}

function translateStorageError(error, action) {
  console.error(`[authService] ${action}:`, error);

  const message = error?.message || '';

  if (/bucket not found|not found/i.test(message)) {
    return new Error(
      'Penyimpanan foto belum siap. Jalankan migration 20260108000000_settings_profile.sql di Supabase SQL Editor.'
    );
  }

  if (/row-level security|permission|not authorized|violates/i.test(message)) {
    return new Error('Anda tidak memiliki izin untuk mengunggah foto ini.');
  }

  if (/mime|content type/i.test(message)) {
    return new Error('Format foto tidak didukung. Gunakan JPG, PNG, atau WEBP.');
  }

  if (/too large|maximum/i.test(message)) {
    return new Error('Ukuran foto maksimal 2 MB.');
  }

  return new Error(`Gagal ${action}. Silakan coba lagi.`);
}
