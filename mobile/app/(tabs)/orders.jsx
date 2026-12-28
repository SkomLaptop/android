import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Image,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { resolveImageUrl, getApiErrorMessage } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { formatRupiah, formatOrderCode, formatDate } from '../../src/utils/format';
import { pickImageFromGallery, buildImageFormPart } from '../../src/utils/imagePicker';
import { StatusBadge } from '../../src/components/StatusBadge';
import { EmptyState } from '../../src/components/EmptyState';
import { ImagePreviewModal } from '../../src/components/ImagePreviewModal';

const STATUS_FILTERS = [
  { key: 'semua', label: 'Semua' },
  { key: 'menunggu_pembayaran', label: 'Menunggu Bayar' },
  { key: 'menunggu_verifikasi', label: 'Verifikasi' },
  { key: 'diproses', label: 'Diproses' },
  { key: 'selesai', label: 'Selesai' },
  { key: 'dibatalkan', label: 'Dibatalkan' },
];

export default function OrdersScreen() {
  const router = useRouter();
  const { isAuthenticated, isAdmin } = useAuth();

  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('semua');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadingOrderId, setUploadingOrderId] = useState(null);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);

  const fetchOrders = useCallback(
    async ({ silent = false, status = statusFilter } = {}) => {
      if (!isAuthenticated) return;
      if (!silent) setLoading(true);
      try {
        const params = status !== 'semua' ? { status } : {};
        const res = await api.get('/orders', { params });
        setOrders(res.data?.data || []);
      } catch (err) {
        if (!silent) {
          Alert.alert('Gagal Memuat Pesanan', getApiErrorMessage(err));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAuthenticated, statusFilter]
  );

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) {
        fetchOrders({ silent: orders.length > 0 });
      } else {
        setOrders([]);
      }
    }, [isAuthenticated, statusFilter])
  );

  const handleUploadBukti = async (orderId) => {
    const asset = await pickImageFromGallery({ allowsEditing: false });
    if (!asset) return;

    setUploadingOrderId(orderId);
    try {
      const formData = new FormData();
      formData.append(
        'bukti_transfer',
        buildImageFormPart(asset, `bukti-${orderId}.jpg`)
      );

      await api.post(`/orders/${orderId}/upload-bukti`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      Alert.alert(
        'Bukti Transfer Terkirim',
        'Status pesanan berubah menjadi "Menunggu Verifikasi". Admin akan segera mengecek pembayaran Anda.'
      );
      fetchOrders({ silent: true });
    } catch (err) {
      Alert.alert('Upload Gagal', getApiErrorMessage(err));
    } finally {
      setUploadingOrderId(null);
    }
  };

  const handleAdminStatusChange = (order, nextStatus, label) => {
    Alert.alert(
      'Konfirmasi Perubahan Status',
      `Ubah status pesanan ${formatOrderCode(order.id)} menjadi "${label}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Ya, Lanjutkan',
          onPress: async () => {
            setUpdatingOrderId(order.id);
            try {
              await api.put(`/admin/orders/${order.id}/status`, {
                status: nextStatus,
              });
              Alert.alert('Berhasil', `Status pesanan diperbarui ke "${label}".`);
              fetchOrders({ silent: true });
            } catch (err) {
              Alert.alert('Gagal Mengubah Status', getApiErrorMessage(err));
            } finally {
              setUpdatingOrderId(null);
            }
          },
        },
      ]
    );
  };

  const renderOrderCard = ({ item }) => {
    const buktiUri = resolveImageUrl(item.bukti_transfer_url);
    const isUploading = uploadingOrderId === item.id;
    const isUpdating = updatingOrderId === item.id;

    return (
      <View className="bg-white rounded-2xl border border-slate-200 p-4 mb-3">
        {/* Header Order */}
        <View className="flex-row items-center justify-between pb-2.5 border-b border-slate-100">
          <View>
            <Text className="text-slate-900 font-extrabold text-sm">
              {formatOrderCode(item.id)}
            </Text>
            <Text className="text-slate-400 text-[11px] mt-0.5">
              {formatDate(item.created_at)}
            </Text>
          </View>
          <StatusBadge status={item.status} type="order" />
        </View>

        {/* Info Pembeli (khusus Admin) */}
        {isAdmin && (
          <View className="bg-slate-50 rounded-xl p-2.5 mt-2.5 border border-slate-200">
            <View className="flex-row items-center justify-between">
              <Text className="text-slate-900 font-bold text-xs">
                Pembeli: {item.nama_lengkap}
              </Text>
              <Text className="text-blue-600 text-[11px] font-semibold">
                {item.no_whatsapp}
              </Text>
            </View>
            <Text className="text-slate-500 text-[11px] mt-0.5">{item.email}</Text>
          </View>
        )}

        {/* Daftar Produk */}
        <View className="mt-3">
          {(item.items || []).map((prod) => (
            <View key={prod.id} className="flex-row justify-between mb-1.5">
              <Text numberOfLines={1} className="text-slate-700 text-xs flex-1 mr-2">
                {prod.jumlah}x {prod.nama_produk}
              </Text>
              <Text className="text-slate-800 text-xs font-semibold">
                {formatRupiah(Number(prod.harga_satuan) * prod.jumlah)}
              </Text>
            </View>
          ))}
        </View>

        {/* Alamat & Catatan */}
        <Text className="text-slate-500 text-[11px] mt-1.5 leading-4" numberOfLines={2}>
          Kirim ke: {item.alamat_pengiriman}
        </Text>
        {item.catatan ? (
          <Text className="text-slate-500 text-[11px] mt-0.5 italic">
            Catatan: {item.catatan}
          </Text>
        ) : null}

        {/* Thumbnail Bukti Transfer */}
        {buktiUri && (
          <TouchableOpacity
            onPress={() =>
              setPreviewImage({
                uri: buktiUri,
                title: `Bukti Transfer ${formatOrderCode(item.id)}`,
              })
            }
            className="flex-row items-center bg-blue-50 border border-blue-200 rounded-xl p-2 mt-3"
          >
            <Image
              source={{ uri: buktiUri }}
              className="w-12 h-12 rounded-lg bg-slate-200 mr-3"
              resizeMode="cover"
            />
            <View className="flex-1">
              <Text className="text-blue-900 font-bold text-xs">
                Bukti Transfer Terunggah
              </Text>
              <Text className="text-blue-600 text-[11px] mt-0.5">
                Ketuk untuk memperbesar foto
              </Text>
            </View>
            <Ionicons name="expand-outline" size={18} color="#1D4ED8" />
          </TouchableOpacity>
        )}

        {/* Footer Total & Aksi */}
        <View className="flex-row items-center justify-between mt-3 pt-3 border-t border-slate-100">
          <View>
            <Text className="text-slate-400 text-[10px]">Total Tagihan</Text>
            <Text className="text-blue-600 font-extrabold text-base">
              {formatRupiah(item.total_harga)}
            </Text>
          </View>

          {!isAdmin && (
            <View className="flex-row items-center">
              <TouchableOpacity
                onPress={() => router.push(`/checkout-success/${item.id}`)}
                className="border border-slate-300 px-3 py-2 rounded-lg mr-2"
              >
                <Text className="text-slate-700 text-xs font-semibold">Rekening</Text>
              </TouchableOpacity>

              {['menunggu_pembayaran', 'menunggu_verifikasi'].includes(item.status) && (
                <TouchableOpacity
                  disabled={isUploading}
                  onPress={() => handleUploadBukti(item.id)}
                  className="bg-blue-600 px-3 py-2 rounded-lg flex-row items-center"
                >
                  {isUploading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="cloud-upload-outline" size={14} color="#FFFFFF" />
                      <Text className="text-white text-xs font-bold ml-1">
                        {item.bukti_transfer_url ? 'Ganti Bukti' : 'Upload Bukti'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>

        {/* Tombol Konfirmasi Khusus Admin */}
        {isAdmin && (
          <View className="flex-row flex-wrap mt-3 pt-2.5 border-t border-dashed border-slate-200 gap-2">
            {item.status !== 'diproses' && item.status !== 'selesai' && (
              <TouchableOpacity
                disabled={isUpdating}
                onPress={() =>
                  handleAdminStatusChange(item, 'diproses', 'Diproses (Lunas)')
                }
                className="flex-1 bg-emerald-600 py-2.5 px-3 rounded-xl flex-row items-center justify-center"
              >
                {isUpdating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={15} color="#FFFFFF" />
                    <Text className="text-white text-xs font-bold ml-1">
                      Konfirmasi Lunas (Diproses)
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            {item.status === 'diproses' && (
              <TouchableOpacity
                disabled={isUpdating}
                onPress={() => handleAdminStatusChange(item, 'selesai', 'Selesai')}
                className="flex-1 bg-blue-600 py-2.5 px-3 rounded-xl flex-row items-center justify-center"
              >
                <Ionicons name="checkmark-done-outline" size={15} color="#FFFFFF" />
                <Text className="text-white text-xs font-bold ml-1">
                  Tandai Selesai
                </Text>
              </TouchableOpacity>
            )}

            {item.status !== 'dibatalkan' && item.status !== 'selesai' && (
              <TouchableOpacity
                disabled={isUpdating}
                onPress={() => handleAdminStatusChange(item, 'dibatalkan', 'Dibatalkan')}
                className="bg-rose-50 border border-rose-300 py-2.5 px-3 rounded-xl flex-row items-center justify-center"
              >
                <Ionicons name="close-circle-outline" size={15} color="#DC2626" />
                <Text className="text-rose-700 text-xs font-bold ml-1">
                  Dibatalkan
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      <View className="bg-slate-900 px-4 pt-3 pb-4 flex-row items-center justify-between">
        <View>
          <Text className="text-white text-xl font-extrabold">
            {isAdmin ? 'Kelola Pesanan (Admin)' : 'Pesanan Saya'}
          </Text>
          <Text className="text-slate-400 text-xs mt-0.5">
            {isAdmin
              ? 'Verifikasi bukti transfer & konfirmasi status pesanan'
              : 'Pantau status transfer & pengiriman laptop Anda'}
          </Text>
        </View>
      </View>

      <View className="flex-1 bg-slate-100 rounded-t-3xl overflow-hidden">
        {!isAuthenticated ? (
          <EmptyState
            icon="receipt-outline"
            title="Silakan Login Terlebih Dahulu"
            description="Masuk ke akun member SkomLaptop untuk melihat riwayat pesanan dan mengunggah bukti transfer."
            actionLabel="Login Sekarang"
            onAction={() => router.push('/login')}
          />
        ) : (
          <>
            <View className="bg-white border-b border-slate-200 py-2.5">
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 16 }}
              >
                {STATUS_FILTERS.map((f) => {
                  const active = statusFilter === f.key;
                  return (
                    <TouchableOpacity
                      key={f.key}
                      onPress={() => {
                        setStatusFilter(f.key);
                        fetchOrders({ status: f.key });
                      }}
                      className={`mr-2 px-3.5 py-1.5 rounded-full border ${
                        active
                          ? 'bg-blue-600 border-blue-600'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold ${
                          active ? 'text-white' : 'text-slate-600'
                        }`}
                      >
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {loading ? (
              <View className="flex-1 items-center justify-center">
                <ActivityIndicator size="large" color="#2563EB" />
              </View>
            ) : (
              <FlatList
                data={orders}
                keyExtractor={(item) => String(item.id)}
                contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                      setRefreshing(true);
                      fetchOrders({ silent: true });
                    }}
                    colors={['#2563EB']}
                  />
                }
                renderItem={renderOrderCard}
                ListEmptyComponent={
                  <EmptyState
                    icon="receipt-outline"
                    title="Belum Ada Pesanan"
                    description={
                      isAdmin
                        ? 'Belum ada pesanan pada filter status ini.'
                        : 'Pesanan Anda akan muncul di sini setelah checkout.'
                    }
                    actionLabel={!isAdmin ? 'Belanja Sekarang' : undefined}
                    onAction={!isAdmin ? () => router.push('/(tabs)') : undefined}
                  />
                }
              />
            )}
          </>
        )}
      </View>

      <ImagePreviewModal
        visible={Boolean(previewImage)}
        imageUri={previewImage?.uri}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />
    </SafeAreaView>
  );
}
