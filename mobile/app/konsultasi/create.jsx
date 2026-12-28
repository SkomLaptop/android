import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { getApiErrorMessage } from '../../src/services/api';
import { pickImageFromGallery, buildImageFormPart } from '../../src/utils/imagePicker';

export default function CreateKonsultasiScreen() {
  const router = useRouter();

  const [judul, setJudul] = useState('');
  const [isiPertanyaan, setIsiPertanyaan] = useState('');
  const [fotoAsset, setFotoAsset] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handlePickPhoto = async () => {
    const asset = await pickImageFromGallery({ allowsEditing: false });
    if (asset) setFotoAsset(asset);
  };

  const handleSubmit = async () => {
    if (!judul.trim() || !isiPertanyaan.trim()) {
      Alert.alert(
        'Form Belum Lengkap',
        'Judul dan isi pertanyaan wajib diisi sebelum memposting.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('judul', judul.trim());
      formData.append('isi_pertanyaan', isiPertanyaan.trim());
      if (fotoAsset) {
        formData.append('foto', buildImageFormPart(fotoAsset, 'konsultasi.jpg'));
      }

      const res = await api.post('/konsultasi', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const created = res.data?.data;
      Alert.alert('Berhasil Diposting', 'Pertanyaan Anda kini tampil di Forum Konsultasi.');
      if (created?.id) {
        router.replace(`/konsultasi/${created.id}`);
      } else {
        router.back();
      }
    } catch (err) {
      Alert.alert('Gagal Memposting', getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-slate-100"
    >
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View className="bg-white rounded-2xl border border-slate-200 p-4">
          <Text className="text-slate-700 text-xs font-bold mb-1.5">
            Judul Pertanyaan *
          </Text>
          <TextInput
            value={judul}
            onChangeText={setJudul}
            placeholder="Contoh: Rekomendasi laptop desain grafis budget 15 juta?"
            placeholderTextColor="#94A3B8"
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-slate-900 text-sm mb-4"
          />

          <Text className="text-slate-700 text-xs font-bold mb-1.5">
            Detail Pertanyaan *
          </Text>
          <TextInput
            value={isiPertanyaan}
            onChangeText={setIsiPertanyaan}
            multiline
            numberOfLines={6}
            textAlignVertical="top"
            placeholder="Ceritakan kebutuhan penggunaan, budget, atau kendala laptop Anda secara jelas..."
            placeholderTextColor="#94A3B8"
            className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-slate-900 text-sm min-h-[140px] mb-4"
          />

          {/* Lampiran Foto Opsional */}
          <Text className="text-slate-700 text-xs font-bold mb-1.5">
            Lampiran Foto (Opsional)
          </Text>

          {fotoAsset ? (
            <View className="relative mb-4">
              <Image
                source={{ uri: fotoAsset.uri }}
                className="w-full h-52 rounded-xl bg-slate-100"
                resizeMode="cover"
              />
              <TouchableOpacity
                onPress={() => setFotoAsset(null)}
                className="absolute top-2.5 right-2.5 bg-slate-900/75 p-2 rounded-full"
              >
                <Ionicons name="close" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={handlePickPhoto}
              className="border border-dashed border-slate-300 bg-slate-50 rounded-xl py-6 items-center justify-center mb-4"
            >
              <Ionicons name="image-outline" size={28} color="#2563EB" />
              <Text className="text-blue-600 font-bold text-xs mt-1.5">
                Pilih Foto dari Galeri
              </Text>
              <Text className="text-slate-400 text-[11px] mt-0.5">
                JPG, PNG, atau WEBP (maks. 5 MB)
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            disabled={submitting}
            onPress={handleSubmit}
            className={`rounded-xl py-3.5 items-center flex-row justify-center ${
              submitting ? 'bg-blue-400' : 'bg-blue-600'
            }`}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="paper-plane-outline" size={18} color="#FFFFFF" />
                <Text className="text-white font-bold text-base ml-2">
                  Posting Pertanyaan
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
