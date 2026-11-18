import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  TRANSACTION_PAGE_SIZE,
  getStartOfLocalDay,
  getEndOfLocalDay,
} from '../utils/transactionHelpers';

const TRANSACTION_SELECT = `
  id,
  business_id,
  account_id,
  category_id,
  user_id,
  type,
  amount,
  transaction_date,
  notes,
  proof_url,
  created_at,
  updated_at,
  categories (id, name, type, color, icon),
  cash_accounts (id, name, account_type, is_active),
  profiles (full_name)
`;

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
  console.error(`[transactionService] ${action}:`, error);

  const message = error?.message || '';
  const code = error?.code || '';

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist|schema cache/i.test(message)
  ) {
    return new Error(
      'Fitur transaksi belum siap di server. Jalankan migration 20260103000000_transaction_update_delete.sql di Supabase SQL Editor, lalu coba lagi.'
    );
  }

  if (
    message.startsWith('Pengguna belum terotentikasi') ||
    message.startsWith('Anda tidak memiliki wewenang') ||
    message.startsWith('Kasir hanya dapat') ||
    message.startsWith('Transaksi tidak ditemukan') ||
    message.startsWith('Transaksi transfer') ||
    message.startsWith('Transaksi ini terhubung') ||
    message.startsWith('Rekening kas') ||
    message.startsWith('Kategori') ||
    message.startsWith('Nominal transaksi') ||
    message.startsWith('Tipe transaksi')
  ) {
    return new Error(message);
  }

  if (code === '42501' || /permission denied/i.test(message)) {
    return new Error('Anda tidak memiliki izin untuk mengakses data transaksi ini.');
  }

  if (code === '23514') {
    return new Error('Data transaksi tidak valid. Periksa nominal dan tipe transaksi.');
  }

  if (code === '23503') {
    return new Error('Rekening kas atau kategori transaksi tidak valid.');
  }

  if (code === 'PGRST301' || /jwt expired|invalid jwt/i.test(message)) {
    return new Error('Sesi Anda telah berakhir. Silakan masuk kembali.');
  }

  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return new Error('Gagal menghubungi server. Periksa koneksi internet Anda.');
  }

  return new Error(`Gagal ${action}. Silakan coba lagi.`);
}

function normalizeSearchTerm(value) {
  return String(value || '')
    .replace(/[(),"'\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

async function findRelatedSearchIds(businessId, searchTerm) {
  const pattern = `%${searchTerm}%`;

  const [categoryResult, accountResult] = await Promise.all([
    supabase
      .from('categories')
      .select('id')
      .eq('business_id', businessId)
      .ilike('name', pattern)
      .limit(100),
    supabase
      .from('cash_accounts')
      .select('id')
      .eq('business_id', businessId)
      .ilike('name', pattern)
      .limit(100),
  ]);

  if (categoryResult.error) {
    throw translateError(categoryResult.error, 'mencari kategori transaksi');
  }

  if (accountResult.error) {
    throw translateError(accountResult.error, 'mencari rekening kas');
  }

  return {
    categoryIds: (categoryResult.data || []).map((item) => item.id),
    accountIds: (accountResult.data || []).map((item) => item.id),
  };
}

function normalizeTransaction(row) {
  const { categories, cash_accounts, profiles, ...transaction } = row;

  return {
    ...transaction,
    category: categories || null,
    account: cash_accounts || null,
    created_by_name: profiles?.full_name || 'Pengguna',
  };
}

export const transactionService = {
  async getTransactions({
    businessId,
    search = '',
    type = '',
    categoryId = '',
    accountId = '',
    startDate = '',
    endDate = '',
    page = 1,
    pageSize = TRANSACTION_PAGE_SIZE,
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
    const safePageSize = Math.min(
      50,
      Math.max(1, Number.parseInt(pageSize, 10) || TRANSACTION_PAGE_SIZE)
    );
    const searchTerm = normalizeSearchTerm(search);

    let query = supabase
      .from('transactions')
      .select(TRANSACTION_SELECT, { count: 'exact' })
      .eq('business_id', businessId);

    if (searchTerm) {
      const { categoryIds, accountIds } = await findRelatedSearchIds(
        businessId,
        searchTerm
      );
      const searchConditions = [`notes.ilike.%${searchTerm}%`];

      if (categoryIds.length > 0) {
        searchConditions.push(`category_id.in.(${categoryIds.join(',')})`);
      }

      if (accountIds.length > 0) {
        searchConditions.push(`account_id.in.(${accountIds.join(',')})`);
      }

      query = query.or(searchConditions.join(','));
    }

    if (type === 'income' || type === 'expense' || type === 'transfer') {
      query = query.eq('type', type);
    }

    if (categoryId) {
      query = query.eq('category_id', categoryId);
    }

    if (accountId) {
      query = query.eq('account_id', accountId);
    }

    const startOfDay = getStartOfLocalDay(startDate);
    const endOfDay = getEndOfLocalDay(endDate);

    if (startOfDay) {
      query = query.gte('transaction_date', startOfDay);
    }

    if (endOfDay) {
      query = query.lte('transaction_date', endOfDay);
    }

    const from = (safePage - 1) * safePageSize;
    const to = from + safePageSize - 1;

    const { data, error, count } = await query
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw translateError(error, 'memuat transaksi');
    }

    const total = count || 0;

    return {
      data: (data || []).map(normalizeTransaction),
      total,
      page: safePage,
      pageSize: safePageSize,
      totalPages: Math.max(1, Math.ceil(total / safePageSize)),
    };
  },

  async getFormOptions(businessId) {
    ensureConfigured();
    ensureBusinessId(businessId);

    const [categoryResult, accountResult] = await Promise.all([
      supabase
        .from('categories')
        .select('id, name, type, color, icon, is_active')
        .eq('business_id', businessId)
        .eq('is_active', true)
        .order('type', { ascending: true })
        .order('name', { ascending: true }),
      supabase
        .from('cash_accounts')
        .select('id, name, account_type, balance, is_active')
        .eq('business_id', businessId)
        .eq('is_active', true)
        .order('name', { ascending: true }),
    ]);

    if (categoryResult.error) {
      throw translateError(categoryResult.error, 'memuat kategori transaksi');
    }

    if (accountResult.error) {
      throw translateError(accountResult.error, 'memuat rekening kas');
    }

    return {
      categories: categoryResult.data || [],
      accounts: accountResult.data || [],
    };
  },

  async createTransaction({
    businessId,
    accountId,
    categoryId,
    type,
    amount,
    transactionDate,
    notes = '',
    proofUrl = '',
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!accountId || !categoryId || (type !== 'income' && type !== 'expense')) {
      throw new Error('Data transaksi belum lengkap.');
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error('Nominal transaksi harus lebih besar dari 0.');
    }

    const { data, error } = await supabase.rpc('record_cash_transaction', {
      p_business_id: businessId,
      p_account_id: accountId,
      p_category_id: categoryId,
      p_type: type,
      p_amount: numericAmount,
      p_transaction_date: transactionDate || new Date().toISOString(),
      p_notes: (notes || '').trim() || null,
      p_proof_url: (proofUrl || '').trim() || null,
    });

    if (error) {
      throw translateError(error, 'menyimpan transaksi');
    }

    return data;
  },

  async updateTransaction({
    businessId,
    transactionId,
    accountId,
    categoryId,
    type,
    amount,
    transactionDate,
    notes = '',
    proofUrl = '',
  }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!transactionId) {
      throw new Error('Transaksi yang akan diubah tidak ditemukan.');
    }

    if (!accountId || !categoryId || (type !== 'income' && type !== 'expense')) {
      throw new Error('Data transaksi belum lengkap.');
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error('Nominal transaksi harus lebih besar dari 0.');
    }

    const { data, error } = await supabase.rpc('update_cash_transaction', {
      p_business_id: businessId,
      p_transaction_id: transactionId,
      p_account_id: accountId,
      p_category_id: categoryId,
      p_type: type,
      p_amount: numericAmount,
      p_transaction_date: transactionDate || new Date().toISOString(),
      p_notes: (notes || '').trim() || null,
      p_proof_url: (proofUrl || '').trim() || null,
    });

    if (error) {
      throw translateError(error, 'memperbarui transaksi');
    }

    return data;
  },

  async deleteTransaction({ businessId, transactionId }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!transactionId) {
      throw new Error('Transaksi yang akan dihapus tidak ditemukan.');
    }

    const { data, error } = await supabase.rpc('delete_cash_transaction', {
      p_business_id: businessId,
      p_transaction_id: transactionId,
    });

    if (error) {
      throw translateError(error, 'menghapus transaksi');
    }

    return data;
  },
};
