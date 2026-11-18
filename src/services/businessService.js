import { supabase, isSupabaseConfigured } from '../lib/supabase';

/**
 * Service Layer untuk Pengelolaan Bisnis & Keanggotaan Multi-Tenant
 */
export const businessService = {
  /**
   * Membuat entitas bisnis baru secara atomik
   * Mengutamakan stored procedure create_business_with_defaults di PostgreSQL
   * @param {Object} params
   * @param {string} params.name
   * @param {string} params.businessType
   * @param {string} params.address
   * @param {string} params.phone
   * @param {string} params.userId
   */
  async createBusiness({ name, businessType, address, phone, userId }) {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase belum dikonfigurasi. Silakan periksa file .env.local');
    }

    const cleanName = name.trim();
    const cleanType = businessType ? businessType.trim() : 'Retail';
    const cleanAddress = address ? address.trim() : null;
    const cleanPhone = phone ? phone.trim() : null;

    // 1. Coba panggil Stored Procedure Atomik di PostgreSQL
    try {
      const { data: businessId, error: rpcError } = await supabase.rpc(
        'create_business_with_defaults',
        {
          p_name: cleanName,
          p_business_type: cleanType,
          p_address: cleanAddress,
          p_phone: cleanPhone,
          p_initial_cash_name: 'Kas Tunai Utama',
        }
      );

      if (!rpcError && businessId) {
        // Ambil data bisnis lengkap
        const { data: createdBiz, error: fetchError } = await supabase
          .from('businesses')
          .select('*')
          .eq('id', businessId)
          .single();

        if (!fetchError && createdBiz) {
          return { ...createdBiz, role: 'owner' };
        }
        return { id: businessId, name: cleanName, role: 'owner' };
      }

      console.warn('RPC create_business_with_defaults fallback to direct insert:', rpcError?.message);
    } catch (e) {
      console.warn('RPC invocation failed, using direct insert fallback:', e.message);
    }

    // 2. Fallback Direct Insert (jika RPC belum di-execute di Supabase SQL Editor)
    if (!userId) {
      const { data: authData } = await supabase.auth.getUser();
      userId = authData?.user?.id;
    }

    if (!userId) {
      throw new Error('Identitas pengguna tidak ditemukan. Silakan masuk kembali.');
    }

    // Insert ke tabel businesses
    const { data: business, error: bizError } = await supabase
      .from('businesses')
      .insert({
        owner_id: userId,
        name: cleanName,
        business_type: cleanType,
        address: cleanAddress,
        phone: cleanPhone,
        currency: 'IDR',
      })
      .select()
      .single();

    if (bizError) {
      console.error('Error inserting business:', bizError);
      throw new Error(bizError.message || 'Gagal menyimpan data bisnis.');
    }

    // Insert ke tabel business_members sebagai 'owner'
    const { error: memberError } = await supabase
      .from('business_members')
      .insert({
        business_id: business.id,
        user_id: userId,
        role: 'owner',
      });

    if (memberError) {
      console.error('Error creating business member:', memberError);
      // Jangan abaikan, tetapi kembalikan bisnis
    }

    // Buat akun kas default
    await supabase.from('cash_accounts').insert({
      business_id: business.id,
      name: 'Kas Tunai Utama',
      account_type: 'cash',
      balance: 0,
    });

    // Buat kategori default
    await supabase.from('categories').insert([
      { business_id: business.id, name: 'Penjualan Produk', type: 'income', color: '#10B981', is_default: true },
      { business_id: business.id, name: 'Pendapatan Jasa', type: 'income', color: '#059669', is_default: true },
      { business_id: business.id, name: 'Bahan Baku & Stok', type: 'expense', color: '#EF4444', is_default: true },
      { business_id: business.id, name: 'Operasional Toko', type: 'expense', color: '#DC2626', is_default: true },
    ]);

    return { ...business, role: 'owner' };
  },

  /**
   * Mengambil seluruh bisnis yang diikuti oleh pengguna beserta role-nya
   * @param {string} userId
   */
  async getUserBusinesses(userId) {
    if (!isSupabaseConfigured || !userId) return [];

    const { data, error } = await supabase
      .from('business_members')
      .select(`
        id,
        role,
        joined_at,
        businesses (*)
      `)
      .eq('user_id', userId);

    if (error) {
      console.error('Error fetching user businesses:', error);
      throw error;
    }

    if (!data) return [];

    return data
      .filter((item) => item.businesses !== null)
      .map((item) => ({
        ...item.businesses,
        membership_id: item.id,
        role: item.role,
        joined_at: item.joined_at,
      }));
  },

  /**
   * Mengambil rincian bisnis berdasarkan ID
   * @param {string} businessId
   */
  async getBusinessById(businessId) {
    if (!isSupabaseConfigured || !businessId) return null;

    const { data, error } = await supabase
      .from('businesses')
      .select('*')
      .eq('id', businessId)
      .single();

    if (error) throw error;
    return data;
  },

  /**
   * Memperbarui profil bisnis melalui RPC (khusus Pemilik).
   */
  async updateBusinessSettings({
    businessId,
    name,
    businessType,
    address = '',
    phone = '',
    currency = 'IDR',
    timezone = 'Asia/Jakarta',
    logoUrl = null,
  }) {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase belum dikonfigurasi. Silakan periksa file .env.local');
    }

    if (!businessId) {
      throw new Error('Bisnis aktif tidak ditemukan.');
    }

    const cleanName = String(name || '').trim();
    if (cleanName.length < 2 || cleanName.length > 150) {
      throw new Error('Nama bisnis harus terdiri dari 2–150 karakter.');
    }

    const cleanType = String(businessType || '').trim();
    if (cleanType.length < 2 || cleanType.length > 50) {
      throw new Error('Jenis usaha harus terdiri dari 2–50 karakter.');
    }

    const { data, error } = await supabase.rpc('update_business_settings', {
      p_business_id: businessId,
      p_name: cleanName,
      p_business_type: cleanType,
      p_address: String(address || '').trim() || null,
      p_phone: String(phone || '').trim() || null,
      p_currency: currency || 'IDR',
      p_timezone: timezone || 'Asia/Jakarta',
      p_logo_url: logoUrl || null,
    });

    if (error) {
      throw translateSettingsError(error);
    }

    return data;
  },

  /**
   * Mengunggah logo bisnis ke bucket storage.
   */
  async uploadBusinessLogo(businessId, file) {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase belum dikonfigurasi. Silakan periksa file .env.local');
    }

    if (!businessId) {
      throw new Error('Bisnis aktif tidak ditemukan.');
    }

    const extension = validateBusinessImage(file);
    const path = `${businessId}/logo-${Date.now()}.${extension}`;

    const { error } = await supabase.storage.from('business-logos').upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });

    if (error) {
      throw translateSettingsError(error, 'mengunggah logo bisnis');
    }

    const { data } = supabase.storage.from('business-logos').getPublicUrl(path);

    return {
      path,
      url: data?.publicUrl || '',
    };
  },

  /**
   * Menghapus logo lama pada bucket aplikasi.
   */
  async deleteBusinessLogo(businessId, logoUrl) {
    const path = extractBusinessLogoPath(logoUrl);
    if (!isSupabaseConfigured || !path || !path.startsWith(`${businessId}/`)) return;

    await supabase.storage.from('business-logos').remove([path]);
  },
};

function validateBusinessImage(file) {
  const allowedTypes = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  if (!file) {
    throw new Error('Pilih file logo terlebih dahulu.');
  }

  if (!allowedTypes[file.type]) {
    throw new Error('Format logo harus JPG, PNG, atau WEBP.');
  }

  if (file.size > 2 * 1024 * 1024) {
    throw new Error('Ukuran logo maksimal 2 MB.');
  }

  return allowedTypes[file.type];
}

function extractBusinessLogoPath(url) {
  const marker = '/storage/v1/object/public/business-logos/';
  const value = String(url || '');
  const index = value.indexOf(marker);
  if (index === -1) return '';

  return decodeURIComponent(value.slice(index + marker.length).split('?')[0]);
}

function translateSettingsError(error, action = 'menyimpan pengaturan bisnis') {
  console.error('[businessService]', error);

  const message = error?.message || '';
  const code = error?.code || '';

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist|schema cache/i.test(message)
  ) {
    return new Error(
      'Pengaturan bisnis belum siap di server. Jalankan migration 20260108000000_settings_profile.sql di Supabase SQL Editor, lalu coba lagi.'
    );
  }

  if (
    /^(Pengguna belum terotentikasi|Hanya Pemilik|Nama bisnis|Jenis usaha|Alamat bisnis|Nomor telepon|Mata uang|Zona waktu|URL logo|Bisnis tidak ditemukan)/.test(
      message
    )
  ) {
    return new Error(message);
  }

  if (/bucket not found|row-level security|not authorized|permission denied/i.test(message)) {
    return new Error(
      'Penyimpanan logo belum siap atau Anda tidak memiliki izin. Jalankan migration 20260108000000_settings_profile.sql terlebih dahulu.'
    );
  }

  if (/mime|content type/i.test(message)) {
    return new Error('Format logo tidak didukung. Gunakan JPG, PNG, atau WEBP.');
  }

  if (/too large|maximum/i.test(message)) {
    return new Error('Ukuran logo maksimal 2 MB.');
  }

  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return new Error('Gagal menghubungi server. Periksa koneksi internet Anda.');
  }

  return new Error(`Gagal ${action}. Silakan coba lagi.`);
}
