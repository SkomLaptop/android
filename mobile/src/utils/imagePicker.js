import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

export async function pickImageFromGallery({ aspect = [4, 3], allowsEditing = false } = {}) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    Alert.alert(
      'Izin Galeri Diperlukan',
      'Aktifkan izin akses galeri foto di pengaturan HP untuk memilih gambar.'
    );
    return null;
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing,
    aspect,
    quality: 0.8,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  return result.assets[0];
}

export async function pickMultipleImagesFromGallery({
  selectionLimit = 10,
  quality = 0.8,
} = {}) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    Alert.alert(
      'Izin Galeri Diperlukan',
      'Aktifkan izin akses galeri foto di pengaturan HP untuk memilih gambar.'
    );
    return [];
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    orderedSelection: true,
    selectionLimit,
    allowsEditing: false,
    quality,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return [];
  }

  return result.assets;
}

export function buildImageFormPart(asset, fallbackName = 'upload.jpg') {
  const uri = asset.uri;
  const filename = asset.fileName || uri.split('/').pop() || fallbackName;
  const lower = filename.toLowerCase();
  let mimeType = asset.mimeType || 'image/jpeg';
  if (!asset.mimeType) {
    if (lower.endsWith('.png')) mimeType = 'image/png';
    else if (lower.endsWith('.webp')) mimeType = 'image/webp';
  }
  return {
    uri,
    name: filename,
    type: mimeType,
  };
}
