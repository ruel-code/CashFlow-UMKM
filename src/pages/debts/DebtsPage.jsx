import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  HandCoins,
  Loader2,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';
import { AppLayout } from '../../components/layout/AppLayout';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Modal } from '../../components/ui/Modal';
import { useBusiness } from '../../contexts/BusinessContext';
import { DEBT_PAGE_SIZE, debtService } from '../../services/debtService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';
import {
  canManageDebt,
  canPayDebt,
  DEBT_KIND_LABELS,
  DEBT_STATUS_LABELS,
  DEBT_STATUS_VARIANTS,
  getDueDateInfo,
} from '../../utils/debtHelpers';
import { DebtFormModal } from '../../components/debts/DebtFormModal';
import { DebtPaymentModal } from '../../components/debts/DebtPaymentModal';
import { DebtDetailModal } from '../../components/debts/DebtDetailModal';

const EMPTY_SUMMARY = {
  debt: { active_count: 0, active_total: 0, overdue_count: 0, overdue_total: 0, paid_count: 0 },
  receivable: {
    active_count: 0,
    active_total: 0,
    overdue_count: 0,
    overdue_total: 0,
    paid_count: 0,
  },
};

const STATUS_FILTERS = [
  { value: 'active', label: 'Aktif' },
  { value: 'overdue', label: 'Jatuh Tempo' },
  { value: 'paid', label: 'Lunas' },
  { value: '', label: 'Semua' },
];

export function DebtsPage() {
  const { activeBusiness, activeRole } = useBusiness();
  const businessId = activeBusiness?.id;

  const [kind, setKind] = useState('debt');
  const [status, setStatus] = useState('active');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [formModal, setFormModal] = useState({ open: false, record: null });
  const [detailState, setDetailState] = useState({
    open: false,
    record: null,
    payments: [],
    loading: false,
  });
  const [paymentModal, setPaymentModal] = useState({ open: false, record: null });
  const [accounts, setAccounts] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState('');
  const [migrationReminder, setMigrationReminder] = useState(false);

  const canManage = canManageDebt(activeRole);
  const canPay = canPayDebt(activeRole);
  const currentSummary = summary[kind] || EMPTY_SUMMARY[kind];
  const kindLabel = DEBT_KIND_LABELS[kind];

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
    setSearch('');
    setDebouncedSearch('');
    setStatus('active');
    setDetailState({ open: false, record: null, payments: [], loading: false });
  }, [kind]);

  const loadRecords = useCallback(async () => {
    if (!businessId) return;

    setIsLoading(true);
    setLoadError('');

    try {
      const [listResult, summaryResult] = await Promise.all([
        debtService.getRecords({
          businessId,
          kind,
          status,
          search: debouncedSearch,
          page,
        }),
        debtService.getSummary(businessId),
      ]);

      if (page > listResult.totalPages) {
        setPage(listResult.totalPages);
        return;
      }

      setRecords(listResult.data);
      setTotal(listResult.total);
      setTotalPages(listResult.totalPages);
      setSummary(summaryResult);
    } catch (error) {
      setLoadError(error.message);
      setRecords([]);
      setTotal(0);
      setTotalPages(1);
      setMigrationReminder(/migration 20260104000000/i.test(error.message));
    } finally {
      setIsLoading(false);
    }
  }, [businessId, kind, status, debouncedSearch, page]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords, refreshKey]);

  const loadAccounts = async () => {
    try {
      const data = await debtService.getFormOptions(businessId);
      setAccounts(data);
      return data;
    } catch (error) {
      setActionError(error.message);
      return [];
    }
  };

  const openCreate = async () => {
    setActionError('');
    setFormModal({ open: true, record: null });
  };

  const openPayment = async (record) => {
    setActionError('');
    setPaymentModal({ open: true, record });
    await loadAccounts();
  };

  const openDetail = async (record) => {
    setActionError('');
    setDetailState({ open: true, record, payments: [], loading: true });

    try {
      const payments = await debtService.getPayments({
        businessId,
        kind,
        recordId: record.id,
      });
      setDetailState((prev) =>
        prev.record?.id === record.id ? { ...prev, payments, loading: false } : prev
      );
    } catch (error) {
      setDetailState((prev) => ({ ...prev, loading: false }));
      setActionError(error.message);
    }
  };

  const handleFormSaved = () => {
    setFormModal({ open: false, record: null });
    setNotice(
      formModal.record
        ? `${kindLabel} berhasil diperbarui.`
        : `${kindLabel} baru berhasil dicatat.`
    );
    setDetailState({ open: false, record: null, payments: [], loading: false });
    setRefreshKey((value) => value + 1);
  };

  const handlePaymentSaved = () => {
    setPaymentModal({ open: false, record: null });
    setDetailState({ open: false, record: null, payments: [], loading: false });
    setNotice('Pembayaran berhasil dicatat dan saldo kas telah diperbarui.');
    setRefreshKey((value) => value + 1);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;

    try {
      setIsMutating(true);
      setActionError('');
      await debtService.deleteRecord({
        businessId,
        kind,
        recordId: deleteTarget.id,
      });
      setDeleteTarget(null);
      setDetailState({ open: false, record: null, payments: [], loading: false });
      setNotice(`${kindLabel} berhasil dihapus.`);
      setRefreshKey((value) => value + 1);
    } catch (error) {
      setDeleteTarget(null);
      setActionError(error.message);
    } finally {
      setIsMutating(false);
    }
  };

  const statCards = useMemo(
    () => [
      {
        key: 'outstanding',
        label: kind === 'debt' ? 'Total Utang Aktif' : 'Total Piutang Aktif',
        value: formatCurrency(currentSummary.active_total),
        hint: `${currentSummary.active_count} catatan belum lunas`,
        icon: kind === 'debt' ? ArrowUpRight : ArrowDownLeft,
        tone: 'emerald',
      },
      {
        key: 'overdue',
        label: 'Nilai Jatuh Tempo',
        value: formatCurrency(currentSummary.overdue_total),
        hint: `${currentSummary.overdue_count} catatan terlambat`,
        icon: AlertTriangle,
        tone: currentSummary.overdue_count > 0 ? 'red' : 'slate',
      },
      {
        key: 'paid',
        label: 'Sudah Lunas',
        value: `${currentSummary.paid_count} catatan`,
        hint: 'Riwayat pembayaran tersimpan',
        icon: ShieldCheck,
        tone: 'slate',
      },
    ],
    [currentSummary, kind]
  );

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-600">
              Arus Kas
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
              Utang &amp; Piutang
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Pantau kewajiban dan tagihan pelanggan. Pembayaran otomatis tercatat sebagai transaksi
              kas, bukan mengubah saldo secara langsung.
            </p>
          </div>

          {canManage && (
            <Button icon={Plus} onClick={openCreate} className="shrink-0">
              Catat {kind === 'debt' ? 'Utang' : 'Piutang'}
            </Button>
          )}
        </div>

        {migrationReminder && loadError && (
          <Alert
            type="warning"
            title="Migration diperlukan"
            message={loadError}
            onClose={() => setMigrationReminder(false)}
          />
        )}

        {loadError && !migrationReminder && (
          <Alert type="error" title="Gagal memuat data" message={loadError} />
        )}

        {actionError && (
          <Alert type="error" message={actionError} onClose={() => setActionError('')} />
        )}

        {notice && (
          <Alert type="success" message={notice} onClose={() => setNotice('')} />
        )}

        <div className="relative grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:inline-grid sm:grid-cols-2">
          {Object.entries(DEBT_KIND_LABELS).map(([value, label]) => {
            const isActive = kind === value;
            const count = summary[value]?.active_count || 0;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setKind(value)}
                className={`relative flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all ${
                  isActive
                    ? value === 'debt'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                }`}
              >
                {label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.key}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {card.label}
                  </p>
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      card.tone === 'emerald'
                        ? 'bg-emerald-50 text-emerald-600'
                        : card.tone === 'red'
                          ? 'bg-red-50 text-red-600'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 truncate text-lg font-bold tracking-tight text-slate-900">
                  {card.value}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-400">{card.hint}</p>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={`Cari nama ${kind === 'debt' ? 'supplier' : 'pelanggan'}...`}
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                aria-label="Cari catatan"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STATUS_FILTERS.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => {
                    setStatus(filter.value);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                    status === filter.value
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700'
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 sm:p-4">
            {isLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((item) => (
                  <div
                    key={item}
                    className="flex animate-pulse items-center gap-3 rounded-xl border border-slate-100 p-3.5"
                  >
                    <div className="h-10 w-10 rounded-xl bg-slate-100" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-1/3 rounded bg-slate-100" />
                      <div className="h-2.5 w-1/4 rounded bg-slate-50" />
                    </div>
                    <div className="h-3 w-24 rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            ) : records.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  {kind === 'debt' ? (
                    <ReceiptText className="h-6 w-6" />
                  ) : (
                    <HandCoins className="h-6 w-6" />
                  )}
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  {debouncedSearch || status
                    ? 'Tidak ada catatan yang cocok'
                    : `Belum ada ${kindLabel.toLowerCase()}`}
                </p>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                  {debouncedSearch || status
                    ? 'Coba ubah kata kunci atau filter status untuk melihat catatan lainnya.'
                    : kind === 'debt'
                      ? 'Catat kewajiban kepada supplier agar jatuh tempo dan pembayaran tidak terlewat.'
                      : 'Catat tagihan pelanggan agar penerimaan kas dan sisa piutang selalu terpantau.'}
                </p>
                {canManage && !debouncedSearch && !status && (
                  <Button size="sm" icon={Plus} onClick={openCreate} className="mt-4">
                    Catat {kind === 'debt' ? 'Utang' : 'Piutang'}
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {records.map((record) => {
                  const dueInfo = getDueDateInfo(record);
                  return (
                    <button
                      key={record.id}
                      type="button"
                      onClick={() => openDetail(record)}
                      className="group flex w-full items-center gap-3 rounded-xl border border-slate-200/70 bg-white p-3 text-left transition-all hover:border-emerald-200 hover:bg-emerald-50/20 hover:shadow-sm sm:p-3.5"
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          record.display_status === 'overdue'
                            ? 'bg-red-50 text-red-600'
                            : record.display_status === 'paid'
                              ? 'bg-emerald-50 text-emerald-600'
                              : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {kind === 'debt' ? (
                          <ArrowUpRight className="h-5 w-5" />
                        ) : (
                          <ArrowDownLeft className="h-5 w-5" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="max-w-full truncate text-sm font-semibold text-slate-900">
                            {record.contact_name}
                          </p>
                          <Badge variant={DEBT_STATUS_VARIANTS[record.display_status] || 'neutral'}>
                            {DEBT_STATUS_LABELS[record.display_status] || record.display_status}
                          </Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-400">
                          <span>{formatDate(record.transaction_date, 'dd MMM yyyy')}</span>
                          {record.due_date && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  dueInfo.tone === 'danger'
                                    ? 'font-semibold text-red-500'
                                    : dueInfo.tone === 'warning'
                                      ? 'font-medium text-amber-600'
                                      : ''
                                }
                              >
                                {dueInfo.label}
                              </span>
                            </>
                          )}
                          {record.notes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="max-w-[180px] truncate">{record.notes}</span>
                            </>
                          )}
                        </div>
                        <div className="mt-2 flex max-w-[220px] items-center gap-2">
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${record.progress}%` }}
                            />
                          </div>
                          <span className="text-[9px] font-medium text-slate-400">
                            {record.progress}%
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                          Sisa
                        </p>
                        <p className="text-sm font-bold tracking-tight text-slate-900">
                          {formatCurrency(record.remaining_amount)}
                        </p>
                        <p className="text-[9px] text-slate-400">
                          dari {formatCurrency(record.total_amount)}
                        </p>
                      </div>

                      <ChevronRight className="hidden h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-500 sm:block" />
                    </button>
                  );
                })}
              </div>
            )}

            {!isLoading && totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <p className="text-[11px] text-slate-500">
                  Menampilkan{' '}
                  <span className="font-semibold text-slate-700">
                    {(page - 1) * DEBT_PAGE_SIZE + 1}–{Math.min(page * DEBT_PAGE_SIZE, total)}
                  </span>{' '}
                  dari <span className="font-semibold text-slate-700">{total}</span>
                </p>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    icon={ChevronLeft}
                    disabled={page <= 1}
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    aria-label="Halaman sebelumnya"
                  />
                  <span className="min-w-14 text-center text-[11px] font-medium text-slate-500">
                    {page} / {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    icon={ChevronRight}
                    iconPosition="right"
                    disabled={page >= totalPages}
                    onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                    aria-label="Halaman berikutnya"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-3 text-[11px] leading-relaxed text-slate-500">
          <WalletCards className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <p>
            {canPay
              ? 'Setiap pembayaran dicatat melalui RPC atomik: riwayat pembayaran, transaksi kas, saldo rekening, dan activity log diperbarui dalam satu transaksi database.'
              : 'Anda dapat melihat catatan, tetapi hanya Pemilik atau Admin yang dapat membuat dan mengubah utang/piutang.'}
          </p>
        </div>
      </div>

      {formModal.open && (
        <DebtFormModal
          isOpen={formModal.open}
          onClose={() => setFormModal({ open: false, record: null })}
          kind={kind}
          record={formModal.record}
          onSaved={handleFormSaved}
          service={debtService}
          businessId={businessId}
        />
      )}

      {detailState.open && (
        <DebtDetailModal
          isOpen={detailState.open}
          onClose={() =>
            setDetailState({ open: false, record: null, payments: [], loading: false })
          }
          record={detailState.record}
          kind={kind}
          payments={detailState.payments}
          isLoadingPayments={detailState.loading}
          canManage={canManage}
          canPay={canPay}
          isBusy={isMutating}
          onEdit={(record) => {
            setDetailState({ open: false, record: null, payments: [], loading: false });
            setFormModal({ open: true, record });
          }}
          onPay={(record) => {
            setDetailState((prev) => ({ ...prev, open: false }));
            openPayment(record);
          }}
          onDelete={(record) => setDeleteTarget(record)}
        />
      )}

      {paymentModal.open && (
        <DebtPaymentModal
          isOpen={paymentModal.open}
          onClose={() => setPaymentModal({ open: false, record: null })}
          record={paymentModal.record}
          kind={kind}
          accounts={accounts}
          onSaved={handlePaymentSaved}
          service={debtService}
          businessId={businessId}
        />
      )}

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={`Hapus ${kindLabel}?`}
        subtitle="Tindakan ini tidak dapat dibatalkan."
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <Alert
            type="warning"
            message={
              deleteTarget && (deleteTarget.paid_amount > 0 || deleteTarget.status !== 'unpaid')
                ? 'Catatan yang sudah memiliki pembayaran tidak dapat dihapus. Hapus hanya catatan yang belum dibayar.'
                : `Catatan atas nama ${deleteTarget?.contact_name || '-'} akan dihapus permanen.`
            }
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={isMutating}>
              Batal
            </Button>
            <Button
              variant="danger"
              onClick={handleDelete}
              disabled={
                isMutating ||
                Boolean(deleteTarget && (deleteTarget.paid_amount > 0 || deleteTarget.status !== 'unpaid'))
              }
            >
              {isMutating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menghapus...
                </>
              ) : (
                'Hapus Permanen'
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </AppLayout>
  );
}

export default DebtsPage;
