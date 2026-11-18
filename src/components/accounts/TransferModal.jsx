import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CalendarDays, Landmark, Loader2, Send } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import { useBusiness } from '../../contexts/BusinessContext';
import { accountService } from '../../services/accountService';
import {
  formatCurrency,
  getCurrencySymbol,
  parseCurrencyInput,
} from '../../utils/formatCurrency';
import {
  createIdempotencyKey,
  paymentDateKeyToIso,
} from '../../utils/debtHelpers';
import {
  formatAmountInput,
  getLocalDateKey,
} from '../../utils/transactionHelpers';

export function TransferModal({ isOpen, onClose, accounts, onSaved }) {
  const { activeBusiness } = useBusiness();
  const activeAccounts = accounts.filter((account) => account.is_active);
  const idempotencyKey = useRef(createIdempotencyKey());

  const [fromAccountId, setFromAccountId] = useState(activeAccounts[0]?.id || '');
  const [toAccountId, setToAccountId] = useState(activeAccounts[1]?.id || '');
  const [amountInput, setAmountInput] = useState('');
  const [transferDate, setTransferDate] = useState(getLocalDateKey(new Date()));
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const amount = useMemo(() => parseCurrencyInput(amountInput), [amountInput]);
  const source = activeAccounts.find((account) => account.id === fromAccountId);
  const destination = activeAccounts.find((account) => account.id === toAccountId);

  useEffect(() => {
    if (!activeAccounts.some((account) => account.id === fromAccountId)) {
      setFromAccountId(activeAccounts[0]?.id || '');
    }
    if (!activeAccounts.some((account) => account.id === toAccountId)) {
      setToAccountId(activeAccounts.find((account) => account.id !== fromAccountId)?.id || '');
    }
  }, [accounts, fromAccountId, toAccountId]);

  const handleFromChange = (value) => {
    setFromAccountId(value);
    if (value === toAccountId) {
      setToAccountId(activeAccounts.find((account) => account.id !== value)?.id || '');
    }
    if (errors.fromAccountId) setErrors((prev) => ({ ...prev, fromAccountId: undefined }));
    if (serverError) setServerError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setServerError('');

    const nextErrors = {};
    if (!fromAccountId) nextErrors.fromAccountId = 'Pilih rekening sumber.';
    if (!toAccountId) nextErrors.toAccountId = 'Pilih rekening tujuan.';
    if (fromAccountId && toAccountId && fromAccountId === toAccountId) {
      nextErrors.toAccountId = 'Rekening tujuan harus berbeda.';
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      nextErrors.amount = 'Nominal transfer harus lebih besar dari 0.';
    } else if (source && amount > source.balance) {
      nextErrors.amount = 'Saldo rekening sumber tidak mencukupi.';
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(transferDate)) {
      nextErrors.transferDate = 'Tanggal transfer wajib diisi.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    try {
      setIsSubmitting(true);
      await accountService.transfer({
        businessId: activeBusiness.id,
        fromAccountId,
        toAccountId,
        amount,
        transferDate: paymentDateKeyToIso(transferDate),
        notes,
        idempotencyKey: idempotencyKey.current,
      });
      onSaved('Transfer antar rekening berhasil dicatat.');
    } catch (error) {
      setServerError(error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Transfer Antar Rekening"
      subtitle="Hanya memindahkan saldo, bukan mencatat pendapatan atau pengeluaran."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {serverError && <Alert type="error" message={serverError} onClose={() => setServerError('')} />}

        {activeAccounts.length < 2 ? (
          <Alert
            type="warning"
            title="Rekening aktif belum cukup"
            message="Transfer memerlukan minimal dua rekening kas aktif."
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-[1fr,auto,1fr] sm:items-end">
              <div>
                <label
                  htmlFor="transfer-from"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  Dari Rekening
                </label>
                <div className="relative">
                  <Landmark className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select
                    id="transfer-from"
                    value={fromAccountId}
                    onChange={(event) => handleFromChange(event.target.value)}
                    className={`w-full appearance-none rounded-xl border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                      errors.fromAccountId
                        ? 'border-red-300 focus:ring-red-100'
                        : 'border-slate-200 focus:border-emerald-500 focus:ring-emerald-100'
                    }`}
                  >
                    {activeAccounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </div>
                {source && (
                  <p className="mt-1 text-[10px] text-slate-500">
                    Saldo {formatCurrency(source.balance)}
                  </p>
                )}
                {errors.fromAccountId && (
                  <p className="mt-1 text-xs text-red-600">{errors.fromAccountId}</p>
                )}
              </div>

              <div className="hidden pb-6 sm:flex sm:items-center sm:justify-center">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>

              <div>
                <label
                  htmlFor="transfer-to"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  Ke Rekening
                </label>
                <div className="relative">
                  <Landmark className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select
                    id="transfer-to"
                    value={toAccountId}
                    onChange={(event) => {
                      setToAccountId(event.target.value);
                      if (errors.toAccountId) {
                        setErrors((prev) => ({ ...prev, toAccountId: undefined }));
                      }
                    }}
                    className={`w-full appearance-none rounded-xl border bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                      errors.toAccountId
                        ? 'border-red-300 focus:ring-red-100'
                        : 'border-slate-200 focus:border-emerald-500 focus:ring-emerald-100'
                    }`}
                  >
                    {activeAccounts.map((account) => (
                      <option key={account.id} value={account.id} disabled={account.id === fromAccountId}>
                        {account.name}
                      </option>
                    ))}
                  </select>
                </div>
                {destination && (
                  <p className="mt-1 text-[10px] text-slate-500">
                    Saldo {formatCurrency(destination.balance)}
                  </p>
                )}
                {errors.toAccountId && (
                  <p className="mt-1 text-xs text-red-600">{errors.toAccountId}</p>
                )}
              </div>
            </div>

            <Input
              label="Nominal Transfer"
              placeholder="0"
              value={amountInput}
              onChange={(event) => {
                setAmountInput(formatAmountInput(event.target.value));
                if (errors.amount) setErrors((prev) => ({ ...prev, amount: undefined }));
              }}
              error={errors.amount}
              inputMode="numeric"
              leftIcon={() => (
                <span className="text-xs font-semibold text-slate-400">
                  {getCurrencySymbol()}
                </span>
              )}
            />

            <Input
              label="Tanggal Transfer"
              type="date"
              value={transferDate}
              onChange={(event) => setTransferDate(event.target.value)}
              error={errors.transferDate}
              leftIcon={CalendarDays}
              max={getLocalDateKey(new Date())}
            />

            <div>
              <label
                htmlFor="transfer-notes"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Catatan (opsional)
              </label>
              <textarea
                id="transfer-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                placeholder="Contoh: Setoran kasir ke rekening bank"
              />
            </div>

            {source && destination && amount > 0 && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {source.name} setelah transfer
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-slate-900">
                    {formatCurrency(Math.max(0, source.balance - amount))}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {destination.name} setelah transfer
                  </p>
                  <p className="mt-0.5 text-xs font-bold text-emerald-700">
                    {formatCurrency(destination.balance + amount)}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                Batal
              </Button>
              <Button type="submit" disabled={isSubmitting} icon={isSubmitting ? Loader2 : Send}>
                {isSubmitting ? 'Memproses...' : 'Transfer Saldo'}
              </Button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}

export default TransferModal;
