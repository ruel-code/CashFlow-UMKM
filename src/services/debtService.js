import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getLocalDateKey } from '../utils/transactionHelpers';

export const DEBT_PAGE_SIZE = 10;

const KIND_TABLE = {
  debt: 'debts',
  receivable: 'receivables',
};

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
  console.error(`[debtService] ${action}:`, error);

  const message = error?.message || '';
  const code = error?.code || '';

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    code === '42703' ||
    /could not find the function|function .* does not exist|column .* does not exist|schema cache/i.test(message)
  ) {
    return new Error(
      'Fitur utang & piutang belum siap di server. Jalankan migration 20260104000000_debts_receivables.sql di Supabase SQL Editor, lalu coba lagi.'
    );
  }

  if (
    /^(Pengguna belum terotentikasi|Hanya Pemilik|Akses ditolak|Jenis catatan|Nama kontak|Nominal|Tanggal jatuh tempo|Catatan|Data utang|Data piutang|Utang ini|Piutang ini|Rekening kas|Kategori|Tipe pembayaran|Catatan yang sudah)/.test(
      message
    )
  ) {
    return new Error(message);
  }

  if (code === '23505') {
    return new Error('Data ini sudah diproses sebelumnya. Muat ulang halaman untuk melihat hasil terbaru.');
  }

  if (code === '23514') {
    return new Error('Data tidak valid. Periksa nominal, tanggal, dan status catatan.');
  }

  if (code === '23503') {
    return new Error('Data terkait tidak ditemukan atau sudah tidak tersedia.');
  }

  if (code === '42501' || /permission denied/i.test(message)) {
    return new Error('Anda tidak memiliki izin untuk mengakses data utang atau piutang ini.');
  }

  if (code === 'PGRST301' || /jwt expired|invalid jwt/i.test(message)) {
    return new Error('Sesi Anda telah berakhir. Silakan masuk kembali.');
  }

  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return new Error('Gagal menghubungi server. Periksa koneksi internet Anda.');
  }

  return new Error(`Gagal ${action}. Silakan coba lagi.`);
}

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

function normalizeSearchTerm(value) {
  return String(value || '')
    .replace(/[(),"'\\%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export function deriveDebtStatus(record) {
  if (!record) return 'unpaid';
  if (record.status === 'paid') return 'paid';

  if (record.due_date) {
    const today = getLocalDateKey(new Date());
    if (String(record.due_date) < today) return 'overdue';
  }

  return record.status || 'unpaid';
}

function normalizeRecord(record) {
  const total = Number(record.total_amount) || 0;
  const remaining = Number(record.remaining_amount) || 0;
  const paid = Math.max(0, total - remaining);

  return {
    ...record,
    total_amount: total,
    remaining_amount: remaining,
    paid_amount: paid,
    progress: total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0,
    display_status: deriveDebtStatus(record),
  };
}

export const debtService = {
  async getRecords({
    businessId,
    kind = 'debt',
    search = '',
    status = '',
    page = 1,
    pageSize = DEBT_PAGE_SIZE,
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!KIND_TABLE[kind]) {
      throw new Error('Jenis catatan tidak valid.');
    }

    const table = KIND_TABLE[kind];
    const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
    const safePageSize = Math.min(
      50,
      Math.max(1, Number.parseInt(pageSize, 10) || DEBT_PAGE_SIZE)
    );
    const searchTerm = normalizeSearchTerm(search);

    let query = supabase
      .from(table)
      .select(
        'id, business_id, contact_name, contact_phone, total_amount, remaining_amount, transaction_date, due_date, status, notes, created_at, updated_at',
        { count: 'exact' }
      )
      .eq('business_id', businessId);

    if (searchTerm) {
      query = query.or(`contact_name.ilike.%${searchTerm}%,notes.ilike.%${searchTerm}%`);
    }

    if (status === 'paid') {
      query = query.eq('status', 'paid');
    } else if (status === 'overdue') {
      query = query.neq('status', 'paid').lt('due_date', getLocalDateKey(new Date()));
    } else if (status === 'active') {
      query = query.neq('status', 'paid');
    }

    const from = (safePage - 1) * safePageSize;
    const to = from + safePageSize - 1;

    const { data, error, count } = await query
      .order('status', { ascending: false })
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw translateError(error, 'memuat data utang atau piutang');
    }

    const total = count || 0;

    return {
      data: (data || []).map(normalizeRecord),
      total,
      page: safePage,
      pageSize: safePageSize,
      totalPages: Math.max(1, Math.ceil(total / safePageSize)),
    };
  },

  async getSummary(businessId) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const { data, error } = await supabase.rpc('get_debt_summary', {
      p_business_id: businessId,
    });

    if (error) {
      throw translateError(error, 'memuat ringkasan utang dan piutang');
    }

    return (
      data || {
        debt: { active_count: 0, active_total: 0, overdue_count: 0, overdue_total: 0, paid_count: 0 },
        receivable: {
          active_count: 0,
          active_total: 0,
          overdue_count: 0,
          overdue_total: 0,
          paid_count: 0,
        },
      }
    );
  },

  async getFormOptions(businessId) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const { data, error } = await supabase
      .from('cash_accounts')
      .select('id, name, account_type, balance, is_active')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) {
      throw translateError(error, 'memuat rekening kas');
    }

    return data || [];
  },

  async getPayments({ businessId, kind, recordId }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!KIND_TABLE[kind] || !recordId) {
      throw new Error('Data pembayaran tidak lengkap.');
    }

    let query = supabase
      .from('debt_payments')
      .select(
        `
        id,
        business_id,
        debt_id,
        receivable_id,
        account_id,
        amount,
        payment_date,
        notes,
        created_at,
        cash_accounts (name, account_type),
        profiles (full_name),
        transactions (id, type, amount, transaction_date)
      `
      )
      .eq('business_id', businessId)
      .order('payment_date', { ascending: false });

    query = kind === 'debt' ? query.eq('debt_id', recordId) : query.eq('receivable_id', recordId);

    const { data, error } = await query;

    if (error) {
      throw translateError(error, 'memuat riwayat pembayaran');
    }

    return (data || []).map((item) => ({
      ...item,
      account_name: item.cash_accounts?.name || '-',
      recorded_by_name: item.profiles?.full_name || 'Pengguna',
    }));
  },

  async createRecord({
    businessId,
    kind,
    contactName,
    contactPhone = '',
    totalAmount,
    transactionDate,
    dueDate = '',
    notes = '',
    idempotencyKey,
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const numericAmount = Number(totalAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error('Nominal total harus lebih besar dari 0.');
    }

    const { data, error } = await supabase.rpc('create_debt_record', {
      p_business_id: businessId,
      p_kind: kind,
      p_contact_name: String(contactName || '').trim(),
      p_contact_phone: String(contactPhone || '').trim() || null,
      p_total_amount: numericAmount,
      p_transaction_date: transactionDate || getLocalDateKey(new Date()),
      p_due_date: dueDate || null,
      p_notes: String(notes || '').trim() || null,
      p_idempotency_key: idempotencyKey || createFallbackIdempotencyKey(),
    });

    if (error) {
      throw translateError(error, 'menyimpan data utang atau piutang');
    }

    return data;
  },

  async updateRecord({
    businessId,
    kind,
    recordId,
    contactName,
    contactPhone = '',
    totalAmount,
    transactionDate,
    dueDate = '',
    notes = '',
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!recordId) {
      throw new Error('Data yang akan diubah tidak ditemukan.');
    }

    const numericAmount = Number(totalAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error('Nominal total harus lebih besar dari 0.');
    }

    const { data, error } = await supabase.rpc('update_debt_record', {
      p_business_id: businessId,
      p_kind: kind,
      p_record_id: recordId,
      p_contact_name: String(contactName || '').trim(),
      p_contact_phone: String(contactPhone || '').trim() || null,
      p_total_amount: numericAmount,
      p_transaction_date: transactionDate || getLocalDateKey(new Date()),
      p_due_date: dueDate || null,
      p_notes: String(notes || '').trim() || null,
    });

    if (error) {
      throw translateError(error, 'memperbarui data utang atau piutang');
    }

    return data;
  },

  async deleteRecord({ businessId, kind, recordId }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!recordId) {
      throw new Error('Data yang akan dihapus tidak ditemukan.');
    }

    const { data, error } = await supabase.rpc('delete_debt_record', {
      p_business_id: businessId,
      p_kind: kind,
      p_record_id: recordId,
    });

    if (error) {
      throw translateError(error, 'menghapus data utang atau piutang');
    }

    return data;
  },

  async recordPayment({
    businessId,
    kind,
    recordId,
    accountId,
    amount,
    paymentDate,
    notes = '',
    idempotencyKey,
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!recordId || !accountId) {
      throw new Error('Data pembayaran belum lengkap.');
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error('Nominal pembayaran harus lebih besar dari 0.');
    }

    const { data, error } = await supabase.rpc('record_debt_payment', {
      p_business_id: businessId,
      p_payment_type: kind,
      p_target_id: recordId,
      p_account_id: accountId,
      p_amount: numericAmount,
      p_payment_date: paymentDate || new Date().toISOString(),
      p_notes: String(notes || '').trim() || null,
      p_idempotency_key: idempotencyKey || createFallbackIdempotencyKey(),
    });

    if (error) {
      throw translateError(error, 'mencatat pembayaran');
    }

    return data;
  },
};
