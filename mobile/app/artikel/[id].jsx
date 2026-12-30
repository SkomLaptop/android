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
import RenderHTML from 'react-native-render-html';
import api, { getApiErrorMessage, resolveImageUrl } from '../../src/services/api';
import { formatDate } from '../../src/utils/format';
import { EmptyState } from '../../src/components/EmptyState';
import { ImagePreviewModal } from '../../src/components/ImagePreviewModal';

export default function ArticleDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { width: screenWidth } = useWindowDimensions();
  const galleryWidth = Math.max(screenWidth - 34, 1);
  const articleContentWidth = Math.max(screenWidth - 74, 1);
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
    const index = Math.round(offsetX / galleryWidth);
    if (index >= 0 && index < images.length) setActivePhotoIndex(index);
  };

  const handleSelectThumbnail = (index) => {
    setActivePhotoIndex(index);
    galleryRef.current?.scrollTo({ x: index * galleryWidth, animated: true });
  };

  const handleImageError = (index) => {
    setFailedIndices((prev) => ({ ...prev, [index]: true }));
  };

  const articleHtml = String(article.isi || '').replace(
    /(<img\b[^>]*\bsrc=)(["'])(\/uploads\/articles\/[^"']+)\2/gi,
    (_match, prefix, quote, imagePath) => `${prefix}${quote}${resolveImageUrl(imagePath)}${quote}`
  );

  return (
    <View className="flex-1 bg-slate-100">
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View className="mx-4 mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <View className="relative h-64 items-center justify-center bg-slate-50">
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
                style={{ width: galleryWidth, height: '100%' }}
              >
                {images.map((uri, index) => (
                  <TouchableOpacity
                    key={`${uri}-${index}`}
                    activeOpacity={0.92}
                    onPress={() => {
                      setActivePhotoIndex(index);
                      setPreviewVisible(true);
                    }}
                    style={{ width: galleryWidth, height: '100%' }}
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

        <View className="mx-4 mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <View className="mb-3 flex-row items-center justify-between">
            <View className="flex-row items-center rounded-full bg-blue-50 px-3 py-1.5">
              <Ionicons name="newspaper-outline" size={13} color="#1D4ED8" />
              <Text className="ml-1.5 text-xs font-bold text-blue-800">Artikel</Text>
            </View>
            <Text className="text-xs text-slate-400">{formatDate(article.created_at)}</Text>
          </View>
          <Text className="text-slate-950 text-2xl font-extrabold leading-8">
            {article.judul}
          </Text>
          {article.ringkasan ? (
            <Text className="mt-4 rounded-2xl border-l-4 border-blue-500 bg-blue-50 p-4 text-sm leading-6 text-slate-700">
              {article.ringkasan}
            </Text>
          ) : null}
        </View>

        <View className="mx-4 mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <View className="mb-4 flex-row items-center">
            <View className="mr-2 h-8 w-8 items-center justify-center rounded-xl bg-blue-50">
              <Ionicons name="book-outline" size={17} color="#2563EB" />
            </View>
            <Text className="text-base font-extrabold text-slate-900">Isi Artikel</Text>
          </View>
          <RenderHTML
            contentWidth={articleContentWidth}
            source={{ html: articleHtml }}
            tagsStyles={{
              p: {
                color: '#334155',
                fontSize: 16,
                lineHeight: 28,
                marginTop: 0,
                marginBottom: 16,
              },
              h2: {
                color: '#0F172A',
                fontSize: 22,
                fontWeight: '700',
                lineHeight: 30,
                marginTop: 20,
                marginBottom: 10,
              },
              h3: {
                color: '#0F172A',
                fontSize: 18,
                fontWeight: '700',
                lineHeight: 26,
                marginTop: 16,
                marginBottom: 8,
              },
              strong: { color: '#0F172A', fontWeight: '700' },
              b: { color: '#0F172A', fontWeight: '700' },
              blockquote: {
                backgroundColor: '#EFF6FF',
                borderLeftColor: '#2563EB',
                borderLeftWidth: 3,
                color: '#334155',
                marginLeft: 0,
                marginRight: 0,
                marginVertical: 12,
                alignSelf: 'stretch',
                paddingHorizontal: 12,
                paddingVertical: 8,
              },
              ul: { marginBottom: 16, marginTop: 0, paddingLeft: 8 },
              ol: { marginBottom: 16, marginTop: 0, paddingLeft: 8 },
              li: { color: '#334155', fontSize: 16, lineHeight: 26, marginBottom: 5 },
              img: { borderRadius: 14, marginVertical: 12 },
            }}
          />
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
