import { createContext, useContext } from 'react';
import type { AuthProviders, UserData, UserIdentity } from '@/api';

interface AuthContextValue {
  user: UserData | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authProviders: AuthProviders;
  identities: UserIdentity[];
  hasPasswordIdentity: boolean;
  login: (provider: string) => void;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
