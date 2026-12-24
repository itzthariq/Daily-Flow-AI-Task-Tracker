import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/AppContext';
import { RADIUS, SHADOWS } from '../lib/theme';

export const Toast: React.FC = () => {
  const { toast, colors } = useApp();
  if (!toast) return null;

  const iconName =
    toast.type === 'error'
      ? 'alert-circle'
      : toast.type === 'info'
      ? 'information-circle'
      : 'checkmark-circle';
  const accent =
    toast.type === 'error'
      ? colors.danger
      : toast.type === 'info'
      ? colors.blue
      : colors.success;

  return (
    <View style={styles.wrapper} pointerEvents="none">
      <View
        style={[
          styles.toast,
          SHADOWS.floating,
          {
            backgroundColor: colors.isDark ? '#20242E' : '#18181B',
            borderColor: colors.isDark ? '#2E3442' : '#27272A',
          },
        ]}
      >
        <Ionicons name={iconName as any} size={17} color={accent} />
        <Text style={styles.text}>{toast.message}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    bottom: 14,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 9999,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    maxWidth: 400,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
});
