import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  Link2,
  ShieldCheck,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Alert } from '../ui/Alert';
import { transactionService } from '../../services/transactionService';
import { getCurrencySymbol, parseCurrencyInput } from '../../utils/formatCurrency';
import {
  ACCOUNT_TYPE_LABELS,
  MAX_TRANSACTION_NOTES_LENGTH,
  amountToDigits,
  formatAmountInput,
  nowAsDateTimeLocal,
  parseDateTimeLocal,
  toDateTimeLocalValue,
  validateTransactionForm,
} from '../../utils/transactionHelpers';

export function TransactionFormModal({
  isOpen,
  onClose,
  onSaved,
  businessId,
  mode = 'create',
  initialType = 'income',
  transaction = null,
  accounts = [],
  categories = [],
}) {
  const isEdit = mode === 'edit';

  const [type, setType] = useState('income');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [transactionDate, setTransactionDate] = useState('');
  const [notes, setNotes] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    setErrors({});
    setServerError(null);
    setIsSubmitting(false);

    if (isEdit && transaction) {
      setType(transaction.type === 'expense' ? 'expense' : 'income');
      setAmount(amountToDigits(transaction.amount));
      setCategoryId(transaction.category_id || '');
      setAccountId(transaction.account_id || '');
      setTransactionDate(
        toDateTimeLocalValue(transaction.transaction_date) || nowAsDateTimeLocal()
      );
      setNotes(transaction.notes || '');
      setProofUrl(transaction.proof_url || '');
      return;
    }

    setType(initialType === 'expense' ? 'expense' : 'income');
    setAmount('');
    setCategoryId('');
    setAccountId(accounts[0]?.id || '');
    setTransactionDate(nowAsDateTimeLocal());
    setNotes('');
    setProofUrl('');
  }, [isOpen, isEdit, transaction, initialType]);

  useEffect(() => {
    if (isOpen && !isEdit && !accountId && accounts.length > 0) {
      setAccountId(accounts[0].id);
    }
  }, [isOpen, isEdit, accountId, accounts]);

  const categoryOptions = useMemo(() => {
    const activeOptions = categories.filter((category) => category.type === type);
    const currentCategory = transaction?.category;

    if (
      isEdit &&
      currentCategory &&
      currentCategory.type === type &&
      !activeOptions.some((category) => category.id === currentCategory.id)
    ) {
      return [...activeOptions, { ...currentCategory, is_active: false }];
    }

    return activeOptions;
  }, [categories, type, isEdit, transaction]);

  const accountOptions = useMemo(() => {
    const currentAccount = transaction?.account;

    if (
      isEdit &&
      currentAccount &&
      !accounts.some((account) => account.id === currentAccount.id)
    ) {
      return [...accounts, { ...currentAccount, is_active: false }];
    }

    return accounts;
  }, [accounts, isEdit, transaction]);

  const selectedCategory = categoryOptions.find(
    (category) => category.id === categoryId
  );

  const clearFieldError = (field) => {
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleTypeChange = (nextType) => {
    setType(nextType);
    clearFieldError('type');

    if (selectedCategory && selectedCategory.type !== nextType) {
      setCategoryId('');
    }
  };

  const handleAmountChange = (event) => {
    const nextAmount = parseCurrencyInput(event.target.value);
    setAmount(nextAmount > 0 ? String(nextAmount) : '');
    clearFieldError('amount');
  };

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setServerError(null);

    const parsedAmount = parseCurrencyInput(amount);
    const nextErrors = validateTransactionForm({
      type,
      amount: parsedAmount,
      accountId,
      categoryId,
      categoryType: selectedCategory?.type,
      transactionDate,
      notes,
      proofUrl: proofUrl.trim(),
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const parsedDate = parseDateTimeLocal(transactionDate);
    const payload = {
      businessId,
      accountId,
      categoryId,
      type,
      amount: parsedAmount,
      transactionDate: parsedDate.toISOString(),
      notes,
      proofUrl,
    };

    setIsSubmitting(true);

    try {
      if (isEdit) {
        await transactionService.updateTransaction({
          ...payload,
          transactionId: transaction.id,
        });
      } else {
        await transactionService.createTransaction(payload);
      }

      onSaved(isEdit ? 'edit' : 'create');
    } catch (error) {
      setServerError(error.message || 'Transaksi gagal disimpan. Silakan coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={isEdit ? 'Ubah Transaksi' : 'Catat Transaksi'}
      subtitle="Saldo rekening kas akan diperbarui otomatis setelah transaksi disimpan."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5">
          <button
            type="button"
            onClick={() => handleTypeChange('income')}
            aria-pressed={type === 'income'}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
              type === 'income'
                ? 'bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-200'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <ArrowDownLeft className="h-4 w-4" />
            Kas Masuk
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('expense')}
            aria-pressed={type === 'expense'}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all ${
              type === 'expense'
                ? 'bg-white text-red-700 shadow-sm ring-1 ring-red-200'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <ArrowUpRight className="h-4 w-4" />
            Kas Keluar
          </button>
        </div>

        {errors.type && <p className="text-xs font-medium text-red-600">{errors.type}</p>}

        <div>
          <label
            htmlFor="transaction-amount"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
          >
            Nominal Transaksi
          </label>
          <div
            className={`mt-1.5 flex items-baseline gap-2 rounded-xl border bg-white px-4 py-3 transition-all ${
              errors.amount
                ? 'border-red-300 ring-2 ring-red-100'
                : type === 'expense'
                  ? 'border-slate-200 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-100'
                  : 'border-slate-200 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100'
            }`}
          >
            <span className="text-sm font-semibold text-slate-400">
              {getCurrencySymbol()}
            </span>
            <input
              id="transaction-amount"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={formatAmountInput(amount)}
              onChange={handleAmountChange}
              placeholder="0"
              aria-invalid={Boolean(errors.amount)}
              className="w-full bg-transparent text-3xl font-bold tracking-tight text-slate-900 tabular-nums outline-none placeholder:text-slate-300"
            />
          </div>
          {errors.amount ? (
            <p className="mt-1.5 text-xs font-medium text-red-600">{errors.amount}</p>
          ) : (
            <p className="mt-1.5 text-[11px] text-slate-400">
              Nominal otomatis diformat menggunakan Rupiah.
            </p>
          )}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Kategori
            </span>
            {selectedCategory && (
              <span className="text-[11px] font-medium text-slate-500">
                {selectedCategory.name}
              </span>
            )}
          </div>

          {categoryOptions.length > 0 ? (
            <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
              {categoryOptions.map((category) => {
                const isSelected = category.id === categoryId;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => {
                      setCategoryId(category.id);
                      clearFieldError('categoryId');
                    }}
                    aria-pressed={isSelected}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      isSelected
                        ? type === 'expense'
                          ? 'border-red-500 bg-red-50 text-red-900 ring-1 ring-red-500'
                          : 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: category.color || '#64748b' }}
                    />
                    <span className="truncate">{category.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <Alert
              type="warning"
              message={`Belum ada kategori aktif untuk ${type === 'income' ? 'kas masuk' : 'kas keluar'}.`}
            />
          )}

          {errors.categoryId && (
            <p className="mt-1.5 text-xs font-medium text-red-600">{errors.categoryId}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="transaction-account"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
            >
              Rekening Kas
            </label>
            <div className="relative mt-1.5">
              <select
                id="transaction-account"
                value={accountId}
                onChange={(event) => {
                  setAccountId(event.target.value);
                  clearFieldError('accountId');
                }}
                aria-invalid={Boolean(errors.accountId)}
                className={`w-full appearance-none rounded-xl border bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 transition-all focus:outline-none ${
                  errors.accountId
                    ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                    : 'border-slate-200 hover:border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100'
                }`}
              >
                <option value="">Pilih rekening</option>
                {accountOptions.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name}
                    {account.account_type
                      ? ` · ${ACCOUNT_TYPE_LABELS[account.account_type] || account.account_type}`
                      : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
            {errors.accountId ? (
              <p className="mt-1.5 text-xs font-medium text-red-600">{errors.accountId}</p>
            ) : accountOptions.length === 0 ? (
              <p className="mt-1.5 text-xs text-amber-600">
                Belum ada rekening kas aktif.
              </p>
            ) : null}
          </div>

          <Input
            label="Tanggal & Waktu"
            type="datetime-local"
            leftIcon={CalendarDays}
            value={transactionDate}
            onChange={(event) => {
              setTransactionDate(event.target.value);
              clearFieldError('transactionDate');
            }}
            error={errors.transactionDate}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <label
              htmlFor="transaction-notes"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
            >
              Catatan / Keterangan
            </label>
            <span className="text-[10px] font-medium text-slate-400">
              {notes.length}/{MAX_TRANSACTION_NOTES_LENGTH}
            </span>
          </div>
          <textarea
            id="transaction-notes"
            rows={3}
            maxLength={MAX_TRANSACTION_NOTES_LENGTH}
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value);
              clearFieldError('notes');
            }}
            placeholder="Contoh: Penjualan grosir warung Bu Siti"
            className={`w-full resize-none rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:outline-none ${
              errors.notes
                ? 'border-red-300 focus:border-red-500 focus:ring-2 focus:ring-red-100'
                : 'border-slate-200 hover:border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100'
            }`}
          />
          {errors.notes && (
            <p className="mt-1.5 text-xs font-medium text-red-600">{errors.notes}</p>
          )}
        </div>

        <Input
          label="URL Lampiran Nota (Opsional)"
          type="url"
          leftIcon={Link2}
          value={proofUrl}
          onChange={(event) => {
            setProofUrl(event.target.value);
            clearFieldError('proofUrl');
          }}
          placeholder="https://contoh.com/nota.jpg"
          error={errors.proofUrl}
        />

        {serverError && <Alert type="error" title="Transaksi gagal disimpan" message={serverError} />}

        <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            Pencatatan transaksi dan penyesuaian saldo dilakukan secara atomik oleh
            fungsi database yang aman.
          </span>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Batal
          </Button>
          <Button type="submit" isLoading={isSubmitting} className="sm:min-w-[150px]">
            {isEdit ? 'Simpan Perubahan' : 'Simpan Transaksi'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
