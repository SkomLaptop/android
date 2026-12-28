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
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { resolveImageUrl, getApiErrorMessage } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { formatRupiah, formatOrderCode, formatDate } from '../../src/utils/format';
import { StatusBadge } from '../../src/components/StatusBadge';
import { EmptyState } from '../../src/components/EmptyState';
import { ImagePreviewModal } from '../../src/components/ImagePreviewModal';

const ADMIN_FILTERS = [
  { key: 'menunggu_verifikasi', label: 'Perlu Verifikasi' },
  { key: 'semua', label: 'Semua' },
  { key: 'menunggu_pembayaran', label: 'Menunggu Bayar' },
  { key: 'diproses', label: 'Diproses' },
  { key: 'selesai', label: 'Selesai' },
  { key: 'dibatalkan', label: 'Dibatalkan' },
];

export default function AdminOrdersScreen() {
  const { isAdmin } = useAuth();

  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('menunggu_verifikasi');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);

  const fetchAdminOrders = useCallback(
    async ({ silent = false, status = statusFilter } = {}) => {
      if (!isAdmin) return;
      if (!silent) setLoading(true);
      try {
        const params = status !== 'semua' ? { status } : {};
        const res = await api.get('/admin/orders', { params });
        setOrders(res.data?.data || []);
      } catch (err) {
        if (!silent) Alert.alert('Gagal Memuat', getApiErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin, statusFilter]
  );

  useFocusEffect(
    useCallback(() => {
      fetchAdminOrders({ silent: orders.length > 0 });
    }, [isAdmin, statusFilter])
  );

  if (!isAdmin) {
    return (
      <View className="flex-1 bg-slate-100 items-center justify-center p-6">
        <Ionicons name="lock-closed-outline" size={40} color="#DC2626" />
        <Text className="text-slate-900 font-bold text-base mt-3">
          Akses Khusus Admin
        </Text>
      </View>
    );
  }

  const updateStatus = (order, status, label) => {
    Alert.alert(
      'Konfirmasi Status',
      `Ubah status ${formatOrderCode(order.id)} menjadi "${label}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Ya, Ubah',
          onPress: async () => {
            setUpdatingId(order.id);
            try {
              await api.put(`/admin/orders/${order.id}/status`, { status });
              fetchAdminOrders({ silent: true });
            } catch (err) {
              Alert.alert('Gagal', getApiErrorMessage(err));
            } finally {
              setUpdatingId(null);
            }
          },
        },
      ]
    );
  };

  return (
    <View className="flex-1 bg-slate-100">
      <View className="bg-white border-b border-slate-200 py-2.5">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16 }}
        >
          {ADMIN_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                onPress={() => {
                  setStatusFilter(f.key);
                  fetchAdminOrders({ status: f.key });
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
                fetchAdminOrders({ silent: true });
              }}
              colors={['#2563EB']}
            />
          }
          renderItem={({ item }) => {
            const buktiUri = resolveImageUrl(item.bukti_transfer_url);
            const busy = updatingId === item.id;

            return (
              <View className="bg-white rounded-2xl border border-slate-200 p-4 mb-3">
                <View className="flex-row items-center justify-between pb-2.5 border-b border-slate-100">
                  <View>
                    <Text className="text-slate-900 font-extrabold text-sm">
                      {formatOrderCode(item.id)}
                    </Text>
                    <Text className="text-slate-400 text-[11px]">
                      {formatDate(item.created_at)}
                    </Text>
                  </View>
                  <StatusBadge status={item.status} type="order" />
                </View>

                <View className="mt-2.5">
                  <Text className="text-slate-900 font-bold text-xs">
                    {item.nama_lengkap} ({item.no_whatsapp})
                  </Text>
                  <Text className="text-slate-500 text-[11px]">{item.email}</Text>
                </View>

                <View className="mt-2 bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                  {(item.items || []).map((p) => (
                    <Text key={p.id} className="text-slate-700 text-xs">
                      • {p.jumlah}x {p.nama_produk}
                    </Text>
                  ))}
                  <Text className="text-blue-600 font-extrabold text-sm mt-1.5">
                    Total: {formatRupiah(item.total_harga)}
                  </Text>
                </View>

                {buktiUri ? (
                  <TouchableOpacity
                    onPress={() =>
                      setPreviewImage({
                        uri: buktiUri,
                        title: `Bukti Transfer ${formatOrderCode(item.id)}`,
                      })
                    }
                    className="mt-3 rounded-xl overflow-hidden border border-blue-200"
                  >
                    <Image
                      source={{ uri: buktiUri }}
                      className="w-full h-44 bg-slate-100"
                      resizeMode="cover"
                    />
                    <View className="bg-blue-600 py-1.5 px-3 flex-row items-center justify-center">
                      <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
                      <Text className="text-white text-xs font-bold ml-1.5">
                        Perbesar Bukti Transfer
                      </Text>
                    </View>
                  </TouchableOpacity>
                ) : (
                  <Text className="text-amber-700 text-xs italic mt-2.5">
                    Member belum mengunggah bukti transfer.
                  </Text>
                )}

                <View className="flex-row gap-2 mt-3 pt-3 border-t border-slate-100">
                  {item.status !== 'diproses' && item.status !== 'selesai' && (
                    <TouchableOpacity
                      disabled={busy}
                      onPress={() =>
                        updateStatus(item, 'diproses', 'Diproses (Lunas)')
                      }
                      className="flex-1 bg-emerald-600 py-2.5 rounded-xl items-center"
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text className="text-white font-bold text-xs">
                          Konfirmasi Lunas (Diproses)
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}

                  {item.status === 'diproses' && (
                    <TouchableOpacity
                      disabled={busy}
                      onPress={() => updateStatus(item, 'selesai', 'Selesai')}
                      className="flex-1 bg-blue-600 py-2.5 rounded-xl items-center"
                    >
                      <Text className="text-white font-bold text-xs">
                        Tandai Selesai
                      </Text>
                    </TouchableOpacity>
                  )}

                  {item.status !== 'dibatalkan' && item.status !== 'selesai' && (
                    <TouchableOpacity
                      disabled={busy}
                      onPress={() => updateStatus(item, 'dibatalkan', 'Dibatalkan')}
                      className="bg-rose-50 border border-rose-300 px-3.5 py-2.5 rounded-xl items-center"
                    >
                      <Text className="text-rose-700 font-bold text-xs">
                        Dibatalkan
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="checkmark-done-outline"
              title="Tidak Ada Pesanan"
              description="Semua pesanan pada filter ini sudah bersih."
            />
          }
        />
      )}

      <ImagePreviewModal
        visible={Boolean(previewImage)}
        imageUri={previewImage?.uri}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />
    </View>
  );
}
