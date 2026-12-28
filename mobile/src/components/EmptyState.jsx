import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export function EmptyState({
  icon = 'cube-outline',
  title = 'Belum ada data',
  description = '',
  actionLabel,
  onAction,
}) {
  return (
    <View className="items-center justify-center px-8 py-14">
      <View className="w-16 h-16 rounded-2xl bg-slate-200 items-center justify-center mb-4">
        <Ionicons name={icon} size={32} color="#64748B" />
      </View>
      <Text className="text-slate-800 font-bold text-base text-center">{title}</Text>
      {description ? (
        <Text className="text-slate-500 text-sm text-center mt-1.5 leading-5">
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <TouchableOpacity
          onPress={onAction}
          className="mt-5 bg-blue-600 px-5 py-2.5 rounded-xl"
        >
          <Text className="text-white font-bold text-sm">{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
