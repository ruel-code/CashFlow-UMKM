import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useBusiness } from '../../contexts/BusinessContext';
import {
  Building2,
  Check,
  ChevronDown,
  LogOut,
  Plus,
  Settings,
  User,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

export function Navbar() {
  const { user, profile, logout } = useAuth();
  const { businesses, activeBusiness, activeRole, switchBusiness } = useBusiness();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      setLoggingOut(true);
      await logout();
      navigate('/login');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setLoggingOut(false);
    }
  };

  const roleLabels = {
    owner: 'Pemilik',
    admin: 'Admin',
    cashier: 'Kasir',
    staff: 'Staf',
  };

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Pengguna';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" className="flex items-center gap-2 lg:hidden" aria-label="Ke dashboard">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 shadow-sm">
              <span className="text-base font-bold tracking-tighter text-white">CF</span>
            </div>
          </Link>

          {activeBusiness ? (
            <div className="relative min-w-0">
              <button
                type="button"
                onClick={() => setDropdownOpen((value) => !value)}
                className="flex max-w-[240px] items-center gap-2 rounded-xl border border-transparent px-2 py-1.5 text-left transition-colors hover:border-slate-200 hover:bg-slate-50 sm:max-w-[320px]"
                aria-haspopup="listbox"
                aria-expanded={dropdownOpen}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-500">
                  {activeBusiness.logo_url ? (
                    <img
                      src={activeBusiness.logo_url}
                      alt=""
                      className="h-full w-full object-cover"
                      onError={(event) => {
                        event.currentTarget.style.display = 'none';
                      }}
                    />
                  ) : (
                    <Building2 className="h-4 w-4" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold text-slate-900 sm:text-sm">
                    {activeBusiness.name}
                  </span>
                  <span className="block text-[10px] font-medium text-slate-400">
                    {roleLabels[activeRole] || activeRole || 'Anggota'} · {activeBusiness.currency || 'IDR'}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </button>

              {dropdownOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setDropdownOpen(false)} />
                  <div className="absolute left-0 z-50 mt-1.5 w-64 rounded-xl border border-slate-200/90 bg-white py-1.5 shadow-subtle">
                    <div className="border-b border-slate-100 px-3 py-1.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Pilih Bisnis
                      </p>
                    </div>

                    <div className="max-h-56 overflow-y-auto py-1">
                      {businesses.map((biz) => {
                        const isCurrent = biz.id === activeBusiness.id;
                        return (
                          <button
                            key={biz.id}
                            type="button"
                            onClick={() => {
                              switchBusiness(biz.id);
                              setDropdownOpen(false);
                            }}
                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                              isCurrent
                                ? 'bg-emerald-50 font-semibold text-emerald-900'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span className="flex min-w-0 flex-col pr-2">
                              <span className="truncate">{biz.name}</span>
                              <span className="text-[10px] font-normal capitalize text-slate-400">
                                {roleLabels[biz.role] || biz.role}
                              </span>
                            </span>
                            {isCurrent && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-1 border-t border-slate-100 p-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setDropdownOpen(false);
                          navigate('/onboarding');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Tambah Bisnis Baru
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <Link
            to="/settings"
            className="hidden items-center gap-2 rounded-xl px-2 py-1.5 text-right transition-colors hover:bg-slate-50 lg:flex"
          >
            <span className="flex flex-col">
              <span className="max-w-[150px] truncate text-xs font-semibold text-slate-800">
                {displayName}
              </span>
              <span className="max-w-[150px] truncate text-[10px] text-slate-400">{user?.email}</span>
            </span>
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-slate-500">
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt=""
                  className="h-full w-full object-cover"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <User className="h-4 w-4" />
              )}
            </span>
          </Link>

          <Link
            to="/settings"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-800 lg:hidden"
            aria-label="Buka pengaturan"
          >
            <Settings className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Keluar dari akun"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{loggingOut ? 'Keluar...' : 'Keluar'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
