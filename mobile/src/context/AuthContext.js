import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import api, {
  TOKEN_STORAGE_KEY,
  setUnauthorizedHandler,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const registeredPushToken = useRef(null);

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

  useEffect(() => {
    if (!user || user.role !== 'member' || !token || Platform.OS !== 'android') {
      return undefined;
    }

    let cancelled = false;
    async function registerForPushNotifications() {
      try {
        if (!Device.isDevice) return;

        await Notifications.setNotificationChannelAsync('default', {
          name: 'Produk baru',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#0F172A',
        });

        const currentPermission = await Notifications.getPermissionsAsync();
        let permissionStatus = currentPermission.status;
        if (permissionStatus !== 'granted') {
          const requestedPermission = await Notifications.requestPermissionsAsync();
          permissionStatus = requestedPermission.status;
        }
        if (permissionStatus !== 'granted' || cancelled) return;

        const projectId =
          Constants.expoConfig?.extra?.eas?.projectId ||
          Constants.easConfig?.projectId;
        if (!projectId) {
          throw new Error('EAS project ID tidak ditemukan pada konfigurasi aplikasi.');
        }

        const pushToken = (
          await Notifications.getExpoPushTokenAsync({ projectId })
        ).data;
        if (!cancelled) {
          await api.post('/notifications/push-token', { token: pushToken });
          registeredPushToken.current = pushToken;
        }
      } catch (error) {
        console.warn(
          'Gagal mendaftarkan perangkat untuk notifikasi produk baru:',
          error?.response?.data?.message || error.message
        );
      }
    }

    registerForPushNotifications();
    return () => {
      cancelled = true;
    };
  }, [token, user?.id, user?.role]);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { token: newToken, user: loggedUser } = res.data;
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(loggedUser);
    return loggedUser;
  }, []);

  const loginWithGoogle = useCallback(async (idToken, noWhatsapp) => {
    const res = await api.post('/auth/google', {
      id_token: idToken,
      ...(noWhatsapp ? { no_whatsapp: noWhatsapp } : {}),
    });
    const { token: newToken, user: loggedUser } = res.data;
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(loggedUser);
    return loggedUser;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await api.post('/auth/register', payload);
    return res.data;
  }, []);

  const refreshUser = useCallback(async () => {
    const res = await api.get('/auth/me');
    if (res.data?.user) {
      setUser(res.data.user);
    }
    return res.data?.user;
  }, []);

  const logout = useCallback(async ({ skipPushTokenCleanup = false } = {}) => {
    if (
      !skipPushTokenCleanup &&
      user?.role === 'member' &&
      Platform.OS === 'android' &&
      registeredPushToken.current
    ) {
      try {
        await api.delete('/notifications/push-token', {
          data: { token: registeredPushToken.current },
        });
      } catch (error) {
        console.warn(
          'Gagal menghapus pendaftaran notifikasi saat logout:',
          error?.response?.data?.message || error.message
        );
      } finally {
        registeredPushToken.current = null;
      }
    }
    await clearSession();
  }, [clearSession, user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        isAdmin: user?.role === 'admin',
        login,
        loginWithGoogle,
        register,
        logout,
        refreshUser,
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
