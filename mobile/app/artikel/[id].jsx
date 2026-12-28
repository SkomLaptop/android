import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import api, { getApiErrorMessage, resolveImageUrl } from '../../src/services/api';
import { formatDate } from '../../src/utils/format';

export default function ArticleDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    api.get(`/articles/${id}`)
      .then((res) => setArticle(res.data?.data || null))
      .catch((err) => setErrorMsg(getApiErrorMessage(err, 'Gagal memuat artikel.')))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      <View className="h-14 flex-row items-center px-3">
        <TouchableOpacity onPress={() => router.back()} className="p-2">
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <Text className="ml-2 text-white font-bold">Artikel</Text>
      </View>
      {loading ? (
        <View className="flex-1 items-center justify-center bg-slate-100">
          <ActivityIndicator size="large" color="#2563EB" />
        </View>
      ) : errorMsg ? (
        <View className="flex-1 items-center justify-center bg-slate-100 px-6">
          <Text className="text-center text-slate-600">{errorMsg}</Text>
        </View>
      ) : (
        <ScrollView className="flex-1 bg-white" contentContainerStyle={{ paddingBottom: 40 }}>
          {(article?.fotos?.length || article?.gambar_url) ? (
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} className="h-56">
              {(article.fotos?.length ? article.fotos : [article.gambar_url]).map((photo, index) => (
                <Image
                  key={`${photo}-${index}`}
                  source={{ uri: resolveImageUrl(photo) }}
                  className="h-56 w-[360px]"
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          ) : null}
          <View className="p-5">
            <Text className="text-slate-900 text-2xl font-extrabold">{article?.judul}</Text>
            <Text className="mt-2 text-slate-400 text-xs">{formatDate(article?.created_at)}</Text>
            {article?.ringkasan ? (
              <Text className="mt-4 rounded-xl bg-blue-50 p-3 text-slate-700 text-sm">{article.ringkasan}</Text>
            ) : null}
            <Text className="mt-5 text-slate-800 text-base leading-7">{article?.isi}</Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
