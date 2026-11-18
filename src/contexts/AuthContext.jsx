import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Fungsi memuat profil pengguna
  const loadProfile = useCallback(async (userId, userMetadata = {}) => {
    if (!userId || !isSupabaseConfigured) {
      setProfile(null);
      return null;
    }

    try {
      let userProfile = await authService.getProfile(userId);

      // Jika profil belum ada di database, buat baris profil dari metadata auth
      if (!userProfile && userMetadata?.full_name) {
        userProfile = await authService.ensureProfile(userId, userMetadata.full_name);
      }

      setProfile(userProfile);
      return userProfile;
    } catch (err) {
      console.warn('Gagal memuat profil pengguna:', err.message);
      // Fallback profil minimal dari metadata
      const fallback = {
        id: userId,
        full_name: userMetadata?.full_name || 'Pengguna',
      };
      setProfile(fallback);
      return fallback;
    }
  }, []);

  // Inisialisasi sesi saat aplikasi dimuat
  useEffect(() => {
    let isMounted = true;

    async function initializeAuth() {
      if (!isSupabaseConfigured) {
        if (isMounted) setLoading(false);
        return;
      }

      try {
        const currentSession = await authService.getSession();
        if (isMounted) {
          setSession(currentSession);
          setUser(currentSession?.user || null);
          if (currentSession?.user) {
            await loadProfile(currentSession.user.id, currentSession.user.user_metadata);
          }
        }
      } catch (error) {
        console.error('Error inisialisasi sesi:', error);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    initializeAuth();

    // Listener perubahan status autentikasi dari Supabase
    if (isSupabaseConfigured) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(
        async (event, newSession) => {
          if (!isMounted) return;

          setSession(newSession);
          setUser(newSession?.user || null);

          if (event === 'SIGNED_IN' && newSession?.user) {
            await loadProfile(newSession.user.id, newSession.user.user_metadata);
          } else if (event === 'SIGNED_OUT') {
            setProfile(null);
          } else if (event === 'USER_UPDATED' && newSession?.user) {
            await loadProfile(newSession.user.id, newSession.user.user_metadata);
          }
        }
      );

      return () => {
        isMounted = false;
        subscription.unsubscribe();
      };
    } else {
      setLoading(false);
    }
  }, [loadProfile]);

  // Handler Login
  const login = async ({ email, password }) => {
    const data = await authService.login({ email, password });
    setUser(data.user);
    setSession(data.session);
    if (data.user) {
      await loadProfile(data.user.id, data.user.user_metadata);
    }
    return data;
  };

  // Handler Register
  const register = async ({ email, password, fullName }) => {
    const data = await authService.register({ email, password, fullName });
    if (data.session) {
      setUser(data.user);
      setSession(data.session);
      await loadProfile(data.user.id, { full_name: fullName });
    }
    return data;
  };

  // Handler Logout
  const logout = async () => {
    await authService.logout();
    setUser(null);
    setSession(null);
    setProfile(null);
  };

  // Handler refresh profil
  const refreshProfile = async () => {
    if (user?.id) {
      return await loadProfile(user.id, user.user_metadata);
    }
    return null;
  };

  const value = {
    user,
    session,
    profile,
    loading,
    isConfigured: isSupabaseConfigured,
    isAuthenticated: Boolean(user && session),
    login,
    register,
    logout,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return context;
}
