import { formatDate } from './formatDate';
import { formatReportPeriodLabel } from './reportHelpers';

function setNumberFormat(sheet, range, formatCode) {
  if (!sheet['!ref']) return;
  const decoded = range;
  if (!decoded) return;

  const [startCell, endCell] = decoded.split(':');
  const start = parseCell(startCell);
  const end = parseCell(endCell || startCell);

  for (let row = start.row; row <= end.row; row += 1) {
    for (let column = start.column; column <= end.column; column += 1) {
      const address = `${columnName(column)}${row + 1}`;
      if (sheet[address] && typeof sheet[address].v === 'number') {
        sheet[address].z = formatCode;
      }
    }
  }
}

function parseCell(address) {
  const match = /^([A-Z]+)(\d+)$/.exec(address);
  const letters = match?.[1] || 'A';
  let column = 0;

  for (let index = 0; index < letters.length; index += 1) {
    column = column * 26 + (letters.charCodeAt(index) - 64);
  }

  return {
    column: column - 1,
    row: Number(match?.[2] || 1) - 1,
  };
}

function columnName(index) {
  let value = index + 1;
  let name = '';

  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }

  return name;
}

function normalizeSheetName(name) {
  return String(name || 'Sheet').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
}

export async function exportFinancialReportExcel({
  business,
  summary,
  transactions,
  startDate,
  endDate,
  filtersLabel,
  generatedBy,
  fileName,
}) {
  const module = await import('xlsx');
  const XLSX = module.default || module;

  const workbook = XLSX.utils.book_new();
  workbook.Props = {
    Title: 'Laporan Arus Kas',
    Subject: `Periode ${formatReportPeriodLabel(startDate, endDate)}`,
    Author: String(generatedBy || 'CashFlow UMKM'),
    Company: String(business?.name || 'CashFlow UMKM'),
    CreatedDate: new Date(),
  };

  const summaryRows = [
    ['LAPORAN ARUS KAS'],
    [business?.name || 'Bisnis Anda'],
    ['Periode', formatReportPeriodLabel(startDate, endDate)],
    ['Filter', filtersLabel],
    ['Disusun oleh', generatedBy || 'Pengguna'],
    [],
    ['RINGKASAN KEUANGAN'],
    ['Saldo Awal', summary.totals.opening_balance],
    ['Kas Masuk', summary.totals.income],
    ['Kas Keluar', summary.totals.expense],
    ['Arus Kas Bersih', summary.totals.net],
    ['Saldo Akhir', summary.totals.closing_balance],
    ['Jumlah Transaksi', summary.totals.transaction_count],
    [],
    ['TRANSFER INTERNAL'],
    ['Jumlah Transfer', summary.transfers.count],
    ['Nilai Transfer', summary.transfers.total],
    ['Catatan', 'Transfer antar rekening tidak dihitung sebagai pemasukan atau pengeluaran.'],
    [],
    ['RINCIAN KATEGORI'],
    ['Kategori', 'Tipe', 'Jumlah Transaksi', 'Total'],
    ...summary.by_category.map((item) => [
      item.category_name,
      item.type === 'income' ? 'Kas Masuk' : 'Kas Keluar',
      item.transaction_count,
      item.total,
    ]),
    [],
    ['RINCIAN REKENING'],
    ['Rekening', 'Kas Masuk', 'Kas Keluar', 'Arus Kas Bersih', 'Jumlah Transaksi'],
    ...summary.by_account.map((item) => [
      item.account_name,
      item.income,
      item.expense,
      item.net,
      item.transaction_count,
    ]),
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [
    { wch: 36 },
    { wch: 20 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
  ];
  summarySheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 4 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 4 } },
    { s: { r: 6, c: 0 }, e: { r: 6, c: 4 } },
    { s: { r: 14, c: 0 }, e: { r: 14, c: 4 } },
  ];
  setNumberFormat(
    summarySheet,
    `B1:E${summaryRows.length}`,
    '#,##0;[Red]-#,##0'
  );

  XLSX.utils.book_append_sheet(
    workbook,
    summarySheet,
    normalizeSheetName('Ringkasan')
  );

  const detailRows = [
    [
      'No',
      'Tanggal',
      'Waktu',
      'Tipe',
      'Kategori',
      'Rekening',
      'Catatan',
      'Dicatat Oleh',
      'Nominal',
    ],
    ...transactions.map((transaction, index) => [
      index + 1,
      formatDate(transaction.transaction_date, 'dd/MM/yyyy'),
      formatDate(transaction.transaction_date, 'HH:mm'),
      transaction.type === 'income' ? 'Kas Masuk' : 'Kas Keluar',
      transaction.category_name || 'Tanpa Kategori',
      transaction.account_name || 'Tanpa Rekening',
      transaction.notes || '',
      transaction.recorded_by_name || 'Pengguna',
      transaction.type === 'income' ? transaction.amount : -transaction.amount,
    ]),
  ];

  if (transactions.length === 0) {
    detailRows.push(['', '', '', '', '', '', 'Tidak ada transaksi pada periode ini.', '', '']);
  }

  const detailSheet = XLSX.utils.aoa_to_sheet(detailRows);
  detailSheet['!cols'] = [
    { wch: 6 },
    { wch: 13 },
    { wch: 8 },
    { wch: 13 },
    { wch: 24 },
    { wch: 24 },
    { wch: 48 },
    { wch: 22 },
    { wch: 18 },
  ];
  detailSheet['!autofilter'] = {
    ref: `A1:I${Math.max(1, detailRows.length)}`,
  };

  if (transactions.length > 0) {
    setNumberFormat(
      detailSheet,
      `I2:I${detailRows.length}`,
      '#,##0;[Red]-#,##0'
    );
  }

  XLSX.utils.book_append_sheet(
    workbook,
    detailSheet,
    normalizeSheetName('Detail Transaksi')
  );

  XLSX.writeFile(workbook, fileName, { compression: true });
}
