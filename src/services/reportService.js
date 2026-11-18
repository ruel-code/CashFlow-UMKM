import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getLocalDateKey } from '../utils/transactionHelpers';

export const REPORT_PAGE_SIZE = 20;
export const REPORT_EXPORT_MAX_ROWS = 5000;
const EXPORT_BATCH_SIZE = 1000;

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

export function translateError(error, action = 'memuat laporan') {
  console.error('[reportService]', error);

  const message = error?.message || '';
  const code = error?.code || '';

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist|schema cache/i.test(message)
  ) {
    return new Error(
      'Fitur laporan belum siap di server. Jalankan migration 20260107000000_reports.sql di Supabase SQL Editor, lalu coba lagi.'
    );
  }

  if (
    /^(Akses ditolak|Rentang tanggal|Rentang laporan|Zona waktu|Tipe laporan|Rekening kas|Kategori tidak|Data laporan)/.test(
      message
    )
  ) {
    return new Error(message);
  }

  if (code === '42501' || /permission denied/i.test(message)) {
    return new Error('Anda tidak memiliki izin untuk mengakses laporan ini.');
  }

  if (code === 'PGRST301' || /jwt expired|invalid jwt/i.test(message)) {
    return new Error('Sesi Anda telah berakhir. Silakan masuk kembali.');
  }

  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return new Error('Gagal menghubungi server. Periksa koneksi internet Anda.');
  }

  return new Error(`Gagal ${action}. Silakan coba lagi.`);
}

export const REPORT_PRESETS = [
  { value: 'this_month', label: 'Bulan Ini' },
  { value: 'last_month', label: 'Bulan Lalu' },
  { value: '30d', label: '30 Hari' },
  { value: 'this_year', label: 'Tahun Ini' },
];

export function resolveReportPeriod(preset, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (preset === 'last_month') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return {
      startDate: getLocalDateKey(start),
      endDate: getLocalDateKey(end),
    };
  }

  if (preset === '30d') {
    const start = new Date(today);
    start.setDate(start.getDate() - 29);
    return {
      startDate: getLocalDateKey(start),
      endDate: getLocalDateKey(today),
    };
  }

  if (preset === 'this_year') {
    return {
      startDate: getLocalDateKey(new Date(today.getFullYear(), 0, 1)),
      endDate: getLocalDateKey(today),
    };
  }

  return {
    startDate: getLocalDateKey(new Date(today.getFullYear(), today.getMonth(), 1)),
    endDate: getLocalDateKey(today),
  };
}

function validateRange({ startDate, endDate }) {
  if (!startDate || !endDate) {
    throw new Error('Tanggal awal dan akhir laporan wajib diisi.');
  }

  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Error('Tanggal laporan tidak valid.');
  }

  if (start > end) {
    throw new Error('Tanggal awal tidak boleh melewati tanggal akhir.');
  }

  if ((end - start) / (24 * 60 * 60 * 1000) + 1 > 3660) {
    throw new Error('Rentang laporan maksimal 3660 hari.');
  }
}

function buildParams({
  businessId,
  startDate,
  endDate,
  timezone = 'Asia/Jakarta',
  accountId = null,
  categoryId = null,
  type = null,
}) {
  return {
    p_business_id: businessId,
    p_start_date: startDate,
    p_end_date: endDate,
    p_timezone: timezone || 'Asia/Jakarta',
    p_account_id: accountId || null,
    p_category_id: categoryId || null,
    p_type: type || null,
  };
}

function normalizeSummary(data) {
  const totals = data?.totals || {};
  const transfers = data?.transfers || {};

  return {
    ...data,
    totals: {
      income: Number(totals.income) || 0,
      expense: Number(totals.expense) || 0,
      net: Number(totals.net) || 0,
      transaction_count: Number(totals.transaction_count) || 0,
      opening_balance: Number(totals.opening_balance) || 0,
      closing_balance: Number(totals.closing_balance) || 0,
      current_balance: Number(totals.current_balance) || 0,
    },
    transfers: {
      count: Number(transfers.count) || 0,
      total: Number(transfers.total) || 0,
    },
    by_category: (data?.by_category || []).map((item) => ({
      ...item,
      total: Number(item.total) || 0,
      transaction_count: Number(item.transaction_count) || 0,
    })),
    by_account: (data?.by_account || []).map((item) => ({
      ...item,
      income: Number(item.income) || 0,
      expense: Number(item.expense) || 0,
      net: Number(item.net) || 0,
      transaction_count: Number(item.transaction_count) || 0,
    })),
    daily: (data?.daily || []).map((item) => ({
      ...item,
      income: Number(item.income) || 0,
      expense: Number(item.expense) || 0,
      transaction_count: Number(item.transaction_count) || 0,
    })),
  };
}

function normalizeTransaction(row) {
  return {
    ...row,
    amount: Number(row.amount) || 0,
  };
}

export const reportService = {
  async getSummary(params) {
    ensureConfigured();
    ensureBusinessId(params?.businessId);
    validateRange(params);

    const { data, error } = await supabase.rpc('get_report_summary', buildParams(params));

    if (error) {
      throw translateError(error, 'memuat ringkasan laporan');
    }

    return normalizeSummary(data);
  },

  async getTransactions(params) {
    ensureConfigured();
    ensureBusinessId(params?.businessId);
    validateRange(params);

    const page = Math.max(1, Number.parseInt(params.page, 10) || 1);
    const pageSize = Math.min(
      1000,
      Math.max(1, Number.parseInt(params.pageSize, 10) || REPORT_PAGE_SIZE)
    );

    const { data, error } = await supabase.rpc('get_report_transactions', {
      ...buildParams(params),
      p_page: page,
      p_page_size: pageSize,
    });

    if (error) {
      throw translateError(error, 'memuat detail laporan');
    }

    return {
      data: (data?.data || []).map(normalizeTransaction),
      total: Number(data?.total) || 0,
      page: Number(data?.page) || page,
      pageSize: Number(data?.page_size) || pageSize,
      totalPages: Number(data?.total_pages) || 1,
    };
  },

  async getAllTransactions(params) {
    const firstPage = await this.getTransactions({
      ...params,
      page: 1,
      pageSize: EXPORT_BATCH_SIZE,
    });

    if (firstPage.total > REPORT_EXPORT_MAX_ROWS) {
      throw new Error(
        `Data laporan mencapai ${firstPage.total.toLocaleString('id-ID')} transaksi. Persempit periode atau filter agar maksimal ${REPORT_EXPORT_MAX_ROWS.toLocaleString('id-ID')} transaksi.`
      );
    }

    if (firstPage.totalPages <= 1) {
      return firstPage.data;
    }

    const rows = [...firstPage.data];

    for (let page = 2; page <= firstPage.totalPages; page += 1) {
      const result = await this.getTransactions({
        ...params,
        page,
        pageSize: EXPORT_BATCH_SIZE,
      });
      rows.push(...result.data);
    }

    return rows;
  },
};
