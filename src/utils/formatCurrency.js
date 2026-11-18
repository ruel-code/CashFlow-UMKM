export const CURRENCY_OPTIONS = [
  { value: 'IDR', label: 'Rupiah Indonesia', locale: 'id-ID' },
  { value: 'USD', label: 'Dolar Amerika Serikat', locale: 'en-US' },
  { value: 'EUR', label: 'Euro', locale: 'de-DE' },
  { value: 'SGD', label: 'Dolar Singapura', locale: 'en-SG' },
  { value: 'MYR', label: 'Ringgit Malaysia', locale: 'ms-MY' },
  { value: 'AUD', label: 'Dolar Australia', locale: 'en-AU' },
];

const CURRENCY_MAP = new Map(CURRENCY_OPTIONS.map((item) => [item.value, item]));

let activeCurrency = 'IDR';

export function setActiveCurrency(currency) {
  const normalized = String(currency || '').toUpperCase();
  activeCurrency = CURRENCY_MAP.has(normalized) ? normalized : 'IDR';
  return activeCurrency;
}

export function getActiveCurrency() {
  return activeCurrency;
}

export function getCurrencyConfig(currency = activeCurrency) {
  const normalized = String(currency || '').toUpperCase();
  return CURRENCY_MAP.get(normalized) || CURRENCY_MAP.get('IDR');
}

export function getCurrencySymbol(currency = activeCurrency) {
  const config = getCurrencyConfig(currency);

  try {
    return (
      new Intl.NumberFormat(config.locale, {
        style: 'currency',
        currency: config.value,
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
      })
        .formatToParts(0)
        .find((part) => part.type === 'currency')?.value || config.value
    );
  } catch {
    return config.value;
  }
}

/**
 * Format angka ke format mata uang aktif (default Rupiah Indonesia)
 * @param {number|string} amount
 * @param {boolean} showPrefix - Apakah menampilkan simbol mata uang
 * @param {string} [currency] - Kode ISO mata uang
 * @returns {string}
 */
export function formatCurrency(amount, showPrefix = true, currency = activeCurrency) {
  const config = getCurrencyConfig(currency);

  if (amount === null || amount === undefined || isNaN(Number(amount))) {
    return showPrefix ? `${getCurrencySymbol(config.value)} 0` : '0';
  }

  const num = Math.round(Number(amount));

  if (!showPrefix) {
    return new Intl.NumberFormat(config.locale, {
      maximumFractionDigits: 0,
    }).format(num);
  }

  try {
    return new Intl.NumberFormat(config.locale, {
      style: 'currency',
      currency: config.value,
      maximumFractionDigits: 0,
      minimumFractionDigits: 0,
    }).format(num);
  } catch {
    return `${config.value} ${new Intl.NumberFormat('id-ID', {
      maximumFractionDigits: 0,
    }).format(num)}`;
  }
}

/**
 * Membersihkan input string dari karakter non-digit dan mengembalikan angka
 * @param {string} value
 * @returns {number}
 */
export function parseCurrencyInput(value) {
  if (!value) return 0;
  const cleanStr = String(value).replace(/[^0-9]/g, '');
  return cleanStr ? parseInt(cleanStr, 10) : 0;
}
