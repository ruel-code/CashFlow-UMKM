import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useBusiness } from '../../contexts/BusinessContext';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Building2, Phone, MapPin, Briefcase, ArrowRight, ShieldCheck, Check } from 'lucide-react';

export function BusinessSetupPage() {
  const { profile, user } = useAuth();
  const { createBusiness } = useBusiness();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('Retail');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');

  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const businessTypes = [
    { id: 'Retail', label: 'Toko Kelontong / Ritel' },
    { id: 'F&B', label: 'Kuliner / Kafe / Warung' },
    { id: 'Jasa', label: 'Jasa & Servis (Bengkel/Salon/Laundry)' },
    { id: 'Manufaktur', label: 'Produksi / Konveksi / Kerajinan' },
    { id: 'Distributor', label: 'Grosir & Distributor' },
    { id: 'Lainnya', label: 'Jenis Usaha Lainnya' },
  ];

  const validate = () => {
    const newErrors = {};
    if (!name.trim()) {
      newErrors.name = 'Nama bisnis wajib diisi';
    } else if (name.trim().length < 3) {
      newErrors.name = 'Nama bisnis minimal 3 karakter';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    if (!validate()) return;

    setIsLoading(true);
    try {
      await createBusiness({
        name,
        businessType,
        phone,
        address,
      });

      // Berhasil dibuat dan diset sebagai active business, arahkan ke dashboard
      navigate('/', { replace: true });
    } catch (err) {
      console.error('Setup business error:', err);
      setServerError(err.message || 'Gagal menyimpan data bisnis. Silakan coba kembali.');
    } finally {
      setIsLoading(false);
    }
  };

  const ownerName = profile?.full_name || user?.user_metadata?.full_name || 'Pemilik Usaha';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 sm:px-6 lg:px-8">
      {/* Brand & Onboarding Progress */}
      <div className="sm:mx-auto sm:w-full sm:max-w-lg text-center px-4">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-600 text-white font-bold text-xl shadow-subtle mb-4">
          CF
        </div>
        
        {/* Onboarding Steps */}
        <div className="flex items-center justify-center gap-2 mb-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
            <Check className="w-3.5 h-3.5 text-emerald-600" />
            <span>1. Akun Terdaftar</span>
          </div>
          <div className="w-4 h-px bg-slate-300" />
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 bg-white px-3 py-1 rounded-full border border-slate-300 shadow-sm">
            <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center font-bold">2</span>
            <span>Profil Bisnis</span>
          </div>
        </div>

        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
          Langkah Terakhir: Daftarkan Bisnis Anda
        </h2>
        <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
          Halo, <strong className="text-slate-800">{ownerName}</strong>! Masukkan rincian usaha Anda untuk menyiapkan pembukuan kas yang terisolasi aman.
        </p>
      </div>

      {/* Form Container */}
      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-lg px-4">
        <div className="bg-white py-8 px-6 sm:px-8 rounded-2xl border border-slate-200/80 shadow-subtle">
          
          {serverError && (
            <Alert
              type="error"
              message={serverError}
              onClose={() => setServerError('')}
              className="mb-5"
            />
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Input Nama Bisnis */}
            <Input
              label="Nama Bisnis / Toko"
              type="text"
              placeholder="Contoh: Toko Berkah Sejahtera"
              leftIcon={Building2}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: null }));
              }}
              error={errors.name}
              disabled={isLoading}
              helperText="Nama ini akan tampil di seluruh laporan keuangan dan invoice."
            />

            {/* Pilihan Jenis Bisnis */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Kategori Usaha
              </label>
              <div className="relative rounded-xl">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Briefcase className="w-4 h-4" />
                </div>
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  disabled={isLoading}
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-colors"
                >
                  {businessTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Input Nomor Telepon Bisnis */}
            <Input
              label="Nomor Telepon / WhatsApp Operasional (Opsional)"
              type="tel"
              placeholder="08123456789"
              leftIcon={Phone}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={isLoading}
            />

            {/* Input Alamat Bisnis */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Alamat Usaha (Opsional)
              </label>
              <div className="relative rounded-xl">
                <div className="absolute top-3 left-3.5 pointer-events-none text-slate-400">
                  <MapPin className="w-4 h-4" />
                </div>
                <textarea
                  rows={2}
                  placeholder="Jl. Raya Pasar No. 12, Paiton, Probolinggo"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  disabled={isLoading}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-colors placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Informasi Keamanan & Role */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60 flex items-start gap-2.5 text-xs text-slate-600">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Anda akan otomatis didaftarkan sebagai <strong>Pemilik (Owner)</strong> dengan wewenang penuh atas pembukuan dan anggota tim bisnis ini.
              </span>
            </div>

            {/* Tombol Simpan & Selesai */}
            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isLoading}
                className="w-full justify-center"
                icon={ArrowRight}
                iconPosition="right"
              >
                Mulai Kelola Arus Kas
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
