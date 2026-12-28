import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useAuth } from '../../src/context/AuthContext';
import api, { getApiErrorMessage, resolveImageUrl } from '../../src/services/api';

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function ServiceHistoryScreen() {
  const { token, isAuthenticated } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [error, setError] = useState('');

  const loadRecords = useCallback(async (isRefresh = false) => {
    if (!isAuthenticated) {
      setRecords([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const response = await api.get('/service-history');
      setRecords(response.data.data || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Gagal memuat riwayat service.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      loadRecords();
    }, [loadRecords])
  );

  const handleDownload = async (record, type, path) => {
    if (!path) return;
    const key = `${record.id}-${type}`;
    setDownloading(key);
    try {
      const url = resolveImageUrl(path);
      const target = `${FileSystem.cacheDirectory}service-${record.id}-${type}-${Date.now()}.pdf`;
      const result = await FileSystem.downloadAsync(url, target, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (result.status < 200 || result.status >= 300) {
        throw new Error('Gagal mengunduh PDF. Silakan coba kembali.');
      }
      const sharingAvailable = await Sharing.isAvailableAsync();
      if (!sharingAvailable) {
        Alert.alert('PDF Tersimpan', `File PDF berada di cache aplikasi: ${result.uri}`);
        return;
      }
      await Sharing.shareAsync(result.uri, {
        mimeType: 'application/pdf',
        dialogTitle: type === 'invoice' ? 'Invoice Service' : 'Tanda Terima Service',
        UTI: 'com.adobe.pdf',
      });
    } catch (err) {
      Alert.alert('Gagal Membuka Lampiran', getApiErrorMessage(err, err.message));
    } finally {
      setDownloading('');
    }
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      <View className="px-4 pb-5 pt-3">
        <Text className="text-xl font-extrabold text-white">Riwayat Service</Text>
        <Text className="mt-1 text-xs text-slate-400">
          Catatan perbaikan laptop dan dokumen service Anda
        </Text>
      </View>
      <ScrollView
        className="flex-1 rounded-t-3xl bg-slate-100"
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadRecords(true)} />
        }
      >
        {loading ? (
          <View className="items-center py-10">
            <ActivityIndicator color="#2563EB" />
            <Text className="mt-3 text-sm text-slate-500">Memuat riwayat service...</Text>
          </View>
        ) : error ? (
          <View className="items-center rounded-2xl border border-rose-200 bg-white p-5">
            <Text className="text-center text-sm text-rose-700">{error}</Text>
            <TouchableOpacity onPress={() => loadRecords()} className="mt-4 rounded-xl bg-blue-600 px-4 py-2.5">
              <Text className="text-sm font-bold text-white">Coba Lagi</Text>
            </TouchableOpacity>
          </View>
        ) : records.length === 0 ? (
          <View className="items-center rounded-2xl border border-slate-200 bg-white p-6">
            <Ionicons name="construct-outline" size={34} color="#64748B" />
            <Text className="mt-3 text-center text-sm font-bold text-slate-800">
              Belum Ada Riwayat Service
            </Text>
            <Text className="mt-1 text-center text-xs leading-5 text-slate-500">
              Catatan service laptop Anda akan muncul di sini setelah ditambahkan oleh admin.
            </Text>
          </View>
        ) : (
          records.map((record) => (
            <View key={record.id} className="mb-3 rounded-2xl border border-slate-200 bg-white p-4">
              <View className="mb-3 flex-row items-start justify-between">
                <View className="flex-1 pr-3">
                  <Text className="text-base font-extrabold text-slate-900">{record.merk_laptop}</Text>
                  <Text className="mt-1 text-xs text-slate-500">{formatDate(record.created_at)}</Text>
                </View>
                <Ionicons name="laptop-outline" size={22} color="#2563EB" />
              </View>
              {[
                ['Spesifikasi', record.spesifikasi],
                ['Keluhan Pelanggan', record.keluhan_pelanggan],
                ['Solusi', record.solusi],
              ].map(([label, value]) => (
                <View key={label} className="mb-3">
                  <Text className="mb-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                    {label}
                  </Text>
                  <Text className="text-sm leading-5 text-slate-800">{value}</Text>
                </View>
              ))}
              {(record.lampiran_tanda_terima || record.lampiran_invoice) && (
                <View className="mt-1 border-t border-slate-100 pt-3">
                  <Text className="mb-2 text-xs font-bold text-slate-700">Lampiran PDF</Text>
                  {record.lampiran_tanda_terima && (
                    <TouchableOpacity
                      disabled={downloading === `${record.id}-tanda-terima`}
                      onPress={() => handleDownload(record, 'tanda-terima', record.lampiran_tanda_terima)}
                      className="mb-2 flex-row items-center rounded-xl bg-blue-50 px-3 py-2.5"
                    >
                      <Ionicons name="document-text-outline" size={18} color="#2563EB" />
                      <Text className="ml-2 flex-1 text-xs font-bold text-blue-700">Tanda Terima — Buka / Unduh</Text>
                      {downloading === `${record.id}-tanda-terima` && <ActivityIndicator size="small" color="#2563EB" />}
                    </TouchableOpacity>
                  )}
                  {record.lampiran_invoice && (
                    <TouchableOpacity
                      disabled={downloading === `${record.id}-invoice`}
                      onPress={() => handleDownload(record, 'invoice', record.lampiran_invoice)}
                      className="flex-row items-center rounded-xl bg-blue-50 px-3 py-2.5"
                    >
                      <Ionicons name="document-text-outline" size={18} color="#2563EB" />
                      <Text className="ml-2 flex-1 text-xs font-bold text-blue-700">Invoice — Buka / Unduh</Text>
                      {downloading === `${record.id}-invoice` && <ActivityIndicator size="small" color="#2563EB" />}
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
