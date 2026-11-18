import { afterEach, describe, expect, it } from 'vitest';
import { setActiveCurrency } from './formatCurrency';
import {
  aggregateReportSeries,
  buildReportFileName,
  buildReportFilterLabel,
  formatSignedCurrency,
  getReportTypeLabel,
} from './reportHelpers';

afterEach(() => {
  setActiveCurrency('IDR');
});

describe('reportHelpers', () => {
  it('membuat label filter', () => {
    expect(getReportTypeLabel('income')).toBe('Kas Masuk');
    expect(
      buildReportFilterLabel({ accountName: 'Kas', categoryName: 'Penjualan', type: 'income' })
    ).toBe('Rekening: Kas · Kategori: Penjualan · Tipe: Kas Masuk');
    expect(buildReportFilterLabel()).toBe('Semua rekening, kategori, dan tipe');
  });

  it('membersihkan nama file laporan', () => {
    expect(buildReportFileName('Toko Budi & Co', '2026-01-01', '2026-01-31', 'pdf')).toBe(
      'Laporan-Toko-Budi-Co-2026-01-01-2026-01-31.pdf'
    );
  });

  it('menandai nominal positif dan negatif', () => {
    setActiveCurrency('IDR');
    expect(formatSignedCurrency(1000)).toMatch(/^\+/);
    expect(formatSignedCurrency(-1000)).toMatch(/^-/);
    expect(formatSignedCurrency(0)).not.toMatch(/^[+-]/);
  });

  it('mengagregasi harian menjadi bulanan saat rentang panjang', () => {
    const daily = Array.from({ length: 50 }, (_, index) => ({
      date: `2026-01-${String((index % 28) + 1).padStart(2, '0')}`,
      income: 10,
      expense: 2,
      transaction_count: 1,
    }));
    const result = aggregateReportSeries(daily);
    expect(result).toHaveLength(1);
    expect(result[0].key).toBe('2026-01');
    expect(result[0].income).toBe(500);
    expect(result[0].transactionCount).toBe(50);
  });
});
