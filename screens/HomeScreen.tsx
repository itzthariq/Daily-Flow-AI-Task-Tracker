import React, { useMemo, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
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
import { EmptyState } from '../components/Badges';
import { TaskRowCard } from '../components/TaskRowCard';
import { DatePickerModal } from '../components/DatePickerModal';

const LIME = '#C7F36B';
const FRESH_GREEN = '#A5D94A';
const DEEP_OLIVE = '#343D2B';
const GRAPHITE = '#20251D';

function computeGreetingFontSize(
  text: string,
  availableWidth: number,
  isWide: boolean
): number {
  const maxFontSize = isWide ? 34 : availableWidth >= 360 ? 29 : 25;
  const minFontSize = 19;
  const fitted = Math.floor(availableWidth / (Math.max(1, text.length) * 0.55));
  return Math.max(minFontSize, Math.min(maxFontSize, fitted));
}

export const HomeScreen: React.FC = () => {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const contentWidth = isWide ? Math.min(width - 292, 1120) : width;
  const {
    tasks,
    categories,
    settings,
    colors,
    getCategoryById,
    createTask,
    carryForwardTasks,
    openTaskDetail,
    openTaskForm,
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
  const selectedQuickCat = getCategoryById(quickCategoryId);

  const stats = useMemo(() => {
    const todayTasks = sortTasksChronologically(tasks.filter((task) => task.due_date === today));
    const completedToday = todayTasks.filter((task) => task.status === 'Completed').length;
    const pendingToday = todayTasks.filter((task) => task.status !== 'Completed').length;
    const overdueTasks = sortTasksChronologically(tasks.filter((task) => isTaskOverdue(task, today)));
    const todayPriorities = todayTasks.filter(
      (task) => task.status !== 'Completed' && (task.priority === 'Urgent' || task.priority === 'High')
    );
    const selectedTasks = sortTasksChronologically(tasks.filter((task) => task.due_date === selectedDate));
    const selectedPending = selectedTasks.filter((task) => task.status !== 'Completed');
    const selectedDone = selectedTasks.filter((task) => task.status === 'Completed');
    const upcomingTasks = sortTasksChronologically(
      tasks.filter((task) => task.due_date > today && task.status !== 'Completed')
    ).slice(0, 4);
    const completionPct = todayTasks.length
      ? Math.round((completedToday / todayTasks.length) * 100)
      : 0;

    return {
      todayTasks,
      completedToday,
      pendingToday,
      overdueTasks,
      todayPriorities,
      selectedTasks,
      selectedPending,
      selectedDone,
      upcomingTasks,
      completionPct,
    };
  }, [tasks, today, selectedDate]);

  const greetingText = settings.userName.trim()
    ? `${getGreeting()}, ${settings.userName.trim()}`
    : getGreeting();
  const greetingWidth = Math.max(210, (isWide ? contentWidth : width) - 52);
  const greetingFontSize = computeGreetingFontSize(greetingText, greetingWidth, isWide);

  const handleQuickAdd = async () => {
    const title = quickTitle.trim();
    if (!title) return;
    await createTask({
      title,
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

  const openTaskList = () => setActiveRoute('Tasks');

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, isWide && styles.contentWide]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.page, isWide && { maxWidth: 1120, width: '100%' }]}>
        <View style={styles.header}>
          <View style={styles.brand}>
            <Image source={require('../assets/icon.png')} style={styles.logo} resizeMode="cover" />
            <Text style={[styles.brandName, { color: colors.text }]}>DailyFlow</Text>
          </View>
          <TouchableOpacity
            style={[styles.headerAdd, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
            onPress={() => openTaskForm({ prefillDate: selectedDate })}
            accessibilityRole="button"
            accessibilityLabel="Create a new task"
            activeOpacity={0.78}
          >
            <Ionicons name="add" size={22} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <View style={styles.greetingBlock}>
          <Text
            style={[styles.greetingTitle, { color: colors.text, fontSize: greetingFontSize, lineHeight: Math.round(greetingFontSize * 1.18) }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
          >
            {greetingText}
          </Text>
          <Text style={[styles.dateSubline, { color: colors.textMuted }]}>
            {formatDateLong(today)}  ·  {APP_INFO.tagline}
          </Text>
        </View>

        <LinearGradient
          colors={colors.isDark ? ['#465535', '#303D2A', '#263123'] : [LIME, FRESH_GREEN, '#B9E66A']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.welcomeCard}
        >
          <View style={styles.welcomeTop}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.welcomeEyebrow, colors.isDark && { color: '#E4EED8' }]}>YOUR DAILY OVERVIEW</Text>
              <Text style={[styles.welcomeTitle, colors.isDark && { color: '#F4F6EF' }]}>Make today count.</Text>
              <Text style={[styles.welcomeSub, colors.isDark && { color: '#DCE5D2' }]}>
                {stats.todayTasks.length === 0
                  ? 'A fresh page. Add your first task and get moving.'
                  : `${stats.pendingToday} tasks left to keep your day on track.`}
              </Text>
            </View>
            <View style={styles.progressRing}>
              <Text style={[styles.progressRingValue, colors.isDark && { color: '#F4F6EF' }]}>{stats.completionPct}%</Text>
              <Text style={[styles.progressRingLabel, colors.isDark && { color: '#DCE5D2' }]}>DONE</Text>
            </View>
          </View>
          <View style={styles.welcomeProgressTrack}>
            <View style={[styles.welcomeProgressFill, { width: `${stats.completionPct}%`, backgroundColor: colors.isDark ? '#C7F36B' : GRAPHITE }]} />
          </View>
          <View style={styles.welcomeFooter}>
            <Text style={[styles.welcomeFooterText, colors.isDark && { color: '#E4EED8' }]}>
              {stats.completedToday} of {stats.todayTasks.length} completed
            </Text>
            <TouchableOpacity
              style={styles.welcomeAction}
              onPress={() => setActiveRoute('AIPlanner')}
              activeOpacity={0.78}
            >
              <Text style={styles.welcomeActionText}>Plan my day</Text>
              <Ionicons name="arrow-forward" size={14} color={GRAPHITE} />
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <View style={styles.quickCapture}>
          <View style={[styles.quickCaptureMain, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <Ionicons name="add-circle" size={21} color={colors.primary} />
            <TextInput
              style={[styles.quickInput, { color: colors.text }]}
              value={quickTitle}
              onChangeText={setQuickTitle}
              placeholder="Capture a task..."
              placeholderTextColor={colors.textMuted}
              returnKeyType="done"
              onSubmitEditing={handleQuickAdd}
              accessibilityLabel="Quick add task title"
            />
            <TouchableOpacity
              style={[styles.categoryToggle, { backgroundColor: selectedQuickCat ? colors.primaryLight : colors.surfaceMuted }]}
              onPress={() => setCatPickerOpen((open) => !open)}
              activeOpacity={0.75}
            >
              <Ionicons name="pricetag-outline" size={13} color={selectedQuickCat?.color || colors.textSecondary} />
              <Text style={[styles.categoryToggleText, { color: selectedQuickCat?.color || colors.textSecondary }]} numberOfLines={1}>
                {selectedQuickCat?.category_name || 'Tag'}
              </Text>
            </TouchableOpacity>
            {quickTitle.trim() ? (
              <TouchableOpacity
                style={[styles.quickSend, { backgroundColor: colors.primary }]}
                onPress={handleQuickAdd}
                accessibilityRole="button"
                accessibilityLabel="Save quick task"
              >
                <Ionicons name="arrow-up" size={16} color={colors.isDark ? GRAPHITE : colors.white} />
              </TouchableOpacity>
            ) : null}
          </View>
          {catPickerOpen ? (
            <View style={[styles.categoryPicker, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
              <TouchableOpacity
                style={[styles.categoryPill, { backgroundColor: quickCategoryId === null ? colors.primaryLight : colors.surfaceMuted }]}
                onPress={() => { setQuickCategoryId(null); setCatPickerOpen(false); }}
              >
                <Text style={[styles.categoryPillText, { color: quickCategoryId === null ? colors.primary : colors.textSecondary }]}>No category</Text>
              </TouchableOpacity>
              {categories.map((category) => {
                const active = quickCategoryId === category.id;
                return (
                  <TouchableOpacity
                    key={category.id}
                    style={[styles.categoryPill, { backgroundColor: active ? `${category.color}1C` : colors.surfaceMuted }]}
                    onPress={() => { setQuickCategoryId(category.id); setCatPickerOpen(false); }}
                  >
                    <View style={[styles.categoryDot, { backgroundColor: category.color }]} />
                    <Text style={[styles.categoryPillText, { color: active ? category.color : colors.textSecondary }]}>{category.category_name}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}
        </View>

        <View style={styles.sectionHeading}>
          <View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Today's focus</Text>
            <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>A clear view of what matters next</Text>
          </View>
          <TouchableOpacity onPress={openTaskList} activeOpacity={0.75}>
            <Text style={[styles.sectionLink, { color: colors.primary }]}>All tasks</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.statGrid}>
          <TouchableOpacity style={[styles.statCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]} onPress={openTaskList}>
            <View style={[styles.statIcon, { backgroundColor: colors.primaryLight }]}><Ionicons name="list-outline" size={17} color={colors.primary} /></View>
            <Text style={[styles.statValue, { color: colors.text }]}>{stats.todayTasks.length}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Today</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.statCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]} onPress={openTaskList}>
            <View style={[styles.statIcon, { backgroundColor: colors.warningLight }]}><Ionicons name="time-outline" size={17} color={colors.warning} /></View>
            <Text style={[styles.statValue, { color: colors.text }]}>{stats.pendingToday}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Pending</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.statCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]} onPress={() => setActiveRoute('Progress')}>
            <View style={[styles.statIcon, { backgroundColor: colors.successLight }]}><Ionicons name="checkmark-circle-outline" size={17} color={colors.success} /></View>
            <Text style={[styles.statValue, { color: colors.text }]}>{stats.completedToday}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Done</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.statCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]} onPress={openTaskList}>
            <View style={[styles.statIcon, { backgroundColor: colors.dangerLight }]}><Ionicons name="alert-circle-outline" size={17} color={colors.danger} /></View>
            <Text style={[styles.statValue, { color: colors.text }]}>{stats.overdueTasks.length}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Overdue</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.feedCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
          <View style={styles.feedHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Your day</Text>
              <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>
                {stats.selectedPending.length} remaining · {stats.selectedDone.length} completed
              </Text>
            </View>
            <View style={styles.dateControls}>
              <TouchableOpacity style={[styles.dateArrow, { backgroundColor: colors.surfaceMuted }]} onPress={() => setSelectedDate(addDaysISO(selectedDate, -1))} accessibilityLabel="Previous day">
                <Ionicons name="chevron-back" size={15} color={colors.text} />
              </TouchableOpacity>
              <TouchableOpacity style={[styles.todayButton, { backgroundColor: selectedDate === today ? colors.primaryLight : colors.surfaceMuted }]} onPress={() => setSelectedDate(today)}>
                <Text style={[styles.todayButtonText, { color: selectedDate === today ? colors.primary : colors.textSecondary }]}>Today</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.dateArrow, { backgroundColor: colors.surfaceMuted }]} onPress={() => setSelectedDate(addDaysISO(selectedDate, 1))} accessibilityLabel="Next day">
                <Ionicons name="chevron-forward" size={15} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.weekStrip}>
            {weekDates.map((iso) => {
              const date = parseISODate(iso);
              const isSelected = iso === selectedDate;
              const isToday = iso === today;
              const pendingCount = tasks.filter((task) => task.due_date === iso && task.status !== 'Completed').length;
              return (
                <TouchableOpacity key={iso} style={styles.weekDay} onPress={() => setSelectedDate(iso)} activeOpacity={0.75} accessibilityRole="button" accessibilityState={{ selected: isSelected }}>
                  <Text style={[styles.weekLabel, { color: isSelected ? colors.primary : colors.textMuted }]}>{date.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 1)}</Text>
                  <View style={[styles.weekDateCircle, isSelected && { backgroundColor: colors.primary }, isToday && !isSelected && { borderWidth: 1.5, borderColor: colors.primary }]}>
                    <Text style={[styles.weekDateText, { color: isSelected ? colors.white : isToday ? colors.primary : colors.text }]}>{date.getDate()}</Text>
                  </View>
                  <View style={[styles.weekDot, { backgroundColor: pendingCount > 0 ? colors.primary : 'transparent' }]} />
                </TouchableOpacity>
              );
            })}
          </View>

          {stats.selectedPending.length > 0 ? (
            <View style={styles.rescheduleRow}>
              <Text style={[styles.eyebrow, { color: colors.textMuted }]}>UP NEXT</Text>
              <TouchableOpacity
                onPress={() => { setCarryIds(stats.selectedPending.map((task) => task.id)); setCarryPickerOpen(true); }}
                activeOpacity={0.75}
              >
                <Text style={[styles.sectionLink, { color: colors.primary }]}>Move unfinished</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {stats.selectedPending.length === 0 && stats.selectedDone.length === 0 ? (
            <EmptyState
              icon="sunny-outline"
              title={`Nothing planned for ${formatDateShort(selectedDate)}`}
              description="Add a task above or use New Task to start planning."
            />
          ) : (
            <View style={styles.taskList}>
              {stats.selectedPending.map((task) => (
                <TaskRowCard key={task.id} task={task} showDate={false} embedded showActions={false} />
              ))}
              {stats.selectedDone.length > 0 ? (
                <>
                  <Text style={[styles.eyebrow, { color: colors.textMuted, marginTop: 10 }]}>COMPLETED</Text>
                  {stats.selectedDone.map((task) => (
                    <TaskRowCard key={task.id} task={task} showDate={false} embedded showActions={false} />
                  ))}
                </>
              ) : null}
            </View>
          )}
        </View>

        <View style={isWide ? styles.twoColumns : undefined}>
          <View style={[styles.feedCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }, isWide && styles.halfColumn]}>
            <View style={styles.feedHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Priority tasks</Text>
                <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>High-impact tasks due today</Text>
              </View>
              <TouchableOpacity onPress={openTaskList}><Text style={[styles.sectionLink, { color: colors.primary }]}>View all</Text></TouchableOpacity>
            </View>
            {stats.todayPriorities.length === 0 ? (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>No high or urgent tasks due today.</Text>
            ) : stats.todayPriorities.map((task) => (
              <TouchableOpacity key={task.id} style={[styles.compactTask, { borderBottomColor: colors.borderLight }]} onPress={() => openTaskDetail(task.id)} activeOpacity={0.75}>
                <View style={[styles.priorityMark, { backgroundColor: PRIORITY_META[task.priority].color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.compactTaskTitle, { color: colors.text }]} numberOfLines={1}>{task.title}</Text>
                  <Text style={[styles.compactTaskMeta, { color: colors.textMuted }]}>{task.priority}{task.due_time ? ` · ${task.due_time}` : ''}</Text>
                </View>
                <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.feedCard, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }, isWide && styles.halfColumn]}>
            <View style={styles.feedHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Coming up</Text>
                <Text style={[styles.sectionSubtitle, { color: colors.textMuted }]}>A little look ahead</Text>
              </View>
              <TouchableOpacity onPress={() => setActiveRoute('Calendar')}><Text style={[styles.sectionLink, { color: colors.primary }]}>Calendar</Text></TouchableOpacity>
            </View>
            {stats.upcomingTasks.length === 0 ? (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>No upcoming dated tasks yet.</Text>
            ) : stats.upcomingTasks.map((task) => (
              <TouchableOpacity key={task.id} style={[styles.compactTask, { borderBottomColor: colors.borderLight }]} onPress={() => openTaskDetail(task.id)} activeOpacity={0.75}>
                <View style={[styles.upcomingDate, { backgroundColor: colors.primaryLight }]}>
                  <Text style={[styles.upcomingDateText, { color: colors.primary }]}>{formatDateShort(task.due_date)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.compactTaskTitle, { color: colors.text }]} numberOfLines={1}>{task.title}</Text>
                  <Text style={[styles.compactTaskMeta, { color: colors.textMuted }]}>{task.priority} · {task.status}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity onPress={() => setActiveRoute('AIPlanner')} activeOpacity={0.9} accessibilityRole="button" accessibilityLabel="Open AI Daily Planner">
          <LinearGradient
            colors={colors.isDark ? ['#3D4B2D', '#293725'] : ['#E8F5D1', '#D7EDB2', '#C7E89A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.aiCard, { borderColor: colors.isDark ? '#586B3F' : '#C4DEA0' }]}
          >
            <View style={styles.aiIcon}><Ionicons name="sparkles" size={20} color={GRAPHITE} /></View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.aiEyebrow, { color: colors.isDark ? '#D9F5A7' : '#526B36' }]}>YOUR AI COMPANION</Text>
              <Text style={[styles.aiTitle, { color: colors.isDark ? '#F4F6EF' : GRAPHITE }]}>Make a plan that works.</Text>
              <Text style={[styles.aiSubtitle, { color: colors.isDark ? '#D4DDC9' : '#536148' }]}>Turn your tasks into a realistic day, with time for breaks.</Text>
            </View>
            <Ionicons name="arrow-forward-circle" size={26} color={colors.isDark ? LIME : DEEP_OLIVE} />
          </LinearGradient>
        </TouchableOpacity>
      </View>

      <DatePickerModal
        visible={carryPickerOpen}
        value={addDaysISO(selectedDate, 1)}
        title={`Move ${carryIds.length} Unfinished Task(s) To`}
        onSelect={(targetDate) => {
          if (targetDate) carryForwardTasks(carryIds, targetDate);
          setCarryIds([]);
          setCarryPickerOpen(false);
        }}
        onClose={() => { setCarryPickerOpen(false); setCarryIds([]); }}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 124 },
  contentWide: { alignItems: 'center', paddingHorizontal: 28, paddingTop: 18 },
  page: { width: '100%', gap: 18, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 36, height: 36, borderRadius: 11 },
  brandName: { fontSize: 20, fontWeight: '800', letterSpacing: -0.65 },
  headerAdd: { width: 42, height: 42, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  greetingBlock: { gap: 5, paddingTop: 2 },
  greetingTitle: { fontWeight: '800', letterSpacing: -0.9, flexShrink: 1 },
  dateSubline: { fontSize: 12.5, fontWeight: '500' },
  welcomeCard: { borderRadius: 26, padding: 20, gap: 16, overflow: 'hidden', ...SHADOWS.md },
  welcomeTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  welcomeEyebrow: { color: GRAPHITE, fontSize: 10, fontWeight: '800', letterSpacing: 1.1, marginBottom: 7 },
  welcomeTitle: { color: GRAPHITE, fontSize: 22, fontWeight: '800', letterSpacing: -0.65 },
  welcomeSub: { color: '#3F4D32', fontSize: 12.5, lineHeight: 18, marginTop: 5, maxWidth: 270 },
  progressRing: { width: 68, height: 68, borderRadius: 34, backgroundColor: 'rgba(255,255,255,0.34)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' },
  progressRingValue: { color: GRAPHITE, fontSize: 18, fontWeight: '900' },
  progressRingLabel: { color: '#46523C', fontSize: 8, fontWeight: '800', letterSpacing: 1 },
  welcomeProgressTrack: { height: 7, borderRadius: 8, backgroundColor: 'rgba(52,61,43,0.18)', overflow: 'hidden' },
  welcomeProgressFill: { height: '100%', borderRadius: 8, backgroundColor: GRAPHITE },
  welcomeFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  welcomeFooterText: { color: '#3F4D32', fontSize: 11.5, fontWeight: '600' },
  welcomeAction: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.55)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 8 },
  welcomeActionText: { color: GRAPHITE, fontSize: 11.5, fontWeight: '800' },
  quickCapture: { gap: 8 },
  quickCaptureMain: { minHeight: 54, borderRadius: 17, borderWidth: 1, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9, ...SHADOWS.sm },
  quickInput: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '500', paddingVertical: 9 },
  categoryToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 92, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 99 },
  categoryToggleText: { fontSize: 11, fontWeight: '700' },
  quickSend: { width: 32, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  categoryPicker: { borderWidth: 1, borderRadius: 16, padding: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  categoryPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 99 },
  categoryPillText: { fontSize: 11.5, fontWeight: '600' },
  categoryDot: { width: 7, height: 7, borderRadius: 4 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: -8 },
  sectionTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.35 },
  sectionSubtitle: { fontSize: 11.5, marginTop: 3 },
  sectionLink: { fontSize: 12, fontWeight: '700' },
  statGrid: { flexDirection: 'row', gap: 9 },
  statCard: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 17, paddingVertical: 12, paddingHorizontal: 8, alignItems: 'center', gap: 5, ...SHADOWS.sm },
  statIcon: { width: 31, height: 31, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 19, fontWeight: '800', letterSpacing: -0.5 },
  statLabel: { fontSize: 10.5, fontWeight: '600' },
  feedCard: { borderWidth: 1, borderRadius: 21, padding: 15, gap: 13, ...SHADOWS.sm },
  feedHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  dateControls: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dateArrow: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  todayButton: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 99 },
  todayButtonText: { fontSize: 11, fontWeight: '800' },
  weekStrip: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  weekDay: { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 2 },
  weekLabel: { fontSize: 10.5, fontWeight: '700' },
  weekDateCircle: { width: 35, height: 35, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  weekDateText: { fontSize: 13, fontWeight: '800' },
  weekDot: { width: 4, height: 4, borderRadius: 2 },
  rescheduleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 0.9 },
  taskList: { gap: 2 },
  twoColumns: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  halfColumn: { flex: 1, minWidth: 0 },
  compactTask: { minHeight: 53, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, paddingVertical: 8 },
  priorityMark: { width: 8, height: 8, borderRadius: 4 },
  compactTaskTitle: { fontSize: 12.5, fontWeight: '700' },
  compactTaskMeta: { fontSize: 10.5, marginTop: 3 },
  upcomingDate: { minWidth: 62, paddingHorizontal: 7, paddingVertical: 6, borderRadius: 9, alignItems: 'center' },
  upcomingDateText: { fontSize: 10.5, fontWeight: '800' },
  emptyHint: { fontSize: 12.5, lineHeight: 18, paddingVertical: 4 },
  aiCard: { borderWidth: 1, borderRadius: 22, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  aiIcon: { width: 42, height: 42, borderRadius: 15, backgroundColor: LIME, alignItems: 'center', justifyContent: 'center' },
  aiEyebrow: { fontSize: 9, fontWeight: '900', letterSpacing: 1, marginBottom: 4 },
  aiTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.25 },
  aiSubtitle: { fontSize: 11, lineHeight: 16, marginTop: 4 },
});
