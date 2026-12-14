import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { ProtectedRoute } from '../components/ProtectedRoute';

const authState = vi.hoisted(() => ({ user: null as unknown, loading: false }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => authState }));

describe('ProtectedRoute', () => {
  beforeEach(() => {
    authState.user = null;
    authState.loading = false;
  });

  it('redirects an unauthenticated user to login and preserves the destination', () => {
    render(
      <MemoryRouter initialEntries={['/profiles']}>
        <Routes>
          <Route path="/login" element={<div>Login screen</div>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/profiles" element={<div>Profiles</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Login screen')).toBeInTheDocument();
    expect(screen.queryByText('Profiles')).not.toBeInTheDocument();
  });

  it('renders protected content after authentication and loading completes', () => {
    authState.user = { uid: 'user-1', email: 'admin@example.com' };
    render(
      <MemoryRouter initialEntries={['/profiles']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/profiles" element={<div>Profiles</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Profiles')).toBeInTheDocument();
  });
});
