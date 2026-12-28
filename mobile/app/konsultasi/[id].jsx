import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { resolveImageUrl, getApiErrorMessage } from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { getInitials, timeAgo, formatDate } from '../../src/utils/format';
import { RoleBadge } from '../../src/components/RoleBadge';
import { StatusBadge } from '../../src/components/StatusBadge';
import { ImagePreviewModal } from '../../src/components/ImagePreviewModal';

export default function KonsultasiDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const scrollRef = useRef(null);

  const [post, setPost] = useState(null);
  const [komentarText, setKomentarText] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [previewUri, setPreviewUri] = useState(null);

  const loadDetail = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await api.get(`/konsultasi/${id}`);
        setPost(res.data?.data || null);
      } catch (err) {
        if (!silent) Alert.alert('Gagal Memuat Diskusi', getApiErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useFocusEffect(
    useCallback(() => {
      loadDetail({ silent: Boolean(post) });
    }, [id])
  );

  const handleSendComment = async () => {
    if (!isAuthenticated) {
      Alert.alert(
        'Login Diperlukan',
        'Masuk ke akun terlebih dahulu untuk membalas diskusi ini.',
        [
          { text: 'Batal', style: 'cancel' },
          { text: 'Login', onPress: () => router.push('/login') },
        ]
      );
      return;
    }

    const isi = komentarText.trim();
    if (!isi) return;

    setSending(true);
    try {
      const res = await api.post(`/konsultasi/${id}/komentar`, {
        isi_komentar: isi,
      });
      const newComment = res.data?.data;
      setPost((prev) =>
        prev
          ? {
              ...prev,
              jumlah_komentar: (prev.komentar?.length || 0) + 1,
              komentar: [...(prev.komentar || []), newComment],
            }
          : prev
      );
      setKomentarText('');
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 150);
    } catch (err) {
      Alert.alert('Gagal Mengirim Komentar', getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!post) return;
    const nextStatus = post.status === 'terbuka' ? 'selesai' : 'terbuka';
    try {
      await api.put(`/konsultasi/${post.id}/status`, { status: nextStatus });
      setPost((prev) => (prev ? { ...prev, status: nextStatus } : prev));
    } catch (err) {
      Alert.alert('Gagal Mengubah Status', getApiErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <View className="flex-1 bg-slate-100 items-center justify-center">
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  if (!post) {
    return (
      <View className="flex-1 bg-slate-100 items-center justify-center p-6">
        <Text className="text-slate-700 font-bold text-base">
          Postingan tidak ditemukan.
        </Text>
      </View>
    );
  }

  const imageUri = resolveImageUrl(post.foto_url);
  const canToggleStatus = isAdmin || (user && user.id === post.user_id);
  const comments = post.komentar || [];

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 80}
      className="flex-1 bg-slate-100"
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ padding: 14, paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadDetail({ silent: true });
            }}
            colors={['#2563EB']}
          />
        }
      >
        {/* Kartu Pertanyaan Utama */}
        <View className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-4">
          <View className="flex-row items-center justify-between px-4 pt-4 pb-2.5">
            <View className="flex-row items-center flex-1 mr-2">
              <View
                className={`w-11 h-11 rounded-full items-center justify-center mr-3 ${
                  post.role === 'admin' ? 'bg-blue-600' : 'bg-slate-800'
                }`}
              >
                <Text className="text-white font-bold text-sm">
                  {getInitials(post.nama_lengkap)}
                </Text>
              </View>
              <View className="flex-1">
                <View className="flex-row items-center flex-wrap">
                  <Text className="text-slate-900 font-extrabold text-sm">
                    {post.nama_lengkap}
                  </Text>
                  <RoleBadge role={post.role} />
                </View>
                <Text className="text-slate-400 text-[11px] mt-0.5">
                  {formatDate(post.created_at)}
                </Text>
              </View>
            </View>
            <StatusBadge status={post.status} type="konsultasi" />
          </View>

          <View className="px-4 pb-3.5">
            <Text className="text-slate-900 font-extrabold text-base leading-6 mb-1.5">
              {post.judul}
            </Text>
            <Text className="text-slate-700 text-sm leading-6">
              {post.isi_pertanyaan}
            </Text>
          </View>

          {imageUri && (
            <TouchableOpacity activeOpacity={0.9} onPress={() => setPreviewUri(imageUri)}>
              <Image
                source={{ uri: imageUri }}
                className="w-full h-60 bg-slate-100"
                resizeMode="cover"
              />
            </TouchableOpacity>
          )}

          <View className="flex-row items-center justify-between px-4 py-2.5 border-t border-slate-100 bg-slate-50">
            <View className="flex-row items-center">
              <Ionicons name="chatbubbles-outline" size={16} color="#475569" />
              <Text className="text-slate-600 text-xs font-semibold ml-1.5">
                {comments.length} Balasan
              </Text>
            </View>

            {canToggleStatus && (
              <TouchableOpacity
                onPress={handleToggleStatus}
                className="bg-white border border-slate-300 px-3 py-1 rounded-lg"
              >
                <Text className="text-slate-700 text-[11px] font-bold">
                  {post.status === 'terbuka' ? 'Tandai Selesai' : 'Buka Kembali'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Daftar Komentar Berurutan */}
        <Text className="text-slate-700 font-extrabold text-xs uppercase tracking-wider px-1 mb-2.5">
          Balasan Diskusi ({comments.length})
        </Text>

        {comments.length === 0 ? (
          <View className="bg-white rounded-2xl border border-slate-200 p-6 items-center">
            <Ionicons name="chatbubble-outline" size={28} color="#94A3B8" />
            <Text className="text-slate-500 text-xs mt-2 text-center">
              Belum ada balasan. Tulis komentar pertama di bawah!
            </Text>
          </View>
        ) : (
          comments.map((comment) => {
            const commentIsAdmin = comment.role === 'admin';
            return (
              <View key={comment.id} className="flex-row items-start mb-3">
                <View
                  className={`w-9 h-9 rounded-full items-center justify-center mr-2.5 mt-0.5 ${
                    commentIsAdmin ? 'bg-blue-600' : 'bg-slate-700'
                  }`}
                >
                  <Text className="text-white font-bold text-[11px]">
                    {getInitials(comment.nama_lengkap)}
                  </Text>
                </View>

                <View
                  className={`flex-1 rounded-2xl px-3.5 py-2.5 border ${
                    commentIsAdmin
                      ? 'bg-blue-50 border-blue-300'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <View className="flex-row items-center flex-wrap mb-1">
                    <Text
                      className={`font-bold text-xs ${
                        commentIsAdmin ? 'text-blue-950' : 'text-slate-900'
                      }`}
                    >
                      {comment.nama_lengkap}
                    </Text>
                    {/* Badge khusus "Admin" jika role komentar = admin */}
                    <RoleBadge role={comment.role} />
                    <Text className="text-slate-400 text-[10px] ml-auto">
                      {timeAgo(comment.created_at)}
                    </Text>
                  </View>

                  <Text
                    className={`text-[13px] leading-5 ${
                      commentIsAdmin ? 'text-slate-800' : 'text-slate-700'
                    }`}
                  >
                    {comment.isi_komentar}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Input Balasan Komentar */}
      <View className="bg-white border-t border-slate-200 px-3 py-2.5 flex-row items-end">
        <TextInput
          value={komentarText}
          onChangeText={setKomentarText}
          placeholder={
            isAuthenticated
              ? isAdmin
                ? 'Tulis jawaban resmi sebagai Admin...'
                : 'Tulis balasan komentar...'
              : 'Login untuk ikut membalas...'
          }
          placeholderTextColor="#94A3B8"
          multiline
          maxLength={1000}
          className="flex-1 bg-slate-100 border border-slate-200 rounded-2xl px-3.5 py-2.5 text-slate-900 text-sm max-h-24 mr-2"
        />
        <TouchableOpacity
          disabled={sending || !komentarText.trim()}
          onPress={handleSendComment}
          className={`w-11 h-11 rounded-full items-center justify-center ${
            sending || !komentarText.trim() ? 'bg-blue-300' : 'bg-blue-600'
          }`}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="send" size={18} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>

      <ImagePreviewModal
        visible={Boolean(previewUri)}
        imageUri={previewUri}
        title={post.judul}
        onClose={() => setPreviewUri(null)}
      />
    </KeyboardAvoidingView>
  );
}
