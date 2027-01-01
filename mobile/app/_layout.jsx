import '../global.css';
import React, { useEffect, useRef } from 'react';
import { Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/context/AuthContext';
import { CartProvider } from '../src/context/CartContext';

export default function RootLayout() {
  const router = useRouter();
  const handledNotificationRef = useRef(null);

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    function openProductFromNotification(response) {
      const notificationId = response?.notification?.request?.identifier;
      if (notificationId && handledNotificationRef.current === notificationId) {
        return;
      }
      const productId = Number(
        response?.notification?.request?.content?.data?.productId
      );
      if (!Number.isSafeInteger(productId) || productId <= 0) return;
      handledNotificationRef.current = notificationId || null;
      router.push(`/product/${productId}`);
    }

    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(
        openProductFromNotification
      );
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) openProductFromNotification(response);
      })
      .catch((error) => {
        console.warn('Gagal membaca notifikasi terakhir:', error.message);
      });

    return () => responseSubscription.remove();
  }, [router]);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <CartProvider>
          <StatusBar style="light" backgroundColor="#0F172A" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: '#0F172A' },
              headerTintColor: '#FFFFFF',
              headerTitleStyle: { fontWeight: '700' },
              contentStyle: { backgroundColor: '#F1F5F9' },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="login"
              options={{ title: 'Masuk Akun', headerBackTitle: 'Kembali' }}
            />
            <Stack.Screen
              name="register"
              options={{ title: 'Daftar Member Baru', headerBackTitle: 'Kembali' }}
            />
            <Stack.Screen
              name="product/[id]"
              options={{ title: 'Detail Produk', headerBackTitle: 'Kembali' }}
            />
            <Stack.Screen
              name="artikel/[id]"
              options={{ title: 'Detail Artikel', headerBackTitle: 'Artikel' }}
            />
            <Stack.Screen
              name="regulasi/index"
              options={{ title: 'Regulasi & Kebijakan', headerBackTitle: 'Akun' }}
            />
            <Stack.Screen
              name="regulasi/[jenis]"
              options={{ title: 'Detail Regulasi', headerBackTitle: 'Regulasi' }}
            />
            <Stack.Screen
              name="store-profile"
              options={{ title: 'Profil Toko', headerBackTitle: 'Katalog' }}
            />
            <Stack.Screen
              name="checkout-success/[id]"
              options={{ title: 'Instruksi Transfer', headerBackTitle: 'Pesanan' }}
            />
            <Stack.Screen
              name="konsultasi/create"
              options={{ title: 'Buat Pertanyaan Baru', headerBackTitle: 'Forum' }}
            />
            <Stack.Screen
              name="konsultasi/[id]"
              options={{ title: 'Diskusi Konsultasi', headerBackTitle: 'Forum' }}
            />
            <Stack.Screen
              name="admin/add-product"
              options={{ title: 'Tambah Produk (Admin)', headerBackTitle: 'Kembali' }}
            />
            <Stack.Screen
              name="admin/orders"
              options={{ title: 'Verifikasi Pesanan (Admin)', headerBackTitle: 'Kembali' }}
            />
          </Stack>
        </CartProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
