import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { getApiErrorMessage } from '../../src/services/api';
import { formatDate } from '../../src/utils/format';
import { EmptyState } from '../../src/components/EmptyState';

const REGULATION_TYPES = [
  { jenis: 'ketentuan_layanan', icon: 'reader-outline' },
  { jenis: 'hapus_akun', icon: 'person-remove-outline' },
  { jenis: 'kebijakan_privasi', icon: 'lock-closed-outline' },
];

export default function RegulationsScreen() {
  const router = useRouter();
  const [regulations, setRegulations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const loadRegulations = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const response = await api.get('/regulations');
      setRegulations(response.data?.data || []);
    } catch (err) {
      setErrorMessage(getApiErrorMessage(err, 'Gagal memuat regulasi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadRegulations();
    }, [loadRegulations])
  );

  const orderedRegulations = REGULATION_TYPES
    .map((type) => regulations.find((regulation) => regulation.jenis === type.jenis))
    .filter(Boolean);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      <View className="bg-slate-900 px-4 pb-4 pt-3">
        <Text className="text-xl font-extrabold text-white">Regulasi & Kebijakan</Text>
        <Text className="mt-1 text-xs text-slate-400">Informasi dan ketentuan SkomLaptop</Text>
      </View>
      <View className="flex-1 overflow-hidden rounded-t-3xl bg-slate-100">
        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#2563EB" />
          </View>
        ) : errorMessage ? (
          <EmptyState
            icon="cloud-offline-outline"
            title="Regulasi Tidak Dapat Dimuat"
            description={errorMessage}
            actionLabel="Coba Lagi"
            onAction={loadRegulations}
          />
        ) : (
          <FlatList
            data={orderedRegulations}
            keyExtractor={(item) => item.jenis}
            contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
            renderItem={({ item }) => {
              const meta = REGULATION_TYPES.find((type) => type.jenis === item.jenis);
              return (
                <TouchableOpacity
                  onPress={() => router.push(`/regulasi/${item.jenis}`)}
                  className="mb-3 flex-row items-center rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <View className="mr-3 rounded-xl bg-blue-50 p-2.5">
                    <Ionicons name={meta.icon} size={20} color="#2563EB" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-extrabold text-slate-900">{item.nama}</Text>
                    <Text className="mt-1 text-[11px] text-slate-500">
                      Diperbarui {formatDate(item.tanggal_diperbarui)}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <EmptyState
                icon="document-text-outline"
                title="Belum Ada Regulasi"
                description="Regulasi yang diterbitkan akan tampil di sini."
              />
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}
