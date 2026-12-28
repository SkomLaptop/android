import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Image,
  RefreshControl,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { getApiErrorMessage, resolveImageUrl } from '../../src/services/api';
import { formatDate } from '../../src/utils/format';
import { EmptyState } from '../../src/components/EmptyState';

export default function ArticlesScreen() {
  const router = useRouter();
  const [articles, setArticles] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchArticles = useCallback(async ({ silent = false, query = search } = {}) => {
    if (!silent) setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.get('/articles', {
        params: query.trim() ? { search: query.trim() } : {},
      });
      setArticles(res.data?.data || []);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal memuat artikel.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      fetchArticles({ silent: articles.length > 0 });
    }, [])
  );

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      <View className="bg-slate-900 px-4 pb-4 pt-3">
        <Text className="text-white text-xl font-extrabold">Artikel SkomLaptop</Text>
        <Text className="text-slate-400 text-xs mt-1">Tips, rekomendasi, dan informasi teknologi</Text>
        <View className="mt-3 flex-row items-center rounded-xl bg-white px-3 h-11">
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={() => fetchArticles({ query: search })}
            placeholder="Cari artikel..."
            placeholderTextColor="#94A3B8"
            className="ml-2 flex-1 text-sm text-slate-900"
          />
        </View>
      </View>

      <View className="flex-1 rounded-t-3xl bg-slate-100 overflow-hidden">
        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#2563EB" />
          </View>
        ) : errorMsg ? (
          <EmptyState icon="cloud-offline-outline" title="Artikel Tidak Dapat Dimuat" description={errorMsg} actionLabel="Coba Lagi" onAction={() => fetchArticles()} />
        ) : (
          <FlatList
            data={articles}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  fetchArticles({ silent: true });
                }}
                colors={['#2563EB']}
              />
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                onPress={() => router.push(`/artikel/${item.id}`)}
                className="mb-3 overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                {(item.fotos?.[0] || item.gambar_url) ? (
                  <Image
                    source={{ uri: resolveImageUrl(item.fotos?.[0] || item.gambar_url) }}
                    className="h-44 w-full bg-slate-100"
                    resizeMode="cover"
                  />
                ) : null}
                <View className="p-4">
                  <Text className="text-slate-900 text-base font-extrabold">{item.judul}</Text>
                  {item.ringkasan ? (
                    <Text className="mt-1.5 text-slate-600 text-sm" numberOfLines={3}>
                      {item.ringkasan}
                    </Text>
                  ) : null}
                  <Text className="mt-2 text-slate-400 text-[11px]">{formatDate(item.created_at)}</Text>
                </View>
              </TouchableOpacity>
            )}
            ListEmptyComponent={
              <EmptyState
                icon="newspaper-outline"
                title="Belum Ada Artikel"
                description="Artikel yang dipublikasikan akan tampil di sini."
              />
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}
