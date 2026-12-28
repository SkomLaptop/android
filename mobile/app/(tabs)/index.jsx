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
import { formatRupiah } from '../../src/utils/format';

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
        const merged = Array.from(new Set(['Semua', ...DEFAULT_CATEGORIES.slice(1), ...serverCats]));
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

  useFocusEffect(
    useCallback(() => {
      fetchProducts({ silent: products.length > 0 });
      fetchPromos();
    }, [selectedCategory, sortBy])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    fetchProducts({ silent: true });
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

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-slate-900">
      {/* Header Brand */}
      <View className="bg-slate-900 px-4 pt-2 pb-4">
        <View className="flex-row items-center justify-between mb-3">
          <View>
            <View className="flex-row items-center">
              <View className="bg-blue-600 p-1.5 rounded-lg mr-2">
                <Ionicons name="laptop" size={18} color="#FFFFFF" />
              </View>
              <Text className="text-white text-xl font-extrabold tracking-tight">
                Skom<Text className="text-blue-400">Laptop</Text>
              </Text>
            </View>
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
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12, gap: 10 }}
            className="bg-slate-100"
          >
            {promos.map((promo) => (
              <View
                key={promo.id}
                className="w-72 rounded-2xl border border-amber-200 bg-amber-50 p-3"
              >
                {promo.gambar_url ? (
                  <Image
                    source={{ uri: resolveImageUrl(promo.gambar_url) }}
                    className="w-full h-28 rounded-xl mb-2"
                    resizeMode="cover"
                  />
                ) : null}
                <Text className="text-slate-900 font-extrabold text-sm">{promo.nama}</Text>
                {promo.diskon_persen > 0 && (
                  <Text className="text-amber-700 font-bold text-xs mt-1">
                    Diskon {promo.diskon_persen}% 
                  </Text>
                )}
                {promo.diskon_nominal > 0 && (
                  <Text className="text-amber-700 font-bold text-xs mt-1">
                    Potongan {formatRupiah(promo.diskon_nominal)}
                  </Text>
                )}
                {promo.deskripsi ? (
                  <Text className="text-slate-600 text-xs mt-1" numberOfLines={2}>
                    {promo.deskripsi}
                  </Text>
                ) : null}
              </View>
            ))}
          </ScrollView>
        )}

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
