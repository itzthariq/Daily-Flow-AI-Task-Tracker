import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/AppContext';
import { PRIORITY_META, Task } from '../lib/types';
import { RADIUS, SHADOWS } from '../lib/theme';
import {
  addDaysISO,
  formatDateLong,
  getMonthGrid,
  getTodayISO,
  getWeekDates,
  parseISODate,
  sortTasksChronologically,
} from '../lib/dateUtils';
import { EmptyState } from '../components/Badges';
import { TaskRowCard } from '../components/TaskRowCard';
import { DatePickerModal } from '../components/DatePickerModal';
import { GlassSurface } from '../components/GlassView';

type ViewMode = 'month' | 'week';
const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const CalendarScreen: React.FC = () => {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;

  const { tasks, colors, openTaskForm, updateTask } = useApp();
  const today = getTodayISO();

  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [selectedDate, setSelectedDate] = useState(today);
  const initialDate = parseISODate(today);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [rescheduleTask, setRescheduleTask] = useState<Task | null>(null);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.due_date) continue;
      const arr = map.get(t.due_date) || [];
      arr.push(t);
      map.set(t.due_date, arr);
    }
    return map;
  }, [tasks]);

  const selectedDayTasks = useMemo(() => {
    return sortTasksChronologically(tasksByDate.get(selectedDate) || []);
  }, [tasksByDate, selectedDate]);

  const monthGrid = useMemo(
    () => getMonthGrid(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const headerTitle =
    viewMode === 'month'
      ? new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        })
      : `${parseISODate(weekDates[0]).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        })} – ${parseISODate(weekDates[6]).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        })}`;

  const handleShift = (delta: number) => {
    if (viewMode === 'month') {
      const d = new Date(viewYear, viewMonth + delta, 1);
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    } else {
      const shifted = addDaysISO(selectedDate, delta * 7);
      setSelectedDate(shifted);
      const d = parseISODate(shifted);
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  };

  const jumpToToday = () => {
    const d = parseISODate(today);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
    setSelectedDate(today);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.layout, isWide && styles.layoutWide]}>
        {/* Glass Calendar Card */}
        <GlassSurface
          intensity={38}
          style={[styles.card, isWide && { flex: 1.35 }]}
        >
          <View style={styles.calHeader}>
            <View style={styles.navGroup}>
              <TouchableOpacity
                style={[styles.navBtn, { backgroundColor: colors.surfaceMuted }]}
                onPress={() => handleShift(-1)}
              >
                <Ionicons name="chevron-back" size={16} color={colors.text} />
              </TouchableOpacity>
              <Text style={[styles.calTitle, { color: colors.text }]}>
                {headerTitle}
              </Text>
              <TouchableOpacity
                style={[styles.navBtn, { backgroundColor: colors.surfaceMuted }]}
                onPress={() => handleShift(1)}
              >
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={colors.text}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.calControls}>
              <TouchableOpacity
                style={[
                  styles.todayChip,
                  { backgroundColor: colors.primaryLight },
                ]}
                onPress={jumpToToday}
              >
                <Text style={[styles.todayChipText, { color: colors.primary }]}>
                  Today
                </Text>
              </TouchableOpacity>

              <View
                style={[
                  styles.modeSwitch,
                  { backgroundColor: colors.surfaceMuted },
                ]}
              >
                {(['month', 'week'] as ViewMode[]).map((m) => {
                  const active = viewMode === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      style={[
                        styles.modeBtn,
                        active && {
                          backgroundColor: colors.surfaceElevated,
                          ...SHADOWS.sm,
                        },
                      ]}
                      onPress={() => setViewMode(m)}
                    >
                      <Text
                        style={[
                          styles.modeBtnText,
                          {
                            color: active ? colors.text : colors.textMuted,
                            fontWeight: active ? '700' : '500',
                          },
                        ]}
                      >
                        {m === 'month' ? 'Month' : 'Week'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAY_HEADERS.map((w, idx) => (
              <Text
                key={`${w}_${idx}`}
                style={[styles.weekdayLabel, { color: colors.textMuted }]}
              >
                {w}
              </Text>
            ))}
          </View>

          {viewMode === 'month' ? (
            <View style={styles.monthGrid}>
              {monthGrid.map((iso, idx) => {
                if (!iso) {
                  return <View key={`blank_${idx}`} style={styles.monthCell} />;
                }
                const dayTasks = tasksByDate.get(iso) || [];
                const isToday = iso === today;
                const isSelected = iso === selectedDate;
                const dayNum = Number(iso.slice(8, 10));

                return (
                  <TouchableOpacity
                    key={iso}
                    style={styles.monthCell}
                    onPress={() => setSelectedDate(iso)}
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.dayRing,
                        isSelected && {
                          backgroundColor: colors.primaryLight,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.dayCircle,
                          isToday &&
                            !isSelected && {
                              borderWidth: 1.5,
                              borderColor: colors.primary,
                            },
                          isSelected && { backgroundColor: colors.primary },
                        ]}
                      >
                        <Text
                          style={[
                            styles.cellNum,
                            {
                              color: isSelected
                                ? colors.onPrimary
                                : isToday
                                ? colors.primary
                                : colors.text,
                              fontWeight:
                                isSelected || isToday ? '700' : '500',
                            },
                          ]}
                        >
                          {dayNum}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.dotsWrap}>
                      {dayTasks.slice(0, 3).map((t) => (
                        <View
                          key={t.id}
                          style={[
                            styles.taskDot,
                            {
                              backgroundColor:
                                t.status === 'Completed'
                                  ? colors.success
                                  : PRIORITY_META[t.priority].color,
                            },
                          ]}
                        />
                      ))}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <View style={styles.weekGrid}>
              {weekDates.map((iso) => {
                const dayTasks = sortTasksChronologically(
                  tasksByDate.get(iso) || []
                );
                const isToday = iso === today;
                const isSelected = iso === selectedDate;
                const dayNum = Number(iso.slice(8, 10));
                return (
                  <TouchableOpacity
                    key={iso}
                    style={[
                      styles.weekCol,
                      isSelected && {
                        backgroundColor: colors.primaryLight,
                        borderColor: colors.primaryBorder,
                      },
                    ]}
                    onPress={() => setSelectedDate(iso)}
                    activeOpacity={0.75}
                  >
                    <View
                      style={[
                        styles.dayCircle,
                        isToday &&
                          !isSelected && {
                            borderWidth: 1.5,
                            borderColor: colors.primary,
                          },
                        isSelected && { backgroundColor: colors.primary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.cellNum,
                          {
                            color: isSelected
                              ? colors.onPrimary
                              : isToday
                              ? colors.primary
                              : colors.text,
                            fontWeight: isSelected || isToday ? '700' : '600',
                          },
                        ]}
                      >
                        {dayNum}
                      </Text>
                    </View>
                    <View style={styles.weekDotsWrap}>
                      {dayTasks.slice(0, 4).map((t) => (
                        <View
                          key={t.id}
                          style={[
                            styles.taskDot,
                            {
                              backgroundColor:
                                t.status === 'Completed'
                                  ? colors.success
                                  : PRIORITY_META[t.priority].color,
                            },
                          ]}
                        />
                      ))}
                    </View>
                    {dayTasks.length > 0 ? (
                      <Text
                        style={[
                          styles.weekCount,
                          {
                            color: isSelected
                              ? colors.primary
                              : colors.textMuted,
                          },
                        ]}
                      >
                        {dayTasks.length}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </GlassSurface>

        {/* Clean Solid Selected Day Agenda */}
        <View
          style={[
            styles.card,
            SHADOWS.sm,
            {
              backgroundColor: colors.solidSurface,
              borderWidth: 1,
              borderColor: colors.border,
            },
            isWide && { flex: 1 },
          ]}
        >
          <View style={styles.dayPanelHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.dayPanelTitle, { color: colors.text }]}>
                {formatDateLong(selectedDate)}
              </Text>
              <Text style={[styles.dayPanelSub, { color: colors.textMuted }]}>
                {selectedDayTasks.length}{' '}
                {selectedDayTasks.length === 1 ? 'task' : 'tasks'} scheduled
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.addOnDateBtn,
                { backgroundColor: colors.primary },
              ]}
              onPress={() => openTaskForm({ prefillDate: selectedDate })}
              activeOpacity={0.85}
            >
              <Ionicons name="add" size={16} color={colors.onPrimary} />
              <Text style={[styles.addOnDateText, { color: colors.onPrimary }]}>
                New Task
              </Text>
            </TouchableOpacity>
          </View>

          {selectedDayTasks.length === 0 ? (
            <EmptyState
              icon="calendar-clear-outline"
              title="Nothing scheduled"
              description="Tap New Task above to plan something for this date."
            />
          ) : (
            <View style={styles.dayTaskList}>
              {selectedDayTasks.map((task, idx) => (
                <TaskRowCard
                  key={task.id}
                  task={task}
                  showDate={false}
                  embedded
                  showDivider={idx < selectedDayTasks.length - 1}
                  extraAction={
                    <TouchableOpacity
                      style={styles.reschedBtn}
                      onPress={() => setRescheduleTask(task)}
                    >
                      <Ionicons
                        name="calendar-outline"
                        size={15}
                        color={colors.primary}
                      />
                    </TouchableOpacity>
                  }
                />
              ))}
            </View>
          )}
        </View>
      </View>

      <DatePickerModal
        visible={!!rescheduleTask}
        value={rescheduleTask?.due_date || selectedDate}
        title="Reschedule Task"
        onSelect={(newDate) => {
          if (rescheduleTask) {
            updateTask(rescheduleTask.id, { due_date: newDate });
          }
          setRescheduleTask(null);
        }}
        onClose={() => setRescheduleTask(null)}
      />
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
  },
  layout: {
    gap: 12,
  },
  layoutWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  card: {
    borderRadius: RADIUS.lg,
    padding: 15,
    gap: 12,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  navGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  calControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  todayChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  todayChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 2,
  },
  modeBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
  },
  modeBtnText: {
    fontSize: 12,
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '700',
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  monthCell: {
    width: '14.285%',
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dayRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircle: {
    width: 31,
    height: 31,
    borderRadius: 15.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellNum: {
    fontSize: 13.5,
  },
  dotsWrap: {
    flexDirection: 'row',
    gap: 3,
    minHeight: 5,
  },
  taskDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
  },
  weekGrid: {
    flexDirection: 'row',
    gap: 4,
  },
  weekCol: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 6,
    alignItems: 'center',
  },
  weekDotsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 3,
    minHeight: 10,
  },
  weekCount: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  dayPanelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  dayPanelTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  dayPanelSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  addOnDateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7.5,
    borderRadius: RADIUS.pill,
  },
  addOnDateText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  dayTaskList: {
    gap: 2,
  },
  reschedBtn: {
    padding: 5,
    borderRadius: 8,
  },
});
