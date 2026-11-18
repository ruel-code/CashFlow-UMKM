import React, { useMemo, useRef, useState } from 'react';
import { CalendarDays, Loader2, Phone, Save, User } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import {
  formatCurrency,
  getCurrencySymbol,
  parseCurrencyInput,
} from '../../utils/formatCurrency';
import {
  formatAmountInput,
  getLocalDateKey,
  MAX_TRANSACTION_NOTES_LENGTH,
} from '../../utils/transactionHelpers';
import {
  createIdempotencyKey,
  DEBT_KIND_LABELS,
  getDefaultDueDate,
  validateDebtForm,
} from '../../utils/debtHelpers';

const textareaClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100';

export function DebtFormModal({ isOpen, onClose, kind, record, onSaved, service, businessId }) {
  const isEdit = Boolean(record?.id);
  const idempotencyKey = useRef(createIdempotencyKey());

  const [form, setForm] = useState(() => ({
    contactName: record?.contact_name || '',
    contactPhone: record?.contact_phone || '',
    amountInput: record ? formatCurrency(Number(record.total_amount), false) : '',
    transactionDate: record?.transaction_date || getLocalDateKey(new Date()),
    dueDate: record?.due_date || getDefaultDueDate(),
    notes: record?.notes || '',
  }));
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const amount = useMemo(() => parseCurrencyInput(form.amountInput), [form.amountInput]);
  const kindLabel = DEBT_KIND_LABELS[kind] || 'Catatan';

  const update = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (serverError) setServerError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setServerError('');

    const nextErrors = validateDebtForm({
      contactName: form.contactName,
      contactPhone: form.contactPhone,
      amount,
      transactionDate: form.transactionDate,
      dueDate: form.dueDate,
      notes: form.notes,
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        businessId,
        kind,
        contactName: form.contactName,
        contactPhone: form.contactPhone,
        totalAmount: amount,
        transactionDate: form.transactionDate,
        dueDate: form.dueDate || null,
        notes: form.notes,
      };

      if (isEdit) {
        await service.updateRecord({ ...payload, recordId: record.id });
      } else {
        await service.createRecord({
          ...payload,
          idempotencyKey: idempotencyKey.current,
        });
      }

      onSaved();
    } catch (error) {
      setServerError(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? `Ubah ${kindLabel}` : `Catat ${kindLabel}`}
      subtitle={
        isEdit
          ? 'Perubahan total hanya dapat dilakukan sebelum ada pembayaran.'
          : 'Catatan ini tidak langsung mengubah saldo kas sampai pembayaran dicatat.'
      }
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {serverError && <Alert type="error" message={serverError} onClose={() => setServerError('')} />}

        <Input
          label="Nama Kontak / Pihak"
          placeholder={kind === 'debt' ? 'Contoh: Supplier Berkah Jaya' : 'Contoh: Toko Makmur'}
          value={form.contactName}
          onChange={(event) => update('contactName', event.target.value)}
          error={errors.contactName}
          leftIcon={User}
          maxLength={120}
          autoFocus
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Total Nominal"
            placeholder="0"
            value={form.amountInput}
            onChange={(event) => update('amountInput', formatAmountInput(event.target.value))}
            error={errors.amount}
            inputMode="numeric"
            leftIcon={() => (
              <span className="text-xs font-semibold text-slate-400">
                {getCurrencySymbol()}
              </span>
            )}
          />

          <Input
            label="Nomor Telepon (opsional)"
            placeholder="08xx xxxx xxxx"
            value={form.contactPhone}
            onChange={(event) => update('contactPhone', event.target.value)}
            error={errors.contactPhone}
            leftIcon={Phone}
            maxLength={30}
            inputMode="tel"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Tanggal Transaksi"
            type="date"
            value={form.transactionDate}
            onChange={(event) => update('transactionDate', event.target.value)}
            error={errors.transactionDate}
            leftIcon={CalendarDays}
          />

          <Input
            label="Jatuh Tempo (opsional)"
            type="date"
            value={form.dueDate}
            onChange={(event) => update('dueDate', event.target.value)}
            error={errors.dueDate}
            min={form.transactionDate || undefined}
            leftIcon={CalendarDays}
          />
        </div>

        <div>
          <label
            htmlFor="debt-notes"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700"
          >
            Catatan (opsional)
          </label>
          <textarea
            id="debt-notes"
            rows={3}
            maxLength={MAX_TRANSACTION_NOTES_LENGTH}
            value={form.notes}
            onChange={(event) => update('notes', event.target.value)}
            className={`${textareaClass} resize-none`}
            placeholder="Detail barang, nomor nota, atau kesepakatan pembayaran..."
          />
          <div className="mt-1 flex items-center justify-between">
            {errors.notes ? (
              <p className="text-xs font-medium text-red-600">{errors.notes}</p>
            ) : (
              <span />
            )}
            <p className="text-[10px] text-slate-400">
              {form.notes.length}/{MAX_TRANSACTION_NOTES_LENGTH}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-500">Total yang dicatat</span>
            <span className="text-base font-bold tracking-tight text-slate-900">
              {formatCurrency(amount)}
            </span>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Batal
          </Button>
          <Button type="submit" disabled={submitting} icon={submitting ? Loader2 : Save}>
            {submitting ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Catatan'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default DebtFormModal;
