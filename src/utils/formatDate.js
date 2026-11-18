import { format, isValid, parseISO } from 'date-fns';
import { id } from 'date-fns/locale';

/**
 * Format tanggal ke format standar Indonesia (e.g. 18 November 2026)
 * @param {Date|string} date
 * @param {string} formatStr
 * @returns {string}
 */
export function formatDate(date, formatStr = 'dd MMMM yyyy') {
  if (!date) return '-';
  const d = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(d)) return '-';
  return format(d, formatStr, { locale: id });
}

/**
 * Format tanggal dan waktu (e.g. 18 Nov 2026, 14:30)
 * @param {Date|string} date
 * @returns {string}
 */
export function formatDateTime(date) {
  return formatDate(date, 'dd MMM yyyy, HH:mm');
}

/**
 * Format jam menit (e.g. 14:30)
 * @param {Date|string} date
 * @returns {string}
 */
export function formatTime(date) {
  return formatDate(date, 'HH:mm');
}
