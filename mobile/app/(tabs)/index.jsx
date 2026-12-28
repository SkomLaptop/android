import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Image,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import api, { getApiErrorMessage, resolveImageUrl } from '../../src/services/api';
import { useCart } from '../../src/context/CartContext';
import { useAuth } from '../../src/context/AuthContext';
import { DEFAULT_CATEGORIES } from '../../src/utils/format';
import { ProductCard } from '../../src/components/ProductCard';
import { EmptyState } from '../../src/components/EmptyState';

export default function CatalogScreen() {
  const router = useRouter();
  const { addToCart, totalItems } = useCart();
  const { user, isAdmin } = useAuth();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('terbaru');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [promos, setPromos] = useState([]);
  const [selectedPromo, setSelectedPromo] = useState(null);
  const [storeProfile, setStoreProfile] = useState(null);

  const fetchProducts = useCallback(
    async ({ silent = false, search = searchQuery, kategori = selectedCategory, sort = sortBy } = {}) => {
      if (!silent) setLoading(true);
      setErrorMsg('');
      try {
        const params = {};
        if (search.trim()) params.search = search.trim();
        if (kategori && kategori !== 'Semua') params.kategori = kategori;
        if (sort) params.sort = sort;

        const res = await api.get('/products', { params });
        setProducts(res.data?.data || []);

        const serverCats = res.data?.categories || [];
        let dynamicCats = [];
        try {
          const catRes = await api.get('/categories');
          dynamicCats = catRes.data?.categories || catRes.data?.data?.map((item) => item.nama) || [];
        } catch {
          dynamicCats = [];
        }
        const merged = Array.from(new Set(['Semua', ...DEFAULT_CATEGORIES.slice(1), ...dynamicCats, ...serverCats]));
        setCategories(merged);
      } catch (err) {
        setErrorMsg(getApiErrorMessage(err, 'Gagal memuat katalog produk.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [searchQuery, selectedCategory, sortBy]
  );

  const fetchPromos = useCallback(async () => {
    try {
      const res = await api.get('/promos');
      setPromos(res.data?.data || []);
    } catch {
      setPromos([]);
    }
  }, []);

  const fetchStoreProfile = useCallback(async () => {
    try {
      const res = await api.get('/store-profile');
      setStoreProfile(res.data?.data || null);
    } catch (err) {
      setStoreProfile(null);
      console.error('Gagal memuat profil toko:', err);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchProducts({ silent: products.length > 0 });
      fetchPromos();
      fetchStoreProfile();
    }, [selectedCategory, sortBy, fetchStoreProfile])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    fetchProducts({ silent: true });
    fetchPromos();
  };

  const handleSearchSubmit = () => {
    fetchProducts();
  };

  const handleAddToCart = (product) => {
    addToCart(product, 1);
    Alert.alert(
      'Ditambahkan ke Keranjang',
      `"${product.nama_produk}" berhasil masuk ke keranjang belanja.`,
      [
        { text: 'Lanjut Belanja', style: 'cancel' },
        { text: 'Lihat Keranjang', onPress: () => router.push('/(tabs)/cart') },
      ]
    );
  };

  const formatPromoDate = (value) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      {/* Header Brand */}
      <View className="bg-slate-900 px-4 pt-2 pb-4">
        <View className="flex-row items-center justify-between mb-3">
          <View>
            <TouchableOpacity
              onPress={() => router.push('/store-profile')}
              className="flex-row items-center"
              accessibilityLabel="Lihat Profil Toko SkomLaptop"
            >
              {storeProfile?.primary_photo_url ? (
                <Image
                  source={{ uri: resolveImageUrl(storeProfile.primary_photo_url) }}
                  className="mr-2 h-9 w-9 rounded-lg bg-white"
                  resizeMode="cover"
                />
              ) : (
                <View className="mr-2 rounded-lg bg-blue-600 p-1.5">
                  <Ionicons name="laptop" size={18} color="#FFFFFF" />
                </View>
              )}
              <Text className="text-xl font-extrabold tracking-tight text-white">
                Skom<Text className="text-blue-400">Laptop</Text>
              </Text>
            </TouchableOpacity>
            <Text className="text-slate-400 text-xs mt-0.5">
              {user
                ? `Halo, ${user.nama_lengkap.split(' ')[0]}! Cari laptop terbaikmu`
                : 'Laptop Bergaransi • Konsultasi Langsung Teknisi'}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => router.push('/(tabs)/cart')}
            className="relative bg-slate-800 border border-slate-700 p-2.5 rounded-xl"
          >
            <Ionicons name="cart-outline" size={20} color="#FFFFFF" />
            {totalItems > 0 && (
              <View className="absolute -top-1.5 -right-1.5 bg-rose-600 rounded-full min-w-[18px] h-[18px] items-center justify-center px-1">
                <Text className="text-white text-[10px] font-bold">{totalItems}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Search bar */}
        <View className="flex-row items-center bg-white rounded-xl px-3 h-11">
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
            placeholder="Cari ASUS ROG, MacBook, ThinkPad..."
            placeholderTextColor="#94A3B8"
            className="flex-1 ml-2 text-slate-900 text-sm"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearchQuery('');
                fetchProducts({ search: '' });
              }}
              className="mr-1"
            >
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={handleSearchSubmit}
            className="bg-blue-600 px-3 py-1.5 rounded-lg ml-1"
          >
            <Text className="text-white text-xs font-bold">Cari</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Body Area */}
      <View className="flex-1 bg-slate-100 rounded-t-3xl overflow-hidden">
        {/* Category Pills */}
        <View className="bg-white border-b border-slate-200 pt-3 pb-2.5">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16 }}
          >
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => {
                    setSelectedCategory(cat);
                    fetchProducts({ kategori: cat });
                  }}
                  className={`mr-2 px-4 py-1.5 rounded-full border ${
                    active
                      ? 'bg-slate-900 border-slate-900'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active ? 'text-white' : 'text-slate-700'
                    }`}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Sort Row */}
          <View className="flex-row items-center justify-between px-4 mt-2.5">
            <Text className="text-slate-500 text-xs font-medium">
              {products.length} produk tersedia
            </Text>
            <View className="flex-row items-center">
              {[
                { key: 'terbaru', label: 'Terbaru' },
                { key: 'termurah', label: 'Termurah' },
                { key: 'termahal', label: 'Termahal' },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  onPress={() => setSortBy(opt.key)}
                  className={`ml-1.5 px-2.5 py-1 rounded-md ${
                    sortBy === opt.key ? 'bg-blue-100' : 'bg-transparent'
                  }`}
                >
                  <Text
                    className={`text-[11px] font-semibold ${
                      sortBy === opt.key ? 'text-blue-700' : 'text-slate-500'
                    }`}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        {promos.length > 0 && (
          <View className="border-b border-slate-200 bg-white pt-3 pb-3">
            <View className="flex-row items-center justify-between px-4 mb-2">
              <View className="flex-row items-center">
                <View className="mr-2 h-7 w-7 items-center justify-center rounded-lg bg-rose-100">
                  <Ionicons name="pricetag" size={15} color="#E11D48" />
                </View>
                <Text className="text-slate-900 text-sm font-extrabold">Promo Aktif</Text>
              </View>
              <Text className="text-rose-600 text-[11px] font-bold">{promos.length} promo</Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}
            >
              {promos.map((promo) => {
                const discountText = Number(promo.diskon_persen) > 0
                  ? `Diskon ${promo.diskon_persen}%`
                  : Number(promo.diskon_nominal) > 0
                    ? `Potongan Rp ${Number(promo.diskon_nominal).toLocaleString('id-ID')}`
                    : 'Promo spesial';
                return (
                  <TouchableOpacity
                    key={promo.id}
                    activeOpacity={0.85}
                    onPress={() => setSelectedPromo(promo)}
                    className="w-44 overflow-hidden rounded-2xl border border-rose-200 bg-white"
                  >
                    {promo.gambar_url ? (
                      <Image
                        source={{ uri: resolveImageUrl(promo.gambar_url) }}
                        className="h-16 w-full bg-slate-100"
                        resizeMode="cover"
                      />
                    ) : (
                      <View className="h-16 items-center justify-center bg-rose-50">
                        <Ionicons name="pricetag-outline" size={34} color="#E11D48" />
                      </View>
                    )}
                    <View className="p-2">
                      <View className="flex-row items-center justify-between">
                        <Text className="flex-1 mr-2 text-slate-900 text-sm font-extrabold" numberOfLines={1}>
                          {promo.nama}
                        </Text>
                        <View className="rounded-full bg-rose-600 px-2 py-1">
                          <Text className="text-white text-[9px] font-extrabold">PROMO</Text>
                        </View>
                      </View>
                      <Text className="mt-1 text-rose-700 text-[10px] font-bold">{discountText}</Text>
                      {promo.deskripsi ? (
                        <Text className="mt-1 text-slate-600 text-[10px]" numberOfLines={1}>
                          {promo.deskripsi}
                        </Text>
                      ) : null}
                      {promo.ketentuan ? (
                        <Text className="mt-1 text-slate-500 text-[9px]" numberOfLines={2}>
                          Ketentuan: {promo.ketentuan}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        <Modal
          visible={selectedPromo !== null}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedPromo(null)}
        >
          {selectedPromo ? (
            <View className="flex-1 items-center justify-center bg-slate-950/60 px-5">
              <TouchableOpacity
                activeOpacity={1}
                onPress={() => setSelectedPromo(null)}
                className="absolute inset-0"
              />
              <View className="max-h-[82%] w-full overflow-hidden rounded-3xl bg-white">
                {selectedPromo.gambar_url ? (
                  <Image
                    source={{ uri: resolveImageUrl(selectedPromo.gambar_url) }}
                    className="h-44 w-full bg-slate-100"
                    resizeMode="cover"
                  />
                ) : (
                  <View className="h-32 items-center justify-center bg-rose-50">
                    <Ionicons name="pricetag-outline" size={48} color="#E11D48" />
                  </View>
                )}

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ padding: 20, paddingBottom: 16 }}
                >
                  <View className="flex-row items-start justify-between">
                    <View className="mr-3 flex-1">
                      <Text className="text-slate-900 text-xl font-extrabold">
                        {selectedPromo.nama}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setSelectedPromo(null)}
                      className="h-9 w-9 items-center justify-center rounded-full bg-slate-100"
                    >
                      <Ionicons name="close" size={20} color="#334155" />
                    </TouchableOpacity>
                  </View>

                  <View className="mt-4 rounded-2xl bg-rose-50 px-4 py-3">
                    <Text className="text-[11px] font-bold text-rose-600">Penawaran</Text>
                    <Text className="mt-1 text-lg font-extrabold text-rose-700">
                      {Number(selectedPromo.diskon_persen) > 0
                        ? `Diskon ${selectedPromo.diskon_persen}%`
                        : Number(selectedPromo.diskon_nominal) > 0
                          ? `Potongan Rp ${Number(selectedPromo.diskon_nominal).toLocaleString('id-ID')}`
                          : 'Promo spesial'}
                    </Text>
                  </View>

                  {selectedPromo.deskripsi ? (
                    <View className="mt-4">
                      <Text className="text-xs font-bold text-slate-500">Deskripsi Promo</Text>
                      <Text className="mt-1 text-sm leading-5 text-slate-700">
                        {selectedPromo.deskripsi}
                      </Text>
                    </View>
                  ) : null}

                  {selectedPromo.ketentuan ? (
                    <View className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                      <Text className="text-xs font-bold text-amber-700">Ketentuan Promo</Text>
                      <Text className="mt-1 text-sm leading-5 text-slate-700">
                        {selectedPromo.ketentuan}
                      </Text>
                    </View>
                  ) : null}

                  <View className="mt-4 rounded-2xl border border-slate-200 px-4 py-3">
                    <View className="flex-row items-center">
                      <Ionicons name="calendar-outline" size={16} color="#64748B" />
                      <Text className="ml-2 text-xs font-bold text-slate-600">Periode Promo</Text>
                    </View>
                    <Text className="mt-2 text-sm text-slate-700">
                      Mulai: {formatPromoDate(selectedPromo.mulai_pada) || 'Tanpa tanggal mulai'}
                    </Text>
                    <Text className="mt-1 text-sm text-slate-700">
                      Berakhir: {formatPromoDate(selectedPromo.berakhir_pada) || 'Tanpa tanggal berakhir'}
                    </Text>
                  </View>

                </ScrollView>
              </View>
            </View>
          ) : null}
        </Modal>

        {loading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#2563EB" />
            <Text className="text-slate-500 text-sm mt-3">Memuat katalog laptop...</Text>
          </View>
        ) : errorMsg ? (
          <EmptyState
            icon="cloud-offline-outline"
            title="Gagal Memuat Katalog"
            description={errorMsg}
            actionLabel="Coba Lagi"
            onAction={() => fetchProducts()}
          />
        ) : (
          <FlatList
            data={products}
            keyExtractor={(item) => String(item.id)}
            numColumns={2}
            columnWrapperStyle={{ justifyContent: 'space-between' }}
            contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#2563EB']} />
            }
            renderItem={({ item }) => (
              <ProductCard
                product={item}
                onPress={() => router.push(`/product/${item.id}`)}
                onAddToCart={handleAddToCart}
              />
            )}
            ListEmptyComponent={
              <EmptyState
                icon="search-outline"
                title="Produk Tidak Ditemukan"
                description="Coba kata kunci lain atau pilih kategori 'Semua'."
                actionLabel="Reset Filter"
                onAction={() => {
                  setSearchQuery('');
                  setSelectedCategory('Semua');
                  fetchProducts({ search: '', kategori: 'Semua' });
                }}
              />
            }
          />
        )}

        {/* Admin Floating Add Product Button */}
        {isAdmin && (
          <TouchableOpacity
            onPress={() => router.push('/admin/add-product')}
            activeOpacity={0.9}
            className="absolute bottom-5 right-5 bg-blue-600 flex-row items-center px-4 py-3.5 rounded-full shadow-lg"
            style={{ elevation: 6 }}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
            <Text className="text-white font-bold text-sm ml-1">Tambah Produk</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}
