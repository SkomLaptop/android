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

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Form Belum Lengkap', 'Masukkan email dan password Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      Alert.alert(
        'Login Berhasil',
        `Selamat datang kembali, ${user.nama_lengkap}!`,
        [{ text: 'OK', onPress: () => router.replace('/(tabs)') }]
      );
    } catch (err) {
      Alert.alert('Login Gagal', getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-slate-100"
    >
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 28 }}>
        <View className="items-center mb-6">
          <View className="w-16 h-16 rounded-2xl bg-slate-900 items-center justify-center mb-3">
            <Ionicons name="laptop" size={32} color="#60A5FA" />
          </View>
          <Text className="text-slate-900 text-2xl font-extrabold">
            Skom<Text className="text-blue-600">Laptop</Text>
          </Text>
          <Text className="text-slate-500 text-xs mt-1">
            Masuk untuk belanja & konsultasi langsung
          </Text>
        </View>

        <View className="bg-white rounded-2xl border border-slate-200 p-5">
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

          <Text className="text-slate-700 text-xs font-bold mb-1.5">Password</Text>
          <View className="flex-row items-center bg-slate-50 border border-slate-200 rounded-xl px-3 h-12 mb-5">
            <Ionicons name="lock-closed-outline" size={18} color="#64748B" />
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              placeholder="Masukkan password"
              placeholderTextColor="#94A3B8"
              className="flex-1 ml-2.5 text-slate-900 text-sm"
            />
            <TouchableOpacity onPress={() => setShowPassword((prev) => !prev)}>
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color="#64748B"
              />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            disabled={submitting}
            onPress={handleLogin}
            className={`rounded-xl py-3.5 items-center ${
              submitting ? 'bg-blue-400' : 'bg-blue-600'
            }`}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-white font-bold text-base">Masuk</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push({ pathname: '/verify-account', params: { email: email.trim().toLowerCase() } })}
            className="mt-3 items-center py-2"
          >
            <Text className="text-xs font-semibold text-blue-700">Akun belum aktif? Lanjutkan verifikasi</Text>
          </TouchableOpacity>

          <View className="flex-row items-center justify-center mt-4">
            <Text className="text-slate-500 text-xs">Belum punya akun? </Text>
            <TouchableOpacity onPress={() => router.replace('/register')}>
              <Text className="text-blue-600 text-xs font-bold">Daftar Member</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Info akun demo untuk mempermudah pengujian */}
        <View className="bg-blue-50 border border-blue-200 rounded-2xl p-4 mt-4">
          <Text className="text-blue-900 font-bold text-xs mb-1.5">
            Akun Demo (Hasil Seed Database)
          </Text>
          <TouchableOpacity
            onPress={() => {
              setEmail('budi@skomlaptop.id');
              setPassword('member123');
            }}
            className="mb-1.5"
          >
            <Text className="text-blue-800 text-xs">
              • Member: <Text className="font-bold">budi@skomlaptop.id</Text> / member123
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setEmail('admin@skomlaptop.id');
              setPassword('admin123');
            }}
          >
            <Text className="text-blue-800 text-xs">
              • Admin: <Text className="font-bold">admin@skomlaptop.id</Text> / admin123
            </Text>
          </TouchableOpacity>
          <Text className="text-blue-600 text-[10px] mt-1.5">
            Ketuk salah satu baris di atas untuk mengisi form otomatis.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
