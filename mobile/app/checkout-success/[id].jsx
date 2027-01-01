import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { resolveImageUrl, getApiErrorMessage } from '../../src/services/api';
import { formatRupiah, formatOrderCode } from '../../src/utils/format';
import { pickImageFromGallery, buildImageFormPart } from '../../src/utils/imagePicker';
import { BankAccountCard } from '../../src/components/BankAccountCard';
import { StatusBadge } from '../../src/components/StatusBadge';

export default function CheckoutSuccessScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  const [order, setOrder] = useState(null);
  const [rekeningList, setRekeningList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [uploading, setUploading] = useState(false);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/orders/${id}`);
      const orderData = res.data?.data;
      setOrder(orderData);
      if (Array.isArray(res.data?.rekening_tujuan)) {
        setRekeningList(res.data.rekening_tujuan);
      }
    } catch (err) {
      Alert.alert('Gagal Memuat Pesanan', getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) loadOrder();
  }, [id, loadOrder]);

  const handlePickProof = async () => {
    const asset = await pickImageFromGallery({ allowsEditing: false });
    if (asset) setSelectedAsset(asset);
  };

  const handleUploadProof = async () => {
    if (!selectedAsset) {
      Alert.alert('Belum Ada Foto', 'Pilih foto bukti transfer dari galeri terlebih dahulu.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append(
        'bukti_transfer',
        buildImageFormPart(selectedAsset, `bukti-${id}.jpg`)
      );

      const res = await api.post(`/orders/${id}/upload-bukti`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setOrder(res.data?.data);
      setSelectedAsset(null);
      Alert.alert(
        'Bukti Transfer Berhasil Diunggah',
        'Status pesanan Anda berubah menjadi "Menunggu Verifikasi". Admin akan segera mengecek dan mengonfirmasi pembayaran Anda.'
      );
    } catch (err) {
      Alert.alert('Gagal Mengunggah Bukti', getApiErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-slate-100 items-center justify-center">
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  if (!order) {
    return (
      <View className="flex-1 bg-slate-100 items-center justify-center p-6">
        <Text className="text-slate-700 font-bold text-base">
          Data pesanan tidak ditemukan.
        </Text>
      </View>
    );
  }

  const uploadedUri = resolveImageUrl(order.bukti_transfer_url);
  const canUpload = ['menunggu_pembayaran', 'menunggu_verifikasi'].includes(order.status);

  return (
    <ScrollView
      className="flex-1 bg-slate-100"
      contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
    >
      {/* Banner Sukses Checkout */}
      <View className="bg-slate-900 rounded-2xl p-5 mb-4 items-center">
        <View className="w-12 h-12 rounded-full bg-emerald-500/20 items-center justify-center mb-2.5">
          <Ionicons name="checkmark-circle" size={30} color="#34D399" />
        </View>
        <Text className="text-white font-extrabold text-lg">
          Pesanan {formatOrderCode(order.id)}
        </Text>
        <View className="mt-2">
          <StatusBadge status={order.status} type="order" size="md" />
        </View>
        <Text className="text-slate-400 text-xs mt-3">Total yang harus ditransfer:</Text>
        <Text className="text-blue-400 font-extrabold text-2xl mt-0.5">
          {formatRupiah(order.total_harga)}
        </Text>
      </View>

      {/* Daftar Rekening Transfer */}
      <View className="bg-white rounded-2xl border border-slate-200 p-4 mb-4">
        <View className="flex-row items-center mb-3">
          <Ionicons name="business-outline" size={18} color="#2563EB" />
          <Text className="text-slate-900 font-bold text-sm ml-1.5">
            Rekening Transfer Tujuan
          </Text>
        </View>

        {rekeningList.map((acc) => (
          <BankAccountCard
            key={acc.id || `${acc.bank}-${acc.nomor_rekening}`}
            account={acc}
          />
        ))}
        {rekeningList.length === 0 ? (
          <Text className="text-slate-500 text-xs leading-5">
            Belum ada rekening tujuan yang tersedia. Silakan hubungi admin sebelum melakukan pembayaran.
          </Text>
        ) : null}

        <Text className="text-slate-500 text-[11px] leading-4 mt-1">
          Pastikan nominal transfer sesuai hingga digit terakhir untuk mempercepat verifikasi admin.
        </Text>
      </View>

      {/* Upload Bukti Transfer */}
      {canUpload && (
        <View className="bg-white rounded-2xl border border-slate-200 p-4 mb-4">
          <View className="flex-row items-center mb-2">
            <Ionicons name="cloud-upload-outline" size={18} color="#2563EB" />
            <Text className="text-slate-900 font-bold text-sm ml-1.5">
              Upload Bukti Transfer
            </Text>
          </View>
          <Text className="text-slate-500 text-xs mb-3">
            Setelah transfer berhasil, unggah screenshot/foto struk agar status pesanan berubah menjadi Menunggu Verifikasi.
          </Text>

          {selectedAsset ? (
            <View className="mb-3">
              <Image
                source={{ uri: selectedAsset.uri }}
                className="w-full h-52 rounded-xl bg-slate-100"
                resizeMode="cover"
              />
              <TouchableOpacity
                onPress={handlePickProof}
                className="mt-2 self-end"
              >
                <Text className="text-blue-600 text-xs font-bold">Ganti Foto</Text>
              </TouchableOpacity>
            </View>
          ) : uploadedUri ? (
            <View className="mb-3">
              <Text className="text-emerald-700 text-xs font-semibold mb-1.5">
                Bukti transfer saat ini:
              </Text>
              <Image
                source={{ uri: uploadedUri }}
                className="w-full h-48 rounded-xl bg-slate-100"
                resizeMode="cover"
              />
            </View>
          ) : null}

          <View className="flex-row gap-2.5">
            <TouchableOpacity
              onPress={handlePickProof}
              className="flex-1 border border-slate-300 bg-slate-50 py-3 rounded-xl flex-row items-center justify-center"
            >
              <Ionicons name="image-outline" size={17} color="#334155" />
              <Text className="text-slate-800 font-bold text-xs ml-1.5">
                Pilih dari Galeri
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={uploading || !selectedAsset}
              onPress={handleUploadProof}
              className={`flex-1 py-3 rounded-xl flex-row items-center justify-center ${
                uploading || !selectedAsset ? 'bg-blue-300' : 'bg-blue-600'
              }`}
            >
              {uploading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="send-outline" size={16} color="#FFFFFF" />
                  <Text className="text-white font-bold text-xs ml-1.5">
                    Kirim Bukti
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Ringkasan Item */}
      <View className="bg-white rounded-2xl border border-slate-200 p-4 mb-4">
        <Text className="text-slate-900 font-bold text-sm mb-2">Ringkasan Item</Text>
        {(order.items || []).map((item) => (
          <View key={item.id} className="flex-row justify-between py-1.5 border-b border-slate-100">
            <Text className="text-slate-700 text-xs flex-1 mr-2">
              {item.jumlah}x {item.nama_produk}
            </Text>
            <Text className="text-slate-900 font-semibold text-xs">
              {formatRupiah(Number(item.harga_satuan) * item.jumlah)}
            </Text>
          </View>
        ))}
        <Text className="text-slate-500 text-[11px] mt-2.5">
          Alamat: {order.alamat_pengiriman}
        </Text>
      </View>

      <TouchableOpacity
        onPress={() => router.replace('/(tabs)/orders')}
        className="bg-slate-900 py-3.5 rounded-xl items-center"
      >
        <Text className="text-white font-bold text-sm">Lihat Daftar Pesanan Saya</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}
