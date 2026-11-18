import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Filter,
  Landmark,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppLayout } from '../../components/layout/AppLayout';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useBusiness } from '../../contexts/BusinessContext';
import { accountService } from '../../services/accountService';
import { categoryService } from '../../services/categoryService';
import {
  REPORT_PAGE_SIZE,
  REPORT_PRESETS,
  reportService,
  resolveReportPeriod,
} from '../../services/reportService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';
import {
  aggregateReportSeries,
  buildReportFileName,
  buildReportFilterLabel,
  formatReportPeriodLabel,
  getReportTypeLabel,
} from '../../utils/reportHelpers';

const SELECT_CLASS =
  'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs text-slate-700 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20';
const LABEL_CLASS =
  'text-[10px] font-semibold uppercase tracking-wider text-slate-500';

function createInitialFilters() {
  return {
    ...resolveReportPeriod('this_month'),
    accountId: '',
    categoryId: '',
    type: '',
  };
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-lg">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      {payload.map((item) => (
        <div
          key={item.dataKey}
          className="mt-1 flex items-center justify-between gap-5 text-[11px]"
        >
          <span className="flex items-center gap-1.5 text-slate-500">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            {item.name}
          </span>
          <span className="font-semibold text-slate-800">
            {formatCurrency(item.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

function SummaryValue({ label, value, tone = 'default', hint }) {
  const toneClass =
    tone === 'income'
      ? 'text-emerald-600'
      : tone === 'expense'
        ? 'text-rose-600'
        : 'text-slate-900';

  return (
    <div className="px-4 py-4 sm:px-5">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className={`mt-1.5 text-lg font-bold tracking-tight sm:text-xl ${toneClass}`}>
        {formatCurrency(value)}
      </p>
      {hint && <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{hint}</p>}
    </div>
  );
}

export function ReportsPage() {
  const { user, profile } = useAuth();
  const { activeBusiness } = useBusiness();

  const [draftFilters, setDraftFilters] = useState(createInitialFilters);
  const [filters, setFilters] = useState(createInitialFilters);
  const [filterError, setFilterError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [activeTab, setActiveTab] = useState('ringkasan');

  const [options, setOptions] = useState({ accounts: [], categories: [] });
  const [optionsError, setOptionsError] = useState('');

  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');

  const [transactions, setTransactions] = useState([]);
  const [txMeta, setTxMeta] = useState({ total: 0, page: 1, totalPages: 1 });
  const [txPage, setTxPage] = useState(1);
  const [txLoading, setTxLoading] = useState(true);
  const [txError, setTxError] = useState('');

  const [exporting, setExporting] = useState(null);
  const [exportError, setExportError] = useState('');
  const [notice, setNotice] = useState('');

  const businessId = activeBusiness?.id;
  const timezone = activeBusiness?.timezone || 'Asia/Jakarta';

  useEffect(() => {
    let isCurrent = true;

    async function loadOptions() {
      if (!businessId) return;
      setOptionsError('');

      try {
        const [accounts, categories] = await Promise.all([
          accountService.getAccounts(businessId),
          categoryService.getCategories(businessId),
        ]);

        if (isCurrent) {
          setOptions({
            accounts: accounts || [],
            categories: categories || [],
          });
        }
      } catch (error) {
        if (isCurrent) {
          setOptionsError(
            `${error.message} Filter rekening/kategori mungkin tidak lengkap.`
          );
        }
      }
    }

    loadOptions();
    return () => {
      isCurrent = false;
    };
  }, [businessId]);

  useEffect(() => {
    let isCurrent = true;

    async function loadSummary() {
      if (!businessId) return;
      setSummaryLoading(true);
      setSummaryError('');

      try {
        const data = await reportService.getSummary({
          businessId,
          ...filters,
          timezone,
        });
        if (isCurrent) setSummary(data);
      } catch (error) {
        if (isCurrent) {
          setSummary(null);
          setSummaryError(error.message);
        }
      } finally {
        if (isCurrent) setSummaryLoading(false);
      }
    }

    loadSummary();
    return () => {
      isCurrent = false;
    };
  }, [businessId, filters, reloadKey, timezone]);

  useEffect(() => {
    let isCurrent = true;

    async function loadTransactions() {
      if (!businessId) return;
      setTxLoading(true);
      setTxError('');

      try {
        const result = await reportService.getTransactions({
          businessId,
          ...filters,
          timezone,
          page: txPage,
          pageSize: REPORT_PAGE_SIZE,
        });

        if (isCurrent) {
          setTransactions(result.data);
          setTxMeta(result);
        }
      } catch (error) {
        if (isCurrent) {
          setTransactions([]);
          setTxMeta({ total: 0, page: 1, totalPages: 1 });
          setTxError(error.message);
        }
      } finally {
        if (isCurrent) setTxLoading(false);
      }
    }

    loadTransactions();
    return () => {
      isCurrent = false;
    };
  }, [businessId, filters, txPage, reloadKey, timezone]);

  const accountName = useMemo(
    () => options.accounts.find((item) => item.id === filters.accountId)?.name || '',
    [options.accounts, filters.accountId]
  );
  const categoryName = useMemo(
    () => options.categories.find((item) => item.id === filters.categoryId)?.name || '',
    [options.categories, filters.categoryId]
  );

  const filtersLabel = buildReportFilterLabel({
    accountName,
    categoryName,
    type: filters.type,
  });
  const periodLabel = formatReportPeriodLabel(filters.startDate, filters.endDate);
  const generatedBy = profile?.full_name || user?.email || 'Pengguna';
  const dailySeries = useMemo(
    () => aggregateReportSeries(summary?.daily || []),
    [summary]
  );
  const categoryOptions = draftFilters.type
    ? options.categories.filter((item) => item.type === draftFilters.type)
    : options.categories;

  const hasScopeFilter = Boolean(filters.accountId || filters.categoryId || filters.type);

  const handleDraftChange = (field, value) => {
    setDraftFilters((current) => {
      const next = { ...current, [field]: value };

      if (field === 'type' && value) {
        const selectedCategory = options.categories.find(
          (item) => item.id === current.categoryId
        );
        if (selectedCategory && selectedCategory.type !== value) {
          next.categoryId = '';
        }
      }

      return next;
    });
    setFilterError('');
  };

  const applyFilters = (nextFilters = draftFilters) => {
    if (!nextFilters.startDate || !nextFilters.endDate) {
      setFilterError('Tanggal awal dan akhir wajib diisi.');
      return;
    }

    if (nextFilters.startDate > nextFilters.endDate) {
      setFilterError('Tanggal awal tidak boleh melewati tanggal akhir.');
      return;
    }

    const start = new Date(`${nextFilters.startDate}T00:00:00`);
    const end = new Date(`${nextFilters.endDate}T00:00:00`);
    if ((end - start) / (24 * 60 * 60 * 1000) + 1 > 3660) {
      setFilterError('Rentang laporan maksimal 3660 hari.');
      return;
    }

    setFilterError('');
    setFilters({ ...nextFilters });
    setTxPage(1);
    setReloadKey((value) => value + 1);
  };

  const applyPreset = (preset) => {
    const next = {
      ...draftFilters,
      ...resolveReportPeriod(preset),
    };
    setDraftFilters(next);
    applyFilters(next);
  };

  const resetFilters = () => {
    const next = createInitialFilters();
    setDraftFilters(next);
    applyFilters(next);
  };

  const handleRetry = () => {
    setReloadKey((value) => value + 1);
  };

  const handleExport = async (format) => {
    if (!summary || exporting) return;

    setExporting(format);
    setExportError('');
    setNotice('');

    try {
      const allTransactions = await reportService.getAllTransactions({
        businessId,
        ...filters,
        timezone,
      });

      const fileName = buildReportFileName(
        activeBusiness?.name,
        filters.startDate,
        filters.endDate,
        format === 'pdf' ? 'pdf' : 'xlsx'
      );

      if (format === 'pdf') {
        const { exportFinancialReportPdf } = await import('../../utils/exportPdf');
        await exportFinancialReportPdf({
          business: activeBusiness,
          periodLabel,
          filtersLabel,
          summary,
          transactions: allTransactions,
          generatedBy,
          fileName,
        });
        setNotice('Laporan PDF berhasil dibuat dan diunduh.');
      } else {
        const { exportFinancialReportExcel } = await import('../../utils/exportExcel');
        await exportFinancialReportExcel({
          business: activeBusiness,
          summary,
          transactions: allTransactions,
          startDate: filters.startDate,
          endDate: filters.endDate,
          filtersLabel,
          generatedBy,
          fileName,
        });
        setNotice('Laporan Excel berhasil dibuat dan diunduh.');
      }
    } catch (error) {
      setExportError(error.message);
    } finally {
      setExporting(null);
    }
  };

  const renderPagination = () => {
    if (txMeta.total === 0) return null;

    return (
      <div className="flex flex-col gap-2 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="text-[11px] text-slate-500">
          Menampilkan{' '}
          <span className="font-semibold text-slate-700">
            {(txMeta.page - 1) * txMeta.pageSize + 1}–
            {Math.min(txMeta.page * txMeta.pageSize, txMeta.total)}
          </span>{' '}
          dari <span className="font-semibold text-slate-700">{txMeta.total}</span> transaksi
        </p>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            icon={ChevronLeft}
            disabled={txPage <= 1 || txLoading}
            onClick={() => setTxPage((value) => Math.max(1, value - 1))}
          >
            Sebelumnya
          </Button>
          <span className="text-[11px] font-medium text-slate-500">
            {txMeta.page} / {txMeta.totalPages}
          </span>
          <Button
            size="sm"
            variant="outline"
            icon={ChevronRight}
            iconPosition="right"
            disabled={txPage >= txMeta.totalPages || txLoading}
            onClick={() => setTxPage((value) => Math.min(txMeta.totalPages, value + 1))}
          >
            Berikutnya
          </Button>
        </div>
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-600">
              <span>Analisis Bisnis</span>
              <span className="h-1 w-1 rounded-full bg-emerald-300" />
              <span>Pemilik &amp; Admin</span>
            </div>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
              Laporan Keuangan
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Arus kas, rincian kategori, dan rekening dalam satu laporan siap unduh.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              icon={FileText}
              onClick={() => handleExport('pdf')}
              disabled={!summary || summaryLoading || Boolean(exporting)}
            >
              {exporting === 'pdf' ? 'Menyiapkan PDF...' : 'Unduh PDF'}
            </Button>
            <Button
              variant="secondary"
              icon={FileSpreadsheet}
              onClick={() => handleExport('excel')}
              disabled={!summary || summaryLoading || Boolean(exporting)}
            >
              {exporting === 'excel' ? 'Menyiapkan Excel...' : 'Unduh Excel'}
            </Button>
          </div>
        </div>

        {summaryError && (
          <Alert
            type="error"
            title="Gagal memuat laporan"
            message={summaryError}
            onClose={() => setSummaryError('')}
          />
        )}
        {txError && !summaryError && (
          <Alert type="error" message={txError} onClose={() => setTxError('')} />
        )}
        {optionsError && (
          <Alert type="warning" message={optionsError} onClose={() => setOptionsError('')} />
        )}
        {exportError && (
          <Alert type="error" message={exportError} onClose={() => setExportError('')} />
        )}
        {notice && <Alert type="success" message={notice} onClose={() => setNotice('')} />}

        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                <Filter className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-800">Filter Laporan</p>
                <p className="text-[10px] text-slate-400">
                  Periode, rekening, kategori, dan tipe transaksi.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {REPORT_PRESETS.map((preset) => {
                const period = resolveReportPeriod(preset.value);
                const isActive =
                  draftFilters.startDate === period.startDate &&
                  draftFilters.endDate === period.endDate;

                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => applyPreset(preset.value)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${
                      isActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-500 hover:border-emerald-200 hover:text-emerald-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div>
              <label className={LABEL_CLASS} htmlFor="report-start">
                Tanggal Awal
              </label>
              <input
                id="report-start"
                type="date"
                value={draftFilters.startDate}
                onChange={(event) => handleDraftChange('startDate', event.target.value)}
                className={SELECT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS} htmlFor="report-end">
                Tanggal Akhir
              </label>
              <input
                id="report-end"
                type="date"
                value={draftFilters.endDate}
                onChange={(event) => handleDraftChange('endDate', event.target.value)}
                className={SELECT_CLASS}
              />
            </div>
            <div>
              <label className={LABEL_CLASS} htmlFor="report-account">
                Rekening
              </label>
              <select
                id="report-account"
                value={draftFilters.accountId}
                onChange={(event) => handleDraftChange('accountId', event.target.value)}
                className={SELECT_CLASS}
              >
                <option value="">Semua rekening</option>
                {options.accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                    {account.is_active ? '' : ' (nonaktif)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS} htmlFor="report-category">
                Kategori
              </label>
              <select
                id="report-category"
                value={draftFilters.categoryId}
                onChange={(event) => handleDraftChange('categoryId', event.target.value)}
                className={SELECT_CLASS}
              >
                <option value="">Semua kategori</option>
                {categoryOptions.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                    {category.is_active ? '' : ' (nonaktif)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLASS} htmlFor="report-type">
                Tipe
              </label>
              <select
                id="report-type"
                value={draftFilters.type}
                onChange={(event) => handleDraftChange('type', event.target.value)}
                className={SELECT_CLASS}
              >
                <option value="">Masuk &amp; keluar</option>
                <option value="income">Kas Masuk</option>
                <option value="expense">Kas Keluar</option>
              </select>
            </div>
          </div>

          {filterError && (
            <p className="mt-2 text-[11px] font-medium text-red-600">{filterError}</p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] leading-relaxed text-slate-400">
              {periodLabel} · {filtersLabel}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" icon={RotateCcw} onClick={resetFilters}>
                Reset
              </Button>
              <Button size="sm" icon={CalendarDays} onClick={() => applyFilters()}>
                Terapkan Filter
              </Button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('ringkasan')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'ringkasan'
                ? 'bg-slate-900 text-white'
                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Ringkasan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('detail')}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'detail'
                ? 'bg-slate-900 text-white'
                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Detail Transaksi
            <span
              className={`rounded-full px-1.5 py-0.5 text-[9px] ${
                activeTab === 'detail' ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {txMeta.total}
            </span>
          </button>
        </div>

        {activeTab === 'ringkasan' ? (
          summaryLoading ? (
            <div className="space-y-4">
              <div className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />
              <div className="grid gap-4 lg:grid-cols-5">
                <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-3" />
                <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-2" />
              </div>
            </div>
          ) : summary ? (
            <div className="space-y-4">
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="flex flex-col gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div>
                    <p className="text-sm font-bold tracking-tight text-slate-900">
                      Arus Kas {periodLabel}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">{filtersLabel}</p>
                  </div>
                  <Badge variant="primary" size="xs">
                    {summary.totals.transaction_count} transaksi
                  </Badge>
                </div>

                <div className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                  <SummaryValue
                    label="Saldo Awal"
                    value={summary.totals.opening_balance}
                    hint="Sebelum periode ini"
                  />
                  <SummaryValue
                    label="Kas Masuk"
                    value={summary.totals.income}
                    tone="income"
                    hint="Pemasukan pada periode"
                  />
                  <SummaryValue
                    label="Kas Keluar"
                    value={summary.totals.expense}
                    tone="expense"
                    hint="Pengeluaran pada periode"
                  />
                  <SummaryValue
                    label="Saldo Akhir"
                    value={summary.totals.closing_balance}
                    hint="Setelah periode ini"
                  />
                </div>

                <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <p className="text-[11px] text-slate-500">
                    Arus kas bersih periode ini{' '}
                    <span
                      className={`font-bold ${
                        summary.totals.net >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {summary.totals.net >= 0 ? '+' : '-'}
                      {formatCurrency(Math.abs(summary.totals.net))}
                    </span>
                  </p>
                  {summary.transfers.count > 0 && (
                    <p className="text-[10px] text-slate-400">
                      {summary.transfers.count} transfer antar rekening ·{' '}
                      {formatCurrency(summary.transfers.total)} tidak dihitung sebagai arus kas
                    </p>
                  )}
                </div>
              </div>

              {hasScopeFilter && (
                <p className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-[11px] leading-relaxed text-amber-800">
                  Saldo awal dan akhir dihitung dari seluruh mutasi rekening pada periode.
                  Filter kategori/tipe hanya memengaruhi kas masuk, kas keluar, dan rincian.
                </p>
              )}

              <div className="grid gap-4 lg:grid-cols-5">
                <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-3">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
                    <div>
                      <p className="text-sm font-bold tracking-tight text-slate-900">
                        Tren Arus Kas
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500">
                        {summary.daily.length > 45
                          ? 'Dikelompokkan per bulan'
                          : 'Pergerakan harian pada periode'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-[10px] text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Masuk
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                        Keluar
                      </span>
                    </div>
                  </div>

                  <div className="h-64 px-2 py-4 sm:h-72 sm:px-3">
                    {summary.totals.transaction_count === 0 ? (
                      <div className="flex h-full flex-col items-center justify-center text-center">
                        <BarChart3 className="h-7 w-7 text-slate-300" />
                        <p className="mt-2 text-xs font-medium text-slate-600">
                          Belum ada transaksi
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          Coba ubah periode atau filter laporan.
                        </p>
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={dailySeries}
                          margin={{ top: 4, right: 6, left: 0, bottom: 0 }}
                          barGap={2}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 9, fill: '#94A3B8' }}
                            axisLine={false}
                            tickLine={false}
                            minTickGap={20}
                          />
                          <YAxis
                            tick={{ fontSize: 9, fill: '#94A3B8' }}
                            axisLine={false}
                            tickLine={false}
                            width={46}
                            tickFormatter={(value) =>
                              new Intl.NumberFormat('id-ID', {
                                notation: 'compact',
                                maximumFractionDigits: 0,
                              }).format(value)
                            }
                          />
                          <Tooltip content={<ChartTooltip />} cursor={{ fill: '#F8FAFC' }} />
                          <Bar
                            dataKey="income"
                            name="Kas Masuk"
                            fill="#10B981"
                            radius={[3, 3, 0, 0]}
                            maxBarSize={26}
                          />
                          <Bar
                            dataKey="expense"
                            name="Kas Keluar"
                            fill="#F43F5E"
                            radius={[3, 3, 0, 0]}
                            maxBarSize={26}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm lg:col-span-2">
                  <div className="border-b border-slate-100 px-4 py-3.5 sm:px-5">
                    <p className="text-sm font-bold tracking-tight text-slate-900">
                      Komposisi Kategori
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      Kategori dengan nilai terbesar
                    </p>
                  </div>

                  {summary.by_category.length === 0 ? (
                    <div className="px-4 py-10 text-center text-xs text-slate-500">
                      Tidak ada kategori pada periode ini.
                    </div>
                  ) : (
                    <div className="space-y-3.5 px-4 py-4 sm:px-5">
                      {summary.by_category.slice(0, 7).map((category) => {
                        const maxTotal = Math.max(
                          ...summary.by_category.map((item) => Number(item.total) || 0),
                          1
                        );
                        const percentage = Math.max(
                          4,
                          Math.round(((Number(category.total) || 0) / maxTotal) * 100)
                        );

                        return (
                          <div key={`${category.category_id}-${category.type}`}>
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex min-w-0 items-center gap-1.5">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: category.category_color }}
                                />
                                <span className="truncate text-[11px] font-semibold text-slate-700">
                                  {category.category_name}
                                </span>
                                <span className="shrink-0 text-[9px] text-slate-400">
                                  {category.transaction_count}×
                                </span>
                              </span>
                              <span
                                className={`shrink-0 text-[11px] font-bold ${
                                  category.type === 'income'
                                    ? 'text-emerald-600'
                                    : 'text-rose-600'
                                }`}
                              >
                                {formatCurrency(category.total)}
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full rounded-full ${
                                  category.type === 'income' ? 'bg-emerald-400' : 'bg-rose-400'
                                }`}
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
                  <div>
                    <p className="text-sm font-bold tracking-tight text-slate-900">
                      Arus Kas per Rekening
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      Sebaran transaksi berdasarkan sumber dana
                    </p>
                  </div>
                  <Landmark className="h-4 w-4 text-slate-300" />
                </div>

                {summary.by_account.length === 0 ? (
                  <div className="px-4 py-8 text-center text-xs text-slate-500">
                    Tidak ada rekening dengan transaksi pada periode ini.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {summary.by_account.map((account) => (
                      <div
                        key={account.account_id}
                        className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                            <Wallet className="h-4 w-4" />
                          </span>
                          <div>
                            <p className="text-xs font-semibold text-slate-800">
                              {account.account_name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {account.transaction_count} transaksi
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-[10px]">
                          <span className="text-slate-500">
                            Masuk{' '}
                            <span className="font-semibold text-emerald-600">
                              {formatCurrency(account.income)}
                            </span>
                          </span>
                          <span className="text-slate-500">
                            Keluar{' '}
                            <span className="font-semibold text-rose-600">
                              {formatCurrency(account.expense)}
                            </span>
                          </span>
                          <span className="font-semibold text-slate-800">
                            Net {account.net >= 0 ? '+' : '-'}
                            {formatCurrency(Math.abs(account.net))}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-12 text-center shadow-sm">
              <p className="text-sm font-semibold text-slate-800">Laporan belum tersedia</p>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Periksa pesan kesalahan di atas, lalu muat ulang laporan.
              </p>
              <Button size="sm" icon={RefreshCw} className="mt-4" onClick={handleRetry}>
                Muat Ulang
              </Button>
            </div>
          )
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
            <div className="flex flex-col gap-1.5 border-b border-slate-100 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div>
                <p className="text-sm font-bold tracking-tight text-slate-900">
                  Detail Transaksi
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {periodLabel} · {filtersLabel}
                </p>
              </div>
              <Badge variant="neutral" size="xs">
                {getReportTypeLabel(filters.type)}
              </Badge>
            </div>

            {txLoading ? (
              <div className="space-y-2 p-4">
                {[1, 2, 3, 4, 5].map((item) => (
                  <div
                    key={item}
                    className="h-12 animate-pulse rounded-xl bg-slate-50"
                  />
                ))}
              </div>
            ) : transactions.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-12 text-center">
                <FileText className="h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-semibold text-slate-800">
                  Tidak ada transaksi
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Ubah periode atau filter untuk melihat data lainnya.
                </p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/60 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                        <th className="px-4 py-2.5 sm:px-5">Tanggal</th>
                        <th className="px-3 py-2.5">Kategori</th>
                        <th className="px-3 py-2.5">Rekening</th>
                        <th className="px-3 py-2.5">Keterangan</th>
                        <th className="px-3 py-2.5">Dicatat</th>
                        <th className="px-4 py-2.5 text-right sm:px-5">Nominal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {transactions.map((transaction) => (
                        <tr key={transaction.id} className="hover:bg-slate-50/60">
                          <td className="whitespace-nowrap px-4 py-3 sm:px-5">
                            <p className="text-[11px] font-semibold text-slate-700">
                              {formatDate(transaction.transaction_date, 'dd MMM yyyy')}
                            </p>
                            <p className="text-[9px] text-slate-400">
                              {formatDate(transaction.transaction_date, 'HH:mm')}
                            </p>
                          </td>
                          <td className="px-3 py-3">
                            <span className="flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: transaction.category_color }}
                              />
                              <span className="text-[11px] text-slate-600">
                                {transaction.category_name}
                              </span>
                            </span>
                          </td>
                          <td className="px-3 py-3 text-[11px] text-slate-600">
                            {transaction.account_name}
                          </td>
                          <td className="max-w-[260px] px-3 py-3">
                            <p
                              className="truncate text-[11px] text-slate-500"
                              title={transaction.notes || ''}
                            >
                              {transaction.notes || '—'}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-[10px] text-slate-500">
                            {transaction.recorded_by_name}
                          </td>
                          <td
                            className={`whitespace-nowrap px-4 py-3 text-right text-[11px] font-bold sm:px-5 ${
                              transaction.type === 'income'
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                            }`}
                          >
                            {transaction.type === 'income' ? '+' : '-'}
                            {formatCurrency(transaction.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-slate-100 md:hidden">
                  {transactions.map((transaction) => (
                    <div key={transaction.id} className="flex gap-3 px-4 py-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          transaction.type === 'income'
                            ? 'bg-emerald-50 text-emerald-600'
                            : 'bg-rose-50 text-rose-600'
                        }`}
                      >
                        {transaction.type === 'income' ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-xs font-semibold text-slate-800">
                            {transaction.category_name}
                          </p>
                          <p
                            className={`shrink-0 text-xs font-bold ${
                              transaction.type === 'income'
                                ? 'text-emerald-600'
                                : 'text-rose-600'
                            }`}
                          >
                            {transaction.type === 'income' ? '+' : '-'}
                            {formatCurrency(transaction.amount)}
                          </p>
                        </div>
                        <p className="mt-0.5 text-[10px] text-slate-400">
                          {formatDate(transaction.transaction_date, 'dd MMM yyyy · HH:mm')}
                          {' · '}
                          {transaction.account_name}
                          {' · '}
                          {transaction.recorded_by_name}
                        </p>
                        {transaction.notes && (
                          <p className="mt-1 line-clamp-2 text-[10px] text-slate-500">
                            {transaction.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {renderPagination()}
              </>
            )}
          </div>
        )}

        <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-3 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <p>
            Laporan hanya dapat diakses Pemilik dan Admin. Data dihitung langsung oleh database
            berdasarkan bisnis aktif, sehingga tidak bercampur dengan bisnis lain.
          </p>
        </div>
      </div>
    </AppLayout>
  );
}

export default ReportsPage;
