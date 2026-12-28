import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ORDER_STATUS_META, KONSULTASI_STATUS_META } from '../utils/format';

export function StatusBadge({ status, type = 'order', size = 'sm' }) {
  const metaMap = type === 'konsultasi' ? KONSULTASI_STATUS_META : ORDER_STATUS_META;
  const meta = metaMap[status] || {
    label: status || '-',
    bgClass: 'bg-slate-100',
    textClass: 'text-slate-700',
    borderClass: 'border-slate-300',
    icon: 'information-circle-outline',
  };

  const paddingClass = size === 'sm' ? 'px-2.5 py-1' : 'px-3 py-1.5';
  const textSizeClass = size === 'sm' ? 'text-[11px]' : 'text-xs';

  return (
    <View
      className={`flex-row items-center rounded-full border ${meta.bgClass} ${meta.borderClass} ${paddingClass}`}
    >
      <Ionicons
        name={meta.icon}
        size={size === 'sm' ? 12 : 14}
        color="#1E293B"
        style={{ marginRight: 4 }}
      />
      <Text className={`font-semibold ${meta.textClass} ${textSizeClass}`}>
        {meta.label}
      </Text>
    </View>
  );
}
