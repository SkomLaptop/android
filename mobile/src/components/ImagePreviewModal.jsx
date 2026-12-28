import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Image,
  TouchableOpacity,
  Text,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export function ImagePreviewModal({
  visible,
  imageUri,
  images,
  initialIndex = 0,
  title = 'Pratinjau Foto',
  getImageHeaders,
  onClose,
}) {
  const { width } = useWindowDimensions();
  const scrollRef = useRef(null);

  const list =
    Array.isArray(images) && images.length > 0
      ? images.filter(Boolean)
      : imageUri
        ? [imageUri]
        : [];

  const safeInitial =
    initialIndex >= 0 && initialIndex < list.length ? initialIndex : 0;
  const [activeIndex, setActiveIndex] = useState(safeInitial);

  useEffect(() => {
    if (visible && list.length > 0) {
      setActiveIndex(safeInitial);
      const timer = setTimeout(() => {
        scrollRef.current?.scrollTo({
          x: safeInitial * width,
          animated: false,
        });
      }, 20);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [visible, safeInitial, width, list.length]);

  if (list.length === 0) return null;

  const handleScrollEnd = (e) => {
    const offsetX = e.nativeEvent.contentOffset?.x || 0;
    const idx = Math.round(offsetX / width);
    if (idx >= 0 && idx < list.length) {
      setActiveIndex(idx);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/95 justify-between">
        <View className="flex-row items-center justify-between px-4 pt-12 pb-3">
          <View className="flex-1 mr-3">
            <Text className="text-white font-bold text-base" numberOfLines={1}>
              {title}
            </Text>
            {list.length > 1 && (
              <Text className="text-slate-300 text-xs mt-0.5">
                Foto {activeIndex + 1} dari {list.length}
              </Text>
            )}
          </View>
          <TouchableOpacity
            onPress={onClose}
            className="bg-white/15 p-2 rounded-full"
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {list.length === 1 ? (
          <View className="flex-1 items-center justify-center px-3 pb-10">
            <Image
              source={{ uri: list[0], headers: getImageHeaders?.(list[0]) }}
              className="w-full h-full"
              resizeMode="contain"
            />
          </View>
        ) : (
          <View className="flex-1 justify-center pb-6">
            <ScrollView
              ref={scrollRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleScrollEnd}
            >
              {list.map((uri, idx) => (
                <View
                  key={`${uri}-${idx}`}
                  style={{ width }}
                  className="flex-1 items-center justify-center px-3"
                >
                  <Image
                    source={{ uri, headers: getImageHeaders?.(uri) }}
                    className="w-full h-full"
                    resizeMode="contain"
                  />
                </View>
              ))}
            </ScrollView>

            <View className="flex-row items-center justify-center mt-3 mb-4 gap-1.5">
              {list.map((_, idx) => (
                <View
                  key={`dot-${idx}`}
                  className={`h-2 rounded-full ${
                    idx === activeIndex ? 'w-5 bg-white' : 'w-2 bg-white/40'
                  }`}
                />
              ))}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}
