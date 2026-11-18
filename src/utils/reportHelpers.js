import { formatCurrency } from './formatCurrency';
import { formatDate } from './formatDate';

export const REPORT_TYPE_LABELS = {
  income: 'Kas Masuk',
  expense: 'Kas Keluar',
};

export function getReportTypeLabel(type) {
  return REPORT_TYPE_LABELS[type] || 'Semua Tipe';
}

export function buildReportFilterLabel({
  accountName,
  categoryName,
  type,
} = {}) {
  const parts = [];

  if (accountName) parts.push(`Rekening: ${accountName}`);
  if (categoryName) parts.push(`Kategori: ${categoryName}`);
  if (type) parts.push(`Tipe: ${getReportTypeLabel(type)}`);

  return parts.length > 0 ? parts.join(' · ') : 'Semua rekening, kategori, dan tipe';
}

export function buildReportFileName(businessName, startDate, endDate, extension) {
  const safeBusiness = String(businessName || 'Bisnis')
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40) || 'Bisnis';

  return `Laporan-${safeBusiness}-${startDate}-${endDate}.${extension}`;
}

export function formatSignedCurrency(value) {
  const amount = Number(value) || 0;
  if (amount === 0) return formatCurrency(0);
  return `${amount > 0 ? '+' : '-'}${formatCurrency(Math.abs(amount))}`;
}

export function formatReportPeriodLabel(startDate, endDate) {
  const start = formatDate(startDate, 'dd MMM yyyy');
  const end = formatDate(endDate, 'dd MMM yyyy');
  return `${start} – ${end}`;
}

export function aggregateReportSeries(daily = []) {
  if (!Array.isArray(daily) || daily.length === 0) return [];

  if (daily.length <= 45) {
    return daily.map((item) => ({
      key: item.date,
      label: formatDate(item.date, 'dd MMM'),
      income: Number(item.income) || 0,
      expense: Number(item.expense) || 0,
      transactionCount: Number(item.transaction_count) || 0,
    }));
  }

  const months = new Map();

  daily.forEach((item) => {
    const key = String(item.date || '').slice(0, 7);
    if (!key) return;

    const current = months.get(key) || {
      key,
      label: formatDate(`${key}-01`, 'MMM yy'),
      income: 0,
      expense: 0,
      transactionCount: 0,
    };

    current.income += Number(item.income) || 0;
    current.expense += Number(item.expense) || 0;
    current.transactionCount += Number(item.transaction_count) || 0;
    months.set(key, current);
  });

  return Array.from(months.values());
}
