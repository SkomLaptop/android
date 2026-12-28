import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import api, { getApiErrorMessage, resolveImageUrl } from '../src/services/api';
import { ImagePreviewModal } from '../src/components/ImagePreviewModal';

const SOCIAL_LINKS = [
  { key: 'linkedin_url', label: 'LinkedIn', icon: 'logo-linkedin', color: '#0A66C2' },
  { key: 'facebook_url', label: 'Facebook', icon: 'logo-facebook', color: '#1877F2' },
  { key: 'google_review_url', label: 'Google Review', icon: 'star', color: '#F59E0B' },
];

export default function StoreProfileScreen() {
  const { width } = useWindowDimensions();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [galleryPreviewIndex, setGalleryPreviewIndex] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setErrorMessage('');
      api.get('/store-profile')
        .then((res) => {
          if (active) setProfile(res.data?.data || null);
        })
        .catch((err) => {
          if (active) setErrorMessage(getApiErrorMessage(err, 'Gagal memuat Profil Toko.'));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [])
  );

  const handleOpenLink = async (url) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Link Tidak Dapat Dibuka', 'Pastikan link Profil Toko valid.');
    }
  };

  const handleOpenWhatsapp = (number) => {
    let digits = String(number || '').replace(/\D/g, '');
    if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
    else if (digits.startsWith('8')) digits = `62${digits}`;
    if (digits.length < 8 || digits.length > 15) {
      Alert.alert('Nomor WhatsApp Tidak Valid', 'Periksa kembali nomor WhatsApp pada Profil Toko.');
      return;
    }
    handleOpenLink(`https://wa.me/${digits}`);
  };

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100">
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100 p-6">
        <Text className="text-center text-sm text-slate-600">
          {errorMessage || 'Profil Toko belum tersedia.'}
        </Text>
      </View>
    );
  }

  const photos = Array.isArray(profile.photos) ? profile.photos : [];
  const primaryPhoto = photos.find((photo) => Number(photo.is_primary)) || photos[0] || null;
  const galleryPhotos = photos.filter((photo) => photo !== primaryPhoto);
  const links = SOCIAL_LINKS.filter((item) => profile[item.key]);
  const thumbnailSize = Math.floor((width - 80) / 3);

  return (
    <View className="flex-1 bg-slate-100">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
      <View className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {primaryPhoto ? (
          <Image
            source={{ uri: resolveImageUrl(primaryPhoto.foto_url) }}
            className="h-64 w-full bg-slate-200"
            resizeMode="cover"
          />
        ) : (
          <View className="h-48 items-center justify-center bg-slate-200">
            <Ionicons name="storefront-outline" size={52} color="#64748B" />
          </View>
        )}
        <View className="p-4">
          <Text className="text-xl font-extrabold text-slate-900">SkomLaptop</Text>
          <Text className="mt-2 text-sm leading-6 text-slate-600">
            {profile.deskripsi || 'Informasi Profil Toko belum ditambahkan.'}
          </Text>
          {profile.alamat ? (
            <View className="mt-3 flex-row items-start border-t border-slate-100 pt-3">
              <Ionicons name="location-outline" size={18} color="#2563EB" />
              <Text className="ml-2 flex-1 text-sm leading-5 text-slate-700">{profile.alamat}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {galleryPhotos.length > 0 ? (
        <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
          <Text className="text-sm font-extrabold text-slate-900">Galeri Foto</Text>
          <Text className="mb-3 mt-1 text-xs text-slate-500">Ketuk thumbnail untuk melihat foto.</Text>
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {galleryPhotos.map((photo, index) => (
              <TouchableOpacity
                key={photo.id || photo.foto_url}
                onPress={() => setGalleryPreviewIndex(index)}
                accessibilityLabel={`Lihat foto galeri ${index + 1}`}
                style={{ width: thumbnailSize, height: thumbnailSize }}
                className="overflow-hidden rounded-xl bg-slate-100"
              >
                <Image
                  source={{ uri: resolveImageUrl(photo.foto_url) }}
                  className="h-full w-full"
                  resizeMode="cover"
                />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : null}

      {profile.no_whatsapp ? (
        <TouchableOpacity
          onPress={() => handleOpenWhatsapp(profile.no_whatsapp)}
          className="mb-4 flex-row items-center rounded-2xl border border-emerald-200 bg-white p-4"
        >
          <Ionicons name="logo-whatsapp" size={22} color="#059669" />
          <View className="ml-3 flex-1">
            <Text className="text-sm font-extrabold text-slate-900">WhatsApp Toko</Text>
            <Text className="mt-0.5 text-xs text-slate-600">{profile.no_whatsapp}</Text>
          </View>
          <Ionicons name="open-outline" size={17} color="#64748B" />
        </TouchableOpacity>
      ) : null}

      {links.length > 0 ? (
        <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
          <Text className="mb-3 text-sm font-extrabold text-slate-900">Temukan Kami</Text>
          {links.map((item) => (
            <TouchableOpacity
              key={item.key}
              onPress={() => handleOpenLink(profile[item.key])}
              className="mb-2 flex-row items-center rounded-xl bg-slate-50 p-3"
            >
              <Ionicons name={item.icon} size={20} color={item.color} />
              <Text className="ml-3 flex-1 text-sm font-semibold text-slate-800">{item.label}</Text>
              <Ionicons name="open-outline" size={17} color="#64748B" />
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <View className="rounded-2xl border border-slate-200 bg-white p-4">
        <Text className="mb-3 text-sm font-extrabold text-slate-900">Sertifikasi</Text>
        {profile.certifications?.length ? (
          profile.certifications.map((item) => (
            <View key={item.id || `${item.nama}-${item.urutan}`} className="mb-3 rounded-xl bg-slate-50 p-3">
              <View className="flex-row items-start">
                <Ionicons name="ribbon-outline" size={19} color="#2563EB" />
                <View className="ml-2 flex-1">
                  <Text className="text-sm font-bold text-slate-900">{item.nama}</Text>
                  <Text className="mt-1 text-xs leading-5 text-slate-600">{item.deskripsi}</Text>
                </View>
              </View>
            </View>
          ))
        ) : (
          <Text className="text-xs text-slate-500">Belum ada sertifikasi yang ditambahkan.</Text>
        )}
      </View>
      </ScrollView>
      <ImagePreviewModal
        visible={galleryPreviewIndex !== null}
        images={galleryPhotos.map((photo) => resolveImageUrl(photo.foto_url))}
        initialIndex={galleryPreviewIndex ?? 0}
        title="Galeri Profil Toko"
        onClose={() => setGalleryPreviewIndex(null)}
      />
    </View>
  );
}
