import { formatCurrency } from './formatCurrency';
import { formatDate, formatDateTime } from './formatDate';

const EMERALD = [5, 150, 105];
const INK = [15, 23, 42];
const MUTED = [100, 116, 139];
const BORDER = [226, 232, 240];

function cleanText(value, fallback = '-') {
  const text = String(value ?? '').trim();
  return text || fallback;
}

function truncate(value, maxLength) {
  const text = cleanText(value, '');
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(1, maxLength - 1))}…`;
}

function drawFirstPageHeader(doc, { business, periodLabel, filtersLabel }) {
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(...EMERALD);
  doc.rect(0, 0, pageWidth, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(truncate(business?.name || 'Bisnis Anda', 60), 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Laporan Arus Kas', 14, 19);
  doc.text(periodLabel, 14, 24.5);

  doc.setFontSize(7.5);
  doc.text('Dibuat dengan CashFlow UMKM', pageWidth - 14, 12, { align: 'right' });
  doc.text(
    `Dicetak ${formatDateTime(new Date())}`,
    pageWidth - 14,
    17.5,
    { align: 'right' }
  );
  doc.text(truncate(filtersLabel, 82), pageWidth - 14, 23, { align: 'right' });
}

function drawContinuationHeader(doc, businessName) {
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(...EMERALD);
  doc.rect(0, 0, pageWidth, 16, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(truncate(businessName || 'Bisnis Anda', 70), 14, 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Laporan Arus Kas', pageWidth - 14, 10, { align: 'right' });
}

function drawSummaryBoxes(doc, summary) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const gap = 4;
  const boxWidth = (pageWidth - margin * 2 - gap * 3) / 4;
  const boxHeight = 19;
  const top = 38;

  const items = [
    { label: 'SALDO AWAL', value: summary.totals.opening_balance },
    { label: 'KAS MASUK', value: summary.totals.income },
    { label: 'KAS KELUAR', value: summary.totals.expense },
    { label: 'SALDO AKHIR', value: summary.totals.closing_balance },
  ];

  items.forEach((item, index) => {
    const x = margin + index * (boxWidth + gap);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(x, top, boxWidth, boxHeight, 1.5, 1.5, 'FD');

    doc.setTextColor(...MUTED);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.text(item.label, x + 3.5, top + 5.5);

    doc.setTextColor(...INK);
    doc.setFontSize(10);
    doc.text(formatCurrency(item.value), x + 3.5, top + 13.5);
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...MUTED);
  doc.text(
    `Arus kas bersih periode ini: ${summary.totals.net >= 0 ? '+' : '-'}${formatCurrency(
      Math.abs(summary.totals.net)
    )} · ${summary.totals.transaction_count.toLocaleString('id-ID')} transaksi`,
    margin,
    top + boxHeight + 6
  );
}

function drawFooters(doc) {
  const pageCount = doc.internal.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...BORDER);
    doc.line(14, pageHeight - 11, pageWidth - 14, pageHeight - 11);
    doc.setTextColor(...MUTED);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(
      'Dokumen dibuat otomatis dari data transaksi CashFlow UMKM.',
      14,
      pageHeight - 7
    );
    doc.text(`Halaman ${page} dari ${pageCount}`, pageWidth - 14, pageHeight - 7, {
      align: 'right',
    });
  }
}

export async function exportFinancialReportPdf({
  business,
  periodLabel,
  filtersLabel,
  summary,
  transactions,
  generatedBy,
  fileName,
}) {
  const [{ jsPDF }, autoTableModule] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);
  const autoTable = autoTableModule.default || autoTableModule.autoTable || autoTableModule;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  drawFirstPageHeader(doc, { business, periodLabel, filtersLabel });
  drawSummaryBoxes(doc, summary);

  doc.setTextColor(...MUTED);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    'Saldo awal dan akhir dihitung dari seluruh mutasi rekening pada periode; filter kategori/tipe hanya memengaruhi angka arus kas.',
    14,
    69
  );

  if (summary?.transfers?.count > 0) {
    doc.text(
      `Transfer antar rekening: ${summary.transfers.count} transaksi senilai ${formatCurrency(
        summary.transfers.total
      )} (tidak dihitung sebagai pemasukan/pengeluaran).`,
      14,
      73
    );
  }

  const body =
    transactions.length > 0
      ? transactions.map((transaction, index) => [
          index + 1,
          formatDate(transaction.transaction_date, 'dd MMM yy'),
          transaction.type === 'income' ? 'Masuk' : 'Keluar',
          cleanText(transaction.category_name),
          cleanText(transaction.account_name),
          truncate(transaction.notes, 62),
          truncate(transaction.recorded_by_name, 22),
          {
            content: `${transaction.type === 'income' ? '+' : '-'}${formatCurrency(
              transaction.amount
            )}`,
            styles: {
              halign: 'right',
              textColor: transaction.type === 'income' ? EMERALD : [190, 18, 60],
              fontStyle: 'bold',
            },
          },
        ])
      : [
          [
            {
              content: 'Tidak ada transaksi pada periode dan filter yang dipilih.',
              colSpan: 8,
              styles: { halign: 'center', textColor: MUTED, fontStyle: 'italic' },
            },
          ],
        ];

  autoTable(doc, {
    startY: 77,
    head: [
      [
        'No',
        'Tanggal',
        'Tipe',
        'Kategori',
        'Rekening',
        'Keterangan',
        'Dicatat Oleh',
        'Nominal',
      ],
    ],
    body,
    theme: 'grid',
    margin: { top: 22, right: 14, bottom: 15, left: 14 },
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: { top: 2, right: 1.8, bottom: 2, left: 1.8 },
      lineColor: BORDER,
      lineWidth: 0.15,
      textColor: INK,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: EMERALD,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.2,
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 22 },
      2: { cellWidth: 17 },
      3: { cellWidth: 36 },
      4: { cellWidth: 32 },
      5: { cellWidth: 83 },
      6: { cellWidth: 29 },
      7: { cellWidth: 42 },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawContinuationHeader(doc, business?.name);
      }
    },
  });

  const finalY = doc.lastAutoTable?.finalY || 80;
  let noteY = Math.min(finalY + 8, doc.internal.pageSize.getHeight() - 24);

  doc.setTextColor(...MUTED);
  doc.setFontSize(7);
  doc.text(`Disusun oleh: ${cleanText(generatedBy, 'Pengguna')}`, 14, noteY);
  doc.text(
    `Total ditampilkan: ${transactions.length.toLocaleString('id-ID')} transaksi`,
    pageWidth - 14,
    noteY,
    { align: 'right' }
  );

  drawFooters(doc);
  doc.save(fileName);
}
