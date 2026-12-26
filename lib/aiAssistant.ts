import { Platform } from 'react-native';
import {
  AssistantActionType,
  AssistantMessage,
  Category,
  DailyAIPlan,
  NavRoute,
  Priority,
  PRIORITY_OPTIONS,
  ProposedTaskAction,
  STATUS_OPTIONS,
  Task,
  TaskStatus,
} from './types';
import { generateId, getTodayISO, getWeekDates, isTaskOverdue } from './dateUtils';
import { checkIsOnline } from './aiPlanner';

function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isValidTime(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export const ASSISTANT_SUGGESTED_PROMPTS = [
  'Create a task',
  'What should I focus on today?',
  'Analyse my pending tasks.',
  'Help me organise my workload.',
  'Which tasks are overdue?',
  'Suggest a better schedule.',
  'Summarise my productivity this week.',
];

export interface AssistantContextPayload {
  screen: NavRoute;
  today: string;
  selected_date: string;
  summary_metrics: {
    total_tasks: number;
    today_total: number;
    today_completed: number;
    pending_count: number;
    overdue_count: number;
    completed_this_week: number;
  };
  ai_plan: {
    date: string;
    status: string;
    summary: string;
    planned_count: number;
    unscheduled: Array<{ title: string; reason: string }>;
    schedule_preview: Array<{
      start_time: string;
      end_time: string;
      title: string;
      type: string;
    }>;
  } | null;
  categories: Array<{ id: string; name: string; description: string }>;
  tasks: Array<{
    id: string;
    title: string;
    category: string;
    category_id: string | null;
    priority: Priority;
    status: TaskStatus;
    due_date: string;
    due_time: string;
    estimated_minutes: number | null;
  }>;
}

export function resolveAssistantApiEndpoint(): string | null {
  const explicit = process.env.EXPO_PUBLIC_AI_ASSISTANT_URL;
  if (explicit && explicit.trim()) {
    return explicit.trim();
  }
  const plannerUrl = process.env.EXPO_PUBLIC_AI_API_URL;
  if (plannerUrl && plannerUrl.trim()) {
    return plannerUrl.trim().replace(/\/ai-planner\/?$/, '/ai-assistant');
  }
  if (Platform.OS === 'web') {
    return '/api/ai-assistant';
  }
  return null;
}

export function buildAssistantContext(params: {
  screen: NavRoute;
  tasks: Task[];
  categories: Category[];
  calendarSelectedDate: string;
  plannerSelectedDate: string;
  currentPlan?: DailyAIPlan;
}): AssistantContextPayload {
  const {
    screen,
    tasks,
    categories,
    calendarSelectedDate,
    plannerSelectedDate,
    currentPlan,
  } = params;
  const today = getTodayISO();
  const catMap = new Map(categories.map((c) => [c.id, c.category_name]));

  const todayTasks = tasks.filter((t) => t.due_date === today);
  const weekSet = new Set(getWeekDates(today));
  const completedThisWeek = tasks.filter(
    (t) => t.status === 'Completed' && weekSet.has(t.due_date)
  ).length;
  const overdueCount = tasks.filter((t) => isTaskOverdue(t, today)).length;
  const pendingCount = tasks.filter((t) => t.status !== 'Completed').length;

  let selectedDate = today;
  let relevantTasks: Task[] = [];

  if (screen === 'Home') {
    selectedDate = today;
    relevantTasks = tasks.filter(
      (t) =>
        t.due_date === today ||
        isTaskOverdue(t, today) ||
        t.status !== 'Completed'
    );
  } else if (screen === 'Calendar') {
    selectedDate = calendarSelectedDate || today;
    relevantTasks = tasks.filter(
      (t) =>
        t.due_date === selectedDate ||
        (t.due_date >= today && t.status !== 'Completed') ||
        isTaskOverdue(t, today)
    );
  } else if (screen === 'AIPlanner') {
    selectedDate = plannerSelectedDate || today;
    relevantTasks = tasks.filter(
      (t) => t.due_date === selectedDate || t.status !== 'Completed'
    );
  } else {
    const active = tasks.filter((t) => t.status !== 'Completed');
    const done = tasks.filter((t) => t.status === 'Completed').slice(0, 10);
    relevantTasks = [...active, ...done];
  }

  const minimalTasks = relevantTasks.slice(0, 50).map((t) => ({
    id: t.id,
    title: t.title,
    category: t.category_id ? catMap.get(t.category_id) || 'Other' : 'None',
    category_id: t.category_id,
    priority: t.priority,
    status: t.status,
    due_date: t.due_date,
    due_time: t.due_time,
    estimated_minutes: t.estimated_minutes ?? null,
  }));

  const aiPlanContext =
    screen === 'AIPlanner' && currentPlan
      ? {
          date: currentPlan.date,
          status: currentPlan.status,
          summary: currentPlan.summary,
          planned_count: currentPlan.schedule.filter((b) => b.type === 'task')
            .length,
          unscheduled: currentPlan.unscheduled_tasks.map((u) => ({
            title: u.title,
            reason: u.reason,
          })),
          schedule_preview: currentPlan.schedule.slice(0, 15).map((b) => ({
            start_time: b.start_time,
            end_time: b.end_time,
            title: b.title,
            type: b.type,
          })),
        }
      : null;

  return {
    screen,
    today,
    selected_date: selectedDate,
    summary_metrics: {
      total_tasks: tasks.length,
      today_total: todayTasks.length,
      today_completed: todayTasks.filter((t) => t.status === 'Completed').length,
      pending_count: pendingCount,
      overdue_count: overdueCount,
      completed_this_week: completedThisWeek,
    },
    ai_plan: aiPlanContext,
    categories: categories.map((category) => ({ id: category.id, name: category.category_name, description: category.description })),
    tasks: minimalTasks,
  };
}

function getTrueCurrentValue(
  actionType: AssistantActionType,
  task: Task | undefined,
  fallback: string
): string {
  if (!task) return actionType === 'create_task' ? 'New Task' : fallback;
  switch (actionType) {
    case 'update_priority':
      return task.priority;
    case 'reschedule_due_date':
      return task.due_date || 'No due date';
    case 'update_status':
      return task.status;
    case 'update_duration':
      return task.estimated_minutes ? `${task.estimated_minutes}m` : 'Not set';
    case 'add_subtasks':
      return `${task.subtasks?.length || 0} subtask(s)`;
    case 'delete_task':
      return task.status;
    default:
      return fallback;
  }
}

export function normalizeAssistantResponse(
  raw: unknown,
  allTasks: Task[],
  allCategories: Array<{ id: string }>
):
  | { ok: true; reply: string; actions: ProposedTaskAction[] }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'AI Assistant returned an invalid response.' };
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.reply !== 'string' || !obj.reply.trim()) {
    return { ok: false, error: 'AI Assistant returned an empty message.' };
  }

  const taskMap = new Map(allTasks.map((t) => [t.id, t]));
  const categoryIds = new Set(allCategories.map((category) => category.id));
  const rawActions = Array.isArray(obj.proposed_actions)
    ? obj.proposed_actions
    : [];
  const cleanActions: ProposedTaskAction[] = [];

  for (const item of rawActions) {
    if (!item || typeof item !== 'object') continue;
    const a = item as Record<string, unknown>;
    const actionType = a.action_type as AssistantActionType;
    const taskId =
      typeof a.task_id === 'string' && a.task_id.trim()
        ? a.task_id.trim()
        : null;
    const linkedTask = taskId ? taskMap.get(taskId) : undefined;

    if (actionType !== 'create_task' && !linkedTask) {
      continue;
    }

    const payload: ProposedTaskAction['payload'] = {};
    if (actionType === 'update_task_title') {
      const newTitle = typeof a.new_title === 'string' ? a.new_title.trim() : '';
      if (!newTitle || newTitle.length > 160) continue;
      payload.new_title = newTitle;
      if (a.due_date != null) {
        if (typeof a.due_date !== 'string' || !isValidISODate(a.due_date)) continue;
        payload.due_date = a.due_date;
      }
      if (a.due_time != null) {
        if (typeof a.due_time !== 'string' || !isValidTime(a.due_time)) continue;
        payload.due_time = a.due_time;
      }
      if (PRIORITY_OPTIONS.includes(a.priority as Priority)) payload.priority = a.priority as Priority;
    } else if (actionType === 'update_priority') {
      if (!PRIORITY_OPTIONS.includes(a.priority as Priority)) continue;
      payload.priority = a.priority as Priority;
    } else if (actionType === 'reschedule_due_date') {
      if (
        typeof a.due_date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(a.due_date)
      ) {
        continue;
      }
      payload.due_date = a.due_date;
      if (typeof a.due_time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(a.due_time)) {
        payload.due_time = a.due_time;
      }
    } else if (actionType === 'update_status') {
      if (!STATUS_OPTIONS.includes(a.status as TaskStatus)) continue;
      payload.status = a.status as TaskStatus;
    } else if (actionType === 'update_duration') {
      if (
        typeof a.estimated_minutes !== 'number' ||
        a.estimated_minutes <= 0 ||
        a.estimated_minutes > 480
      ) {
        continue;
      }
      payload.estimated_minutes = Math.round(a.estimated_minutes);
    } else if (actionType === 'add_subtasks') {
      if (!Array.isArray(a.subtasks)) continue;
      const list = a.subtasks
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .map((s) => s.trim());
      if (list.length === 0) continue;
      payload.subtasks = list;
    } else if (actionType === 'create_task') {
      const tTitle =
        typeof a.task_title === 'string' ? a.task_title.trim() : '';
      if (!tTitle) continue;
      payload.title = tTitle;
      if (a.category_id != null) {
        if (typeof a.category_id !== 'string' || !categoryIds.has(a.category_id)) continue;
        payload.category_id = a.category_id;
      }
      payload.priority = PRIORITY_OPTIONS.includes(a.priority as Priority) ? (a.priority as Priority) : 'Medium';
      if (typeof a.description === 'string' && a.description.trim()) {
        payload.description = a.description.trim();
      }
      if (PRIORITY_OPTIONS.includes(a.priority as Priority)) {
        payload.priority = a.priority as Priority;
      }
      if (a.due_date != null) {
        if (typeof a.due_date !== 'string' || !isValidISODate(a.due_date)) continue;
        payload.due_date = a.due_date;
      }
      if (a.due_time != null) {
        if (typeof a.due_time !== 'string' || !isValidTime(a.due_time)) continue;
        payload.due_time = a.due_time;
      }
      if (
        typeof a.estimated_minutes === 'number' &&
        a.estimated_minutes > 0
      ) {
        payload.estimated_minutes = Math.round(a.estimated_minutes);
      }
    }

    cleanActions.push({
      id: generateId('actp'),
      action_type: actionType,
      task_id: actionType === 'create_task' ? null : taskId,
      task_title:
        linkedTask?.title ||
        (typeof a.task_title === 'string' ? a.task_title.trim() : 'Task'),
      summary:
        typeof a.summary === 'string' && a.summary.trim()
          ? a.summary.trim()
          : 'Suggested task update',
      field_label:
        typeof a.field_label === 'string' && a.field_label.trim()
          ? a.field_label.trim()
          : 'Task Update',
      current_value: getTrueCurrentValue(
        actionType,
        linkedTask,
        typeof a.current_value === 'string' ? a.current_value : '—'
      ),
      proposed_value:
        typeof a.proposed_value === 'string' && a.proposed_value.trim()
          ? a.proposed_value.trim()
          : String(
              payload.priority ||
                (payload.due_date ? `${payload.due_date}${payload.due_time ? ` at ${payload.due_time}` : ''}` : '') ||
                payload.status ||
                (payload.estimated_minutes ? `${payload.estimated_minutes}m` : '') ||
                (payload.subtasks ? `${payload.subtasks.length} subtask(s)` : '') ||
                payload.title ||
                'Apply'
            ),
      payload,
      decision: 'pending',
    });
  }

  return { ok: true, reply: obj.reply.trim(), actions: cleanActions };
}

export async function sendAssistantMessage(params: {
  message: string;
  history: AssistantMessage[];
  context: AssistantContextPayload;
  allTasks: Task[];
  signal?: AbortSignal;
}): Promise<
  | { ok: true; reply: string; actions: ProposedTaskAction[] }
  | { ok: false; error: string; offline?: boolean }
> {
  if (!checkIsOnline()) {
    return {
      ok: false,
      offline: true,
      error:
        'You are offline. The AI Assistant needs an internet connection, while your tasks and saved plans remain available.',
    };
  }

  const endpoint = resolveAssistantApiEndpoint();
  if (!endpoint) {
    return {
      ok: false,
      error:
        'AI Assistant endpoint is not configured for native builds (set EXPO_PUBLIC_AI_ASSISTANT_URL or EXPO_PUBLIC_AI_API_URL).',
    };
  }

  const historyPayload = params.history
    .filter((m) => !m.isError)
    .slice(-12)
    .map((m) => ({ role: m.role, text: m.text }));

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: params.message,
        history: historyPayload,
        context: params.context,
      }),
      signal: params.signal,
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        error:
          typeof data?.error === 'string'
            ? data.error
            : `AI Assistant failed (${resp.status}).`,
      };
    }

    const normalized = normalizeAssistantResponse(data, params.allTasks, params.context.categories);
    if (!normalized.ok) {
      return { ok: false, error: normalized.error };
    }
    return normalized;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'Request cancelled.' };
    }
    return {
      ok: false,
      offline: !checkIsOnline(),
      error:
        'Could not reach the AI Assistant service. Please check your connection and retry.',
    };
  }
}
