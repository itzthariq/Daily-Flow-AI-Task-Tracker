import React, { useEffect, useMemo, useState } from 'react';
import {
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
import { STATUS_META, STATUS_OPTIONS, TaskStatus } from '../lib/types';
import { RADIUS, SHADOWS } from '../lib/theme';
import {
  formatDateLong,
  formatTimeDisplay,
  formatTimestampFull,
  isTaskOverdue,
} from '../lib/dateUtils';
import {
  CategoryBadge,
  OverdueBadge,
  PriorityBadge,
  StatusBadge,
} from './Badges';
import { DatePickerModal } from './DatePickerModal';

export const TaskDetailModal: React.FC = () => {
  const {
    detailTaskId,
    closeTaskDetail,
    tasks,
    activities,
    colors,
    isDark,
    getCategoryById,
    changeTaskStatus,
    toggleSubtask,
    updateTask,
    deleteTask,
    openTaskForm,
    showConfirm,
  } = useApp();

  const task = useMemo(
    () => tasks.find((t) => t.id === detailTaskId) || null,
    [tasks, detailTaskId]
  );

  const [notesDraft, setNotesDraft] = useState('');
  const [rescheduleOpen, setRescheduleOpen] = useState(false);

  useEffect(() => {
    if (task) {
      setNotesDraft(task.notes || '');
    }
  }, [task]);

  useEffect(() => {
    if (!detailTaskId || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTaskDetail();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailTaskId, closeTaskDetail]);

  const taskActivities = useMemo(() => {
    if (!task) return [];
    return activities.filter((a) => a.task_id === task.id);
  }, [activities, task]);

  if (!detailTaskId || !task) return null;

  const category = getCategoryById(task.category_id);
  const overdue = isTaskOverdue(task);

  const handleSaveNotes = async () => {
    if (notesDraft.trim() !== task.notes) {
      await updateTask(task.id, { notes: notesDraft });
    }
  };

  return (
    <Modal
      visible={!!detailTaskId}
      transparent
      animationType="fade"
      onRequestClose={closeTaskDetail}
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
          <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
            <View style={styles.topBadges}>
              <CategoryBadge category={category} />
              <PriorityBadge priority={task.priority} />
              {overdue ? <OverdueBadge /> : null}
            </View>
            <View style={styles.topActions}>
              <TouchableOpacity
                style={[
                  styles.iconActionBtn,
                  { backgroundColor: colors.bg, borderColor: colors.border },
                ]}
                onPress={() => {
                  closeTaskDetail();
                  openTaskForm({ task });
                }}
              >
                <Ionicons
                  name="create-outline"
                  size={15}
                  color={colors.primary}
                />
                <Text style={[styles.editText, { color: colors.primary }]}>
                  Edit
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.iconActionBtn,
                  { backgroundColor: colors.bg, borderColor: colors.border },
                ]}
                onPress={() =>
                  showConfirm({
                    title: 'Delete Task',
                    message: `Are you sure you want to delete "${task.title}"?`,
                    confirmText: 'Delete',
                    destructive: true,
                    onConfirm: () => deleteTask(task.id),
                  })
                }
              >
                <Ionicons name="trash-outline" size={15} color={colors.danger} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={closeTaskDetail}
                style={[
                  styles.closeBtn,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                <Ionicons name="close" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <Text
              style={[
                styles.title,
                {
                  color:
                    task.status === 'Completed'
                      ? colors.textSecondary
                      : colors.text,
                },
                task.status === 'Completed' && styles.titleCompleted,
              ]}
            >
              {task.title}
            </Text>

            {task.description ? (
              <Text
                style={[styles.description, { color: colors.textSecondary }]}
              >
                {task.description}
              </Text>
            ) : null}

            {/* Status Switcher */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
                STATUS
              </Text>
              <View style={styles.statusRow}>
                {STATUS_OPTIONS.map((st: TaskStatus) => {
                  const active = task.status === st;
                  const meta = STATUS_META[st];
                  return (
                    <TouchableOpacity
                      key={st}
                      style={[
                        styles.statusChip,
                        {
                          backgroundColor: colors.bg,
                          borderColor: colors.border,
                        },
                        active && {
                          backgroundColor: isDark ? meta.darkBg : meta.bg,
                          borderColor: meta.color,
                        },
                      ]}
                      onPress={() => changeTaskStatus(task.id, st)}
                    >
                      <Ionicons
                        name={meta.icon as any}
                        size={14}
                        color={active ? meta.color : colors.textSecondary}
                      />
                      <Text
                        style={[
                          styles.statusChipText,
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

            {/* Subtasks Checklist */}
            {task.subtasks && task.subtasks.length > 0 ? (
              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
                  SUBTASKS ({task.subtasks.filter((s) => s.completed).length}/
                  {task.subtasks.length})
                </Text>
                <View style={styles.subtaskList}>
                  {task.subtasks.map((st) => (
                    <TouchableOpacity
                      key={st.id}
                      style={[
                        styles.subtaskRow,
                        {
                          backgroundColor: 'transparent',
                          borderColor: colors.borderLight,
                        },
                      ]}
                      onPress={() => toggleSubtask(task.id, st.id)}
                    >
                      <Ionicons
                        name={st.completed ? 'checkbox' : 'square-outline'}
                        size={18}
                        color={
                          st.completed ? colors.success : colors.textMuted
                        }
                      />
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
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Metadata Grid */}
            <View
              style={[
                styles.metaGrid,
                { backgroundColor: 'transparent', borderColor: colors.border },
              ]}
            >
              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                  Due Date & Time
                </Text>
                <View style={styles.metaValueRow}>
                  <Ionicons
                    name="calendar-outline"
                    size={14}
                    color={overdue ? colors.danger : colors.primary}
                  />
                  <Text
                    style={[
                      styles.metaValue,
                      { color: overdue ? colors.danger : colors.text },
                    ]}
                  >
                    {task.due_date
                      ? `${formatDateLong(task.due_date)}${
                          task.due_time
                            ? ` at ${formatTimeDisplay(task.due_time)}`
                            : ''
                        }`
                      : 'No due date'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => setRescheduleOpen(true)}
                  style={styles.rescheduleLink}
                >
                  <Text
                    style={[styles.rescheduleText, { color: colors.primary }]}
                  >
                    {task.due_date ? 'Reschedule' : 'Set due date'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                  Reminder
                </Text>
                <View style={styles.metaValueRow}>
                  <Ionicons
                    name={
                      task.reminder_at
                        ? 'notifications-outline'
                        : 'notifications-off-outline'
                    }
                    size={14}
                    color={task.reminder_at ? colors.primary : colors.textMuted}
                  />
                  <Text style={[styles.metaValue, { color: colors.text }]}>
                    {task.reminder_at
                      ? formatTimestampFull(task.reminder_at)
                      : 'Off'}
                  </Text>
                </View>
              </View>

              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                  Created
                </Text>
                <Text style={[styles.metaValue, { color: colors.text }]}>
                  {formatTimestampFull(task.created_at)}
                </Text>
                {task.estimated_minutes ? (
                  <Text
                    style={[
                      styles.metaLabel,
                      { color: colors.primary, marginTop: 4 },
                    ]}
                  >
                    Est. duration: {task.estimated_minutes}m
                  </Text>
                ) : null}
              </View>

              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                  Current State
                </Text>
                <StatusBadge status={task.status} />
                {task.completed_at ? (
                  <Text
                    style={[styles.completedAtText, { color: colors.success }]}
                  >
                    Completed {formatTimestampFull(task.completed_at)}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Editable Notes */}
            <View style={styles.section}>
              <View style={styles.notesHeader}>
                <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
                  NOTES
                </Text>
                {notesDraft.trim() !== task.notes ? (
                  <TouchableOpacity
                    style={[
                      styles.saveNotesBtn,
                      { backgroundColor: colors.primary },
                    ]}
                    onPress={handleSaveNotes}
                  >
                    <Text
                      style={[styles.saveNotesText, { color: colors.onPrimary }]}
                    >
                      Save
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <TextInput
                style={[
                  styles.notesInput,
                  {
                    backgroundColor: colors.bg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                value={notesDraft}
                onChangeText={setNotesDraft}
                onBlur={handleSaveNotes}
                placeholder="Write notes or thoughts..."
                placeholderTextColor={colors.textMuted}
                multiline
              />
            </View>

            {/* Activity History */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
                ACTIVITY
              </Text>
              {taskActivities.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  No activity logged yet.
                </Text>
              ) : (
                <View
                  style={[styles.timeline, { borderLeftColor: colors.border }]}
                >
                  {taskActivities.map((act) => (
                    <View key={act.id} style={styles.timelineItem}>
                      <View
                        style={[
                          styles.timelineDot,
                          { backgroundColor: colors.primary },
                        ]}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.timelineTitle, { color: colors.text }]}
                        >
                          {act.activity_type.replace('_', ' ')}
                          {act.new_value ? ` — ${act.new_value}` : ''}
                        </Text>
                        <Text
                          style={[
                            styles.timelineTime,
                            { color: colors.textMuted },
                          ]}
                        >
                          {formatTimestampFull(act.activity_timestamp)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </View>

      <DatePickerModal
        visible={rescheduleOpen}
        value={task.due_date}
        title="Schedule Due Date"
        allowClear
        onSelect={(newDate) => updateTask(task.id, { due_date: newDate })}
        onClose={() => setRescheduleOpen(false)}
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
  card: {
    width: '100%',
    maxWidth: 580,
    maxHeight: '90%',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    flexWrap: 'wrap',
  },
  topBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  iconActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  editText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: 20,
    gap: 18,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 27,
    letterSpacing: -0.3,
  },
  titleCompleted: {
    textDecorationLine: 'line-through',
  },
  description: {
    fontSize: 14.5,
    lineHeight: 21,
  },
  emptyText: {
    fontSize: 13,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  statusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  statusChipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  subtaskList: {
    gap: 6,
  },
  subtaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  subtaskText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  metaItem: {
    width: '47%',
    minWidth: 175,
    gap: 4,
  },
  metaLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  metaValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaValue: {
    fontSize: 13.5,
    fontWeight: '600',
    flex: 1,
  },
  rescheduleLink: {
    marginTop: 2,
  },
  rescheduleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  completedAtText: {
    fontSize: 11.5,
    marginTop: 2,
  },
  notesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  saveNotesBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  saveNotesText: {
    fontSize: 12,
    fontWeight: '600',
  },
  notesInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    minHeight: 76,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  timeline: {
    gap: 10,
    borderLeftWidth: 1.5,
    paddingLeft: 14,
    marginLeft: 5,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  timelineDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginLeft: -18.5,
    marginTop: 5,
  },
  timelineTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  timelineTime: {
    fontSize: 11.5,
    marginTop: 1,
  },
});
