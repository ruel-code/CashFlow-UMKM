import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, Loader2, Landmark, WalletCards } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import {
  formatCurrency,
  getCurrencySymbol,
  parseCurrencyInput,
} from '../../utils/formatCurrency';
import { formatAmountInput, getLocalDateKey } from '../../utils/transactionHelpers';
import {
  createIdempotencyKey,
  DEBT_KIND_LABELS,
  paymentDateKeyToIso,
  validatePaymentForm,
} from '../../utils/debtHelpers';

export function DebtPaymentModal({
  isOpen,
  onClose,
  record,
  kind,
  accounts,
  onSaved,
  service,
  businessId,
}) {
  const idempotencyKey = useRef(createIdempotencyKey());
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [amountInput, setAmountInput] = useState('');
  const [paymentDate, setPaymentDate] = useState(getLocalDateKey(new Date()));
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (accounts.length > 0 && !accountId) {
      setAccountId(accounts[0].id);
    }
  }, [accounts, accountId]);

  const amount = useMemo(() => parseCurrencyInput(amountInput), [amountInput]);
  const remaining = Number(record?.remaining_amount) || 0;
  const selectedAccount = accounts.find((account) => account.id === accountId);
  const kindLabel = DEBT_KIND_LABELS[kind] || 'Catatan';

  const update = (setter, field) => (event) => {
    setter(event.target.value);
    if (field && errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (serverError) setServerError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setServerError('');

    const nextErrors = validatePaymentForm({
      record,
      accountId,
      amount,
      paymentDate,
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    try {
      setSubmitting(true);
      await service.recordPayment({
        businessId,
        kind,
        recordId: record.id,
        accountId,
        amount,
        paymentDate: paymentDateKeyToIso(paymentDate),
        notes,
        idempotencyKey: idempotencyKey.current,
      });
      onSaved();
    } catch (error) {
      setServerError(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!record) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Catat Pembayaran ${kindLabel}`}
      subtitle="Pembayaran otomatis membuat transaksi kas dan memperbarui saldo rekening."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {serverError && <Alert type="error" message={serverError} onClose={() => setServerError('')} />}

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{record.contact_name}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Total {formatCurrency(record.total_amount)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Sisa Tagihan
              </p>
              <p className="text-base font-bold tracking-tight text-emerald-700">
                {formatCurrency(remaining)}
              </p>
            </div>
          </div>
        </div>

        {accounts.length === 0 ? (
          <Alert
            type="warning"
            title="Belum ada rekening aktif"
            message="Tambahkan rekening kas aktif terlebih dahulu sebelum mencatat pembayaran."
          />
        ) : (
          <>
            <div>
              <label
                htmlFor="payment-account"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Rekening Kas
              </label>
              <div className="relative">
                <Landmark className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  id="payment-account"
                  value={accountId}
                  onChange={update(setAccountId, 'accountId')}
                  className={`w-full appearance-none rounded-xl border bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                    errors.accountId
                      ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                      : 'border-slate-200 focus:border-emerald-500 focus:ring-emerald-100'
                  }`}
                >
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} — {formatCurrency(account.balance)}
                    </option>
                  ))}
                </select>
                <WalletCards className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </div>
              {errors.accountId && (
                <p className="mt-1.5 text-xs font-medium text-red-600">{errors.accountId}</p>
              )}
            </div>

            <div>
              <Input
                label="Nominal Pembayaran"
                placeholder="0"
                value={amountInput}
                onChange={update(setAmountInput, 'amount')}
                error={errors.amount}
                inputMode="numeric"
                leftIcon={() => (
                  <span className="text-xs font-semibold text-slate-400">
                    {getCurrencySymbol()}
                  </span>
                )}
              />
              <button
                type="button"
                onClick={() => setAmountInput(formatAmountInput(String(Math.round(remaining))))}
                className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Lunasi sisa tagihan
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Tanggal Pembayaran"
                type="date"
                value={paymentDate}
                onChange={update(setPaymentDate, 'paymentDate')}
                error={errors.paymentDate}
                leftIcon={CalendarDays}
                max={getLocalDateKey(new Date())}
              />

              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Sisa Setelah Pembayaran
                </p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {formatCurrency(Math.max(0, remaining - amount))}
                </p>
                {selectedAccount && (
                  <p className="mt-0.5 truncate text-[10px] text-slate-400">
                    {selectedAccount.name}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="payment-notes"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Catatan (opsional)
              </label>
              <textarea
                id="payment-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={update(setNotes)}
                className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                placeholder="Contoh: Pembayaran termin pertama"
              />
            </div>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting} icon={submitting ? Loader2 : CheckCircle2}>
                {submitting ? 'Memproses...' : 'Catat Pembayaran'}
              </Button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}

export default DebtPaymentModal;
