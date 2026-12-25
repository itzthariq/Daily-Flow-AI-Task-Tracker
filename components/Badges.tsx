import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Category,
  PRIORITY_META,
  Priority,
  STATUS_META,
  TaskStatus,
} from '../lib/types';
import { useApp } from '../lib/AppContext';
import { RADIUS } from '../lib/theme';
import { GlassSurface } from './GlassView';

export const PriorityBadge: React.FC<{ priority: Priority; compact?: boolean }> = ({
  priority,
  compact = false,
}) => {
  const { isDark } = useApp();
  const meta = PRIORITY_META[priority];
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: isDark ? meta.darkBg : meta.bg,
          paddingHorizontal: compact ? 7 : 9,
          paddingVertical: compact ? 2 : 4,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: meta.color }]} />
      <Text style={[styles.pillText, { color: meta.color }]}>{priority}</Text>
    </View>
  );
};

export const StatusBadge: React.FC<{
  status: TaskStatus;
  onPress?: () => void;
}> = ({ status, onPress }) => {
  const { isDark } = useApp();
  const meta = STATUS_META[status];
  const content = (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: isDark ? meta.darkBg : meta.bg,
          paddingHorizontal: 8,
          paddingVertical: 3,
        },
      ]}
    >
      <Ionicons name={meta.icon as any} size={11.5} color={meta.color} />
      <Text style={[styles.pillText, { color: meta.color }]}>{status}</Text>
    </View>
  );
  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {content}
      </TouchableOpacity>
    );
  }
  return content;
};

export const CategoryBadge: React.FC<{
  category?: Category;
  compact?: boolean;
}> = ({ category, compact = false }) => {
  if (!category) return null;
  const color = category.color || '#6B7280';
  return (
    <View
      style={[
        styles.catChip,
        {
          maxWidth: compact ? 130 : 220,
        },
      ]}
    >
      <View style={[styles.catDot, { backgroundColor: color }]} />
      <Text style={[styles.catText, { color }]} numberOfLines={1}>
        {category.category_name}
      </Text>
    </View>
  );
};

export const OverdueBadge: React.FC = () => {
  const { colors } = useApp();
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: colors.dangerLight,
          paddingHorizontal: 7,
          paddingVertical: 2,
        },
      ]}
    >
      <Text style={[styles.pillText, { color: colors.danger }]}>Overdue</Text>
    </View>
  );
};

export const KPICard: React.FC<{
  label: string;
  value: string | number;
  subtitle?: string;
  icon: string;
  accentColor: string;
  bgTint: string;
  onPress?: () => void;
}> = ({ label, value, subtitle, icon, accentColor, bgTint, onPress }) => {
  const { colors } = useApp();
  const inner = (
    <GlassSurface style={styles.kpiCard}>
      <View style={styles.kpiTop}>
        <View style={[styles.kpiIconBox, { backgroundColor: bgTint }]}>
          <Ionicons name={icon as any} size={14} color={accentColor} />
        </View>
        <Text
          style={[styles.kpiLabel, { color: colors.textSecondary }]}
          numberOfLines={2}
        >
          {label}
        </Text>
      </View>
      <Text style={[styles.kpiValue, { color: colors.text }]}>{value}</Text>
      {subtitle ? (
        <Text
          style={[styles.kpiSub, { color: colors.textMuted }]}
          numberOfLines={1}
        >
          {subtitle}
        </Text>
      ) : null}
    </GlassSurface>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.75}
        style={{ flex: 1, minWidth: 145 }}
      >
        {inner}
      </TouchableOpacity>
    );
  }
  return <View style={{ flex: 1, minWidth: 145 }}>{inner}</View>;
};

export const ProgressBar: React.FC<{
  percentage: number;
  color?: string;
  height?: number;
}> = ({ percentage, color, height = 7 }) => {
  const { colors } = useApp();
  const clamped = Math.max(0, Math.min(100, percentage));
  return (
    <View
      style={[
        styles.progressTrack,
        {
          height,
          borderRadius: height / 2,
          backgroundColor: colors.surfaceMuted,
        },
      ]}
    >
      <View
        style={{
          width: `${clamped}%` as any,
          backgroundColor: color || colors.primary,
          height,
          borderRadius: height / 2,
        }}
      />
    </View>
  );
};

export const EmptyState: React.FC<{
  icon: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => {
  const { colors } = useApp();
  return (
    <View style={styles.emptyBox}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceMuted }]}>
        <Ionicons name={icon as any} size={22} color={colors.primary} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.emptyDesc, { color: colors.textMuted }]}>
        {description}
      </Text>
      {actionLabel && onAction ? (
        <TouchableOpacity
          style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
          onPress={onAction}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={16} color={colors.onPrimary} />
          <Text style={[styles.emptyBtnText, { color: colors.onPrimary }]}>
            {actionLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: RADIUS.pill,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  catText: {
    fontSize: 12,
    fontWeight: '600',
  },
  kpiCard: {
    borderRadius: RADIUS.lg,
    padding: 14,
    gap: 6,
  },
  kpiTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  kpiLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
    lineHeight: 15,
  },
  kpiIconBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.6,
    marginTop: 2,
  },
  kpiSub: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  progressTrack: {
    width: '100%',
    overflow: 'hidden',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    paddingHorizontal: 18,
    gap: 6,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  emptyDesc: {
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 19,
  },
  emptyBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 10,
  },
  emptyBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
