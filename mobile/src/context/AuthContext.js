import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api, {
  TOKEN_STORAGE_KEY,
  initApiConfig,
  setUnauthorizedHandler,
  getServerUrl,
  updateServerUrl,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [serverUrl, setServerUrl] = useState(getServerUrl());

  const clearSession = useCallback(async () => {
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null);
      setUser(null);
    });

    async function bootstrap() {
      try {
        const initializedUrl = await initApiConfig();
        setServerUrl(initializedUrl);

        const savedToken = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
        if (savedToken) {
          setToken(savedToken);
          try {
            const res = await api.get('/auth/me');
            if (res.data?.user) {
              setUser(res.data.user);
            }
          } catch {
            // Jika token expired/invalid, hapus dari penyimpanan
            await clearSession();
          }
        }
      } finally {
        setLoading(false);
      }
    }

    bootstrap();
  }, [clearSession]);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token: newToken, user: loggedUser } = res.data;
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(loggedUser);
    return loggedUser;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await api.post('/auth/register', payload);
    const { token: newToken, user: newUser } = res.data;
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(newUser);
    return newUser;
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    if (res.data?.user) {
      setUser(res.data.user);
    }
    return res.data?.user;
  }, []);

  const logout = useCallback(async () => {
    await clearSession();
  }, [clearSession]);

  const changeServerUrl = useCallback(async (url) => {
    const updated = await updateServerUrl(url);
    setServerUrl(updated);
    return updated;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        serverUrl,
        isAuthenticated: Boolean(user && token),
        isAdmin: user?.role === 'admin',
        login,
        register,
        logout,
        refreshUser,
        changeServerUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return ctx;
}
