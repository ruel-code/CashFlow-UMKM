import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderTree,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Tags,
} from 'lucide-react';
import { AppLayout } from '../../components/layout/AppLayout';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  CategoryIcon,
} from '../../components/categories/categoryIcons';
import { CategoryFormModal } from '../../components/categories/CategoryFormModal';
import { useBusiness } from '../../contexts/BusinessContext';
import { categoryService } from '../../services/categoryService';
import { formatDate } from '../../utils/formatDate';

export function CategoriesPage() {
  const { activeBusiness, activeRole } = useBusiness();
  const canManage = activeRole === 'owner' || activeRole === 'admin';

  const [categories, setCategories] = useState([]);
  const [activeType, setActiveType] = useState('expense');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [formState, setFormState] = useState({ open: false, category: null });

  useEffect(() => {
    let isCurrent = true;

    async function loadCategories() {
      if (!activeBusiness?.id) return;

      setIsLoading(true);
      setLoadError('');

      try {
        const data = await categoryService.getCategories(activeBusiness.id);
        if (isCurrent) setCategories(data);
      } catch (error) {
        if (isCurrent) {
          setLoadError(error.message);
          setCategories([]);
        }
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    }

    loadCategories();
    return () => {
      isCurrent = false;
    };
  }, [activeBusiness?.id, refreshKey]);

  const incomeCount = categories.filter(
    (category) => category.type === 'income' && category.is_active
  ).length;
  const expenseCount = categories.filter(
    (category) => category.type === 'expense' && category.is_active
  ).length;
  const usedCount = categories.filter((category) => category.transaction_count > 0).length;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return categories.filter((category) => {
      if (category.type !== activeType) return false;
      if (term && !category.name.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [categories, activeType, search]);

  const activeOfType = filtered.filter((category) => category.is_active);
  const inactiveOfType = filtered.filter((category) => !category.is_active);

  const openCreate = () => {
    setFormState({ open: true, category: null });
  };

  const openEdit = (category) => {
    if (!canManage) return;
    setFormState({ open: true, category });
  };

  const handleSaved = (message) => {
    setFormState({ open: false, category: null });
    setNotice(message);
    setRefreshKey((value) => value + 1);
  };

  const renderCategory = (category) => {
    const isInactive = !category.is_active;
    return (
      <div
        key={category.id}
        className={`group relative flex items-start gap-3 rounded-2xl border p-3.5 transition-all ${
          isInactive
            ? 'border-slate-200/70 bg-slate-50/70'
            : 'border-slate-200/80 bg-white hover:border-emerald-200 hover:shadow-sm'
        }`}
      >
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isInactive ? 'opacity-60' : ''
          }`}
          style={{
            backgroundColor: `${category.color}18`,
            color: category.color,
          }}
        >
          <CategoryIcon name={category.icon} className="h-5 w-5" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p
              className={`truncate text-sm font-semibold ${
                isInactive ? 'text-slate-500' : 'text-slate-900'
              }`}
            >
              {category.name}
            </p>
            {category.is_default && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                Bawaan
              </span>
            )}
            {isInactive && <Badge variant="neutral">Nonaktif</Badge>}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-slate-400">
            <span>
              {category.transaction_count > 0
                ? `${category.transaction_count} transaksi`
                : 'Belum digunakan'}
            </span>
            {category.last_used_at && (
              <>
                <span aria-hidden="true">·</span>
                <span>Terakhir {formatDate(category.last_used_at, 'dd MMM yyyy')}</span>
              </>
            )}
          </div>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => openEdit(category)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-400 transition-colors hover:border-slate-200 hover:bg-white hover:text-slate-700"
            aria-label={`Ubah kategori ${category.name}`}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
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
              Pengaturan Keuangan
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
              Kategori Transaksi
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
              Kelompokkan kas masuk dan keluar agar laporan lebih mudah dibaca. Kategori yang sudah
              dipakai tidak dihapus, hanya dinonaktifkan.
            </p>
          </div>

          {canManage && (
            <Button icon={Plus} onClick={openCreate} className="shrink-0">
              Kategori Baru
            </Button>
          )}
        </div>

        {loadError && <Alert type="error" title="Gagal memuat kategori" message={loadError} />}
        {notice && <Alert type="success" message={notice} onClose={() => setNotice('')} />}

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400 sm:text-[10px]">
                Kategori Masuk
              </p>
              <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900">{incomeCount}</p>
            <p className="text-[9px] text-slate-400">aktif</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400 sm:text-[10px]">
                Kategori Keluar
              </p>
              <FolderTree className="h-3.5 w-3.5 text-red-400" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900">{expenseCount}</p>
            <p className="text-[9px] text-slate-400">aktif</p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-400 sm:text-[10px]">
                Sudah Digunakan
              </p>
              <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-slate-900">{usedCount}</p>
            <p className="text-[9px] text-slate-400">kategori</p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm sm:inline-grid sm:w-auto">
            {[
              { value: 'income', label: 'Kas Masuk', count: incomeCount, activeClass: 'bg-emerald-600' },
              { value: 'expense', label: 'Kas Keluar', count: expenseCount, activeClass: 'bg-red-500' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setActiveType(option.value)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  activeType === option.value
                    ? `${option.activeClass} text-white shadow-sm`
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                }`}
              >
                {option.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] ${
                    activeType === option.value
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {option.count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari kategori..."
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              aria-label="Cari kategori"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div
                key={item}
                className="flex animate-pulse items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5"
              >
                <div className="h-10 w-10 rounded-xl bg-slate-100" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-3 w-2/3 rounded bg-slate-100" />
                  <div className="h-2.5 w-1/2 rounded bg-slate-50" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white px-4 py-12 text-center shadow-sm">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Tags className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">
              {search ? 'Kategori tidak ditemukan' : 'Belum ada kategori'}
            </p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              {search
                ? 'Coba kata kunci lain atau pilih tipe kategori yang berbeda.'
                : 'Buat kategori untuk merapikan pencatatan kas masuk dan keluar.'}
            </p>
            {canManage && !search && (
              <Button size="sm" icon={Plus} onClick={openCreate} className="mt-4">
                Buat Kategori
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {activeOfType.map(renderCategory)}
            </div>

            {inactiveOfType.length > 0 && (
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Kategori Nonaktif
                  </p>
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-500">
                    {inactiveOfType.length}
                  </span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {inactiveOfType.map(renderCategory)}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3.5 py-3 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          <p>
            {canManage
              ? 'Perubahan kategori dicatat pada activity log. Kategori yang sudah dipakai pada transaksi hanya dapat dinonaktifkan agar laporan historis tetap konsisten.'
              : 'Anda dapat melihat kategori, tetapi hanya Pemilik atau Admin yang dapat membuat dan mengubahnya.'}
          </p>
        </div>
      </div>

      {formState.open && (
        <CategoryFormModal
          isOpen={formState.open}
          onClose={() => setFormState({ open: false, category: null })}
          category={formState.category}
          initialType={activeType}
          onSaved={handleSaved}
        />
      )}
    </AppLayout>
  );
}

export default CategoriesPage;
