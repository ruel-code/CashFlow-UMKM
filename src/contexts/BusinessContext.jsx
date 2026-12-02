import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { businessService } from '../services/businessService';
import { setActiveCurrency } from '../utils/formatCurrency';

const BusinessContext = createContext(null);

const STORAGE_KEY = 'cashflow_active_business_id';

export function BusinessProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [businesses, setBusinesses] = useState([]);
  const [activeBusiness, setActiveBusiness] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadedUserId, setLoadedUserId] = useState(null);

  // Fungsi memuat seluruh bisnis pengguna
  const loadBusinesses = useCallback(async (preferredBusinessId = null) => {
    if (!user?.id) {
      setBusinesses([]);
      setActiveBusiness(null);
      setLoadedUserId(null);
      setLoading(false);
      return [];
    }

    setLoading(true);
    try {
      const list = await businessService.getUserBusinesses(user.id);
      setBusinesses(list);

      if (list && list.length > 0) {
        // Cek preferensi ID dari parameter atau LocalStorage
        const savedId = preferredBusinessId || localStorage.getItem(STORAGE_KEY);
        const matched = list.find((b) => b.id === savedId);

        const selected = matched || list[0];
        setActiveBusiness(selected);
        localStorage.setItem(STORAGE_KEY, selected.id);
      } else {
        setActiveBusiness(null);
        localStorage.removeItem(STORAGE_KEY);
      }
      setLoadedUserId(user.id);
      return list;
    } catch (error) {
      console.error('Error memuat daftar bisnis:', error);
      setBusinesses([]);
      setActiveBusiness(null);
      setLoadedUserId(user.id);
      return [];
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  // Muat bisnis saat status autentikasi berubah
  useEffect(() => {
    if (isAuthenticated && user?.id) {
      loadBusinesses();
    } else {
      setBusinesses([]);
      setActiveBusiness(null);
      setLoadedUserId(null);
      setLoading(false);
    }
  }, [isAuthenticated, user?.id, loadBusinesses]);

  // Selaraskan format nominal dengan mata uang bisnis aktif
  useEffect(() => {
    setActiveCurrency(activeBusiness?.currency || 'IDR');
  }, [activeBusiness?.currency]);

  // Mengganti bisnis aktif
  const switchBusiness = (businessId) => {
    const target = businesses.find((b) => b.id === businessId);
    if (target) {
      setActiveBusiness(target);
      localStorage.setItem(STORAGE_KEY, target.id);
    }
  };

  // Membuat bisnis baru
  const createBusiness = async ({ name, businessType, address, phone }) => {
    if (!user?.id) throw new Error('Pengguna belum terautentikasi.');

    const newBusiness = await businessService.createBusiness({
      name,
      businessType,
      address,
      phone,
      userId: user.id,
    });

    // Muat ulang daftar bisnis dan jadikan bisnis baru sebagai aktif
    await loadBusinesses(newBusiness.id);
    return newBusiness;
  };

  const isSyncingBusinesses = Boolean(isAuthenticated && user?.id) && loadedUserId !== user.id;

  const value = {
    businesses,
    activeBusiness,
    activeRole: activeBusiness?.role || null,
    isOwner: activeBusiness?.role === 'owner',
    isAdmin: activeBusiness?.role === 'admin' || activeBusiness?.role === 'owner',
    isCashier: activeBusiness?.role === 'cashier',
    isStaff: activeBusiness?.role === 'staff',
    hasBusiness: businesses.length > 0,
    loading: loading || isSyncingBusinesses,
    switchBusiness,
    createBusiness,
    refreshBusinesses: loadBusinesses,
  };

  return <BusinessContext.Provider value={value}>{children}</BusinessContext.Provider>;
}

export function useBusiness() {
  const context = useContext(BusinessContext);
  if (!context) {
    throw new Error('useBusiness harus digunakan di dalam BusinessProvider');
  }
  return context;
}
