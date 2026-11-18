import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { PasswordStrength } from '../../components/ui/PasswordStrength';
import { User, Mail, Lock, Eye, EyeOff, ArrowRight, CheckCircle2 } from 'lucide-react';

export function RegisterPage() {
  const { register, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const redirectParam = searchParams.get('redirect');
  const redirectTarget =
    redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
      ? redirectParam
      : null;
  const loginHref = redirectTarget
    ? `/login?redirect=${encodeURIComponent(redirectTarget)}`
    : '/login';

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Validasi form registrasi
  const validate = () => {
    const newErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!fullName.trim()) {
      newErrors.fullName = 'Nama lengkap wajib diisi';
    } else if (fullName.trim().length < 3) {
      newErrors.fullName = 'Nama lengkap minimal 3 karakter';
    }

    if (!email.trim()) {
      newErrors.email = 'Alamat email wajib diisi';
    } else if (!emailRegex.test(email.trim())) {
      newErrors.email = 'Format alamat email tidak valid';
    }

    if (!password) {
      newErrors.password = 'Kata sandi wajib diisi';
    } else if (password.length < 6) {
      newErrors.password = 'Kata sandi minimal 6 karakter';
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = 'Konfirmasi kata sandi wajib diisi';
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = 'Kata sandi tidak cocok';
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
      const data = await register({
        fullName,
        email,
        password,
      });

      // Cek apakah langsung memiliki sesi aktif atau membutuhkan verifikasi email
      if (data?.session) {
        // Undangan lebih prioritas daripada onboarding bisnis baru
        navigate(redirectTarget || '/onboarding', { replace: true });
      } else {
        // Registrasi sukses (email verifikasi terkirim atau siap masuk)
        setIsSuccess(true);
      }
    } catch (err) {
      setServerError(err.message || 'Pendaftaran gagal. Silakan coba kembali.');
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
          Buat Akun Pemilik Bisnis
        </h2>
        <p className="mt-1.5 text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
          Mulai pembukuan kas digital bebas repot untuk usaha UMKM Anda hari ini.
        </p>
      </div>

      {/* Form Container */}
      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 sm:px-8 rounded-2xl border border-slate-200/80 shadow-subtle">
          
          {!isConfigured && (
            <Alert
              type="warning"
              title="Konfigurasi Supabase Diperlukan"
              message="URL dan Anon Key Supabase belum diatur di file .env.local."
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

          {isSuccess ? (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Registrasi Berhasil!</h3>
                <p className="mt-1.5 text-xs text-slate-500 leading-relaxed max-w-xs mx-auto">
                  Akun Anda telah berhasil dibuat. Silakan masuk menggunakan email <strong className="text-slate-800">{email}</strong> dan kata sandi yang Anda tentukan.
                </p>
              </div>
              <div className="pt-2">
                <Button
                  onClick={() => navigate(loginHref)}
                  variant="primary"
                  size="md"
                  className="w-full justify-center"
                  icon={ArrowRight}
                  iconPosition="right"
                >
                  Masuk Sekarang
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Input Nama Lengkap */}
              <Input
                label="Nama Lengkap"
                type="text"
                autoComplete="name"
                placeholder="Contoh: Budi Santoso"
                leftIcon={User}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: null }));
                }}
                error={errors.fullName}
                disabled={isLoading}
              />

              {/* Input Email */}
              <Input
                label="Alamat Email"
                type="email"
                autoComplete="email"
                placeholder="budi@usahaanda.com"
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
              <div>
                <Input
                  label="Kata Sandi"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Minimal 6 karakter"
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
                <PasswordStrength password={password} />
              </div>

              {/* Input Konfirmasi Password */}
              <Input
                label="Konfirmasi Kata Sandi"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Ketik ulang kata sandi"
                leftIcon={Lock}
                rightIcon={showConfirmPassword ? EyeOff : Eye}
                onRightIconClick={() => setShowConfirmPassword(!showConfirmPassword)}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: null }));
                }}
                error={errors.confirmPassword}
                disabled={isLoading}
              />

              {/* Tombol Submit Daftar */}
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
                  Daftar Akun Baru
                </Button>
              </div>
            </form>
          )}

          {/* Pemisah & Tautan Masuk */}
          {!isSuccess && (
            <div className="mt-6 pt-6 border-t border-slate-100 text-center">
              <p className="text-xs text-slate-500">
                Sudah memiliki akun?{' '}
                <Link
                  to={loginHref}
                  className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
                >
                  Masuk di sini
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
