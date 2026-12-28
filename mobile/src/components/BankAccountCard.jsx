import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';

export function BankAccountCard({ account }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(account.nomor_rekening);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      Alert.alert('Info Rekening', `${account.bank}: ${account.nomor_rekening}`);
    }
  };

  return (
    <View className="flex-row items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-3 mb-2">
      <View className="flex-1 mr-3">
        <View className="flex-row items-center">
          <View className="bg-blue-600 px-2 py-0.5 rounded-md mr-2">
            <Text className="text-white text-[11px] font-bold">{account.bank}</Text>
          </View>
          <Text className="text-slate-500 text-xs">Kode: {account.kode_bank}</Text>
        </View>
        <Text className="text-slate-900 font-extrabold text-base mt-1 tracking-wider">
          {account.nomor_rekening}
        </Text>
        <Text className="text-slate-600 text-xs">a.n. {account.atas_nama}</Text>
      </View>

      <TouchableOpacity
        onPress={handleCopy}
        className={`flex-row items-center px-3 py-2 rounded-lg border ${
          copied
            ? 'bg-emerald-50 border-emerald-300'
            : 'bg-white border-slate-300'
        }`}
      >
        <Ionicons
          name={copied ? 'checkmark-outline' : 'copy-outline'}
          size={14}
          color={copied ? '#059669' : '#334155'}
        />
        <Text
          className={`text-xs font-bold ml-1 ${
            copied ? 'text-emerald-700' : 'text-slate-700'
          }`}
        >
          {copied ? 'Disalin' : 'Salin'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}
