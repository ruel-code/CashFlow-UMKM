import { getLocalDateKey } from './transactionHelpers';

export const MAX_DEBT_AMOUNT = 9999999999999.99;
export const MAX_DEBT_NOTES_LENGTH = 500;
export const MAX_CONTACT_NAME_LENGTH = 120;
export const MAX_CONTACT_PHONE_LENGTH = 30;

export const DEBT_KIND_LABELS = {
  debt: 'Utang Usaha',
  receivable: 'Piutang Pelanggan',
};

export const DEBT_STATUS_LABELS = {
  unpaid: 'Belum Dibayar',
  partially_paid: 'Dibayar Sebagian',
  paid: 'Lunas',
  overdue: 'Jatuh Tempo',
};

export const DEBT_STATUS_VARIANTS = {
  unpaid: 'neutral',
  partially_paid: 'warning',
  paid: 'success',
  overdue: 'danger',
};

export function canManageDebt(role) {
  return role === 'owner' || role === 'admin';
}

export function canPayDebt(role) {
  return role === 'owner' || role === 'admin' || role === 'cashier';
}

export function getDefaultDueDate() {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return getLocalDateKey(date);
}

export function paymentDateKeyToIso(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!match) return new Date().toISOString();

  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    12,
    0,
    0,
    0
  );

  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

export function validateDebtForm({
  contactName,
  contactPhone,
  amount,
  transactionDate,
  dueDate,
  notes,
}) {
  const errors = {};

  const name = String(contactName || '').trim();
  if (!name) {
    errors.contactName = 'Nama kontak wajib diisi.';
  } else if (name.length > MAX_CONTACT_NAME_LENGTH) {
    errors.contactName = `Nama kontak maksimal ${MAX_CONTACT_NAME_LENGTH} karakter.`;
  }

  const phone = String(contactPhone || '').trim();
  if (phone.length > MAX_CONTACT_PHONE_LENGTH) {
    errors.contactPhone = `Nomor telepon maksimal ${MAX_CONTACT_PHONE_LENGTH} karakter.`;
  } else if (phone && !/^[0-9+()\-\s]+$/.test(phone)) {
    errors.contactPhone = 'Nomor telepon hanya boleh berisi angka dan simbol + ( ) -.';
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    errors.amount = 'Nominal total harus lebih besar dari 0.';
  } else if (numericAmount > MAX_DEBT_AMOUNT) {
    errors.amount = 'Nominal melebihi batas maksimum.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(transactionDate || ''))) {
    errors.transactionDate = 'Tanggal transaksi wajib diisi.';
  }

  if (dueDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dueDate))) {
      errors.dueDate = 'Tanggal jatuh tempo tidak valid.';
    } else if (transactionDate && dueDate < transactionDate) {
      errors.dueDate = 'Jatuh tempo tidak boleh lebih awal dari tanggal transaksi.';
    }
  }

  if (notes && notes.length > MAX_DEBT_NOTES_LENGTH) {
    errors.notes = `Catatan maksimal ${MAX_DEBT_NOTES_LENGTH} karakter.`;
  }

  return errors;
}

export function validatePaymentForm({ record, accountId, amount, paymentDate }) {
  const errors = {};

  if (!accountId) {
    errors.accountId = 'Rekening kas wajib dipilih.';
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    errors.amount = 'Nominal pembayaran harus lebih besar dari 0.';
  } else if (record && numericAmount > Number(record.remaining_amount) + 0.0001) {
    errors.amount = 'Nominal pembayaran melebihi sisa tagihan.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(paymentDate || ''))) {
    errors.paymentDate = 'Tanggal pembayaran wajib diisi.';
  }

  return errors;
}

export function getDueDateInfo(record) {
  if (!record?.due_date) {
    return { label: 'Tanpa jatuh tempo', tone: 'neutral' };
  }

  const today = getLocalDateKey(new Date());
  const due = String(record.due_date);

  if (record.status === 'paid') {
    return { label: `Jatuh tempo ${due}`, tone: 'neutral' };
  }

  const todayDate = new Date(`${today}T00:00:00`);
  const dueDate = new Date(`${due}T00:00:00`);
  const diffDays = Math.round((dueDate.getTime() - todayDate.getTime()) / 86400000);

  if (diffDays < 0) {
    return { label: `Terlambat ${Math.abs(diffDays)} hari`, tone: 'danger' };
  }
  if (diffDays === 0) {
    return { label: 'Jatuh tempo hari ini', tone: 'warning' };
  }
  if (diffDays <= 7) {
    return { label: `${diffDays} hari lagi`, tone: 'warning' };
  }

  return { label: `${diffDays} hari lagi`, tone: 'neutral' };
}

export function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
