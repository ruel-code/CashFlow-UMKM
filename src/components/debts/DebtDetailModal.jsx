import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CircleDollarSign,
  Clock3,
  Loader2,
  Pencil,
  PlusCircle,
  Trash2,
  UserRound,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import {
  DEBT_KIND_LABELS,
  DEBT_STATUS_LABELS,
  DEBT_STATUS_VARIANTS,
  getDueDateInfo,
} from '../../utils/debtHelpers';

function InfoRow({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
        <div className="mt-0.5 text-sm text-slate-800">{children}</div>
      </div>
    </div>
  );
}

export function DebtDetailModal({
  isOpen,
  onClose,
  record,
  kind,
  payments,
  isLoadingPayments,
  onPay,
  onEdit,
  onDelete,
  canManage,
  canPay,
  isBusy,
}) {
  if (!record) return null;

  const dueInfo = getDueDateInfo(record);
  const hasPayments = payments.length > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={DEBT_KIND_LABELS[kind]}
      subtitle="Rincian tagihan dan riwayat pembayaran"
      maxWidth="max-w-xl"
    >
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {kind === 'debt' ? 'Kepada' : 'Dari'}
              </p>
              <p className="mt-0.5 text-lg font-bold tracking-tight text-slate-900">
                {record.contact_name}
              </p>
              {record.contact_phone && (
                <p className="mt-0.5 text-xs text-slate-500">{record.contact_phone}</p>
              )}
            </div>
            <Badge
              variant={DEBT_STATUS_VARIANTS[record.display_status] || 'neutral'}
              size="md"
            >
              {DEBT_STATUS_LABELS[record.display_status] || record.display_status}
            </Badge>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Total
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {formatCurrency(record.total_amount)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Terbayar
              </p>
              <p className="mt-0.5 text-sm font-bold text-emerald-700">
                {formatCurrency(record.paid_amount)}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Sisa
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {formatCurrency(record.remaining_amount)}
              </p>
            </div>
          </div>

          <div className="mt-3">
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${record.progress}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
              <span>{record.progress}% terbayar</span>
              <span className={dueInfo.tone === 'danger' ? 'font-semibold text-red-600' : ''}>
                {dueInfo.label}
              </span>
            </div>
          </div>
        </div>

        {record.status !== 'paid' && (
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 px-3.5 py-2.5 text-xs text-emerald-800">
            {kind === 'debt' ? (
              <>
                Pembayaran utang akan mengurangi saldo rekening kas dan membuat transaksi{' '}
                <strong>Kas Keluar</strong>.
              </>
            ) : (
              <>
                Penerimaan piutang akan menambah saldo rekening kas dan membuat transaksi{' '}
                <strong>Kas Masuk</strong>.
              </>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <InfoRow icon={CalendarClock} label="Tanggal Transaksi">
            {formatDate(record.transaction_date)}
          </InfoRow>
          <InfoRow icon={Clock3} label="Jatuh Tempo">
            {record.due_date ? formatDate(record.due_date) : '-'}
          </InfoRow>
          <InfoRow icon={CircleDollarSign} label="Terakhir Diperbarui">
            {formatDateTime(record.updated_at)}
          </InfoRow>
          <InfoRow icon={UserRound} label="Catatan">
            <span className="whitespace-pre-line">{record.notes || '-'}</span>
          </InfoRow>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Riwayat Pembayaran
            </p>
            {!isLoadingPayments && payments.length > 0 && (
              <span className="text-[10px] text-slate-400">{payments.length} pembayaran</span>
            )}
          </div>

          {isLoadingPayments ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-8 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat riwayat...
            </div>
          ) : hasPayments ? (
            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {payments.map((payment) => {
                const isDebt = Boolean(payment.debt_id);
                return (
                  <div
                    key={payment.id}
                    className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-3"
                  >
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        isDebt ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'
                      }`}
                    >
                      {isDebt ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : (
                        <ArrowDownLeft className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900">
                          {formatCurrency(payment.amount)}
                        </p>
                        <p className="whitespace-nowrap text-[10px] text-slate-400">
                          {formatDateTime(payment.payment_date)}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        {payment.account_name}
                        {payment.recorded_by_name ? ` · oleh ${payment.recorded_by_name}` : ''}
                      </p>
                      {payment.notes && (
                        <p className="mt-0.5 text-[11px] italic text-slate-400">{payment.notes}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center">
              <p className="text-xs text-slate-500">Belum ada pembayaran tercatat.</p>
            </div>
          )}
        </div>

        {hasPayments && canManage && (
          <p className="text-[10px] leading-relaxed text-slate-400">
            Catatan yang sudah memiliki pembayaran tidak dapat diubah atau dihapus untuk menjaga
            konsistensi jurnal kas.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <div className="flex gap-2">
            {canManage && (
              <Button
                variant="outline"
                size="sm"
                icon={Pencil}
                onClick={() => onEdit(record)}
                disabled={hasPayments || isBusy}
                title={hasPayments ? 'Tidak dapat diubah karena sudah ada pembayaran' : 'Ubah catatan'}
              >
                Ubah
              </Button>
            )}
            {canManage && (
              <Button
                variant="ghost"
                size="sm"
                icon={Trash2}
                onClick={() => onDelete(record)}
                disabled={hasPayments || isBusy}
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                title={hasPayments ? 'Tidak dapat dihapus karena sudah ada pembayaran' : 'Hapus catatan'}
              >
                Hapus
              </Button>
            )}
          </div>

          {canPay && record.status !== 'paid' && (
            <Button size="sm" icon={PlusCircle} onClick={() => onPay(record)} disabled={isBusy}>
              Catat Pembayaran
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default DebtDetailModal;
