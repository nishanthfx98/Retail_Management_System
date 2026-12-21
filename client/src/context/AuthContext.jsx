import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '@/services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('cbms_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('cbms_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('cbms_token')));

  const logout = useCallback(() => {
    localStorage.removeItem('cbms_token');
    localStorage.removeItem('cbms_user');
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener('cbms:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('cbms:unauthorized', handleUnauthorized);
  }, [logout]);

  useEffect(() => {
    let active = true;
    if (!token) {
      setLoading(false);
      return undefined;
    }

    authService
      .getMe()
      .then((res) => {
        if (active && res?.user) {
          setUser(res.user);
          localStorage.setItem('cbms_user', JSON.stringify(res.user));
        }
      })
      .catch(() => {
        if (active) logout();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token, logout]);

  const saveSession = useCallback((nextToken, nextUser) => {
    localStorage.setItem('cbms_token', nextToken);
    localStorage.setItem('cbms_user', JSON.stringify(nextUser));
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const updateUser = useCallback((nextUser) => {
    localStorage.setItem('cbms_user', JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(token && user),
        saveSession,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
