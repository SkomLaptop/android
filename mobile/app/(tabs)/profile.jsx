import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/context/AuthContext';
import { getInitials } from '../../src/utils/format';
import { RoleBadge } from '../../src/components/RoleBadge';
import { AuthenticatedImage } from '../../src/components/AuthenticatedImage';
import api, {
  getApiErrorMessage,
  resolveUserProfileImageUrl,
} from '../../src/services/api';
import { buildImageFormPart, pickImageFromGallery } from '../../src/utils/imagePicker';

export default function ProfileScreen() {
  const router = useRouter();
  const { user, token, isAuthenticated, isAdmin, serverUrl, logout, changeServerUrl, refreshUser } = useAuth();

  const [editingServer, setEditingServer] = useState(false);
  const [serverInput, setServerInput] = useState(serverUrl);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [savingProfilePhoto, setSavingProfilePhoto] = useState(false);

  const handleChangeProfilePhoto = async () => {
    const photo = await pickImageFromGallery({ aspect: [1, 1], allowsEditing: true });
    if (!photo) return;
    const formData = new FormData();
    formData.append('foto', buildImageFormPart(photo, 'foto-profil.jpg'));
    setSavingProfilePhoto(true);
    try {
      const res = await api.put('/users/profile/photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await refreshUser();
      Alert.alert('Berhasil', res.data.message);
    } catch (err) {
      Alert.alert('Gagal Mengubah Foto Profil', getApiErrorMessage(err));
    } finally {
      setSavingProfilePhoto(false);
    }
  };

  const handleSaveServerUrl = async () => {
    try {
      await changeServerUrl(serverInput);
      setEditingServer(false);
      Alert.alert('Berhasil', `URL server API diubah ke:\n${serverInput}`);
    } catch (err) {
      Alert.alert('URL Tidak Valid', err.message);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert('Form Belum Lengkap', 'Isi semua kolom password.');
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert('Password Lemah', 'Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Password Tidak Cocok', 'Konfirmasi password baru harus sama.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordForm(false);
      Alert.alert('Berhasil', res.data.message);
    } catch (err) {
      Alert.alert('Gagal Mengubah Password', getApiErrorMessage(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Keluar Akun', 'Yakin ingin keluar dari akun SkomLaptop?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Keluar',
        style: 'destructive',
        onPress: async () => {
          await logout();
        },
      },
    ]);
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      <View className="bg-slate-900 px-4 pt-3 pb-5">
        <Text className="text-white text-xl font-extrabold">Area Member</Text>
        <Text className="text-slate-400 text-xs mt-0.5">
          Akun, riwayat transaksi, dan pengaturan koneksi
        </Text>
      </View>

      <ScrollView
        className="flex-1 bg-slate-100 rounded-t-3xl"
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
      >
        {!isAuthenticated ? (
          <View className="bg-white rounded-2xl border border-slate-200 p-5 items-center mb-4">
            <View className="w-16 h-16 rounded-full bg-blue-100 items-center justify-center mb-3">
              <Ionicons name="person-outline" size={32} color="#2563EB" />
            </View>
            <Text className="text-slate-900 font-extrabold text-lg">
              Selamat Datang di SkomLaptop
            </Text>
            <Text className="text-slate-500 text-xs text-center mt-1 leading-5">
              Masuk atau daftar sebagai member untuk checkout laptop, unggah bukti transfer, dan bertanya langsung ke teknisi.
            </Text>

            <TouchableOpacity
              onPress={() => router.push('/login')}
              className="w-full bg-blue-600 rounded-xl py-3 items-center mt-5"
            >
              <Text className="text-white font-bold text-sm">Masuk Akun</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/register')}
              className="w-full bg-slate-100 border border-slate-300 rounded-xl py-3 items-center mt-2.5"
            >
              <Text className="text-slate-800 font-bold text-sm">
                Daftar Member Baru
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Kartu Profil Member */}
            <View className="bg-white rounded-2xl border border-slate-200 p-4 flex-row items-center mb-4">
              <View className="mr-3.5 items-center">
                {user.profile_photo_url ? (
                  <AuthenticatedImage
                    uri={resolveUserProfileImageUrl(user.profile_photo_url)}
                    token={token}
                    ownerId={user.id}
                    pathPrefix="/uploads/profile-photos/"
                    cacheNamespace="profile"
                    className="h-14 w-14 overflow-hidden rounded-2xl"
                    resizeMode="cover"
                  />
                ) : (
                  <View
                    className={`h-14 w-14 items-center justify-center rounded-2xl ${
                      isAdmin ? 'bg-blue-600' : 'bg-slate-900'
                    }`}
                  >
                    <Text className="text-lg font-extrabold text-white">
                      {getInitials(user.nama_lengkap)}
                    </Text>
                  </View>
                )}
              </View>
              <View className="flex-1">
                <View className="flex-row items-center flex-wrap">
                  <Text className="text-slate-900 font-extrabold text-base">
                    {user.nama_lengkap}
                  </Text>
                  <RoleBadge role={user.role} showMember />
                </View>
                <Text className="text-slate-500 text-xs mt-0.5">{user.email}</Text>
                <Text className="text-blue-600 text-xs font-semibold mt-0.5">
                  WA: {user.no_whatsapp}
                </Text>
                <TouchableOpacity
                  disabled={savingProfilePhoto}
                  onPress={handleChangeProfilePhoto}
                  className="mt-2 self-start"
                >
                  {savingProfilePhoto ? (
                    <ActivityIndicator size="small" color="#2563EB" />
                  ) : (
                    <Text className="text-xs font-bold text-blue-700">
                      {user.profile_photo_url ? 'Ganti Foto Profil' : 'Tambah Foto Profil'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Menu Khusus Admin */}
            {isAdmin && (
              <View className="bg-blue-50 rounded-2xl border border-blue-200 p-3 mb-4">
                <Text className="text-blue-900 font-extrabold text-xs uppercase tracking-wider px-1 mb-2">
                  Panel Admin SkomLaptop
                </Text>

                <TouchableOpacity
                  onPress={() => router.push('/admin/orders')}
                  className="bg-white rounded-xl border border-blue-100 p-3.5 flex-row items-center justify-between mb-2"
                >
                  <View className="flex-row items-center">
                    <View className="bg-emerald-100 p-2 rounded-lg mr-3">
                      <Ionicons name="shield-checkmark-outline" size={18} color="#059669" />
                    </View>
                    <View>
                      <Text className="text-slate-900 font-bold text-sm">
                        Verifikasi Bukti Transfer
                      </Text>
                      <Text className="text-slate-500 text-[11px]">
                        Cek foto & konfirmasi pesanan masuk
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#64748B" />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => router.push('/admin/add-product')}
                  className="bg-white rounded-xl border border-blue-100 p-3.5 flex-row items-center justify-between"
                >
                  <View className="flex-row items-center">
                    <View className="bg-blue-100 p-2 rounded-lg mr-3">
                      <Ionicons name="add-circle-outline" size={18} color="#2563EB" />
                    </View>
                    <View>
                      <Text className="text-slate-900 font-bold text-sm">
                        Tambah Produk Baru
                      </Text>
                      <Text className="text-slate-500 text-[11px]">
                        Upload foto laptop ke katalog toko
                      </Text>
                    </View>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>
            )}

            {/* Menu Member */}
            <View className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-4">
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/orders')}
                className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-100"
              >
                <View className="flex-row items-center">
                  <Ionicons name="receipt-outline" size={20} color="#334155" />
                  <Text className="text-slate-800 font-semibold text-sm ml-3">
                    Pesanan & Bukti Transfer
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
              </TouchableOpacity>

              {!isAdmin && (
                <TouchableOpacity
                  onPress={() => router.push('/(tabs)/service-history')}
                  className="flex-row items-center justify-between border-b border-slate-100 px-4 py-3.5"
                >
                  <View className="flex-row items-center">
                    <Ionicons name="construct-outline" size={20} color="#334155" />
                    <Text className="ml-3 text-sm font-semibold text-slate-800">
                      Riwayat Service
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={() => router.push('/(tabs)/konsultasi')}
                className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-100"
              >
                <View className="flex-row items-center">
                  <Ionicons name="chatbubbles-outline" size={20} color="#334155" />
                  <Text className="text-slate-800 font-semibold text-sm ml-3">
                    Forum Konsultasi 2 Arah
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(tabs)/cart')}
                className="flex-row items-center justify-between px-4 py-3.5"
              >
                <View className="flex-row items-center">
                  <Ionicons name="cart-outline" size={20} color="#334155" />
                  <Text className="text-slate-800 font-semibold text-sm ml-3">
                    Keranjang Belanja
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowPasswordForm((visible) => !visible)}
                className="flex-row items-center justify-between border-t border-slate-100 px-4 py-3.5"
              >
                <View className="flex-row items-center">
                  <Ionicons name="key-outline" size={20} color="#334155" />
                  <Text className="ml-3 text-sm font-semibold text-slate-800">Ubah Password</Text>
                </View>
                <Ionicons
                  name={showPasswordForm ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color="#94A3B8"
                />
              </TouchableOpacity>
            </View>

            {showPasswordForm ? (
              <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
                <Text className="mb-3 text-sm font-extrabold text-slate-900">Ganti Password</Text>
                {[
                  ['Password saat ini', currentPassword, setCurrentPassword],
                  ['Password baru (min. 6 karakter)', newPassword, setNewPassword],
                  ['Konfirmasi password baru', confirmPassword, setConfirmPassword],
                ].map(([label, value, onChangeText]) => (
                  <View key={label} className="mb-3">
                    <Text className="mb-1.5 text-xs font-bold text-slate-700">{label}</Text>
                    <TextInput
                      value={value}
                      onChangeText={onChangeText}
                      secureTextEntry
                      autoCapitalize="none"
                      className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900"
                    />
                  </View>
                ))}
                <TouchableOpacity
                  disabled={savingPassword}
                  onPress={handleChangePassword}
                  className={`items-center rounded-xl py-3 ${savingPassword ? 'bg-blue-400' : 'bg-blue-600'}`}
                >
                  <Text className="text-sm font-bold text-white">
                    {savingPassword ? 'Menyimpan...' : 'Simpan Password Baru'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        )}

        {/* Pengaturan URL Server API (sangat membantu untuk testing di HP fisik / Emulator) */}
        <View className="bg-white rounded-2xl border border-slate-200 p-4 mb-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center">
              <Ionicons name="server-outline" size={18} color="#475569" />
              <Text className="text-slate-800 font-bold text-sm ml-2">
                Server REST API
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                setServerInput(serverUrl);
                setEditingServer((prev) => !prev);
              }}
            >
              <Text className="text-blue-600 text-xs font-bold">
                {editingServer ? 'Batal' : 'Ubah'}
              </Text>
            </TouchableOpacity>
          </View>

          {editingServer ? (
            <View className="mt-3">
              <TextInput
                value={serverInput}
                onChangeText={setServerInput}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="http://192.168.1.10:5000"
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-slate-900 text-xs mb-2"
              />
              <Text className="text-slate-400 text-[10px] mb-2.5">
                Emulator Android: http://10.0.2.2:5000 • HP fisik: http://IP_PC:5000
              </Text>
              <TouchableOpacity
                onPress={handleSaveServerUrl}
                className="bg-slate-900 py-2.5 rounded-xl items-center"
              >
                <Text className="text-white text-xs font-bold">Simpan URL Server</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text className="text-slate-500 text-xs mt-1.5">{serverUrl}</Text>
          )}
        </View>

        {/* Logout */}
        {isAuthenticated && (
          <TouchableOpacity
            onPress={handleLogout}
            className="bg-rose-50 border border-rose-200 rounded-2xl py-3.5 items-center flex-row justify-center"
          >
            <Ionicons name="log-out-outline" size={18} color="#DC2626" />
            <Text className="text-rose-700 font-bold text-sm ml-2">Keluar Akun</Text>
          </TouchableOpacity>
        )}

        <Text className="text-center text-slate-400 text-[11px] mt-6">
          SkomLaptop v1.0.0 • React Native + Express + MySQL
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
