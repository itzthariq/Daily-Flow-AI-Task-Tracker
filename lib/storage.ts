import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityType,
  Category,
  DailyAIPlan,
  DEFAULT_CATEGORIES,
  DEFAULT_PLANNER_PREFERENCES,
  DEFAULT_SETTINGS,
  NavRoute,
  PlannerPreferences,
  Priority,
  PRIORITY_OPTIONS,
  Subtask,
  Task,
  TaskActivity,
  TaskStatus,
  ThemeMode,
  UserSettings,
} from './types';
import { generateId } from './dateUtils';

export const SCHEMA_VERSION = 2;

const KEYS = {
  TASKS: '@dailyflow_tasks_v1',
  CATEGORIES: '@dailyflow_categories_v1',
  ACTIVITY: '@dailyflow_activity_v1',
  SETTINGS: '@dailyflow_settings_v1',
  INITIALIZED: '@dailyflow_initialized_v1',
  SCHEMA_VERSION: '@dailyflow_schema_version',
  AI_PLANS: '@dailyflow_ai_plans_v1',
  PLANNER_PREFS: '@dailyflow_planner_prefs_v1',
};

const LEGACY_MARKETING_CAT_IDS = new Set([
  'cat_website_perf',
  'cat_content_opt',
  'cat_creative_visual',
  'cat_team_mgmt',
]);

export interface AppDatabase {
  tasks: Task[];
  categories: Category[];
  activities: TaskActivity[];
  settings: UserSettings;
}

export interface BackupPayload {
  app: 'DailyFlow';
  version: string;
  schemaVersion: number;
  exportedAt: string;
  data: {
    tasks: Task[];
    categories: Category[];
    activities: TaskActivity[];
    settings: UserSettings;
  };
}

async function readJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJSON<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

function normalizeStatus(raw: unknown): TaskStatus {
  if (raw === 'Completed') return 'Completed';
  if (raw === 'In Progress') return 'In Progress';
  // Legacy 'Not Started', 'On Hold', or unknown -> 'Pending'
  return 'Pending';
}

function normalizePriority(raw: unknown): Priority {
  if (typeof raw === 'string' && PRIORITY_OPTIONS.includes(raw as Priority)) {
    return raw as Priority;
  }
  return 'Medium';
}

function normalizeSubtasks(raw: unknown): Subtask[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: Subtask[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    if (!title) continue;
    const id =
      typeof obj.id === 'string' && obj.id ? obj.id : generateId('sub');
    if (seen.has(id)) continue;
    seen.add(id);
    result.push({
      id,
      title,
      completed: Boolean(obj.completed),
    });
  }
  return result;
}

function normalizeRoute(raw: unknown): NavRoute {
  switch (raw) {
    case 'Home':
    case 'Dashboard':
    case 'DailyPlanner':
      return 'Home';
    case 'Tasks':
    case 'MyTasks':
      return 'Tasks';
    case 'Calendar':
      return 'Calendar';
    case 'AIPlanner':
      return 'AIPlanner';
    case 'Progress':
    case 'Reports':
      return 'Progress';
    case 'Settings':
    case 'Categories':
      return 'Settings';
    default:
      return 'Home';
  }
}

function normalizeThemeMode(raw: unknown): ThemeMode {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

export function sanitizeCategories(raw: unknown): Category[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const now = new Date().toISOString();
  const out: Category[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id ? obj.id : generateId('cat');
    const name =
      typeof obj.category_name === 'string' ? obj.category_name.trim() : '';
    if (!name || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      category_name: name,
      description: typeof obj.description === 'string' ? obj.description : '',
      color: typeof obj.color === 'string' && obj.color ? obj.color : '#4F46E5',
      icon:
        typeof obj.icon === 'string' && obj.icon
          ? obj.icon
          : 'pricetag-outline',
      created_at:
        typeof obj.created_at === 'string' && obj.created_at
          ? obj.created_at
          : now,
    });
  }
  return out;
}

export function sanitizeTasks(
  raw: unknown,
  validCategoryIds: Set<string>
): Task[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const now = new Date().toISOString();
  const out: Task[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    if (!title) continue;
    const id =
      typeof obj.id === 'string' && obj.id ? obj.id : generateId('task');
    if (seen.has(id)) continue;
    seen.add(id);

    const rawCat =
      typeof obj.category_id === 'string' && obj.category_id
        ? obj.category_id
        : null;
    const categoryId = rawCat && validCategoryIds.has(rawCat) ? rawCat : null;

    const status = normalizeStatus(obj.status);
    const createdAt =
      typeof obj.created_at === 'string' && obj.created_at
        ? obj.created_at
        : now;
    const updatedAt =
      typeof obj.updated_at === 'string' && obj.updated_at
        ? obj.updated_at
        : createdAt;

    out.push({
      id,
      title,
      description: typeof obj.description === 'string' ? obj.description : '',
      category_id: categoryId,
      created_at: createdAt,
      due_date: typeof obj.due_date === 'string' ? obj.due_date : '',
      due_time: typeof obj.due_time === 'string' ? obj.due_time : '',
      priority: normalizePriority(obj.priority),
      status,
      notes: typeof obj.notes === 'string' ? obj.notes : '',
      subtasks: normalizeSubtasks(obj.subtasks),
      estimated_minutes:
        typeof obj.estimated_minutes === 'number' && obj.estimated_minutes > 0
          ? Math.round(obj.estimated_minutes)
          : null,
      reminder_at:
        typeof obj.reminder_at === 'string' && obj.reminder_at
          ? obj.reminder_at
          : null,
      notification_id:
        typeof obj.notification_id === 'string' && obj.notification_id
          ? obj.notification_id
          : null,
      completed_at:
        status === 'Completed'
          ? typeof obj.completed_at === 'string' && obj.completed_at
            ? obj.completed_at
            : updatedAt
          : null,
      updated_at: updatedAt,
      assigned_by:
        typeof obj.assigned_by === 'string' ? obj.assigned_by : undefined,
      reference_url:
        typeof obj.reference_url === 'string' ? obj.reference_url : undefined,
    });
  }
  return out;
}

export function sanitizeActivities(raw: unknown): TaskActivity[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: TaskActivity[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id =
      typeof obj.id === 'string' && obj.id ? obj.id : generateId('act');
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      task_id: typeof obj.task_id === 'string' ? obj.task_id : '',
      task_title:
        typeof obj.task_title === 'string' ? obj.task_title : 'Untitled Task',
      activity_type: (typeof obj.activity_type === 'string'
        ? obj.activity_type
        : 'updated') as ActivityType,
      previous_value:
        typeof obj.previous_value === 'string' ? obj.previous_value : '',
      new_value: typeof obj.new_value === 'string' ? obj.new_value : '',
      activity_timestamp:
        typeof obj.activity_timestamp === 'string' && obj.activity_timestamp
          ? obj.activity_timestamp
          : new Date().toISOString(),
    });
  }
  return out.slice(0, 300);
}

export function sanitizeSettings(raw: unknown): UserSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const obj = raw as Record<string, unknown>;
  const legacyName =
    typeof obj.analystName === 'string' ? obj.analystName.trim() : '';
  const userName =
    typeof obj.userName === 'string'
      ? obj.userName
      : legacyName && legacyName !== 'Marketing Analyst'
      ? legacyName
      : '';

  return {
    userName,
    themeMode: normalizeThemeMode(obj.themeMode),
    notificationsEnabled:
      typeof obj.notificationsEnabled === 'boolean'
        ? obj.notificationsEnabled
        : DEFAULT_SETTINGS.notificationsEnabled,
    defaultReminderMinutes:
      typeof obj.defaultReminderMinutes === 'number' &&
      obj.defaultReminderMinutes >= 0
        ? obj.defaultReminderMinutes
        : DEFAULT_SETTINGS.defaultReminderMinutes,
    defaultRoute: normalizeRoute(obj.defaultRoute),
  };
}

export async function initializeDatabase(): Promise<AppDatabase> {
  const initialized = await AsyncStorage.getItem(KEYS.INITIALIZED);
  if (!initialized) {
    const now = new Date().toISOString();
    const categories: Category[] = DEFAULT_CATEGORIES.map((c) => ({
      ...c,
      created_at: now,
    }));
    await Promise.all([
      writeJSON(KEYS.CATEGORIES, categories),
      writeJSON(KEYS.TASKS, []),
      writeJSON(KEYS.ACTIVITY, []),
      writeJSON(KEYS.SETTINGS, DEFAULT_SETTINGS),
      AsyncStorage.setItem(KEYS.INITIALIZED, 'true'),
      AsyncStorage.setItem(KEYS.SCHEMA_VERSION, String(SCHEMA_VERSION)),
    ]);
    return {
      tasks: [],
      categories,
      activities: [],
      settings: { ...DEFAULT_SETTINGS },
    };
  }

  const [rawTasks, rawCats, rawActs, rawSettings, rawVersion] =
    await Promise.all([
      readJSON<unknown>(KEYS.TASKS, []),
      readJSON<unknown>(KEYS.CATEGORIES, []),
      readJSON<unknown>(KEYS.ACTIVITY, []),
      readJSON<unknown>(KEYS.SETTINGS, DEFAULT_SETTINGS),
      AsyncStorage.getItem(KEYS.SCHEMA_VERSION),
    ]);

  const currentVersion = rawVersion ? Number(rawVersion) : 1;
  let categories = sanitizeCategories(rawCats);
  const rawTaskList = Array.isArray(rawTasks) ? rawTasks : [];

  if (currentVersion < SCHEMA_VERSION) {
    // Safe v1 -> v2 migration:
    // Preserve any category referenced by existing tasks + all user-created categories.
    // Remove unreferenced legacy marketing default categories and add universal defaults.
    const referencedCatIds = new Set<string>();
    for (const t of rawTaskList) {
      if (t && typeof t === 'object' && typeof (t as any).category_id === 'string') {
        referencedCatIds.add((t as any).category_id);
      }
    }

    const keptCategories = categories.filter(
      (c) =>
        !LEGACY_MARKETING_CAT_IDS.has(c.id) || referencedCatIds.has(c.id)
    );
    const existingIds = new Set(keptCategories.map((c) => c.id));
    const now = new Date().toISOString();
    const additions: Category[] = DEFAULT_CATEGORIES.filter(
      (dc) => !existingIds.has(dc.id)
    ).map((dc) => ({ ...dc, created_at: now }));

    categories = [...keptCategories, ...additions];
  } else if (categories.length === 0) {
    const now = new Date().toISOString();
    categories = DEFAULT_CATEGORIES.map((c) => ({ ...c, created_at: now }));
  }

  const validCatIds = new Set(categories.map((c) => c.id));
  const tasks = sanitizeTasks(rawTasks, validCatIds);
  const activities = sanitizeActivities(rawActs);
  const settings = sanitizeSettings(rawSettings);

  if (currentVersion < SCHEMA_VERSION) {
    await Promise.all([
      writeJSON(KEYS.CATEGORIES, categories),
      writeJSON(KEYS.TASKS, tasks),
      writeJSON(KEYS.ACTIVITY, activities),
      writeJSON(KEYS.SETTINGS, settings),
      AsyncStorage.setItem(KEYS.SCHEMA_VERSION, String(SCHEMA_VERSION)),
    ]);
  }

  return {
    tasks,
    categories,
    activities,
    settings,
  };
}

export async function persistTasks(tasks: Task[]): Promise<void> {
  await writeJSON(KEYS.TASKS, tasks);
}

export async function persistCategories(categories: Category[]): Promise<void> {
  await writeJSON(KEYS.CATEGORIES, categories);
}

export async function persistActivities(activities: TaskActivity[]): Promise<void> {
  await writeJSON(KEYS.ACTIVITY, activities.slice(0, 300));
}

export async function persistSettings(settings: UserSettings): Promise<void> {
  await writeJSON(KEYS.SETTINGS, settings);
}

export async function loadAIPlans(): Promise<DailyAIPlan[]> {
  const raw = await readJSON<unknown>(KEYS.AI_PLANS, []);
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is DailyAIPlan =>
      !!item &&
      typeof item === 'object' &&
      typeof (item as DailyAIPlan).id === 'string' &&
      typeof (item as DailyAIPlan).date === 'string' &&
      Array.isArray((item as DailyAIPlan).schedule)
  );
}

export async function persistAIPlans(plans: DailyAIPlan[]): Promise<void> {
  // Keep latest 60 daily plans cleanly
  await writeJSON(KEYS.AI_PLANS, plans.slice(0, 60));
}

export async function loadPlannerPreferences(): Promise<PlannerPreferences> {
  const raw = await readJSON<unknown>(KEYS.PLANNER_PREFS, null);
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PLANNER_PREFERENCES };
  }

  const obj = raw as Record<string, unknown>;
  const validHHMM = (value: unknown, fallback: string) =>
    typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
      ? value
      : fallback;
  const boundedNumber = (
    value: unknown,
    fallback: number,
    min: number,
    max: number
  ) =>
    typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
      ? Math.round(value)
      : fallback;
  const defaults = DEFAULT_PLANNER_PREFERENCES;
  const rawWeekend =
    obj.weekendRoutine && typeof obj.weekendRoutine === 'object'
      ? (obj.weekendRoutine as Record<string, unknown>)
      : {};
  const weekendDefaults = defaults.weekendRoutine;
  const validDays = Array.isArray(obj.workDays)
    ? [...new Set(obj.workDays.filter(
        (day): day is number =>
          typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6
      ))].sort((a, b) => a - b)
    : defaults.workDays;

  const routineType = ['office', 'freelancer', 'student', 'flexible'].includes(
    String(obj.routineType)
  )
    ? (obj.routineType as PlannerPreferences['routineType'])
    : defaults.routineType;
  const dayStyle = ['focused', 'balanced', 'relaxed', 'productive'].includes(
    String(obj.dayStyle)
  )
    ? (obj.dayStyle as PlannerPreferences['dayStyle'])
    : defaults.dayStyle;

  return {
    wakeUpTime: validHHMM(obj.wakeUpTime, defaults.wakeUpTime),
    bedTime: validHHMM(obj.bedTime, defaults.bedTime),
    workStartTime: validHHMM(obj.workStartTime, defaults.workStartTime),
    workEndTime: validHHMM(obj.workEndTime, defaults.workEndTime),
    breakMinutes: boundedNumber(obj.breakMinutes, defaults.breakMinutes, 5, 60),
    focusBlockMinutes: boundedNumber(
      obj.focusBlockMinutes,
      defaults.focusBlockMinutes,
      15,
      180
    ),
    version: 1,
    // Existing installations already configured their routine; do not force them through onboarding.
    onboardingCompleted:
      typeof obj.onboardingCompleted === 'boolean' ? obj.onboardingCompleted : true,
    routineType,
    dayStyle,
    workDays: validDays.length ? validDays : defaults.workDays,
    freeTimeStartTime: validHHMM(obj.freeTimeStartTime, defaults.freeTimeStartTime),
    freeTimeEndTime: validHHMM(obj.freeTimeEndTime, defaults.freeTimeEndTime),
    freeTimeWindowEnabled: obj.freeTimeWindowEnabled === true,
    personalTimePreference: ['before_work', 'after_work', 'flexible'].includes(String(obj.personalTimePreference)) ? obj.personalTimePreference as PlannerPreferences['personalTimePreference'] : defaults.personalTimePreference,
    weekendRoutineType: ['rest', 'light_work', 'custom_work'].includes(String(obj.weekendRoutineType)) ? obj.weekendRoutineType as PlannerPreferences['weekendRoutineType'] : defaults.weekendRoutineType,
    freeTimeMinutes: boundedNumber(obj.freeTimeMinutes, defaults.freeTimeMinutes, 0, 600),
    breakCount: boundedNumber(obj.breakCount, defaults.breakCount, 0, 10),
    lunchBreakMinutes: boundedNumber(
      obj.lunchBreakMinutes,
      defaults.lunchBreakMinutes,
      0,
      180
    ),
    weekendRoutineEnabled: obj.weekendRoutineEnabled !== false,
    weekendRoutine: {
      wakeUpTime: validHHMM(rawWeekend.wakeUpTime, weekendDefaults.wakeUpTime),
      bedTime: validHHMM(rawWeekend.bedTime, weekendDefaults.bedTime),
      workStartTime: validHHMM(
        rawWeekend.workStartTime,
        weekendDefaults.workStartTime
      ),
      workEndTime: validHHMM(rawWeekend.workEndTime, weekendDefaults.workEndTime),
      freeTimeStartTime: validHHMM(rawWeekend.freeTimeStartTime, weekendDefaults.freeTimeStartTime),
      freeTimeEndTime: validHHMM(rawWeekend.freeTimeEndTime, weekendDefaults.freeTimeEndTime),
      freeTimeMinutes: boundedNumber(
        rawWeekend.freeTimeMinutes,
        weekendDefaults.freeTimeMinutes,
        0,
        600
      ),
      breakCount: boundedNumber(
        rawWeekend.breakCount,
        weekendDefaults.breakCount,
        0,
        10
      ),
      breakMinutes: boundedNumber(
        rawWeekend.breakMinutes,
        weekendDefaults.breakMinutes,
        5,
        60
      ),
      lunchBreakMinutes: boundedNumber(
        rawWeekend.lunchBreakMinutes,
        weekendDefaults.lunchBreakMinutes,
        0,
        180
      ),
    },
  };
}

export async function persistPlannerPreferences(
  prefs: PlannerPreferences
): Promise<void> {
  await writeJSON(KEYS.PLANNER_PREFS, prefs);
}

export function buildActivity(
  taskId: string,
  taskTitle: string,
  activityType: ActivityType,
  previousValue = '',
  newValue = ''
): TaskActivity {
  return {
    id: generateId('act'),
    task_id: taskId,
    task_title: taskTitle,
    activity_type: activityType,
    previous_value: previousValue,
    new_value: newValue,
    activity_timestamp: new Date().toISOString(),
  };
}

export function buildJSONBackup(db: AppDatabase): string {
  const payload: BackupPayload = {
    app: 'DailyFlow',
    version: '1.0.0',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      tasks: db.tasks,
      categories: db.categories,
      activities: db.activities,
      settings: db.settings,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateJSONBackup(rawJson: string): {
  valid: boolean;
  error?: string;
  data?: AppDatabase;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, error: 'Invalid JSON syntax. Please check your backup text.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'Backup must be a JSON object.' };
  }

  const root = parsed as Record<string, unknown>;
  const dataObj =
    root.data && typeof root.data === 'object'
      ? (root.data as Record<string, unknown>)
      : root;

  if (!Array.isArray(dataObj.tasks)) {
    return {
      valid: false,
      error: 'Backup is missing a valid "tasks" array.',
    };
  }

  const now = new Date().toISOString();
  const parsedCats = sanitizeCategories(dataObj.categories);
  const categories =
    parsedCats.length > 0
      ? parsedCats
      : DEFAULT_CATEGORIES.map((c) => ({ ...c, created_at: now }));
  const validCatIds = new Set(categories.map((c) => c.id));
  const tasks = sanitizeTasks(dataObj.tasks, validCatIds);
  const activities = sanitizeActivities(dataObj.activities);
  const settings = sanitizeSettings(dataObj.settings);

  return {
    valid: true,
    data: {
      tasks,
      categories,
      activities,
      settings,
    },
  };
}
