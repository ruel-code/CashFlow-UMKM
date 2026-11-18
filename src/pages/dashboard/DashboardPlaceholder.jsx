import React from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useBusiness } from '../../contexts/BusinessContext';
import { Navbar } from '../../components/layout/Navbar';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Building2, User, ShieldCheck, CheckCircle2, ArrowRight } from 'lucide-react';

export function DashboardPlaceholder() {
  const { user, profile } = useAuth();
  const { activeBusiness, activeRole } = useBusiness();

  const roleLabels = {
    owner: 'Pemilik Usaha (Owner)',
    admin: 'Administrator',
    cashier: 'Kasir',
    staff: 'Staf Operasional',
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8">
        
        {/* Banner Sukses Status Task 02 */}
        <div className="bg-emerald-50 border border-emerald-200/80 rounded-2xl p-4 sm:p-5 mb-8 flex items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-emerald-950">
                Fitur Autentikasi & Setup Bisnis Berhasil Diimplementasikan!
              </h2>
              <p className="text-xs text-emerald-800/90 mt-0.5 leading-relaxed">
                Akun Anda telah terverifikasi, terhubung dengan profil Supabase Auth, dan terdaftar sebagai Pemilik di bisnis aktif.
              </p>
            </div>
          </div>
          <Badge variant="primary" size="sm" className="shrink-0 hidden md:inline-flex">
            Task 02 Selesai
          </Badge>
        </div>

        {/* Kartu Informasi Bisnis & Pengguna Aktif */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Info Bisnis Aktif */}
          <Card>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">Entitas Bisnis Aktif</h3>
              </div>
              <Badge variant="success" size="sm">
                Terisolasi via RLS
              </Badge>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Nama Bisnis</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">{activeBusiness?.name || '-'}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Kategori Industri</p>
                  <p className="text-xs font-medium text-slate-700 mt-0.5">{activeBusiness?.business_type || 'Retail'}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Mata Uang Acuan</p>
                  <p className="text-xs font-medium text-slate-700 mt-0.5">{activeBusiness?.currency || 'IDR'}</p>
                </div>
              </div>

              {activeBusiness?.phone && (
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Kontak Operasional</p>
                  <p className="text-xs text-slate-700 mt-0.5">{activeBusiness.phone}</p>
                </div>
              )}

              {activeBusiness?.address && (
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Alamat Usaha</p>
                  <p className="text-xs text-slate-700 mt-0.5">{activeBusiness.address}</p>
                </div>
              )}
            </div>
          </Card>

          {/* Info Sesi Pengguna */}
          <Card>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">Sesi Akun Pengguna</h3>
              </div>
              <Badge variant="navy" size="sm">
                {roleLabels[activeRole] || activeRole || 'Anggota'}
              </Badge>
            </div>

            <div className="space-y-3 pt-1">
              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Nama Lengkap</p>
                <p className="text-base font-bold text-slate-900 mt-0.5">
                  {profile?.full_name || user?.user_metadata?.full_name || 'Pengguna'}
                </p>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Email Terdaftar</p>
                <p className="text-xs font-medium text-slate-700 mt-0.5">{user?.email}</p>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Sesi terenkripsi & tersimpan secara aman di peramban pengguna.</span>
                </div>
              </div>
            </div>
          </Card>

        </div>

        {/* Petunjuk Tahap Selanjutnya */}
        <div className="mt-8 p-5 bg-white rounded-2xl border border-slate-200/80 shadow-card">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
            Status Pengembangan Saat Ini
          </h4>
          <p className="text-sm text-slate-700 leading-relaxed">
            Fondasi autentikasi, manajemen sesi JWT, proteksi rute, dan inisialisasi entitas bisnis telah berjalan stabil. Modul pencatatan transaksi kas masuk dan keluar kini tersedia melalui menu Transaksi. Modul kategori dan dashboard analitik akan dikerjakan pada tahap berikutnya.
          </p>
        </div>

      </main>
    </div>
  );
}
