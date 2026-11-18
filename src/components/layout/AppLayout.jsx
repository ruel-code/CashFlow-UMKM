import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BookOpen,
  ChevronRight,
  FolderTree,
  LayoutDashboard,
  MoreHorizontal,
  Plus,
  ReceiptText,
  Settings,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Navbar } from './Navbar';
import { OfflineBanner } from './OfflineBanner';
import { useBusiness } from '../../contexts/BusinessContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/transactions', label: 'Transaksi', icon: ArrowLeftRight },
  { to: '/debts', label: 'Utang & Piutang', icon: ReceiptText },
  { to: '/reports', label: 'Laporan', icon: BookOpen, roles: ['owner', 'admin'] },
  { to: '/categories', label: 'Kategori', icon: FolderTree },
  { to: '/accounts', label: 'Rekening Kas', icon: Wallet },
  { to: '/team', label: 'Tim & Akses', icon: Users },
  { to: '/settings', label: 'Pengaturan', icon: Settings },
];

function canAccess(item, role) {
  return !item.roles || item.roles.includes(role);
}

function SidebarLink({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
          isActive
            ? 'bg-emerald-50 text-emerald-700'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              isActive ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-400 group-hover:text-slate-600'
            }`}
          >
            <Icon className="h-4 w-4" />
          </span>
          <span>{item.label}</span>
          {isActive && <ChevronRight className="ml-auto h-3.5 w-3.5 text-emerald-500" />}
        </>
      )}
    </NavLink>
  );
}

export function AppLayout({ children }) {
  const { activeRole } = useBusiness();
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.style.overflow = moreOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [moreOpen]);

  const visibleItems = NAV_ITEMS.filter((item) => canAccess(item, activeRole));
  const mobilePrimary = visibleItems.filter((item) =>
    ['/', '/transactions', '/debts'].includes(item.to)
  );
  const moreItems = visibleItems.filter(
    (item) => !['/', '/transactions', '/debts'].includes(item.to)
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200/80 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-slate-100 px-5">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Ke dashboard">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 shadow-sm">
              <span className="text-base font-bold tracking-tighter text-white">CF</span>
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-slate-900">CashFlow</span>
              <span className="ml-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-600">
                UMKM
              </span>
            </div>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Navigasi utama">
          {visibleItems.map((item) => (
            <SidebarLink key={item.to} item={item} />
          ))}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
            Data keuangan terisolasi per bisnis melalui PostgreSQL RLS.
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <OfflineBanner />
        <Navbar />
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-10 lg:pt-8">
          {children}
        </main>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label="Navigasi mobile"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 py-1.5">
          {mobilePrimary.slice(0, 2).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold transition-colors ${
                    isActive ? 'text-emerald-700' : 'text-slate-500'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.label === 'Transaksi' ? 'Transaksi' : 'Dashboard'}</span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => navigate('/transactions?new=income')}
            className="mx-auto -mt-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/25 transition-transform active:scale-95"
            aria-label="Catat transaksi baru"
          >
            <Plus className="h-6 w-6" />
          </button>

          {mobilePrimary.slice(2).map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-center text-[10px] font-semibold transition-colors ${
                    isActive ? 'text-emerald-700' : 'text-slate-500'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>Utang</span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[10px] font-semibold text-slate-500"
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>Lainnya</span>
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu lainnya">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setMoreOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border border-slate-200 bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-slate-900">Menu Lainnya</p>
                <p className="text-xs text-slate-500">Kelola bisnis dan preferensi Anda.</p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {moreItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-3 text-sm font-semibold text-slate-700 hover:border-emerald-200 hover:bg-emerald-50/50"
                  >
                    <Icon className="h-4 w-4 text-emerald-600" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AppLayout;
