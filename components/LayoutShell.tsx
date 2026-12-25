import React from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
  useState,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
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

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { route: 'Home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { route: 'Tasks', label: 'Tasks', icon: 'checkmark-circle-outline', activeIcon: 'checkmark-circle' },
  { route: 'AIPlanner', label: 'AI Planner', shortLabel: 'AI Plan', icon: 'sparkles-outline', activeIcon: 'sparkles' },
];

const SECONDARY_NAV_ITEMS: NavItem[] = [
  { route: 'Calendar', label: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
  { route: 'Progress', label: 'Progress', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
  { route: 'Settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
];

const ALL_NAV_ITEMS = [...PRIMARY_NAV_ITEMS, ...SECONDARY_NAV_ITEMS];

export const LayoutShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [moreMenuVisible, setMoreMenuVisible] = useState(false);
  const isDesktop = width >= 900;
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
  const activeNav = ALL_NAV_ITEMS.find((n) => n.route === activeRoute) || PRIMARY_NAV_ITEMS[0];
  const isSecondaryRoute = SECONDARY_NAV_ITEMS.some((item) => item.route === activeRoute);

  const navigateTo = (route: NavRoute) => {
    setActiveRoute(route);
    setMoreMenuVisible(false);
  };

  if (isDesktop) {
    return (
      <AmbientBackground>
        <View
          style={[
            styles.desktopContainer,
            { paddingTop: insets.top, paddingBottom: insets.bottom },
          ]}
        >
          <View
            style={[
              styles.sidebar,
              {
                backgroundColor: colors.sidebarBg,
                borderRightColor: colors.border,
              },
            ]}
          >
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
                <Text style={[styles.navSectionLabel, { color: colors.textMuted }]}>WORKSPACE</Text>
                {PRIMARY_NAV_ITEMS.map((item) => {
                  const isActive = activeRoute === item.route;
                  const badge =
                    item.route === 'Home' && todayPendingCount > 0
                      ? todayPendingCount
                      : item.route === 'Tasks' && overdueCount > 0
                      ? overdueCount
                      : 0;
                  return (
                    <TouchableOpacity
                      key={item.route}
                      style={[styles.navItem, isActive && { backgroundColor: colors.primaryLight }]}
                      onPress={() => navigateTo(item.route)}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                      accessibilityState={{ selected: isActive }}
                    >
                      <Ionicons name={(isActive ? item.activeIcon : item.icon) as any} size={18} color={isActive ? colors.primary : colors.textSecondary} />
                      <Text style={[styles.navLabel, { color: isActive ? colors.primary : colors.textSecondary, fontWeight: isActive ? '700' : '500' }]} numberOfLines={1}>{item.label}</Text>
                      {badge > 0 ? (
                        <View style={[styles.navBadge, { backgroundColor: item.route === 'Tasks' ? colors.dangerLight : colors.surfaceMuted }]}>
                          <Text style={[styles.navBadgeText, { color: item.route === 'Tasks' ? colors.danger : colors.textSecondary }]}>{badge}</Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
                <Text style={[styles.navSectionLabel, styles.secondaryNavHeading, { color: colors.textMuted }]}>MORE</Text>
                {SECONDARY_NAV_ITEMS.filter((item) => item.route !== 'Settings').map((item) => {
                  const isActive = activeRoute === item.route;
                  return (
                    <TouchableOpacity key={item.route} style={[styles.navItem, isActive && { backgroundColor: colors.primaryLight }]} onPress={() => navigateTo(item.route)} activeOpacity={0.75} accessibilityRole="button" accessibilityState={{ selected: isActive }}>
                      <Ionicons name={(isActive ? item.activeIcon : item.icon) as any} size={18} color={isActive ? colors.primary : colors.textSecondary} />
                      <Text style={[styles.navLabel, { color: isActive ? colors.primary : colors.textSecondary, fontWeight: isActive ? '700' : '500' }]}>{item.label}</Text>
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
                onPress={() => navigateTo('Settings')}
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

        <View style={[styles.floatingNavWrap, { paddingBottom: Math.max(8, insets.bottom + 4) }]} pointerEvents="box-none">
          <View style={[styles.floatingBar, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            {PRIMARY_NAV_ITEMS.map((item) => {
              const isActive = activeRoute === item.route;
              const badge = item.route === 'Tasks' ? overdueCount : item.route === 'Home' ? todayPendingCount : 0;
              return (
                <TouchableOpacity key={item.route} style={styles.bottomTab} onPress={() => navigateTo(item.route)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: isActive }}>
                  <View style={[styles.bottomIconPill, isActive && { backgroundColor: colors.primaryLight }]}>
                    <Ionicons name={(isActive ? item.activeIcon : item.icon) as any} size={20} color={isActive ? colors.primary : colors.textMuted} />
                    {badge > 0 ? <View style={[styles.bottomDot, { backgroundColor: item.route === 'Tasks' ? colors.danger : colors.primary }]} /> : null}
                  </View>
                  <Text style={[styles.bottomLabel, { color: isActive ? colors.primary : colors.textMuted, fontWeight: isActive ? '700' : '500' }]} numberOfLines={1}>{item.shortLabel || item.label}</Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.bottomTab} onPress={() => setMoreMenuVisible(true)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="More destinations" accessibilityState={{ selected: isSecondaryRoute }}>
              <View style={[styles.bottomIconPill, isSecondaryRoute && { backgroundColor: colors.primaryLight }]}>
                <Ionicons name={isSecondaryRoute ? 'grid' : 'grid-outline'} size={20} color={isSecondaryRoute ? colors.primary : colors.textMuted} />
              </View>
              <Text style={[styles.bottomLabel, { color: isSecondaryRoute ? colors.primary : colors.textMuted, fontWeight: isSecondaryRoute ? '700' : '500' }]}>More</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Modal visible={moreMenuVisible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setMoreMenuVisible(false)}>
          <Pressable style={styles.moreMenuBackdrop} onPress={() => setMoreMenuVisible(false)}>
            <Pressable style={[styles.moreMenuPanel, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]} onPress={() => {}}>
              <View style={styles.moreMenuHeader}>
                <Text style={[styles.moreMenuTitle, { color: colors.text }]}>More</Text>
                <TouchableOpacity onPress={() => setMoreMenuVisible(false)} style={styles.moreMenuClose} accessibilityRole="button" accessibilityLabel="Close menu">
                  <Ionicons name="close" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
              {SECONDARY_NAV_ITEMS.map((item) => {
                const isActive = activeRoute === item.route;
                return (
                  <TouchableOpacity key={item.route} style={[styles.moreMenuItem, isActive && { backgroundColor: colors.primaryLight }]} onPress={() => navigateTo(item.route)} activeOpacity={0.75} accessibilityRole="button" accessibilityState={{ selected: isActive }}>
                    <Ionicons name={(isActive ? item.activeIcon : item.icon) as any} size={20} color={isActive ? colors.primary : colors.textSecondary} />
                    <Text style={[styles.moreMenuItemText, { color: isActive ? colors.primary : colors.text }]}>{item.label}</Text>
                    {isActive ? <Ionicons name="checkmark" size={18} color={colors.primary} /> : null}
                  </TouchableOpacity>
                );
              })}
            </Pressable>
          </Pressable>
        </Modal>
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
    gap: 5,
  },
  navSectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    paddingHorizontal: 11,
    paddingTop: 8,
    paddingBottom: 3,
  },
  secondaryNavHeading: {
    marginTop: 12,
  },
  navItem: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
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
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 5,
    overflow: 'visible',
  },
  bottomTab: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  aiPlannerCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 0,
    paddingVertical: 0,
    marginTop: -11,
    marginBottom: 1,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#7659ED',
    shadowOpacity: 0.34,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 14,
    zIndex: 5,
  },
  aiPlannerCircleActive: {
    borderWidth: 2.5,
    shadowOpacity: 0.48,
    shadowRadius: 10,
    elevation: 7,
  },
  bottomIconPill: {
    position: 'relative',
    minWidth: 36,
    minHeight: 30,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreMenuBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingBottom: 24,
    backgroundColor: 'rgba(10, 12, 18, 0.38)',
  },
  moreMenuPanel: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 12,
    gap: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  moreMenuHeader: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  moreMenuTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  moreMenuClose: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreMenuItem: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  moreMenuItemText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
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
