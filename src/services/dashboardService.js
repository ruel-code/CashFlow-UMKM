import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getLocalDateKey } from '../utils/transactionHelpers';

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

function translateError(error) {
  console.error('[dashboardService]', error);

  const message = error?.message || '';
  const code = error?.code || '';

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    /could not find the function|function .* does not exist|schema cache/i.test(message)
  ) {
    return new Error(
      'Dashboard belum siap di server. Jalankan migration 20260105000000_dashboard_aggregates.sql di Supabase SQL Editor, lalu coba lagi.'
    );
  }

  if (/^(Akses ditolak|Rentang tanggal|Rentang dashboard|Zona waktu)/.test(message)) {
    return new Error(message);
  }

  if (code === 'PGRST301' || /jwt expired|invalid jwt/i.test(message)) {
    return new Error('Sesi Anda telah berakhir. Silakan masuk kembali.');
  }

  if (/failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return new Error('Gagal menghubungi server. Periksa koneksi internet Anda.');
  }

  return new Error('Gagal memuat ringkasan dashboard. Silakan coba lagi.');
}

export const DASHBOARD_PRESETS = [
  { value: '7d', label: '7 Hari' },
  { value: '30d', label: '30 Hari' },
  { value: 'this_month', label: 'Bulan Ini' },
  { value: 'last_month', label: 'Bulan Lalu' },
];

export function resolveDashboardPeriod(preset, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (preset === '7d' || preset === '30d') {
    const days = preset === '7d' ? 7 : 30;
    const start = new Date(today);
    start.setDate(start.getDate() - (days - 1));

    return {
      startDate: getLocalDateKey(start),
      endDate: getLocalDateKey(today),
    };
  }

  if (preset === 'last_month') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);

    return {
      startDate: getLocalDateKey(start),
      endDate: getLocalDateKey(end),
    };
  }

  const start = new Date(today.getFullYear(), today.getMonth(), 1);

  return {
    startDate: getLocalDateKey(start),
    endDate: getLocalDateKey(today),
  };
}

export const dashboardService = {
  async getDashboard({ businessId, startDate, endDate, timezone = 'Asia/Jakarta' }) {
    ensureConfigured();
    ensureBusinessId(businessId);

    if (!startDate || !endDate || startDate > endDate) {
      throw new Error('Rentang tanggal dashboard tidak valid.');
    }

    const { data, error } = await supabase.rpc('get_dashboard_summary', {
      p_business_id: businessId,
      p_start_date: startDate,
      p_end_date: endDate,
      p_timezone: timezone || 'Asia/Jakarta',
    });

    if (error) {
      throw translateError(error);
    }

    return data;
  },
};
