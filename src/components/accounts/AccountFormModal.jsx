import React, { useState } from 'react';
import {
  Banknote,
  Building2,
  CreditCard,
  Landmark,
  Loader2,
  Save,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import { useBusiness } from '../../contexts/BusinessContext';
import { accountService } from '../../services/accountService';
import { formatCurrency } from '../../utils/formatCurrency';

export const ACCOUNT_TYPES = [
  { value: 'cash', label: 'Tunai', description: 'Kas fisik / laci kasir', icon: Banknote },
  { value: 'bank', label: 'Bank', description: 'Rekening bank usaha', icon: Landmark },
  { value: 'ewallet', label: 'E-Wallet', description: 'QRIS / dompet digital', icon: Smartphone },
  { value: 'other', label: 'Lainnya', description: 'Akun kas khusus', icon: CreditCard },
];

export function AccountFormModal({ isOpen, onClose, account, onSaved }) {
  const { activeBusiness } = useBusiness();
  const isEdit = Boolean(account?.id);

  const [name, setName] = useState(account?.name || '');
  const [accountType, setAccountType] = useState(account?.account_type || 'cash');
  const [accountNumber, setAccountNumber] = useState(account?.account_number || '');
  const [isActive, setIsActive] = useState(account?.is_active ?? true);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasBalance = isEdit && Number(account?.balance) !== 0;
  const deactivateLocked = isEdit && hasBalance && account?.is_active;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setServerError('');

    const nextErrors = {};
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      nextErrors.name = 'Nama rekening minimal 2 karakter.';
    } else if (cleanName.length > 100) {
      nextErrors.name = 'Nama rekening maksimal 100 karakter.';
    }
    if (accountNumber.trim().length > 100) {
      nextErrors.accountNumber = 'Nomor rekening maksimal 100 karakter.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    try {
      setIsSubmitting(true);
      await accountService.saveAccount({
        businessId: activeBusiness.id,
        accountId: account?.id || null,
        name: cleanName,
        accountType,
        accountNumber,
        isActive,
      });
      onSaved(isEdit ? 'Rekening kas berhasil diperbarui.' : 'Rekening kas baru berhasil dibuat.');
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
      title={isEdit ? 'Ubah Rekening Kas' : 'Rekening Kas Baru'}
      subtitle="Saldo rekening hanya berubah melalui transaksi, pembayaran, atau transfer."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {serverError && <Alert type="error" message={serverError} onClose={() => setServerError('')} />}

        <Input
          label="Nama Rekening"
          placeholder="Contoh: BCA Operasional"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          error={errors.name}
          maxLength={100}
          leftIcon={Wallet}
          autoFocus
        />

        <div>
          <p className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-700">
            Tipe Rekening
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ACCOUNT_TYPES.map((option) => {
              const Icon = option.icon;
              const selected = accountType === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setAccountType(option.value)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all ${
                    selected
                      ? 'border-emerald-300 bg-emerald-50/70 ring-1 ring-emerald-100'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Icon
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      selected ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span>
                    <span
                      className={`block text-xs font-semibold ${
                        selected ? 'text-emerald-900' : 'text-slate-800'
                      }`}
                    >
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-slate-500">
                      {option.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <Input
          label="Nomor Rekening (opsional)"
          placeholder={accountType === 'cash' ? 'Contoh: Kas Kasir' : 'Nomor atau identitas akun'}
          value={accountNumber}
          onChange={(event) => {
            setAccountNumber(event.target.value);
            if (errors.accountNumber) {
              setErrors((prev) => ({ ...prev, accountNumber: undefined }));
            }
          }}
          error={errors.accountNumber}
          maxLength={100}
          leftIcon={Building2}
        />

        {isEdit && (
          <>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Saldo Saat Ini
                </p>
                <p className="mt-0.5 text-base font-bold text-slate-900">
                  {formatCurrency(account.balance)}
                </p>
              </div>
              <p className="max-w-[160px] text-right text-[10px] leading-snug text-slate-400">
                Saldo tidak dapat diubah langsung dari halaman ini.
              </p>
            </div>

            <label
              className={`flex items-start gap-3 rounded-xl border border-slate-200 px-3.5 py-3 ${
                deactivateLocked ? 'cursor-not-allowed bg-slate-50/70' : 'cursor-pointer'
              }`}
            >
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
                disabled={deactivateLocked}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>
                <span className="block text-xs font-semibold text-slate-800">Rekening aktif</span>
                <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-500">
                  {deactivateLocked
                    ? 'Pindahkan saldo terlebih dahulu sebelum menonaktifkan rekening ini.'
                    : 'Rekening nonaktif tidak dapat dipilih pada transaksi baru, tetapi riwayatnya tetap tersimpan.'}
                </span>
              </span>
            </label>
          </>
        )}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" disabled={isSubmitting} icon={isSubmitting ? Loader2 : Save}>
            {isSubmitting ? 'Menyimpan...' : 'Simpan Rekening'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default AccountFormModal;
