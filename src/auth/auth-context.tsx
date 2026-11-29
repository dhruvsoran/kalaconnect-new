'use client';

import React, { createContext, useContext, ReactNode, useState, useEffect } from 'react';

type AuthContextType = {
  currentUser: { id: string; email: string; name?: string; role?: string; emailVerified?: boolean } | null;
  loading: boolean;
};

const AuthContext = createContext<AuthContextType>({
  currentUser: null,
  loading: true,
});

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<null | { id: string; email: string; name?: string; role?: string; emailVerified?: boolean }>(null);
  const [loading, setLoading] = useState(true);

const loadCurrentUser = async () => {
    setLoading(true);
    try {

      // Fallback: previously read from user_info cookie, but it's now httpOnly
      // Token should be stored in localStorage from login/register responses
      // If not available, proceed to fetch /api/auth/me which will use the httpOnly auth_token cookie

      const res = await fetch('/api/auth/me', {
        credentials: 'include', // send httpOnly auth_token cookie
      });
      const json = await res.json();
      if (json.user) {
        // Keep the legacy localStorage flags in sync for cookie-based sessions
        // (Google login, email-verification link) so pages that check them
        // (cart, header, dashboard) don't bounce a logged-in user to /login
        try {
          if (json.token) localStorage.setItem('token', json.token);
          localStorage.setItem('isLoggedIn', 'true');
          localStorage.setItem('userId', json.user.id);
          localStorage.setItem('userRole', json.user.role || 'buyer');
          localStorage.setItem('userEmail', json.user.email || '');
          localStorage.setItem('userName', json.user.name || '');
        } catch { /* storage unavailable */ }
        setCurrentUser(json.user);
      } else {
        // No valid session (logged out, expired, or invalid token) — clear everything
        localStorage.removeItem('token');
        localStorage.removeItem('isLoggedIn');
        localStorage.removeItem('userRole');
        localStorage.removeItem('userId');
        localStorage.removeItem('userEmail');
        localStorage.removeItem('userName');
        setCurrentUser(null);
      }
    } catch {
      localStorage.removeItem('token');
      localStorage.removeItem('isLoggedIn');
      localStorage.removeItem('userRole');
      localStorage.removeItem('userId');
      localStorage.removeItem('userEmail');
      localStorage.removeItem('userName');
      setCurrentUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCurrentUser();

    const handleAuthChange = () => {
      loadCurrentUser();
    };

    window.addEventListener('auth-change', handleAuthChange);
    return () => window.removeEventListener('auth-change', handleAuthChange);
  }, []);

  return (
    <AuthContext.Provider value={{ currentUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuthContext = () => useContext(AuthContext);
