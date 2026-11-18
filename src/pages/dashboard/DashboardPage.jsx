import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  CircleDollarSign,
  Clock3,
  Landmark,
  Loader2,
  Plus,
  ReceiptText,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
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
import {
  DASHBOARD_PRESETS,
  dashboardService,
  resolveDashboardPeriod,
} from '../../services/dashboardService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { ACCOUNT_TYPE_LABELS } from '../../utils/transactionHelpers';

function compactCurrency(value) {
  const amount = Number(value) || 0;
  if (Math.abs(amount) >= 1000000000) {
    return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(amount / 1000000000)} M`;
  }
  if (Math.abs(amount) >= 1000000) {
    return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(amount / 1000000)} jt`;
  }
  if (Math.abs(amount) >= 1000) {
    return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount / 1000)} rb`;
  }
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount);
}

function deltaPercent(current, previous) {
  const currentValue = Number(current) || 0;
  const previousValue = Number(previous) || 0;
  if (previousValue === 0) return currentValue === 0 ? 0 : 100;
  return ((currentValue - previousValue) / Math.abs(previousValue)) * 100;
}

function formatDelta(value) {
  if (!Number.isFinite(value)) return '0%';
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-lg">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {formatDate(`${label}T00:00:00`, 'dd MMM yyyy')}
      </p>
      {payload.map((item) => (
        <div key={item.dataKey} className="mt-1 flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-slate-500">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: item.color }}
            />
            {item.dataKey === 'income' ? 'Kas Masuk' : item.dataKey === 'expense' ? 'Kas Keluar' : 'Net'}
          </span>
          <span className="font-semibold text-slate-900">{formatCurrency(item.value)}</span>
        </div>
      ))}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-52 animate-pulse rounded-3xl bg-slate-200/70" />
      <div className="grid gap-3 sm:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div key={item} className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.6fr,1fr]">
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user, profile } = useAuth();
  const { activeBusiness, activeRole } = useBusiness();

  const [preset, setPreset] = useState('30d');
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const requestId = useRef(0);

  const canViewReports = activeRole === 'owner' || activeRole === 'admin';
  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Pengguna';

  const period = useMemo(() => resolveDashboardPeriod(preset), [preset]);

  const loadDashboard = useCallback(
    async (showFullLoading = true) => {
      if (!activeBusiness?.id) return;

      const currentRequest = requestId.current + 1;
      requestId.current = currentRequest;

      if (showFullLoading) {
        setIsLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setError('');

      try {
        const result = await dashboardService.getDashboard({
          businessId: activeBusiness.id,
          startDate: period.startDate,
          endDate: period.endDate,
          timezone: activeBusiness.timezone || 'Asia/Jakarta',
        });

        if (requestId.current === currentRequest) {
          setData(result);
        }
      } catch (loadError) {
        if (requestId.current === currentRequest) {
          setError(loadError.message);
        }
      } finally {
        if (requestId.current === currentRequest) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [activeBusiness?.id, activeBusiness?.timezone, period.startDate, period.endDate]
  );

  useEffect(() => {
    loadDashboard(true);
  }, [loadDashboard]);

  const totals = data?.totals || {};
  const balance = data?.balance || { total: 0, account_count: 0 };
  const debts = data?.debts || {
    outstanding: 0,
    active_count: 0,
    overdue_total: 0,
    overdue_count: 0,
    due_soon_total: 0,
    due_soon_count: 0,
  };
  const receivables = data?.receivables || {
    outstanding: 0,
    active_count: 0,
    overdue_total: 0,
    overdue_count: 0,
    due_soon_total: 0,
    due_soon_count: 0,
  };

  const daily = useMemo(
    () =>
      (data?.daily || []).map((item) => ({
        date: item.date,
        income: Number(item.income) || 0,
        expense: Number(item.expense) || 0,
        net: (Number(item.income) || 0) - (Number(item.expense) || 0),
      })),
    [data]
  );

  const expenseCategories = data?.expense_categories || [];
  const maxCategoryTotal = Math.max(
    1,
    ...expenseCategories.map((category) => Number(category.total) || 0)
  );
  const recentTransactions = data?.recent_transactions || [];
  const accounts = data?.accounts || [];

  const incomeDelta = deltaPercent(totals.income, totals.previous_income);
  const expenseDelta = deltaPercent(totals.expense, totals.previous_expense);
  const netValue = Number(totals.net) || 0;
  const netPositive = netValue >= 0;
  const netDelta = deltaPercent(totals.net, totals.previous_net);
  const totalDueSoon = (debts.due_soon_count || 0) + (receivables.due_soon_count || 0);
  const totalOverdue = (debts.overdue_count || 0) + (receivables.overdue_count || 0);

  const greeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 11) return 'Selamat pagi';
    if (hour < 15) return 'Selamat siang';
    if (hour < 18) return 'Selamat sore';
    return 'Selamat malam';
  }, []);

  return (
    <AppLayout>
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-600">
              {greeting}
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
              {displayName.split(' ')[0]}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Ringkasan keuangan <span className="font-semibold text-slate-700">{activeBusiness?.name}</span>{' '}
              untuk {formatDate(`${period.startDate}T00:00:00`, 'd MMM')} –{' '}
              {formatDate(`${period.endDate}T00:00:00`, 'd MMM yyyy')}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              {DASHBOARD_PRESETS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setPreset(option.value)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    preset === option.value
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => loadDashboard(false)}
              disabled={isRefreshing}
              icon={isRefreshing ? Loader2 : RefreshCw}
              aria-label="Muat ulang dashboard"
            >
              <span className="hidden sm:inline">Muat Ulang</span>
            </Button>
          </div>
        </div>

        {error && (
          <Alert type="error" title="Gagal memuat dashboard" message={error} />
        )}

        {isLoading && !data ? (
          <DashboardSkeleton />
        ) : (
          <>
            <section className="relative overflow-hidden rounded-3xl bg-slate-950 p-5 text-white shadow-xl shadow-slate-900/10 sm:p-6">
              <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-emerald-500/20 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-teal-400/10 blur-3xl" />

              <div className="relative grid gap-5 lg:grid-cols-[1.15fr,1fr] lg:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-emerald-300">
                      <Wallet className="h-4 w-4" />
                    </span>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">
                      Total Saldo Kas
                    </p>
                  </div>

                  <p className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                    {formatCurrency(balance.total)}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {balance.account_count || 0} rekening aktif
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Arus kas bersih{' '}
                      <span className={netPositive ? 'font-semibold text-emerald-300' : 'font-semibold text-red-300'}>
                        {netPositive ? '+' : ''}
                        {formatCurrency(netValue)}
                      </span>
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      to="/transactions?new=income"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-400"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Catat Transaksi
                    </Link>
                    <Link
                      to="/debts"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10"
                    >
                      <ReceiptText className="h-3.5 w-3.5" />
                      Utang &amp; Piutang
                    </Link>
                    {canViewReports && (
                      <Link
                        to="/reports"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        Laporan
                      </Link>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 backdrop-blur">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Kas Masuk
                      </p>
                      <ArrowDownLeft className="h-4 w-4 text-emerald-300" />
                    </div>
                    <p className="mt-1.5 text-lg font-bold tracking-tight text-white">
                      {formatCurrency(totals.income)}
                    </p>
                    <p
                      className={`mt-0.5 flex items-center gap-1 text-[10px] ${
                        incomeDelta >= 0 ? 'text-emerald-300' : 'text-red-300'
                      }`}
                    >
                      {incomeDelta >= 0 ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : (
                        <TrendingDown className="h-3 w-3" />
                      )}
                      {formatDelta(incomeDelta)} dari periode sebelumnya
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 backdrop-blur">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Kas Keluar
                      </p>
                      <ArrowUpRight className="h-4 w-4 text-red-300" />
                    </div>
                    <p className="mt-1.5 text-lg font-bold tracking-tight text-white">
                      {formatCurrency(totals.expense)}
                    </p>
                    <p
                      className={`mt-0.5 flex items-center gap-1 text-[10px] ${
                        expenseDelta <= 0 ? 'text-emerald-300' : 'text-red-300'
                      }`}
                    >
                      {expenseDelta <= 0 ? (
                        <TrendingDown className="h-3 w-3" />
                      ) : (
                        <TrendingUp className="h-3 w-3" />
                      )}
                      {formatDelta(expenseDelta)} dari periode sebelumnya
                    </p>
                  </div>

                  <div className="col-span-2 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5">
                    <div className="flex items-center gap-2">
                      <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                      <span className="text-[11px] text-slate-300">
                        {totals.transaction_count || 0} transaksi tercatat
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-semibold ${
                        netDelta >= 0 ? 'text-emerald-300' : 'text-red-300'
                      }`}
                    >
                      Net {formatDelta(netDelta)}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            <section className="grid gap-3 sm:grid-cols-3">
              <Link
                to="/debts"
                className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all hover:border-red-200 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                  <Badge variant={debts.overdue_count > 0 ? 'danger' : 'neutral'}>
                    {debts.overdue_count || 0} jatuh tempo
                  </Badge>
                </div>
                <p className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Utang Aktif
                </p>
                <p className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                  {formatCurrency(debts.outstanding)}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  {debts.active_count || 0} catatan · {formatCurrency(debts.due_soon_total)} jatuh tempo ≤7 hari
                </p>
              </Link>

              <Link
                to="/debts"
                className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-all hover:border-emerald-200 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <ArrowDownLeft className="h-4 w-4" />
                  </span>
                  <Badge variant={receivables.overdue_count > 0 ? 'warning' : 'neutral'}>
                    {receivables.overdue_count || 0} jatuh tempo
                  </Badge>
                </div>
                <p className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Piutang Aktif
                </p>
                <p className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                  {formatCurrency(receivables.outstanding)}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  {receivables.active_count || 0} catatan · {formatCurrency(receivables.due_soon_total)} jatuh tempo ≤7 hari
                </p>
              </Link>

              <div
                className={`rounded-2xl border p-4 shadow-sm ${
                  totalOverdue > 0
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-slate-200/80 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      totalOverdue > 0
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <CalendarClock className="h-4 w-4" />
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {totalOverdue > 0 ? 'Perlu perhatian' : 'Terkendali'}
                  </span>
                </div>
                <p className="mt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Jatuh Tempo Terdekat
                </p>
                <p className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
                  {totalDueSoon} catatan
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {totalOverdue > 0
                    ? `${totalOverdue} catatan sudah melewati jatuh tempo.`
                    : 'Tidak ada tagihan yang melewati jatuh tempo.'}
                </p>
              </div>
            </section>

            <section className="grid gap-4 lg:grid-cols-[1.65fr,1fr]">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-slate-900">Arus Kas</h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Pergerakan kas masuk dan keluar per hari.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] font-medium text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      Masuk
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-red-400" />
                      Keluar
                    </span>
                  </div>
                </div>

                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={daily} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10b981" stopOpacity={0.24} />
                          <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#f87171" stopOpacity={0.16} />
                          <stop offset="100%" stopColor="#f87171" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                      <XAxis
                        dataKey="date"
                        tickLine={false}
                        axisLine={false}
                        minTickGap={28}
                        tick={{ fontSize: 9, fill: '#94a3b8' }}
                        tickFormatter={(value) => formatDate(`${value}T00:00:00`, 'd MMM')}
                      />
                      <YAxis
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        tick={{ fontSize: 9, fill: '#94a3b8' }}
                        tickFormatter={(value) => compactCurrency(value)}
                      />
                      <Tooltip content={<ChartTooltip />} />
                      <Area
                        type="monotone"
                        dataKey="income"
                        stroke="#10b981"
                        strokeWidth={2}
                        fill="url(#incomeFill)"
                        dot={false}
                        activeDot={{ r: 4, strokeWidth: 0 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="expense"
                        stroke="#f87171"
                        strokeWidth={2}
                        fill="url(#expenseFill)"
                        dot={false}
                        activeDot={{ r: 4, strokeWidth: 0 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="net"
                        stroke="#0f172a"
                        strokeWidth={1.25}
                        strokeDasharray="4 4"
                        dot={false}
                        activeDot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                {totals.transaction_count === 0 && (
                  <div className="mt-2 flex items-center justify-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    <CircleDollarSign className="h-4 w-4 text-slate-400" />
                    Belum ada transaksi pada periode ini.
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-slate-900">
                      Pengeluaran Terbesar
                    </h2>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Kategori pengeluaran pada periode ini.
                    </p>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-500">
                    {expenseCategories.length} kategori
                  </span>
                </div>

                {expenseCategories.length === 0 ? (
                  <div className="mt-6 flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-center">
                    <ReceiptText className="h-7 w-7 text-slate-300" />
                    <p className="mt-2 text-xs font-medium text-slate-600">Belum ada pengeluaran</p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Data akan muncul setelah kas keluar dicatat.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3.5">
                    {expenseCategories.map((category) => {
                      const total = Number(category.total) || 0;
                      const width = Math.max(4, (total / maxCategoryTotal) * 100);
                      return (
                        <div key={category.id}>
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-2 text-[11px] font-medium text-slate-700">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: category.color || '#64748b' }}
                              />
                              <span className="truncate">{category.name}</span>
                            </span>
                            <span className="shrink-0 text-[10px] font-semibold text-slate-500">
                              {formatCurrency(total)}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${width}%`,
                                backgroundColor: category.color || '#64748b',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                      <span className="text-[10px] text-slate-400">Total pengeluaran</span>
                      <span className="text-xs font-bold text-slate-900">
                        {formatCurrency(totals.expense)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </section>

            <section className="grid gap-4 lg:grid-cols-[1.45fr,1fr]">
              <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-slate-900">
                      Transaksi Terbaru
                    </h2>
                    <p className="mt-0.5 text-[10px] text-slate-500">Periode yang dipilih</p>
                  </div>
                  <Link
                    to="/transactions"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    Lihat semua
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {recentTransactions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                    <ReceiptText className="h-8 w-8 text-slate-300" />
                    <p className="mt-2 text-xs font-medium text-slate-600">
                      Belum ada transaksi
                    </p>
                    <Link
                      to="/transactions?new=income"
                      className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Catat transaksi pertama
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentTransactions.map((transaction) => {
                      const isIncome = transaction.type === 'income';
                      return (
                        <Link
                          key={transaction.id}
                          to="/transactions"
                          className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50/80 sm:px-5"
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                              isIncome
                                ? 'bg-emerald-50 text-emerald-600'
                                : 'bg-red-50 text-red-600'
                            }`}
                          >
                            {isIncome ? (
                              <ArrowDownLeft className="h-4 w-4" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-slate-900">
                              {transaction.category_name}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-slate-400">
                              {transaction.account_name}
                              {transaction.recorded_by ? ` · ${transaction.recorded_by}` : ''}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p
                              className={`text-xs font-bold ${
                                isIncome ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {isIncome ? '+' : '-'}
                              {formatCurrency(transaction.amount)}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {formatDateTime(transaction.transaction_date)}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
                  <div>
                    <h2 className="text-sm font-bold tracking-tight text-slate-900">
                      Rekening Kas
                    </h2>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      {accounts.length} rekening aktif
                    </p>
                  </div>
                  <Link
                    to="/accounts"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    Kelola
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                {accounts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                    <Landmark className="h-7 w-7 text-slate-300" />
                    <p className="mt-2 text-xs text-slate-500">Belum ada rekening aktif.</p>
                  </div>
                ) : (
                  <div className="space-y-2 p-3 sm:p-4">
                    {accounts.slice(0, 4).map((account) => (
                      <div
                        key={account.id}
                        className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm">
                          <Landmark className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-semibold text-slate-800">
                            {account.name}
                          </p>
                          <p className="text-[9px] uppercase tracking-wider text-slate-400">
                            {ACCOUNT_TYPE_LABELS[account.type] || account.type}
                          </p>
                        </div>
                        <p className="shrink-0 text-[11px] font-bold text-slate-900">
                          {formatCurrency(account.balance)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="border-t border-slate-100 p-3 sm:p-4">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">Total saldo seluruh rekening</span>
                    <span className="font-bold text-slate-900">{formatCurrency(balance.total)}</span>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </AppLayout>
  );
}

export default DashboardPage;
