import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../src/context/AuthContext';
import { getApiErrorMessage } from '../src/services/api';

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();

  const [namaLengkap, setNamaLengkap] = useState('');
  const [email, setEmail] = useState('');
  const [noWhatsapp, setNoWhatsapp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    if (!namaLengkap.trim() || !email.trim() || !noWhatsapp.trim() || !password) {
      Alert.alert('Form Belum Lengkap', 'Semua kolom wajib diisi.');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Password Lemah', 'Password minimal 6 karakter.');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Password Tidak Cocok', 'Konfirmasi password harus sama.');
      return;
    }

    setSubmitting(true);
    try {
      const emailAddress = email.trim().toLowerCase();
      await register({
        nama_lengkap: namaLengkap.trim(),
        email: emailAddress,
        no_whatsapp: noWhatsapp.trim(),
        password,
      });

      Alert.alert(
        'Periksa Email',
        'Pendaftaran tercatat. Masukkan kode verifikasi yang dikirim ke email untuk mengaktifkan akun.',
        [{ text: 'Lanjut', onPress: () => router.replace({ pathname: '/verify-account', params: { email: emailAddress } }) }]
      );
    } catch (err) {
      if (err?.response?.data?.accountCreated) {
        const emailAddress = email.trim().toLowerCase();
        const delivery = err.response.data.delivery;
        const failedChannels = delivery
          ? [
              !delivery.email ? 'Email belum terkirim.' : '',
              ...Object.values(delivery.errors || {}),
            ].filter(Boolean).join('\n')
          : '';
        Alert.alert(
          'Akun Dibuat, Verifikasi Tertunda',
          [getApiErrorMessage(err), failedChannels].filter(Boolean).join('\n\n'),
          [{ text: 'Lanjut Verifikasi', onPress: () => router.replace({ pathname: '/verify-account', params: { email: emailAddress } }) }]
        );
      } else {
        Alert.alert('Registrasi Gagal', getApiErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-slate-100"
    >
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View className="bg-white rounded-2xl border border-slate-200 p-5">
          <Text className="text-slate-900 font-extrabold text-lg mb-1">
            Buat Akun Member
          </Text>
          <Text className="text-slate-500 text-xs mb-5">
            Nikmati kemudahan checkout & forum konsultasi laptop 2 arah.
          </Text>

          <Text className="text-slate-700 text-xs font-bold mb-1.5">Nama Lengkap</Text>
          <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3 h-12 mb-3.5">
            <Ionicons name="person-outline" size={18} color="#64748B" />
            <TextInput
              value={namaLengkap}
              onChangeText={setNamaLengkap}
              placeholder="Contoh: Siti Rahmawati"
              placeholderTextColor="#94A3B8"
              className="flex-1 ml-2.5 text-slate-900 text-sm"
            />
          </View>

          <Text className="text-slate-700 text-xs font-bold mb-1.5">Email</Text>
          <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3 h-12 mb-3.5">
            <Ionicons name="mail-outline" size={18} color="#64748B" />
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="nama@email.com"
              placeholderTextColor="#94A3B8"
              className="flex-1 ml-2.5 text-slate-900 text-sm"
            />
          </View>

          <Text className="text-slate-700 text-xs font-bold mb-1.5">Nomor WhatsApp</Text>
          <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3 h-12 mb-3.5">
            <Ionicons name="logo-whatsapp" size={18} color="#059669" />
            <TextInput
              value={noWhatsapp}
              onChangeText={setNoWhatsapp}
              keyboardType="phone-pad"
              placeholder="081234567890"
              placeholderTextColor="#94A3B8"
              className="flex-1 ml-2.5 text-slate-900 text-sm"
            />
          </View>

          <Text className="text-slate-700 text-xs font-bold mb-1.5">Password</Text>
          <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3 h-12 mb-3.5">
            <Ionicons name="lock-closed-outline" size={18} color="#64748B" />
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Minimal 6 karakter"
              placeholderTextColor="#94A3B8"
              className="flex-1 ml-2.5 text-slate-900 text-sm"
            />
          </View>

          <Text className="text-slate-700 text-xs font-bold mb-1.5">
            Konfirmasi Password
          </Text>
          <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3 h-12 mb-5">
            <Ionicons name="shield-outline" size={18} color="#64748B" />
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              placeholder="Ulangi password"
              placeholderTextColor="#94A3B8"
              className="flex-1 ml-2.5 text-slate-900 text-sm"
            />
          </View>

          <TouchableOpacity
            disabled={submitting}
            onPress={handleRegister}
            className={`rounded-xl py-3.5 items-center ${
              submitting ? 'bg-blue-400' : 'bg-blue-600'
            }`}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-white font-bold text-base">Daftar Sekarang</Text>
            )}
          </TouchableOpacity>

          <View className="flex-row items-center justify-center mt-4">
            <Text className="text-slate-500 text-xs">Sudah punya akun? </Text>
            <TouchableOpacity onPress={() => router.replace('/login')}>
              <Text className="text-blue-600 text-xs font-bold">Masuk</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
