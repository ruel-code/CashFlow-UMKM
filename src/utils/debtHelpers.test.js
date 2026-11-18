import { describe, expect, it } from 'vitest';
import {
  validateDebtForm,
  validatePaymentForm,
  canManageDebt,
  canPayDebt,
} from './debtHelpers';

const validForm = {
  contactName: 'Toko Maju',
  contactPhone: '0812-3456-7890',
  amount: 500000,
  transactionDate: '2026-01-10',
  dueDate: '2026-02-09',
  notes: 'Beli stok',
};

describe('validateDebtForm', () => {
  it('menerima data yang valid', () => {
    expect(validateDebtForm(validForm)).toEqual({});
  });

  it('menolak nominal dan jatuh tempo tidak valid', () => {
    const errors = validateDebtForm({
      ...validForm,
      contactName: '',
      contactPhone: 'abc@',
      amount: 0,
      dueDate: '2026-01-01',
      notes: 'x'.repeat(501),
    });
    expect(errors.contactName).toBeDefined();
    expect(errors.contactPhone).toBeDefined();
    expect(errors.amount).toBeDefined();
    expect(errors.dueDate).toBeDefined();
    expect(errors.notes).toBeDefined();
  });
});

describe('validatePaymentForm', () => {
  it('mencegah pembayaran melebihi sisa tagihan', () => {
    const errors = validatePaymentForm({
      record: { remaining_amount: 100000 },
      accountId: 'acc-1',
      amount: 100001,
      paymentDate: '2026-01-11',
    });
    expect(errors.amount).toBeDefined();
  });

  it('menerima pembayaran dalam batas sisa', () => {
    expect(
      validatePaymentForm({
        record: { remaining_amount: 100000 },
        accountId: 'acc-1',
        amount: 50000,
        paymentDate: '2026-01-11',
      })
    ).toEqual({});
  });
});

describe('izin utang', () => {
  it('membatasi pengelolaan dan pembayaran sesuai peran', () => {
    expect(canManageDebt('admin')).toBe(true);
    expect(canManageDebt('cashier')).toBe(false);
    expect(canPayDebt('cashier')).toBe(true);
    expect(canPayDebt('staff')).toBe(false);
  });
});
