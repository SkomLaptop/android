import React, { useState } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatRupiah } from '../utils/format';
import { resolveProductImages } from '../services/api';

export function ProductCard({ product, onPress, onAddToCart }) {
  const images = resolveProductImages(product);
  const stok = Number(product.stok || 0);
  const outOfStock = stok <= 0;

  const [carouselWidth, setCarouselWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedIndices, setFailedIndices] = useState({});

  const handleImageError = (idx) => {
    setFailedIndices((prev) => ({ ...prev, [idx]: true }));
  };

  const handleScrollEnd = (e) => {
    if (!carouselWidth) return;
    const offsetX = e.nativeEvent.contentOffset?.x || 0;
    const nextIdx = Math.round(offsetX / carouselWidth);
    if (nextIdx >= 0 && nextIdx < images.length) {
      setActiveIndex(nextIdx);
    }
  };

  const renderSlide = (uri, idx, slideWidth) => {
    const failed = failedIndices[idx];
    return (
      <Pressable
        key={`${uri}-${idx}`}
        onPress={onPress}
        style={{ width: slideWidth || '100%', height: '100%' }}
        className="items-center justify-center bg-slate-50"
      >
        {failed ? (
          <Ionicons name="laptop-outline" size={40} color="#94A3B8" />
        ) : (
          <Image
            source={{ uri }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="contain"
            onError={() => handleImageError(idx)}
          />
        )}
      </Pressable>
    );
  };

  return (
    <View
      className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-3"
      style={{ width: '48.2%' }}
    >
      {/* Area Foto Produk (mendukung swipe multi-foto) */}
      <View
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && w !== carouselWidth) setCarouselWidth(w);
        }}
        className="relative bg-slate-50 h-36 items-center justify-center border-b border-slate-100"
      >
        {images.length === 0 ? (
          <Pressable
            onPress={onPress}
            className="w-full h-full items-center justify-center"
          >
            <Ionicons name="laptop-outline" size={44} color="#94A3B8" />
          </Pressable>
        ) : images.length === 1 || carouselWidth === 0 ? (
          renderSlide(images[0], 0, carouselWidth)
        ) : (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            onMomentumScrollEnd={handleScrollEnd}
            style={{ width: '100%', height: '100%' }}
          >
            {images.map((uri, idx) => renderSlide(uri, idx, carouselWidth))}
          </ScrollView>
        )}

        <View
          pointerEvents="none"
          className="absolute top-2 left-2 bg-slate-900/80 px-2 py-0.5 rounded-md"
        >
          <Text className="text-white text-[10px] font-semibold">
            {product.kategori}
          </Text>
        </View>


        {images.length > 1 && (
          <View
            pointerEvents="none"
            className="absolute top-2 right-2 bg-slate-900/75 px-1.5 py-0.5 rounded-md flex-row items-center"
          >
            <Ionicons name="images-outline" size={10} color="#FFFFFF" />
            <Text className="text-white text-[10px] font-bold ml-0.5">
              {activeIndex + 1}/{images.length}
            </Text>
          </View>
        )}

        {images.length > 1 && (
          <View
            pointerEvents="none"
            className="absolute bottom-1.5 left-0 right-0 flex-row items-center justify-center gap-1"
          >
            {images.map((_, idx) => (
              <View
                key={`dot-${idx}`}
                className={`h-1.5 rounded-full ${
                  idx === activeIndex
                    ? 'w-3.5 bg-blue-600'
                    : 'w-1.5 bg-slate-400/70'
                }`}
              />
            ))}
          </View>
        )}

        {outOfStock && (
          <View
            pointerEvents="none"
            className="absolute inset-0 bg-slate-900/55 items-center justify-center"
          >
            <Text className="text-white font-bold text-xs tracking-wider">
              STOK HABIS
            </Text>
          </View>
        )}
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onPress}
        className="p-3 flex-1 justify-between"
      >
        <View>
          <Text
            numberOfLines={2}
            className="text-slate-900 font-bold text-[13px] leading-4 min-h-[32px]"
          >
            {product.nama_produk}
          </Text>

          <Text className="text-blue-600 font-extrabold text-sm mt-1.5">
            {formatRupiah(product.harga)}
          </Text>
        </View>

        <View className="flex-row items-center justify-between mt-2.5 pt-2 border-t border-slate-100">
          <Text
            className={`text-[11px] font-medium ${
              outOfStock ? 'text-rose-600' : 'text-slate-500'
            }`}
          >
            {outOfStock ? 'Habis' : `Stok: ${stok}`}
          </Text>

          <TouchableOpacity
            disabled={outOfStock}
            onPress={(e) => {
              e.stopPropagation();
              onAddToCart?.(product);
            }}
            className={`flex-row items-center px-2.5 py-1.5 rounded-lg ${
              outOfStock ? 'bg-slate-200' : 'bg-blue-600'
            }`}
          >
            <Ionicons
              name="cart-outline"
              size={13}
              color={outOfStock ? '#94A3B8' : '#FFFFFF'}
            />
            <Text
              className={`text-[11px] font-bold ml-1 ${
                outOfStock ? 'text-slate-400' : 'text-white'
              }`}
            >
              +Beli
            </Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </View>
  );
}
