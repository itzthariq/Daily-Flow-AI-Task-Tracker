import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../lib/AppContext';
import { APP_INFO, NavRoute } from '../lib/types';
import { RADIUS, SHADOWS } from '../lib/theme';
import { getTodayISO, isTaskOverdue } from '../lib/dateUtils';
import { AmbientBackground } from './GlassView';
import { FloatingAIAssistant } from './FloatingAIAssistant';

interface NavItem {
  route: NavRoute;
  label: string;
  shortLabel?: string;
  icon: string;
  activeIcon: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    route: 'Home',
    label: 'Home',
    icon: 'home-outline',
    activeIcon: 'home',
  },
  {
    route: 'Tasks',
    label: 'Tasks',
    icon: 'checkmark-circle-outline',
    activeIcon: 'checkmark-circle',
  },
  {
    route: 'AIPlanner',
    label: 'AI Planner',
    shortLabel: 'AI Plan',
    icon: 'sparkles-outline',
    activeIcon: 'sparkles',
  },
  {
    route: 'Calendar',
    label: 'Calendar',
    icon: 'calendar-outline',
    activeIcon: 'calendar',
  },
  {
    route: 'Progress',
    label: 'Progress',
    icon: 'bar-chart-outline',
    activeIcon: 'bar-chart',
  },
  {
    route: 'Settings',
    label: 'Settings',
    icon: 'settings-outline',
    activeIcon: 'settings',
  },
];

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isDesktop = width >= 900;
  const plannerLaunchPulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(plannerLaunchPulse, { toValue: 1.12, duration: 220, useNativeDriver: true }),
      Animated.spring(plannerLaunchPulse, { toValue: 1, speed: 14, bounciness: 5, useNativeDriver: true }),
    ]).start();
  }, [plannerLaunchPulse]);

  const {
    activeRoute,
    setActiveRoute,
    openTaskForm,
    tasks,
    settings,
    colors,
    isDark,
  } = useApp();

  const today = getTodayISO();
  const todayPendingCount = tasks.filter(
    (t) => t.due_date === today && t.status !== 'Completed'
  ).length;
  const overdueCount = tasks.filter((t) => isTaskOverdue(t, today)).length;
  const activeNav = NAV_ITEMS.find((n) => n.route === activeRoute) || NAV_ITEMS[0];

  const webGlassStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(22px) saturate(165%)',
          WebkitBackdropFilter: 'blur(22px) saturate(165%)',
        } as any)
      : {};

  if (isDesktop) {
    return (
      <AmbientBackground>
        <View
          style={[
            styles.desktopContainer,
            { paddingTop: insets.top, paddingBottom: insets.bottom },
          ]}
        >
          {/* Frosted Glass Sidebar */}
          <View
            style={[
              styles.sidebar,
              {
                backgroundColor:
                  Platform.OS === 'web'
                    ? colors.sidebarBg
                    : isDark
                    ? 'rgba(18, 21, 30, 0.58)'
                    : 'rgba(255, 255, 255, 0.58)',
                borderRightColor: colors.border,
              },
              webGlassStyle,
            ]}
          >
            {Platform.OS !== 'web' ? (
              <BlurView
                intensity={40}
                tint={isDark ? 'dark' : 'light'}
                experimentalBlurMethod="dimezisBlurView"
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <View style={styles.sidebarInner}>
              <View style={styles.brandRow}>
                <View
                  style={[styles.logoMark, { backgroundColor: colors.primary }]}
                >
                  <Ionicons
                    name="checkmark-done"
                    size={16}
                    color={colors.white}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.brandTitle, { color: colors.text }]}>
                    {APP_INFO.name}
                  </Text>
                  <Text
                    style={[styles.brandSub, { color: colors.textMuted }]}
                    numberOfLines={1}
                  >
                    {APP_INFO.tagline}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.quickAddBtn, { backgroundColor: colors.primary }]}
                onPress={() => openTaskForm()}
                activeOpacity={0.85}
              >
                <Ionicons name="add" size={18} color={colors.white} />
                <Text style={[styles.quickAddText, { color: colors.white }]}>
                  New Task
                </Text>
              </TouchableOpacity>

              <View style={styles.navList}>
                {NAV_ITEMS.map((item) => {
                  const isActive = activeRoute === item.route;
                  const badge =
                    item.route === 'Home' && todayPendingCount > 0
                      ? todayPendingCount
                      : item.route === 'Tasks' && overdueCount > 0
                      ? overdueCount
                      : 0;
                  const badgeIsAlert =
                    item.route === 'Tasks' && overdueCount > 0;

                  return (
                    <TouchableOpacity
                      key={item.route}
                      style={[
                        styles.navItem,
                        isActive && {
                          backgroundColor: colors.primaryLight,
                        },
                      ]}
                      onPress={() => setActiveRoute(item.route)}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={(isActive ? item.activeIcon : item.icon) as any}
                        size={18}
                        color={isActive ? colors.primary : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.navLabel,
                          {
                            color: isActive
                              ? colors.primary
                              : colors.textSecondary,
                            fontWeight: isActive ? '700' : '500',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {item.label}
                      </Text>
                      {badge > 0 ? (
                        <View
                          style={[
                            styles.navBadge,
                            {
                              backgroundColor: badgeIsAlert
                                ? colors.dangerLight
                                : colors.surfaceMuted,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.navBadgeText,
                              {
                                color: badgeIsAlert
                                  ? colors.danger
                                  : colors.textSecondary,
                              },
                            ]}
                          >
                            {badge}
                          </Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={[
                  styles.profileCard,
                  {
                    backgroundColor: colors.glassSurface,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => setActiveRoute('Settings')}
                activeOpacity={0.75}
              >
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: colors.primaryLight },
                  ]}
                >
                  <Text style={[styles.avatarText, { color: colors.primary }]}>
                    {(settings.userName || 'D').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.profileName, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {settings.userName || 'Personal Space'}
                  </Text>
                  <Text
                    style={[styles.profileRole, { color: colors.textMuted }]}
                    numberOfLines={1}
                  >
                    Offline • v{APP_INFO.version}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={14}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.mainDesktop}>
            <View
              style={[
                styles.desktopTopBar,
                { borderBottomColor: colors.borderLight },
              ]}
            >
              <View style={styles.desktopTopLeft}>
                <Text style={[styles.pageTitle, { color: colors.text }]}>
                  {activeNav.label}
                </Text>
                <Text style={[styles.pageDate, { color: colors.textMuted }]}>
                  {new Date().toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'short',
                    day: 'numeric',
                  })}
                </Text>
              </View>
              <View style={styles.topBarActions}>
                {overdueCount > 0 ? (
                  <TouchableOpacity
                    style={[
                      styles.overdueChip,
                      { backgroundColor: colors.dangerLight },
                    ]}
                    onPress={() => setActiveRoute('Tasks')}
                  >
                    <View
                      style={[
                        styles.overdueDot,
                        { backgroundColor: colors.danger },
                      ]}
                    />
                    <Text
                      style={[styles.overdueChipText, { color: colors.danger }]}
                    >
                      {overdueCount} overdue
                    </Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={[styles.topAddBtn, { backgroundColor: colors.primary }]}
                  onPress={() => openTaskForm()}
                  activeOpacity={0.85}
                >
                  <Ionicons name="add" size={17} color={colors.white} />
                  <Text style={[styles.topAddText, { color: colors.white }]}>
                    New Task
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={styles.contentArea}>
              {children}
              <FloatingAIAssistant />
            </View>
          </View>
        </View>
      </AmbientBackground>
    );
  }

  // Mobile-first Apple-inspired Floating Frosted Glass Bottom Bar
  return (
    <AmbientBackground>
      <View style={[styles.mobileRoot, { paddingTop: insets.top }]}>
        <View style={styles.mobileHeader}>
          <View style={styles.mobileBrand}>
            <View
              style={[styles.mobileLogo, { backgroundColor: colors.primary }]}
            >
              <Ionicons name="checkmark-done" size={14} color={colors.white} />
            </View>
            <Text
              style={[styles.mobileTitle, { color: colors.text }]}
              numberOfLines={1}
            >
              {activeNav.label}
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.mobileAddBtn,
              SHADOWS.sm,
              { backgroundColor: colors.primary },
            ]}
            onPress={() => openTaskForm()}
            activeOpacity={0.85}
          >
            <Ionicons name="add" size={17} color={colors.white} />
            <Text style={[styles.mobileAddText, { color: colors.white }]}>
              New Task
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.contentArea}>
          {children}
          <FloatingAIAssistant />
        </View>

        <View
          style={[
            styles.floatingNavWrap,
            { paddingBottom: Math.max(8, insets.bottom + 4) },
          ]}
          pointerEvents="box-none"
        >
          <View
            style={[
              styles.floatingBar,
              Platform.OS === 'web' ? SHADOWS.floating : null,
              {
                backgroundColor:
                  Platform.OS === 'web'
                    ? colors.glassNav
                    : isDark
                    ? 'rgba(22, 25, 36, 0.62)'
                    : 'rgba(255, 255, 255, 0.64)',
                borderColor: colors.border,
              },
              webGlassStyle,
            ]}
          >
            {Platform.OS !== 'web' ? (
              <BlurView
                intensity={52}
                tint={isDark ? 'dark' : 'light'}
                experimentalBlurMethod="dimezisBlurView"
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            {/* Subtle specular top highlight */}
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  borderRadius: 24,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: colors.glassBorder,
                  opacity: isDark ? 0.55 : 0.9,
                },
              ]}
            />
            {NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.route;
              const badge =
                item.route === 'Tasks' && overdueCount > 0 ? overdueCount : 0;

              return (
                <TouchableOpacity
                  key={item.route}
                  style={styles.bottomTab}
                  onPress={() => setActiveRoute(item.route)}
                  activeOpacity={0.75}
                >
                  <Animated.View
                    style={[
                      styles.bottomIconPill,
                      item.route === 'AIPlanner' && styles.aiPlannerNavPill,
                      item.route === 'AIPlanner' && {
                        backgroundColor: isActive ? colors.primary : colors.primaryLight,
                        shadowColor: colors.primary,
                        transform: [{ scale: plannerLaunchPulse }],
                      },
                      isActive && item.route !== 'AIPlanner' && { backgroundColor: colors.primaryLight },
                    ]}
                  >
                    <Ionicons
                      name={(isActive ? item.activeIcon : item.icon) as any}
                      size={item.route === 'AIPlanner' ? 23 : 19}
                      color={item.route === 'AIPlanner'
                        ? (isActive ? colors.white : colors.primary)
                        : isActive ? colors.primary : colors.textMuted}
                    />
                    {badge > 0 ? (
                      <View
                        style={[
                          styles.bottomDot,
                          { backgroundColor: colors.danger },
                        ]}
                      />
                    ) : null}
                  </Animated.View>
                  <Text
                    style={[
                      styles.bottomLabel,
                      {
                        color: item.route === 'AIPlanner' ? colors.primary : isActive ? colors.primary : colors.textMuted,
                        fontWeight: item.route === 'AIPlanner' || isActive ? '700' : '500',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {item.shortLabel || item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </AmbientBackground>
  );
};

const styles = StyleSheet.create({
  mobileRoot: {
    flex: 1,
  },
  desktopContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 244,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
  sidebarInner: {
    flex: 1,
    padding: 16,
    gap: 14,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  logoMark: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  brandSub: {
    fontSize: 11,
    fontWeight: '500',
  },
  quickAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  quickAddText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  navList: {
    flex: 1,
    gap: 3,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 9.5,
    borderRadius: 11,
  },
  navLabel: {
    flex: 1,
    fontSize: 13.5,
  },
  navBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  navBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontWeight: '700',
    fontSize: 13.5,
  },
  profileName: {
    fontSize: 13,
    fontWeight: '600',
  },
  profileRole: {
    fontSize: 11,
  },
  mainDesktop: {
    flex: 1,
  },
  desktopTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  desktopTopLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 12,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  pageDate: {
    fontSize: 13,
    fontWeight: '500',
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  overdueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  overdueDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  overdueChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  topAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 11,
  },
  topAddText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  contentArea: {
    flex: 1,
  },
  mobileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 10,
  },
  mobileBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  mobileLogo: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileTitle: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  mobileAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: RADIUS.pill,
  },
  mobileAddText: {
    fontSize: 13,
    fontWeight: '700',
  },
  floatingNavWrap: {
    paddingHorizontal: 14,
    paddingTop: 2,
  },
  floatingBar: {
    flexDirection: 'row',
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 5,
    paddingHorizontal: 6,
    overflow: 'hidden',
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1.5,
  },
  aiPlannerNavPill: {
    width: 42,
    height: 38,
    borderRadius: 14,
    marginTop: -9,
    marginBottom: 1,
    shadowOpacity: 0.32,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 7,
  },
  bottomIconPill: {
    position: 'relative',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomDot: {
    position: 'absolute',
    top: 3,
    right: 6,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  bottomLabel: {
    fontSize: 10,
    letterSpacing: 0.1,
  },
});
