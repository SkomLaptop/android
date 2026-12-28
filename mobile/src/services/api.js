import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const TOKEN_STORAGE_KEY = '@skomlaptop_token';
export const API_URL_STORAGE_KEY = '@skomlaptop_api_url';

// Default: 10.0.2.2 untuk Android Emulator, localhost untuk iOS/Web.
// Untuk HP fisik via Wi-Fi, ubah menjadi IP LAN komputer (mis. http://192.168.1.10:5000)
// langsung dari menu Member -> Pengaturan Server API.
export const DEFAULT_SERVER_URL =
  Platform.OS === 'android' ? 'http://192.168.100.55:5000' : 'http://localhost:5000';

let currentServerUrl = DEFAULT_SERVER_URL;
let unauthorizedHandler = null;

export function getServerUrl() {
  return currentServerUrl;
}

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export async function initApiConfig() {
  try {
    const savedUrl = await AsyncStorage.getItem(API_URL_STORAGE_KEY);
    if (savedUrl && savedUrl.startsWith('http')) {
      currentServerUrl = savedUrl.replace(/\/+$/, '');
      api.defaults.baseURL = `${currentServerUrl}/api`;
    }
  } catch {
    // Gunakan default URL jika gagal membaca storage
  }
  return currentServerUrl;
}

export async function updateServerUrl(newUrl) {
  const cleaned = String(newUrl || '').trim().replace(/\/+$/, '');
  if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
    throw new Error('URL server harus diawali http:// atau https://');
  }
  currentServerUrl = cleaned;
  api.defaults.baseURL = `${currentServerUrl}/api`;
  await AsyncStorage.setItem(API_URL_STORAGE_KEY, currentServerUrl);
  return currentServerUrl;
}

export function resolveImageUrl(pathOrUrl) {
  if (!pathOrUrl) return null;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${currentServerUrl}${normalized}`;
}

export function resolveKonsultasiImageUrl(pathOrUrl) {
  const resolved = resolveImageUrl(pathOrUrl);
  if (!resolved) return null;
  const privatePathIndex = resolved.indexOf('/uploads/konsultasi/');
  if (privatePathIndex >= 0) {
    return `${currentServerUrl}${resolved.slice(privatePathIndex)}`;
  }
  return resolved;
}

export function getKonsultasiImageHeaders(imageUrl, token) {
  const privateImagePrefix = `${currentServerUrl}/uploads/konsultasi/`;
  if (token && imageUrl?.startsWith(privateImagePrefix)) {
    return { Authorization: `Bearer ${token}` };
  }
  return undefined;
}

export function resolveUserProfileImageUrl(pathOrUrl) {
  const resolved = resolveImageUrl(pathOrUrl);
  if (!resolved) return null;
  const privatePathIndex = resolved.indexOf('/uploads/profile-photos/');
  if (privatePathIndex >= 0) {
    return `${currentServerUrl}${resolved.slice(privatePathIndex)}`;
  }
  return resolved;
}

export function getUserProfileImageHeaders(imageUrl, token) {
  const privateImagePrefix = `${currentServerUrl}/uploads/profile-photos/`;
  if (token && imageUrl?.startsWith(privateImagePrefix)) {
    return { Authorization: `Bearer ${token}` };
  }
  return undefined;
}

export function resolveProductImages(product) {
  if (!product) return [];
  const rawList =
    Array.isArray(product.fotos) && product.fotos.length > 0
      ? product.fotos
      : product.foto_url
        ? [product.foto_url]
        : [];
  const seen = new Set();
  const result = [];
  for (const item of rawList) {
    const resolved = resolveImageUrl(item);
    if (resolved && !seen.has(resolved)) {
      seen.add(resolved);
      result.push(resolved);
    }
  }
  return result;
}

export function getApiErrorMessage(err, fallback = 'Terjadi kesalahan. Silakan coba lagi.') {
  if (err?.response?.data?.message) {
    return err.response.data.message;
  }
  if (err?.message === 'Network Error') {
    return `Tidak dapat terhubung ke server (${currentServerUrl}). Pastikan backend berjalan dan URL server sesuai.`;
  }
  return err?.message || fallback;
}

const api = axios.create({
  baseURL: `${DEFAULT_SERVER_URL}/api`,
  timeout: 15000,
  headers: {
    Accept: 'application/json',
  },
});

// Request interceptor: otomatis menyisipkan token JWT dari AsyncStorage
api.interceptors.request.use(
  async (config) => {
    try {
      const token = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Abaikan error storage
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: bersihkan sesi jika server mengembalikan 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    const isAuthAttempt = url.includes('/auth/login') || url.includes('/auth/register');

    if (status === 401 && !isAuthAttempt) {
      await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler();
      }
    }
    return Promise.reject(error);
  }
);

export default api;
