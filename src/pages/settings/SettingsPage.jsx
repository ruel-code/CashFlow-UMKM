import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { AppLayout } from '../../components/layout/AppLayout';
import { Alert } from '../../components/ui/Alert';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { PasswordStrength } from '../../components/ui/PasswordStrength';
import { useAuth } from '../../contexts/AuthContext';
import { useBusiness } from '../../contexts/BusinessContext';
import { authService } from '../../services/authService';
import { businessService } from '../../services/businessService';
import { CURRENCY_OPTIONS } from '../../utils/formatCurrency';

const BUSINESS_TYPES = [
  { value: 'Retail', label: 'Toko Kelontong / Ritel' },
  { value: 'F&B', label: 'Kuliner / Kafe / Warung' },
  { value: 'Jasa', label: 'Jasa & Servis (Bengkel/Salon/Laundry)' },
  { value: 'Manufaktur', label: 'Produksi / Konveksi / Kerajinan' },
  { value: 'Distributor', label: 'Grosir & Distributor' },
  { value: 'Lainnya', label: 'Jenis Usaha Lainnya' },
];

const TIMEZONE_OPTIONS = [
  { value: 'Asia/Jakarta', label: 'WIB — Asia/Jakarta' },
  { value: 'Asia/Makassar', label: 'WITA — Asia/Makassar' },
  { value: 'Asia/Jayapura', label: 'WIT — Asia/Jayapura' },
  { value: 'Asia/Singapore', label: 'SGT — Asia/Singapore' },
  { value: 'Asia/Kuala_Lumpur', label: 'MYT — Asia/Kuala_Lumpur' },
  { value: 'UTC', label: 'UTC — Coordinated Universal Time' },
];

const SELECT_CLASS =
  'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100';
const LABEL_CLASS = 'block text-xs font-semibold uppercase tracking-wider text-slate-700';

function getInitials(name = '') {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join('') || '?'
  );
}

function ImageAvatar({ src, name, className = 'h-20 w-20 text-2xl' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`Foto ${name || 'pengguna'}`}
        onError={() => setFailed(true)}
        className={`${className} shrink-0 rounded-2xl border border-white/20 object-cover shadow-sm`}
      />
    );
  }

  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center rounded-2xl bg-white/15 font-bold text-white ring-1 ring-white/20`}
    >
      {getInitials(name)}
    </div>
  );
}

function BusinessLogo({ src, name, className = 'h-16 w-16 text-lg' }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`Logo ${name || 'bisnis'}`}
        onError={() => setFailed(true)}
        className={`${className} shrink-0 rounded-2xl border border-slate-200 object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center rounded-2xl bg-emerald-50 font-bold text-emerald-700 ring-1 ring-emerald-100`}
    >
      {getInitials(name)}
    </div>
  );
}

export function SettingsPage() {
  const { user, profile, refreshProfile } = useAuth();
  const { activeBusiness, activeRole, isOwner, refreshBusinesses } = useBusiness();

  const [activeTab, setActiveTab] = useState('profile');
  const [notice, setNotice] = useState('');
  const [profileError, setProfileError] = useState('');
  const [businessError, setBusinessError] = useState('');
  const [securityError, setSecurityError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [businessSaving, setBusinessSaving] = useState(false);
  const [securitySaving, setSecuritySaving] = useState(false);

  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarInputKey, setAvatarInputKey] = useState(0);

  const [businessForm, setBusinessForm] = useState({
    name: '',
    businessType: 'Retail',
    address: '',
    phone: '',
    currency: 'IDR',
    timezone: 'Asia/Jakarta',
  });
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [logoInputKey, setLogoInputKey] = useState(0);
  const [logoRemoved, setLogoRemoved] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    password: '',
    confirm: '',
  });
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    setProfileForm({
      fullName: profile?.full_name || user?.user_metadata?.full_name || '',
      phone: profile?.phone_number || '',
    });
    setAvatarPreview(profile?.avatar_url || '');
  }, [profile?.full_name, profile?.phone_number, profile?.avatar_url, user]);

  useEffect(() => {
    setBusinessForm({
      name: activeBusiness?.name || '',
      businessType: activeBusiness?.business_type || 'Retail',
      address: activeBusiness?.address || '',
      phone: activeBusiness?.phone || '',
      currency: activeBusiness?.currency || 'IDR',
      timezone: activeBusiness?.timezone || 'Asia/Jakarta',
    });
    setLogoPreview(activeBusiness?.logo_url || '');
    setLogoRemoved(false);
  }, [
    activeBusiness?.id,
    activeBusiness?.name,
    activeBusiness?.business_type,
    activeBusiness?.address,
    activeBusiness?.phone,
    activeBusiness?.currency,
    activeBusiness?.timezone,
    activeBusiness?.logo_url,
  ]);

  useEffect(() => {
    if (!isOwner && activeTab === 'business') {
      setActiveTab('profile');
    }
  }, [isOwner, activeTab]);

  useEffect(() => {
    if (!avatarPreview.startsWith('blob:')) return undefined;
    return () => URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  useEffect(() => {
    if (!logoPreview.startsWith('blob:')) return undefined;
    return () => URL.revokeObjectURL(logoPreview);
  }, [logoPreview]);

  const tabs = useMemo(() => {
    const items = [
      { id: 'profile', label: 'Profil Saya', icon: UserRound },
      ...(isOwner ? [{ id: 'business', label: 'Profil Bisnis', icon: Building2 }] : []),
      { id: 'security', label: 'Keamanan', icon: ShieldCheck },
    ];
    return items;
  }, [isOwner]);

  const businessTypeOptions = useMemo(() => {
    if (
      activeBusiness?.business_type &&
      !BUSINESS_TYPES.some((item) => item.value === activeBusiness.business_type)
    ) {
      return [
        ...BUSINESS_TYPES,
        { value: activeBusiness.business_type, label: activeBusiness.business_type },
      ];
    }
    return BUSINESS_TYPES;
  }, [activeBusiness?.business_type]);

  const timezoneOptions = useMemo(() => {
    if (
      activeBusiness?.timezone &&
      !TIMEZONE_OPTIONS.some((item) => item.value === activeBusiness.timezone)
    ) {
      return [
        ...TIMEZONE_OPTIONS,
        { value: activeBusiness.timezone, label: activeBusiness.timezone },
      ];
    }
    return TIMEZONE_OPTIONS;
  }, [activeBusiness?.timezone]);

  const handleAvatarChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfileError('Format foto harus JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setProfileError('Ukuran foto maksimal 2 MB.');
      return;
    }

    setProfileError('');
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    setProfileError('');
    setNotice('');

    const cleanName = profileForm.fullName.trim();
    const cleanPhone = profileForm.phone.trim();

    if (cleanName.length < 2) {
      setProfileError('Nama lengkap minimal 2 karakter.');
      return;
    }

    if (cleanPhone && !/^[0-9+() -]{6,30}$/.test(cleanPhone)) {
      setProfileError('Nomor telepon tidak valid. Gunakan 6–30 digit/karakter yang diizinkan.');
      return;
    }

    setProfileSaving(true);
    let uploadedAvatarUrl = null;

    try {
      let avatarUrl = profile?.avatar_url || null;

      if (avatarFile) {
        const uploaded = await authService.uploadAvatar(user.id, avatarFile);
        avatarUrl = uploaded.url;
        uploadedAvatarUrl = uploaded.url;
      }

      await authService.updateProfile(user.id, {
        full_name: cleanName,
        phone_number: cleanPhone || null,
        avatar_url: avatarUrl,
      });

      if (avatarFile && profile?.avatar_url && profile.avatar_url !== avatarUrl) {
        await authService.deleteAvatar(profile.avatar_url);
      }

      await refreshProfile();
      setAvatarFile(null);
      setAvatarPreview(avatarUrl || '');
      setAvatarInputKey((value) => value + 1);
      setNotice('Profil berhasil diperbarui.');
    } catch (error) {
      if (uploadedAvatarUrl) {
        await authService.deleteAvatar(uploadedAvatarUrl);
      }
      setProfileError(error.message);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleLogoChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setBusinessError('Format logo harus JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setBusinessError('Ukuran logo maksimal 2 MB.');
      return;
    }

    setBusinessError('');
    setLogoFile(file);
    setLogoRemoved(false);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleRemoveLogo = () => {
    setLogoFile(null);
    setLogoRemoved(true);
    setLogoPreview('');
    setLogoInputKey((value) => value + 1);
  };

  const handleBusinessSave = async (event) => {
    event.preventDefault();
    setBusinessError('');
    setNotice('');

    const cleanName = businessForm.name.trim();
    const cleanType = businessForm.businessType.trim();
    const cleanAddress = businessForm.address.trim();
    const cleanPhone = businessForm.phone.trim();

    if (cleanName.length < 2) {
      setBusinessError('Nama bisnis minimal 2 karakter.');
      return;
    }

    if (cleanType.length < 2) {
      setBusinessError('Jenis usaha wajib dipilih.');
      return;
    }

    if (cleanAddress.length > 500) {
      setBusinessError('Alamat bisnis maksimal 500 karakter.');
      return;
    }

    if (cleanPhone && !/^[0-9+() -]{6,30}$/.test(cleanPhone)) {
      setBusinessError('Nomor telepon bisnis tidak valid.');
      return;
    }

    setBusinessSaving(true);
    let uploadedLogoUrl = null;

    try {
      let logoUrl = logoRemoved ? null : activeBusiness?.logo_url || null;

      if (logoFile) {
        const uploaded = await businessService.uploadBusinessLogo(
          activeBusiness.id,
          logoFile
        );
        uploadedLogoUrl = uploaded.url;
        logoUrl = uploaded.url;
      }

      await businessService.updateBusinessSettings({
        businessId: activeBusiness.id,
        name: cleanName,
        businessType: cleanType,
        address: cleanAddress,
        phone: cleanPhone,
        currency: businessForm.currency,
        timezone: businessForm.timezone,
        logoUrl,
      });

      if (
        activeBusiness?.logo_url &&
        activeBusiness.logo_url !== logoUrl
      ) {
        await businessService.deleteBusinessLogo(
          activeBusiness.id,
          activeBusiness.logo_url
        );
      }

      await refreshBusinesses(activeBusiness.id);
      setLogoFile(null);
      setLogoRemoved(false);
      setLogoPreview(logoUrl || '');
      setLogoInputKey((value) => value + 1);
      setNotice('Pengaturan bisnis berhasil disimpan.');
    } catch (error) {
      if (uploadedLogoUrl) {
        await businessService.deleteBusinessLogo(activeBusiness.id, uploadedLogoUrl);
      }
      setBusinessError(error.message);
    } finally {
      setBusinessSaving(false);
    }
  };

  const handlePasswordSave = async (event) => {
    event.preventDefault();
    setSecurityError('');
    setNotice('');

    if (passwordForm.password.length < 8) {
      setSecurityError('Kata sandi baru minimal 8 karakter.');
      return;
    }

    if (passwordForm.password !== passwordForm.confirm) {
      setSecurityError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setSecuritySaving(true);

    try {
      await authService.changePassword(passwordForm.password);
      setPasswordForm({ password: '', confirm: '' });
      setNotice('Kata sandi berhasil diubah.');
    } catch (error) {
      setSecurityError(error.message);
    } finally {
      setSecuritySaving(false);
    }
  };

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Pengguna';

  return (
    <AppLayout>
      <div className="space-y-5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-600">
            Akun &amp; Preferensi
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">
            Pengaturan
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
            Kelola identitas Anda, profil usaha, mata uang, zona waktu, dan keamanan akun.
          </p>
        </div>

        {notice && (
          <Alert type="success" message={notice} onClose={() => setNotice('')} />
        )}

        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
          <div className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-sm lg:h-fit lg:flex-col">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors lg:w-full ${
                    isActive
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {tab.label}
                </button>
              );
            })}

            <div className="mt-2 hidden border-t border-slate-100 px-2.5 pt-3 lg:block">
              <p className="text-[10px] leading-relaxed text-slate-400">
                Peran aktif:{' '}
                <span className="font-semibold capitalize text-slate-600">
                  {activeRole || 'anggota'}
                </span>
              </p>
            </div>
          </div>

          <div className="min-w-0 space-y-4">
            {activeTab === 'profile' && (
              <>
                <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                  <div className="relative overflow-hidden bg-slate-900 px-4 py-5 sm:px-6">
                    <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-emerald-500/20 blur-3xl" />
                    <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
                      <ImageAvatar src={avatarPreview} name={displayName} />
                      <div className="min-w-0">
                        <p className="truncate text-lg font-bold tracking-tight text-white">
                          {displayName}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-400">
                          {user?.email}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <Badge variant="primary" size="xs">
                            {activeRole === 'owner'
                              ? 'Pemilik'
                              : activeRole === 'admin'
                                ? 'Admin'
                                : activeRole === 'cashier'
                                  ? 'Kasir'
                                  : 'Staf'}
                          </Badge>
                          {activeBusiness?.name && (
                            <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                              {activeBusiness.name}
                            </span>
                          )}
                        </div>
                      </div>

                      <label className="mt-0.5 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/15 sm:ml-auto">
                        <Camera className="h-4 w-4" />
                        Ganti Foto
                        <input
                          key={avatarInputKey}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleAvatarChange}
                          className="sr-only"
                          disabled={profileSaving}
                        />
                      </label>
                    </div>
                  </div>

                  <form onSubmit={handleProfileSave} className="space-y-4 p-4 sm:p-5">
                    {profileError && (
                      <Alert
                        type="error"
                        message={profileError}
                        onClose={() => setProfileError('')}
                      />
                    )}

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input
                        label="Nama Lengkap"
                        value={profileForm.fullName}
                        onChange={(event) =>
                          setProfileForm((current) => ({
                            ...current,
                            fullName: event.target.value,
                          }))
                        }
                        leftIcon={UserRound}
                        disabled={profileSaving}
                        helperText="Nama ini tampil pada aktivitas dan laporan."
                      />
                      <Input
                        label="Nomor WhatsApp"
                        type="tel"
                        value={profileForm.phone}
                        onChange={(event) =>
                          setProfileForm((current) => ({
                            ...current,
                            phone: event.target.value,
                          }))
                        }
                        leftIcon={Phone}
                        placeholder="08xxxxxxxxxx"
                        disabled={profileSaving}
                      />
                    </div>

                    <Input
                      label="Alamat Email"
                      type="email"
                      value={user?.email || ''}
                      leftIcon={Mail}
                      disabled
                      helperText="Email login tidak dapat diubah dari halaman ini."
                    />

                    <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-[10px] text-slate-400">
                        Foto maksimal 2 MB · JPG, PNG, atau WEBP.
                      </p>
                      <Button type="submit" icon={Save} isLoading={profileSaving}>
                        Simpan Profil
                      </Button>
                    </div>
                  </form>
                </div>

                <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-900">Data Anda terisolasi</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                        Profil hanya dapat diubah oleh pemilik akun. Akses data bisnis dibatasi
                        oleh keanggotaan dan RLS PostgreSQL.
                      </p>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'business' && isOwner && (
              <form
                onSubmit={handleBusinessSave}
                className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5"
              >
                {businessError && (
                  <Alert
                    type="error"
                    message={businessError}
                    onClose={() => setBusinessError('')}
                  />
                )}

                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <BusinessLogo
                    src={logoPreview}
                    name={businessForm.name || activeBusiness?.name}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">Logo Bisnis</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                      Tampil pada identitas usaha dan laporan yang diunduh.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition hover:border-emerald-200 hover:text-emerald-700">
                        <ImagePlus className="h-3.5 w-3.5" />
                        Pilih Logo
                        <input
                          key={logoInputKey}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleLogoChange}
                          className="sr-only"
                          disabled={businessSaving}
                        />
                      </label>
                      {(logoPreview || activeBusiness?.logo_url) && (
                        <button
                          type="button"
                          onClick={handleRemoveLogo}
                          disabled={businessSaving}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus Logo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Nama Bisnis"
                    value={businessForm.name}
                    onChange={(event) =>
                      setBusinessForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                    leftIcon={Building2}
                    disabled={businessSaving}
                  />
                  <div>
                    <label className={LABEL_CLASS} htmlFor="settings-business-type">
                      Jenis Usaha
                    </label>
                    <select
                      id="settings-business-type"
                      value={businessForm.businessType}
                      onChange={(event) =>
                        setBusinessForm((current) => ({
                          ...current,
                          businessType: event.target.value,
                        }))
                      }
                      className={SELECT_CLASS}
                      disabled={businessSaving}
                    >
                      {businessTypeOptions.map((type) => (
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS} htmlFor="settings-currency">
                      Mata Uang Dasar
                    </label>
                    <select
                      id="settings-currency"
                      value={businessForm.currency}
                      onChange={(event) =>
                        setBusinessForm((current) => ({
                          ...current,
                          currency: event.target.value,
                        }))
                      }
                      className={SELECT_CLASS}
                      disabled={businessSaving}
                    >
                      {CURRENCY_OPTIONS.map((currency) => (
                        <option key={currency.value} value={currency.value}>
                          {currency.value} — {currency.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-[10px] text-slate-400">
                      Simbol nominal di seluruh aplikasi mengikuti pilihan ini.
                    </p>
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="settings-timezone">
                      Zona Waktu
                    </label>
                    <select
                      id="settings-timezone"
                      value={businessForm.timezone}
                      onChange={(event) =>
                        setBusinessForm((current) => ({
                          ...current,
                          timezone: event.target.value,
                        }))
                      }
                      className={SELECT_CLASS}
                      disabled={businessSaving}
                    >
                      {timezoneOptions.map((timezone) => (
                        <option key={timezone.value} value={timezone.value}>
                          {timezone.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-[10px] text-slate-400">
                      Digunakan untuk batas hari pada dashboard dan laporan.
                    </p>
                  </div>
                </div>

                <Input
                  label="Nomor Telepon Bisnis"
                  type="tel"
                  value={businessForm.phone}
                  onChange={(event) =>
                    setBusinessForm((current) => ({
                      ...current,
                      phone: event.target.value,
                    }))
                  }
                  leftIcon={Phone}
                  placeholder="08xxxxxxxxxx"
                  disabled={businessSaving}
                />

                <div>
                  <label className={LABEL_CLASS} htmlFor="settings-address">
                    Alamat Bisnis
                  </label>
                  <div className="relative mt-1">
                    <MapPin className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <textarea
                      id="settings-address"
                      rows={3}
                      value={businessForm.address}
                      onChange={(event) =>
                        setBusinessForm((current) => ({
                          ...current,
                          address: event.target.value,
                        }))
                      }
                      maxLength={500}
                      placeholder="Alamat lengkap usaha"
                      disabled={businessSaving}
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                  <p className="mt-1 text-right text-[10px] text-slate-400">
                    {businessForm.address.length}/500
                  </p>
                </div>

                <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <Lock className="h-3 w-3" />
                    Perubahan pengaturan bisnis hanya dapat dilakukan Pemilik.
                  </p>
                  <Button type="submit" icon={Save} isLoading={businessSaving}>
                    Simpan Pengaturan
                  </Button>
                </div>
              </form>
            )}

            {activeTab === 'security' && (
              <form
                onSubmit={handlePasswordSave}
                className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-900">Ubah Kata Sandi</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                      Gunakan kata sandi yang kuat dan belum pernah dipakai di layanan lain.
                    </p>
                  </div>
                </div>

                {securityError && (
                  <Alert
                    type="error"
                    message={securityError}
                    onClose={() => setSecurityError('')}
                  />
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Kata Sandi Baru"
                    type={showPassword ? 'text' : 'password'}
                    value={passwordForm.password}
                    onChange={(event) =>
                      setPasswordForm((current) => ({
                        ...current,
                        password: event.target.value,
                      }))
                    }
                    leftIcon={Lock}
                    rightIcon={showPassword ? EyeOff : Eye}
                    onRightIconClick={() => setShowPassword((value) => !value)}
                    autoComplete="new-password"
                    disabled={securitySaving}
                  />
                  <Input
                    label="Konfirmasi Kata Sandi"
                    type={showPassword ? 'text' : 'password'}
                    value={passwordForm.confirm}
                    onChange={(event) =>
                      setPasswordForm((current) => ({
                        ...current,
                        confirm: event.target.value,
                      }))
                    }
                    leftIcon={Check}
                    autoComplete="new-password"
                    disabled={securitySaving}
                    error={
                      passwordForm.confirm &&
                      passwordForm.password !== passwordForm.confirm
                        ? 'Konfirmasi kata sandi belum cocok.'
                        : ''
                    }
                  />
                </div>

                <PasswordStrength password={passwordForm.password} />

                <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[10px] text-slate-400">
                    Sesi saat ini tetap aktif setelah kata sandi diubah.
                  </p>
                  <Button type="submit" icon={KeyRound} isLoading={securitySaving}>
                    Perbarui Kata Sandi
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

export default SettingsPage;
