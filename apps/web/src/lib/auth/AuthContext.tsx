'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthResponse, UserDto } from '@gestion/shared';
import {
  authApi,
  clearStoredAuth,
  loadStoredUser,
  storeAuth,
} from '../api/client';
import { resetLocalDatabase } from '../offline/db';
import { syncEngine } from '../offline/sync';

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  shopName: string;
}

interface AuthContextValue {
  user: UserDto | null;
  ready: boolean;
  busy: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => void;
  /** Change de point de vente : nouveau jeton, base locale vidée, synchro complète. */
  switchShop: (shopId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<UserDto | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const applySession = useCallback(
    async (auth: AuthResponse) => {
      storeAuth(auth);
      setUser(auth.user);
      // Nouveau compte ou nouvelle connexion : on repart d'une base locale
      // propre, puis on télécharge l'état complet du serveur.
      await resetLocalDatabase();
      await syncEngine.sync({ full: true });
      router.replace('/dashboard');
    },
    [router],
  );

  useEffect(() => {
    syncEngine.init();
    // Seul le profil est relu : la session elle-même est dans le cookie httpOnly.
    const stored = loadStoredUser();
    if (stored) setUser(stored);
    setReady(true);

    const onUnauthorized = () => {
      clearStoredAuth();
      setUser(null);
      void resetLocalDatabase().catch(() => undefined);
      router.replace('/');
    };
    window.addEventListener('duka:unauthorized', onUnauthorized);
    return () => window.removeEventListener('duka:unauthorized', onUnauthorized);
  }, [router]);

  const login = useCallback(
    async (email: string, password: string) => {
      setBusy(true);
      try {
        await applySession(await authApi.login(email, password));
      } finally {
        setBusy(false);
      }
    },
    [applySession],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      setBusy(true);
      try {
        await applySession(await authApi.register(input));
      } finally {
        setBusy(false);
      }
    },
    [applySession],
  );

  const loginDemo = useCallback(async () => {
    setBusy(true);
    try {
      await applySession(await authApi.demo());
    } finally {
      setBusy(false);
    }
  }, [applySession]);

  const logout = useCallback(() => {
    // Efface le cookie de session côté serveur, puis les données locales.
    void authApi.logout().catch(() => undefined);
    clearStoredAuth();
    setUser(null);
    void resetLocalDatabase().catch(() => undefined);
    router.replace('/');
  }, [router]);

  const switchShop = useCallback(
    async (shopId: string) => {
      setBusy(true);
      try {
        const auth = await authApi.switchShop(shopId);
        storeAuth(auth);
        setUser(auth.user);
        await resetLocalDatabase();
        await syncEngine.sync({ full: true });
        router.replace('/dashboard');
      } finally {
        setBusy(false);
      }
    },
    [router],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, ready, busy, login, register, loginDemo, logout, switchShop }),
    [user, ready, busy, login, register, loginDemo, logout, switchShop],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth doit être utilisé dans <AuthProvider>.');
  return context;
}
