import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { useApp } from '../lib/AppContext';
import {
  DailyAIPlan,
  PRIORITY_META,
  ScheduleBlock,
  Task,
} from '../lib/types';
import { RADIUS, SHADOWS } from '../lib/theme';
import {
  addDaysISO,
  formatDateLong,
  formatDateShort,
  formatTimeDisplay,
  getTodayISO,
  isTaskOverdue,
} from '../lib/dateUtils';
import {
  changeScheduleBlockDuration,
  checkIsOnline,
  computeFreeTimeMinutes,
  formatMinutesLabel,
  generateAIDailyPlan,
  getTimePeriodLabel,
  insertBreakIntoSchedule,
  moveBlockToTime,
  recomputePlanTotals,
  reorderScheduleBlock,
  swapAdjacentScheduleBlocks,
} from '../lib/aiPlanner';
import { EmptyState, StatusBadge } from '../components/Badges';
import { DatePickerModal } from '../components/DatePickerModal';
import { GlassSurface } from '../components/GlassView';
import { DraggableScheduleHandle } from '../components/DraggableScheduleHandle';

const INSTRUCTION_PRESETS = [
  'I have an appointment at 4 PM.',
  'Schedule difficult tasks in the morning.',
  'Keep my evening free.',
  'Give me more breaks today.',
  'Move unfinished tasks to tomorrow.',
];

const BREAK_PRESETS = [10, 15, 20, 30];

const to12HourParts = (time: string) => {
  const [rawHour = '07', rawMinute = '00'] = time.split(':');
  const hour24 = Number(rawHour);
  return { hour: String(hour24 % 12 || 12).padStart(2, '0'), minute: String(rawMinute).padStart(2, '0'), period: hour24 >= 12 ? 'PM' : 'AM' };
};

const to24HourTime = (hour: string, minute: string, period: 'AM' | 'PM') => {
  const hour24 = (Number(hour) % 12) + (period === 'PM' ? 12 : 0);
  return String(hour24).padStart(2, '0') + ':' + minute.padStart(2, '0');
};

const formatTime12Hour = (time: string) => {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return time;
  const parts = to12HourParts(time);
  return parts.hour + ':' + parts.minute + ' ' + parts.period;
};

const formatDurationHours = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (!hours) return `${minutes} min`;
  if (!remainder) return `${hours} hour${hours === 1 ? '' : 's'}`;
  return `${hours}h ${remainder}m`;
};

export const AIPlannerScreen: React.FC = () => {
  const { width } = useWindowDimensions();
  const isCompact = width < 520;
  const {
    tasks,
    categories,
    aiPlans,
    plannerPreferences,
    colors,
    isDark,
    updatePlannerPreferences,
    saveAIPlan,
    approveAIPlan,
    deleteAIPlan,
    getAIPlanForDate,
    openTaskDetail,
    showConfirm,
    showToast,
  } = useApp();

  const today = getTodayISO();
  const [selectedDate, setSelectedDate] = useState(today);
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const [prefsOpen, setPrefsOpen] = useState(false);
  const [routineStep, setRoutineStep] = useState<1 | 2>(1);
  const [weekendExpanded, setWeekendExpanded] = useState(false);
  const [freeTimeWindowExpanded, setFreeTimeWindowExpanded] = useState(false);
  const [freeTimeCustomExpanded, setFreeTimeCustomExpanded] = useState(false);
  const [timePickerTarget, setTimePickerTarget] = useState<{ weekend: boolean; field: 'wakeUpTime' | 'bedTime' | 'workStartTime' | 'workEndTime' | 'freeTimeStartTime' | 'freeTimeEndTime' } | null>(null);
  const [pickerHour, setPickerHour] = useState('07');
  const [pickerMinute, setPickerMinute] = useState('00');
  const [pickerPeriod, setPickerPeriod] = useState<'AM' | 'PM'>('AM');
  const [instructions, setInstructions] = useState('');
  const [includePrayerTimes, setIncludePrayerTimes] = useState(false);
  const [prayerCity, setPrayerCity] = useState('');
  const [prayerCountry, setPrayerCountry] = useState('');
  const [prayerDurationMinutes, setPrayerDurationMinutes] = useState(15);
  const [editMode, setEditMode] = useState(false);

  // Generation state & duplicate-request guard
  const [isGenerating, setIsGenerating] = useState(false);
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isOfflineErr, setIsOfflineErr] = useState(false);
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const generationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generationStopReasonRef = useRef<'manual' | 'timeout' | null>(null);

  // Draft preview (if user generates before saving, or edits live saved draft)
  const storedPlan = getAIPlanForDate(selectedDate);
  const [draftOverride, setDraftOverride] = useState<DailyAIPlan | null>(null);
  const activePlan =
    draftOverride && draftOverride.date === selectedDate
      ? draftOverride
      : storedPlan || null;

  // Modals for Move Time, Change Duration, Add Break
  const [movingBlock, setMovingBlock] = useState<ScheduleBlock | null>(null);
  const [moveTimeInput, setMoveTimeInput] = useState('');
  const [moveErr, setMoveErr] = useState('');

  const [durationBlock, setDurationBlock] = useState<ScheduleBlock | null>(null);
  const [durationInput, setDurationInput] = useState('');

  const [addBreakOpen, setAddBreakOpen] = useState(false);
  const [breakTimeInput, setBreakTimeInput] = useState('15:00');
  const [breakDurInput, setBreakDurInput] = useState('15');
  const [breakTitleInput, setBreakTitleInput] = useState('Short Break');
  const [breakErr, setBreakErr] = useState('');
  const [draggingBlockId, setDraggingBlockId] = useState<string | null>(null);
  const [dropTargetBlockId, setDropTargetBlockId] = useState<string | null>(null);
  const timelineRowRefs = useRef<Record<string, View | null>>({});
  const dragBoundsRef = useRef<Array<{ id: string; top: number; bottom: number; center: number }>>([]);

  const taskMap = useMemo(
    () => new Map<string, Task>(tasks.map((t) => [t.id, t])),
    [tasks]
  );

  const overdueCount = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t, today)).length,
    [tasks, today]
  );

  const activePendingCount = useMemo(
    () => tasks.filter((t) => t.status !== 'Completed').length,
    [tasks]
  );

  const savedPlanDates = useMemo(
    () => aiPlans.map((p) => ({ date: p.date, status: p.status })).slice(0, 6),
    [aiPlans]
  );

  const openRoutineTimePicker = (value: string, weekend: boolean, field: 'wakeUpTime' | 'bedTime' | 'workStartTime' | 'workEndTime' | 'freeTimeStartTime' | 'freeTimeEndTime') => {
    const parts = to12HourParts(value);
    setPickerHour(parts.hour);
    setPickerMinute(parts.minute);
    setPickerPeriod(parts.period as 'AM' | 'PM');
    setTimePickerTarget({ weekend, field });
  };

  const applyRoutineTimePicker = () => {
    if (!timePickerTarget) return;
    const value = to24HourTime(pickerHour, pickerMinute, pickerPeriod);
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) || !/^(?:[1-9]|1[0-2])$/.test(pickerHour) || !/^\d{1,2}$/.test(pickerMinute) || Number(pickerMinute) > 59) {
      showToast('Enter a valid hour and minute.');
      return;
    }
    if (timePickerTarget.weekend) {
      updatePlannerPreferences({
        weekendRoutine: {
          ...plannerPreferences.weekendRoutine,
          [timePickerTarget.field]: value,
        },
      });
    } else {
      updatePlannerPreferences({ [timePickerTarget.field]: value });
    }
    setTimePickerTarget(null);
  };

  const handleSelectDate = (nextDate: string) => {
    setSelectedDate(nextDate);
    setDraftOverride(null);
    setAiError(null);
    setIsOfflineErr(false);
    setEditMode(false);
  };

  const handleGenerate = async () => {
    if (inFlightRef.current) return;
    if (includePrayerTimes && (!prayerCity.trim() || !prayerCountry.trim())) {
      setAiError('Enter your city and country to include verified prayer timings.');
      return;
    }
    inFlightRef.current = true;
    setIsGenerating(true);
    setAiError(null);
    setIsOfflineErr(false);

    const controller = new AbortController();
    abortRef.current = controller;
    generationStopReasonRef.current = null;
    generationTimeoutRef.current = setTimeout(() => {
      if (!inFlightRef.current) return;
      generationStopReasonRef.current = 'timeout';
      setAiError('Generation took longer than 15 seconds and was stopped. You can start it again.');
      controller.abort();
    }, 15000);

    try {
      const result = await generateAIDailyPlan({
        date: selectedDate,
        tasks,
        categories,
        preferences: plannerPreferences,
        instructions,
        prayerOptions: { enabled: includePrayerTimes, city: prayerCity, country: prayerCountry, durationMinutes: prayerDurationMinutes },
        signal: controller.signal,
      });

      if (generationStopReasonRef.current) return;
      if (!result.ok) {
        setAiError(result.error);
        setIsOfflineErr(Boolean(result.offline));
        return;
      }

      // Save as draft for user review before approving
      setDraftOverride(result.plan);
      await saveAIPlan(result.plan);
      setEditMode(true);
      showToast('Draft schedule generated — review & approve when ready');
    } catch (error) {
      if (!generationStopReasonRef.current) {
        setAiError(error instanceof Error ? error.message : 'Could not generate the schedule. Please try again.');
        setIsOfflineErr(false);
      }
    } finally {
      if (generationTimeoutRef.current) clearTimeout(generationTimeoutRef.current);
      generationTimeoutRef.current = null;
      inFlightRef.current = false;
      abortRef.current = null;
      setIsGenerating(false);
    }
  };

  const handleStopGeneration = () => {
    if (!inFlightRef.current) return;
    generationStopReasonRef.current = 'manual';
    if (generationTimeoutRef.current) clearTimeout(generationTimeoutRef.current);
    generationTimeoutRef.current = null;
    setAiError('Generation stopped. You can start it again whenever you are ready.');
    abortRef.current?.abort();
  };

  const handleRequestGenerate = () => {
    if (isGenerating || inFlightRef.current) return;
    if (activePlan?.status === 'approved' || activePendingCount === 0) {
      setShowRegenerateConfirm(true);
      return;
    }
    void handleGenerate();
  };

  const confirmRegenerate = () => {
    setShowRegenerateConfirm(false);
    void handleGenerate();
  };

  const handleDragStart = (blockId: string) => {
    setDraggingBlockId(blockId);
    setDropTargetBlockId(blockId);
    const blocks = activePlan?.schedule || [];
    Promise.all(
      blocks.map((block) => new Promise<{ id: string; top: number; bottom: number; center: number } | null>((resolve) => {
        const row = timelineRowRefs.current[block.id];
        if (!row) { resolve(null); return; }
        row.measureInWindow((_x, y, _width, height) => {
          resolve({ id: block.id, top: y, bottom: y + height, center: y + height / 2 });
        });
      }))
    ).then((bounds) => {
      dragBoundsRef.current = bounds.filter((item): item is { id: string; top: number; bottom: number; center: number } => Boolean(item));
    });
  };

  const findDropTarget = (absoluteY: number) => {
    const bounds = dragBoundsRef.current;
    if (!bounds.length) return null;
    return bounds.find((item) => absoluteY >= item.top && absoluteY <= item.bottom)
      || bounds.reduce((closest, item) =>
        Math.abs(item.center - absoluteY) < Math.abs(closest.center - absoluteY) ? item : closest
      );
  };

  const handleDragMove = (_blockId: string, absoluteY: number) => {
    const target = findDropTarget(absoluteY);
    if (target) setDropTargetBlockId((current) => current === target.id ? current : target.id);
  };

  const handleDragEnd = async (blockId: string, absoluteY: number) => {
    const target = findDropTarget(absoluteY);
    setDraggingBlockId(null);
    setDropTargetBlockId(null);
    dragBoundsRef.current = [];
    if (!activePlan || !target || target.id === blockId) return;

    const result = reorderScheduleBlock(activePlan.schedule, blockId, target.id);
    if (!result.ok || !result.schedule) {
      showToast(result.error || 'Could not reorder this schedule item.', 'error');
      return;
    }
    await applyScheduleUpdate(result.schedule);
    showToast('Schedule reordered. Review and approve the updated plan.', 'success');
  };

  const applyScheduleUpdate = async (
    nextSchedule: ScheduleBlock[],
    extra?: Partial<DailyAIPlan>
  ) => {
    if (!activePlan) return;
    const totals = recomputePlanTotals(nextSchedule);
    const updated: DailyAIPlan = {
      ...activePlan,
      ...extra,
      status: 'draft',
      approved_at: null,
      schedule: nextSchedule,
      total_productive_minutes: totals.total_productive_minutes,
      total_break_minutes: totals.total_break_minutes,
      updated_at: new Date().toISOString(),
    };
    setDraftOverride(updated);
    await saveAIPlan(updated);
  };

  const handleSwapBlock = async (blockId: string, dir: 'up' | 'down') => {
    if (!activePlan) return;
    const next = swapAdjacentScheduleBlocks(activePlan.schedule, blockId, dir);
    await applyScheduleUpdate(next);
  };

  const handleAdjustDuration = async (blockId: string, newMins: number) => {
    if (!activePlan) return;
    const next = changeScheduleBlockDuration(
      activePlan.schedule,
      blockId,
      newMins
    );
    await applyScheduleUpdate(next);
  };

  const handleRemoveBlock = async (block: ScheduleBlock) => {
    if (!activePlan) return;
    const nextSchedule = activePlan.schedule.filter((b) => b.id !== block.id);
    const nextUnscheduled = [...activePlan.unscheduled_tasks];
    if (
      block.type === 'task' &&
      block.task_id &&
      !nextUnscheduled.some((u) => u.task_id === block.task_id)
    ) {
      nextUnscheduled.push({
        task_id: block.task_id,
        title: block.title,
        reason: 'Removed from schedule during review.',
      });
    }
    await applyScheduleUpdate(nextSchedule, {
      unscheduled_tasks: nextUnscheduled,
    });
    showToast('Removed from schedule', 'info');
  };

  const handleConfirmMoveTime = async () => {
    if (!activePlan || !movingBlock) return;
    const res = moveBlockToTime(
      activePlan.schedule,
      movingBlock.id,
      moveTimeInput.trim()
    );
    if (!res.ok || !res.schedule) {
      setMoveErr(res.error || 'Could not move block.');
      return;
    }
    await applyScheduleUpdate(res.schedule);
    setMovingBlock(null);
    setMoveErr('');
    showToast('Task moved');
  };

  const handleConfirmDurationModal = async () => {
    if (!durationBlock) return;
    const val = Number(durationInput);
    if (isNaN(val) || val < 5 || val > 480) return;
    await handleAdjustDuration(durationBlock.id, val);
    setDurationBlock(null);
    showToast('Duration updated');
  };

  const handleConfirmAddBreak = async () => {
    if (!activePlan) return;
    const dur = Number(breakDurInput);
    if (isNaN(dur) || dur < 5 || dur > 180) {
      setBreakErr('Enter duration between 5 and 180 minutes.');
      return;
    }
    const res = insertBreakIntoSchedule(
      activePlan.schedule,
      breakTimeInput.trim(),
      dur,
      breakTitleInput
    );
    if (!res.ok || !res.schedule) {
      setBreakErr(res.error || 'Could not add break.');
      return;
    }
    await applyScheduleUpdate(res.schedule);
    setAddBreakOpen(false);
    setBreakErr('');
    showToast('Break added to schedule');
  };

  const handleApprovePlan = async () => {
    if (!activePlan) return;
    await approveAIPlan(activePlan);
    setDraftOverride(null);
    setEditMode(false);
  };

  const overviewStats = useMemo(() => {
    if (!activePlan) {
      return {
        plannedTasks: 0,
        productiveMinutes: 0,
        breakMinutes: 0,
        freeMinutes: 0,
      };
    }
    const plannedTasks = activePlan.schedule.filter(
      (b) => b.type === 'task'
    ).length;
    const freeMinutes = computeFreeTimeMinutes(
      activePlan.schedule,
      plannerPreferences
    );
    return {
      plannedTasks,
      productiveMinutes: activePlan.total_productive_minutes,
      breakMinutes: activePlan.total_break_minutes,
      freeMinutes,
    };
  }, [activePlan, plannerPreferences]);

  const online = checkIsOnline();

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Date Selector & Preferences Header */}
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
        <View style={[styles.dateHeader, isCompact && styles.dateHeaderCompact]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.dateTitle, { color: colors.text }]}>
              {isCompact ? new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : formatDateLong(selectedDate)}
            </Text>
            <View style={styles.statusMetaRow}>
              <Text style={[styles.dateSub, { color: colors.textMuted }]}>
                {activePendingCount} active task{activePendingCount === 1 ? '' : 's'}
              </Text>
              {activePlan ? (
                <View
                  style={[
                    styles.planStatePill,
                    {
                      backgroundColor:
                        activePlan.status === 'approved'
                          ? colors.successLight
                          : colors.warningLight,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.planStateText,
                      {
                        color:
                          activePlan.status === 'approved'
                            ? colors.success
                            : colors.warning,
                      },
                    ]}
                  >
                    {activePlan.status === 'approved' ? 'Approved' : 'Draft'}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <View style={[styles.dateNav, isCompact && styles.dateNavCompact]}>
            <TouchableOpacity
              style={[
                styles.iconNavBtn,
                { backgroundColor: colors.surfaceMuted },
              ]}
              onPress={() => handleSelectDate(addDaysISO(selectedDate, -1))}
            >
              <Ionicons name="chevron-back" size={16} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.todayBtn,
                {
                  backgroundColor:
                    selectedDate === today
                      ? colors.primaryLight
                      : colors.surfaceMuted,
                },
              ]}
              onPress={() => handleSelectDate(today)}
            >
              <Text
                style={[
                  styles.todayBtnText,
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
                styles.iconNavBtn,
                { backgroundColor: colors.surfaceMuted },
              ]}
              onPress={() => handleSelectDate(addDaysISO(selectedDate, 1))}
            >
              <Ionicons name="chevron-forward" size={16} color={colors.text} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.iconNavBtn,
                { backgroundColor: colors.surfaceMuted },
              ]}
              onPress={() => setDatePickerOpen(true)}
            >
              <Ionicons
                name="calendar-outline"
                size={16}
                color={colors.primary}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Saved Plans Strip (for offline access to past approved plans) */}
        {savedPlanDates.some((sp) => sp.date !== selectedDate) ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.savedStrip}
          >
            <Text style={[styles.savedLabel, { color: colors.textMuted }]}>
              Saved plans:
            </Text>
            {savedPlanDates.filter((sp) => sp.date !== selectedDate).map((sp) => {
              const active = sp.date === selectedDate;
              return (
                <TouchableOpacity
                  key={sp.date}
                  style={[
                    styles.savedChip,
                    {
                      backgroundColor: active
                        ? colors.primaryLight
                        : colors.surfaceMuted,
                      borderColor: active
                        ? colors.primaryBorder
                        : colors.border,
                    },
                  ]}
                  onPress={() => handleSelectDate(sp.date)}
                >
                  <View
                    style={[
                      styles.savedDot,
                      {
                        backgroundColor:
                          sp.status === 'approved'
                            ? colors.success
                            : colors.warning,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.savedChipText,
                      {
                        color: active ? colors.primary : colors.textSecondary,
                      },
                    ]}
                  >
                    {formatDateShort(sp.date)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {!plannerPreferences.onboardingCompleted || prefsOpen ? (
          <View style={[styles.prefsBox, { borderTopColor: colors.borderLight }]}>
            <View style={styles.overviewTop}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Let's understand your day</Text>
                <Text style={[styles.summaryText, { color: colors.textMuted }]}>
                  Set up your routine in two quick steps. You can change it anytime.
                </Text>
              </View>
              <Text style={[styles.prefLabel, { color: colors.primary }]}>Step {routineStep} of 2</Text>
            </View>
            <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
              <View style={[styles.progressFill, { backgroundColor: colors.primary, width: routineStep === 1 ? '50%' : '100%' }]} />
            </View>

            {routineStep === 1 ? (
              <>
                <Text style={[styles.prefLabel, { color: colors.textMuted }]}>1. What best describes your routine?</Text>
                <View style={styles.breakPrefRow}>
                  {([
                    ['office', 'Office'],
                    ['freelancer', 'Freelancer'],
                    ['student', 'Student'],
                    ['flexible', 'Flexible'],
                  ] as const).map(([value, label]) => (
                    <TouchableOpacity key={value} style={[styles.breakChip, {
                      backgroundColor: plannerPreferences.routineType === value ? colors.primaryLight : colors.surfaceMuted,
                      borderColor: plannerPreferences.routineType === value ? colors.primaryBorder : colors.border,
                    }]} onPress={() => updatePlannerPreferences({ routineType: value })}>
                      <Text style={[styles.breakChipText, { color: plannerPreferences.routineType === value ? colors.primary : colors.textSecondary }]}>{label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.prefLabel, { color: colors.textMuted }]}>2. How should your day feel?</Text>
                <View style={styles.breakPrefRow}>
                  {([
                    ['focused', 'Focused'],
                    ['balanced', 'Balanced'],
                    ['relaxed', 'Relaxed'],
                    ['productive', 'Productive'],
                  ] as const).map(([value, label]) => (
                    <TouchableOpacity key={value} style={[styles.breakChip, {
                      backgroundColor: plannerPreferences.dayStyle === value ? colors.primaryLight : colors.surfaceMuted,
                      borderColor: plannerPreferences.dayStyle === value ? colors.primaryBorder : colors.border,
                    }]} onPress={() => updatePlannerPreferences({ dayStyle: value })}>
                      <Text style={[styles.breakChipText, { color: plannerPreferences.dayStyle === value ? colors.primary : colors.textSecondary }]}>{label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.prefLabel, { color: colors.textMuted }]}>3. Which days do you usually work or study?</Text>
                <View style={styles.breakPrefRow}>
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, day) => {
                    const active = plannerPreferences.workDays.includes(day);
                    return (
                      <TouchableOpacity key={label} style={[styles.breakChip, {
                        backgroundColor: active ? colors.primaryLight : colors.surfaceMuted,
                        borderColor: active ? colors.primaryBorder : colors.border,
                      }]} onPress={() => {
                        const next = active
                          ? plannerPreferences.workDays.filter((item) => item !== day)
                          : [...plannerPreferences.workDays, day].sort((a, b) => a - b);
                        updatePlannerPreferences({ workDays: next });
                      }}>
                        <Text style={[styles.breakChipText, { color: active ? colors.primary : colors.textSecondary }]}>{label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={[styles.summaryText, { color: colors.textMuted }]}>
                  Select any combination, including weekends or every day.
                </Text>
                <TouchableOpacity style={[styles.routineContinueBtn, { backgroundColor: colors.primary }]} onPress={() => {
                  if (plannerPreferences.workDays.length === 0) {
                    showToast('Choose at least one working or study day.', 'error');
                    return;
                  }
                  setRoutineStep(2);
                }}>
                  <Text style={[styles.approveBtnText, { color: colors.onPrimary }]}>Continue to timings</Text>
                  <Ionicons name="arrow-forward" size={17} color={colors.onPrimary} />
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.routineSectionHeading}>
                  <View style={[styles.routineSectionIcon, { backgroundColor: colors.primaryLight }]}>
                    <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.routineSectionHeadingText}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Daily Schedule</Text>
                    <Text style={[styles.summaryText, { color: colors.textMuted }]}>Your normal weekday timings.</Text>
                  </View>
                </View>
                <View style={styles.prefsGrid}>
                  {([
                    ['wakeUpTime', 'Wake up', '07:00'],
                    ['bedTime', 'Bedtime', '23:00'],
                    ['workStartTime', 'Work starts', '09:00'],
                    ['workEndTime', 'Work ends', '18:00'],
                  ] as const).map(([field, label, placeholder]) => (
                    <View style={[styles.prefField, styles.routineTimeField]} key={field}>
                      <Text style={[styles.prefLabel, { color: colors.textMuted }]}>{label}</Text>
                      <TouchableOpacity activeOpacity={0.75} accessibilityRole="button"
                        accessibilityLabel={`Choose ${label}, currently ${formatTime12Hour(plannerPreferences[field])}`}
                        style={[styles.timeInputRow, styles.timeFieldButton, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
                        onPress={() => openRoutineTimePicker(plannerPreferences[field], false, field)}>
                        <Text style={[styles.timeFieldValue, { color: colors.text }]}>{formatTime12Hour(plannerPreferences[field]) || placeholder}</Text>
                        <View style={[styles.timePickerButton, { borderColor: colors.border }]}>
                          <Ionicons name="time-outline" size={17} color={colors.primary} />
                        </View>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>

                <View style={[styles.routineSectionDivider, { backgroundColor: colors.borderLight }]} />
                <View style={styles.routineSectionHeading}>
                  <View style={[styles.routineSectionIcon, { backgroundColor: colors.primaryLight }]}>
                    <Ionicons name="heart-outline" size={18} color={colors.primary} />
                  </View>
                  <View style={styles.routineSectionHeadingText}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Personal Time</Text>
                    <Text style={[styles.summaryText, { color: colors.textMuted }]}>Tell AI how much personal time you need and when you prefer it.</Text>
                  </View>
                </View>

                <View style={styles.routineChoiceGroup}>
                  <Text style={[styles.prefLabel, { color: colors.text }]}>When do you prefer your personal time?</Text>
                  <View style={styles.routineChoiceGrid}>
                    {([
                      ['before_work', 'Before work', 'sunny-outline'],
                      ['flexible', 'Flexible', 'sparkles-outline'],
                      ['after_work', 'After work', 'moon-outline'],
                    ] as const).map(([value, label, icon]) => {
                      const active = plannerPreferences.personalTimePreference === value;
                      return (
                        <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected: active }}
                          style={[styles.personalTimeChoice, { backgroundColor: active ? colors.primary : colors.surfaceMuted, borderColor: active ? colors.primary : colors.border }]}
                          onPress={() => updatePlannerPreferences({ personalTimePreference: value })}>
                          <Ionicons name={icon} size={19} color={active ? colors.onPrimary : colors.primary} />
                          <Text style={[styles.routineChoiceTitle, { color: active ? colors.onPrimary : colors.text }]}>{label}</Text>
                          {active ? <Ionicons name="checkmark-circle" size={14} color={colors.onPrimary} style={styles.routineChoiceCheck} /> : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.routineChoiceGroup}>
                  <View style={styles.routineChoiceHeading}>
                    <Text style={[styles.prefLabel, { color: colors.text }]}>Daily free time</Text>
                    <Text style={[styles.summaryText, { color: colors.textMuted }]}>How much personal time do you need?</Text>
                  </View>
                  <View style={styles.routineChoiceGrid}>
                    {([60, 120, 180, 240] as const).map((minutes) => {
                      const active = plannerPreferences.freeTimeMinutes === minutes;
                      const label = minutes === 240 ? '4+ hours' : `${minutes / 60} hour${minutes === 60 ? '' : 's'}`;
                      return (
                        <TouchableOpacity key={minutes} accessibilityRole="button" accessibilityState={{ selected: active }}
                          style={[styles.routineChoiceChip, { backgroundColor: active ? colors.primary : colors.surfaceMuted, borderColor: active ? colors.primary : colors.border }]}
                          onPress={() => updatePlannerPreferences({ freeTimeMinutes: minutes })}>
                          <Text style={[styles.routineChoiceTitle, { color: active ? colors.onPrimary : colors.text }]}>{label}</Text>
                          <Text style={[styles.routineChoiceSubtitle, { color: active ? colors.onPrimary : colors.textMuted }]}>{minutes} min</Text>
                          {active ? <Ionicons name="checkmark-circle" size={15} color={colors.onPrimary} style={styles.routineChoiceCheck} /> : null}
                        </TouchableOpacity>
                      );
                    })}
                    <TouchableOpacity accessibilityRole="button"
                      accessibilityState={{ selected: ![60, 120, 180, 240].includes(plannerPreferences.freeTimeMinutes) }}
                      style={[styles.routineChoiceChip, { backgroundColor: ![60, 120, 180, 240].includes(plannerPreferences.freeTimeMinutes) ? colors.primary : colors.surfaceMuted, borderColor: ![60, 120, 180, 240].includes(plannerPreferences.freeTimeMinutes) ? colors.primary : colors.border }]}
                      onPress={() => setFreeTimeCustomExpanded((value) => !value)}>
                      <Text style={[styles.routineChoiceTitle, { color: ![60, 120, 180, 240].includes(plannerPreferences.freeTimeMinutes) ? colors.onPrimary : colors.text }]}>Custom</Text>
                      <Text style={[styles.routineChoiceSubtitle, { color: ![60, 120, 180, 240].includes(plannerPreferences.freeTimeMinutes) ? colors.onPrimary : colors.textMuted }]}>
                        {![60, 120, 180, 240].includes(plannerPreferences.freeTimeMinutes) ? formatDurationHours(plannerPreferences.freeTimeMinutes) : 'Set your own'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  {freeTimeCustomExpanded ? (
                    <View style={[styles.customDurationRow, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
                      <Text style={[styles.summaryText, { color: colors.textSecondary }]}>Custom duration</Text>
                      <View style={styles.customDurationControls}>
                        <TouchableOpacity accessibilityLabel="Decrease free time by 30 minutes"
                          disabled={plannerPreferences.freeTimeMinutes <= 30}
                          style={[styles.customDurationButton, { backgroundColor: colors.surface, opacity: plannerPreferences.freeTimeMinutes <= 30 ? 0.4 : 1 }]}
                          onPress={() => updatePlannerPreferences({ freeTimeMinutes: Math.max(30, plannerPreferences.freeTimeMinutes - 30) })}>
                          <Ionicons name="remove" size={18} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={[styles.customDurationValue, { color: colors.text }]}>
                          {formatDurationHours(plannerPreferences.freeTimeMinutes)}
                        </Text>
                        <TouchableOpacity accessibilityLabel="Increase free time by 30 minutes"
                          disabled={plannerPreferences.freeTimeMinutes >= 600}
                          style={[styles.customDurationButton, { backgroundColor: colors.surface, opacity: plannerPreferences.freeTimeMinutes >= 600 ? 0.4 : 1 }]}
                          onPress={() => updatePlannerPreferences({ freeTimeMinutes: Math.min(600, plannerPreferences.freeTimeMinutes + 30) })}>
                          <Ionicons name="add" size={18} color={colors.text} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : null}
                </View>

                <View style={styles.routineChoiceGroup}>
                  <View style={styles.routineChoiceHeading}>
                    <Text style={[styles.prefLabel, { color: colors.text }]}>Short breaks during work/study</Text>
                    <Text style={[styles.summaryText, { color: colors.textMuted }]}>How often would you like to take breaks during work or study?</Text>
                  </View>
                  <View style={styles.routineChoiceGrid}>
                    {([2, 3, 4, 5] as const).map((count) => {
                      const active = plannerPreferences.breakCount === count;
                      return (
                        <TouchableOpacity key={count} accessibilityRole="button" accessibilityState={{ selected: active }}
                          style={[styles.routineChoiceChip, { backgroundColor: active ? colors.primary : colors.surfaceMuted, borderColor: active ? colors.primary : colors.border }]}
                          onPress={() => updatePlannerPreferences({ breakCount: count })}>
                          <Text style={[styles.routineChoiceTitle, { color: active ? colors.onPrimary : colors.text }]}>{count}</Text>
                          <Text style={[styles.routineChoiceSubtitle, { color: active ? colors.onPrimary : colors.textMuted }]}>breaks</Text>
                          {active ? <Ionicons name="checkmark-circle" size={15} color={colors.onPrimary} style={styles.routineChoiceCheck} /> : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.routineChoiceGroup}>
                  <Text style={[styles.prefLabel, { color: colors.text }]}>Break duration</Text>
                  <View style={styles.routineChoiceGrid}>
                    {BREAK_PRESETS.map((minutes) => {
                      const active = plannerPreferences.breakMinutes === minutes;
                      return (
                        <TouchableOpacity key={minutes} accessibilityRole="button" accessibilityState={{ selected: active }}
                          style={[styles.routineChoiceChip, styles.routineCompactChoice, { backgroundColor: active ? colors.primary : colors.surfaceMuted, borderColor: active ? colors.primary : colors.border }]}
                          onPress={() => updatePlannerPreferences({ breakMinutes: minutes })}>
                          <Text style={[styles.routineChoiceTitle, { color: active ? colors.onPrimary : colors.text }]}>{minutes} min</Text>
                          {active ? <Ionicons name="checkmark-circle" size={14} color={colors.onPrimary} style={styles.routineChoiceCheck} /> : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.routineChoiceGroup}>
                  <Text style={[styles.prefLabel, { color: colors.text }]}>Lunch duration</Text>
                  <View style={styles.routineChoiceGrid}>
                    {([30, 45, 60, 90] as const).map((minutes) => {
                      const active = plannerPreferences.lunchBreakMinutes === minutes;
                      return (
                        <TouchableOpacity key={minutes} accessibilityRole="button" accessibilityState={{ selected: active }}
                          style={[styles.routineChoiceChip, styles.routineCompactChoice, { backgroundColor: active ? colors.primary : colors.surfaceMuted, borderColor: active ? colors.primary : colors.border }]}
                          onPress={() => updatePlannerPreferences({ lunchBreakMinutes: minutes })}>
                          <Text style={[styles.routineChoiceTitle, { color: active ? colors.onPrimary : colors.text }]}>{minutes} min</Text>
                          {active ? <Ionicons name="checkmark-circle" size={14} color={colors.onPrimary} style={styles.routineChoiceCheck} /> : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <TouchableOpacity style={[styles.prefsToggle, { borderTopColor: colors.borderLight }]} onPress={() => setFreeTimeWindowExpanded((value) => !value)}>
                  <View style={styles.prefsToggleLeft}>
                    <Ionicons name="time-outline" size={15} color={colors.textSecondary} />
                    <Text style={[styles.prefsSummary, { color: colors.textSecondary }]}>Set preferred free-time hours</Text>
                    <Text style={[styles.optionalLabel, { color: colors.textMuted }]}>Optional</Text>
                  </View>
                  <Ionicons name={freeTimeWindowExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.primary} />
                </TouchableOpacity>
                {freeTimeWindowExpanded ? (
                  <View style={styles.prefsGrid}>
                    {([
                      ['freeTimeStartTime', 'Free time starts', '19:00'],
                      ['freeTimeEndTime', 'Free time ends', '21:00'],
                    ] as const).map(([field, label, placeholder]) => (
                      <View style={[styles.prefField, styles.routineTimeField]} key={field}>
                        <Text style={[styles.prefLabel, { color: colors.textMuted }]}>{label}</Text>
                        <TouchableOpacity activeOpacity={0.75} accessibilityRole="button"
                          accessibilityLabel={`Choose ${label}, currently ${formatTime12Hour(plannerPreferences[field])}`}
                          style={[styles.timeInputRow, styles.timeFieldButton, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
                          onPress={() => openRoutineTimePicker(plannerPreferences[field], false, field)}>
                          <Text style={[styles.timeFieldValue, { color: colors.text }]}>{formatTime12Hour(plannerPreferences[field]) || placeholder}</Text>
                          <View style={[styles.timePickerButton, { borderColor: colors.border }]}>
                            <Ionicons name="time-outline" size={17} color={colors.primary} />
                          </View>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                ) : null}

                <TouchableOpacity style={[styles.prefsToggle, { borderTopColor: colors.borderLight }]} onPress={() => setWeekendExpanded((value) => !value)}>
                  <View style={styles.prefsToggleLeft}>
                    <View style={[styles.routineSectionIcon, { backgroundColor: colors.primaryLight, width: 30, height: 30, borderRadius: 9 }]}>
                      <Ionicons name="calendar-outline" size={15} color={colors.primary} />
                    </View>
                    <View style={styles.routineSectionHeadingText}>
                      <Text style={[styles.prefsSummary, { color: colors.text }]}>Weekend Routine <Text style={{ color: colors.textMuted, fontWeight: '400' }}>(Optional)</Text></Text>
                      <Text style={[styles.summaryText, { color: colors.textMuted }]}>Configure how you want AI to plan your weekends.</Text>
                    </View>
                  </View>
                  <Ionicons name={weekendExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.primary} />
                </TouchableOpacity>
                {weekendExpanded ? (
                  <View style={styles.weekendRoutineContent}>
                    <Text style={[styles.prefLabel, { color: colors.text }]}>Weekend type</Text>
                    <Text style={[styles.summaryText, { color: colors.textMuted }]}>How do you usually spend your weekends?</Text>
                    {([
                      ['rest', 'Rest & Personal Time', 'No fixed work schedule. Focus on relaxation and personal activities.', 'bed-outline'],
                      ['light_work', 'Light Work', 'Some work or study with a flexible schedule.', 'laptop-outline'],
                      ['custom_work', 'Custom Work Schedule', 'I have regular working hours on weekends.', 'briefcase-outline'],
                    ] as const).map(([value, label, description, icon]) => {
                      const active = plannerPreferences.weekendRoutineType === value;
                      return (
                        <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected: active }}
                          style={[styles.weekendTypeCard, { backgroundColor: active ? colors.primary : colors.surfaceMuted, borderColor: active ? colors.primary : colors.border }]}
                          onPress={() => updatePlannerPreferences({ weekendRoutineType: value, weekendRoutineEnabled: true })}>
                          <Ionicons name={icon} size={21} color={active ? colors.onPrimary : colors.primary} />
                          <View style={styles.weekendTypeCopy}>
                            <Text style={[styles.routineChoiceTitle, { color: active ? colors.onPrimary : colors.text }]}>{label}</Text>
                            <Text style={[styles.summaryText, { color: active ? colors.onPrimary : colors.textMuted }]}>{description}</Text>
                          </View>
                          {active ? <Ionicons name="checkmark-circle" size={17} color={colors.onPrimary} /> : null}
                        </TouchableOpacity>
                      );
                    })}
                    <Text style={[styles.prefLabel, { color: colors.text, marginTop: 8 }]}>Weekend timings</Text>
                    <View style={styles.prefsGrid}>
                      {([
                        ['wakeUpTime', 'Wake up', '08:00'],
                        ['bedTime', 'Bedtime', '23:30'],
                        ...(plannerPreferences.weekendRoutineType !== 'rest' ? [
                          ['workStartTime', 'Work starts', '10:00'],
                          ['workEndTime', 'Work ends', '13:00'],
                        ] as const : []),
                      ] as const).map(([field, label, placeholder]) => (
                        <View style={[styles.prefField, styles.routineTimeField]} key={field}>
                          <Text style={[styles.prefLabel, { color: colors.textMuted }]}>Weekend {label}</Text>
                          <TouchableOpacity activeOpacity={0.75} accessibilityRole="button"
                            accessibilityLabel={`Choose weekend ${label}, currently ${formatTime12Hour(plannerPreferences.weekendRoutine[field])}`}
                            style={[styles.timeInputRow, styles.timeFieldButton, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
                            onPress={() => openRoutineTimePicker(plannerPreferences.weekendRoutine[field], true, field)}>
                            <Text style={[styles.timeFieldValue, { color: colors.text }]}>{formatTime12Hour(plannerPreferences.weekendRoutine[field]) || placeholder}</Text>
                            <View style={[styles.timePickerButton, { borderColor: colors.border }]}>
                              <Ionicons name="time-outline" size={17} color={colors.primary} />
                            </View>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                    <Text style={[styles.summaryText, { color: colors.textMuted }]}>
                      {plannerPreferences.weekendRoutineType === 'rest' ? 'No work sessions will be planned unless you add specific tasks.' : 'Work sessions will follow your weekend timings.'}
                    </Text>
                  </View>
                ) : null}

                <View style={[styles.routineSummary, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
                  <Text style={[styles.prefLabel, { color: colors.text }]}>Your routine summary</Text>
                  <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                    Work {formatTime12Hour(plannerPreferences.workStartTime)}–{formatTime12Hour(plannerPreferences.workEndTime)} · Personal time {formatDurationHours(plannerPreferences.freeTimeMinutes)} ({plannerPreferences.personalTimePreference.replace('_', ' ')})
                  </Text>
                  <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                    {plannerPreferences.breakCount} work breaks × {plannerPreferences.breakMinutes} min · Lunch {plannerPreferences.lunchBreakMinutes} min · {plannerPreferences.dayStyle}
                  </Text>
                </View>

                <View style={styles.reviewBar}>
                  <TouchableOpacity style={[styles.modalCancel, { borderColor: colors.border }]} onPress={() => setRoutineStep(1)}>
                    <Text style={[styles.secondaryBtnText, { color: colors.textSecondary }]}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.modalSave, { backgroundColor: colors.primary }]} onPress={async () => {
                    const validTime = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
                    const toMinutes = (value: string) => {
                      const [hours, minutes] = value.split(':').map(Number);
                      return hours * 60 + minutes;
                    };
                    const weekdayTimes = [plannerPreferences.wakeUpTime, plannerPreferences.bedTime, plannerPreferences.workStartTime, plannerPreferences.workEndTime, plannerPreferences.freeTimeStartTime, plannerPreferences.freeTimeEndTime];
                    const weekendTimes = weekendExpanded ? Object.values(plannerPreferences.weekendRoutine).filter((value): value is string => typeof value === 'string' && value.includes(':')) : [];
                    if (weekdayTimes.some((value) => !validTime(value)) || weekendTimes.some((value) => !validTime(value))) {
                      showToast('Enter all times in 24-hour HH:MM format.', 'error');
                      return;
                    }
                    if (toMinutes(plannerPreferences.wakeUpTime) >= toMinutes(plannerPreferences.bedTime) ||
                        toMinutes(plannerPreferences.workStartTime) >= toMinutes(plannerPreferences.workEndTime) ||
                        toMinutes(plannerPreferences.freeTimeStartTime) >= toMinutes(plannerPreferences.freeTimeEndTime) ||
                        toMinutes(plannerPreferences.workStartTime) < toMinutes(plannerPreferences.wakeUpTime) ||
                        toMinutes(plannerPreferences.workEndTime) > toMinutes(plannerPreferences.bedTime) ||
                        toMinutes(plannerPreferences.freeTimeStartTime) < toMinutes(plannerPreferences.wakeUpTime) ||
                        toMinutes(plannerPreferences.freeTimeEndTime) > toMinutes(plannerPreferences.bedTime)) {
                      showToast('Check your wake-up, work and free-time ranges.', 'error');
                      return;
                    }
                    if (toMinutes(plannerPreferences.workStartTime) < toMinutes(plannerPreferences.freeTimeEndTime) &&
                        toMinutes(plannerPreferences.freeTimeStartTime) < toMinutes(plannerPreferences.workEndTime)) {
                      showToast('Your work and protected free-time windows overlap.', 'error');
                      return;
                    }
                    if (weekendExpanded) {
                      const w = plannerPreferences.weekendRoutine;
                      if (toMinutes(w.wakeUpTime) >= toMinutes(w.bedTime)) {
                        showToast('Weekend bedtime must be later than wake-up time.', 'error');
                        return;
                      }
                      if (plannerPreferences.weekendRoutineType !== 'rest' &&
                          (toMinutes(w.workStartTime) >= toMinutes(w.workEndTime) ||
                           toMinutes(w.workStartTime) < toMinutes(w.wakeUpTime) ||
                           toMinutes(w.workEndTime) > toMinutes(w.bedTime))) {
                        showToast('Check your weekend work hours.', 'error');
                        return;
                      }
                      await updatePlannerPreferences({ weekendRoutineEnabled: true });
                    } else {
                      await updatePlannerPreferences({ weekendRoutineEnabled: false });
                    }
                    await updatePlannerPreferences({ onboardingCompleted: true });
                    setPrefsOpen(false);
                    setRoutineStep(1);
                    showToast('Your daily routine has been saved.');
                  }}>
                    <Text style={[styles.approveBtnText, { color: colors.onPrimary }]}>{plannerPreferences.onboardingCompleted ? 'Save routine changes' : 'Save routine & continue'}</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        ) : null}

        {plannerPreferences.onboardingCompleted ? (
          <TouchableOpacity
            style={[styles.prefsToggle, { borderTopColor: colors.borderLight }]}
            onPress={() => {
              setRoutineStep(1);
              setWeekendExpanded(plannerPreferences.weekendRoutineEnabled);
              setPrefsOpen((value) => !value);
            }}
          >
            <View style={styles.prefsToggleLeft}>
              <Ionicons name="time-outline" size={15} color={colors.textSecondary} />
              <Text style={[styles.prefsSummary, { color: colors.textSecondary }]}>
                Edit daily routine · {plannerPreferences.dayStyle} · {plannerPreferences.breakCount} breaks
              </Text>
            </View>
            <Ionicons name={prefsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Instructions & Generate Controls */}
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
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          AI Instructions (Optional)
        </Text>
        <TextInput
          style={[
            styles.instructionsInput,
            {
              backgroundColor: colors.surfaceMuted,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
          value={instructions}
          onChangeText={setInstructions}
          placeholder='e.g., "I have an appointment at 4 PM" or "Keep my evening free"'
          placeholderTextColor={colors.textMuted}
          multiline
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled
          contentContainerStyle={styles.presetsRow}
        >
          {INSTRUCTION_PRESETS.map((preset) => (
            <TouchableOpacity
              key={preset}
              style={[
                styles.presetChip,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
              onPress={() =>
                setInstructions((prev) =>
                  prev.trim() ? `${prev.trim()} ${preset}` : preset
                )
              }
            >
              <Text
                style={[styles.presetText, { color: colors.textSecondary }]}
              >
                {preset}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={[styles.prayerOptionsCard, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
          <TouchableOpacity style={styles.prayerToggleRow} onPress={() => setIncludePrayerTimes((value) => !value)}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Include prayer timings?</Text>
              <Text style={[styles.summaryText, { color: colors.textMuted }]}>Optional. Retrieve verified timings for this date and reserve time for each prayer.</Text>
            </View>
            <View style={[styles.prayerSwitch, { backgroundColor: includePrayerTimes ? colors.primary : colors.border }]}>
              <View style={[styles.prayerSwitchThumb, { alignSelf: includePrayerTimes ? 'flex-end' : 'flex-start', backgroundColor: colors.white }]} />
            </View>
          </TouchableOpacity>
          {includePrayerTimes ? (
            <>
              <View style={styles.prefsGrid}>
                <View style={styles.prefField}>
                  <Text style={[styles.prefLabel, { color: colors.textMuted }]}>City</Text>
                  <TextInput style={[styles.prefInput, { backgroundColor: colors.solidSurface, borderColor: colors.border, color: colors.text }]} value={prayerCity} onChangeText={setPrayerCity} placeholder="e.g. Namakkal" placeholderTextColor={colors.textMuted} />
                </View>
                <View style={styles.prefField}>
                  <Text style={[styles.prefLabel, { color: colors.textMuted }]}>Country</Text>
                  <TextInput style={[styles.prefInput, { backgroundColor: colors.solidSurface, borderColor: colors.border, color: colors.text }]} value={prayerCountry} onChangeText={setPrayerCountry} placeholder="e.g. India" placeholderTextColor={colors.textMuted} />
                </View>
              </View>
              <Text style={[styles.prefLabel, { color: colors.textMuted }]}>Prayer block duration</Text>
              <View style={styles.breakPrefRow}>
                {[10, 15, 20, 30].map((minutes) => (
                  <TouchableOpacity key={minutes} style={[styles.breakChip, { backgroundColor: prayerDurationMinutes === minutes ? colors.primaryLight : colors.solidSurface, borderColor: prayerDurationMinutes === minutes ? colors.primaryBorder : colors.border }]} onPress={() => setPrayerDurationMinutes(minutes)}>
                    <Text style={[styles.breakChipText, { color: prayerDurationMinutes === minutes ? colors.primary : colors.textSecondary }]}>{minutes} min</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={[styles.summaryText, { color: colors.textMuted }]}>Uses calculated prayer start times, not mosque jamaat/iqamah times. Prayer blocks stay at verified times, even outside your usual waking hours.</Text>
            </>
          ) : null}
        </View>

        {!online ? (
          <View
            style={[
              styles.alertBox,
              {
                backgroundColor: colors.warningLight,
                borderColor: `${colors.warning}44`,
              },
            ]}
          >
            <Ionicons
              name="cloud-offline-outline"
              size={16}
              color={colors.warning}
            />
            <Text style={[styles.alertText, { color: colors.textSecondary }]}>
              Offline mode: Generating new AI plans requires an internet
              connection. Previously saved plans remain available below.
            </Text>
          </View>
        ) : null}

        {aiError ? (
          <View
            style={[
              styles.alertBox,
              {
                backgroundColor: isOfflineErr
                  ? colors.warningLight
                  : colors.dangerLight,
                borderColor: isOfflineErr
                  ? `${colors.warning}44`
                  : `${colors.danger}44`,
              },
            ]}
          >
            <Ionicons
              name={
                isOfflineErr ? 'cloud-offline-outline' : 'alert-circle-outline'
              }
              size={16}
              color={isOfflineErr ? colors.warning : colors.danger}
            />
            <Text
              style={[
                styles.alertText,
                { color: isOfflineErr ? colors.text : colors.danger },
              ]}
            >
              {aiError}
            </Text>
            <TouchableOpacity
              style={[styles.retryBtn, { backgroundColor: colors.primary }]}
              onPress={handleGenerate}
              disabled={isGenerating}
            >
              <Text style={[styles.retryText, { color: colors.onPrimary }]}>
                Retry
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.generateActions}>
          <TouchableOpacity
            style={[
              styles.generateBtn,
              styles.generateBtnInlineStop,
              showRegenerateConfirm && styles.generateBtnHighlighted,
              { backgroundColor: colors.primary },

            ]}
            disabled={false}
            onPress={isGenerating ? handleStopGeneration : handleRequestGenerate}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={isGenerating ? 'Stop schedule generation' : activePlan ? 'Regenerate plan' : 'Generate my day'}
          >
            <View style={styles.generateBtnContent}>
              {isGenerating ? (
                <>
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                  <Text style={[styles.generateBtnText, { color: colors.onPrimary }]}>Generating…</Text>
                </>
              ) : (
                <>
                  <Ionicons name="sparkles" size={17} color={colors.onPrimary} />
                  <Text style={[styles.generateBtnText, { color: colors.onPrimary }]}>
                    {activePlan ? 'Regenerate Plan' : 'Generate My Day'}
                  </Text>
                </>
              )}
            </View>
            {isGenerating ? (
              <View style={[styles.inlineStopControl, { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
                <Ionicons name="stop" size={16} color={colors.onPrimary} />
              </View>
            ) : null}
          </TouchableOpacity>
        </View>
      </View>

      {/* Active Plan Display or Empty State */}
      {!activePlan ? (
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
          <EmptyState
            icon="sparkles-outline"
            title={
              activePendingCount === 0
                ? 'Add tasks first to build your AI schedule'
                : `No schedule generated for ${formatDateShort(selectedDate)}`
            }
            description={
              activePendingCount === 0
                ? 'Create tasks in Tasks or Home, then tap Generate My Day for a balanced schedule.'
                : 'Tap Generate My Day above to organize your tasks, breaks, and free time with Gemini.'
            }
          />
        </View>
      ) : (
        <>
          {/* Glass Daily Schedule Overview */}
          <GlassSurface style={styles.card} intensity={38}>
            <View style={styles.overviewTop}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Daily Schedule Overview
                </Text>
                <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
                  {activePlan.summary}
                </Text>
              </View>
              {overdueCount > 0 ? (
                <View
                  style={[
                    styles.overduePill,
                    { backgroundColor: colors.dangerLight },
                  ]}
                >
                  <Ionicons
                    name="alert-circle"
                    size={13}
                    color={colors.danger}
                  />
                  <Text
                    style={[styles.overdueText, { color: colors.danger }]}
                  >
                    {overdueCount} overdue
                  </Text>
                </View>
              ) : null}
            </View>

            <View
              style={[
                styles.overviewStats,
                { borderTopColor: colors.borderLight },
              ]}
            >
              <View style={styles.statCell}>
                <Text style={[styles.statVal, { color: colors.text }]}>
                  {overviewStats.plannedTasks}
                </Text>
                <Text style={[styles.statLbl, { color: colors.textMuted }]}>
                  Planned
                </Text>
              </View>
              <View
                style={[styles.statDiv, { backgroundColor: colors.border }]}
              />
              <View style={styles.statCell}>
                <Text style={[styles.statVal, { color: colors.primary }]}>
                  {formatMinutesLabel(overviewStats.productiveMinutes)}
                </Text>
                <Text style={[styles.statLbl, { color: colors.textMuted }]}>
                  Productive
                </Text>
              </View>
              <View
                style={[styles.statDiv, { backgroundColor: colors.border }]}
              />
              <View style={styles.statCell}>
                <Text style={[styles.statVal, { color: colors.success }]}>
                  {formatMinutesLabel(overviewStats.breakMinutes)}
                </Text>
                <Text style={[styles.statLbl, { color: colors.textMuted }]}>
                  Breaks
                </Text>
              </View>
              <View
                style={[styles.statDiv, { backgroundColor: colors.border }]}
              />
              <View style={styles.statCell}>
                <Text style={[styles.statVal, { color: colors.textSecondary }]}>
                  {formatMinutesLabel(overviewStats.freeMinutes)}
                </Text>
                <Text style={[styles.statLbl, { color: colors.textMuted }]}>
                  Free Time
                </Text>
              </View>
            </View>

            {/* Review & Approve Toolbar */}
            <View
              style={[
                styles.reviewBar,
                { borderTopColor: colors.borderLight },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: editMode
                      ? colors.primaryLight
                      : colors.surfaceMuted,
                    borderColor: editMode
                      ? colors.primaryBorder
                      : colors.border,
                  },
                ]}
                onPress={() => setEditMode((v) => !v)}
              >
                <Ionicons
                  name="create-outline"
                  size={15}
                  color={editMode ? colors.primary : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.secondaryBtnText,
                    { color: editMode ? colors.primary : colors.textSecondary },
                  ]}
                >
                  {editMode ? 'Done Editing' : 'Edit Schedule'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.secondaryBtn,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
                onPress={() => {
                  setBreakErr('');
                  setAddBreakOpen(true);
                }}
              >
                <Ionicons
                  name="cafe-outline"
                  size={15}
                  color={colors.textSecondary}
                />
                <Text
                  style={[
                    styles.secondaryBtnText,
                    { color: colors.textSecondary },
                  ]}
                >
                  Add Break
                </Text>
              </TouchableOpacity>

              {activePlan.status !== 'approved' ? (
                <TouchableOpacity
                  style={[
                    styles.approveBtn,
                    { backgroundColor: colors.success },
                  ]}
                  onPress={handleApprovePlan}
                >
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={16}
                    color={colors.white}
                  />
                  <Text
                    style={[styles.approveBtnText, { color: colors.white }]}
                  >
                    Approve Plan
                  </Text>
                </TouchableOpacity>
              ) : (
                <View
                  style={[
                    styles.approvedBadge,
                    { backgroundColor: colors.successLight },
                  ]}
                >
                  <Ionicons
                    name="checkmark-circle"
                    size={15}
                    color={colors.success}
                  />
                  <Text
                    style={[styles.approvedText, { color: colors.success }]}
                  >
                    Approved
                  </Text>
                </View>
              )}
            </View>
          </GlassSurface>

          {/* Chronological Timeline */}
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
            <View style={styles.timelineHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Timeline
                </Text>
                {editMode ? (
                  <Text style={[styles.reasonText, { color: colors.textMuted, marginTop: 2 }]}>
                    Press and hold the grip to drag and reorder.
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity
                onPress={() =>
                  showConfirm({
                    title: 'Delete Saved Plan',
                    message: `Remove the AI schedule for ${formatDateShort(
                      selectedDate
                    )}? Your actual tasks will not be affected.`,
                    confirmText: 'Remove Plan',
                    destructive: true,
                    onConfirm: () => {
                      setDraftOverride(null);
                      deleteAIPlan(selectedDate);
                    },
                  })
                }
              >
                <Text style={[styles.removePlanText, { color: colors.textMuted }]}>
                  Clear Plan
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.timelineList}>
              {activePlan.schedule.map((block, idx) => {
                const prevPeriod =
                  idx > 0
                    ? getTimePeriodLabel(activePlan.schedule[idx - 1].start_time)
                    : null;
                const period = getTimePeriodLabel(block.start_time);
                const showPeriodHeader = period !== prevPeriod;

                const linkedTask = block.task_id
                  ? taskMap.get(block.task_id)
                  : undefined;
                const isCompleted = linkedTask?.status === 'Completed';
                const pMeta = PRIORITY_META[block.priority];

                const isRest =
                  block.type === 'break' ||
                  block.type === 'meal' ||
                  block.type === 'free' ||
                  block.type === 'prayer';
                const accentColor =
                  block.type === 'break'
                    ? colors.success
                    : block.type === 'meal'
                    ? colors.warning
                    : block.type === 'free'
                    ? colors.textMuted
                    : block.type === 'routine'
                    ? colors.blue
                    : block.type === 'prayer'
                    ? colors.primary
                    : pMeta.color;

                return (
                  <View key={block.id}>
                    {showPeriodHeader ? (
                      <Text
                        style={[
                          styles.periodLabel,
                          {
                            color: colors.primary,
                            marginTop: idx > 0 ? 10 : 0,
                          },
                        ]}
                      >
                        {period.toUpperCase()}
                      </Text>
                    ) : null}

                    <View
                      ref={(node) => { timelineRowRefs.current[block.id] = node; }}
                      collapsable={false}
                      style={[
                        styles.timelineRow,
                        idx < activePlan.schedule.length - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: colors.borderLight,
                        },
                        isCompleted && { opacity: 0.65 },
                        draggingBlockId === block.id && { opacity: 0.45 },
                        dropTargetBlockId === block.id && draggingBlockId !== block.id && {
                          backgroundColor: colors.primaryLight,
                          borderRadius: 10,
                        },
                      ]}
                    >
                      {/* Time Column */}
                      <View style={styles.timeCol}>
                        <Text
                          style={[styles.timeStart, { color: colors.text }]}
                        >
                          {formatTimeDisplay(block.start_time)}
                        </Text>
                        <Text
                          style={[styles.timeEnd, { color: colors.textMuted }]}
                        >
                          {formatTimeDisplay(block.end_time)}
                        </Text>
                      </View>

                      {/* Accent Bar */}
                      <View
                        style={[
                          styles.accentBar,
                          { backgroundColor: accentColor },
                        ]}
                      />

                      {/* Content */}
                      <View style={styles.blockContent}>
                        <View style={styles.blockTitleRow}>
                          <TouchableOpacity
                            style={styles.blockTitleTouchable}
                            disabled={!linkedTask}
                            onPress={() => {
                              if (linkedTask) openTaskDetail(linkedTask.id);
                            }}
                            activeOpacity={0.7}
                          >
                            <Text
                            style={[
                              styles.blockTitle,
                              {
                                color: isRest
                                  ? colors.textSecondary
                                  : colors.text,
                              },
                              isCompleted && {
                                textDecorationLine: 'line-through',
                              },
                            ]}
                          >
                              {block.title}
                            </Text>
                          </TouchableOpacity>
                          {editMode && block.type !== 'prayer' ? (
                            <DraggableScheduleHandle
                              blockId={block.id}
                              color={colors.textMuted}
                              onDragStart={handleDragStart}
                              onDragMove={handleDragMove}
                              onDragEnd={handleDragEnd}
                            />
                          ) : null}
                        </View>

                        <View style={styles.blockMetaRow}>
                          <View
                            style={[
                              styles.durPill,
                              { backgroundColor: colors.surfaceMuted },
                            ]}
                          >
                            <Text
                              style={[
                                styles.durText,
                                { color: colors.textSecondary },
                              ]}
                            >
                              {block.duration_minutes}m
                              {block.is_estimated_duration ? ' (Est.)' : ''}
                            </Text>
                          </View>

                          {block.type === 'task' ? (
                            <View
                              style={[
                                styles.durPill,
                                {
                                  backgroundColor: isDark
                                    ? pMeta.darkBg
                                    : pMeta.bg,
                                },
                              ]}
                            >
                              <Text
                                style={[styles.durText, { color: pMeta.color }]}
                              >
                                {block.priority}
                              </Text>
                            </View>
                          ) : (
                            <View
                              style={[
                                styles.durPill,
                                { backgroundColor: `${accentColor}1A` },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.durText,
                                  { color: accentColor },
                                ]}
                              >
                                {block.type === 'free'
                                  ? 'Free Time'
                                  : block.type === 'meal'
                                  ? 'Meal'
                                  : block.type === 'break'
                                  ? 'Break'
                                  : block.type === 'prayer'
                                  ? 'Prayer'
                                  : 'Routine'}
                              </Text>
                            </View>
                          )}

                          {linkedTask ? (
                            <StatusBadge status={linkedTask.status} />
                          ) : null}
                        </View>

                        {block.reason ? (
                          <Text
                            style={[
                              styles.reasonText,
                              { color: colors.textMuted },
                            ]}
                          >
                            {block.reason}
                          </Text>
                        ) : null}

                        {editMode && block.type !== 'prayer' ? (
                          <View style={styles.editControls}>
                            <TouchableOpacity
                              style={[
                                styles.editChip,
                                { backgroundColor: colors.surfaceMuted },
                              ]}
                              onPress={() => {
                                setMovingBlock(block);
                                setMoveTimeInput(block.start_time);
                                setMoveErr('');
                              }}
                            >
                              <Text
                                style={[
                                  styles.editChipText,
                                  { color: colors.primary },
                                ]}
                              >
                                Move
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[
                                styles.editChip,
                                { backgroundColor: colors.surfaceMuted },
                              ]}
                              onPress={() => {
                                setDurationBlock(block);
                                setDurationInput(
                                  String(block.duration_minutes)
                                );
                              }}
                            >
                              <Text
                                style={[
                                  styles.editChipText,
                                  { color: colors.primary },
                                ]}
                              >
                                Duration
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[
                                styles.editChip,
                                { backgroundColor: colors.dangerLight },
                              ]}
                              onPress={() => handleRemoveBlock(block)}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={13}
                                color={colors.danger}
                              />
                            </TouchableOpacity>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Unscheduled Tasks */}
          {activePlan.unscheduled_tasks.length > 0 ? (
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
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Could Not Fit Today ({activePlan.unscheduled_tasks.length})
              </Text>
              <View style={styles.unscheduledList}>
                {activePlan.unscheduled_tasks.map((u, idx) => (
                  <TouchableOpacity
                    key={`${u.task_id}_${idx}`}
                    style={[
                      styles.unscheduledRow,
                      idx < activePlan.unscheduled_tasks.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.borderLight,
                      },
                    ]}
                    onPress={() => {
                      if (taskMap.has(u.task_id)) openTaskDetail(u.task_id);
                    }}
                  >
                    <Text
                      style={[styles.unscheduledTitle, { color: colors.text }]}
                    >
                      {u.title}
                    </Text>
                    <Text
                      style={[
                        styles.unscheduledReason,
                        { color: colors.textMuted },
                      ]}
                    >
                      {u.reason}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          {/* Recommendations */}
          {activePlan.recommendations.length > 0 ? (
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
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                AI Recommendations
              </Text>
              <View style={styles.recList}>
                {activePlan.recommendations.map((rec, i) => (
                  <View key={i} style={styles.recRow}>
                    <Ionicons
                      name="bulb-outline"
                      size={15}
                      color={colors.primary}
                    />
                    <Text
                      style={[styles.recText, { color: colors.textSecondary }]}
                    >
                      {rec}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}

      <DatePickerModal
        visible={datePickerOpen}
        value={selectedDate}
        title="Select Plan Date"
        onSelect={handleSelectDate}
        onClose={() => setDatePickerOpen(false)}
      />

      {/* Move Task Time Modal */}
      <Modal
        visible={!!movingBlock}
        transparent
        animationType="fade"
        onRequestClose={() => setMovingBlock(null)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              SHADOWS.md,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Move "{movingBlock?.title}"
            </Text>
            <Text style={[styles.modalSub, { color: colors.textMuted }]}>
              Enter new start time (24h HH:mm). Duration:{' '}
              {movingBlock?.duration_minutes}m
            </Text>
            {moveErr ? (
              <Text style={{ color: colors.danger, fontSize: 12.5 }}>
                {moveErr}
              </Text>
            ) : null}
            <TextInput
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={moveTimeInput}
              onChangeText={(t) => {
                setMoveTimeInput(t);
                if (moveErr) setMoveErr('');
              }}
              placeholder="14:30"
              placeholderTextColor={colors.textMuted}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalCancel, { borderColor: colors.border }]}
                onPress={() => setMovingBlock(null)}
              >
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSave, { backgroundColor: colors.primary }]}
                onPress={handleConfirmMoveTime}
              >
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>
                  Move
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Change Duration Modal */}
      <Modal
        visible={!!durationBlock}
        transparent
        animationType="fade"
        onRequestClose={() => setDurationBlock(null)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              SHADOWS.md,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Change Duration
            </Text>
            <Text style={[styles.modalSub, { color: colors.textMuted }]}>
              {durationBlock?.title}
            </Text>
            <View style={styles.quickDurRow}>
              {[15, 30, 45, 60, 90].map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[
                    styles.breakChip,
                    {
                      backgroundColor:
                        Number(durationInput) === m
                          ? colors.primaryLight
                          : colors.surfaceMuted,
                      borderColor:
                        Number(durationInput) === m
                          ? colors.primaryBorder
                          : colors.border,
                    },
                  ]}
                  onPress={() => setDurationInput(String(m))}
                >
                  <Text
                    style={{
                      color:
                        Number(durationInput) === m
                          ? colors.primary
                          : colors.textSecondary,
                      fontWeight: '600',
                      fontSize: 12.5,
                    }}
                  >
                    {m}m
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={durationInput}
              onChangeText={setDurationInput}
              keyboardType="numeric"
              placeholder="Minutes (e.g. 45)"
              placeholderTextColor={colors.textMuted}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalCancel, { borderColor: colors.border }]}
                onPress={() => setDurationBlock(null)}
              >
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSave, { backgroundColor: colors.primary }]}
                onPress={handleConfirmDurationModal}
              >
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>
                  Apply
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Break Modal */}
      <Modal
        visible={addBreakOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddBreakOpen(false)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[
              styles.modalCard,
              SHADOWS.md,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Add Break
            </Text>
            {breakErr ? (
              <Text style={{ color: colors.danger, fontSize: 12.5 }}>
                {breakErr}
              </Text>
            ) : null}
            <TextInput
              style={[
                styles.modalInput,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={breakTitleInput}
              onChangeText={setBreakTitleInput}
              placeholder="Break title (e.g. Coffee Break, Walk)"
              placeholderTextColor={colors.textMuted}
            />
            <View style={styles.prefsGrid}>
              <View style={styles.prefField}>
                <Text style={[styles.prefLabel, { color: colors.textMuted }]}>
                  Start Time (HH:mm)
                </Text>
                <TextInput
                  style={[
                    styles.prefInput,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={breakTimeInput}
                  onChangeText={setBreakTimeInput}
                  placeholder="15:00"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
              <View style={styles.prefField}>
                <Text style={[styles.prefLabel, { color: colors.textMuted }]}>
                  Duration (min)
                </Text>
                <TextInput
                  style={[
                    styles.prefInput,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={breakDurInput}
                  onChangeText={setBreakDurInput}
                  keyboardType="numeric"
                  placeholder="15"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalCancel, { borderColor: colors.border }]}
                onPress={() => setAddBreakOpen(false)}
              >
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSave, { backgroundColor: colors.primary }]}
                onPress={handleConfirmAddBreak}
              >
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>
                  Add Break
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={!!timePickerTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setTimePickerTarget(null)}
      >
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <View style={[styles.modalCard, SHADOWS.md, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Choose a time</Text>
              <TouchableOpacity onPress={() => setTimePickerTarget(null)}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.summaryText, { color: colors.textMuted }]}>Select an hour, minute and AM/PM.</Text>
            <View style={styles.timePickerColumns}>
              <View style={styles.timePickerColumn}>
                <Text style={[styles.prefLabel, { color: colors.textMuted }]}>HOUR</Text>
                <TextInput accessibilityLabel="Hour" style={[styles.timePickerNumber, { backgroundColor: colors.surfaceMuted, borderColor: colors.border, color: colors.text }]}
                  value={pickerHour} onChangeText={(value) => setPickerHour(value.replace(/[^0-9]/g, '').slice(0, 2))}
                  keyboardType="number-pad" maxLength={2} selectTextOnFocus />
              </View>
              <View style={styles.timePickerColumn}>
                <Text style={[styles.prefLabel, { color: colors.textMuted }]}>MINUTES</Text>
                <TextInput accessibilityLabel="Minutes" style={[styles.timePickerNumber, { backgroundColor: colors.surfaceMuted, borderColor: colors.border, color: colors.text }]}
                  value={pickerMinute} onChangeText={(value) => setPickerMinute(value.replace(/[^0-9]/g, '').slice(0, 2))}
                  keyboardType="number-pad" maxLength={2} selectTextOnFocus />
              </View>
              <View style={styles.timePickerColumn}>
                <Text style={[styles.prefLabel, { color: colors.textMuted }]}>PERIOD</Text>
                <View style={[styles.periodToggle, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
                  {(['AM', 'PM'] as const).map((period) => (
                    <TouchableOpacity key={period} accessibilityRole="button" accessibilityState={{ selected: pickerPeriod === period }}
                      style={[styles.periodOption, pickerPeriod === period && { backgroundColor: colors.primary }]}
                      onPress={() => setPickerPeriod(period)}>
                      <Text style={[styles.breakChipText, { color: pickerPeriod === period ? colors.onPrimary : colors.textSecondary }]}>{period}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
            <Text style={[styles.prefLabel, { color: colors.textMuted }]}>Quick select</Text>
            <View style={styles.breakPrefRow}>
              {['06:00', '07:00', '09:00', '12:00', '17:00', '21:00'].map((time) => {
                const parts = to12HourParts(time);
                const active = pickerHour === parts.hour && pickerMinute === parts.minute && pickerPeriod === parts.period;
                return (
                  <TouchableOpacity key={time} style={[styles.breakChip, {
                    backgroundColor: active ? colors.primaryLight : colors.surfaceMuted,
                    borderColor: active ? colors.primaryBorder : colors.border,
                  }]} onPress={() => {
                    setPickerHour(parts.hour);
                    setPickerMinute(parts.minute);
                    setPickerPeriod(parts.period as 'AM' | 'PM');
                  }}>
                    <Text style={[styles.breakChipText, { color: active ? colors.primary : colors.textSecondary }]}>{formatTime12Hour(time)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity style={[styles.modalCancel, { borderColor: colors.border }]} onPress={() => setTimePickerTarget(null)}>
                <Text style={[styles.secondaryBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalSave, { backgroundColor: colors.primary }]} onPress={applyRoutineTimePicker}>
                <Text style={[styles.approveBtnText, { color: colors.onPrimary }]}>Use this time</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={showRegenerateConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRegenerateConfirm(false)}
      >
        <View style={styles.regenerateModalOverlay}>
          <BlurView intensity={64} tint="dark" style={StyleSheet.absoluteFill} experimentalBlurMethod="dimezisBlurView" />
          <View style={styles.regenerateBackdropDim} />
          <View style={[styles.modalCard, styles.regenerateConfirmCard, SHADOWS.md, { backgroundColor: colors.surfaceElevated, borderColor: colors.primary }]}>
            <View style={styles.regenerateModalHeading}>
              <View style={[styles.regenerateModalIcon, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="sparkles" size={20} color={colors.primary} />
              </View>
              <Text style={[styles.modalTitle, styles.regenerateModalTitle, { color: colors.text }]}>
                {activePlan?.status === 'approved' ? 'Regenerate approved plan?' : 'Generate a schedule without tasks?'}
              </Text>
            </View>
            <Text style={[styles.modalSub, styles.regenerateModalDescription, { color: colors.textMuted }]}>
              {activePlan?.status === 'approved'
                ? 'A new draft will be generated from your current tasks and routine. Your approved timetable stays saved unless the new draft is generated successfully.'
                : 'There are no active tasks for this day. You can still generate a timetable with your routine, breaks and optional prayer timings.'}
            </Text>
            <View style={[styles.modalActions, styles.regenerateModalActions]}>
              <TouchableOpacity style={[styles.modalCancel, styles.regenerateActionButton, { borderColor: colors.border }]} onPress={() => setShowRegenerateConfirm(false)}>
                <Text style={[styles.secondaryBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalSave, styles.regenerateActionButton, styles.regenerateContinueBtn, { backgroundColor: colors.primary }]} onPress={confirmRegenerate}>
                <Text style={[styles.approveBtnText, { color: colors.onPrimary }]}>Continue</Text>
              </TouchableOpacity>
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
    paddingBottom: 160,
    gap: 12,
  },
  card: {
    borderRadius: RADIUS.lg,
    padding: 15,
    gap: 11,
  },
  dateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  dateHeaderCompact: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  statusMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
    flexWrap: 'wrap',
  },
  dateSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  planStatePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  planStateText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dateNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateNavCompact: {
    width: 'auto',
    flexShrink: 0,
    justifyContent: 'flex-end',
    gap: 5,
  },
  iconNavBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  todayBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  savedStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  savedLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  savedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  savedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  savedChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  prefsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 8,
  },
  prefsToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  prefsSummary: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  progressTrack: {
    height: 4,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 10,
    marginBottom: 14,
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  routineSummary: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
    marginTop: 10,
  },
  prefsBox: {
    paddingTop: 10,
    borderTopWidth: 1,
    gap: 10,
  },
  prefsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  routineSectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  routineSectionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routineSectionHeadingText: {
    flex: 1,
    gap: 1,
  },
  routineSectionDivider: {
    height: 1,
    marginVertical: 3,
  },
  routineTimeField: {
    width: '47%',
    flexGrow: 0,
    flexShrink: 0,
  },
  routineChoiceGroup: {
    gap: 8,
    marginTop: 4,
  },
  routineChoiceHeading: {
    gap: 1,
  },
  personalTimeChoice: {
    flex: 1,
    minWidth: 88,
    minHeight: 76,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 10,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    position: 'relative',
  },
  weekendRoutineContent: {
    gap: 10,
  },
  weekendTypeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 13,
    padding: 11,
    gap: 10,
  },
  weekendTypeCopy: {
    flex: 1,
    gap: 2,
  },
  routineChoiceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  routineChoiceChip: {
    flexGrow: 1,
    flexBasis: '21%',
    minWidth: 58,
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 13,
    paddingVertical: 8,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    position: 'relative',
  },
  routineCompactChoice: {
    minHeight: 42,
    flexBasis: '21%',
  },
  routineChoiceTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  routineChoiceSubtitle: {
    fontSize: 10.5,
    fontWeight: '500',
    textAlign: 'center',
  },
  routineChoiceCheck: {
    position: 'absolute',
    top: 4,
    right: 4,
  },
  customDurationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  customDurationControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  customDurationButton: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customDurationValue: {
    minWidth: 48,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  optionalLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 2,
  },
  prefField: {
    flexGrow: 0,
    flexShrink: 0,
    minWidth: 0,
    gap: 4,
  },
  prefFieldLabel: {
    minHeight: 30,
    lineHeight: 15,
  },
  prefLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  prefInput: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13.5,
    minWidth: 0,
  },
  breakPrefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  breakChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  breakChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  instructionsInput: {
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    minHeight: 54,
    textAlignVertical: 'top',
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '500',
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 11,
    padding: 10,
  },
  alertText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
  },
  retryBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  generateActions: {
    flexDirection: 'row',
  },
  generateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11.5,
    borderRadius: 12,
  },
  generateBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  overviewTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryText: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  overduePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  overdueText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  overviewStats: {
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
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  statLbl: {
    fontSize: 11,
    fontWeight: '500',
  },
  statDiv: {
    width: 1,
    height: 22,
  },
  prayerOptionsCard: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 10, marginTop: 12 },
  prayerToggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  prayerSwitch: { width: 42, height: 24, borderRadius: 14, padding: 3, justifyContent: 'center' },
  prayerSwitchThumb: { width: 18, height: 18, borderRadius: 9 },
  timeEntryInput: { borderWidth: 1, borderRadius: 12, minHeight: 56, paddingHorizontal: 16, fontSize: 24, fontWeight: '800', textAlign: 'center', letterSpacing: 1 },
  generateBtnInlineStop: { justifyContent: 'space-between', paddingHorizontal: 16 },
  generateBtnContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  inlineStopControl: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  routineContinueBtn: {
    width: '100%',
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 8,
  },
  timeInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeFieldButton: {
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 9,
    paddingLeft: 10,
    paddingRight: 5,
  },
  timeFieldValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    paddingVertical: 0,
  },
  timePickerColumns: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  timePickerColumn: {
    flex: 1,
    gap: 6,
  },
  timePickerNumber: {
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 12,
    fontSize: 25,
    fontWeight: '800',
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  periodToggle: {
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 12,
    padding: 4,
    justifyContent: 'center',
    gap: 3,
  },
  periodOption: {
    flex: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeTextInput: {
    flex: 1,
  },
  timePickerButton: {
    width: 42,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePickerOptions: {
    gap: 7,
    paddingVertical: 5,
  },
  timePickerPreview: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 1,
  },
  reviewBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  approveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7.5,
    borderRadius: 10,
    marginLeft: 'auto',
  },
  approveBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  approvedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    marginLeft: 'auto',
  },
  approvedText: {
    fontSize: 12,
    fontWeight: '700',
  },
  timelineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  removePlanText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  timelineList: {
    gap: 2,
  },
  periodLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
  },
  timeCol: {
    width: 64,
    gap: 1,
    alignItems: 'flex-start',
  },
  timeStart: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  timeEnd: {
    fontSize: 11,
    fontWeight: '500',
  },
  accentBar: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
    minHeight: 30,
  },
  blockTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  blockTitleTouchable: {
    flex: 1,
    minWidth: 0,
  },
  blockContent: {
    flex: 1,
    gap: 5,
  },
  blockTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    lineHeight: 19,
  },
  blockMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  durPill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: RADIUS.pill,
  },
  durText: {
    fontSize: 11,
    fontWeight: '600',
  },
  reasonText: {
    fontSize: 12,
    lineHeight: 16.5,
  },
  editControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  editChip: {
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  unscheduledList: {
    gap: 2,
  },
  unscheduledRow: {
    paddingVertical: 8,
    gap: 2,
  },
  unscheduledTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  unscheduledReason: {
    fontSize: 12,
  },
  recList: {
    gap: 7,
  },
  recRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  recText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    backgroundColor: 'rgba(8, 10, 20, 0.24)',
  },
  modalDimLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8, 10, 20, 0.28)',
  },
  regenerateConfirmCard: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 380,
    borderWidth: 1.5,
    borderRadius: 22,
    padding: 22,
    zIndex: 2,
    alignItems: 'stretch',
  },
  regenerateModalOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  regenerateBackdropDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(5, 7, 16, 0.48)',
  },
  regenerateModalHeading: { alignItems: 'center', gap: 10 },
  regenerateModalIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  regenerateModalTitle: { textAlign: 'center', fontSize: 17 },
  regenerateModalDescription: { textAlign: 'center', lineHeight: 18 },
  regenerateActionButton: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  regenerateModalActions: {
    justifyContent: 'center',
    alignItems: 'stretch',
    gap: 10,
    marginTop: 8,
  },
  regenerateContinueBtn: {
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    shadowColor: '#7662F6',
    shadowOpacity: 0.42,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 8,
  },
  generateBtnHighlighted: {
    borderWidth: 2,
    borderColor: '#A99BFF',
    shadowColor: '#7662F6',
    shadowOpacity: 0.7,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalSub: {
    fontSize: 12.5,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  quickDurRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  modalCancel: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  modalSave: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 10,
  },
});
