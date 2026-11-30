import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  getCurrentUser,
  login as authLogin,
  loginTeacher as authLoginTeacher,
  logout as authLogout,
  register as authRegister,
  subscribeAuthState,
} from '../services/authService';
import { UserProfile } from '../types/game';

interface AuthContextValue {
  user: UserProfile | null;
  firebaseUser: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<UserProfile>;
  loginTeacher: (username: string, password: string) => Promise<UserProfile>;
  register: (
    username: string,
    password: string,
    phone: string,
    displayName: string
  ) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = subscribeAuthState((fbUser, profile) => {
      setFirebaseUser(fbUser);
      setUser(profile);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const profile = await authLogin(username, password);
    setUser(profile);
    return profile;
  }, []);

  const loginTeacher = useCallback(async (username: string, password: string) => {
    const profile = await authLoginTeacher(username, password);
    setUser(profile);
    return profile;
  }, []);

  const register = useCallback(
    async (username: string, password: string, phone: string, displayName: string) => {
      const profile = await authRegister(username, password, phone, displayName);
      setUser(profile);
      return profile;
    },
    []
  );

  const logout = useCallback(async () => {
    await authLogout();
    setFirebaseUser(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const profile = await getCurrentUser();
    setUser(profile);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      firebaseUser,
      loading,
      login,
      loginTeacher,
      register,
      logout,
      refreshUser,
    }),
    [user, firebaseUser, loading, login, loginTeacher, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider.');
  }
  return ctx;
}
