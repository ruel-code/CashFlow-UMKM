import { formatCurrency, parseCurrencyInput } from './formatCurrency';
import { formatDate } from './formatDate';

export const TRANSACTION_PAGE_SIZE = 10;
export const MAX_TRANSACTION_AMOUNT = 9999999999999.99;
export const MAX_TRANSACTION_NOTES_LENGTH = 500;

export const TRANSACTION_TYPE_LABELS = {
  income: 'Kas Masuk',
  expense: 'Kas Keluar',
  transfer: 'Transfer',
};

export const ACCOUNT_TYPE_LABELS = {
  cash: 'Tunai',
  bank: 'Bank',
  ewallet: 'E-Wallet',
  other: 'Lainnya',
};

export function formatAmountInput(value) {
  const amount = parseCurrencyInput(value);
  return amount > 0 ? formatCurrency(amount, false) : '';
}

export function amountToDigits(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return '';
  return String(Math.round(amount));
}

export function nowAsDateTimeLocal() {
  return toDateTimeLocalValue(new Date());
}

export function toDateTimeLocalValue(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function parseDateTimeLocal(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function getStartOfLocalDay(value) {
  const date = createLocalDate(value, 0, 0, 0, 0);
  return date ? date.toISOString() : null;
}

export function getEndOfLocalDay(value) {
  const date = createLocalDate(value, 23, 59, 59, 999);
  return date ? date.toISOString() : null;
}

export function isValidHttpUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateTransactionForm({
  type,
  amount,
  accountId,
  categoryId,
  categoryType,
  transactionDate,
  notes,
  proofUrl,
}) {
  const errors = {};

  if (type !== 'income' && type !== 'expense') {
    errors.type = 'Pilih tipe transaksi.';
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Nominal harus lebih besar dari 0.';
  } else if (amount > MAX_TRANSACTION_AMOUNT) {
    errors.amount = 'Nominal melebihi batas maksimum.';
  }

  if (!accountId) {
    errors.accountId = 'Rekening kas wajib dipilih.';
  }

  if (!categoryId) {
    errors.categoryId = 'Kategori wajib dipilih.';
  } else if (categoryType && categoryType !== type) {
    errors.categoryId = 'Kategori tidak sesuai dengan tipe transaksi.';
  }

  if (!parseDateTimeLocal(transactionDate)) {
    errors.transactionDate = 'Tanggal dan waktu transaksi wajib diisi.';
  }

  if (notes && notes.length > MAX_TRANSACTION_NOTES_LENGTH) {
    errors.notes = `Catatan maksimal ${MAX_TRANSACTION_NOTES_LENGTH} karakter.`;
  }

  if (proofUrl && !isValidHttpUrl(proofUrl)) {
    errors.proofUrl = 'URL lampiran harus diawali http:// atau https://.';
  }

  return errors;
}

export function isTransactionEditable(transaction, { userId, role }) {
  if (!transaction || transaction.type === 'transfer') return false;
  if (role === 'owner' || role === 'admin') return true;
  if (role !== 'cashier' || transaction.user_id !== userId) return false;

  const createdAt = new Date(transaction.created_at).getTime();
  if (Number.isNaN(createdAt)) return false;

  return Date.now() - createdAt <= 24 * 60 * 60 * 1000;
}

export function getLocalDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export function getDateGroupLabel(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '-';

  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);

  if (getLocalDateKey(date) === getLocalDateKey(today)) return 'Hari ini';
  if (getLocalDateKey(date) === getLocalDateKey(yesterday)) return 'Kemarin';

  return formatDate(date, 'EEEE, dd MMMM yyyy');
}

function createLocalDate(value, hours, minutes, seconds, milliseconds) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day, hours, minutes, seconds, milliseconds);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}
