import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Banknote,
  Clock3,
  Landmark,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import { AppLayout } from '../../components/layout/AppLayout';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ACCOUNT_TYPES, AccountFormModal } from '../../components/accounts/AccountFormModal';
import { TransferModal } from '../../components/accounts/TransferModal';
import { useBusiness } from '../../contexts/BusinessContext';
import { accountService } from '../../services/accountService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { ACCOUNT_TYPE_LABELS } from '../../utils/transactionHelpers';

export function AccountsPage() {
  const { activeBusiness, activeRole } = useBusiness();
  const canManage = activeRole === 'owner' || activeRole === 'admin';
  const canDelete = activeRole === 'owner';

  const [accounts, setAccounts] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [formState, setFormState] = useState({ open: false, account: null });
  const [transferOpen, setTransferOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let isCurrent = true;

    async function loadData() {
      if (!activeBusiness?.id) return;
      setIsLoading(true);
      setLoadError('');

      try {
        const [accountData, transferData] = await Promise.all([
          accountService.getAccounts(activeBusiness.id),
          accountService.getTransfers({ businessId: activeBusiness.id, limit: 8 }),
        ]);

        if (isCurrent) {
          setAccounts(accountData);
          setTransfers(transferData);
        }
      } catch (error) {
        if (isCurrent) {
          setLoadError(error.message);
          setAccounts([]);
          setTransfers([]);
        }
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    }

    loadData();
    return () => {
      isCurrent = false;
    };
  }, [activeBusiness?.id, refreshKey]);

  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.is_active),
    [accounts]
  );
  const inactiveAccounts = useMemo(
    () => accounts.filter((account) => !account.is_active),
    [accounts]
  );
  const totalBalance = activeAccounts.reduce(
    (sum, account) => sum + Number(account.balance || 0),
    0
  );
  const canTransfer = canManage && activeAccounts.length >= 2;

  const typeIcon = (accountType) => {
    const found = ACCOUNT_TYPES.find((type) => type.value === accountType);
    return found?.icon || Wallet;
  };

  const handleSaved = (message) => {
    setFormState({ open: false, account: null });
    setNotice(message);
    setRefreshKey((value) => value + 1);
  };

  const handleTransferSaved = (message) => {
    setTransferOpen(false);
    setNotice(message);
    setRefreshKey((value) => value + 1);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;

    try {
      setIsDeleting(true);
      setActionError('');
      await accountService.deleteAccount({
        businessId: activeBusiness.id,
        accountId: deleteTarget.id,
      });
      setDeleteTarget(null);
      setNotice('Rekening kas berhasil dihapus.');
      setRefreshKey((value) => value + 1);
    } catch (error) {
      setDeleteTarget(null);
      setActionError(error.message);
    } finally {
      setIsDeleting(false);
    }
  };

  const renderAccount = (account) => {
    const Icon = typeIcon(account.account_type);
    const isInactive = !account.is_active;
    const deleteBlocked = Number(account.balance) !== 0 || account.transaction_count > 0;

    return (
      <div
        key={account.id}
        className={`flex flex-col rounded-2xl border p-4 shadow-sm transition-all ${
          isInactive
            ? 'border-slate-200/70 bg-slate-50/70'
            : 'border-slate-200/80 bg-white hover:border-emerald-200'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isInactive ? 'bg-slate-200 text-slate-500' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p
                  className={`truncate text-sm font-bold ${
                    isInactive ? 'text-slate-500' : 'text-slate-900'
                  }`}
                >
                  {account.name}
                </p>
                {isInactive && <Badge variant="neutral">Nonaktif</Badge>}
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400">
                {ACCOUNT_TYPE_LABELS[account.account_type] || account.account_type}
                {account.account_number ? ` · ${account.account_number}` : ''}
              </p>
            </div>
          </div>

          {canManage && (
            <button
              type="button"
              onClick={() => setFormState({ open: true, account })}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              aria-label={`Ubah rekening ${account.name}`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-4">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
            Saldo Berjalan
          </p>
          <p
            className={`mt-0.5 text-xl font-bold tracking-tight ${
              isInactive ? 'text-slate-500' : 'text-slate-900'
            }`}
          >
            {formatCurrency(account.balance)}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-400">
          <span>{account.transaction_count} transaksi</span>
          {account.last_activity_at && (
            <>
              <span aria-hidden="true">·</span>
              <span>Terakhir {formatDate(account.last_activity_at, 'dd MMM yyyy')}</span>
            </>
          )}
        </div>

        {canManage && (
          <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3">
            <Button
              size="sm"
              variant="outline"
              icon={ArrowRightLeft}
              disabled={!account.is_active || !canTransfer}
              title={
                !account.is_active
                  ? 'Rekening nonaktif tidak dapat ditransfer'
                  : !canTransfer
                    ? 'Perlu minimal dua rekening aktif'
                    : 'Transfer saldo'
              }
              onClick={() => setTransferOpen(true)}
            >
              Transfer
            </Button>
            {canDelete && (
              <Button
                size="sm"
                variant="ghost"
                icon={Trash2}
                disabled={deleteBlocked}
                title={
                  deleteBlocked
                    ? 'Rekening dengan saldo atau riwayat transaksi tidak dapat dihapus'
                    : 'Hapus rekening'
                }
                onClick={() => setDeleteTarget(account)}
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                Hapus
              </Button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-600">
              Kas &amp; Dompet
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
              Rekening Kas
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Kelola kas tunai, rekening bank, dan dompet digital. Saldo hanya berubah melalui
              transaksi atau transfer yang tercatat.
            </p>
          </div>

          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                icon={ArrowRightLeft}
                onClick={() => setTransferOpen(true)}
                disabled={!canTransfer}
                title={canTransfer ? 'Transfer antar rekening' : 'Perlu minimal dua rekening aktif'}
              >
                Transfer
              </Button>
              <Button icon={Plus} onClick={() => setFormState({ open: true, account: null })}>
                Rekening Baru
              </Button>
            </div>
          )}
        </div>

        {loadError && <Alert type="error" title="Gagal memuat rekening" message={loadError} />}
        {actionError && (
          <Alert type="error" message={actionError} onClose={() => setActionError('')} />
        )}
        {notice && <Alert type="success" message={notice} onClose={() => setNotice('')} />}

        <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="pointer-events-none absolute -right-12 -top-16 h-36 w-36 rounded-full bg-emerald-100/70 blur-3xl" />
          <div className="relative grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Landmark className="h-4 w-4" />
                </span>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Total Saldo Aktif
                </p>
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
                {formatCurrency(totalBalance)}
              </p>
            </div>

            <div className="sm:border-l sm:border-slate-100 sm:pl-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Rekening Aktif
              </p>
              <p className="mt-2 text-lg font-bold text-slate-900">{activeAccounts.length}</p>
              <p className="mt-0.5 text-[10px] text-slate-400">
                {inactiveAccounts.length} rekening nonaktif
              </p>
            </div>

            <div className="sm:border-l sm:border-slate-100 sm:pl-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Transfer Tercatat
              </p>
              <p className="mt-2 text-lg font-bold text-slate-900">{transfers.length}</p>
              <p className="mt-0.5 text-[10px] text-slate-400">maksimal 8 terbaru ditampilkan</p>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        ) : accounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white px-4 py-12 text-center shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Banknote className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">Belum ada rekening kas</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              Tambahkan rekening kas pertama agar transaksi dapat dicatat.
            </p>
            {canManage && (
              <Button
                size="sm"
                icon={Plus}
                className="mt-4"
                onClick={() => setFormState({ open: true, account: null })}
              >
                Rekening Baru
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {activeAccounts.map(renderAccount)}
            </div>

            {inactiveAccounts.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Rekening Nonaktif
                  </p>
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                    {inactiveAccounts.length}
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {inactiveAccounts.map(renderAccount)}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-slate-900">
                Riwayat Transfer
              </h2>
              <p className="mt-0.5 text-[10px] text-slate-500">
                Perpindahan saldo antar rekening tidak dihitung sebagai pemasukan atau pengeluaran.
              </p>
            </div>
            <Clock3 className="h-4 w-4 text-slate-300" />
          </div>

          {transfers.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <ArrowRightLeft className="mx-auto h-6 w-6 text-slate-300" />
              <p className="mt-2 text-xs text-slate-500">Belum ada transfer antar rekening.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {transfers.map((transfer) => (
                <div
                  key={transfer.id}
                  className="flex items-center gap-3 px-4 py-3 sm:px-5"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <ArrowRight className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1 truncate text-xs font-semibold text-slate-800">
                      <span className="truncate">{transfer.from_account_name}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="truncate">{transfer.to_account_name}</span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {formatDateTime(transfer.transfer_date)}
                      {transfer.created_by_name ? ` · oleh ${transfer.created_by_name}` : ''}
                      {transfer.notes ? ` · ${transfer.notes}` : ''}
                    </p>
                  </div>
                  <p className="shrink-0 text-xs font-bold text-slate-900">
                    {formatCurrency(transfer.amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-3 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <p>
            {canManage
              ? 'Saldo rekening dikunci dari perubahan langsung. Transfer, transaksi, dan pembayaran utang/piutang diproses atomik oleh database.'
              : 'Anda dapat melihat saldo rekening. Pengelolaan rekening hanya tersedia untuk Pemilik dan Admin.'}
          </p>
        </div>
      </div>

      {formState.open && (
        <AccountFormModal
          isOpen={formState.open}
          onClose={() => setFormState({ open: false, account: null })}
          account={formState.account}
          onSaved={handleSaved}
        />
      )}

      {transferOpen && (
        <TransferModal
          isOpen={transferOpen}
          onClose={() => setTransferOpen(false)}
          accounts={accounts}
          onSaved={handleTransferSaved}
        />
      )}

      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hapus Rekening Kas?"
        subtitle="Tindakan ini tidak dapat dibatalkan."
        maxWidth="max-w-sm"
      >
        <div className="space-y-4">
          <Alert
            type="warning"
            message={`Rekening ${deleteTarget?.name || '-'} hanya dapat dihapus jika saldo nol dan belum memiliki riwayat transaksi.`}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={isDeleting}>
              Batal
            </Button>
            <Button variant="danger" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? (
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

export default AccountsPage;
