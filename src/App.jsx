import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { BusinessProvider } from './contexts/BusinessContext';
import { ProtectedRoute } from './components/layout/ProtectedRoute';

// Pages
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { BusinessSetupPage } from './pages/onboarding/BusinessSetupPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { TransactionsPage } from './pages/transactions/TransactionsPage';
import { DebtsPage } from './pages/debts/DebtsPage';
import { CategoriesPage } from './pages/categories/CategoriesPage';
import { AccountsPage } from './pages/accounts/AccountsPage';
import { ReportsPage } from './pages/reports/ReportsPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { TeamManagementPage } from './pages/team/TeamManagementPage';
import { AcceptInvitePage } from './pages/team/AcceptInvitePage';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <BusinessProvider>
          <Routes>
            {/* Rute Publik (Hanya untuk pengguna yang belum login) */}
            <Route
              path="/login"
              element={
                <ProtectedRoute publicOnly>
                  <LoginPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/register"
              element={
                <ProtectedRoute publicOnly>
                  <RegisterPage />
                </ProtectedRoute>
              }
            />

            {/* Rute Undangan Tim (publik; halaman ini menangani status auth) */}
            <Route path="/invite/:token" element={<AcceptInvitePage />} />

            {/* Rute Onboarding Setup Bisnis (Wajib Login, Belum Punya Bisnis) */}
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute requireAuth requireBusiness={false}>
                  <BusinessSetupPage />
                </ProtectedRoute>
              }
            />

            {/* Rute Privat Utama (Wajib Login & Wajib Memiliki Bisnis) */}
            <Route
              path="/"
              element={
                <ProtectedRoute requireAuth requireBusiness>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/transactions"
              element={
                <ProtectedRoute requireAuth requireBusiness>
                  <TransactionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/debts"
              element={
                <ProtectedRoute requireAuth requireBusiness>
                  <DebtsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/categories"
              element={
                <ProtectedRoute requireAuth requireBusiness>
                  <CategoriesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/accounts"
              element={
                <ProtectedRoute requireAuth requireBusiness>
                  <AccountsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute
                  requireAuth
                  requireBusiness
                  requiredRoles={['owner', 'admin']}
                >
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/team"
              element={
                <ProtectedRoute requireAuth requireBusiness>
                  <TeamManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute requireAuth requireBusiness>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />

            {/* Fallback Rute Tidak Dikenal */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BusinessProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
