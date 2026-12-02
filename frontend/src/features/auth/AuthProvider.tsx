import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, setAccessToken } from '@/lib/api';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  platformRole: 'SUPER_ADMIN' | 'ORGANIZER' | 'USER';
  mfaEnabled: boolean;
}

interface LoginResult {
  mfaRequired?: boolean;
  pendingToken?: string;
  user?: AuthUser;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  register: (data: RegisterPayload) => Promise<void>;
  verifyMfa: (code: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

interface RegisterPayload {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phone?: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const res = await api.get<AuthUser>('/me');
      setUser(res.data);
    } catch {
      setUser(null);
    }
  }, []);

  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    (async () => {
      try {
        const res = await api.post('/auth/refresh');
        setAccessToken(res.data.accessToken);
        setUser(res.data.user);
      } catch {
        setAccessToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = useCallback<AuthContextValue['login']>(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    if (res.data.mfaRequired) {
      setAccessToken(res.data.pendingToken);
      return { mfaRequired: true, pendingToken: res.data.pendingToken };
    }
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
    return { user: res.data.user };
  }, []);

  const register = useCallback<AuthContextValue['register']>(async (data) => {
    const res = await api.post('/auth/register', data);
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
  }, []);

  const verifyMfa = useCallback<AuthContextValue['verifyMfa']>(async (code) => {
    const res = await api.post('/auth/mfa/verify', { token: code });
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
  }, []);

  const logout = useCallback<AuthContextValue['logout']>(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, verifyMfa, logout, refreshMe }),
    [user, loading, login, register, verifyMfa, logout, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}
