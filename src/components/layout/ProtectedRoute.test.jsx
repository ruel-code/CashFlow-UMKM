import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';

const mocks = vi.hoisted(() => ({
  auth: { isAuthenticated: true, loading: false },
  business: { hasBusiness: true, activeRole: 'owner', loading: false },
}));

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('../../contexts/BusinessContext', () => ({
  useBusiness: () => mocks.business,
}));

function renderGuard() {
  return render(
    <MemoryRouter initialEntries={['/private']}>
      <Routes>
        <Route
          path="/private"
          element={
            <ProtectedRoute requireAuth requireBusiness requiredRoles={['owner', 'admin']}>
              <div>Halaman rahasia</div>
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Halaman login</div>} />
        <Route path="/" element={<div>Halaman utama</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    mocks.auth.isAuthenticated = true;
    mocks.auth.loading = false;
    mocks.business.hasBusiness = true;
    mocks.business.activeRole = 'owner';
    mocks.business.loading = false;
  });

  it('mengarahkan pengguna belum login ke halaman login', () => {
    mocks.auth.isAuthenticated = false;
    renderGuard();
    expect(screen.getByText('Halaman login')).toBeInTheDocument();
  });

  it('menolak peran yang tidak diizinkan', () => {
    mocks.business.activeRole = 'cashier';
    renderGuard();
    expect(screen.getByText('Halaman utama')).toBeInTheDocument();
  });

  it('mengizinkan peran owner', () => {
    renderGuard();
    expect(screen.getByText('Halaman rahasia')).toBeInTheDocument();
  });
});
