import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useBusiness } from '../../contexts/BusinessContext';
import { teamService } from '../../services/teamService';
import { formatDate } from '../../utils/formatDate';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';
import { CheckCircle, XCircle, Clock, Users, Building2, ArrowRight, Loader } from 'lucide-react';

// ─── State types ──────────────────────────────────────────────────────────────
const STATE = {
  LOADING: 'loading',      // Verifying token / checking auth
  NOT_LOGGED_IN: 'login',  // User is not authenticated
  PREVIEW: 'preview',      // Show invitation info, waiting for user to accept
  ACCEPTING: 'accepting',  // Calling accept API
  SUCCESS: 'success',      // Accepted successfully
  ERROR: 'error',          // Any error (expired, wrong email, already member, etc.)
};

const ROLE_LABELS = {
  owner: 'Pemilik',
  admin: 'Admin',
  cashier: 'Kasir',
  staff: 'Staf',
};

export function AcceptInvitePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const { refreshBusinesses } = useBusiness();

  const [state, setState] = useState(STATE.LOADING);
  const [invitation, setInvitation] = useState(null); // { email, role, businesses.name, expires_at }
  const [errorMsg, setErrorMsg] = useState('');

  // ─── Load invitation preview ───────────────────────────────────────────────
  useEffect(() => {
    if (authLoading) return; // Wait for auth to settle

    if (!token) {
      setErrorMsg('Tautan undangan tidak valid.');
      setState(STATE.ERROR);
      return;
    }

    if (!isAuthenticated) {
      setState(STATE.NOT_LOGGED_IN);
      return;
    }

    // Fetch the invitation info to show preview
    fetchInvitationPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, isAuthenticated, authLoading]);

  const fetchInvitationPreview = async () => {
    setState(STATE.LOADING);
    try {
      const data = await teamService.getInvitationPreview(token);

      if (data.status === 'revoked') {
        setErrorMsg('Undangan ini telah dibatalkan oleh admin bisnis.');
        setState(STATE.ERROR);
        return;
      }

      if (data.status === 'accepted') {
        setErrorMsg('Undangan ini sudah pernah diterima. Anda sudah menjadi anggota bisnis ini.');
        setState(STATE.ERROR);
        return;
      }

      if (data.status !== 'pending') {
        setErrorMsg('Undangan ini sudah kedaluwarsa. Minta admin untuk mengirimkan undangan baru.');
        setState(STATE.ERROR);
        return;
      }

      if (!data.email_matches) {
        setErrorMsg(
          `Undangan ini ditujukan untuk ${data.email}, bukan ${user?.email}. ` +
            'Silakan login menggunakan akun yang sesuai.'
        );
        setState(STATE.ERROR);
        return;
      }

      setInvitation({
        email: data.email,
        role: data.role,
        businessName: data.business_name || 'Bisnis',
        expiresAt: data.expires_at,
      });
      setState(STATE.PREVIEW);
    } catch (err) {
      setErrorMsg(err.message || 'Terjadi kesalahan saat memuat undangan.');
      setState(STATE.ERROR);
    }
  };

  // ─── Accept handler ────────────────────────────────────────────────────────
  const handleAccept = async () => {
    setState(STATE.ACCEPTING);
    try {
      const result = await teamService.acceptInvitation(token);
      await refreshBusinesses(result?.business_id);
      setState(STATE.SUCCESS);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal menerima undangan. Silakan coba lagi.');
      setState(STATE.ERROR);
    }
  };

  const handleGoToDashboard = () => {
    navigate('/', { replace: true });
  };

  // ─── Render ────────────────────────────────────────────────────────────────
  const roleLabel = ROLE_LABELS[invitation?.role] || invitation?.role;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4">
      {/* Brand Header */}
      <div className="mb-8 flex items-center gap-2.5">
        <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center shadow-sm">
          <span className="text-white font-bold text-lg tracking-tighter">CF</span>
        </div>
        <div>
          <span className="text-base font-bold text-slate-900 tracking-tight">CashFlow</span>
          <span className="text-[11px] ml-1.5 font-semibold text-emerald-600 uppercase tracking-widest bg-emerald-50 px-1.5 py-0.5 rounded">
            UMKM
          </span>
        </div>
      </div>

      <div className="w-full max-w-md">
        {/* ── LOADING ────────────────────────────────────────────────────── */}
        {state === STATE.LOADING && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center">
            <Loader className="w-10 h-10 text-emerald-500 animate-spin mx-auto mb-4" />
            <p className="text-sm text-slate-500">Memverifikasi undangan…</p>
          </div>
        )}

        {/* ── NOT LOGGED IN ───────────────────────────────────────────────── */}
        {state === STATE.NOT_LOGGED_IN && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center mx-auto">
              <Users className="w-7 h-7 text-amber-500" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Undangan Tim</h1>
              <p className="text-sm text-slate-500 mt-1.5">
                Anda diundang bergabung ke tim bisnis. Silakan login atau daftar terlebih dahulu untuk melanjutkan.
              </p>
            </div>
            <div className="space-y-2.5">
              <Link
                to={`/login?redirect=/invite/${token}`}
                className="block w-full"
              >
                <Button className="w-full">
                  Login untuk Menerima Undangan
                </Button>
              </Link>
              <Link
                to={`/register?redirect=/invite/${token}`}
                className="block w-full"
              >
                <Button variant="outline" className="w-full">
                  Daftar Akun Baru
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* ── PREVIEW ─────────────────────────────────────────────────────── */}
        {state === STATE.PREVIEW && invitation && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            {/* Top band */}
            <div className="bg-emerald-600 px-6 py-5 text-white">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center">
                  <Building2 className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="text-xs text-emerald-100">Undangan bergabung ke</p>
                  <p className="text-base font-bold">{invitation.businessName}</p>
                </div>
              </div>
            </div>

            <div className="px-6 py-5 space-y-5">
              {/* Details */}
              <div className="space-y-3">
                <div className="flex items-center justify-between py-2 border-b border-slate-100">
                  <span className="text-xs text-slate-500">Peran yang Diberikan</span>
                  <span className="text-xs font-semibold text-slate-900">{roleLabel}</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-slate-100">
                  <span className="text-xs text-slate-500">Email Terdaftar</span>
                  <span className="text-xs font-semibold text-slate-900">{invitation.email}</span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="text-xs text-slate-500">Berlaku Hingga</span>
                  <div className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span className="text-xs font-semibold text-slate-900">
                      {formatDate(invitation.expiresAt)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Role description */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-xs text-slate-600">
                  {invitation.role === 'admin' &&
                    'Sebagai Admin, Anda dapat mengelola transaksi, kategori, laporan, dan anggota sesuai izin.'}
                  {invitation.role === 'cashier' &&
                    'Sebagai Kasir, Anda dapat mencatat transaksi pemasukan dan pengeluaran harian.'}
                  {invitation.role === 'staff' &&
                    'Sebagai Staf, Anda memiliki akses baca terhadap data yang diizinkan.'}
                </p>
              </div>

              {/* CTA */}
              <div className="space-y-2.5 pt-1">
                <Button className="w-full" onClick={handleAccept}>
                  <CheckCircle className="w-4 h-4" />
                  Terima Undangan
                </Button>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="w-full text-xs text-slate-400 hover:text-slate-600 py-1 transition-colors"
                >
                  Tolak / Abaikan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── ACCEPTING ───────────────────────────────────────────────────── */}
        {state === STATE.ACCEPTING && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center">
            <Loader className="w-10 h-10 text-emerald-500 animate-spin mx-auto mb-4" />
            <p className="text-sm font-medium text-slate-700">Memproses undangan…</p>
            <p className="text-xs text-slate-400 mt-1">Mohon tunggu sebentar.</p>
          </div>
        )}

        {/* ── SUCCESS ─────────────────────────────────────────────────────── */}
        {state === STATE.SUCCESS && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto">
              <CheckCircle className="w-8 h-8 text-emerald-500" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Berhasil Bergabung!</h1>
              <p className="text-sm text-slate-500 mt-1.5">
                Anda sekarang menjadi anggota tim bisnis{' '}
                <span className="font-semibold text-slate-700">{invitation?.businessName}</span>{' '}
                sebagai <span className="font-semibold text-slate-700">{roleLabel}</span>.
              </p>
            </div>
            <Button className="w-full" onClick={handleGoToDashboard}>
              Buka Dashboard
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* ── ERROR ───────────────────────────────────────────────────────── */}
        {state === STATE.ERROR && (
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center mx-auto">
              <XCircle className="w-8 h-8 text-red-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Undangan Tidak Valid</h1>
              <p className="text-sm text-slate-500 mt-1.5">{errorMsg}</p>
            </div>
            <div className="space-y-2">
              <Button className="w-full" onClick={() => navigate('/')}>
                Ke Dashboard
              </Button>
              {state === STATE.ERROR && isAuthenticated && (
                <button
                  type="button"
                  onClick={fetchInvitationPreview}
                  className="w-full text-xs text-slate-400 hover:text-slate-600 py-1 transition-colors"
                >
                  Coba Lagi
                </button>
              )}
            </div>
          </div>
        )}

        {/* Footer note */}
        {(state === STATE.PREVIEW || state === STATE.NOT_LOGGED_IN) && (
          <p className="text-center text-xs text-slate-400 mt-5">
            Butuh bantuan? Hubungi admin bisnis Anda.
          </p>
        )}
      </div>
    </div>
  );
}

export default AcceptInvitePage;
