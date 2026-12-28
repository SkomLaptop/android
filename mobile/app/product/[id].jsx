import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, {
  resolveProductImages,
  getApiErrorMessage,
} from '../../src/services/api';
import { useCart } from '../../src/context/CartContext';
import { formatRupiah } from '../../src/utils/format';
import { EmptyState } from '../../src/components/EmptyState';
import { ImagePreviewModal } from '../../src/components/ImagePreviewModal';

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { addToCart } = useCart();
  const { width: screenWidth } = useWindowDimensions();
  const galleryRef = useRef(null);

  const [product, setProduct] = useState(null);
  const [qty, setQty] = useState(1);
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
        const res = await api.get(`/products/${id}`);
        setProduct(res.data?.data || null);
      } catch (err) {
        setErrorMsg(getApiErrorMessage(err, 'Gagal memuat detail produk.'));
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

  if (errorMsg || !product) {
    return (
      <View className="flex-1 bg-slate-100 justify-center">
        <EmptyState
          icon="alert-circle-outline"
          title="Produk Tidak Tersedia"
          description={errorMsg || 'Data produk tidak ditemukan.'}
          actionLabel="Kembali ke Katalog"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const images = resolveProductImages(product);
  const stok = Number(product.stok || 0);
  const outOfStock = stok <= 0;

  const handleGalleryScrollEnd = (e) => {
    const offsetX = e.nativeEvent.contentOffset?.x || 0;
    const idx = Math.round(offsetX / screenWidth);
    if (idx >= 0 && idx < images.length) {
      setActivePhotoIndex(idx);
    }
  };

  const handleSelectThumbnail = (idx) => {
    setActivePhotoIndex(idx);
    galleryRef.current?.scrollTo({ x: idx * screenWidth, animated: true });
  };

  const handleImageError = (idx) => {
    setFailedIndices((prev) => ({ ...prev, [idx]: true }));
  };

  const handleAdd = (goToCart = false) => {
    addToCart(product, qty);
    if (goToCart) {
      router.push('/(tabs)/cart');
    } else {
      Alert.alert(
        'Masuk Keranjang',
        `${qty}x "${product.nama_produk}" telah ditambahkan ke keranjang.`,
        [
          { text: 'OK', style: 'cancel' },
          { text: 'Buka Keranjang', onPress: () => router.push('/(tabs)/cart') },
        ]
      );
    }
  };

  return (
    <View className="flex-1 bg-slate-100">
      <ScrollView contentContainerStyle={{ paddingBottom: 110 }}>
        {/* Galeri Foto Produk */}
        <View className="bg-white border-b border-slate-200">
          <View className="relative bg-slate-50 h-80 items-center justify-center">
            {images.length === 0 ? (
              <Ionicons name="laptop-outline" size={76} color="#94A3B8" />
            ) : (
              <ScrollView
                ref={galleryRef}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={handleGalleryScrollEnd}
                style={{ width: screenWidth, height: '100%' }}
              >
                {images.map((uri, idx) => (
                  <TouchableOpacity
                    key={`${uri}-${idx}`}
                    activeOpacity={0.92}
                    onPress={() => {
                      setActivePhotoIndex(idx);
                      setPreviewVisible(true);
                    }}
                    style={{ width: screenWidth, height: '100%' }}
                    className="items-center justify-center bg-slate-50"
                  >
                    {failedIndices[idx] ? (
                      <Ionicons name="laptop-outline" size={72} color="#94A3B8" />
                    ) : (
                      <Image
                        source={{ uri }}
                        className="w-full h-full"
                        resizeMode="contain"
                        onError={() => handleImageError(idx)}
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
                {images.map((_, idx) => (
                  <View
                    key={`dot-${idx}`}
                    className={`h-2 rounded-full ${
                      idx === activePhotoIndex
                        ? 'w-5 bg-blue-600'
                        : 'w-2 bg-slate-400/70'
                    }`}
                  />
                ))}
              </View>
            )}
          </View>

          {/* Strip Thumbnail jika foto lebih dari 1 */}
          {images.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingVertical: 10,
                gap: 8,
              }}
            >
              {images.map((uri, idx) => {
                const isActive = idx === activePhotoIndex;
                return (
                  <TouchableOpacity
                    key={`thumb-${uri}-${idx}`}
                    activeOpacity={0.85}
                    onPress={() => handleSelectThumbnail(idx)}
                    className={`w-16 h-16 rounded-xl overflow-hidden bg-slate-50 border-2 ${
                      isActive ? 'border-blue-600' : 'border-slate-200'
                    }`}
                  >
                    {failedIndices[idx] ? (
                      <View className="flex-1 items-center justify-center">
                        <Ionicons name="laptop-outline" size={20} color="#94A3B8" />
                      </View>
                    ) : (
                      <Image
                        source={{ uri }}
                        className="w-full h-full"
                        resizeMode="cover"
                        onError={() => handleImageError(idx)}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Info Utama */}
        <View className="bg-white p-4 border-b border-slate-200">
          <View className="flex-row items-center justify-between mb-2">
            <View className="bg-blue-100 px-3 py-1 rounded-full">
              <Text className="text-blue-800 text-xs font-bold">{product.kategori}</Text>
            </View>
            <View
              className={`px-3 py-1 rounded-full ${
                outOfStock ? 'bg-rose-100' : 'bg-emerald-100'
              }`}
            >
              <Text
                className={`text-xs font-bold ${
                  outOfStock ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {outOfStock ? 'Stok Habis' : `Stok tersedia: ${stok}`}
              </Text>
            </View>
          </View>

          <Text className="text-slate-900 font-extrabold text-xl leading-7">
            {product.nama_produk}
          </Text>
          <Text className="text-blue-600 font-extrabold text-2xl mt-2">
            {formatRupiah(product.harga)}
          </Text>
        </View>

        {/* Pilih Jumlah */}
        {!outOfStock && (
          <View className="bg-white p-4 mt-3 border-y border-slate-200 flex-row items-center justify-between">
            <Text className="text-slate-800 font-bold text-sm">Jumlah Pembelian</Text>
            <View className="flex-row items-center border border-slate-200 rounded-xl bg-slate-50">
              <TouchableOpacity
                onPress={() => setQty((q) => Math.max(1, q - 1))}
                className="px-3.5 py-2"
              >
                <Ionicons name="remove" size={18} color="#0F172A" />
              </TouchableOpacity>
              <Text className="px-4 text-slate-900 font-extrabold text-base">{qty}</Text>
              <TouchableOpacity
                onPress={() => setQty((q) => Math.min(stok, q + 1))}
                className="px-3.5 py-2"
              >
                <Ionicons name="add" size={18} color="#0F172A" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Spesifikasi & Deskripsi */}
        <View className="bg-white p-4 mt-3 border-y border-slate-200">
          <Text className="text-slate-900 font-bold text-sm mb-2">
            Spesifikasi & Deskripsi
          </Text>
          <Text className="text-slate-600 text-sm leading-6">
            {product.deskripsi || 'Belum ada deskripsi rinci untuk produk ini.'}
          </Text>
        </View>

        {/* Shortcut Tanya Konsultasi */}
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/konsultasi')}
          className="bg-sky-50 border border-sky-200 rounded-2xl p-4 mx-4 mt-4 flex-row items-center"
        >
          <View className="bg-sky-600 p-2.5 rounded-xl mr-3">
            <Ionicons name="chatbubbles-outline" size={20} color="#FFFFFF" />
          </View>
          <View className="flex-1">
            <Text className="text-sky-900 font-bold text-sm">
              Masih ragu dengan spesifikasi?
            </Text>
            <Text className="text-sky-700 text-xs mt-0.5">
              Tanyakan langsung di Forum Konsultasi SkomLaptop.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#0284C7" />
        </TouchableOpacity>
      </ScrollView>

      {/* Modal Pratinjau Foto Layar Penuh */}
      <ImagePreviewModal
        visible={previewVisible}
        images={images}
        initialIndex={activePhotoIndex}
        title={product.nama_produk}
        onClose={() => setPreviewVisible(false)}
      />

      {/* Bottom Sticky CTA */}
      <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-4 py-3 flex-row gap-3">
        <TouchableOpacity
          disabled={outOfStock}
          onPress={() => handleAdd(false)}
          className={`flex-1 py-3.5 rounded-xl border flex-row items-center justify-center ${
            outOfStock ? 'border-slate-200 bg-slate-100' : 'border-blue-600 bg-blue-50'
          }`}
        >
          <Ionicons
            name="cart-outline"
            size={18}
            color={outOfStock ? '#94A3B8' : '#2563EB'}
          />
          <Text
            className={`font-bold text-sm ml-1.5 ${
              outOfStock ? 'text-slate-400' : 'text-blue-700'
            }`}
          >
            + Keranjang
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          disabled={outOfStock}
          onPress={() => handleAdd(true)}
          className={`flex-1 py-3.5 rounded-xl flex-row items-center justify-center ${
            outOfStock ? 'bg-slate-300' : 'bg-blue-600'
          }`}
        >
          <Text className="text-white font-bold text-sm">Beli Sekarang</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
