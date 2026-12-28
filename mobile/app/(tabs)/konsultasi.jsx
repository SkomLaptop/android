import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, {
  resolveKonsultasiImageUrl,
  getApiErrorMessage,
} from '../../src/services/api';
import { useAuth } from '../../src/context/AuthContext';
import { getInitials, timeAgo } from '../../src/utils/format';
import { RoleBadge } from '../../src/components/RoleBadge';
import { StatusBadge } from '../../src/components/StatusBadge';
import { EmptyState } from '../../src/components/EmptyState';
import { AuthenticatedImage } from '../../src/components/AuthenticatedImage';

export default function KonsultasiFeedScreen() {
  const router = useRouter();
  const { user, token, isAuthenticated } = useAuth();

  const [posts, setPosts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('semua');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPosts = useCallback(
    async ({ silent = false, status = statusFilter } = {}) => {
      if (!isAuthenticated) {
        setPosts([]);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const params = status !== 'semua' ? { status } : {};
        const res = await api.get('/konsultasi', { params });
        setPosts(res.data?.data || []);
      } catch (err) {
        if (!silent) {
          Alert.alert('Gagal Memuat Forum', getApiErrorMessage(err));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAuthenticated, statusFilter]
  );

  useFocusEffect(
    useCallback(() => {
      fetchPosts();
    }, [fetchPosts])
  );

  const handleOpenComposer = () => {
    if (!isAuthenticated) {
      Alert.alert(
        'Login Diperlukan',
        'Silakan login untuk melihat atau membuat diskusi konsultasi.',
        [
          { text: 'Batal', style: 'cancel' },
          { text: 'Login', onPress: () => router.push('/login') },
        ]
      );
      return;
    }
    router.push('/konsultasi/create');
  };

  const renderPostCard = ({ item }) => {
    const imgUri = resolveKonsultasiImageUrl(item.foto_url);
    const authorIsAdmin = item.role === 'admin';

    return (
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={() => router.push(`/konsultasi/${item.id}`)}
        className="bg-white rounded-2xl border border-slate-200 mb-3 overflow-hidden"
      >
        {/* Header Feed ala Facebook */}
        <View className="flex-row items-center justify-between px-4 pt-3.5 pb-2">
          <View className="flex-row items-center flex-1 mr-2">
            <View
              className={`w-10 h-10 rounded-full items-center justify-center mr-2.5 ${
                authorIsAdmin ? 'bg-blue-600' : 'bg-slate-800'
              }`}
            >
              <Text className="text-white font-bold text-xs">
                {getInitials(item.nama_lengkap)}
              </Text>
            </View>
            <View className="flex-1">
              <View className="flex-row items-center flex-wrap">
                <Text className="text-slate-900 font-bold text-sm" numberOfLines={1}>
                  {item.nama_lengkap}
                </Text>
                <RoleBadge role={item.role} />
              </View>
              <Text className="text-slate-400 text-[11px] mt-0.5">
                {timeAgo(item.created_at)}
              </Text>
            </View>
          </View>

          <StatusBadge status={item.status} type="konsultasi" />
        </View>

        {/* Isi Pertanyaan */}
        <View className="px-4 pb-3">
          <Text className="text-slate-900 font-extrabold text-[15px] leading-5 mb-1">
            {item.judul}
          </Text>
          <Text numberOfLines={4} className="text-slate-600 text-[13px] leading-5">
            {item.isi_pertanyaan}
          </Text>
        </View>

        {/* Lampiran Foto */}
        {imgUri && (
          <AuthenticatedImage
            uri={imgUri}
            token={token}
            ownerId={item.user_id}
            pathPrefix="/uploads/konsultasi/"
            cacheNamespace="consultation"
            className="h-52 w-full"
          />
        )}

        {/* Footer Feed (Jumlah Komentar & Tombol Balas) */}
        <View className="flex-row items-center justify-between px-4 py-2.5 border-t border-slate-100 bg-slate-50/60">
          <View className="flex-row items-center">
            <Ionicons name="chatbubble-outline" size={16} color="#475569" />
            <Text className="text-slate-600 text-xs font-semibold ml-1.5">
              {item.jumlah_komentar} Balasan
            </Text>
          </View>

          <View className="flex-row items-center">
            <Text className="text-blue-600 text-xs font-bold mr-1">
              Lihat & Balas
            </Text>
            <Ionicons name="chevron-forward" size={14} color="#2563EB" />
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      <View className="bg-slate-900 px-4 pt-3 pb-4 flex-row items-center justify-between">
        <View>
          <Text className="text-white text-xl font-extrabold">Forum Konsultasi</Text>
          <Text className="text-slate-400 text-xs mt-0.5">
            Diskusi pribadi bersama Admin
          </Text>
        </View>
        <TouchableOpacity
          onPress={handleOpenComposer}
          className="bg-blue-600 px-3.5 py-2 rounded-xl flex-row items-center"
        >
          <Ionicons name="create-outline" size={16} color="#FFFFFF" />
          <Text className="text-white font-bold text-xs ml-1">Tanya</Text>
        </TouchableOpacity>
      </View>

      <View className="flex-1 bg-slate-100 rounded-t-3xl overflow-hidden">
        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#2563EB" />
            <Text className="text-slate-500 text-sm mt-3">Memuat diskusi terbaru...</Text>
          </View>
        ) : (
          <FlatList
            data={posts}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  fetchPosts({ silent: true });
                }}
                colors={['#2563EB']}
              />
            }
            ListHeaderComponent={
              <View className="mb-3">
                {/* Composer prompt ala Facebook */}
                <TouchableOpacity
                  onPress={handleOpenComposer}
                  activeOpacity={0.85}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 flex-row items-center mb-3"
                >
                  <View className="w-10 h-10 rounded-full bg-blue-100 items-center justify-center mr-3">
                    {user ? (
                      <Text className="text-blue-700 font-bold text-xs">
                        {getInitials(user.nama_lengkap)}
                      </Text>
                    ) : (
                      <Ionicons name="person-outline" size={18} color="#2563EB" />
                    )}
                  </View>
                  <View className="flex-1 bg-slate-100 rounded-full px-4 py-2.5 mr-2">
                    <Text className="text-slate-500 text-xs">
                      Bingung pilih laptop atau ada kendala teknis?
                    </Text>
                  </View>
                  <Ionicons name="image-outline" size={22} color="#059669" />
                </TouchableOpacity>

                {/* Filter status diskusi */}
                <View className="flex-row items-center">
                  {[
                    { key: 'semua', label: 'Semua' },
                    { key: 'terbuka', label: 'Terbuka' },
                    { key: 'selesai', label: 'Selesai' },
                  ].map((tab) => {
                    const active = statusFilter === tab.key;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        onPress={() => {
                          setStatusFilter(tab.key);
                          fetchPosts({ status: tab.key });
                        }}
                        className={`mr-2 px-4 py-1.5 rounded-full border ${
                          active
                            ? 'bg-slate-900 border-slate-900'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            active ? 'text-white' : 'text-slate-600'
                          }`}
                        >
                          {tab.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            }
            renderItem={renderPostCard}
            ListEmptyComponent={
              <EmptyState
                icon="chatbubbles-outline"
                title={isAuthenticated ? 'Belum Ada Diskusi' : 'Login untuk Melihat Diskusi'}
                description={
                  isAuthenticated
                    ? 'Ajukan pertanyaan untuk berdiskusi langsung dengan Admin.'
                    : 'Diskusi konsultasi hanya dapat dilihat setelah login.'
                }
                actionLabel={isAuthenticated ? 'Tulis Pertanyaan' : 'Login'}
                onAction={handleOpenComposer}
              />
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}
