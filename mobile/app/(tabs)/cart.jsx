import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { resolveProductImages, getApiErrorMessage } from '../../src/services/api';
import { useCart } from '../../src/context/CartContext';
import { useAuth } from '../../src/context/AuthContext';
import { formatRupiah, REKENING_FALLBACK } from '../../src/utils/format';
import { EmptyState } from '../../src/components/EmptyState';

export default function CartScreen() {
  const router = useRouter();
  const { items, totalItems, totalPrice, updateQty, removeItem, clearCart } = useCart();
  const { isAuthenticated } = useAuth();

  const [alamatPengiriman, setAlamatPengiriman] = useState('');
  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCheckout = async () => {
    if (!isAuthenticated) {
      Alert.alert(
        'Login Diperlukan',
        'Silakan masuk atau daftar sebagai member terlebih dahulu untuk membuat pesanan.',
        [
          { text: 'Batal', style: 'cancel' },
          { text: 'Login', onPress: () => router.push('/login') },
        ]
      );
      return;
    }

    if (!alamatPengiriman.trim()) {
      Alert.alert('Alamat Kosong', 'Mohon lengkapi alamat pengiriman lengkap Anda.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        items: items.map((entry) => ({
          product_id: entry.product.id,
          jumlah: entry.jumlah,
        })),
        alamat_pengiriman: alamatPengiriman.trim(),
        catatan: catatan.trim(),
      };

      const res = await api.post('/orders', payload);
      const createdOrder = res.data?.data;

      clearCart();
      setAlamatPengiriman('');
      setCatatan('');

      router.push(`/checkout-success/${createdOrder.id}`);
    } catch (err) {
      Alert.alert('Checkout Gagal', getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      <View className="bg-slate-900 px-4 pt-3 pb-4 flex-row items-center justify-between">
        <View>
          <Text className="text-white text-xl font-extrabold">Keranjang Belanja</Text>
          <Text className="text-slate-400 text-xs mt-0.5">
            {totalItems > 0 ? `${totalItems} item siap checkout` : 'Belum ada item dipilih'}
          </Text>
        </View>
        {items.length > 0 && (
          <TouchableOpacity
            onPress={() =>
              Alert.alert('Kosongkan Keranjang?', 'Semua item di keranjang akan dihapus.', [
                { text: 'Batal', style: 'cancel' },
                { text: 'Hapus Semua', style: 'destructive', onPress: clearCart },
              ])
            }
            className="bg-rose-500/20 border border-rose-400/40 px-3 py-1.5 rounded-lg"
          >
            <Text className="text-rose-200 text-xs font-semibold">Kosongkan</Text>
          </TouchableOpacity>
        )}
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-slate-100 rounded-t-3xl overflow-hidden"
      >
        {items.length === 0 ? (
          <EmptyState
            icon="cart-outline"
            title="Keranjang Masih Kosong"
            description="Jelajahi katalog SkomLaptop dan tambahkan laptop pilihanmu ke keranjang."
            actionLabel="Lihat Katalog"
            onAction={() => router.push('/(tabs)')}
          />
        ) : (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            {/* List Item Keranjang */}
            {items.map(({ product, jumlah }) => {
              const imgUri = resolveProductImages(product)[0] || null;
              const subtotal = Number(product.harga || 0) * jumlah;

              return (
                <View
                  key={product.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3 mb-3 flex-row"
                >
                  <View className="w-20 h-20 rounded-xl bg-slate-100 overflow-hidden items-center justify-center mr-3">
                    {imgUri ? (
                      <Image
                        source={{ uri: imgUri }}
                        className="w-full h-full"
                        resizeMode="cover"
                      />
                    ) : (
                      <Ionicons name="laptop-outline" size={28} color="#94A3B8" />
                    )}
                  </View>

                  <View className="flex-1 justify-between">
                    <View className="flex-row items-start justify-between">
                      <Text
                        numberOfLines={2}
                        className="text-slate-900 font-bold text-sm flex-1 mr-2"
                      >
                        {product.nama_produk}
                      </Text>
                      <TouchableOpacity onPress={() => removeItem(product.id)}>
                        <Ionicons name="trash-outline" size={18} color="#DC2626" />
                      </TouchableOpacity>
                    </View>

                    <Text className="text-slate-500 text-xs mt-0.5">
                      {formatRupiah(product.harga)} / unit • Stok: {product.stok}
                    </Text>

                    <View className="flex-row items-center justify-between mt-2">
                      <View className="flex-row items-center border border-slate-200 rounded-lg bg-slate-50">
                        <TouchableOpacity
                          onPress={() => updateQty(product.id, jumlah - 1)}
                          className="px-2.5 py-1"
                        >
                          <Ionicons name="remove" size={15} color="#0F172A" />
                        </TouchableOpacity>
                        <Text className="px-2.5 text-slate-900 font-bold text-sm">
                          {jumlah}
                        </Text>
                        <TouchableOpacity
                          onPress={() => updateQty(product.id, jumlah + 1)}
                          className="px-2.5 py-1"
                        >
                          <Ionicons name="add" size={15} color="#0F172A" />
                        </TouchableOpacity>
                      </View>

                      <Text className="text-blue-600 font-extrabold text-sm">
                        {formatRupiah(subtotal)}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}

            {/* Form Alamat Pengiriman */}
            <View className="bg-white rounded-2xl border border-slate-200 p-4 mt-1">
              <View className="flex-row items-center mb-3">
                <Ionicons name="location-outline" size={18} color="#2563EB" />
                <Text className="text-slate-900 font-bold text-sm ml-1.5">
                  Alamat Pengiriman & Catatan
                </Text>
              </View>

              <Text className="text-slate-600 text-xs font-semibold mb-1.5">
                Alamat Lengkap *
              </Text>
              <TextInput
                value={alamatPengiriman}
                onChangeText={setAlamatPengiriman}
                placeholder="Jl. Merdeka No. 10, RT 02/RW 05, Kec. ..., Kota ..., Kode Pos"
                placeholderTextColor="#94A3B8"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-slate-900 text-sm min-h-[84px] mb-3"
              />

              <Text className="text-slate-600 text-xs font-semibold mb-1.5">
                Catatan Pesanan (Opsional)
              </Text>
              <TextInput
                value={catatan}
                onChangeText={setCatatan}
                placeholder="Contoh: Mohon request upgrade RAM 16GB / instalasi driver"
                placeholderTextColor="#94A3B8"
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 text-sm"
              />
            </View>

            {/* Ringkasan Pembayaran Transfer Manual */}
            <View className="bg-blue-50 border border-blue-200 rounded-2xl p-4 mt-3">
              <View className="flex-row items-center mb-2">
                <Ionicons name="card-outline" size={18} color="#1D4ED8" />
                <Text className="text-blue-900 font-bold text-sm ml-1.5">
                  Metode: Transfer Bank Manual
                </Text>
              </View>
              <Text className="text-blue-800 text-xs leading-5">
                Tersedia rekening {REKENING_FALLBACK.map((r) => r.bank).join(', ')}. Setelah menekan tombol checkout, Anda akan diarahkan ke instruksi rekening tujuan & unggah bukti transfer.
              </Text>
            </View>

            {/* Total & CTA */}
            <View className="bg-white rounded-2xl border border-slate-200 p-4 mt-3">
              <View className="flex-row items-center justify-between mb-1">
                <Text className="text-slate-500 text-sm">Total ({totalItems} barang)</Text>
                <Text className="text-slate-900 font-extrabold text-lg">
                  {formatRupiah(totalPrice)}
                </Text>
              </View>
              <Text className="text-slate-400 text-[11px] mb-4">
                Total akhir dihitung otomatis & diverifikasi oleh server.
              </Text>

              <TouchableOpacity
                disabled={submitting}
                onPress={handleCheckout}
                className={`rounded-xl py-3.5 items-center flex-row justify-center ${
                  submitting ? 'bg-blue-400' : 'bg-blue-600'
                }`}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={19} color="#FFFFFF" />
                    <Text className="text-white font-bold text-base ml-2">
                      Buat Pesanan Sekarang
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
