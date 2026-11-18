import React, { useState } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { Mail, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';

export function LoginPage() {
  const { login, isConfigured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const redirectParam = searchParams.get('redirect');
  const redirectTarget =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null;
  const registerHref = redirectTarget
    ? `/register?redirect=${encodeURIComponent(redirectTarget)}`
    : '/register';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Validasi form sisi client
  const validate = () => {
    const newErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!email.trim()) {
      newErrors.email = 'Alamat email wajib diisi';
    } else if (!emailRegex.test(email.trim())) {
      newErrors.email = 'Format alamat email tidak valid';
    }

    if (!password) {
      newErrors.password = 'Kata sandi wajib diisi';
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
      await login({ email, password });
      const from = redirectTarget || location.state?.from?.pathname || '/';
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(err.message || 'Terjadi kesalahan saat masuk. Silakan coba kembali.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      {/* Brand Header */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center px-4">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-600 text-white font-bold text-xl shadow-subtle mb-4">
          CF
        </div>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
          Masuk ke CashFlow UMKM
        </h2>
        <p className="mt-1.5 text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
          Kelola arus kas, pantau likuiditas, dan catat utang piutang bisnis Anda dengan aman.
        </p>
      </div>

      {/* Form Container */}
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 sm:px-8 rounded-2xl border border-slate-200/80 shadow-subtle">
          
          {/* Peringatan jika Supabase belum di-setup di .env */}
          {!isConfigured && (
            <Alert
              type="warning"
              title="Konfigurasi Supabase Diperlukan"
              message="URL dan Anon Key Supabase belum diisi pada file .env.local. Silakan salin dari file .env.example."
              className="mb-6"
            />
          )}

          {serverError && (
            <Alert
              type="error"
              message={serverError}
              onClose={() => setServerError('')}
              className="mb-5"
            />
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Input Email */}
            <Input
              label="Alamat Email"
              type="email"
              autoComplete="email"
              placeholder="nama@bisnisanda.com"
              leftIcon={Mail}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
              }}
              error={errors.email}
              disabled={isLoading}
            />

            {/* Input Password */}
            <Input
              label="Kata Sandi"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              leftIcon={Lock}
              rightIcon={showPassword ? EyeOff : Eye}
              onRightIconClick={() => setShowPassword(!showPassword)}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: null }));
              }}
              error={errors.password}
              disabled={isLoading}
            />

            {/* Tombol Submit Masuk */}
            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isLoading}
                disabled={!isConfigured}
                className="w-full justify-center"
                icon={ArrowRight}
                iconPosition="right"
              >
                Masuk ke Akun
              </Button>
            </div>
          </form>

          {/* Pemisah & Tautan Registrasi */}
          <div className="mt-6 pt-6 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-500">
              Belum memiliki akun bisnis?{' '}
              <Link
                to={registerHref}
                className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
              >
                Daftar sekarang gratis
              </Link>
            </p>
          </div>
        </div>

        {/* Footer info keamanan */}
        <p className="mt-6 text-center text-[11px] text-slate-400">
          Data keuangan bisnis terenkripsi dan terisolasi dengan PostgreSQL Row Level Security.
        </p>
      </div>
    </div>
  );
}
