import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { getApiErrorMessage, resolveImageUrl } from '../../src/services/api';
import { formatDate } from '../../src/utils/format';
import { EmptyState } from '../../src/components/EmptyState';
import { ImagePreviewModal } from '../../src/components/ImagePreviewModal';

export default function ArticleDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { width: screenWidth } = useWindowDimensions();
  const galleryRef = useRef(null);

  const [article, setArticle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [failedIndices, setFailedIndices] = useState({});

  useEffect(() => {
    async function loadDetail() {
      setLoading(true);
      setErrorMsg('');
      setActivePhotoIndex(0);
      setFailedIndices({});
      try {
        const res = await api.get(`/articles/${id}`);
        setArticle(res.data?.data || null);
      } catch (err) {
        setErrorMsg(getApiErrorMessage(err, 'Gagal memuat artikel.'));
      } finally {
        setLoading(false);
      }
    }
    if (id) loadDetail();
  }, [id]);

  if (loading) {
    return (
      <View className="flex-1 bg-slate-100 items-center justify-center">
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  if (errorMsg || !article) {
    return (
      <View className="flex-1 bg-slate-100 justify-center">
        <EmptyState
          icon="alert-circle-outline"
          title="Artikel Tidak Tersedia"
          description={errorMsg || 'Data artikel tidak ditemukan.'}
          actionLabel="Kembali ke Artikel"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const images = article.fotos?.length
    ? article.fotos.map((photo) => resolveImageUrl(photo)).filter(Boolean)
    : article.gambar_url
      ? [resolveImageUrl(article.gambar_url)].filter(Boolean)
      : [];

  const handleGalleryScrollEnd = (event) => {
    const offsetX = event.nativeEvent.contentOffset?.x || 0;
    const index = Math.round(offsetX / screenWidth);
    if (index >= 0 && index < images.length) setActivePhotoIndex(index);
  };

  const handleSelectThumbnail = (index) => {
    setActivePhotoIndex(index);
    galleryRef.current?.scrollTo({ x: index * screenWidth, animated: true });
  };

  const handleImageError = (index) => {
    setFailedIndices((prev) => ({ ...prev, [index]: true }));
  };

  return (
    <View className="flex-1 bg-slate-100">
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View className="bg-white border-b border-slate-200">
          <View className="relative bg-slate-50 h-80 items-center justify-center">
            {images.length === 0 ? (
              <View className="items-center justify-center">
                <Ionicons name="newspaper-outline" size={72} color="#94A3B8" />
                <Text className="mt-2 text-slate-400 text-xs">Artikel tanpa foto</Text>
              </View>
            ) : (
              <ScrollView
                ref={galleryRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={handleGalleryScrollEnd}
                style={{ width: screenWidth, height: '100%' }}
              >
                {images.map((uri, index) => (
                  <TouchableOpacity
                    key={`${uri}-${index}`}
                    activeOpacity={0.92}
                    onPress={() => {
                      setActivePhotoIndex(index);
                      setPreviewVisible(true);
                    }}
                    style={{ width: screenWidth, height: '100%' }}
                    className="items-center justify-center bg-slate-50"
                  >
                    {failedIndices[index] ? (
                      <Ionicons name="newspaper-outline" size={72} color="#94A3B8" />
                    ) : (
                      <Image
                        source={{ uri }}
                        className="w-full h-full"
                        resizeMode="contain"
                        onError={() => handleImageError(index)}
                      />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            {images.length > 0 && (
              <View
                pointerEvents="none"
                className="absolute bottom-3 right-3 bg-slate-900/75 px-2.5 py-1 rounded-full flex-row items-center"
              >
                <Ionicons name="images-outline" size={12} color="#FFFFFF" />
                <Text className="text-white text-xs font-bold ml-1">
                  {activePhotoIndex + 1} / {images.length}
                </Text>
              </View>
            )}

            {images.length > 1 && (
              <View
                pointerEvents="none"
                className="absolute bottom-3 left-0 right-0 flex-row items-center justify-center gap-1.5"
              >
                {images.map((_, index) => (
                  <View
                    key={`article-dot-${index}`}
                    className={`h-2 rounded-full ${
                      index === activePhotoIndex ? 'w-5 bg-blue-600' : 'w-2 bg-slate-400/70'
                    }`}
                  />
                ))}
              </View>
            )}
          </View>

          {images.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 10, gap: 8 }}
            >
              {images.map((uri, index) => {
                const isActive = index === activePhotoIndex;
                return (
                  <TouchableOpacity
                    key={`article-thumb-${uri}-${index}`}
                    activeOpacity={0.85}
                    onPress={() => handleSelectThumbnail(index)}
                    className={`w-16 h-16 rounded-xl overflow-hidden bg-slate-50 border-2 ${
                      isActive ? 'border-blue-600' : 'border-slate-200'
                    }`}
                  >
                    {failedIndices[index] ? (
                      <View className="flex-1 items-center justify-center">
                        <Ionicons name="newspaper-outline" size={20} color="#94A3B8" />
                      </View>
                    ) : (
                      <Image
                        source={{ uri }}
                        className="w-full h-full"
                        resizeMode="cover"
                        onError={() => handleImageError(index)}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        <View className="bg-white p-4 border-b border-slate-200">
          <View className="flex-row items-center mb-2">
            <View className="bg-blue-100 px-3 py-1 rounded-full">
              <Text className="text-blue-800 text-xs font-bold">Artikel</Text>
            </View>
          </View>
          <Text className="text-slate-900 font-extrabold text-xl leading-7">
            {article.judul}
          </Text>
          <Text className="mt-2 text-slate-400 text-xs">
            {formatDate(article.created_at)}
          </Text>
          {article.ringkasan ? (
            <Text className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-slate-700 text-sm">
              {article.ringkasan}
            </Text>
          ) : null}
        </View>

        <View className="mt-3 bg-white p-4 border-y border-slate-200">
          <Text className="text-slate-900 font-bold text-base mb-2">Isi Artikel</Text>
          <Text className="text-slate-800 text-base leading-7">{article.isi}</Text>
        </View>
      </ScrollView>

      <ImagePreviewModal
        visible={previewVisible}
        imageUri={images[activePhotoIndex]}
        title={article.judul}
        onClose={() => setPreviewVisible(false)}
      />
    </View>
  );
}
