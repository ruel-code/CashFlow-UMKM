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
  console.error(`[accountService] ${action}:`, error);

  const message = error?.message || '';
  const code = error?.code || '';

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist|schema cache/i.test(message)
  ) {
    return new Error(
      'Fitur rekening kas belum siap di server. Jalankan migration 20260106000000_categories_accounts.sql di Supabase SQL Editor, lalu coba lagi.'
    );
  }

  if (
    /^(Pengguna belum terotentikasi|Hanya Pemilik|Akses ditolak|Nama rekening|Tipe rekening|Nomor rekening|Rekening baru|Rekening kas|Rekening dengan|Rekening yang|Minimal satu rekening|Nominal transfer|Catatan transfer|Saldo rekening)/.test(
      message
    )
  ) {
    return new Error(message);
  }

  if (code === '23514') {
    return new Error('Data rekening atau transfer tidak valid.');
  }

  if (code === '23503') {
    return new Error('Rekening masih terhubung dengan data lain dan tidak dapat dihapus.');
  }

  if (code === '42501' || /permission denied/i.test(message)) {
    return new Error('Anda tidak memiliki izin untuk mengelola rekening kas ini.');
  }

  if (code === 'PGRST301' || /jwt expired|invalid jwt/i.test(message)) {
    return new Error('Sesi Anda telah berakhir. Silakan masuk kembali.');
  }

  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return new Error('Gagal menghubungi server. Periksa koneksi internet Anda.');
  }

  return new Error(`Gagal ${action}. Silakan coba lagi.`);
}

export const accountService = {
  async getAccounts(businessId) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const { data, error } = await supabase.rpc('get_cash_accounts', {
      p_business_id: businessId,
    });

    if (error) {
      throw translateError(error, 'memuat rekening kas');
    }

    return (data || []).map((account) => ({
      ...account,
      balance: Number(account.balance) || 0,
      transaction_count: Number(account.transaction_count) || 0,
    }));
  },

  async saveAccount({
    businessId,
    accountId = null,
    name,
    accountType,
    accountNumber = '',
    isActive = true,
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const cleanName = String(name || '').trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      throw new Error('Nama rekening harus terdiri dari 2–100 karakter.');
    }

    if (!['cash', 'bank', 'ewallet', 'other'].includes(accountType)) {
      throw new Error('Tipe rekening tidak valid.');
    }

    if (String(accountNumber || '').trim().length > 100) {
      throw new Error('Nomor rekening maksimal 100 karakter.');
    }

    const { data, error } = await supabase.rpc('save_cash_account', {
      p_business_id: businessId,
      p_name: cleanName,
      p_account_type: accountType,
      p_account_number: String(accountNumber || '').trim() || null,
      p_is_active: Boolean(isActive),
      p_account_id: accountId,
    });

    if (error) {
      throw translateError(error, accountId ? 'memperbarui rekening' : 'menyimpan rekening');
    }

    return data;
  },

  async deleteAccount({ businessId, accountId }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!accountId) {
      throw new Error('Rekening yang akan dihapus tidak ditemukan.');
    }

    const { data, error } = await supabase.rpc('delete_cash_account', {
      p_business_id: businessId,
      p_account_id: accountId,
    });

    if (error) {
      throw translateError(error, 'menghapus rekening');
    }

    return data;
  },

  async transfer({
    businessId,
    fromAccountId,
    toAccountId,
    amount,
    transferDate,
    notes = '',
    idempotencyKey,
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!fromAccountId || !toAccountId) {
      throw new Error('Rekening sumber dan tujuan wajib dipilih.');
    }
    if (fromAccountId === toAccountId) {
      throw new Error('Rekening sumber dan tujuan harus berbeda.');
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error('Nominal transfer harus lebih besar dari 0.');
    }

    const { data, error } = await supabase.rpc('transfer_between_accounts', {
      p_business_id: businessId,
      p_from_account_id: fromAccountId,
      p_to_account_id: toAccountId,
      p_amount: numericAmount,
      p_transfer_date: transferDate || new Date().toISOString(),
      p_notes: String(notes || '').trim() || null,
      p_idempotency_key: idempotencyKey || createFallbackIdempotencyKey(),
    });

    if (error) {
      throw translateError(error, 'melakukan transfer');
    }

    return data;
  },

  async getTransfers({ businessId, limit = 8 }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const { data, error } = await supabase.rpc('get_cash_transfers', {
      p_business_id: businessId,
      p_limit: limit,
    });

    if (error) {
      throw translateError(error, 'memuat riwayat transfer');
    }

    return data || [];
  },
};

function createFallbackIdempotencyKey() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}
