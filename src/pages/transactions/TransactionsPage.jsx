import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Filter,
  ReceiptText,
  RefreshCw,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { AppLayout } from '../../components/layout/AppLayout';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { TransactionFormModal } from '../../components/transactions/TransactionFormModal';
import { TransactionDetailModal } from '../../components/transactions/TransactionDetailModal';
import { useAuth } from '../../contexts/AuthContext';
import { useBusiness } from '../../contexts/BusinessContext';
import { transactionService } from '../../services/transactionService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, formatTime } from '../../utils/formatDate';
import {
  ACCOUNT_TYPE_LABELS,
  TRANSACTION_PAGE_SIZE,
  TRANSACTION_TYPE_LABELS,
  getDateGroupLabel,
  getLocalDateKey,
  isTransactionEditable,
} from '../../utils/transactionHelpers';

function FilterSelect({ id, label, value, onChange, disabled, children }) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
      >
        {label}
      </label>
      <div className="relative mt-1.5">
        <select
          id={id}
          value={value}
          onChange={onChange}
          disabled={disabled}
          className={`w-full appearance-none rounded-xl border bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 transition-all focus:outline-none ${
            disabled
              ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
              : 'border-slate-200 hover:border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100'
          }`}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      </div>
    </div>
  );
}

function TransactionSkeleton() {
  return (
    <div className="flex animate-pulse items-center gap-3 border-b border-slate-100 px-4 py-4 last:border-b-0 sm:px-5">
      <div className="h-10 w-10 shrink-0 rounded-xl bg-slate-100" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="h-3.5 w-2/5 rounded bg-slate-100" />
        <div className="h-3 w-3/5 rounded bg-slate-100" />
      </div>
      <div className="h-4 w-24 rounded bg-slate-100" />
    </div>
  );
}

export function TransactionsPage() {
  const { user } = useAuth();
  const { activeBusiness, activeRole } = useBusiness();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [transactions, setTransactions] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState(null);
  const [optionsReloadToken, setOptionsReloadToken] = useState(0);
  const [successMessage, setSuccessMessage] = useState('');
  const [formModal, setFormModal] = useState(null);
  const [detailTransaction, setDetailTransaction] = useState(null);

  const previousBusinessId = useRef(null);
  const dateRangeInvalid = Boolean(startDate && endDate && startDate > endDate);
  const canCreate =
    activeRole === 'owner' || activeRole === 'admin' || activeRole === 'cashier';

  const activeFilterCount = useMemo(
    () =>
      [
        searchInput.trim(),
        typeFilter,
        categoryFilter,
        accountFilter,
        startDate,
        endDate,
      ].filter(Boolean).length,
    [searchInput, typeFilter, categoryFilter, accountFilter, startDate, endDate]
  );

  const groupedTransactions = useMemo(() => {
    const groups = [];
    const groupMap = new Map();

    transactions.forEach((transaction) => {
      const key = getLocalDateKey(transaction.transaction_date);
      if (!groupMap.has(key)) {
        const group = { key, items: [] };
        groupMap.set(key, group);
        groups.push(group);
      }
      groupMap.get(key).items.push(transaction);
    });

    return groups;
  }, [transactions]);

  const categoriesForFilter = useMemo(() => {
    if (!typeFilter) return categories;
    return categories.filter((category) => category.type === typeFilter);
  }, [categories, typeFilter]);

  const showingFrom = total === 0 ? 0 : (page - 1) * TRANSACTION_PAGE_SIZE + 1;
  const showingTo = Math.min(page * TRANSACTION_PAGE_SIZE, total);
  const canEditDetail = isTransactionEditable(detailTransaction, {
    userId: user?.id,
    role: activeRole,
  });
  const canDeleteDetail = canEditDetail;

  useEffect(() => {
    if (previousBusinessId.current === activeBusiness?.id) return;

    previousBusinessId.current = activeBusiness?.id || null;
    setSearchInput('');
    setSearchTerm('');
    setTypeFilter('');
    setCategoryFilter('');
    setAccountFilter('');
    setStartDate('');
    setEndDate('');
    setPage(1);
    setDetailTransaction(null);
    setFormModal(null);
    setSuccessMessage('');
  }, [activeBusiness?.id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(searchInput.trim());
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const businessId = activeBusiness?.id;

    if (!businessId) {
      setAccounts([]);
      setCategories([]);
      setOptionsLoading(false);
      return;
    }

    let cancelled = false;
    setAccounts([]);
    setCategories([]);
    setOptionsLoading(true);
    setOptionsError(null);

    transactionService
      .getFormOptions(businessId)
      .then((result) => {
        if (cancelled) return;
        setAccounts(result.accounts);
        setCategories(result.categories);
      })
      .catch((error) => {
        if (cancelled) return;
        setOptionsError(error.message || 'Opsi transaksi gagal dimuat.');
      })
      .finally(() => {
        if (!cancelled) setOptionsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeBusiness?.id, optionsReloadToken]);

  useEffect(() => {
    const businessId = activeBusiness?.id;

    if (!businessId) {
      setTransactions([]);
      setTotal(0);
      setTotalPages(1);
      setIsLoading(false);
      return;
    }

    if (dateRangeInvalid) {
      setLoadError(null);
      setTransactions([]);
      setTotal(0);
      setTotalPages(1);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);

    transactionService
      .getTransactions({
        businessId,
        search: searchTerm,
        type: typeFilter,
        categoryId: categoryFilter,
        accountId: accountFilter,
        startDate,
        endDate,
        page,
      })
      .then((result) => {
        if (cancelled) return;

        if (
          (result.total === 0 && page > 1) ||
          (result.total > 0 && page > result.totalPages)
        ) {
          setPage(result.totalPages);
          return;
        }

        setTransactions(result.data);
        setTotal(result.total);
        setTotalPages(result.totalPages);
        setIsLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(error.message || 'Transaksi gagal dimuat.');
        setTransactions([]);
        setTotal(0);
        setTotalPages(1);
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeBusiness?.id,
    searchTerm,
    typeFilter,
    categoryFilter,
    accountFilter,
    startDate,
    endDate,
    page,
    reloadToken,
    dateRangeInvalid,
  ]);

  const resetFilters = () => {
    setSearchInput('');
    setSearchTerm('');
    setTypeFilter('');
    setCategoryFilter('');
    setAccountFilter('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const handleTypeFilterChange = (nextType) => {
    setTypeFilter(nextType);
    setPage(1);

    if (categoryFilter) {
      const selectedCategory = categories.find(
        (category) => category.id === categoryFilter
      );
      if (!selectedCategory || (nextType && selectedCategory.type !== nextType)) {
        setCategoryFilter('');
      }
    }
  };

  const openCreateForm = (type) => {
    if (!canCreate) return;
    setSuccessMessage('');
    setDetailTransaction(null);
    setFormModal({ mode: 'create', type });
  };

  useEffect(() => {
    const requestedType = searchParams.get('new');
    if (!requestedType) return;

    if (canCreate) {
      openCreateForm(requestedType === 'expense' ? 'expense' : 'income');
    }
    setSearchParams({}, { replace: true });
  }, [searchParams, canCreate]);

  const openDetail = (transaction) => {
    setSuccessMessage('');
    setDetailTransaction(transaction);
  };

  const handleSaved = (mode) => {
    setSuccessMessage(
      mode === 'edit'
        ? 'Transaksi berhasil diperbarui.'
        : 'Transaksi berhasil dicatat.'
    );
    setFormModal(null);

    if (mode === 'create') {
      setPage(1);
    }

    setReloadToken((value) => value + 1);
  };

  const handleEdit = (transaction) => {
    setDetailTransaction(null);
    setFormModal({ mode: 'edit', transaction });
  };

  const handleDelete = async (transaction) => {
    if (!activeBusiness?.id) {
      throw new Error('Bisnis aktif tidak ditemukan.');
    }

    await transactionService.deleteTransaction({
      businessId: activeBusiness.id,
      transactionId: transaction.id,
    });

    setDetailTransaction(null);
    setSuccessMessage('Transaksi berhasil dihapus dan saldo kas telah disesuaikan.');
    setReloadToken((value) => value + 1);
  };

  const handleReload = () => {
    setReloadToken((value) => value + 1);
    setOptionsReloadToken((value) => value + 1);
  };

  return (
    <AppLayout>
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              Buku Kas
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Transaksi
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Catat dan telusuri arus kas masuk serta keluar bisnis Anda.
            </p>
          </div>

          {canCreate ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                icon={ArrowDownLeft}
                onClick={() => openCreateForm('income')}
                className="flex-1 sm:flex-none"
              >
                Kas Masuk
              </Button>
              <Button
                type="button"
                variant="outline"
                icon={ArrowUpRight}
                onClick={() => openCreateForm('expense')}
                className="flex-1 border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800 sm:flex-none"
              >
                Kas Keluar
              </Button>
            </div>
          ) : (
            <Badge variant="neutral" className="self-start px-3 py-1.5">
              Akses lihat saja
            </Badge>
          )}
        </div>

        {successMessage && (
          <Alert
            type="success"
            title="Berhasil"
            message={successMessage}
            onClose={() => setSuccessMessage('')}
            className="mb-4"
          />
        )}

        {optionsError && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
              Opsi transaksi gagal dimuat
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">{optionsError}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={RefreshCw}
              onClick={handleReload}
              className="mt-2.5 border-amber-200 bg-white/70 text-amber-800 hover:bg-white"
            >
              Muat Ulang Opsi
            </Button>
          </div>
        )}

        <Card padding="p-4 sm:p-5" className="mb-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <Filter className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Filter & Pencarian
                </h2>
                {activeFilterCount > 0 && (
                  <p className="text-[11px] text-slate-500">
                    {activeFilterCount} filter aktif
                  </p>
                )}
              </div>
            </div>

            {activeFilterCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={X}
                onClick={resetFilters}
              >
                Reset
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <Input
                label="Cari Transaksi"
                leftIcon={Search}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Catatan, kategori, atau rekening kas..."
              />
            </div>

            <div className="lg:col-span-6">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700">
                Tipe Transaksi
              </span>
              <div className="flex rounded-xl bg-slate-100 p-1">
                {[
                  { value: '', label: 'Semua' },
                  { value: 'income', label: 'Kas Masuk' },
                  { value: 'expense', label: 'Kas Keluar' },
                ].map((option) => {
                  const isActive = typeFilter === option.value;
                  return (
                    <button
                      key={option.value || 'all'}
                      type="button"
                      onClick={() => handleTypeFilterChange(option.value)}
                      aria-pressed={isActive}
                      className={`flex-1 rounded-lg px-2 py-2 text-xs font-semibold transition-all sm:text-sm ${
                        isActive
                          ? option.value === 'income'
                            ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-200'
                            : option.value === 'expense'
                              ? 'bg-white text-red-700 shadow-sm ring-1 ring-red-200'
                              : 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-3">
              <FilterSelect
                id="filter-account"
                label="Rekening Kas"
                value={accountFilter}
                onChange={(event) => {
                  setAccountFilter(event.target.value);
                  setPage(1);
                }}
                disabled={optionsLoading}
              >
                <option value="">Semua rekening</option>
                {accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                    {account.account_type
                      ? ` · ${ACCOUNT_TYPE_LABELS[account.account_type] || account.account_type}`
                      : ''}
                  </option>
                ))}
              </FilterSelect>
            </div>

            <div className="lg:col-span-3">
              <FilterSelect
                id="filter-category"
                label="Kategori"
                value={categoryFilter}
                onChange={(event) => {
                  setCategoryFilter(event.target.value);
                  setPage(1);
                }}
                disabled={optionsLoading}
              >
                <option value="">Semua kategori</option>
                {categoriesForFilter.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                    {!typeFilter
                      ? ` · ${category.type === 'income' ? 'Masuk' : 'Keluar'}`
                      : ''}
                  </option>
                ))}
              </FilterSelect>
            </div>

            <div className="lg:col-span-3">
              <Input
                label="Dari Tanggal"
                type="date"
                leftIcon={CalendarDays}
                value={startDate}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  setPage(1);
                }}
                max={endDate || undefined}
              />
            </div>

            <div className="lg:col-span-3">
              <Input
                label="Sampai Tanggal"
                type="date"
                leftIcon={CalendarDays}
                value={endDate}
                onChange={(event) => {
                  setEndDate(event.target.value);
                  setPage(1);
                }}
                min={startDate || undefined}
                error={
                  dateRangeInvalid
                    ? 'Tanggal akhir harus sama atau setelah tanggal awal.'
                    : undefined
                }
              />
            </div>
          </div>
        </Card>

        <Card padding="p-0" className="overflow-hidden">
          <div className="flex flex-col gap-1 border-b border-slate-200/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-slate-900">
                Riwayat Transaksi
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Transaksi terbaru ditampilkan lebih dahulu.
              </p>
            </div>
            <p className="text-xs font-medium text-slate-500" aria-live="polite">
              {isLoading ? 'Memuat transaksi...' : `${total} transaksi ditemukan`}
            </p>
          </div>

          {isLoading ? (
            <div>
              {[0, 1, 2, 3, 4].map((item) => (
                <TransactionSkeleton key={item} />
              ))}
            </div>
          ) : loadError ? (
            <div className="px-5 py-8">
              <Alert
                type="error"
                title="Gagal memuat transaksi"
                message={loadError}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={RefreshCw}
                onClick={handleReload}
                className="mt-3"
              >
                Coba Lagi
              </Button>
            </div>
          ) : transactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                <ReceiptText className="h-7 w-7" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-slate-900">
                {dateRangeInvalid
                  ? 'Rentang tanggal belum valid'
                  : activeFilterCount > 0
                    ? 'Tidak ada transaksi yang cocok'
                    : 'Belum ada transaksi'}
              </h3>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                {dateRangeInvalid
                  ? 'Perbaiki tanggal awal dan tanggal akhir untuk menampilkan transaksi.'
                  : activeFilterCount > 0
                    ? 'Coba ubah kata pencarian atau bersihkan filter yang aktif.'
                    : 'Mulai catat kas masuk atau kas keluar pertama untuk bisnis ini.'}
              </p>
              {activeFilterCount > 0 && !dateRangeInvalid ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                  className="mt-4"
                >
                  Bersihkan Filter
                </Button>
              ) : canCreate && !dateRangeInvalid ? (
                <Button
                  type="button"
                  size="sm"
                  icon={ArrowDownLeft}
                  onClick={() => openCreateForm('income')}
                  className="mt-4"
                >
                  Catat Transaksi Pertama
                </Button>
              ) : null}
            </div>
          ) : (
            <div>
              {groupedTransactions.map((group) => {
                const groupLabel = getDateGroupLabel(
                  group.items[0].transaction_date
                );
                const showExactDate =
                  groupLabel === 'Hari ini' || groupLabel === 'Kemarin';

                return (
                  <div key={group.key || groupLabel}>
                    <div className="flex items-center gap-2 border-y border-slate-100 bg-slate-50/80 px-5 py-2 first:border-t-0">
                      <h3 className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                        {groupLabel}
                      </h3>
                      {showExactDate && (
                        <span className="text-[10px] font-medium text-slate-400">
                          · {formatDate(group.items[0].transaction_date)}
                        </span>
                      )}
                    </div>

                    {group.items.map((transaction) => {
                      const isIncome = transaction.type === 'income';
                      const isExpense = transaction.type === 'expense';
                      const typeLabel =
                        TRANSACTION_TYPE_LABELS[transaction.type] || 'Transaksi';
                      const hasNotes = Boolean(transaction.notes?.trim());
                      const title =
                        transaction.notes?.trim() ||
                        transaction.category?.name ||
                        typeLabel;
                      const amountSign = isIncome ? '+' : isExpense ? '−' : '';
                      const TypeIcon = isIncome
                        ? ArrowDownLeft
                        : isExpense
                          ? ArrowUpRight
                          : ArrowLeftRight;

                      return (
                        <button
                          key={transaction.id}
                          type="button"
                          onClick={() => openDetail(transaction)}
                          className="group flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3.5 text-left transition-colors last:border-b-0 hover:bg-slate-50/80 focus-visible:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 sm:px-5"
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${
                              isIncome
                                ? 'bg-emerald-600'
                                : isExpense
                                  ? 'bg-red-600'
                                  : 'bg-slate-700'
                            }`}
                          >
                            <TypeIcon className="h-5 w-5" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-slate-900">
                                  {title}
                                </p>

                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                                  {hasNotes && transaction.category && (
                                    <>
                                      <span className="inline-flex items-center gap-1.5">
                                        <span
                                          className="h-2 w-2 shrink-0 rounded-full"
                                          style={{
                                            backgroundColor:
                                              transaction.category.color || '#64748b',
                                          }}
                                        />
                                        {transaction.category.name}
                                      </span>
                                      <span className="text-slate-300">•</span>
                                    </>
                                  )}

                                  <span className="inline-flex items-center gap-1">
                                    <Wallet className="h-3 w-3 text-slate-400" />
                                    {transaction.account?.name || '-'}
                                  </span>

                                  <span className="text-slate-300">•</span>

                                  <span className="inline-flex items-center gap-1">
                                    <Clock3 className="h-3 w-3 text-slate-400" />
                                    {formatTime(transaction.transaction_date)}
                                  </span>

                                  <span className="hidden items-center gap-1 sm:inline-flex">
                                    <span className="text-slate-300">•</span>
                                    <span className="truncate">
                                      Oleh {transaction.created_by_name || 'Pengguna'}
                                    </span>
                                  </span>
                                </div>
                              </div>

                              <div className="shrink-0 text-right">
                                <p
                                  className={`text-sm font-bold tabular-nums ${
                                    isIncome
                                      ? 'text-emerald-700'
                                      : isExpense
                                        ? 'text-red-700'
                                        : 'text-slate-800'
                                  }`}
                                >
                                  {amountSign} {formatCurrency(transaction.amount)}
                                </p>
                                <p
                                  className={`mt-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                                    isIncome
                                      ? 'text-emerald-600'
                                      : isExpense
                                        ? 'text-red-600'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {typeLabel}
                                </p>
                              </div>
                            </div>
                          </div>

                          <ChevronRight className="hidden h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-slate-500 sm:block" />
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {!isLoading && !loadError && total > 0 && (
            <div className="flex flex-col gap-3 border-t border-slate-200/80 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">
                Menampilkan {showingFrom}–{showingTo} dari {total} transaksi
              </p>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={ChevronLeft}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  disabled={page <= 1}
                >
                  Sebelumnya
                </Button>

                <Badge variant="neutral" size="sm" className="whitespace-nowrap">
                  Halaman {page} / {totalPages}
                </Badge>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  icon={ChevronRight}
                  iconPosition="right"
                  onClick={() =>
                    setPage((value) => Math.min(totalPages, value + 1))
                  }
                  disabled={page >= totalPages}
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </Card>

      <TransactionFormModal
        isOpen={Boolean(formModal)}
        onClose={() => setFormModal(null)}
        onSaved={handleSaved}
        businessId={activeBusiness?.id}
        mode={formModal?.mode || 'create'}
        initialType={formModal?.type || formModal?.transaction?.type || 'income'}
        transaction={formModal?.transaction || null}
        accounts={accounts}
        categories={categories}
      />

      <TransactionDetailModal
        isOpen={Boolean(detailTransaction)}
        onClose={() => setDetailTransaction(null)}
        transaction={detailTransaction}
        canEdit={canEditDetail}
        canDelete={canDeleteDetail}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />
    </AppLayout>
  );
}
