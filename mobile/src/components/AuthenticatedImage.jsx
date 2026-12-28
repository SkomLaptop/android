import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { getServerUrl } from '../services/api';

const pendingDownloads = new Map();

async function getCachedPhotoUri(uri, ownerId, cacheNamespace, headers) {
  if (!FileSystem.cacheDirectory) throw new Error('Penyimpanan cache foto tidak tersedia.');
  const filename = (uri.split('/').pop() || 'photo').split('?')[0].replace(/[^\w.-]/g, '_');
  const host = new URL(uri).host.replace(/[^\w.-]/g, '_');
  const namespace = cacheNamespace.replace(/[^\w.-]/g, '_');
  const destination = `${FileSystem.cacheDirectory}${namespace}-${host}-${ownerId}-${filename}`;
  if (pendingDownloads.has(destination)) return pendingDownloads.get(destination);

  const pending = (async () => {
    const cachedFile = await FileSystem.getInfoAsync(destination);
    if (cachedFile.exists && cachedFile.size > 0) return destination;
    if (cachedFile.exists) {
      await FileSystem.deleteAsync(destination, { idempotent: true });
    }

    const result = await FileSystem.downloadAsync(uri, destination, { headers });
    if (result.status < 200 || result.status >= 300) {
      throw new Error(`Permintaan foto gagal (${result.status}).`);
    }
    return result.uri;
  })();
  pendingDownloads.set(destination, pending);
  try {
    return await pending;
  } finally {
    pendingDownloads.delete(destination);
  }
}

export function AuthenticatedImage({
  uri,
  token,
  ownerId,
  pathPrefix,
  cacheNamespace,
  className = '',
  resizeMode = 'cover',
  onPress,
}) {
  const [cachedUri, setCachedUri] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let webObjectUrl = null;
    setCachedUri(null);
    setError(false);

    async function loadPhoto() {
      try {
        if (!uri || !token) throw new Error('URL foto atau sesi login tidak tersedia.');
        const imageUrl = new URL(uri);
        const serverUrl = new URL(getServerUrl());
        if (
          imageUrl.origin !== serverUrl.origin ||
          !imageUrl.pathname.startsWith(pathPrefix)
        ) {
          throw new Error('URL foto privat tidak valid.');
        }
        const headers = { Authorization: `Bearer ${token}` };

        if (Platform.OS === 'web') {
          const response = await fetch(uri, { headers });
          if (!response.ok) throw new Error(`Permintaan foto gagal (${response.status}).`);
          webObjectUrl = URL.createObjectURL(await response.blob());
          if (active) setCachedUri(webObjectUrl);
          else URL.revokeObjectURL(webObjectUrl);
          return;
        }

        if (!ownerId || !cacheNamespace) throw new Error('Identitas pemilik foto tidak diketahui.');
        const downloadedUri = await getCachedPhotoUri(uri, ownerId, cacheNamespace, headers);
        if (active) setCachedUri(downloadedUri);
      } catch (loadError) {
        console.error('Gagal memuat foto privat:', loadError);
        if (active) setError(true);
      }
    }

    loadPhoto();
    return () => {
      active = false;
      if (webObjectUrl) URL.revokeObjectURL(webObjectUrl);
    };
  }, [uri, token, ownerId, pathPrefix, cacheNamespace]);

  const image = cachedUri ? (
    <Image
      source={{ uri: cachedUri }}
      className="h-full w-full"
      resizeMode={resizeMode}
      onError={() => {
        setCachedUri(null);
        setError(true);
      }}
    />
  ) : error ? (
    <Text className="px-3 text-center text-xs text-slate-500">Foto tidak dapat dimuat.</Text>
  ) : (
    <ActivityIndicator size="small" color="#2563EB" />
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={() => cachedUri && onPress(cachedUri)}
        disabled={!cachedUri}
        className={`${className} items-center justify-center bg-slate-100`}
      >
        {image}
      </TouchableOpacity>
    );
  }

  return <View className={`${className} items-center justify-center bg-slate-100`}>{image}</View>;
}
