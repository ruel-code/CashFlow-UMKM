import React, { useState } from 'react';
import { Check, Loader2, Save } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import { useBusiness } from '../../contexts/BusinessContext';
import { categoryService } from '../../services/categoryService';
import {
  CATEGORY_COLORS,
  CATEGORY_ICON_OPTIONS,
  CategoryIcon,
} from './categoryIcons';

export function CategoryFormModal({ isOpen, onClose, category, initialType = 'expense', onSaved }) {
  const { activeBusiness } = useBusiness();
  const isEdit = Boolean(category?.id);

  const [name, setName] = useState(category?.name || '');
  const [type, setType] = useState(category?.type || initialType);
  const [color, setColor] = useState(category?.color || CATEGORY_COLORS[0]);
  const [icon, setIcon] = useState(category?.icon || 'Tag');
  const [isActive, setIsActive] = useState(category?.is_active ?? true);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const usageCount = Number(category?.transaction_count) || 0;
  const typeLocked = isEdit;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setServerError('');

    const nextErrors = {};
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      nextErrors.name = 'Nama kategori minimal 2 karakter.';
    } else if (cleanName.length > 100) {
      nextErrors.name = 'Nama kategori maksimal 100 karakter.';
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
      nextErrors.color = 'Pilih warna kategori yang valid.';
    }
    if (!icon) {
      nextErrors.icon = 'Pilih ikon kategori.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    try {
      setIsSubmitting(true);
      await categoryService.saveCategory({
        businessId: activeBusiness.id,
        categoryId: category?.id || null,
        name: cleanName,
        type,
        color,
        icon,
        isActive,
      });
      onSaved(isEdit ? 'Kategori berhasil diperbarui.' : 'Kategori baru berhasil dibuat.');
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
      title={isEdit ? 'Ubah Kategori' : 'Kategori Baru'}
      subtitle="Kategori membantu analisis arus kas dan laporan keuangan."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {serverError && <Alert type="error" message={serverError} onClose={() => setServerError('')} />}

        <div>
          <p className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-700">
            Tipe Kategori
          </p>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[
              { value: 'income', label: 'Kas Masuk' },
              { value: 'expense', label: 'Kas Keluar' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={typeLocked}
                onClick={() => setType(option.value)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  type === option.value
                    ? option.value === 'income'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-red-500 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-white hover:text-slate-800'
                } disabled:cursor-not-allowed disabled:opacity-70`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {typeLocked && (
            <p className="mt-1.5 text-[10px] text-slate-400">
              Tipe kategori tidak dapat diubah. Buat kategori baru pada tipe yang diinginkan.
            </p>
          )}
        </div>

        <Input
          label="Nama Kategori"
          placeholder={type === 'income' ? 'Contoh: Penjualan Kue' : 'Contoh: Kemasan Produk'}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          error={errors.name}
          maxLength={100}
          autoFocus
        />

        <div>
          <p className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-700">
            Warna
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORY_COLORS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setColor(option);
                  if (errors.color) setErrors((prev) => ({ ...prev, color: undefined }));
                }}
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform hover:scale-110 ${
                  color.toLowerCase() === option.toLowerCase()
                    ? 'border-slate-900'
                    : 'border-transparent'
                }`}
                style={{ backgroundColor: option }}
                aria-label={`Pilih warna ${option}`}
              >
                {color.toLowerCase() === option.toLowerCase() && (
                  <Check className="h-3.5 w-3.5 text-white" />
                )}
              </button>
            ))}
            <label className="ml-1 flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2 text-[10px] font-medium text-slate-500 hover:bg-slate-50">
              <span
                className="h-4 w-4 rounded-full border border-slate-200"
                style={{ backgroundColor: color }}
              />
              Kustom
              <input
                type="color"
                value={color}
                onChange={(event) => setColor(event.target.value)}
                className="sr-only"
              />
            </label>
          </div>
          {errors.color && <p className="mt-1 text-xs font-medium text-red-600">{errors.color}</p>}
        </div>

        <div>
          <p className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-700">
            Ikon
          </p>
          <div className="grid max-h-36 grid-cols-8 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-10">
            {CATEGORY_ICON_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                title={option.label}
                onClick={() => {
                  setIcon(option.value);
                  if (errors.icon) setErrors((prev) => ({ ...prev, icon: undefined }));
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                  icon === option.value
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                }`}
                aria-label={option.label}
              >
                <CategoryIcon name={option.value} className="h-4 w-4" />
              </button>
            ))}
          </div>
          {errors.icon && <p className="mt-1 text-xs font-medium text-red-600">{errors.icon}</p>}
        </div>

        {isEdit && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 px-3.5 py-3">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>
              <span className="block text-xs font-semibold text-slate-800">Kategori aktif</span>
              <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-500">
                Kategori nonaktif tidak muncul pada formulir transaksi, tetapi riwayat lama tetap utuh.
              </span>
            </span>
          </label>
        )}

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-sm"
            style={{ backgroundColor: color }}
          >
            <CategoryIcon name={icon} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">
              {name.trim() || 'Pratinjau kategori'}
            </p>
            <p className="text-[10px] text-slate-500">
              {type === 'income' ? 'Kas Masuk' : 'Kas Keluar'}
              {isEdit ? ` · ${usageCount} transaksi` : ' · Kategori baru'}
            </p>
          </div>
          {!isActive && (
            <span className="ml-auto rounded-full bg-slate-200 px-2 py-0.5 text-[9px] font-semibold text-slate-500">
              NONAKTIF
            </span>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="submit" disabled={isSubmitting} icon={isSubmitting ? Loader2 : Save}>
            {isSubmitting ? 'Menyimpan...' : 'Simpan Kategori'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default CategoryFormModal;
