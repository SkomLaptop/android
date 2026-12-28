import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export function RoleBadge({ role, showMember = false }) {
  if (role === 'admin') {
    return (
      <View className="flex-row items-center bg-blue-600 px-2 py-0.5 rounded-full ml-1.5">
        <Ionicons name="shield-checkmark" size={11} color="#FFFFFF" />
        <Text className="text-white text-[10px] font-bold ml-1 tracking-wide">
          Admin
        </Text>
      </View>
    );
  }

  if (showMember) {
    return (
      <View className="flex-row items-center bg-slate-200 px-2 py-0.5 rounded-full ml-1.5">
        <Text className="text-slate-700 text-[10px] font-semibold">Member</Text>
      </View>
    );
  }

  return null;
}
