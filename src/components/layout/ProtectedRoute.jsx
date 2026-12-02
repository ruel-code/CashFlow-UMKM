import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useBusiness } from '../../contexts/BusinessContext';
import { Loader2 } from 'lucide-react';

/**
 * Komponen Pelindung Rute (Auth Guard & Business Guard)
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {boolean} [props.requireAuth=true] - Wajib login
 * @param {boolean} [props.requireBusiness=true] - Wajib sudah memiliki bisnis
 * @param {boolean} [props.publicOnly=false] - Hanya untuk yang belum login (Login/Register)
 * @param {string[]} [props.requiredRoles=[]] - Peran yang diizinkan pada bisnis aktif
 */
export function ProtectedRoute({
  children,
  requireAuth = true,
  requireBusiness = true,
  publicOnly = false,
  requiredRoles = [],
}) {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { hasBusiness, activeRole, loading: businessLoading } = useBusiness();
  const location = useLocation();

  // 1. Tampilkan state loading yang elegan jika sesi atau daftar bisnis belum selesai diinisialisasi
  if (authLoading || (isAuthenticated && (requireBusiness || publicOnly) && businessLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center shadow-subtle animate-pulse">
            <span className="text-white font-bold text-xl tracking-tighter">CF</span>
          </div>
          <div className="flex items-center gap-2 text-slate-500 text-xs font-medium">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            <span>Memeriksa akses akun...</span>
          </div>
        </div>
      </div>
    );
  }

  // 2. Proteksi Halaman Publik (Login & Register)
  if (publicOnly) {
    if (isAuthenticated) {
      const searchParams = new URLSearchParams(location.search);
      const redirectParam = searchParams.get('redirect');
      const safeRedirect =
        redirectParam && redirectParam.startsWith('/') && !redirectParam.startsWith('//')
          ? redirectParam
          : null;
      if (safeRedirect) {
        return <Navigate to={safeRedirect} replace />;
      }
      // Pengguna sudah login, arahkan ke onboarding jika belum punya bisnis, atau ke dashboard
      if (hasBusiness) {
        return <Navigate to="/" replace />;
      }
      return <Navigate to="/onboarding" replace />;
    }
    return children;
  }

  // 3. Proteksi Halaman Privat (Wajib Login)
  if (requireAuth && !isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 4. Proteksi Kelengkapan Bisnis (Wajib Punya Bisnis untuk membuka halaman operasional)
  if (requireAuth && requireBusiness && !hasBusiness) {
    return <Navigate to="/onboarding" replace />;
  }

  // 5. Proteksi Peran (UX saja; batas keamanan tetap RLS/RPC di database)
  if (
    requiredRoles.length > 0 &&
    (!activeRole || !requiredRoles.includes(activeRole))
  ) {
    return <Navigate to="/" replace />;
  }

  return children;
}
