import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  addDaysISO,
  getMonthGrid,
  getTodayISO,
  parseISODate,
} from '../lib/dateUtils';
import { useApp } from '../lib/AppContext';
import { RADIUS, SHADOWS } from '../lib/theme';

interface DatePickerModalProps {
  visible: boolean;
  value: string;
  title?: string;
  allowClear?: boolean;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const DatePickerModal: React.FC<DatePickerModalProps> = ({
  visible,
  value,
  title = 'Select Date',
  allowClear = false,
  onSelect,
  onClose,
}) => {
  const { colors } = useApp();
  const initialDate = parseISODate(value || getTodayISO());
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    if (visible) {
      const d = parseISODate(value || getTodayISO());
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  }, [visible, value]);

  if (!visible) return null;

  const today = getTodayISO();
  const grid = getMonthGrid(viewYear, viewMonth);
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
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
            <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.quickRow}>
            {[
              { label: 'Today', iso: today },
              { label: 'Tomorrow', iso: addDaysISO(today, 1) },
              { label: '+3 Days', iso: addDaysISO(today, 3) },
              { label: '+1 Week', iso: addDaysISO(today, 7) },
            ].map((q) => {
              const active = value === q.iso;
              return (
                <TouchableOpacity
                  key={q.label}
                  style={[
                    styles.quickChip,
                    {
                      borderColor: colors.border,
                      backgroundColor: colors.bg,
                    },
                    active && {
                      backgroundColor: colors.primaryLight,
                      borderColor: colors.primaryBorder,
                    },
                  ]}
                  onPress={() => {
                    onSelect(q.iso);
                    onClose();
                  }}
                >
                  <Text
                    style={[
                      styles.quickText,
                      { color: colors.textSecondary },
                      active && { color: colors.primary },
                    ]}
                  >
                    {q.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
            {allowClear ? (
              <TouchableOpacity
                style={[
                  styles.quickChip,
                  { borderColor: colors.border, backgroundColor: colors.bg },
                ]}
                onPress={() => {
                  onSelect('');
                  onClose();
                }}
              >
                <Text style={[styles.quickText, { color: colors.danger }]}>
                  No Date
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.monthBar}>
            <TouchableOpacity
              onPress={() => shiftMonth(-1)}
              style={[styles.navBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <Ionicons name="chevron-back" size={16} color={colors.text} />
            </TouchableOpacity>
            <Text style={[styles.monthLabel, { color: colors.text }]}>
              {monthLabel}
            </Text>
            <TouchableOpacity
              onPress={() => shiftMonth(1)}
              style={[styles.navBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <Ionicons name="chevron-forward" size={16} color={colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekHeader}>
            {WEEKDAYS.map((w, idx) => (
              <Text
                key={`${w}_${idx}`}
                style={[styles.weekDayText, { color: colors.textMuted }]}
              >
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {grid.map((cell, idx) => {
              if (!cell) {
                return <View key={`empty_${idx}`} style={styles.cellWrap} />;
              }
              const dayNum = Number(cell.slice(8, 10));
              const isSelected = cell === value;
              const isToday = cell === today;
              return (
                <View key={cell} style={styles.cellWrap}>
                  <TouchableOpacity
                    style={[
                      styles.cellCircle,
                      isToday &&
                        !isSelected && {
                          borderWidth: 1.5,
                          borderColor: colors.primary,
                        },
                      isSelected && { backgroundColor: colors.primary },
                    ]}
                    onPress={() => {
                      onSelect(cell);
                      onClose();
                    }}
                  >
                    <Text
                      style={[
                        styles.cellText,
                        { color: colors.text },
                        isToday &&
                          !isSelected && {
                            color: colors.primary,
                            fontWeight: '700',
                          },
                        isSelected && {
                          color: colors.onPrimary,
                          fontWeight: '700',
                        },
                      ]}
                    >
                      {dayNum}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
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
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 356,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  quickText: {
    fontSize: 12,
    fontWeight: '600',
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontSize: 14.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  weekHeader: {
    flexDirection: 'row',
  },
  weekDayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cellWrap: {
    width: '14.285%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
});
