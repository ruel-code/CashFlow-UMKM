import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  Link2,
  Pencil,
  Tag,
  Trash2,
  UserRound,
  Wallet,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Alert } from '../ui/Alert';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import {
  ACCOUNT_TYPE_LABELS,
  TRANSACTION_TYPE_LABELS,
  isValidHttpUrl,
} from '../../utils/transactionHelpers';

function DetailRow({ icon: Icon, label, children }) {
  return (
    <div className="grid grid-cols-[112px_1fr] gap-3 px-4 py-3">
      <dt className="flex items-start gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        {label}
      </dt>
      <dd className="min-w-0 text-sm text-slate-800">{children}</dd>
    </div>
  );
}

export function TransactionDetailModal({
  isOpen,
  onClose,
  transaction,
  canEdit = false,
  canDelete = false,
  onEdit,
  onDelete,
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [serverError, setServerError] = useState(null);

  useEffect(() => {
    setConfirmDelete(false);
    setServerError(null);
    setIsDeleting(false);
  }, [transaction?.id, isOpen]);

  if (!transaction) return null;

  const isIncome = transaction.type === 'income';
  const isExpense = transaction.type === 'expense';
  const isTransfer = transaction.type === 'transfer';
  const typeLabel = TRANSACTION_TYPE_LABELS[transaction.type] || 'Transaksi';
  const amountSign = isIncome ? '+' : isExpense ? '−' : '';
  const hasActions = canEdit || canDelete;

  const updatedAt = new Date(transaction.updated_at).getTime();
  const createdAt = new Date(transaction.created_at).getTime();
  const wasUpdated =
    Number.isFinite(updatedAt) && Number.isFinite(createdAt) && updatedAt !== createdAt;
  const safeProofUrl = isValidHttpUrl(transaction.proof_url)
    ? transaction.proof_url
    : null;

  const handleDelete = async () => {
    setIsDeleting(true);
    setServerError(null);

    try {
      await onDelete(transaction);
    } catch (error) {
      setServerError(error.message || 'Transaksi gagal dihapus. Silakan coba lagi.');
      setConfirmDelete(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={isDeleting ? () => {} : onClose}
      title="Detail Transaksi"
      subtitle={formatDateTime(transaction.transaction_date)}
      maxWidth="max-w-lg"
    >
      <div className="space-y-5">
        <div
          className={`rounded-2xl border p-4 ${
            isIncome
              ? 'border-emerald-200 bg-emerald-50/70'
              : isExpense
                ? 'border-red-200 bg-red-50/70'
                : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white ${
                  isIncome
                    ? 'bg-emerald-600'
                    : isExpense
                      ? 'bg-red-600'
                      : 'bg-slate-700'
                }`}
              >
                {isIncome ? (
                  <ArrowDownLeft className="h-5 w-5" />
                ) : isExpense ? (
                  <ArrowUpRight className="h-5 w-5" />
                ) : (
                  <ArrowLeftRight className="h-5 w-5" />
                )}
              </div>
              <div>
                <Badge
                  variant={isIncome ? 'success' : isExpense ? 'danger' : 'neutral'}
                  size="xs"
                >
                  {typeLabel}
                </Badge>
                <p
                  className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${
                    isIncome
                      ? 'text-emerald-800'
                      : isExpense
                        ? 'text-red-800'
                        : 'text-slate-900'
                  }`}
                >
                  {amountSign} {formatCurrency(transaction.amount)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <dl className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80">
          <DetailRow icon={Tag} label="Kategori">
            <span className="flex items-center gap-2">
              {transaction.category?.color && (
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: transaction.category.color }}
                />
              )}
              <span>{transaction.category?.name || '-'}</span>
            </span>
          </DetailRow>

          <DetailRow icon={Wallet} label="Rekening">
            <span>{transaction.account?.name || '-'}</span>
            {transaction.account?.account_type && (
              <span className="ml-1.5 text-xs text-slate-400">
                {ACCOUNT_TYPE_LABELS[transaction.account.account_type] ||
                  transaction.account.account_type}
              </span>
            )}
          </DetailRow>

          <DetailRow icon={CalendarDays} label="Tanggal">
            {formatDateTime(transaction.transaction_date)}
          </DetailRow>

          <DetailRow icon={UserRound} label="Dicatat oleh">
            {transaction.created_by_name || 'Pengguna'}
          </DetailRow>

          <DetailRow icon={Clock3} label="Dibuat">
            {formatDateTime(transaction.created_at)}
            {wasUpdated && (
              <span className="block text-xs text-slate-400">
                Diubah {formatDateTime(transaction.updated_at)}
              </span>
            )}
          </DetailRow>

          {transaction.proof_url && (
            <DetailRow icon={Link2} label="Lampiran">
              {safeProofUrl ? (
                <a
                  href={safeProofUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="break-all font-medium text-emerald-700 underline decoration-emerald-200 underline-offset-2 hover:text-emerald-800"
                >
                  {safeProofUrl}
                </a>
              ) : (
                <span className="break-all text-slate-500">{transaction.proof_url}</span>
              )}
            </DetailRow>
          )}
        </dl>

        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Catatan
          </p>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm leading-relaxed text-slate-700 whitespace-pre-wrap">
            {transaction.notes?.trim() || 'Tidak ada catatan.'}
          </div>
        </div>

        {serverError && (
          <Alert type="error" title="Transaksi gagal dihapus" message={serverError} />
        )}

        {isTransfer && (
          <Alert
            type="info"
            message="Transaksi transfer hanya dapat dikelola dari modul transfer rekening kas."
          />
        )}

        {!hasActions && !isTransfer && (
          <Alert
            type="info"
            message="Anda hanya dapat melihat transaksi ini. Kasir dapat mengubah atau menghapus transaksinya sendiri dalam batas 24 jam."
          />
        )}

        {confirmDelete ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-semibold text-red-900">Hapus transaksi ini?</p>
            <p className="mt-1 text-xs leading-relaxed text-red-700">
              Saldo rekening kas akan dikembalikan ke posisi sebelum transaksi dan
              tindakan ini tidak dapat dibatalkan.
            </p>
            {serverError && (
              <p className="mt-2 text-xs font-medium text-red-700">{serverError}</p>
            )}
            <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfirmDelete(false)}
                disabled={isDeleting}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                isLoading={isDeleting}
                onClick={handleDelete}
              >
                Ya, Hapus Transaksi
              </Button>
            </div>
          </div>
        ) : hasActions ? (
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            {canDelete && (
              <Button
                type="button"
                variant="outline"
                icon={Trash2}
                onClick={() => {
                  setServerError(null);
                  setConfirmDelete(true);
                }}
                className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
              >
                Hapus
              </Button>
            )}
            {canEdit && (
              <Button type="button" icon={Pencil} onClick={() => onEdit(transaction)}>
                Ubah Transaksi
              </Button>
            )}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
