import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { getApiErrorMessage } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import {
  pickMultipleImagesFromGallery,
  buildImageFormPart,
} from '../../src/utils/imagePicker';

const MAX_PRODUCT_PHOTOS = 10;

export default function AddProductScreen() {
  const router = useRouter();
  const { isAdmin } = useAuth();

  const [namaProduk, setNamaProduk] = useState('');
  const [productCategories, setProductCategories] = useState([]);
  const [kategori, setKategori] = useState('');
  const [categoryLoading, setCategoryLoading] = useState(true);
  const [categoryError, setCategoryError] = useState('');
  const [harga, setHarga] = useState('');
  const [stok, setStok] = useState('5');
  const [deskripsi, setDeskripsi] = useState('');
  const [fotoAssets, setFotoAssets] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadCategories() {
      try {
        const res = await api.get('/categories');
        const names =
          res.data?.categories ||
          res.data?.data?.map((item) => item.nama) ||
          [];
        if (!active) return;
        setProductCategories(names);
        setKategori(names[0] || '');
        setCategoryError(
          names.length
            ? ''
            : 'Belum ada kategori aktif. Tambahkan kategori melalui Manajemen Kategori.'
        );
      } catch (error) {
        if (!active) return;
        setProductCategories([]);
        setKategori('');
        setCategoryError(getApiErrorMessage(error, 'Gagal memuat kategori.'));
      } finally {
        if (active) setCategoryLoading(false);
      }
    }
    loadCategories();
    return () => {
      active = false;
    };
  }, []);

  if (!isAdmin) {
    return (
      <View className="flex-1 bg-slate-100 items-center justify-center p-6">
        <Ionicons name="lock-closed-outline" size={40} color="#DC2626" />
        <Text className="text-slate-900 font-bold text-base mt-3">
          Halaman Khusus Admin
        </Text>
        <Text className="text-slate-500 text-xs text-center mt-1">
          Hanya akun ber-role Admin yang dapat menambahkan produk ke katalog.
        </Text>
      </View>
    );
  }

  const handlePickPhotos = async () => {
    const remaining = MAX_PRODUCT_PHOTOS - fotoAssets.length;
    if (remaining <= 0) {
      Alert.alert(
        'Batas Foto Tercapai',
        `Maksimal ${MAX_PRODUCT_PHOTOS} foto per produk.`
      );
      return;
    }

    const picked = await pickMultipleImagesFromGallery({
      selectionLimit: remaining,
    });
    if (!picked.length) return;

    setFotoAssets((prev) => {
      const existingUris = new Set(prev.map((a) => a.uri));
      const additions = picked.filter((a) => a?.uri && !existingUris.has(a.uri));
      const merged = [...prev, ...additions];
      if (merged.length > MAX_PRODUCT_PHOTOS) {
        Alert.alert(
          'Sebagian Foto Diabaikan',
          `Maksimal ${MAX_PRODUCT_PHOTOS} foto per produk.`
        );
        return merged.slice(0, MAX_PRODUCT_PHOTOS);
      }
      return merged;
    });
  };

  const handleRemovePhoto = (indexToRemove) => {
    setFotoAssets((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleSetPrimaryPhoto = (index) => {
    if (index === 0) return;
    setFotoAssets((prev) => {
      const next = [...prev];
      const [selected] = next.splice(index, 1);
      next.unshift(selected);
      return next;
    });
  };

  const handleSubmit = async () => {
    const numericHarga = Number(harga.replace(/[^0-9]/g, ''));
    const numericStok = Number(stok.replace(/[^0-9]/g, ''));

    if (!namaProduk.trim() || !numericHarga) {
      Alert.alert('Form Belum Lengkap', 'Nama produk dan harga wajib diisi.');
      return;
    }
    if (!productCategories.includes(kategori)) {
      Alert.alert(
        'Kategori Tidak Tersedia',
        categoryError || 'Pilih kategori yang tersedia di Manajemen Kategori.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('nama_produk', namaProduk.trim());
      formData.append('kategori', kategori);
      formData.append('harga', String(numericHarga));
      formData.append('stok', String(numericStok));
      formData.append('deskripsi', deskripsi.trim());

      fotoAssets.forEach((asset, index) => {
        formData.append(
          'fotos',
          buildImageFormPart(asset, `product-${index + 1}.jpg`)
        );
      });

      await api.post('/products', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
      });

      Alert.alert(
        'Sukses',
        fotoAssets.length > 0
          ? `Produk baru berhasil ditambahkan dengan ${fotoAssets.length} foto!`
          : 'Produk baru berhasil ditambahkan ke katalog!',
        [{ text: 'OK', onPress: () => router.replace('/(tabs)') }]
      );
    } catch (err) {
      Alert.alert('Gagal Menambah Produk', getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const coverAsset = fotoAssets[0] || null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-slate-100"
    >
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View className="bg-white rounded-2xl border border-slate-200 p-4">
          <View className="flex-row items-center justify-between mb-1.5">
            <Text className="text-slate-700 text-xs font-bold">
              Foto Produk ({fotoAssets.length}/{MAX_PRODUCT_PHOTOS})
            </Text>
            {fotoAssets.length > 0 && fotoAssets.length < MAX_PRODUCT_PHOTOS && (
              <TouchableOpacity
                onPress={handlePickPhotos}
                className="flex-row items-center"
              >
                <Ionicons name="add-circle-outline" size={15} color="#2563EB" />
                <Text className="text-blue-600 text-xs font-bold ml-1">
                  Tambah Foto
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {coverAsset ? (
            <View className="mb-4">
              {/* Preview foto utama */}
              <View className="relative mb-2.5 rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                <Image
                  source={{ uri: coverAsset.uri }}
                  className="w-full h-52 bg-slate-50"
                  resizeMode="contain"
                />
                <View className="absolute top-2.5 left-2.5 bg-blue-600 px-2.5 py-1 rounded-md flex-row items-center">
                  <Ionicons name="star" size={11} color="#FFFFFF" />
                  <Text className="text-white text-[10px] font-bold ml-1">
                    Foto Utama
                  </Text>
                </View>
                <View className="absolute bottom-2.5 right-2.5 bg-slate-900/75 px-2.5 py-1 rounded-md">
                  <Text className="text-white text-[10px] font-semibold">
                    {fotoAssets.length} foto dipilih
                  </Text>
                </View>
              </View>

              {/* Strip thumbnail untuk mengelola semua foto */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
              >
                {fotoAssets.map((asset, index) => {
                  const isPrimary = index === 0;
                  return (
                    <View key={`${asset.uri}-${index}`} className="relative">
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => handleSetPrimaryPhoto(index)}
                        className={`w-20 h-20 rounded-xl overflow-hidden bg-slate-100 border-2 ${
                          isPrimary ? 'border-blue-600' : 'border-slate-200'
                        }`}
                      >
                        <Image
                          source={{ uri: asset.uri }}
                          className="w-full h-full"
                          resizeMode="cover"
                        />
                        <View
                          className={`absolute bottom-0 left-0 right-0 py-0.5 items-center ${
                            isPrimary ? 'bg-blue-600/90' : 'bg-slate-900/60'
                          }`}
                        >
                          <Text className="text-white text-[9px] font-bold">
                            {isPrimary ? 'UTAMA' : `#${index + 1}`}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => handleRemovePhoto(index)}
                        className="absolute -top-1.5 -right-1.5 bg-rose-600 w-5 h-5 rounded-full items-center justify-center border border-white"
                      >
                        <Ionicons name="close" size={12} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  );
                })}

                {fotoAssets.length < MAX_PRODUCT_PHOTOS && (
                  <TouchableOpacity
                    onPress={handlePickPhotos}
                    className="w-20 h-20 rounded-xl border border-dashed border-blue-400 bg-blue-50 items-center justify-center"
                  >
                    <Ionicons name="add" size={22} color="#2563EB" />
                    <Text className="text-blue-600 text-[10px] font-bold mt-0.5">
                      Tambah
                    </Text>
                  </TouchableOpacity>
                )}
              </ScrollView>

              <Text className="text-slate-400 text-[11px] mt-1.5">
                {fotoAssets.length > 1
                  ? 'Ketuk thumbnail untuk menjadikannya foto utama di katalog.'
                  : 'Anda dapat menambahkan hingga 10 foto per produk.'}
              </Text>
            </View>
          ) : (
            <TouchableOpacity
              onPress={handlePickPhotos}
              className="border border-dashed border-slate-300 bg-slate-50 rounded-xl py-7 items-center mb-4 px-4"
            >
              <Ionicons name="images-outline" size={30} color="#2563EB" />
              <Text className="text-blue-600 font-bold text-xs mt-1.5">
                Pilih Foto Laptop (Bisa Lebih dari 1)
              </Text>
              <Text className="text-slate-400 text-[11px] text-center mt-0.5">
                Maksimal {MAX_PRODUCT_PHOTOS} foto • Foto pertama tampil sebagai sampul katalog
              </Text>
            </TouchableOpacity>
          )}

          <Text className="text-slate-700 text-xs font-bold mb-1.5">Nama Produk *</Text>
          <TextInput
            value={namaProduk}
            onChangeText={setNamaProduk}
            placeholder="Contoh: Lenovo Legion 5 Pro RTX 4070"
            placeholderTextColor="#94A3B8"
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-slate-900 text-sm mb-3.5"
          />

          <Text className="text-slate-700 text-xs font-bold mb-1.5">Kategori *</Text>
          <View className="flex-row flex-wrap gap-2 mb-3.5">
            {categoryLoading ? (
              <ActivityIndicator size="small" color="#2563EB" />
            ) : productCategories.length ? (
              productCategories.map((cat) => {
                const active = kategori === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => setKategori(cat)}
                    className={`px-3.5 py-1.5 rounded-full border ${
                      active
                        ? 'bg-slate-900 border-slate-900'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        active ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })
            ) : (
              <Text className="text-rose-600 text-xs">{categoryError}</Text>
            )}
          </View>

          <View className="flex-row gap-3 mb-3.5">
            <View className="flex-1">
              <Text className="text-slate-700 text-xs font-bold mb-1.5">Harga (Rp) *</Text>
              <TextInput
                value={harga}
                onChangeText={setHarga}
                keyboardType="numeric"
                placeholder="15000000"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-slate-900 text-sm"
              />
            </View>
            <View className="w-28">
              <Text className="text-slate-700 text-xs font-bold mb-1.5">Stok *</Text>
              <TextInput
                value={stok}
                onChangeText={setStok}
                keyboardType="numeric"
                placeholder="5"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-slate-900 text-sm"
              />
            </View>
          </View>

          <Text className="text-slate-700 text-xs font-bold mb-1.5">
            Deskripsi & Spesifikasi
          </Text>
          <TextInput
            value={deskripsi}
            onChangeText={setDeskripsi}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            placeholder="CPU, GPU, RAM, SSD, layar, garansi..."
            placeholderTextColor="#94A3B8"
            className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-slate-900 text-sm min-h-[100px] mb-5"
          />

          <TouchableOpacity
            disabled={
              submitting ||
              categoryLoading ||
              productCategories.length === 0 ||
              !productCategories.includes(kategori)
            }
            onPress={handleSubmit}
            className={`rounded-xl py-3.5 items-center ${
              submitting || categoryLoading || productCategories.length === 0
                ? 'bg-blue-400'
                : 'bg-blue-600'
            }`}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-white font-bold text-base">
                Simpan ke Katalog
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
