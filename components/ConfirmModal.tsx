import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/AppContext';
import { RADIUS, SHADOWS } from '../lib/theme';

export const ConfirmModal: React.FC = () => {
  const { confirmState, closeConfirm, colors } = useApp();
  if (!confirmState) return null;

  const isDestructive = confirmState.destructive !== false;

  return (
    <Modal
      visible={!!confirmState}
      transparent
      animationType="fade"
      onRequestClose={closeConfirm}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View
          style={[
            styles.card,
            SHADOWS.md,
            {
              backgroundColor: colors.glassSurfaceStrong,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.header}>
            <View
              style={[
                styles.iconWrap,
                {
                  backgroundColor: isDestructive
                    ? colors.dangerLight
                    : colors.primaryLight,
                },
              ]}
            >
              <Ionicons
                name={isDestructive ? 'trash-outline' : 'help-circle-outline'}
                size={20}
                color={isDestructive ? colors.danger : colors.primary}
              />
            </View>
            <Text style={[styles.title, { color: colors.text }]}>
              {confirmState.title}
            </Text>
          </View>
          <Text style={[styles.message, { color: colors.textSecondary }]}>
            {confirmState.message}
          </Text>
          <View style={styles.actions}>
            <TouchableOpacity
              style={[
                styles.cancelBtn,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceMuted,
                },
              ]}
              onPress={closeConfirm}
              activeOpacity={0.75}
            >
              <Text style={[styles.cancelText, { color: colors.textSecondary }]}>
                Cancel
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.confirmBtn,
                {
                  backgroundColor: isDestructive
                    ? colors.danger
                    : colors.primary,
                },
              ]}
              onPress={() => {
                const fn = confirmState.onConfirm;
                closeConfirm();
                fn();
              }}
              activeOpacity={0.85}
            >
              <Text style={[styles.confirmText, { color: colors.white }]}>
                {confirmState.confirmText || 'Confirm'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16.5,
    fontWeight: '700',
    flex: 1,
    letterSpacing: -0.2,
  },
  message: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 6,
  },
  cancelBtn: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  cancelText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  confirmBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  confirmText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
