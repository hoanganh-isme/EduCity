import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
import { auth } from '../lib/firebase';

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
  const revision = useRef(0);
  const changing = useRef(false);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeAuthState(async (fbUser) => {
      if (changing.current) return;
      const observed = ++revision.current;
      const stillCurrent = () => active && revision.current === observed && auth?.currentUser?.uid === fbUser?.uid;
      try {
        const profile = fbUser ? await getCurrentUser() : null;
        if (stillCurrent()) {
          setFirebaseUser(fbUser);
          setUser(profile);
        }
      } catch (error) {
        if (stillCurrent()) {
          console.error('Lỗi tải hồ sơ người dùng:', error);
          setFirebaseUser(fbUser);
          setUser(null);
        }
      } finally {
        if (active && observed === revision.current) setLoading(false);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, []);

  const authenticate = useCallback(async (operation: () => Promise<UserProfile>) => {
    if (changing.current) throw new Error('Đang xử lý tài khoản. Vui lòng thử lại.');
    changing.current = true;
    revision.current += 1;
    try {
      const profile = await operation();
      const current = auth?.currentUser;
      if (!current || current.uid !== profile.uid) throw new Error('Phiên đăng nhập đã thay đổi. Hãy thử lại.');
      setFirebaseUser(current);
      setUser(profile);
      return profile;
    } catch (error) {
      const current = auth?.currentUser ?? null;
      setFirebaseUser(current);
      setUser((previous) => previous?.uid === current?.uid ? previous : null);
      throw error;
    } finally {
      changing.current = false;
      setLoading(false);
    }
  }, []);

  const login = useCallback((username: string, password: string) =>
    authenticate(() => authLogin(username, password)), [authenticate]);

  const loginTeacher = useCallback((username: string, password: string) =>
    authenticate(() => authLoginTeacher(username, password)), [authenticate]);

  const register = useCallback((username: string, password: string, phone: string, displayName: string) =>
    authenticate(() => authRegister(username, password, phone, displayName)), [authenticate]);

  const logout = useCallback(async () => {
    revision.current += 1;
    await authLogout();
    setFirebaseUser(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (changing.current) return;
    const observed = ++revision.current;
    const uid = auth?.currentUser?.uid;
    const profile = await getCurrentUser();
    if (revision.current === observed && uid === auth?.currentUser?.uid) setUser(profile);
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
