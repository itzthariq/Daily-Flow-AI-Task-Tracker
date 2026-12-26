import { Platform } from 'react-native';
import {
  Category,
  DailyAIPlan,
  PlannerPreferences,
  Priority,
  PRIORITY_OPTIONS,
  ScheduleBlock,
  ScheduleItemType,
  Task,
  UnscheduledTaskRef,
} from './types';
import { generateId } from './dateUtils';

const VALID_TYPES: ScheduleItemType[] = [
  'task',
  'break',
  'meal',
  'free',
  'routine',
  'prayer',
];

export function isValidHHMM(str: unknown): str is string {
  if (typeof str !== 'string' || !/^\d{2}:\d{2}$/.test(str)) return false;
  const [h, m] = str.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToHHMM(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMin)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${h < 10 ? `0${h}` : h}:${m < 10 ? `0${m}` : m}`;
}

export function formatMinutesLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  if (hrs === 0) return `${rem}m`;
  if (rem === 0) return `${hrs}h`;
  return `${hrs}h ${rem}m`;
}

export function getTimePeriodLabel(
  hhmm: string
): 'Morning' | 'Afternoon' | 'Evening' | 'Night' {
  const mins = isValidHHMM(hhmm) ? timeToMinutes(hhmm) : 9 * 60;
  if (mins < 12 * 60) return 'Morning';
  if (mins < 17 * 60) return 'Afternoon';
  if (mins < 21 * 60) return 'Evening';
  return 'Night';
}

export function checkIsOnline(): boolean {
  if (
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.onLine === 'boolean'
  ) {
    return navigator.onLine;
  }
  return true;
}

export function resolvePlannerApiEndpoint(): string | null {
  const configured = process.env.EXPO_PUBLIC_AI_API_URL;
  if (configured && configured.trim()) {
    return configured.trim();
  }
  if (Platform.OS === 'web') {
    return '/api/ai-planner';
  }
  return null;
}

export function buildPlannerRequestPayload(
  targetDate: string,
  tasks: Task[],
  categories: Category[],
  preferences: PlannerPreferences,
  instructions: string,
  prayerOptions?: { enabled: boolean; city?: string; country?: string; durationMinutes?: number }
) {
  const catMap = new Map(categories.map((c) => [c.id, c.category_name]));

  // Include active tasks (Pending / In Progress) plus any tasks due on targetDate
  const relevantTasks = tasks
    .filter((t) => t.status !== 'Completed')
    .slice(0, 60)
    .map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      category: t.category_id ? catMap.get(t.category_id) || 'Other' : 'None',
      priority: t.priority,
      status: t.status,
      due_date: t.due_date,
      due_time: t.due_time,
      estimated_minutes: t.estimated_minutes ?? null,
    }));

  let timezone = 'Local';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local';
  } catch {
    timezone = 'Local';
  }

  const dayOfWeek = new Date(targetDate + 'T12:00:00Z').getUTCDay();
  const useWeekendRoutine = preferences.weekendRoutineEnabled && (dayOfWeek === 0 || dayOfWeek === 6);
  const dayRoutine = useWeekendRoutine ? preferences.weekendRoutine : {
    wakeUpTime: preferences.wakeUpTime, bedTime: preferences.bedTime,
    workStartTime: preferences.workStartTime, workEndTime: preferences.workEndTime,
    freeTimeStartTime: preferences.freeTimeStartTime, freeTimeEndTime: preferences.freeTimeEndTime,
    freeTimeMinutes: preferences.freeTimeMinutes, breakCount: preferences.breakCount,
    breakMinutes: preferences.breakMinutes, lunchBreakMinutes: preferences.lunchBreakMinutes,
  };
  const hasWorkSchedule = useWeekendRoutine
    ? preferences.weekendRoutineType !== 'rest'
    : preferences.workDays.includes(dayOfWeek);
  return { date: targetDate, timezone, preferences,
    day_routine: {
      wake_up_time: dayRoutine.wakeUpTime, bed_time: dayRoutine.bedTime,
      work_start_time: dayRoutine.workStartTime, work_end_time: dayRoutine.workEndTime,
      free_time_start: dayRoutine.freeTimeStartTime, free_time_end: dayRoutine.freeTimeEndTime,
      free_time_minutes: dayRoutine.freeTimeMinutes, break_count: dayRoutine.breakCount,
      break_duration_minutes: dayRoutine.breakMinutes, lunch_duration_minutes: dayRoutine.lunchBreakMinutes,
      personal_time_preference: preferences.personalTimePreference,
      free_time_window_enabled: useWeekendRoutine ? false : preferences.freeTimeWindowEnabled,
      weekend_routine_type: useWeekendRoutine ? preferences.weekendRoutineType : null,
      has_work_schedule: hasWorkSchedule,
      breaks_during_work_only: true,
      keep_lunch_separate_from_short_breaks: true,
    },
    is_workday: hasWorkSchedule,
    prayer_preferences: prayerOptions && prayerOptions.enabled ? { enabled: true, city: prayerOptions.city || '', country: prayerOptions.country || '', block_duration_minutes: prayerOptions.durationMinutes || 15 } : { enabled: false },
    instructions: instructions.trim(), tasks: relevantTasks,
  };
}

export function recomputePlanTotals(schedule: ScheduleBlock[]): {
  total_productive_minutes: number;
  total_break_minutes: number;
} {
  let productive = 0;
  let breaks = 0;
  for (const item of schedule) {
    if (item.type === 'task') {
      productive += item.duration_minutes;
    } else if (item.type === 'break' || item.type === 'meal') {
      breaks += item.duration_minutes;
    }
  }
  return {
    total_productive_minutes: productive,
    total_break_minutes: breaks,
  };
}

export function computeFreeTimeMinutes(
  schedule: ScheduleBlock[],
  preferences: PlannerPreferences
): number {
  const wake = isValidHHMM(preferences.wakeUpTime)
    ? timeToMinutes(preferences.wakeUpTime)
    : 7 * 60;
  const bed = isValidHHMM(preferences.bedTime)
    ? timeToMinutes(preferences.bedTime)
    : 23 * 60;
  const totalAwake = Math.max(60, bed > wake ? bed - wake : 16 * 60);

  let occupied = 0;
  let explicitFree = 0;
  for (const item of schedule) {
    if (item.type === 'free') {
      explicitFree += item.duration_minutes;
    } else {
      occupied += item.duration_minutes;
    }
  }
  const implicitFree = Math.max(0, totalAwake - occupied - explicitFree);
  return explicitFree + implicitFree;
}

export function validateAndNormalizeAIPlan(
  raw: unknown,
  expectedDate: string,
  allTasks: Task[],
  instructions: string,
  constraints?: { wakeUpTime?: string; bedTime?: string; freeTimeStartTime?: string; freeTimeEndTime?: string; breakCount?: number; breakDuration?: number; lunchDuration?: number; prayerTimes?: Array<{ name: string; time: string; duration_minutes: number }> }
): { valid: boolean; error?: string; plan?: DailyAIPlan } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'AI response is empty or malformed.' };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.summary !== 'string' || !obj.summary.trim()) {
    return { valid: false, error: 'AI response did not include a summary.' };
  }
  if (!Array.isArray(obj.schedule)) {
    return { valid: false, error: 'AI response did not include a schedule.' };
  }

  const taskMap = new Map(allTasks.map((t) => [t.id, t]));
  const normalizedSchedule: ScheduleBlock[] = [];

  for (const rawItem of obj.schedule) {
    if (!rawItem || typeof rawItem !== 'object') {
      return { valid: false, error: 'Schedule contains an invalid entry.' };
    }
    const item = rawItem as Record<string, unknown>;
    if (!isValidHHMM(item.start_time) || !isValidHHMM(item.end_time)) {
      return {
        valid: false,
        error: `Invalid time slot in AI schedule (${String(item.start_time)}–${String(item.end_time)}).`,
      };
    }
    const startMin = timeToMinutes(item.start_time);
    const endMin = timeToMinutes(item.end_time);
    if (endMin <= startMin) {
      return {
        valid: false,
        error: `Schedule block "${String(item.title)}" ends before it starts.`,
      };
    }

    const type: ScheduleItemType = VALID_TYPES.includes(
      item.type as ScheduleItemType
    )
      ? (item.type as ScheduleItemType)
      : 'routine';

    const taskId =
      typeof item.task_id === 'string' && item.task_id.trim()
        ? item.task_id.trim()
        : null;

    let linkedTask: Task | undefined;
    if (type === 'task') {
      if (!taskId || !taskMap.has(taskId)) {
        return {
          valid: false,
          error: `AI scheduled an unrecognized task reference (${String(taskId)}).`,
        };
      }
      linkedTask = taskMap.get(taskId);
      if (linkedTask?.status === 'Completed') return { valid: false, error: 'Completed tasks cannot be added to a daily schedule.' };
    }

    const priority: Priority = PRIORITY_OPTIONS.includes(
      item.priority as Priority
    )
      ? (item.priority as Priority)
      : linkedTask?.priority || 'Medium';

    const actualDuration = endMin - startMin;

    normalizedSchedule.push({
      id: generateId('blk'),
      task_id: type === 'task' ? taskId : null,
      title:
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : linkedTask?.title || 'Scheduled Block',
      start_time: item.start_time,
      end_time: item.end_time,
      duration_minutes: actualDuration,
      priority,
      type,
      reason: typeof item.reason === 'string' ? item.reason.trim() : '',
      is_estimated_duration: Boolean(
        type === 'task' && !linkedTask?.estimated_minutes
      ),
    });
  }

  normalizedSchedule.sort(
    (a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time)
  );

  // Enforce awake hours and protected free time independently of AI output.
  const wake = constraints?.wakeUpTime && isValidHHMM(constraints.wakeUpTime) ? timeToMinutes(constraints.wakeUpTime) : null;
  const bed = constraints?.bedTime && isValidHHMM(constraints.bedTime) ? timeToMinutes(constraints.bedTime) : null;
  const freeStart = constraints?.freeTimeStartTime && isValidHHMM(constraints.freeTimeStartTime) ? timeToMinutes(constraints.freeTimeStartTime) : null;
  const freeEnd = constraints?.freeTimeEndTime && isValidHHMM(constraints.freeTimeEndTime) ? timeToMinutes(constraints.freeTimeEndTime) : null;
  for (const block of normalizedSchedule) {
    const start = timeToMinutes(block.start_time); const end = timeToMinutes(block.end_time);
    if (block.type !== 'prayer' && wake !== null && bed !== null && (start < wake || end > bed)) return { valid: false, error: 'Schedule block "' + block.title + '" falls outside your wake-up and bedtime window.' };
    if (block.type === 'task' && freeStart !== null && freeEnd !== null && start < freeEnd && end > freeStart) return { valid: false, error: 'Task "' + block.title + '" overlaps your protected free-time window.' };
    if (block.type === 'prayer' && !constraints?.prayerTimes?.length) return { valid: false, error: 'AI added a prayer block without verified prayer timings being enabled.' };
  }
  let shortBreakCount = 0;
  let lunchCount = 0;
  const seenPrayerNames = new Set<string>();
  const seenTaskIds = new Set<string>();
  for (const block of normalizedSchedule) {
    if (block.type === 'task' && block.task_id) {
      if (seenTaskIds.has(block.task_id)) return { valid: false, error: 'A task appears more than once in the schedule.' };
      seenTaskIds.add(block.task_id);
    }
    if (block.type === 'break') {
      shortBreakCount += 1;
      if (shortBreakCount > (constraints?.breakCount ?? 10) || block.duration_minutes !== constraints?.breakDuration) return { valid: false, error: 'Short breaks do not match your saved preferences.' };
    }
    if (block.type === 'meal') {
      lunchCount += 1;
      if (lunchCount > 1 || !constraints?.lunchDuration || block.duration_minutes !== constraints.lunchDuration) return { valid: false, error: 'Lunch block does not match your saved preferences.' };
    }
    if (block.type === 'prayer') {
      const verified = constraints?.prayerTimes?.find((p) => p.name === block.title);
      if (!verified || seenPrayerNames.has(verified.name) || block.start_time !== verified.time || block.duration_minutes !== verified.duration_minutes) return { valid: false, error: 'Prayer block does not match verified prayer timings.' };
      seenPrayerNames.add(verified.name);
    }
  }
  if ((constraints?.prayerTimes?.length || 0) > 0 && (normalizedSchedule.filter((b) => b.type === 'prayer').length !== 5 || seenPrayerNames.size !== 5)) return { valid: false, error: 'The schedule must include all five verified prayer blocks.' };
  // Reject overlapping schedule slots
  for (let i = 1; i < normalizedSchedule.length; i++) {
    const prev = normalizedSchedule[i - 1];
    const curr = normalizedSchedule[i];
    if (timeToMinutes(curr.start_time) < timeToMinutes(prev.end_time)) {
      return {
        valid: false,
        error: `Schedule conflict detected between "${prev.title}" and "${curr.title}".`,
      };
    }
  }

  const unscheduled: UnscheduledTaskRef[] = [];
  if (Array.isArray(obj.unscheduled_tasks)) {
    for (const u of obj.unscheduled_tasks) {
      if (!u || typeof u !== 'object') continue;
      const uObj = u as Record<string, unknown>;
      const tid = typeof uObj.task_id === 'string' ? uObj.task_id : '';
      if (!tid || !taskMap.has(tid)) continue;
      unscheduled.push({
        task_id: tid,
        title:
          typeof uObj.title === 'string' && uObj.title.trim()
            ? uObj.title.trim()
            : taskMap.get(tid)!.title,
        reason:
          typeof uObj.reason === 'string' && uObj.reason.trim()
            ? uObj.reason.trim()
            : 'Insufficient time in today’s schedule.',
      });
    }
  }

  const recommendations = Array.isArray(obj.recommendations)
    ? obj.recommendations
        .filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
        .map((r) => r.trim())
    : [];

  const totals = recomputePlanTotals(normalizedSchedule);
  const now = new Date().toISOString();

  return {
    valid: true,
    plan: {
      id: generateId('plan'),
      date:
        typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date)
          ? obj.date
          : expectedDate,
      summary: obj.summary.trim(),
      total_productive_minutes: totals.total_productive_minutes,
      total_break_minutes: totals.total_break_minutes,
      schedule: normalizedSchedule,
      unscheduled_tasks: unscheduled,
      recommendations,
      instructions,
      status: 'draft',
      created_at: now,
      approved_at: null,
      updated_at: now,
    },
  };
}

export async function generateAIDailyPlan(params: {
  date: string;
  tasks: Task[];
  categories: Category[];
  preferences: PlannerPreferences;
  instructions: string;
  prayerOptions?: { enabled: boolean; city?: string; country?: string; durationMinutes?: number };
  signal?: AbortSignal;
}): Promise<{ ok: true; plan: DailyAIPlan } | { ok: false; error: string; offline?: boolean }> {
  if (!checkIsOnline()) {
    return {
      ok: false,
      offline: true,
      error:
        'No internet connection. Generating a new AI plan requires internet access, while your saved plans remain available offline.',
    };
  }

  const endpoint = resolvePlannerApiEndpoint();
  if (!endpoint) {
    return {
      ok: false,
      error:
        'AI Planner backend URL is not configured for native builds (set EXPO_PUBLIC_AI_API_URL to your deployed DailyFlow server endpoint).',
    };
  }

  const payload = buildPlannerRequestPayload(
    params.date,
    params.tasks,
    params.categories,
    params.preferences,
    params.instructions,
    params.prayerOptions
  );

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: params.signal,
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        error:
          typeof data?.error === 'string'
            ? data.error
            : `AI Planner request failed (${resp.status}).`,
      };
    }

    const validated = validateAndNormalizeAIPlan(
      data?.plan,
      params.date,
      params.tasks,
      params.instructions,
      { wakeUpTime: payload.day_routine.wake_up_time, bedTime: payload.day_routine.bed_time, freeTimeStartTime: payload.day_routine.free_time_start, freeTimeEndTime: payload.day_routine.free_time_end, breakCount: payload.day_routine.break_count, breakDuration: payload.day_routine.break_duration_minutes, lunchDuration: payload.day_routine.lunch_duration_minutes, prayerTimes: Array.isArray(data?.prayer_times) ? data.prayer_times.map((p: { name: string; time: string }) => ({ ...p, duration_minutes: params.prayerOptions?.durationMinutes || 15 })) : [] }
    );

    if (!validated.valid || !validated.plan) {
      return {
        ok: false,
        error:
          validated.error || 'AI returned an invalid schedule. Please retry.',
      };
    }

    return { ok: true, plan: validated.plan };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'Request cancelled.' };
    }
    return {
      ok: false,
      offline: !checkIsOnline(),
      error:
        'Could not reach the AI Planner service. Check your internet connection and try again.',
    };
  }
}

// Conflict-safe local schedule editing helpers (never modify original Task records)
export function reorderScheduleBlock(
  schedule: ScheduleBlock[],
  blockId: string,
  targetBlockId: string
): { ok: boolean; error?: string; schedule?: ScheduleBlock[] } {
  const sorted = [...schedule].sort(
    (a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time)
  );
  const fromIndex = sorted.findIndex((block) => block.id === blockId);
  const toIndex = sorted.findIndex((block) => block.id === targetBlockId);

  if (fromIndex < 0 || toIndex < 0) {
    return { ok: false, error: 'Schedule item not found.' };
  }
  if (fromIndex === toIndex) return { ok: true, schedule: sorted };
  if (sorted[fromIndex].type === 'prayer') {
    return { ok: false, error: 'Verified prayer blocks cannot be moved.' };
  }

  const firstIndex = Math.min(fromIndex, toIndex);
  const lastIndex = Math.max(fromIndex, toIndex);
  if (sorted.slice(firstIndex, lastIndex + 1).some((block) => block.type === 'prayer')) {
    return { ok: false, error: 'Tasks cannot be dragged across a fixed prayer block.' };
  }

  const next = [...sorted];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);

  // Keep the timeline's original start-time slots fixed. A block can only occupy
  // a slot if its duration fits before the next slot, preventing overlaps.
  const slotStarts = sorted.map((block) => timeToMinutes(block.start_time));
  const placed = next.map((block, index) => {
    const start = slotStarts[index];
    const end = start + block.duration_minutes;
    return { ...block, start_time: minutesToHHMM(start), end_time: minutesToHHMM(end) };
  });

  for (let index = 0; index < placed.length; index += 1) {
    const block = placed[index];
    const start = timeToMinutes(block.start_time);
    const end = timeToMinutes(block.end_time);
    const expectedEnd = start + block.duration_minutes;
    const nextStart = index < placed.length - 1
      ? timeToMinutes(placed[index + 1].start_time)
      : 23 * 60 + 59;

    if (end <= start || expectedEnd > 23 * 60 + 59 || end !== expectedEnd || end > nextStart) {
      return {
        ok: false,
        error: `"${block.title}" does not fit in that time slot without a conflict.`,
      };
    }
  }

  return { ok: true, schedule: placed };
}

export function swapAdjacentScheduleBlocks(
  schedule: ScheduleBlock[],
  blockId: string,
  direction: 'up' | 'down'
): ScheduleBlock[] {
  const sorted = [...schedule].sort(
    (a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time)
  );
  const idx = sorted.findIndex((b) => b.id === blockId);
  if (idx < 0) return sorted;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= sorted.length) return sorted;

  const firstIdx = Math.min(idx, swapIdx);
  const secondIdx = Math.max(idx, swapIdx);
  const first = sorted[firstIdx];
  const second = sorted[secondIdx];
  if (first.type === 'prayer' || second.type === 'prayer') return sorted;

  const slotStart = timeToMinutes(first.start_time);
  const gap = Math.max(
    0,
    timeToMinutes(second.start_time) - timeToMinutes(first.end_time)
  );

  const newFirst: ScheduleBlock = {
    ...second,
    start_time: minutesToHHMM(slotStart),
    end_time: minutesToHHMM(slotStart + second.duration_minutes),
  };
  const newSecondStart = slotStart + second.duration_minutes + gap;
  const newSecond: ScheduleBlock = {
    ...first,
    start_time: minutesToHHMM(newSecondStart),
    end_time: minutesToHHMM(newSecondStart + first.duration_minutes),
  };

  sorted[firstIdx] = newFirst;
  sorted[secondIdx] = newSecond;
  return sorted;
}

export function moveBlockToTime(
  schedule: ScheduleBlock[],
  blockId: string,
  newStartTime: string
): { ok: boolean; error?: string; schedule?: ScheduleBlock[] } {
  if (!isValidHHMM(newStartTime)) {
    return { ok: false, error: 'Use 24-hour HH:mm format (e.g. 14:30).' };
  }
  const target = schedule.find((b) => b.id === blockId);
  if (!target) return { ok: false, error: 'Schedule item not found.' };
  if (target.type === 'prayer') return { ok: false, error: 'Verified prayer blocks cannot be moved.' };

  const startMin = timeToMinutes(newStartTime);
  const endMin = startMin + target.duration_minutes;
  if (endMin > 23 * 60 + 59) {
    return { ok: false, error: 'Moved block exceeds end of day (23:59).' };
  }

  for (const other of schedule) {
    if (other.id === blockId) continue;
    const oStart = timeToMinutes(other.start_time);
    const oEnd = timeToMinutes(other.end_time);
    if (startMin < oEnd && endMin > oStart) {
      return {
        ok: false,
        error: `Conflicts with "${other.title}" (${other.start_time}–${other.end_time}).`,
      };
    }
  }

  const next = schedule
    .map((b) =>
      b.id === blockId
        ? {
            ...b,
            start_time: newStartTime,
            end_time: minutesToHHMM(endMin),
          }
        : b
    )
    .sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));

  return { ok: true, schedule: next };
}

export function changeScheduleBlockDuration(
  schedule: ScheduleBlock[],
  blockId: string,
  newDurationMinutes: number
): ScheduleBlock[] {
  const dur = Math.max(5, Math.min(480, Math.round(newDurationMinutes)));
  const sorted = [...schedule].sort(
    (a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time)
  );
  const idx = sorted.findIndex((b) => b.id === blockId);
  if (idx < 0) return sorted;

  const target = sorted[idx];
  const oldEnd = timeToMinutes(target.end_time);
  const newEnd = Math.min(23 * 60 + 59, timeToMinutes(target.start_time) + dur);
  const delta = newEnd - oldEnd;

  sorted[idx] = {
    ...target,
    duration_minutes: newEnd - timeToMinutes(target.start_time),
    end_time: minutesToHHMM(newEnd),
    is_estimated_duration: false,
  };

  // Shift any overlapping subsequent blocks forward cleanly so there are zero conflicts
  if (delta > 0) {
    let cursor = newEnd;
    for (let i = idx + 1; i < sorted.length; i++) {
      const curr = sorted[i];
      const cStart = timeToMinutes(curr.start_time);
      if (cStart < cursor) {
        const shiftedEnd = Math.min(23 * 60 + 59, cursor + curr.duration_minutes);
        sorted[i] = {
          ...curr,
          start_time: minutesToHHMM(cursor),
          end_time: minutesToHHMM(shiftedEnd),
          duration_minutes: Math.max(5, shiftedEnd - cursor),
        };
        cursor = shiftedEnd;
      } else {
        break;
      }
    }
  }

  return sorted;
}

export function insertBreakIntoSchedule(
  schedule: ScheduleBlock[],
  startTime: string,
  durationMinutes: number,
  title = 'Short Break'
): { ok: boolean; error?: string; schedule?: ScheduleBlock[] } {
  if (!isValidHHMM(startTime)) {
    return { ok: false, error: 'Use 24-hour HH:mm format (e.g. 15:00).' };
  }
  const dur = Math.max(5, Math.min(180, Math.round(durationMinutes)));
  const startMin = timeToMinutes(startTime);
  const endMin = Math.min(23 * 60 + 59, startMin + dur);

  // Reflow overlapping blocks forward to make room for the break
  const sorted = [...schedule].sort(
    (a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time)
  );
  const newBreak: ScheduleBlock = {
    id: generateId('brk'),
    task_id: null,
    title: title.trim() || 'Short Break',
    start_time: startTime,
    end_time: minutesToHHMM(endMin),
    duration_minutes: endMin - startMin,
    priority: 'Low',
    type: 'break',
    reason: 'Added rest break',
  };

  const result: ScheduleBlock[] = [];
  let inserted = false;
  let cursor = endMin;

  for (const item of sorted) {
    const iStart = timeToMinutes(item.start_time);
    const iEnd = timeToMinutes(item.end_time);

    if (!inserted && iEnd <= startMin) {
      result.push(item);
      continue;
    }

    if (!inserted) {
      result.push(newBreak);
      inserted = true;
    }

    if (iStart < cursor) {
      const shiftedEnd = Math.min(23 * 60 + 59, cursor + item.duration_minutes);
      result.push({
        ...item,
        start_time: minutesToHHMM(cursor),
        end_time: minutesToHHMM(shiftedEnd),
        duration_minutes: Math.max(5, shiftedEnd - cursor),
      });
      cursor = shiftedEnd;
    } else {
      result.push(item);
      cursor = iEnd;
    }
  }

  if (!inserted) {
    result.push(newBreak);
  }

  return { ok: true, schedule: result };
}
