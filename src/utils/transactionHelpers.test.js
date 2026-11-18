import { describe, expect, it } from 'vitest';
import {
  getLocalDateKey,
  isTransactionEditable,
  isValidHttpUrl,
  validateTransactionForm,
} from './transactionHelpers';

const validTransaction = {
  type: 'income',
  amount: 250000,
  accountId: 'acc-1',
  categoryId: 'cat-1',
  categoryType: 'income',
  transactionDate: '2026-01-10T10:30',
  notes: '',
  proofUrl: '',
};

describe('validateTransactionForm', () => {
  it('menerima transaksi yang valid', () => {
    expect(validateTransactionForm(validTransaction)).toEqual({});
  });

  it('menolak kategori tidak sesuai dan URL lampiran tidak aman', () => {
    const errors = validateTransactionForm({
      ...validTransaction,
      categoryType: 'expense',
      proofUrl: 'javascript:alert(1)',
    });
    expect(errors.categoryId).toBeDefined();
    expect(errors.proofUrl).toBeDefined();
  });

  it('mengizinkan URL http/https', () => {
    expect(isValidHttpUrl('https://example.com/bukti.jpg')).toBe(true);
    expect(isValidHttpUrl('ftp://example.com')).toBe(false);
  });
});

describe('isTransactionEditable', () => {
  it('memberikan akses penuh ke owner dan admin', () => {
    const tx = { type: 'income', created_at: new Date().toISOString(), user_id: 'other' };
    expect(isTransactionEditable(tx, { userId: 'me', role: 'owner' })).toBe(true);
    expect(isTransactionEditable(tx, { userId: 'me', role: 'admin' })).toBe(true);
  });

  it('membatasi kasir pada transaksi sendiri yang masih baru', () => {
    const recent = { type: 'expense', created_at: new Date().toISOString(), user_id: 'me' };
    const old = {
      type: 'expense',
      created_at: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
      user_id: 'me',
    };
    expect(isTransactionEditable(recent, { userId: 'me', role: 'cashier' })).toBe(true);
    expect(isTransactionEditable(old, { userId: 'me', role: 'cashier' })).toBe(false);
    expect(
      isTransactionEditable({ ...recent, user_id: 'other' }, { userId: 'me', role: 'cashier' })
    ).toBe(false);
  });

  it('melarang pengubahan transaksi transfer', () => {
    expect(
      isTransactionEditable({ type: 'transfer' }, { userId: 'me', role: 'owner' })
    ).toBe(false);
  });
});

describe('getLocalDateKey', () => {
  it('memakai tanggal lokal, bukan UTC', () => {
    expect(getLocalDateKey(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    expect(getLocalDateKey('invalid')).toBe('');
  });
});
