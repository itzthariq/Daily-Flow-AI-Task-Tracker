import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/AppContext';
import { APP_INFO, PRIORITY_META } from '../lib/types';
import { RADIUS, SHADOWS } from '../lib/theme';
import {
  addDaysISO,
  formatDateLong,
  formatDateShort,
  getGreeting,
  getTodayISO,
  getWeekDates,
  isTaskOverdue,
  parseISODate,
  sortTasksChronologically,
} from '../lib/dateUtils';
import { EmptyState, ProgressBar } from '../components/Badges';
import { TaskRowCard } from '../components/TaskRowCard';
import { DatePickerModal } from '../components/DatePickerModal';
import { GlassSurface } from '../components/GlassView';

function computeGreetingFontSize(
  text: string,
  availableWidth: number,
  isWide: boolean
): number {
  const maxFontSize = isWide ? 28 : availableWidth >= 360 ? 24 : 22;
  const minFontSize = 13;
  const charCount = Math.max(1, text.length);
  const fitted = Math.floor(availableWidth / (charCount * 0.57));
  return Math.max(minFontSize, Math.min(maxFontSize, fitted));
}

export const HomeScreen: React.FC = () => {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const {
    tasks,
    categories,
    settings,
    colors,
    getCategoryById,
    createTask,
    carryForwardTasks,
    openTaskDetail,
    setActiveRoute,
  } = useApp();

  const today = getTodayISO();
  const [selectedDate, setSelectedDate] = useState(today);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCategoryId, setQuickCategoryId] = useState<string | null>(null);
  const [catPickerOpen, setCatPickerOpen] = useState(false);
  const [carryPickerOpen, setCarryPickerOpen] = useState(false);
  const [carryIds, setCarryIds] = useState<string[]>([]);

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const stats = useMemo(() => {
    const todayTasks = sortTasksChronologically(
      tasks.filter((t) => t.due_date === today)
    );
    const completedToday = todayTasks.filter(
      (t) => t.status === 'Completed'
    ).length;
    const pendingToday = todayTasks.filter(
      (t) => t.status !== 'Completed'
    ).length;
    const overdueTasks = sortTasksChronologically(
      tasks.filter((t) => isTaskOverdue(t, today))
    );
    const completionPct =
      todayTasks.length > 0
        ? Math.round((completedToday / todayTasks.length) * 100)
        : 0;

    const todayPriorities = todayTasks.filter(
      (t) =>
        t.status !== 'Completed' &&
        (t.priority === 'Urgent' || t.priority === 'High')
    );

    const plannerTasks = sortTasksChronologically(
      tasks.filter((t) => t.due_date === selectedDate)
    );
    const plannerPending = plannerTasks.filter((t) => t.status !== 'Completed');
    const plannerDone = plannerTasks.filter((t) => t.status === 'Completed');

    const upcomingTasks = sortTasksChronologically(
      tasks.filter((t) => t.due_date > today && t.status !== 'Completed')
    ).slice(0, 6);

    return {
      todayTasks,
      completedToday,
      pendingToday,
      overdueTasks,
      completionPct,
      todayPriorities,
      plannerPending,
      plannerDone,
      upcomingTasks,
    };
  }, [tasks, today, selectedDate]);

  const handleQuickAdd = async () => {
    if (!quickTitle.trim()) return;
    await createTask({
      title: quickTitle,
      description: '',
      category_id: quickCategoryId,
      due_date: selectedDate,
      due_time: '',
      priority: 'Medium',
      status: 'Pending',
      notes: '',
      subtasks: [],
      reminder_at: null,
    });
    setQuickTitle('');
    setCatPickerOpen(false);
  };

  const selectedQuickCat = getCategoryById(quickCategoryId);

  const greetingText = settings.userName.trim()
    ? `${getGreeting()}, ${settings.userName.trim()}`
    : getGreeting();
  const availableGreetingWidth = Math.max(
    200,
    (isWide ? width - 244 : width) - 40
  );
  const greetingFontSize = computeGreetingFontSize(
    greetingText,
    availableGreetingWidth,
    isWide
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Compact Dynamic Greeting */}
      <View style={styles.greetingBlock}>
        <Text
          style={[
            styles.greetingTitle,
            {
              color: colors.text,
              fontSize: greetingFontSize,
              lineHeight: Math.round(greetingFontSize * 1.22),
            },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          ellipsizeMode="tail"
        >
          {greetingText}
        </Text>
        <Text style={[styles.dateSubline, { color: colors.textMuted }]}>
          {formatDateLong(today)} • {APP_INFO.tagline}
        </Text>
      </View>

      {/* Compact Quick Capture Card with Expandable Category */}
      <View
        style={[
          styles.captureCard,
          SHADOWS.sm,
          { backgroundColor: colors.solidSurface, borderColor: colors.border },
        ]}
      >
        <View style={styles.quickRow}>
          <Ionicons name="add-circle" size={20} color={colors.primary} />
          <TextInput
            style={[styles.quickInput, { color: colors.text }]}
            value={quickTitle}
            onChangeText={setQuickTitle}
            placeholder={`Quick add for ${formatDateShort(selectedDate)}...`}
            placeholderTextColor={colors.textMuted}
            returnKeyType="done"
            onSubmitEditing={handleQuickAdd}
          />
          <TouchableOpacity
            style={[
              styles.catToggleBtn,
              {
                backgroundColor:
                  selectedQuickCat || catPickerOpen
                    ? colors.primaryLight
                    : colors.surfaceMuted,
              },
            ]}
            onPress={() => setCatPickerOpen((v) => !v)}
            activeOpacity={0.75}
          >
            <Ionicons
              name="pricetag-outline"
              size={13}
              color={
                selectedQuickCat
                  ? selectedQuickCat.color
                  : catPickerOpen
                  ? colors.primary
                  : colors.textSecondary
              }
            />
            <Text
              style={[
                styles.catToggleText,
                {
                  color: selectedQuickCat
                    ? selectedQuickCat.color
                    : catPickerOpen
                    ? colors.primary
                    : colors.textSecondary,
                },
              ]}
              numberOfLines={1}
            >
              {selectedQuickCat ? selectedQuickCat.category_name : 'Category'}
            </Text>
          </TouchableOpacity>
          {quickTitle.trim() ? (
            <TouchableOpacity
              style={[styles.quickSendBtn, { backgroundColor: colors.primary }]}
              onPress={handleQuickAdd}
            >
              <Ionicons name="arrow-up" size={16} color={colors.white} />
            </TouchableOpacity>
          ) : null}
        </View>

        {catPickerOpen ? (
          <View style={[styles.catExpanded, { borderTopColor: colors.borderLight }]}>
            <TouchableOpacity
              style={[
                styles.catPill,
                {
                  backgroundColor:
                    quickCategoryId === null
                      ? colors.primaryLight
                      : colors.surfaceMuted,
                },
              ]}
              onPress={() => {
                setQuickCategoryId(null);
                setCatPickerOpen(false);
              }}
            >
              <Text
                style={[
                  styles.catPillText,
                  {
                    color:
                      quickCategoryId === null
                        ? colors.primary
                        : colors.textSecondary,
                  },
                ]}
              >
                None
              </Text>
            </TouchableOpacity>
            {categories.map((cat) => {
              const active = quickCategoryId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    styles.catPill,
                    {
                      backgroundColor: active
                        ? `${cat.color}1C`
                        : colors.surfaceMuted,
                    },
                  ]}
                  onPress={() => {
                    setQuickCategoryId(cat.id);
                    setCatPickerOpen(false);
                  }}
                >
                  <View
                    style={[styles.catDot, { backgroundColor: cat.color }]}
                  />
                  <Text
                    style={[
                      styles.catPillText,
                      { color: active ? cat.color : colors.textSecondary },
                    ]}
                  >
                    {cat.category_name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
      </View>

      {/* Glass Today's Focus Card */}
      <GlassSurface style={styles.card} intensity={38}>
        <View style={styles.progressHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Today's Focus
            </Text>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>
              {stats.todayTasks.length === 0
                ? 'Nothing scheduled for today yet'
                : `${stats.completedToday} of ${stats.todayTasks.length} completed`}
            </Text>
          </View>
          <Text style={[styles.pctText, { color: colors.primary }]}>
            {stats.completionPct}%
          </Text>
        </View>

        <ProgressBar
          percentage={stats.completionPct}
          color={
            stats.completionPct === 100 && stats.todayTasks.length > 0
              ? colors.success
              : colors.primary
          }
          height={6.5}
        />

        <View style={[styles.statsStrip, { borderTopColor: colors.borderLight }]}>
          <TouchableOpacity
            style={styles.statCell}
            onPress={() => setActiveRoute('Tasks')}
          >
            <Text style={[styles.statVal, { color: colors.text }]}>
              {stats.todayTasks.length}
            </Text>
            <Text style={[styles.statLbl, { color: colors.textMuted }]}>
              Today
            </Text>
          </TouchableOpacity>
          <View style={[styles.statDiv, { backgroundColor: colors.border }]} />
          <TouchableOpacity
            style={styles.statCell}
            onPress={() => setActiveRoute('Tasks')}
          >
            <Text style={[styles.statVal, { color: colors.warning }]}>
              {stats.pendingToday}
            </Text>
            <Text style={[styles.statLbl, { color: colors.textMuted }]}>
              Pending
            </Text>
          </TouchableOpacity>
          <View style={[styles.statDiv, { backgroundColor: colors.border }]} />
          <TouchableOpacity
            style={styles.statCell}
            onPress={() => setActiveRoute('Progress')}
          >
            <Text style={[styles.statVal, { color: colors.success }]}>
              {stats.completedToday}
            </Text>
            <Text style={[styles.statLbl, { color: colors.textMuted }]}>
              Done
            </Text>
          </TouchableOpacity>
          <View style={[styles.statDiv, { backgroundColor: colors.border }]} />
          <TouchableOpacity
            style={styles.statCell}
            onPress={() => setActiveRoute('Tasks')}
          >
            <Text
              style={[
                styles.statVal,
                {
                  color:
                    stats.overdueTasks.length > 0
                      ? colors.danger
                      : colors.textMuted,
                },
              ]}
            >
              {stats.overdueTasks.length}
            </Text>
            <Text style={[styles.statLbl, { color: colors.textMuted }]}>
              Overdue
            </Text>
          </TouchableOpacity>
        </View>
      </GlassSurface>

      {/* Main Content Columns */}
      <View style={[styles.columns, isWide && styles.columnsWide]}>
        {/* Left: Weekly Selector & Daily Task List */}
        <View style={[styles.col, isWide && { flex: 1.45 }]}>
          <View
            style={[
              styles.card,
              SHADOWS.sm,
              {
                backgroundColor: colors.solidSurface,
                borderWidth: 1,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.sectionHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  {formatDateShort(selectedDate)}
                </Text>
                <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                  {stats.plannerPending.length} remaining •{' '}
                  {stats.plannerDone.length} done
                </Text>
              </View>
              <View style={styles.plannerNav}>
                <TouchableOpacity
                  style={[
                    styles.miniNavBtn,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                  onPress={() => setSelectedDate(addDaysISO(selectedDate, -1))}
                >
                  <Ionicons name="chevron-back" size={15} color={colors.text} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.todayPill,
                    {
                      backgroundColor:
                        selectedDate === today
                          ? colors.primaryLight
                          : colors.surfaceMuted,
                    },
                  ]}
                  onPress={() => setSelectedDate(today)}
                >
                  <Text
                    style={[
                      styles.todayPillText,
                      {
                        color:
                          selectedDate === today
                            ? colors.primary
                            : colors.textSecondary,
                      },
                    ]}
                  >
                    Today
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.miniNavBtn,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                  onPress={() => setSelectedDate(addDaysISO(selectedDate, 1))}
                >
                  <Ionicons
                    name="chevron-forward"
                    size={15}
                    color={colors.text}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Circular Week Selector */}
            <View style={styles.weekStrip}>
              {weekDates.map((iso) => {
                const d = parseISODate(iso);
                const weekday = d
                  .toLocaleDateString('en-US', { weekday: 'short' })
                  .slice(0, 1);
                const dayNum = d.getDate();
                const isSelected = iso === selectedDate;
                const isTodayCell = iso === today;
                const dayPending = tasks.filter(
                  (t) => t.due_date === iso && t.status !== 'Completed'
                ).length;

                return (
                  <TouchableOpacity
                    key={iso}
                    style={styles.weekDayCell}
                    onPress={() => setSelectedDate(iso)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.weekDayLbl,
                        {
                          color: isSelected
                            ? colors.primary
                            : colors.textMuted,
                        },
                      ]}
                    >
                      {weekday}
                    </Text>
                    <View
                      style={[
                        styles.weekCircle,
                        isTodayCell &&
                          !isSelected && {
                            borderWidth: 1.5,
                            borderColor: colors.primary,
                          },
                        isSelected && { backgroundColor: colors.primary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.weekDayNum,
                          {
                            color: isSelected
                              ? colors.white
                              : isTodayCell
                              ? colors.primary
                              : colors.text,
                          },
                        ]}
                      >
                        {dayNum}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.weekDot,
                        {
                          backgroundColor:
                            dayPending > 0 ? colors.primary : 'transparent',
                        },
                      ]}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>

            {stats.plannerPending.length > 0 ? (
              <View style={styles.carryRow}>
                <Text style={[styles.subSectionLbl, { color: colors.textMuted }]}>
                  TO DO ({stats.plannerPending.length})
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setCarryIds(stats.plannerPending.map((t) => t.id));
                    setCarryPickerOpen(true);
                  }}
                >
                  <Text style={[styles.linkText, { color: colors.primary }]}>
                    Reschedule unfinished
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {stats.plannerPending.length === 0 &&
            stats.plannerDone.length === 0 ? (
              <EmptyState
                icon="sunny-outline"
                title={`No tasks for ${formatDateShort(selectedDate)}`}
                description="Use quick add above or tap New Task in the top bar to schedule your day."
              />
            ) : (
              <View style={styles.taskList}>
                {stats.plannerPending.map((t, idx) => (
                  <TaskRowCard
                    key={t.id}
                    task={t}
                    showDate={false}
                    embedded
                    showDivider={
                      idx < stats.plannerPending.length - 1 ||
                      stats.plannerDone.length > 0
                    }
                  />
                ))}
                {stats.plannerDone.length > 0 ? (
                  <>
                    <Text
                      style={[
                        styles.subSectionLbl,
                        { color: colors.textMuted, marginTop: 6 },
                      ]}
                    >
                      COMPLETED ({stats.plannerDone.length})
                    </Text>
                    {stats.plannerDone.map((t, idx) => (
                      <TaskRowCard
                        key={t.id}
                        task={t}
                        showDate={false}
                        embedded
                        showDivider={idx < stats.plannerDone.length - 1}
                      />
                    ))}
                  </>
                ) : null}
              </View>
            )}
          </View>
        </View>

        {/* Right: Priority & Upcoming Sections */}
        <View style={[styles.col, isWide && { flex: 1 }]}>
          <View
            style={[
              styles.card,
              SHADOWS.sm,
              {
                backgroundColor: colors.solidSurface,
                borderWidth: 1,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.sectionHeader}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Priorities
              </Text>
              <TouchableOpacity onPress={() => setActiveRoute('Tasks')}>
                <Text style={[styles.linkText, { color: colors.primary }]}>
                  See all
                </Text>
              </TouchableOpacity>
            </View>
            {stats.todayPriorities.length === 0 ? (
              <Text style={[styles.mutedEmpty, { color: colors.textMuted }]}>
                No high or urgent tasks due today.
              </Text>
            ) : (
              <View style={styles.compactList}>
                {stats.todayPriorities.map((t, idx) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[
                      styles.compactRow,
                      idx < stats.todayPriorities.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.borderLight,
                      },
                    ]}
                    onPress={() => openTaskDetail(t.id)}
                  >
                    <View
                      style={[
                        styles.priorityDot,
                        { backgroundColor: PRIORITY_META[t.priority].color },
                      ]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.compactTitle, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {t.title}
                      </Text>
                      <Text
                        style={[styles.compactMeta, { color: colors.textMuted }]}
                      >
                        {t.priority}
                        {t.due_time ? ` • ${t.due_time}` : ''}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={14}
                      color={colors.textMuted}
                    />
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          <View
            style={[
              styles.card,
              SHADOWS.sm,
              {
                backgroundColor: colors.solidSurface,
                borderWidth: 1,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.sectionHeader}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Upcoming
              </Text>
              <TouchableOpacity onPress={() => setActiveRoute('Calendar')}>
                <Text style={[styles.linkText, { color: colors.primary }]}>
                  Calendar
                </Text>
              </TouchableOpacity>
            </View>
            {stats.upcomingTasks.length === 0 ? (
              <Text style={[styles.mutedEmpty, { color: colors.textMuted }]}>
                No upcoming dated tasks scheduled.
              </Text>
            ) : (
              <View style={styles.compactList}>
                {stats.upcomingTasks.map((t, idx) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[
                      styles.compactRow,
                      idx < stats.upcomingTasks.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.borderLight,
                      },
                    ]}
                    onPress={() => openTaskDetail(t.id)}
                  >
                    <View
                      style={[
                        styles.dateBadge,
                        { backgroundColor: colors.primaryLight },
                      ]}
                    >
                      <Text
                        style={[styles.dateBadgeText, { color: colors.primary }]}
                      >
                        {formatDateShort(t.due_date)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.compactTitle, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {t.title}
                      </Text>
                      <Text
                        style={[styles.compactMeta, { color: colors.textMuted }]}
                      >
                        {t.priority} • {t.status}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>
      </View>

      <DatePickerModal
        visible={carryPickerOpen}
        value={addDaysISO(selectedDate, 1)}
        title={`Move ${carryIds.length} Unfinished Task(s) To`}
        onSelect={(targetDate) => {
          if (targetDate) {
            carryForwardTasks(carryIds, targetDate);
          }
          setCarryIds([]);
        }}
        onClose={() => {
          setCarryPickerOpen(false);
          setCarryIds([]);
        }}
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
    paddingBottom: 22,
    gap: 12,
  },
  greetingBlock: {
    paddingHorizontal: 2,
    gap: 2,
    width: '100%',
    overflow: 'hidden',
  },
  greetingTitle: {
    fontWeight: '800',
    letterSpacing: -0.5,
    flexShrink: 1,
  },
  dateSubline: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  captureCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  quickRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  quickInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14.5,
    fontWeight: '500',
    paddingVertical: 5,
  },
  catToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    maxWidth: 115,
  },
  catToggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  quickSendBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catExpanded: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 8,
    borderTopWidth: 1,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  catDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    borderRadius: RADIUS.lg,
    padding: 15,
    gap: 11,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  cardSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  pctText: {
    fontWeight: '800',
    fontSize: 20,
    letterSpacing: -0.5,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statVal: {
    fontSize: 17.5,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  statLbl: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  statDiv: {
    width: 1,
    height: 22,
  },
  columns: {
    gap: 12,
  },
  columnsWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  col: {
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  plannerNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniNavBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  todayPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  weekStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weekDayCell: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  weekDayLbl: {
    fontSize: 11,
    fontWeight: '600',
  },
  weekCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDayNum: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  weekDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  carryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subSectionLbl: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  taskList: {
    gap: 2,
  },
  mutedEmpty: {
    fontSize: 13,
    paddingVertical: 2,
  },
  compactList: {
    gap: 2,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    paddingHorizontal: 2,
    backgroundColor: 'transparent',
  },
  priorityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dateBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    minWidth: 66,
    alignItems: 'center',
  },
  dateBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  compactTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  compactMeta: {
    fontSize: 11.5,
    marginTop: 1,
  },
});
