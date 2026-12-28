import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { getApiErrorMessage } from '../src/services/api';

export default function VerifyAccountScreen() {
  const { email: initialEmail } = useLocalSearchParams();
  const router = useRouter();
  const [email, setEmail] = useState(String(initialEmail || '').trim().toLowerCase());
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const handleVerifyEmail = async () => {
    if (!email.trim() || !/^\d{6}$/.test(code.trim())) {
      Alert.alert('Data Belum Lengkap', 'Masukkan email dan kode verifikasi 6 digit.');
      return;
    }
    setBusy('verify');
    try {
      const res = await api.post('/auth/verify-email', {
        email: email.trim().toLowerCase(),
        code: code.trim(),
      });
      setMessage(res.data.message);
      if (res.data.active) {
        Alert.alert('Email Terkonfirmasi', res.data.message, [
          { text: 'Masuk', onPress: () => router.replace('/login') },
        ]);
      } else {
        Alert.alert('Verifikasi Email Selesai', res.data.message);
      }
    } catch (err) {
      Alert.alert('Verifikasi Gagal', getApiErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const handleResend = async () => {
    if (!email.trim()) {
      Alert.alert('Email Belum Diisi', 'Masukkan email yang digunakan saat registrasi.');
      return;
    }
    setBusy('email');
    try {
      const res = await api.post('/auth/resend-verification', {
        email: email.trim().toLowerCase(),
        channel: 'email',
      });
      Alert.alert('Instruksi Dikirim', res.data.message);
    } catch (err) {
      Alert.alert('Gagal Mengirim', getApiErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-slate-100"
    >
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 32 }}>
        <View className="rounded-2xl border border-slate-200 bg-white p-5">
          <View className="mb-4 h-14 w-14 items-center justify-center rounded-2xl bg-blue-100">
            <Ionicons name="shield-checkmark-outline" size={30} color="#2563EB" />
          </View>
          <Text className="text-lg font-extrabold text-slate-900">Aktifkan Akun Member</Text>
          <Text className="mt-2 text-sm leading-5 text-slate-600">
            Masukkan kode 6 digit yang dikirim ke email terdaftar. Akun aktif setelah kode email terkonfirmasi.
          </Text>

          <Text className="mb-1.5 mt-5 text-xs font-bold text-slate-700">Email registrasi</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="nama@email.com"
            className="h-12 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
          />

          <Text className="mb-1.5 mt-4 text-xs font-bold text-slate-700">Kode Verifikasi Email</Text>
          <TextInput
            value={code}
            onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            placeholder="Masukkan kode 6 digit"
            className="h-12 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-lg font-bold tracking-[8px] text-slate-900"
          />

          <TouchableOpacity
            disabled={Boolean(busy)}
            onPress={handleVerifyEmail}
            className="mt-4 h-12 items-center justify-center rounded-xl bg-blue-600"
          >
            {busy === 'verify' ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-sm font-bold text-white">Verifikasi Email</Text>
            )}
          </TouchableOpacity>

          {message ? (
            <Text className="mt-3 text-center text-xs font-medium text-slate-600">{message}</Text>
          ) : null}

          <View className="mt-5 border-t border-slate-100 pt-4">
            <Text className="mb-3 text-xs font-bold text-slate-600">Belum menerima instruksi?</Text>
            <TouchableOpacity
              disabled={Boolean(busy)}
              onPress={handleResend}
              className="mb-2 h-11 flex-row items-center justify-center rounded-xl border border-slate-200 bg-white"
            >
              {busy === 'email' ? (
                <ActivityIndicator color="#2563EB" />
              ) : (
                <>
                  <Ionicons name="mail-outline" size={17} color="#2563EB" />
                  <Text className="ml-2 text-xs font-bold text-blue-700">Kirim ulang kode email</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
