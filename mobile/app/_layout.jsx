import '../global.css';
import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/context/AuthContext';
import { CartProvider } from '../src/context/CartContext';

export default function RootLayout() {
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
