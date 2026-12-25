import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PRIORITY_META, Task, TaskStatus } from '../lib/types';
import { useApp } from '../lib/AppContext';
import { RADIUS, SHADOWS } from '../lib/theme';
import {
  formatDateShort,
  formatTimeDisplay,
  isTaskOverdue,
} from '../lib/dateUtils';
import {
  CategoryBadge,
  OverdueBadge,
  StatusBadge,
} from './Badges';

interface TaskRowCardProps {
  task: Task;
  showDate?: boolean;
  embedded?: boolean;
  showDivider?: boolean;
  extraAction?: React.ReactNode;
  showActions?: boolean;
}

const STATUS_CYCLE: Record<TaskStatus, TaskStatus> = {
  Pending: 'In Progress',
  'In Progress': 'Completed',
  Completed: 'Pending',
};

export const TaskRowCard: React.FC<TaskRowCardProps> = ({
  task,
  showDate = true,
  embedded = false,
  showDivider = false,
  extraAction,
  showActions = true,
}) => {
  const {
    colors,
    getCategoryById,
    toggleTaskComplete,
    changeTaskStatus,
    openTaskDetail,
    openTaskForm,
    deleteTask,
    showConfirm,
  } = useApp();

  const category = getCategoryById(task.category_id);
  const overdue = isTaskOverdue(task);
  const isCompleted = task.status === 'Completed';
  const priorityColor = PRIORITY_META[task.priority].color;
  const subtasksTotal = task.subtasks?.length || 0;
  const subtasksDone =
    task.subtasks?.filter((s) => s.completed).length || 0;

  return (
    <View
      style={[
        embedded ? styles.embeddedRow : styles.card,
        !embedded && SHADOWS.sm,
        !embedded && {
          backgroundColor: isCompleted ? colors.completedBg : colors.solidSurface,
          borderColor: overdue ? `${colors.danger}44` : colors.border,
        },
        embedded && showDivider && {
          borderBottomWidth: 1,
          borderBottomColor: colors.borderLight,
        },
        isCompleted && { opacity: 0.78 },
      ]}
    >
      <View style={styles.mainRow}>
        <TouchableOpacity
          style={[
            styles.checkbox,
            {
              borderColor: isCompleted
                ? colors.success
                : task.priority === 'Low'
                ? colors.border
                : priorityColor,
              backgroundColor: isCompleted ? colors.success : 'transparent',
            },
          ]}
          onPress={() => toggleTaskComplete(task.id)}
          accessibilityLabel={
            isCompleted ? 'Reopen task' : 'Mark task as completed'
          }
          activeOpacity={0.7}
        >
          {isCompleted ? (
            <Ionicons name="checkmark" size={13} color={colors.white} />
          ) : null}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.content}
          onPress={() => openTaskDetail(task.id)}
          activeOpacity={0.7}
        >
          <Text
            style={[
              styles.title,
              { color: isCompleted ? colors.textMuted : colors.text },
              isCompleted && styles.titleDone,
            ]}
            numberOfLines={2}
          >
            {task.title}
          </Text>

          <View style={styles.metaRow}>
            {showDate && task.due_date ? (
              <View style={styles.infoChip}>
                <Ionicons
                  name="calendar-outline"
                  size={12}
                  color={overdue ? colors.danger : colors.textMuted}
                />
                <Text
                  style={[
                    styles.infoText,
                    { color: overdue ? colors.danger : colors.textSecondary },
                    overdue && { fontWeight: '600' },
                  ]}
                >
                  {formatDateShort(task.due_date)}
                </Text>
              </View>
            ) : null}

            {task.due_time ? (
              <View style={styles.infoChip}>
                <Ionicons
                  name="time-outline"
                  size={12}
                  color={colors.textMuted}
                />
                <Text style={[styles.infoText, { color: colors.textMuted }]}>
                  {formatTimeDisplay(task.due_time)}
                </Text>
              </View>
            ) : null}

            <CategoryBadge category={category} compact />

            {task.priority !== 'Medium' ? (
              <View style={styles.infoChip}>
                <View
                  style={[styles.prioDot, { backgroundColor: priorityColor }]}
                />
                <Text style={[styles.infoText, { color: priorityColor }]}>
                  {task.priority}
                </Text>
              </View>
            ) : null}

            {subtasksTotal > 0 ? (
              <View style={styles.infoChip}>
                <Ionicons
                  name="git-branch-outline"
                  size={11.5}
                  color={colors.textMuted}
                />
                <Text style={[styles.infoText, { color: colors.textMuted }]}>
                  {subtasksDone}/{subtasksTotal}
                </Text>
              </View>
            ) : null}

            {task.reminder_at && !isCompleted ? (
              <Ionicons
                name="notifications-outline"
                size={12}
                color={colors.primary}
              />
            ) : null}

            {overdue ? <OverdueBadge /> : null}

            {task.status === 'In Progress' ? (
              <StatusBadge
                status={task.status}
                onPress={() =>
                  changeTaskStatus(task.id, STATUS_CYCLE[task.status])
                }
              />
            ) : null}
          </View>
        </TouchableOpacity>

        {showActions ? (
          <View style={styles.actions}>
            {extraAction}
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => openTaskForm({ task })}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${task.title}`}
            >
              <Ionicons name="create-outline" size={16} color={colors.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() =>
                showConfirm({
                  title: 'Delete Task',
                  message: `Delete "${task.title}"?`,
                  confirmText: 'Delete',
                  destructive: true,
                  onConfirm: () => deleteTask(task.id),
                })
              }
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${task.title}`}
            >
              <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  embeddedRow: {
    backgroundColor: 'transparent',
    paddingHorizontal: 2,
    paddingVertical: 9,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 10.5,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  content: {
    flex: 1,
    gap: 5,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    letterSpacing: -0.15,
  },
  titleDone: {
    textDecorationLine: 'line-through',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 9,
  },
  infoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  prioDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  infoText: {
    fontSize: 12,
    fontWeight: '500',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  actionBtn: {
    padding: 5,
    borderRadius: 8,
  },
});
