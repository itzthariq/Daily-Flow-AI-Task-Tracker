import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/AppContext';
import {
  APP_INFO,
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  Category,
  ThemeMode,
} from '../lib/types';
import { RADIUS, SHADOWS } from '../lib/theme';
import { parseAndValidateJSONBackup } from '../lib/storage';
import { getTodayISO } from '../lib/dateUtils';
import {
  openNotificationSettings,
  requestNotificationPermissions,
} from '../lib/notifications';

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: string }[] = [
  { id: 'light', label: 'Light', icon: 'sunny-outline' },
  { id: 'dark', label: 'Dark', icon: 'moon-outline' },
  { id: 'system', label: 'System', icon: 'phone-portrait-outline' },
];

const DEFAULT_REMINDER_OPTIONS = [
  { label: 'At due time', value: 0 },
  { label: '5m before', value: 5 },
  { label: '15m before', value: 15 },
  { label: '30m before', value: 30 },
  { label: '1h before', value: 60 },
];

export const SettingsScreen: React.FC = () => {
  const {
    settings,
    permissionInfo,
    tasks,
    categories,
    colors,
    updateSettings,
    refreshPermissionInfo,
    enableNotificationsWithPermission,
    triggerTestNotification,
    createCategory,
    updateCategory,
    deleteCategory,
    resetToDefaultCategories,
    clearCompletedTasks,
    clearAllData,
    exportBackupJSON,
    importBackupData,
    showConfirm,
    showToast,
  } = useApp();

  const [userName, setUserName] = useState(settings.userName);

  // Dedicated Manage Categories Modal + Add/Edit Category Modal
  const [manageCatsVisible, setManageCatsVisible] = useState(false);
  const [catModalVisible, setCatModalVisible] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catColor, setCatColor] = useState(CATEGORY_COLORS[0]);
  const [catIcon, setCatIcon] = useState(CATEGORY_ICONS[0]);
  const [catErr, setCatErr] = useState('');

  const [backupModalMode, setBackupModalMode] = useState<
    'export' | 'import' | null
  >(null);
  const [backupText, setBackupText] = useState('');
  const [importError, setImportError] = useState('');

  useEffect(() => {
    setUserName(settings.userName);
  }, [settings.userName]);

  useEffect(() => {
    refreshPermissionInfo();
  }, [refreshPermissionInfo]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (!manageCatsVisible && !catModalVisible && !backupModalMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (catModalVisible) setCatModalVisible(false);
        else if (backupModalMode) setBackupModalMode(null);
        else if (manageCatsVisible) setManageCatsVisible(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [manageCatsVisible, catModalVisible, backupModalMode]);

  const handleSaveName = () => {
    updateSettings({ userName: userName.trim() });
  };

  const handleToggleNotifications = async (enabled: boolean) => {
    if (enabled) {
      await enableNotificationsWithPermission();
    } else {
      await updateSettings({ notificationsEnabled: false });
    }
  };

  const handleRequestPerm = async () => {
    const res = await requestNotificationPermissions();
    await refreshPermissionInfo();
    if (res.granted) {
      showToast('Notification permission granted');
    } else if (res.info.permanentlyDenied) {
      showToast('Blocked in Android Settings. Tap Open Settings below.', 'error');
    } else {
      showToast('Notification permission denied', 'error');
    }
  };

  const permissionLabel =
    permissionInfo.status === 'web'
      ? 'Web preview (active on Android/iOS)'
      : permissionInfo.status === 'granted'
      ? 'Granted'
      : permissionInfo.permanentlyDenied
      ? 'Permanently denied (blocked in Settings)'
      : permissionInfo.status === 'denied'
      ? 'Denied'
      : 'Not requested';

  const openAddCategory = () => {
    setEditingCat(null);
    setCatName('');
    setCatDesc('');
    setCatColor(CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length]);
    setCatIcon(CATEGORY_ICONS[categories.length % CATEGORY_ICONS.length]);
    setCatErr('');
    setCatModalVisible(true);
  };

  const openEditCategory = (cat: Category) => {
    setEditingCat(cat);
    setCatName(cat.category_name);
    setCatDesc(cat.description);
    setCatColor(cat.color);
    setCatIcon(cat.icon);
    setCatErr('');
    setCatModalVisible(true);
  };

  const saveCategory = async () => {
    if (!catName.trim()) {
      setCatErr('Category name is required.');
      return;
    }
    if (editingCat) {
      await updateCategory(editingCat.id, {
        category_name: catName,
        description: catDesc,
        color: catColor,
        icon: catIcon,
      });
    } else {
      await createCategory({
        category_name: catName,
        description: catDesc,
        color: catColor,
        icon: catIcon,
      });
    }
    setCatModalVisible(false);
  };

  const handleExportJSON = async () => {
    const json = exportBackupJSON();
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      try {
        const blob = new Blob([json], {
          type: 'application/json;charset=utf-8;',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `dailyflow-backup-${getTodayISO()}.json`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showToast('JSON backup downloaded');
      } catch {
        setBackupText(json);
        setBackupModalMode('export');
      }
    } else {
      try {
        await Share.share({
          title: 'DailyFlow JSON Backup',
          message: json,
        });
      } catch {
        setBackupText(json);
        setBackupModalMode('export');
      }
    }
  };

  const handleOpenImport = () => {
    setBackupText('');
    setImportError('');
    setBackupModalMode('import');
  };

  const handlePickWebFile = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async (ev: Event) => {
      const target = ev.target as HTMLInputElement;
      const file = target.files?.[0];
      if (!file) return;
      const text = await file.text();
      setBackupText(text);
      setImportError('');
    };
    input.click();
  };

  const handleValidateAndImport = (mode: 'merge' | 'replace') => {
    const result = parseAndValidateJSONBackup(backupText);
    if (!result.valid || !result.data) {
      setImportError(result.error || 'Invalid backup file.');
      return;
    }

    const previewData = result.data;
    setBackupModalMode(null);

    showConfirm({
      title:
        mode === 'replace'
          ? 'Replace Workspace with Backup?'
          : 'Merge Backup Tasks?',
      message:
        mode === 'replace'
          ? `This will replace your current ${tasks.length} task(s) with ${previewData.tasks.length} task(s) and ${previewData.categories.length} categories from the backup.`
          : `This will merge ${previewData.tasks.length} task(s) and ${previewData.categories.length} categories into your workspace without duplicating existing items.`,
      confirmText: mode === 'replace' ? 'Replace Data' : 'Merge Data',
      destructive: mode === 'replace',
      onConfirm: () => {
        importBackupData(previewData, mode);
      },
    });
  };

  const completedCount = tasks.filter((t) => t.status === 'Completed').length;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. PROFILE */}
      <View style={styles.group}>
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          PROFILE
        </Text>
        <View
          style={[
            styles.groupCard,
            SHADOWS.sm,
            { backgroundColor: colors.solidSurface, borderColor: colors.border },
          ]}
        >
          <View style={styles.profileRow}>
            <View
              style={[styles.avatarBox, { backgroundColor: colors.primaryLight }]}
            >
              <Text style={[styles.avatarLetter, { color: colors.primary }]}>
                {(userName.trim() || 'D').charAt(0).toUpperCase()}
              </Text>
            </View>
            <TextInput
              style={[
                styles.nameInput,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={userName}
              onChangeText={setUserName}
              placeholder="Your name"
              placeholderTextColor={colors.textMuted}
            />
            <TouchableOpacity
              style={[styles.savePill, { backgroundColor: colors.primary }]}
              onPress={handleSaveName}
            >
              <Text style={[styles.savePillText, { color: colors.onPrimary }]}>
                Save
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* 2. APPEARANCE */}
      <View style={styles.group}>
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          APPEARANCE
        </Text>
        <View
          style={[
            styles.groupCard,
            SHADOWS.sm,
            { backgroundColor: colors.solidSurface, borderColor: colors.border },
          ]}
        >
          <View
            style={[
              styles.segmentedControl,
              { backgroundColor: colors.surfaceMuted },
            ]}
          >
            {THEME_OPTIONS.map((opt) => {
              const active = settings.themeMode === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[
                    styles.segItem,
                    active && {
                      backgroundColor: colors.surfaceElevated,
                      ...SHADOWS.sm,
                    },
                  ]}
                  onPress={() => updateSettings({ themeMode: opt.id })}
                >
                  <Ionicons
                    name={opt.icon as any}
                    size={15}
                    color={active ? colors.primary : colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.segText,
                      {
                        color: active ? colors.text : colors.textSecondary,
                        fontWeight: active ? '700' : '500',
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      {/* 3. NOTIFICATIONS */}
      <View style={styles.group}>
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          NOTIFICATIONS
        </Text>
        <View
          style={[
            styles.groupCard,
            SHADOWS.sm,
            { backgroundColor: colors.solidSurface, borderColor: colors.border },
          ]}
        >
          <View style={styles.settingRow}>
            <View
              style={[
                styles.rowIcon,
                { backgroundColor: colors.primaryLight },
              ]}
            >
              <Ionicons
                name="notifications-outline"
                size={17}
                color={colors.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Task Reminders
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  {
                    color:
                      permissionInfo.status === 'denied'
                        ? colors.danger
                        : colors.textMuted,
                  },
                ]}
              >
                Permission: {permissionLabel}
              </Text>
            </View>
            <Switch
              value={
                settings.notificationsEnabled &&
                (Platform.OS === 'web' || permissionInfo.status === 'granted')
              }
              onValueChange={handleToggleNotifications}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={colors.white}
            />
          </View>

          {/* Default Reminder Lead Time */}
          <View
            style={[
              styles.notifSubSection,
              { borderTopWidth: 1, borderTopColor: colors.borderLight },
            ]}
          >
            <Text style={[styles.notifSubLabel, { color: colors.textSecondary }]}>
              Default reminder timing
            </Text>
            <View style={styles.notifChipsWrap}>
              {DEFAULT_REMINDER_OPTIONS.map((opt) => {
                const active = settings.defaultReminderMinutes === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.notifChip,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                      },
                      active && {
                        backgroundColor: colors.primaryLight,
                        borderColor: colors.primaryBorder,
                      },
                    ]}
                    onPress={() =>
                      updateSettings({ defaultReminderMinutes: opt.value })
                    }
                  >
                    <Text
                      style={[
                        styles.notifChipText,
                        {
                          color: active ? colors.primary : colors.textSecondary,
                          fontWeight: active ? '700' : '500',
                        },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Permission Recovery or Request */}
          {Platform.OS !== 'web' && permissionInfo.status !== 'granted' ? (
            <View
              style={[
                styles.notifRecoveryBox,
                {
                  backgroundColor: permissionInfo.permanentlyDenied
                    ? colors.dangerLight
                    : colors.primaryLight,
                  borderColor: permissionInfo.permanentlyDenied
                    ? `${colors.danger}44`
                    : colors.primaryBorder,
                },
              ]}
            >
              <Text
                style={[
                  styles.notifRecoveryText,
                  {
                    color: permissionInfo.permanentlyDenied
                      ? colors.danger
                      : colors.textSecondary,
                  },
                ]}
              >
                {permissionInfo.permanentlyDenied
                  ? 'Notifications are blocked by Android. Open App Settings → Notifications → Allow notifications for DailyFlow, then return here.'
                  : 'Allow notifications so DailyFlow can deliver scheduled task reminders on this device.'}
              </Text>
              <TouchableOpacity
                style={[
                  styles.notifActionBtn,
                  {
                    backgroundColor: permissionInfo.permanentlyDenied
                      ? colors.danger
                      : colors.primary,
                  },
                ]}
                onPress={
                  permissionInfo.permanentlyDenied
                    ? openNotificationSettings
                    : handleRequestPerm
                }
              >
                <Ionicons
                  name={
                    permissionInfo.permanentlyDenied
                      ? 'settings-outline'
                      : 'notifications-outline'
                  }
                  size={15}
                  color={permissionInfo.permanentlyDenied ? colors.white : colors.onPrimary}
                />
                <Text style={[styles.notifActionBtnText, { color: permissionInfo.permanentlyDenied ? colors.white : colors.onPrimary }]}>
                  {permissionInfo.permanentlyDenied
                    ? 'Open Android Settings'
                    : 'Allow Notifications'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Test Notification Action */}
          <TouchableOpacity
            style={[
              styles.settingRow,
              {
                borderTopWidth: 1,
                borderTopColor: colors.borderLight,
                paddingTop: 10,
              },
            ]}
            onPress={triggerTestNotification}
          >
            <View
              style={[styles.rowIcon, { backgroundColor: colors.blueLight }]}
            >
              <Ionicons
                name="paper-plane-outline"
                size={16}
                color={colors.blue}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Send Test Notification
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                Verify reminder delivery on this device
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* 4. CATEGORIES SUMMARY -> DEDICATED MANAGE MODAL */}
      <View style={styles.group}>
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          CATEGORIES
        </Text>
        <TouchableOpacity
          style={[
            styles.groupCardFlush,
            SHADOWS.sm,
            { backgroundColor: colors.solidSurface, borderColor: colors.border },
          ]}
          onPress={() => setManageCatsVisible(true)}
          activeOpacity={0.75}
        >
          <View style={styles.listRow}>
            <View
              style={[
                styles.rowIcon,
                { backgroundColor: colors.primaryLight },
              ]}
            >
              <Ionicons
                name="pricetags-outline"
                size={17}
                color={colors.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Manage Categories
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                {categories.length} categories • Tap to add, edit or remove
              </Text>
            </View>
            <View
              style={[
                styles.managePill,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Text
                style={[styles.managePillText, { color: colors.primary }]}
              >
                Manage
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      </View>

      {/* 5. BACKUP & RESTORE */}
      <View style={styles.group}>
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          BACKUP & RESTORE
        </Text>
        <View
          style={[
            styles.groupCardFlush,
            SHADOWS.sm,
            { backgroundColor: colors.solidSurface, borderColor: colors.border },
          ]}
        >
          <TouchableOpacity style={styles.listRow} onPress={handleExportJSON}>
            <View
              style={[
                styles.rowIcon,
                { backgroundColor: colors.primaryLight },
              ]}
            >
              <Ionicons
                name="download-outline"
                size={17}
                color={colors.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Export JSON Backup
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                {tasks.length} tasks • {categories.length} categories
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.textMuted}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.listRow,
              { borderTopWidth: 1, borderTopColor: colors.borderLight },
            ]}
            onPress={() => {
              setBackupText(exportBackupJSON());
              setBackupModalMode('export');
            }}
          >
            <View
              style={[styles.rowIcon, { backgroundColor: colors.blueLight }]}
            >
              <Ionicons
                name="code-slash-outline"
                size={17}
                color={colors.blue}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                View / Copy JSON Backup
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.textMuted}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.listRow,
              { borderTopWidth: 1, borderTopColor: colors.borderLight },
            ]}
            onPress={handleOpenImport}
          >
            <View
              style={[
                styles.rowIcon,
                { backgroundColor: colors.successLight },
              ]}
            >
              <Ionicons
                name="cloud-upload-outline"
                size={17}
                color={colors.success}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Restore from JSON Backup
              </Text>
              <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                Validate and merge or replace
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        </View>
        <Text style={[styles.backupHint, { color: colors.textMuted }]}>
          Local storage only: keep a JSON backup to prevent data loss if the app
          or device is reset.
        </Text>
      </View>

      {/* 6. DATA MANAGEMENT */}
      <View style={styles.group}>
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          DATA MANAGEMENT
        </Text>
        <View
          style={[
            styles.groupCardFlush,
            SHADOWS.sm,
            { backgroundColor: colors.solidSurface, borderColor: colors.border },
          ]}
        >
          <TouchableOpacity
            style={[styles.listRow, completedCount === 0 && { opacity: 0.5 }]}
            disabled={completedCount === 0}
            onPress={() =>
              showConfirm({
                title: 'Clear Completed Tasks',
                message: `Remove ${completedCount} completed task(s)? Pending tasks will remain.`,
                confirmText: 'Clear Completed',
                destructive: true,
                onConfirm: clearCompletedTasks,
              })
            }
          >
            <View
              style={[
                styles.rowIcon,
                { backgroundColor: colors.warningLight },
              ]}
            >
              <Ionicons
                name="checkmark-done-outline"
                size={17}
                color={colors.warning}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                Clear Completed ({completedCount})
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[
            styles.destructiveBtn,
            {
              backgroundColor: colors.dangerLight,
              borderColor: `${colors.danger}44`,
            },
          ]}
          onPress={() =>
            showConfirm({
              title: 'Clear All Data',
              message:
                'Permanently delete all tasks and activity logs, and reset categories to defaults?',
              confirmText: 'Clear All Data',
              destructive: true,
              onConfirm: clearAllData,
            })
          }
          activeOpacity={0.8}
        >
          <Ionicons name="trash-outline" size={17} color={colors.danger} />
          <Text style={[styles.destructiveText, { color: colors.danger }]}>
            Clear All Data
          </Text>
        </TouchableOpacity>
      </View>

      {/* 7. ABOUT */}
      <View style={styles.group}>
        <Text style={[styles.groupTitle, { color: colors.textMuted }]}>
          ABOUT
        </Text>
        <View
          style={[
            styles.groupCard,
            SHADOWS.sm,
            { backgroundColor: colors.solidSurface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.aboutTitle, { color: colors.text }]}>
            {APP_INFO.name} v{APP_INFO.version}
          </Text>
          <Text style={[styles.rowSub, { color: colors.textSecondary }]}>
            {APP_INFO.tagline}
          </Text>
          <Text style={[styles.rowSub, { color: colors.textMuted }]}>
            Offline-first productivity app stored locally with AsyncStorage.
          </Text>
        </View>
      </View>

      {/* Dedicated Manage Categories Modal */}
      <Modal
        visible={manageCatsVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setManageCatsVisible(false)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              SHADOWS.md,
              {
                backgroundColor: colors.glassSurfaceStrong,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[styles.modalHeader, { borderBottomColor: colors.border }]}
            >
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Categories ({categories.length})
              </Text>
              <View style={styles.catHeaderActions}>
                <TouchableOpacity onPress={resetToDefaultCategories}>
                  <Text
                    style={[
                      styles.groupActionText,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Defaults
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={openAddCategory}>
                  <Text
                    style={[styles.groupActionText, { color: colors.primary }]}
                  >
                    + Add
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setManageCatsVisible(false)}
                  style={[
                    styles.closeBtn,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="close"
                    size={18}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              style={{ flexGrow: 0 }}
              contentContainerStyle={styles.manageScroll}
              showsVerticalScrollIndicator={false}
            >
              {categories.map((cat, idx) => {
                const count = tasks.filter(
                  (t) => t.category_id === cat.id
                ).length;
                return (
                  <View
                    key={cat.id}
                    style={[
                      styles.listRow,
                      idx > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: colors.borderLight,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.rowIcon,
                        { backgroundColor: `${cat.color}18` },
                      ]}
                    >
                      <Ionicons
                        name={cat.icon as any}
                        size={16}
                        color={cat.color}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>
                        {cat.category_name}
                      </Text>
                      <Text
                        style={[styles.rowSub, { color: colors.textMuted }]}
                      >
                        {count} {count === 1 ? 'task' : 'tasks'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() => openEditCategory(cat)}
                    >
                      <Ionicons
                        name="create-outline"
                        size={16}
                        color={colors.textMuted}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      onPress={() =>
                        showConfirm({
                          title: 'Delete Category',
                          message: `Remove "${cat.category_name}"? All ${count} task(s) will remain intact.`,
                          confirmText: 'Remove',
                          destructive: true,
                          onConfirm: () => deleteCategory(cat.id),
                        })
                      }
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color={colors.danger}
                      />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add/Edit Category Modal */}
      <Modal
        visible={catModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCatModalVisible(false)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              SHADOWS.md,
              {
                backgroundColor: colors.glassSurfaceStrong,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[styles.modalHeader, { borderBottomColor: colors.border }]}
            >
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {editingCat ? 'Edit Category' : 'New Category'}
              </Text>
              <TouchableOpacity
                onPress={() => setCatModalVisible(false)}
                style={[
                  styles.closeBtn,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalBody}>
              {catErr ? (
                <Text style={{ color: colors.danger, fontWeight: '600' }}>
                  {catErr}
                </Text>
              ) : null}
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Name *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={catName}
                  onChangeText={setCatName}
                  placeholder="e.g., Fitness, Study"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Color
                </Text>
                <View style={styles.pickerRow}>
                  {CATEGORY_COLORS.map((c) => (
                    <TouchableOpacity
                      key={c}
                      style={[
                        styles.colorCircle,
                        { backgroundColor: c },
                        catColor === c && styles.colorSelected,
                      ]}
                      onPress={() => setCatColor(c)}
                    >
                      {catColor === c ? (
                        <Ionicons
                          name="checkmark"
                          size={14}
                          color={colors.white}
                        />
                      ) : null}
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Icon
                </Text>
                <View style={styles.pickerRow}>
                  {CATEGORY_ICONS.map((ic) => {
                    const active = catIcon === ic;
                    return (
                      <TouchableOpacity
                        key={ic}
                        style={[
                          styles.iconPickBox,
                          {
                            borderColor: colors.border,
                            backgroundColor: colors.surfaceMuted,
                          },
                          active && {
                            backgroundColor: `${catColor}20`,
                            borderColor: catColor,
                          },
                        ]}
                        onPress={() => setCatIcon(ic)}
                      >
                        <Ionicons
                          name={ic as any}
                          size={18}
                          color={active ? catColor : colors.textSecondary}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>
            <View
              style={[styles.modalFooter, { borderTopColor: colors.border }]}
            >
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: colors.border }]}
                onPress={() => setCatModalVisible(false)}
              >
                <Text
                  style={[styles.cancelText, { color: colors.textSecondary }]}
                >
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                onPress={saveCategory}
              >
                <Text style={[styles.saveBtnText, { color: colors.onPrimary }]}>
                  Save
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* JSON Backup / Restore Modal */}
      <Modal
        visible={backupModalMode !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setBackupModalMode(null)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              SHADOWS.md,
              {
                backgroundColor: colors.glassSurfaceStrong,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[styles.modalHeader, { borderBottomColor: colors.border }]}
            >
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                {backupModalMode === 'export'
                  ? 'JSON Backup Data'
                  : 'Restore JSON Backup'}
              </Text>
              <TouchableOpacity
                onPress={() => setBackupModalMode(null)}
                style={[
                  styles.closeBtn,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              {backupModalMode === 'import' ? (
                <>
                  {Platform.OS === 'web' ? (
                    <TouchableOpacity
                      style={[
                        styles.fileBtn,
                        {
                          backgroundColor: colors.primaryLight,
                          borderColor: colors.primaryBorder,
                        },
                      ]}
                      onPress={handlePickWebFile}
                    >
                      <Ionicons
                        name="document-outline"
                        size={16}
                        color={colors.primary}
                      />
                      <Text
                        style={[styles.fileBtnText, { color: colors.primary }]}
                      >
                        Choose .json Backup File
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                  {importError ? (
                    <Text style={{ color: colors.danger, fontWeight: '600' }}>
                      {importError}
                    </Text>
                  ) : null}
                </>
              ) : null}

              <TextInput
                style={[
                  styles.jsonBox,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={backupText}
                onChangeText={(txt) => {
                  setBackupText(txt);
                  if (importError) setImportError('');
                }}
                editable={backupModalMode === 'import'}
                placeholder="Paste your DailyFlow JSON backup here..."
                placeholderTextColor={colors.textMuted}
                multiline
              />
            </View>

            <View
              style={[styles.modalFooter, { borderTopColor: colors.border }]}
            >
              <TouchableOpacity
                style={[styles.cancelBtn, { borderColor: colors.border }]}
                onPress={() => setBackupModalMode(null)}
              >
                <Text
                  style={[styles.cancelText, { color: colors.textSecondary }]}
                >
                  Close
                </Text>
              </TouchableOpacity>
              {backupModalMode === 'import' ? (
                <>
                  <TouchableOpacity
                    style={[styles.saveBtn, { backgroundColor: colors.blue }]}
                    onPress={() => handleValidateAndImport('merge')}
                  >
                    <Text style={[styles.saveBtnText, { color: colors.white }]}>
                      Merge
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                    onPress={() => handleValidateAndImport('replace')}
                  >
                    <Text style={[styles.saveBtnText, { color: colors.onPrimary }]}>
                      Replace
                    </Text>
                  </TouchableOpacity>
                </>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 120,
    gap: 16,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  group: {
    gap: 9,
  },
  groupTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.25,
    paddingHorizontal: 4,
    color: '#20251D',
  },
  catHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  groupActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  groupCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  groupCardFlush: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  nameInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8.5,
    fontSize: 14,
  },
  savePill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  savePillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  segmentedControl: {
    flexDirection: 'row',
    borderRadius: 11,
    padding: 3,
    gap: 3,
  },
  segItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 7.5,
    borderRadius: 9,
  },
  segText: {
    fontSize: 13,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  notifSubSection: {
    paddingTop: 10,
    marginTop: 4,
    gap: 8,
  },
  notifSubLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  notifChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  notifChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  notifChipText: {
    fontSize: 12,
  },
  notifRecoveryBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    gap: 9,
    marginTop: 4,
  },
  notifRecoveryText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  notifActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8.5,
    paddingHorizontal: 12,
    borderRadius: 9,
    alignSelf: 'flex-start',
  },
  notifActionBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  linkRowText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    paddingTop: 10,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 12,
    marginTop: 1,
  },
  managePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  managePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  iconBtn: {
    padding: 6,
  },
  backupHint: {
    fontSize: 11.5,
    lineHeight: 16,
    paddingHorizontal: 4,
  },
  destructiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
  },
  destructiveText: {
    fontSize: 14,
    fontWeight: '700',
  },
  aboutTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '85%',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 16.5,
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
  manageScroll: {
    paddingVertical: 4,
  },
  modalBody: {
    padding: 18,
    gap: 14,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  pickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSelected: {
    borderWidth: 3,
    borderColor: '#0F172A44',
  },
  iconPickBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  fileBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  jsonBox: {
    borderWidth: 1,
    borderRadius: 11,
    padding: 12,
    minHeight: 190,
    maxHeight: 280,
    fontSize: 12,
    textAlignVertical: 'top',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    padding: 14,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  cancelText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  saveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
  saveBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
