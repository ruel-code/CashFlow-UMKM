import { afterEach, describe, expect, it } from 'vitest';
import {
  formatCurrency,
  getActiveCurrency,
  getCurrencySymbol,
  parseCurrencyInput,
  setActiveCurrency,
} from './formatCurrency';

afterEach(() => {
  setActiveCurrency('IDR');
});

describe('formatCurrency', () => {
  it('mengikuti mata uang aktif', () => {
    setActiveCurrency('USD');
    expect(getActiveCurrency()).toBe('USD');
    expect(getCurrencySymbol('USD')).toBe('$');
    expect(formatCurrency(1234.6, false)).toBe('1,235');
  });

  it('memformat Rupiah tanpa desimal', () => {
    setActiveCurrency('IDR');
    expect(formatCurrency(1500000, false)).toBe('1.500.000');
    expect(formatCurrency(null)).toContain('0');
  });

  it('jatuh kembali ke IDR untuk kode mata uang tidak dikenal', () => {
    setActiveCurrency('XXX');
    expect(getActiveCurrency()).toBe('IDR');
  });
});

describe('parseCurrencyInput', () => {
  it('menghapus simbol dan separator', () => {
    expect(parseCurrencyInput('Rp 1.234.567')).toBe(1234567);
    expect(parseCurrencyInput('$1,234')).toBe(1234);
    expect(parseCurrencyInput('')).toBe(0);
  });
});
