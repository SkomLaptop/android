import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import RenderHTML from 'react-native-render-html';
import api, { getApiErrorMessage } from '../../src/services/api';
import { formatDate } from '../../src/utils/format';
import { EmptyState } from '../../src/components/EmptyState';

export default function RegulationDetailScreen() {
  const { jenis } = useLocalSearchParams();
  const { width } = useWindowDimensions();
  const [regulation, setRegulation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    async function loadRegulation() {
      setLoading(true);
      setErrorMessage('');
      try {
        const response = await api.get(`/regulations/${encodeURIComponent(String(jenis || ''))}`);
        setRegulation(response.data?.data || null);
      } catch (err) {
        setErrorMessage(getApiErrorMessage(err, 'Gagal memuat regulasi.'));
      } finally {
        setLoading(false);
      }
    }
    if (jenis) loadRegulation();
  }, [jenis]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100">
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }
  if (errorMessage || !regulation) {
    return (
      <View className="flex-1 justify-center bg-slate-100">
        <EmptyState
          icon="document-text-outline"
          title="Regulasi Tidak Tersedia"
          description={errorMessage || 'Regulasi tidak ditemukan.'}
        />
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-slate-100" contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-5">
        <Text className="text-2xl font-extrabold leading-8 text-slate-950">{regulation.nama}</Text>
        <Text className="mt-2 text-xs text-slate-400">
          Diperbarui {formatDate(regulation.tanggal_diperbarui)}
        </Text>
      </View>
      <View className="rounded-2xl border border-slate-200 bg-white p-5">
        <RenderHTML
          contentWidth={Math.max(width - 72, 1)}
          source={{ html: String(regulation.isi || '') }}
          tagsStyles={{
            p: { color: '#334155', fontSize: 15, lineHeight: 25, marginTop: 0, marginBottom: 14 },
            h2: { color: '#0F172A', fontSize: 20, fontWeight: '700', lineHeight: 28, marginTop: 18, marginBottom: 8 },
            h3: { color: '#0F172A', fontSize: 17, fontWeight: '700', lineHeight: 24, marginTop: 14, marginBottom: 6 },
            strong: { color: '#0F172A', fontWeight: '700' },
            b: { color: '#0F172A', fontWeight: '700' },
            ul: { marginBottom: 14, marginTop: 0, paddingLeft: 8 },
            ol: { marginBottom: 14, marginTop: 0, paddingLeft: 8 },
            li: { color: '#334155', fontSize: 15, lineHeight: 23, marginBottom: 5 },
            blockquote: {
              backgroundColor: '#EFF6FF',
              borderLeftColor: '#2563EB',
              borderLeftWidth: 3,
              marginVertical: 10,
              paddingHorizontal: 12,
              paddingVertical: 8,
            },
          }}
        />
      </View>
    </ScrollView>
  );
}
