import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/AppContext';
import {
  CATEGORY_COLORS,
  PRIORITY_META,
  PRIORITY_OPTIONS,
  Priority,
  STATUS_META,
  STATUS_OPTIONS,
  Subtask,
  TaskStatus,
} from '../lib/types';
import { RADIUS, SHADOWS } from '../lib/theme';
import {
  addDaysISO,
  computeReminderISO,
  formatDateShort,
  generateId,
  getTodayISO,
} from '../lib/dateUtils';
import { DatePickerModal } from './DatePickerModal';


const DURATION_PRESETS = [15, 30, 45, 60, 90];
const REMINDER_OFFSETS = [
  { label: 'Off', value: -1 },
  { label: 'At due time', value: 0 },
  { label: '5m before', value: 5 },
  { label: '15m before', value: 15 },
  { label: '30m before', value: 30 },
  { label: '1h before', value: 60 },
];

function inferReminderOffset(
  dueDate: string,
  dueTime: string,
  reminderAt: string | null
): number {
  if (!reminderAt) return -1;
  const remMs = new Date(reminderAt).getTime();
  if (isNaN(remMs)) return 0;
  const baseISO = computeReminderISO(dueDate || getTodayISO(), dueTime, 0);
  if (!baseISO) return 0;
  const baseMs = new Date(baseISO).getTime();
  const diffMin = Math.round((baseMs - remMs) / 60000);
  const known = [0, 5, 15, 30, 60];
  return known.includes(diffMin) ? diffMin : 0;
}

export const TaskFormModal: React.FC = () => {
  const {
    taskFormVisible,
    taskFormOptions,
    closeTaskForm,
    categories,
    settings,
    permissionInfo,
    colors,
    isDark,
    createTask,
    updateTask,
    createCategory,
  } = useApp();

  const editingTask = taskFormOptions.task || null;
  const isEditing = !!editingTask;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [status, setStatus] = useState<TaskStatus>('Pending');
  const [reminderOffset, setReminderOffset] = useState<number>(-1);
  const [estimatedMinutes, setEstimatedMinutes] = useState<string>('');
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [newSubtaskText, setNewSubtaskText] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [showDuePicker, setShowDuePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [timeHour, setTimeHour] = useState('09');
  const [timeMinute, setTimeMinute] = useState('00');
  const [timePeriod, setTimePeriod] = useState<'AM' | 'PM'>('AM');

  const [addingCategory, setAddingCategory] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  useEffect(() => {
    if (!taskFormVisible) return;
    setErrorMsg('');
    setAddingCategory(false);
    setNewCatName('');
    setNewSubtaskText('');

    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setCategoryId(editingTask.category_id);
      setDueDate(editingTask.due_date || '');
      setDueTime(editingTask.due_time || '');
      setPriority(editingTask.priority);
      setStatus(editingTask.status);
      setSubtasks(editingTask.subtasks || []);
      setEstimatedMinutes(
        editingTask.estimated_minutes
          ? String(editingTask.estimated_minutes)
          : ''
      );
      setNotes(editingTask.notes || '');
      setReminderOffset(
        inferReminderOffset(
          editingTask.due_date || '',
          editingTask.due_time || '',
          editingTask.reminder_at
        )
      );
    } else {
      setTitle(taskFormOptions.prefillTitle || '');
      setDescription('');
      setCategoryId(
        taskFormOptions.prefillCategoryId !== undefined
          ? taskFormOptions.prefillCategoryId
          : null
      );
      setDueDate(taskFormOptions.prefillDate ?? '');
      setDueTime('');
      setPriority('Medium');
      setStatus('Pending');
      setReminderOffset(-1);
      setEstimatedMinutes('');
      setSubtasks([]);
      setNotes('');
    }
  }, [taskFormVisible, editingTask, taskFormOptions]);

  useEffect(() => {
    if (!taskFormVisible || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTaskForm();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [taskFormVisible, closeTaskForm]);

  if (!taskFormVisible) return null;

  const today = getTodayISO();

  const handleAddSubtask = () => {
    const trimmed = newSubtaskText.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [
      ...prev,
      { id: generateId('sub'), title: trimmed, completed: false },
    ]);
    setNewSubtaskText('');
  };

  const handleSave = async () => {
    if (!title.trim()) {
      setErrorMsg('Please enter a task title.');
      return;
    }

    let reminderAt: string | null = null;
    if (reminderOffset >= 0) {
      const targetDate = dueDate || today;
      reminderAt = computeReminderISO(targetDate, dueTime, reminderOffset);
    }

    const parsedDuration = Number(estimatedMinutes);
    const payload = {
      title,
      description,
      category_id: categoryId,
      due_date: dueDate,
      due_time: dueTime,
      priority,
      status,
      notes,
      subtasks,
      estimated_minutes:
        !isNaN(parsedDuration) && parsedDuration > 0
          ? Math.min(480, Math.round(parsedDuration))
          : null,
      reminder_at: reminderAt,
    };

    if (isEditing && editingTask) {
      await updateTask(editingTask.id, payload);
    } else {
      await createTask(payload);
    }
    closeTaskForm();
  };

  const handleInlineCreateCategory = async () => {
    if (!newCatName.trim()) return;
    const created = await createCategory({
      category_name: newCatName,
      description: '',
      color: CATEGORY_COLORS[categories.length % CATEGORY_COLORS.length],
      icon: 'pricetag-outline',
    });
    setCategoryId(created.id);
    setAddingCategory(false);
    setNewCatName('');
  };

  return (
    <Modal
      visible={taskFormVisible}
      transparent
      animationType="fade"
      onRequestClose={closeTaskForm}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
      >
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
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.headerTitle, { color: colors.text }]}>
                {isEditing ? 'Edit Task' : 'New Task'}
              </Text>
              <Text style={[styles.headerSub, { color: colors.textMuted }]}>
                {isEditing
                  ? 'Update task details, subtasks or reminder'
                  : 'Capture a task with optional date & category'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={closeTaskForm}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceMuted }]}
            >
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {errorMsg ? (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: colors.dangerLight,
                  },
                ]}
              >
                <Ionicons name="alert-circle" size={15} color={colors.danger} />
                <Text style={[styles.errorText, { color: colors.danger }]}>
                  {errorMsg}
                </Text>
              </View>
            ) : null}

            {/* Title */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Title *
              </Text>
              <TextInput
                style={[
                  styles.input,
                  styles.titleInput,
                  {
                    backgroundColor: colors.bg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={title}
                onChangeText={(t) => {
                  setTitle(t);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="What needs to get done?"
                placeholderTextColor={colors.textMuted}
                returnKeyType="next"
              />
            </View>

            {/* Description */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Description
              </Text>
              <TextInput
                style={[
                  styles.input,
                  styles.textArea,
                  {
                    backgroundColor: colors.bg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={description}
                onChangeText={setDescription}
                placeholder="Add helpful context..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={2}
              />
            </View>

            {/* Category */}
            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Category
                </Text>
                <TouchableOpacity
                  onPress={() => setAddingCategory((v) => !v)}
                  style={styles.inlineLink}
                >
                  <Ionicons
                    name={
                      addingCategory
                        ? 'close-circle-outline'
                        : 'add-circle-outline'
                    }
                    size={14}
                    color={colors.primary}
                  />
                  <Text
                    style={[styles.inlineLinkText, { color: colors.primary }]}
                  >
                    {addingCategory ? 'Cancel' : 'New Category'}
                  </Text>
                </TouchableOpacity>
              </View>

              {addingCategory ? (
                <View
                  style={[
                    styles.inlineCatBox,
                    {
                      backgroundColor: colors.primaryLight,
                      borderColor: colors.primaryBorder,
                    },
                  ]}
                >
                  <TextInput
                    style={[
                      styles.input,
                      {
                        flex: 1,
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                    value={newCatName}
                    onChangeText={setNewCatName}
                    placeholder="Category name"
                    placeholderTextColor={colors.textMuted}
                  />
                  <TouchableOpacity
                    style={[
                      styles.inlineCatSave,
                      { backgroundColor: colors.primary },
                    ]}
                    onPress={handleInlineCreateCategory}
                  >
                    <Text
                      style={[styles.inlineCatSaveText, { color: colors.onPrimary }]}
                    >
                      Add
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <View style={styles.chipWrap}>
                <TouchableOpacity
                  style={[
                    styles.selectChip,
                    { backgroundColor: colors.bg, borderColor: colors.border },
                    categoryId === null && {
                      backgroundColor: colors.primaryLight,
                      borderColor: colors.primaryBorder,
                    },
                  ]}
                  onPress={() => setCategoryId(null)}
                >
                  <Text
                    style={[
                      styles.selectChipText,
                      { color: colors.textSecondary },
                      categoryId === null && {
                        color: colors.primary,
                        fontWeight: '700',
                      },
                    ]}
                  >
                    None
                  </Text>
                </TouchableOpacity>

                {categories.map((cat) => {
                  const active = categoryId === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.selectChip,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                        },
                        active && {
                          backgroundColor: `${cat.color}18`,
                          borderColor: cat.color,
                        },
                      ]}
                      onPress={() => setCategoryId(cat.id)}
                    >
                      <View
                        style={[
                          styles.catDot,
                          { backgroundColor: cat.color },
                        ]}
                      />
                      <Text
                        style={[
                          styles.selectChipText,
                          { color: colors.textSecondary },
                          active && { color: cat.color, fontWeight: '700' },
                        ]}
                      >
                        {cat.category_name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Due Date & Time */}
            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1, minWidth: 165 }]}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Due Date
                </Text>
                <TouchableOpacity
                  style={[
                    styles.dateInputBtn,
                    { backgroundColor: colors.bg, borderColor: colors.border },
                  ]}
                  onPress={() => setShowDuePicker(true)}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={15}
                    color={colors.primary}
                  />
                  <Text style={[styles.dateInputText, { color: colors.text }]}>
                    {dueDate
                      ? `${formatDateShort(dueDate)} (${dueDate})`
                      : 'No due date'}
                  </Text>
                </TouchableOpacity>
                <View style={styles.miniRow}>
                  <TouchableOpacity
                    style={[
                      styles.miniChip,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                      },
                    ]}
                    onPress={() => setDueDate(today)}
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Today
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.miniChip,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                      },
                    ]}
                    onPress={() => setDueDate(addDaysISO(today, 1))}
                  >
                    <Text
                      style={[
                        styles.miniChipText,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Tomorrow
                    </Text>
                  </TouchableOpacity>
                  {dueDate ? (
                    <TouchableOpacity
                      style={[
                        styles.miniChip,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                        },
                      ]}
                      onPress={() => {
                        setDueDate('');
                        setDueTime('');
                        setReminderOffset(-1);
                      }}
                    >
                      <Text
                        style={[styles.miniChipText, { color: colors.danger }]}
                      >
                        Clear
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              <View style={[styles.field, { flex: 1, minWidth: 155 }]}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Time
                </Text>
                <TouchableOpacity
                  style={[
                    styles.dateInputBtn,
                    { backgroundColor: colors.bg, borderColor: colors.border },
                  ]}
                  onPress={() => {
                    if (dueTime) {
                      const [hourPart, minutePart] = dueTime.split(':');
                      const hour24 = Number(hourPart);
                      setTimeHour(String(hour24 % 12 || 12).padStart(2, '0'));
                      setTimeMinute(minutePart || '00');
                      setTimePeriod(hour24 >= 12 ? 'PM' : 'AM');
                    }
                    setShowTimePicker(true);
                  }}
                >
                  <Ionicons name="time-outline" size={15} color={colors.primary} />
                  <Text style={[styles.dateInputText, { color: colors.text }]}>
                    {dueTime
                      ? (() => {
                          const [h, m] = dueTime.split(':').map(Number);
                          return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
                        })()
                      : 'Select time'}
                  </Text>
                  {dueTime ? (
                    <TouchableOpacity onPress={() => setDueTime('')}>
                      <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                  ) : null}
                </TouchableOpacity>
              </View>
            </View>

            {/* Reminder */}
            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>
                  Reminder
                </Text>
                {reminderOffset < 0 ? (
                  <TouchableOpacity
                    onPress={() => {
                      setReminderOffset(settings.defaultReminderMinutes ?? 15);
                      if (!dueDate) setDueDate(today);
                    }}
                  >
                    <Text
                      style={[styles.inlineLinkText, { color: colors.primary }]}
                    >
                      Use default (
                      {settings.defaultReminderMinutes === 0
                        ? 'At due time'
                        : `${settings.defaultReminderMinutes}m before`}
                      )
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <View style={styles.chipWrap}>
                {REMINDER_OFFSETS.map((opt) => {
                  const active = reminderOffset === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.label}
                      style={[
                        styles.selectChip,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                        },
                        active && {
                          backgroundColor: colors.primaryLight,
                          borderColor: colors.primaryBorder,
                        },
                      ]}
                      onPress={() => {
                        setReminderOffset(opt.value);
                        if (opt.value >= 0 && !dueDate) {
                          setDueDate(today);
                        }
                      }}
                    >
                      <Ionicons
                        name={
                          opt.value < 0
                            ? 'notifications-off-outline'
                            : 'notifications-outline'
                        }
                        size={13}
                        color={active ? colors.primary : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.selectChipText,
                          { color: colors.textSecondary },
                          active && { color: colors.primary, fontWeight: '700' },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {reminderOffset >= 0 &&
              (!settings.notificationsEnabled ||
                (Platform.OS !== 'web' &&
                  permissionInfo.status === 'denied')) ? (
                <Text style={[styles.hintText, { color: colors.warning }]}>
                  {Platform.OS !== 'web' && permissionInfo.status === 'denied'
                    ? 'Notification permission is denied. Enable it in Settings to receive alerts.'
                    : 'Notifications are turned off in Settings.'}
                </Text>
              ) : null}
            </View>

            {/* Priority & Status */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Priority
              </Text>
              <View style={styles.chipWrap}>
                {PRIORITY_OPTIONS.map((p) => {
                  const active = priority === p;
                  const meta = PRIORITY_META[p];
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[
                        styles.selectChip,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                        },
                        active && {
                          backgroundColor: isDark ? meta.darkBg : meta.bg,
                          borderColor: meta.color,
                        },
                      ]}
                      onPress={() => setPriority(p)}
                    >
                      <View
                        style={[styles.dot, { backgroundColor: meta.color }]}
                      />
                      <Text
                        style={[
                          styles.selectChipText,
                          { color: colors.textSecondary },
                          active && { color: meta.color, fontWeight: '700' },
                        ]}
                      >
                        {p}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Status
              </Text>
              <View style={styles.chipWrap}>
                {STATUS_OPTIONS.map((st) => {
                  const active = status === st;
                  const meta = STATUS_META[st];
                  return (
                    <TouchableOpacity
                      key={st}
                      style={[
                        styles.selectChip,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                        },
                        active && {
                          backgroundColor: isDark ? meta.darkBg : meta.bg,
                          borderColor: meta.color,
                        },
                      ]}
                      onPress={() => setStatus(st)}
                    >
                      <Ionicons
                        name={meta.icon as any}
                        size={13}
                        color={active ? meta.color : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.selectChipText,
                          { color: colors.textSecondary },
                          active && { color: meta.color, fontWeight: '700' },
                        ]}
                      >
                        {st}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Estimated Duration (Optional) */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Estimated Duration (Optional)
              </Text>
              <View style={styles.chipWrap}>
                {DURATION_PRESETS.map((mins) => {
                  const active = Number(estimatedMinutes) === mins;
                  return (
                    <TouchableOpacity
                      key={mins}
                      style={[
                        styles.selectChip,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                        },
                        active && {
                          backgroundColor: colors.primaryLight,
                          borderColor: colors.primaryBorder,
                        },
                      ]}
                      onPress={() =>
                        setEstimatedMinutes(active ? '' : String(mins))
                      }
                    >
                      <Text
                        style={[
                          styles.selectChipText,
                          { color: colors.textSecondary },
                          active && { color: colors.primary, fontWeight: '700' },
                        ]}
                      >
                        {mins}m
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <TextInput
                  style={[
                    styles.input,
                    {
                      width: 90,
                      paddingVertical: 6,
                      backgroundColor: colors.bg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={estimatedMinutes}
                  onChangeText={setEstimatedMinutes}
                  keyboardType="numeric"
                  placeholder="Min"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </View>

            {/* Subtasks */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Subtasks
              </Text>
              <View style={styles.subtaskInputRow}>
                <TextInput
                  style={[
                    styles.input,
                    {
                      flex: 1,
                      backgroundColor: colors.bg,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={newSubtaskText}
                  onChangeText={setNewSubtaskText}
                  placeholder="Add a step or checklist item..."
                  placeholderTextColor={colors.textMuted}
                  returnKeyType="done"
                  onSubmitEditing={handleAddSubtask}
                />
                <TouchableOpacity
                  style={[styles.subAddBtn, { backgroundColor: colors.primary }]}
                  onPress={handleAddSubtask}
                >
                  <Ionicons name="add" size={18} color={colors.onPrimary} />
                </TouchableOpacity>
              </View>
              {subtasks.length > 0 ? (
                <View style={styles.subtaskList}>
                  {subtasks.map((st) => (
                    <View
                      key={st.id}
                      style={[
                        styles.subtaskRow,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <TouchableOpacity
                        onPress={() =>
                          setSubtasks((prev) =>
                            prev.map((item) =>
                              item.id === st.id
                                ? { ...item, completed: !item.completed }
                                : item
                            )
                          )
                        }
                      >
                        <Ionicons
                          name={st.completed ? 'checkbox' : 'square-outline'}
                          size={18}
                          color={
                            st.completed ? colors.success : colors.textMuted
                          }
                        />
                      </TouchableOpacity>
                      <Text
                        style={[
                          styles.subtaskText,
                          {
                            color: st.completed
                              ? colors.textMuted
                              : colors.text,
                          },
                          st.completed && {
                            textDecorationLine: 'line-through',
                          },
                        ]}
                      >
                        {st.title}
                      </Text>
                      <TouchableOpacity
                        onPress={() =>
                          setSubtasks((prev) =>
                            prev.filter((item) => item.id !== st.id)
                          )
                        }
                      >
                        <Ionicons
                          name="close-circle-outline"
                          size={17}
                          color={colors.textMuted}
                        />
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            {/* Notes */}
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Notes
              </Text>
              <TextInput
                style={[
                  styles.input,
                  styles.textArea,
                  {
                    backgroundColor: colors.bg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={notes}
                onChangeText={setNotes}
                placeholder="Additional notes..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={3}
              />
            </View>
          </ScrollView>

          <View
            style={[
              styles.footer,
              {
                borderTopColor: colors.border,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <TouchableOpacity
              style={[styles.cancelBtn, { borderColor: colors.border }]}
              onPress={closeTaskForm}
            >
              <Text
                style={[styles.cancelBtnText, { color: colors.textSecondary }]}
              >
                Cancel
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.primary }]}
              onPress={handleSave}
              activeOpacity={0.85}
            >
              <Ionicons name="checkmark" size={16} color={colors.onPrimary} />
              <Text style={[styles.saveBtnText, { color: colors.onPrimary }]}>
                {isEditing ? 'Save Changes' : 'Create Task'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      <Modal
        visible={showTimePicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowTimePicker(false)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.timePickerCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Due Time</Text>
            <Text style={[styles.hintText, { color: colors.textMuted }]}>Choose the due hour, minute and AM/PM.</Text>
            <View style={styles.timePickerColumns}>
              <View style={styles.timePickerColumn}>
                <Text style={[styles.timeColumnLabel, { color: colors.textMuted }]}>HOUR</Text>
                <ScrollView style={styles.timePickerList} contentContainerStyle={styles.timePickerListContent} showsVerticalScrollIndicator={false}>
                {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((hour) => (
                  <TouchableOpacity key={hour} onPress={() => setTimeHour(hour)} style={[styles.timeOption, { backgroundColor: timeHour === hour ? colors.primaryLight : colors.surfaceMuted }]}>
                    <Text style={{ color: timeHour === hour ? colors.primary : colors.text }}>{hour}</Text>
                  </TouchableOpacity>
                ))}
                </ScrollView>
              </View>
              <View style={styles.timePickerColumn}>
                <Text style={[styles.timeColumnLabel, { color: colors.textMuted }]}>MINUTE</Text>
                <ScrollView style={styles.timePickerList} contentContainerStyle={styles.timePickerListContent} showsVerticalScrollIndicator={false}>
                {['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'].map((minute) => (
                  <TouchableOpacity key={minute} onPress={() => setTimeMinute(minute)} style={[styles.timeOption, { backgroundColor: timeMinute === minute ? colors.primaryLight : colors.surfaceMuted }]}>
                    <Text style={{ color: timeMinute === minute ? colors.primary : colors.text }}>{minute}</Text>
                  </TouchableOpacity>
                ))}
                </ScrollView>
              </View>
              <View style={styles.timePickerColumn}>
                <Text style={[styles.timeColumnLabel, { color: colors.textMuted }]}>PERIOD</Text>
                {(['AM', 'PM'] as const).map((period) => (
                  <TouchableOpacity key={period} onPress={() => setTimePeriod(period)} style={[styles.timeOption, { backgroundColor: timePeriod === period ? colors.primaryLight : colors.surfaceMuted }]}>
                    <Text style={{ color: timePeriod === period ? colors.primary : colors.text }}>{period}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={styles.timePickerActions}>
              <TouchableOpacity onPress={() => setShowTimePicker(false)} style={[styles.cancelBtn, { borderColor: colors.border }]}>
                <Text style={[styles.cancelBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => {
                let hour = Number(timeHour) % 12;
                if (timePeriod === 'PM') hour += 12;
                setDueTime(`${String(hour).padStart(2, '0')}:${timeMinute}`);
                setShowTimePicker(false);
              }} style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
                <Text style={[styles.saveBtnText, { color: colors.onPrimary }]}>Set time</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <DatePickerModal
        visible={showDuePicker}
        value={dueDate}
        title="Select Due Date"
        allowClear
        onSelect={setDueDate}
        onClose={() => setShowDuePicker(false)}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  modalCard: {
    width: '100%',
    maxWidth: 580,
    maxHeight: '92%',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerTitle: {
    fontSize: 17.5,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  headerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: 20,
    gap: 15,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  inlineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inlineLinkText: {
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
  titleInput: {
    fontSize: 15,
    fontWeight: '600',
  },
  textArea: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  inlineCatBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
    gap: 8,
  },
  inlineCatSave: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 9,
  },
  inlineCatSaveText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  selectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  selectChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  twoCol: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  dateInputBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10.5,
  },
  dateInputText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  timePickerCard: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '80%',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 24,
    gap: 18,
  },
  timePickerColumns: {
    flexDirection: 'row',
    gap: 8,
    height: 260,
    gap: 12,
  },
  timePickerColumn: {
    flex: 1,
    minWidth: 0,
    gap: 10,
  },
  timePickerList: {
    flex: 1,
    minHeight: 0,
  },
  timePickerListContent: {
    gap: 8,
    paddingVertical: 4,
  },
  timeColumnLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
  },
  timeOption: {
    minHeight: 44,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePickerActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  miniRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  miniChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  hintText: {
    fontSize: 12,
    fontWeight: '500',
  },
  subtaskInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  subAddBtn: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtaskList: {
    gap: 6,
    marginTop: 4,
  },
  subtaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  subtaskText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  cancelBtn: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  cancelBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  saveBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
